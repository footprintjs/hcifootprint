/**
 * InteractionSession — the composition layer: core Session (driver, frames,
 * gap ledger, trace) × the authored tree (buildNavigationGraph) × the presence
 * sensor (PresenceIndex). Each ingredient stays independently testable; THIS
 * file is where their meanings meet:
 *
 *   router sync owns the page level, always
 *   → authored semantics own meaning (modal overlay, tab exclusivity, repeats)
 *   → mount handles own presence strictly below the router-confirmed page
 *   → explicit visibility signals (show/setVisible/`visible:`) own shown/hidden
 *
 * Focus ("You are on", below page level) is set ONLY by sync() and fire()
 * evidence — never by registration, never by recency (React commits effects
 * bottom-up; a lazy sidebar must not steal focus from a modal). When the
 * focus node deactivates, focus falls back to the nearest active ancestor —
 * modal-close auto-resume for free.
 *
 * Everything the runtime DERIVES rather than observes is stamped with an
 * honesty marker; every refused fire is a typed, gap-ledger-recorded
 * rejection. Never a silent exclusion, never a guessed winner.
 */
import { describeThrown } from "../action/describe-thrown.js";
import type {
  ActivationLevel,
  Affordance,
  AvailableEdge,
  AvailableSlice,
  FireOptions,
  FireResult,
  Principal,
  SessionOptions,
  NavigationGraphSpec,
  StimulusKind,
  SyncResult,
  ActionHandle,
  Cause,
  FocusMove,
} from "../atom/types.js";
import { GraphValidationError } from "../graph/guards.js";
import type {
  ActionGroupHandle,
  RegisterActionGroupOptions,
  RegisteredActionDef,
} from "./action-group.js";
import { declaredBefore, declaredHere, noDeclaration, offeredElsewhere, saidByAnotherRow } from "./declared-here.js";
import { givenWith, joining, ownWords, takesGiven } from "./given-with.js";
import { lostRules } from "./lost-rules.js";
import { INSIDE, type Inside, type Press } from "./inside.js";
import { mountedAction } from "./mounted-action.js";
import { rowRefusal, type Rows } from "./named-row.js";
import { SaidByParts, type Part } from "./said-by-parts.js";
import type { LiveSource } from "../graph/sources/types.js";
import { PresenceIndex } from "../presence/presence.js";
import { actionsOf } from "../tree/authoring-keys.js";
import type { NavigationGraph, MapNode } from "../tree/types.js";
import {
  Session,
  UNATTRIBUTED_FIRE,
  principalOf,
} from "./session.js";
import { registrationMark } from "../registry/registration-mark.js";
import { registryKey } from "../registry/registry-key.js";
import type { ActionHandler } from "../registry/registry.js";

export interface InteractionSessionOptions extends Omit<
  SessionOptions,
  "node"
> {
  /** Starting page id. Default: the first declared page. */
  node?: string;
  /**
   * How long a registration outside the router-confirmed page may persist
   * before drift telemetry fires (a dev warning + one sensor-drift gap row).
   * Registrations in that window are DORMANT: held, not offered, activated
   * instantly if the router then confirms their page. Default 3000ms.
   */
  dormantGraceMs?: number;
  /**
   * The clock the dormancy / overlay-grace timers read (epoch ms). Defaults to
   * `Date.now`. Inject a controllable clock to test time-dependent staleness
   * deterministically — a dormant registration, a mount-grace warning — without
   * real waits (hcifootprint/testing's harness wires one for you).
   */
  now?: () => number;
}

/** What only the tree can say to a press. */
type TreeRefusal = Extract<
  FireResult,
  { reason: "BLOCKED_BY_OVERLAY" | "NODE_NOT_VISIBLE" | "INSTANCE_REQUIRED" | "INSTANCE_UNKNOWN" | "STILL_MOUNTING" }
>;

type NodeGate =
  | { served: true; activation: ActivationLevel; presenceUnknown?: boolean }
  | { served: false; reason: "BLOCKED_BY_OVERLAY"; overlay: string }
  | { served: false; reason: "NODE_NOT_VISIBLE"; node: string };

export class InteractionSession<Paths extends string = string> extends Session {
  readonly #map: NavigationGraph;
  readonly #presence = new PresenceIndex((node) =>
    this.registry.renewals.renew(node),
  );
  readonly #warned = new Set<string>();
  /** Deepest node evidenced by sync()/fire(). Registration NEVER writes this. */
  #focusPath: string;
  /**
   * Every move of {@link node}'s focus, and WHO moved it.
   *
   * That the cursor has moved does not say why. In a library whose
   * subject is mixed initiative that is the one question worth answering — a
   * journey where a person found a dress and an agent bought it is two
   * different stories depending on which of them moved the cursor at each step.
   *
   * It reuses {@link Cause} rather than inventing a vocabulary beside it: the
   * atom layer already says why a TRANSITION exists and who caused it, and a
   * focus move is caused by the same two things. A second vocabulary for the
   * same fact is how two answers to one question start disagreeing.
   */
  readonly #focusMoves: FocusMove[] = [];
  /**
   * The actions that mounted parts declare. Two of them can say the same one (StrictMode, the rows of a list): the going
   * of one must never take the action away from under the other (said-by-parts.ts).
   */
  readonly #parts = new SaidByParts((id, error) => {
    const warnKey = `declaration:${id}`; // a list can bring it with every row, and once is enough
    if (this.#warnedOnce.has(warnKey)) return;
    this.#warnedOnce.add(warnKey);
    this.warn(noDeclaration(id, error));
  });
  #mergedSpec: NavigationGraphSpec | null = null;
  /** Foreign (off-router-page) registrations: node path → first seen (ms). */
  readonly #foreignSeen = new Map<string, number>();
  /** Overlay modals shown by presence alone (no signal): path → first seen (ms). */
  readonly #overlaySeen = new Map<string, number>();
  readonly #warnedOnce = new Set<string>();
  readonly #graceMs: number;
  /** Clock for the grace timers (injectable for deterministic staleness tests). */
  readonly #now: () => number;
  /** Detach fns of the live sources createSession attached (drained by detachSources). */
  readonly #sourceDetachers: Array<() => void> = [];

  constructor(
    map: NavigationGraph,
    opts?: InteractionSessionOptions,
    /** Live graph sources to attach to THIS session (createSession passes the graph's). */
    liveSources?: ReadonlyArray<LiveSource>,
  ) {
    const node = opts?.node ?? Object.keys(map.spec.pages)[0];
    super(map.spec, { ...(opts ?? {}), node });
    this.#map = map;
    this.#focusPath = node;
    this.#graceMs = opts?.dormantGraceMs ?? 3000;
    this.#now = opts?.now ?? Date.now;
    // Our fingerprint override reads the fields above — re-baseline now so the
    // first real mutation (not construction itself) is what flushes a row.
    this.resetStructureBaseline();
    // Live sources attach AFTER the baseline, deliberately: their mounts must
    // land exactly like hand-written registerActions calls — structure rows,
    // version bumps, dormancy clocks and all — never as silent construction.
    // The session's own warn sink rides along so a post-attach reconcile
    // failure surfaces where every other dev warning does.
    for (const source of liveSources ?? []) {
      this.#sourceDetachers.push(
        source.attach(this, (message) => this.warn(message)),
      );
    }
  }

  /**
   * Release every live-source binding this session's graph attached (the
   * counterpart of `sources: [fromLiveStore(...)]`). Idempotent: the ledger is
   * drained on the first call. A source whose detach throws is isolated with a
   * warning — consumer store code must never break the session (recorder rule).
   */
  detachSources(): void {
    for (const detach of this.#sourceDetachers.splice(0)) {
      try {
        detach();
      } catch (error) {
        this.warn(
          `hcifootprint: a live source's detach threw: ${describeThrown(error)}`,
        );
      }
    }
  }

  protected override get spec(): NavigationGraphSpec {
    try {
      if (this.#parts.served.size === 0) return super.spec;
    } catch {
      // super() is still constructing this instance — no overlay can exist yet.
      /* v8 ignore next -- unreachable while Session's constructor touches nothing virtual: #parts is initialised the instant super() returns, so no public door can reach the field access above before it exists. The catch is what makes a future base-class constructor that reads this.spec degrade to the declared spec instead of dying on a private-field TypeError. */
      return super.spec;
    }
    return (this.#mergedSpec ??= this.#buildMergedSpec());
  }

  #buildMergedSpec(): NavigationGraphSpec {
    const base = super.spec;
    const affordances = { ...base.affordances };
    for (const [qualifiedId, declared] of this.#parts.served) {
      /* v8 ignore next -- unreachable: #declareMountAction never files an id while super.spec.affordances already holds it (declared-wins, warned at the mount door and returning early), so the two maps cannot both claim one id. The check states that precedence where the merge happens rather than only where it is enforced. */
      if (Object.hasOwn(base.affordances, qualifiedId)) continue; // declared-wins (warned at mount)
      affordances[qualifiedId] = declared;
    }
    return { ...base, affordances };
  }

  // -------------------------------------------------------------------------
  // mount — one handle per rendered thing (presence + handlers + declarations)
  // -------------------------------------------------------------------------

  /**
   * Register a component's handlers/actions ON a node when it renders. You never
   * name a group — this RETURNS an ActionGroupHandle that is the identity (with a
   * generated `id`). Hold it in a ref; call `handle.unregister()` on unmount.
   * `handle.setEnabled(actionId, false)` greys one action out (a disabled button).
   */
  registerActions(
    path: Paths,
    opts?: RegisterActionGroupOptions,
  ): ActionGroupHandle {
    const node = this.#map.nodes[path];
    if (!node) {
      throw new Error(
        `hcifootprint: unknown node '${path}'. Known nodes: ${Object.keys(this.#map.nodes).join(", ")}.`,
      );
    }
    if (opts?.instance !== undefined && !node.repeats) {
      throw new Error(
        `hcifootprint: node '${path}' is not repeats: true — instance keys only apply to repeats containers.`,
      );
    }

    const part: Part = { owner: Symbol(path), row: opts?.instance };
    const group = this.nextGroupId(`mount:${path}`);
    const idOf = new Map<string, string>();

    // 1. Mount-declared leaf actions go into the overlay FIRST so handler
    //    resolution below (and every later lookup) sees them — read through the
    //    ONE door that knows the authoring key.
    for (const [name, actionDef] of Object.entries(actionsOf(opts) ?? {})) {
      this.#declareMountAction(path, name, actionDef, part, group);
      idOf.set(name, `${path}.${name}`);
    }

    // 2. Bind existing app handlers (by reference) to declared actions.
    for (const [name, handler] of Object.entries(opts?.handlers ?? {})) {
      const qualifiedId = this.#resolveActionOnNode(path, name);
      if (qualifiedId === null) continue;
      idOf.set(name, qualifiedId);
      const enabled =
        opts?.enabled?.[name] ?? opts?.enabled?.[qualifiedId] ?? true;
      // Through the SAME door a later flip takes, so a label that mounts and a
      // label that arrives are normalised (and refused) identically.
      const busy = this.busyLabel(
        qualifiedId,
        opts?.busy?.[name] ?? opts?.busy?.[qualifiedId],
      );
      const given = givenWith(opts, name);
      if (given !== undefined) {
        this.holdAgents(qualifiedId, group, given);
        this.#warnOnce(lostRules(given, this.spec.affordances[qualifiedId]));
        const does = ownWords(given);
        if (does !== undefined && this.#parts.served.has(qualifiedId))
          this.#parts.wait(qualifiedId, part, does, () => this.#mounted(qualifiedId, given, does));
      }
      if (this.wordsOf(qualifiedId, part.row) === undefined) this.warn(saidByAnotherRow(qualifiedId, part.row));
      // Through the SESSION's binding door, not the registry's: that is where a
      // contextful wrapper is recognised (D21), so every mount door gets the
      // capture envelope without four call sites each remembering to ask.
      this.bindHandler(group, registryKey(qualifiedId, opts?.instance), handler, enabled, busy);
    }

    // 3. Value readers, AFTER the overlay above so an action declared here-and-now
    //    resolves like any other. Filed under the QUALIFIED id — the canonical
    //    key the served row looks up — so `{ send: … }` and `{ 'compose.send': … }`
    //    are the same declaration, and an unknown name is refused by name.
    for (const [name, read] of Object.entries(opts?.holds ?? {})) {
      const qualifiedId = this.#resolveActionOnNode(path, name);
      if (qualifiedId !== null) this.registerHolds(qualifiedId, group, read);
    }

    // 4. Presence + optional initial visibility signal.
    const presenceHandle = this.#presence.open(path, opts?.instance);
    if (opts?.visible !== undefined) this.#presence.setVisible(path, opts.visible);

    // 5. Dormancy bookkeeping: a mount outside the router-confirmed page is
    //    held, not offered — its clock starts now.
    if (node.page !== this.node && !this.#foreignSeen.has(path)) {
      this.#foreignSeen.set(path, this.#now());
    }
    this.noteStructureChange();

    let released = false;
    const unregister = (): void => {
      if (released) return;
      released = true;
      presenceHandle.release();
      this.unregisterGroup(group);
      if (this.#parts.leave(part.owner, new Set(idOf.values()))) this.#mergedSpec = null;
      this.noteStructureChange();
    };
    return {
      id: group,
      node: path,
      ...(opts?.instance !== undefined ? { instance: opts.instance } : {}),
      // Map a leaf/qualified actionId to its registry key (instance-aware).
      setEnabled: (actionId: string, enabled: boolean) => {
        const qualifiedId = this.#resolveActionOnNode(path, actionId);
        if (qualifiedId === null) return;
        this.setActionEnabled(registryKey(qualifiedId, opts?.instance), enabled, group);
      },
      // The same key mapping, deliberately: a card of a repeats container says
      // busy about ITSELF, and it must land on that card's registration rather
      // than on the base id every other card shares.
      setBusy: (actionId: string, busy: string | undefined) => {
        const qualifiedId = this.#resolveActionOnNode(path, actionId);
        if (qualifiedId === null) return;
        this.setActionBusy(registryKey(qualifiedId, opts?.instance), busy, group);
      },
      // By what was connected, not looked up anew: the part that declared the action can have left by now.
      ...takesGiven((name, said) => {
        if (idOf.has(name) && !released) this.holdAgents(idOf.get(name)!, group, said);
      }),
      unregister,
    };
  }

  /**
   * Register ONE action on a node (convenience over registerActions). `def`
   * binds an action declared here or offered on this page (`{ handler }`), or declares a
   * new leaf (`{ does, handler }`). A word only other pages offer is left out, with a warning.
   */
  registerAction(
    path: Paths,
    actionId: string,
    def: RegisteredActionDef & { handler: ActionHandler },
  ): ActionHandle {
    // Declare a NEW leaf only where nothing in the map goes by this name.
    const node = this.#requireNode(path);
    const joins = declaredHere(this.spec.affordances, node, actionId) !== undefined;
    const group = this.registerActions(path, joins ? joining(actionId, def) : { actions: { [actionId]: def } });
    return {
      id: group.id,
      /* v8 ignore next -- the `{}` arm is unreachable: registerActions always answers with `node: path`, and a path the graph does not declare has already thrown. It is written this way because ActionGroup.node is optional at the type level, and copying an `undefined` onto the handle would read as "this group is on no node" rather than "nobody asked". */
      ...(group.node !== undefined ? { node: group.node } : {}),
      actionId,
      setEnabled: (enabled: boolean) => group.setEnabled(actionId, enabled),
      setBusy: (busy: string | undefined) => group.setBusy(actionId, busy),
      unregister: () => group.unregister(),
    };
  }

  #declareMountAction(path: string, name: string, actionDef: RegisteredActionDef, part: Part, group: string): void {
    if (/[.[\]#/|]/.test(name)) {
      throw new GraphValidationError(
        `mount('${path}') action '${name}' contains a reserved character (. [ ] # / |).`,
      );
    }
    const qualifiedId = `${path}.${name}`;
    if (super.spec.affordances[qualifiedId]) {
      // Declared-wins precedence: the central declaration is the audited one.
      this.warn(
        `hcifootprint: mount('${path}') re-declares '${qualifiedId}' — the declared action wins; ` +
          `only the handler was bound, and for an agent its confirm and principalPolicy count as well.`,
      );
    } else {
      const declared = this.#mounted(qualifiedId, actionDef, actionDef.does);
      if (this.#parts.served.has(qualifiedId)) this.warn(declaredBefore(qualifiedId, this.#parts.knows(qualifiedId, part.row)));
      this.#parts.declare(declared, part);
      this.#mergedSpec = null;
    }
    this.holdAgents(qualifiedId, group, actionDef);
    if (actionDef.handler)
      this.bindHandler(group, registryKey(qualifiedId, part.row), actionDef.handler);
  }

  /** The action that a part declares, judged. It is named after its node: 'desk.row.refund'. */
  #mounted(qualifiedId: string, said: Partial<RegisteredActionDef>, does: string | undefined): Affordance {
    const path = qualifiedId.slice(0, qualifiedId.lastIndexOf("."));
    const { page } = this.#map.nodes[path];
    return mountedAction(qualifiedId, does, said, { page, pages: super.spec.pages, guards: this.#guardChain(path) });
  }

  /** An action is named after its node: 'desk.row.refund'. One of the root stands on pages, and those have no rows. */
  protected override hasRows(affordanceId: string): boolean {
    return this.#map.nodes[affordanceId.split('.').slice(0, -1).join('.')]?.repeats === true;
  }

  /** Of an action that parts have declared, what this very row says, else what is said for all rows. A press that names no row falls back on what is served. */
  protected override wordsOf(id: string, instance: string | undefined): string | undefined {
    if (!this.#parts.served.has(id)) return super.wordsOf(id, instance);
    return this.#parts.wordsOf(id, instance) ?? (instance === undefined ? super.wordsOf(id, instance) : undefined);
  }

  /** @internal */ override [INSIDE](): Inside {
    const base = super[INSIDE]();
    return {
      ...base,
      popUps: () => this.#shownOverlays(),
      refusalOf: (id, by, press) => {
        const path = this.#pathOnCurrentPage(id);
        return (path && this.#treeSays(id, path, { ...press, source: by })) || base.refusalOf(id, by, press);
      },
      heldByTree: (id) => {
        const path = this.#pathOnCurrentPage(id);
        const gate = path ? this.#gateNode(path) : undefined;
        if (gate === undefined || gate.served) return undefined;
        const { served: _no, ...why } = gate;
        return why;
      },
    };
  }

  /** `null`: only other pages offer it, and the app has been told, once for each node and name. */
  #resolveActionOnNode(path: string, name: string): string | null {
    const { affordances } = this.spec;
    const node = this.#map.nodes[path];
    const declared = declaredHere(affordances, node, name);
    if (declared === null) this.#warnOnce(offeredElsewhere(affordances, node, name));
    if (declared !== undefined) return declared;
    throw new Error(
      `hcifootprint: mount('${path}') binds unknown action '${name}' — declare it in the navigation ` +
        `graph (or pass it in registerActions({actions})). Known here: ${Object.keys(affordances)
          .filter((id) => id.startsWith(`${path}.`) || (!id.includes(".") && affordances[id].on.includes(node.page)))
          .join(", ")}.`,
    );
  }

  #warnOnce(message: string | undefined): void {
    if (message === undefined || this.#warned.has(message)) return;
    this.#warned.add(message);
    this.warn(message);
  }

  #guardChain(path: string): Record<string, unknown>[] {
    const chain: Record<string, unknown>[] = [];
    for (let cursor: MapNode | undefined = this.#map.nodes[path]; cursor;) {
      if (cursor.guard) chain.unshift(cursor.guard as Record<string, unknown>);
      cursor = cursor.parent ? this.#map.nodes[cursor.parent] : undefined;
    }
    return chain;
  }

  // -------------------------------------------------------------------------
  // visibility wire — the one signal registration cannot infer
  // -------------------------------------------------------------------------

  setVisible(path: Paths, visible: boolean): void {
    this.#requireNode(path);
    this.#presence.setVisible(path, visible);
    this.noteStructureChange();
  }

  /** Show a node; for a tab this also hides its tab siblings (at most one shown). */
  show(path: Paths): void {
    const node = this.#requireNode(path);
    if (node.kind === "tab" && node.parent) {
      for (const siblingPath of this.#map.nodes[node.parent].children) {
        const sibling = this.#map.nodes[siblingPath];
        if (sibling.kind === "tab")
          this.#presence.setVisible(siblingPath, siblingPath === path);
      }
    } else {
      this.#presence.setVisible(path, true);
    }
    this.noteStructureChange();
  }

  #requireNode(path: string): MapNode {
    const node = this.#map.nodes[path];
    if (!node) {
      throw new Error(
        `hcifootprint: unknown node '${path}'. Known nodes: ${Object.keys(this.#map.nodes).join(", ")}.`,
      );
    }
    return node;
  }

  // -------------------------------------------------------------------------
  // focus — evidence-based "you are here", with ancestor fallback
  // -------------------------------------------------------------------------

  get focus(): string {
    let cursor = this.#focusPath;
    while (true) {
      const node = this.#map.nodes[cursor];
      if (!node || node.page !== this.node) return this.node; // stale/off-graph focus → page floor
      if (node.kind === "page") return cursor;
      const gate = this.#gateNode(cursor);
      if (gate.served) return cursor;
      /* v8 ignore next -- the `?? this.node` arm is unreachable: walkNode passes a null parent exactly once per PAGE, and the `kind === 'page'` return above has already taken every page. It names the floor this walk falls to, so no rootless node can spin the loop. */
      cursor = node.parent ?? this.node; // nearest active ancestor = auto-resume
    }
  }

  // -------------------------------------------------------------------------
  // the fused activation model
  // -------------------------------------------------------------------------

  /**
   * Shown blocking modals on the current page: signal true, or present without
   * a contrary signal — AND whose ancestor chain allows visibility. A modal
   * kept mounted inside a hidden tab is NOT shown and must not mask anything.
   */
  #shownOverlays(): string[] {
    const shown: string[] = [];
    for (const node of Object.values(this.#map.nodes)) {
      if (!node.overlay || node.page !== this.node) continue;
      const visibility = this.#presence.visibility(node.path);
      const present = this.#presence.isPresent(node.path);
      const selfShown =
        visibility === true || (visibility === undefined && present);
      const ancestorsAllow =
        node.parent === null || this.#gateChain(node.parent).served;
      if (selfShown && ancestorsAllow) {
        shown.push(node.path);
        if (visibility === undefined) this.#overlayGraceCheck(node.path);
        else this.#overlaySeen.delete(node.path);
      } else {
        this.#overlaySeen.delete(node.path);
      }
    }
    return shown;
  }

  /** Overlay self-defense: a modal masking its page on presence alone, past grace, names the missing wire. */
  #overlayGraceCheck(path: string): void {
    const firstSeen = this.#overlaySeen.get(path);
    if (firstSeen === undefined) {
      this.#overlaySeen.set(path, this.#now());
      return;
    }
    const warnKey = `overlay:${path}`;
    if (
      this.#now() - firstSeen >= this.#graceMs &&
      !this.#warnedOnce.has(warnKey)
    ) {
      this.#warnedOnce.add(warnKey);
      this.warn(
        `hcifootprint: modal '${path}' has been masking its page on mount-presence alone for over ` +
          `${this.#graceMs}ms with no visibility signal. If it is actually closed (kept mounted for ` +
          `animation), wire session.setVisible('${path}', false) — mounts cannot see CSS.`,
      );
    }
  }

  #gateNode(path: string): NodeGate {
    // Overlay masking first. With shown blocking modals, a node is served only
    // if it lives inside AT LEAST ONE of them — "outside ANY shown modal"
    // would make two simultaneously-shown modals mask each other (total page
    // deadlock, both modals' own close buttons included).
    const overlays = this.#shownOverlays();
    if (overlays.length > 0) {
      const inside = overlays.some(
        (overlay) => path === overlay || path.startsWith(`${overlay}.`),
      );
      if (!inside)
        return {
          served: false,
          reason: "BLOCKED_BY_OVERLAY",
          overlay: overlays[0],
        };
    }
    return this.#gateChain(path);
  }

  /** The chain walk (visibility, modal-shown, tab prior) WITHOUT overlay masking. */
  #gateChain(path: string): NodeGate {
    // Walk root → node; containers can only reject or degrade certainty.
    const chain: MapNode[] = [];
    for (let cursor: MapNode | undefined = this.#map.nodes[path]; cursor;) {
      chain.unshift(cursor);
      cursor = cursor.parent ? this.#map.nodes[cursor.parent] : undefined;
    }
    let presenceUnknown = false;
    let activation: ActivationLevel = "assumed";
    for (const node of chain) {
      const visibility = this.#presence.visibility(node.path);
      if (visibility === false)
        return { served: false, reason: "NODE_NOT_VISIBLE", node: node.path };
      const present = this.#presence.isPresent(node.path);

      if (node.kind === "page") {
        activation = "synced"; // router-confirmed
        continue;
      }
      if (node.kind === "modal") {
        // NEVER assumed: closed until registered or shown.
        if (visibility !== true && !present) {
          return { served: false, reason: "NODE_NOT_VISIBLE", node: node.path };
        }
        activation = visibility === true ? "shown" : "registered";
        continue;
      }
      if (node.kind === "tab") {
        const gate = this.#gateTab(node, visibility, present);
        if (!gate.served) return gate;
        activation = gate.activation;
        presenceUnknown ||= gate.presenceUnknown ?? false;
        continue;
      }
      // areas / plain containers: mounted sharpens, signals decide, absence stays assumed
      activation =
        visibility === true ? "shown" : present ? "registered" : "assumed";
    }
    return {
      served: true,
      activation,
      ...(presenceUnknown ? { presenceUnknown: true } : {}),
    };
  }

  #gateTab(
    tab: MapNode,
    visibility: boolean | undefined,
    present: boolean,
  ): NodeGate {
    if (visibility === true) return { served: true, activation: "shown" };
    const siblings = tab.parent
      ? this.#map.nodes[tab.parent].children
          .map((childPath) => this.#map.nodes[childPath])
          .filter((child) => child.kind === "tab")
      : /* v8 ignore next -- the parentless arm is unreachable: only a page is walked with a null parent, so a node of kind 'tab' always has the container that declared it. It says the true thing about a lone tab — it is its own only sibling — rather than reading `children` off nothing. */ [
          tab,
        ];
    // The exclusivity PRIOR: a sibling explicitly shown means this one is not.
    const siblingShown = siblings.some(
      (sibling) =>
        sibling.path !== tab.path &&
        this.#presence.visibility(sibling.path) === true,
    );
    if (siblingShown)
      return { served: false, reason: "NODE_NOT_VISIBLE", node: tab.path };

    // Explicitly-hidden siblings are not candidates: with tab A mounted-but-
    // signaled-hidden and tab B unmounted, B is the plausibly-shown one — a
    // hidden mount must not make its siblings unreachable.
    const mountedSiblings = siblings.filter(
      (sibling) =>
        this.#presence.isPresent(sibling.path) &&
        this.#presence.visibility(sibling.path) !== false,
    );
    if (mountedSiblings.length === 0) {
      // L0: nothing registers → the flagged union (assumed), never a guessed winner.
      return {
        served: true,
        activation: "assumed",
        presenceUnknown: siblings.length > 1,
      };
    }
    if (!present) {
      // Mounts exist and none of them is this tab: it is really not there (yet).
      return { served: false, reason: "NODE_NOT_VISIBLE", node: tab.path };
    }
    if (mountedSiblings.length > 1) {
      // Keep-mounted panels with no wire: serve the union, flagged, and say the one-line upgrade once.
      /* v8 ignore next -- the `?? tab.path` arm is unreachable twice over: a tab always has the parent that declared it, and a parentless tab would be its own only sibling — which can never satisfy the "more than one mounted sibling" test that leads here. */
      const warnKey = `tabs:${tab.parent ?? tab.path}`;
      if (!this.#warnedOnce.has(warnKey)) {
        this.#warnedOnce.add(warnKey);
        this.warn(
          `hcifootprint: ${mountedSiblings.length} tab siblings under '${tab.parent}' are mounted at once ` +
            `and no visibility signal exists — serving all of them flagged presence:'unknown'. One line fixes ` +
            `it: session.show('<the visible tab>') on tab change (or pass visible: at mount).`,
        );
      }
      return { served: true, activation: "registered", presenceUnknown: true };
    }
    return { served: true, activation: "registered" };
  }

  // -------------------------------------------------------------------------
  // available / fire / sync / brief — the Session surface, tree-gated
  // -------------------------------------------------------------------------

  override available(): AvailableSlice {
    this.#driftCheck();
    const base = super.available();
    const edges: AvailableEdge[] = [];
    for (const edge of base.edges) {
      const path = this.#pathOnCurrentPage(edge.affordanceId);
      /* v8 ignore next 4 -- unreachable from a compiled graph: buildNavigationGraph files an actionNodes row for every affordance it compiles, mount-declared ids resolve to their own node's path, and super.available() only ever serves affordances offered ON this page — so a served edge always has a node here. The arm keeps a projection-only action (one served by a spec whose tree nobody walked) behaving exactly as it did before the tree existed, instead of quietly vanishing from available(). */
      if (!path) {
        edges.push(edge); // defensive: a projection action with no tree node keeps v1 semantics
        continue;
      }
      const gate = this.#gateNode(path);
      if (!gate.served) continue; // fire() on it returns the typed reason — available() just omits
      const node = this.#map.nodes[path];
      const stamped: AvailableEdge = {
        ...edge,
        node: path,
        activation: gate.activation,
        ...(gate.presenceUnknown ? { presence: "unknown" as const } : {}),
      };
      if (node.repeats) {
        const existence = this.#instanceExistence(node);
        stamped.instances = existence.keys.slice(0, 50); // render cap only — fireability is uncapped
        // The cap SAYS its size: total states the full enumerated
        // set, so 50-of-200 can never read as 50-of-50.
        stamped.instancesTotal = existence.keys.length;
        stamped.enumeration = existence.enumeration;
      }
      edges.push(stamped);
    }
    return { ...base, edges };
  }

  /**
   * The tree gates (visibility, overlay masking, instance keys, mounting) run
   * BEFORE the base fire, so the same runtime-optional/type-required contract
   * has to hold here too — otherwise `session.fire('page.action')` from JS would
   * still crash in this override, one frame before the one it was fixed in.
   */
  /** Move the focus and say who moved it. The ONLY writer of `#focusPath` after construction. */
  #moveFocus(to: string, cause: Cause): void {
    const from = this.#focusPath;
    this.#focusPath = to;
    // Recorded even when it does not move: "the agent fired and focus stayed"
    // is a fact about initiative, and dropping it would make a stationary
    // cursor indistinguishable from one nobody touched.
    this.#focusMoves.push({ from, to, moved: from !== to, cause });
  }

  /**
   * The focus moves of this session, oldest first.
   *
   * Read-only and complete: this is evidence, so it is not filtered by whether
   * the cursor actually changed. See {@link FocusMove.moved}.
   */
  get focusHistory(): readonly FocusMove[] {
    return this.#focusMoves;
  }

  /**
   * What the tree says to a press: something is in front of it, it is not to be seen, its row is not named or not there, or
   * its function has not arrived yet. It only looks. So `fire()` goes by it, and a list hears the same before it asks a person.
   */
  #treeSays(affordanceId: string, path: string, opts: Press): TreeRefusal | undefined {
    const gate = this.#gateNode(path);
    if (!gate.served) {
      return gate.reason === "BLOCKED_BY_OVERLAY"
        ? { ok: false, reason: "BLOCKED_BY_OVERLAY", overlay: gate.overlay }
        : { ok: false, reason: "NODE_NOT_VISIBLE", node: gate.node };
    }
    const node = this.#map.nodes[path];
    const wrongRow = node.repeats ? rowRefusal(this.#instanceExistence(node), opts.instance) : undefined;
    if (wrongRow !== undefined) return wrongRow;
    // The session runs on mounts, this node's have not arrived, and the
    // caller wanted execution: retriable, and never a fake GUARD_FAILED.
    const isArriving =
      gate.activation === "assumed" &&
      opts.invoke !== false &&
      this.#presence.hasAny() &&
      this.handlerFor(affordanceId, opts) === undefined;
    return isArriving ? { ok: false, reason: "STILL_MOUNTING", node: path } : undefined;
  }

  override fire(affordanceId: string, opts: FireOptions): FireResult {
    opts ??= UNATTRIBUTED_FIRE;
    const source = principalOf(opts);
    const affordance = this.spec.affordances[affordanceId];
    if (affordance) {
      const path = this.#pathOnCurrentPage(affordanceId);
      if (path) {
        const refusal = this.#treeSays(affordanceId, path, opts);
        if (refusal !== undefined) {
          this.recordRejection(affordanceId, refusal.reason, source);
          return refusal;
        }
        const result = super.fire(affordanceId, opts);
        if (result.ok) {
          this.#moveFocus(path, {
            kind: "fired",
            principal: principalOf(opts),
            affordanceId,
          });
        }
        return result;
      }
    }
    // The ordinary path. The focus does not move here, and the move is still
    // recorded: 'the agent fired and focus stayed' is a fact about initiative,
    // and a log that only spoke when the cursor changed would make a fire
    // nobody attributed look like a fire that never happened.
    const plain = super.fire(affordanceId, opts);
    if (plain.ok) {
      this.#moveFocus(this.#focusPath, {
        kind: "fired",
        principal: principalOf(opts),
        affordanceId,
      });
    }
    return plain;
  }

  protected override handlerFor(
    affordanceId: string,
    opts: Press,
  ): ActionHandler | undefined {
    if (opts.instance !== undefined) {
      // Instance-keyed registration first, then the base resolution — which is
      // registry-then-url-synthesis, so the resolution ORDER stays one story
      // everywhere: keyed handler > base handler > navigate-derived gesture.
      return (
        this.registry.handlerFor(
          registryKey(affordanceId, opts.instance),
        ) ?? super.handlerFor(affordanceId, opts)
      );
    }
    return super.handlerFor(affordanceId, opts);
  }

  /**
   * The commit gate's widening for repeats containers: an entry wired ONLY
   * per instance ('cancel-order[o-123]') CAN act — the fire that follows
   * carries the instance key — so its frame must open. Without this arm the
   * gate asks handlerFor with no instance, answers undefined, and refuses a
   * journey that is fully agent-drivable (a false ENTRY_NOT_MATERIALIZED).
   * '[' is a reserved segment character (checkSegment), so the prefix scan
   * can never claim another affordance's keys.
   */
  protected override couldMaterialise(affordanceId: string): boolean {
    if (super.couldMaterialise(affordanceId)) return true;
    const prefix = `${affordanceId}[`;
    return this.registry
      .registrations()
      .some((r) => r.affordanceId.startsWith(prefix));
  }

  /**
   * A REPEATS ROW HOLDS NOTHING THIS LIBRARY CAN NAME, in v1.
   *
   * One served row stands for every mounted card of a repeats container — that is
   * what `instances` says out loud — while a value reader answers once. So the
   * honest answer is one row and many values, and there is no arithmetic that
   * turns the one into the other: picking a row would be a guessed instance, and
   * a guessed instance on a value is a lie about which card the human is looking
   * at. Silence, and the warning says so once per action so an app that declared
   * a reader learns why its row is bare.
   *
   * The upgrade is a per-instance door, and it is deliberately not this one: it
   * would have to key by instance everywhere the value door keys by action, and
   * the surface it changes (`holds` on a row that already carries `instances`) is
   * the one nobody has asked for yet.
   */
  protected override servesHolds(affordanceId: string): boolean {
    const path = this.#pathOnCurrentPage(affordanceId);
    if (path === null || this.#map.nodes[path]?.repeats !== true) return true;
    const warnKey = `holds:${affordanceId}`;
    if (!this.#warnedOnce.has(warnKey)) {
      this.#warnedOnce.add(warnKey);
      this.warn(
        `hcifootprint: '${affordanceId}' is on a repeats container, so its row stands for every mounted ` +
          `card at once and one reader cannot say which — holds stays absent for it rather than naming a ` +
          `guessed row. The value still rides the fire, which carries the instance key.`,
      );
    }
    return false;
  }

  /**
   * Instance-aware disabled gate: a per-row button registered disabled under
   * 'id[instance]' must block, matching how handlerFor resolves it. Falls back
   * to the base (non-instance) registration.
   *
   * The DECLARATION is asked first and outranks both: `enabledWhen` is a
   * statement about the control itself, so it greys every row of a repeats
   * container at once — an instance registered enabled cannot re-open a door
   * the app has said is shut.
   */
  protected override isActionDisabled(
    affordanceId: string,
    opts: Press,
  ): boolean {
    if (this.declaredDisabled(affordanceId)) return true;
    if (opts.instance !== undefined) {
      const keyed = this.registry.isEnabled(
        registryKey(affordanceId, opts.instance),
      );
      if (keyed !== undefined) return keyed === false;
    }
    return this.registry.isEnabled(affordanceId) === false;
  }

  /**
   * Sync pages; observe the deeper place. `sync()` moves the walker and decides
   * what is served; `observeFocus()` says which tab or area the reader is in.
   * Declare containers, and report the deepest one on screen.
   *
   * This is the WALKER's door: the cursor moved, so what is served moves with
   * it. Actions are offered from the PAGE node, which is why a container path
   * cannot be a cursor — an agent standing on a tab would be served nothing.
   *
   * Hand it one anyway and this does the safe thing rather than the literal
   * one: the page that owns the container is synced (never an off-graph cursor
   * over a name the map knows) and a one-time warning names the door that
   * actually reports the tab. A silent off-graph cursor and a session serving
   * nothing is the failure this arm exists to prevent.
   *
   * ```ts
   * function onTabChange(tab: 'why' | 'timeline') {
   *   session.show(`run-detail.${tab}`);          // which tab is VISIBLE
   *   session.observeFocus(`run-detail.${tab}`);  // where the READER is
   * }
   * ```
   *
   * An UNDECLARED path is still runtime input from the world and still honest:
   * the cursor follows reality off-graph, as it always has.
   */
  override sync(
    observedNode: string,
    opts?: { stimulus?: StimulusKind; principal?: Principal },
  ): SyncResult {
    // A DECLARED non-page path is a name from this map used at the wrong door.
    // Not an error — this door takes runtime input from the world — but never
    // silent either: the page it belongs to is what gets synced, and the
    // warning says so and names `observeFocus`.
    const declared = this.#map.nodes[observedNode];
    const container =
      declared && declared.kind !== "page" ? declared : undefined;
    if (container) {
      const warnKey = `sync-container:${container.path}`;
      if (!this.#warnedOnce.has(warnKey)) {
        this.#warnedOnce.add(warnKey);
        this.warn(
          `hcifootprint: sync('${container.path}') names a ${container.kind}, not a page — actions are ` +
            `served from the page, so a cursor there would be served nothing. Synced its page ` +
            `'${container.page}' instead. To report that the reader is INSIDE it, call ` +
            `session.observeFocus('${container.path}') — sync moves the walker, observeFocus says which ` +
            `tab or area the reader is in.`,
        );
      }
    }
    const result = super.sync(container ? container.page : observedNode, opts);
    if (result.changed) {
      // The world moved without an offered edge — a back button, a push, an
      // expiry. A stimulus is exactly that, and the principal is whoever the
      // caller attributed the sync to.
      this.#moveFocus(this.node, {
        kind: "stimulus",
        principal: opts?.principal ?? "unknown",
      });
      // Dormant registrations under the now-confirmed page become native…
      for (const path of [...this.#foreignSeen.keys()]) {
        if (this.#map.nodes[path]?.page === this.node)
          this.#foreignSeen.delete(path);
      }
      // …and still-mounted nodes elsewhere start (or keep) their drift clocks.
      for (const path of this.#presence.presentNodes()) {
        const node = this.#map.nodes[path];
        if (node && node.page !== this.node && !this.#foreignSeen.has(path)) {
          this.#foreignSeen.set(path, this.#now());
        }
      }
    }
    return result;
  }

  /**
   * THE OBSERVATION DOOR: report which tab, area or modal on THIS page the
   * reader is looking at, without moving the walker.
   *
   * Sync pages; observe the deeper place. `sync()` moves the walker and decides
   * what is served; `observeFocus()` says which tab or area the reader is in.
   * Declare containers, and report the deepest one on screen.
   *
   * Position has three tiers, and other doors own two of them: the
   * PAGE (`sync`), and STATE (`updateState`, which is not position at all).
   * This one owns everything between them — which tab is open, which panel is on
   * screen. A person clicking a tab fires nothing, so without it the one case
   * that matters most (a human and an agent looking at the same screen) could
   * never be reported.
   *
   * What it does, and what it deliberately does not:
   *
   * - it sets {@link focus};
   * - it records a {@link FocusMove} with the principal you name, so who moved
   *   the reader is on the record exactly as it is for a fire or a sync;
   * - it does NOT move the cursor, mint a transition, bump the version, or
   *   change one byte of what `available()` serves. The page stays
   *   authoritative for serving, which is the whole reason this is not a sync.
   *
   * It refuses BY NAME rather than guessing: a path this map does not declare,
   * and a path that belongs to another page (sync that page first). Both are
   * app-wiring mistakes, and both are the kind that would otherwise show up as
   * a session quietly describing the wrong screen.
   *
   * Observing the PAGE itself is how you say the reader is back at page level
   * with no container open. A container the page is not currently showing (a
   * closed modal, a tab whose sibling is shown) is accepted and then honestly
   * walked home by {@link focus}'s ancestor fallback — being told the reader is
   * somewhere the app also says is hidden resolves to the nearest place that is
   * really there.
   *
   * ```ts
   * function onTabChange(tab: 'why' | 'timeline') {
   *   session.show(`run-detail.${tab}`);                              // VISIBLE
   *   session.observeFocus(`run-detail.${tab}`, { principal: 'user' }); // WHERE THE READER IS
   * }
   * ```
   */
  observeFocus(path: Paths, opts?: { principal?: Principal }): void {
    const node = this.#requireNode(path);
    if (node.page !== this.node) {
      throw new Error(
        `hcifootprint: observeFocus('${path}') names a node on page '${node.page}', and the session is ` +
          `on '${this.node}'. This door reports where the reader is INSIDE the current page — if the ` +
          `page really changed, sync('${node.page}') first, then observe.`,
      );
    }
    this.#moveFocus(node.path, {
      kind: "stimulus",
      principal: opts?.principal ?? "unknown",
    });
  }

  // -------------------------------------------------------------------------
  // internals
  // -------------------------------------------------------------------------

  /** The action's node on the CURRENT page, or null (root actions resolve to the page node). */
  #pathOnCurrentPage(affordanceId: string): string | null {
    const declared = this.#map.actionNodes[affordanceId];
    if (declared) {
      return (
        declared.find((path) => this.#map.nodes[path]?.page === this.node) ??
        null
      );
    }
    /* v8 ignore else -- the fall-through arm is unreachable for the same reason as the `return null` it leads to: every id that gets this far came out of this.spec.affordances, which is exactly actionNodes ∪ #parts. */
    if (this.#parts.served.has(affordanceId)) {
      const path = affordanceId.split(".").slice(0, -1).join(".");
      return this.#map.nodes[path]?.page === this.node ? path : null;
    }
    /* v8 ignore next -- unreachable for the same reason as the `!path` arm in available(): every id that gets this far came out of this.spec.affordances, and that set is exactly actionNodes ∪ #parts. It is the honest answer for an id from neither — no node, rather than a guessed one. */
    return null;
  }

  /**
   * The FULL existence set (sanitized, unbounded). Fire-time membership checks
   * run against ALL of it — instance #51 is real. Serving layers cap what they
   * RENDER (50 keys on an edge), never what is fireable.
   */
  #instanceExistence(node: MapNode): Rows & { keys: string[] } {
    if (node.instances) {
      try {
        const keys = node.instances(this.state());
        if (Array.isArray(keys)) {
          return { keys: keys.map(sanitizeKey), enumeration: "selector" };
        }
        this.warn(
          `hcifootprint: instances source for '${node.path}' returned a non-array — using the mounted window.`,
        );
      } catch (error) {
        this.warn(
          `hcifootprint: instances source for '${node.path}' threw: ${describeThrown(error)} — using the mounted window.`,
        );
      }
    }
    return {
      keys: this.#presence.instancesOf(node.path).map(sanitizeKey),
      enumeration: "mounted-window",
    };
  }

  /** Foreign registrations past grace = sensor drift: one dev warning + one gap row, per node. */
  #driftCheck(): void {
    const now = this.#now();
    for (const [path, firstSeen] of [...this.#foreignSeen]) {
      if (
        !this.#presence.isPresent(path) ||
        this.#map.nodes[path]?.page === this.node
      ) {
        this.#foreignSeen.delete(path);
        continue;
      }
      const warnKey = `foreign:${path}`;
      if (now - firstSeen >= this.#graceMs && !this.#warnedOnce.has(warnKey)) {
        this.#warnedOnce.add(warnKey);
        this.warn(
          `hcifootprint: '${path}' has been mounted for over ${this.#graceMs}ms while the router says ` +
            `'${this.node}' — its actions are dormant. Either sync() is missing a page change or a component ` +
            `outlived its page (exit animation / portal). Recorded as a sensor-drift gap row.`,
        );
        this.reportGap({
          request: `dormant registration: node '${path}' mounted while router-confirmed page is '${this.node}'`,
          reason: "sensor-drift",
          principal: "system",
        });
      }
    }
  }

  protected override structureFingerprint(): string {
    // Instance-keyed handler registrations ('id[key]') are EXCLUDED: a
    // scrolling virtualized list must never bump the cursor or write rows.
    // Enabled state IS included — a setEnabled flip changes the served surface.
    const handlers = this.registry
      .registrations()
      // Enabled instance-keyed registrations ('id[key]') are excluded (scroll
      // churn is not world motion) — but a DISABLED instance action IS kept, so a
      // per-row setEnabled(false) flip changes the fingerprint and flushes. A
      // BUSY instance action is kept on the same terms and for the same reason:
      // the app said something about that card, and saying it is not scrolling.
      .filter(
        (registration) =>
          !registration.affordanceId.includes("[") ||
          !registration.enabled ||
          registration.busy !== undefined,
      )
      .map(registrationMark)
      .sort()
      .join("|");
    return `${handlers}::${this.#presence.fingerprint()}::dyn=${[...this.#parts.served.keys()].sort().join("|")}`;
  }
}

function sanitizeKey(key: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(key)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, 120);
}
