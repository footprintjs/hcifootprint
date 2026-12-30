/**
 * ActionRegistry — the LIVE-BINDING layer (D13: declare statically, bind dynamically).
 *
 * The declared graph is the map; this registry is what's actually wired right
 * now: affordanceId → the app's real handler function, registered in GROUPS
 * (one per component/section) so unmount cleanup is a single call.
 *
 * Deliberately knows nothing about sessions, guards, or footprint — a plain
 * data structure so this layer tests in isolation.
 *
 * Semantics:
 * - Last registration wins per affordance (React StrictMode double-mounts;
 *   a dev warning fires so real duplicates are visible). The ones before it
 *   wait, and the newest of them is back when it leaves: a button that stays on
 *   the page keeps doing its work.
 * - Structured binding registrations are many-per-definition. The old
 *   affordance-level lookup remains a last-wins compatibility projection;
 *   binding-level lookup always selects the exact live connection.
 * - unregisterGroup(g) removes only registrations whose CURRENT owner is g —
 *   if group B re-registered an id after group A, A's unmount cannot tear
 *   down B's live binding.
 * - Registration carries NO planner-facing strings (descriptions/guards live
 *   in the declared spec — the prompt-injection firewall).
 */

import type { Binding } from '../atom/types.js';
import type {
  ActionBindingRef,
  ActionDefinitionRef,
  BindingCoverage,
  HumanReporting,
} from '../action/types.js';
import { assertBindingCoverage } from '../action/coverage.js';
import { baseActionId } from './registry-key.js';
import { Renewals } from './renewals.js';

export type ActionHandler = (payload?: unknown) => unknown | Promise<unknown>;

export interface Registration {
  affordanceId: string;
  group: string;
  handler: ActionHandler;
  registeredAt: number;
  /**
   * False when the control is on screen but not currently clickable (a greyed
   * button). The tool is still SERVED to the agent — with an honesty marker —
   * but firing it is refused as TOOL_DISABLED. Default true.
   */
  enabled: boolean;
  /**
   * The app's own label for "this control is working right now" (the spinner in
   * the button). Absent means the app has not said — never "not busy". Purely a
   * carried fact: this layer neither reads it nor times it out.
   */
  busy?: string;
  /**
   * Structured identity for registrations made through the Action Binding
   * Protocol. Absent on the legacy flat registration door, which was never
   * handed a node or instance and must not invent either one.
   */
  binding?: ActionBindingRef;
}

/**
 * One registration whose structured binding identity is known.
 */
export interface BindingRegistration extends Registration {
  binding: ActionBindingRef;
  coverage: BindingCoverage;
  attached: boolean;
  locators: readonly Binding[];
  humanReporting?: HumanReporting;
  input?: () => unknown;
  readEnabled?: () => boolean | undefined;
  readBusy?: () => string | undefined;
  /** Increments whenever committed binding facts change. */
  revision: number;
}

/** @inline */
export interface BindingRegistrationOptions {
  coverage?: BindingCoverage;
  attached?: boolean;
  locators?: readonly Binding[];
  humanReporting?: HumanReporting;
  input?: () => unknown;
  readEnabled?: () => boolean | undefined;
  readBusy?: () => string | undefined;
}

/**
 * What `update` accepts — the same shape as registration, said out loud.
 *
 * An ALIAS rather than an empty interface extending the other. The two are
 * identical today and the name still earns its place: `update(ref, options)`
 * reads as though a registration is being replaced, where
 * `update(ref, update)` says a partial change is being applied, and the call
 * site is where that distinction is read. An empty `extends` claims the two
 * shapes are already diverging when they are not — it is an alias wearing a
 * type's clothes, and the next reader has to open both to find out nothing is
 * there. If update ever does take a field registration cannot, this becomes an
 * interface again on that day, and the change will be visible in the diff
 * instead of having been pre-announced by an empty body.
 */
export type BindingRegistrationUpdate = BindingRegistrationOptions;

interface RegistryEntry extends Registration {
  /** Internal token. Structured bindings use bindingId; legacy rows get an opaque id. */
  token: string;
  coverage?: BindingCoverage;
  attached?: boolean;
  locators?: readonly Binding[];
  humanReporting?: HumanReporting;
  input?: () => unknown;
  readEnabled?: () => boolean | undefined;
  readBusy?: () => string | undefined;
  revision?: number;
  /** A newer part has brought a function for the same action. This one waits until that leaves. */
  waits?: true;
}

/**
 * Count one change to a STRUCTURED entry. Only `registerBinding` mints an
 * entry with a binding, and it always sets `revision` — so every caller here
 * holds a number; legacy rows carry no revision and are never bumped.
 */
function bumpRevision(entry: RegistryEntry): void {
  entry.revision = (entry.revision as number) + 1;
}

/** An unsaid label is an absent key, never a stored `undefined`. */
function label(entry: RegistryEntry, busy: string | undefined): void {
  if (busy === undefined) delete entry.busy;
  else entry.busy = busy;
}

export class ActionRegistry {
  /** The canonical live store. Every connection exists exactly once, by token. */
  readonly #byToken = new Map<string, RegistryEntry>();
  /** Existing action-level APIs project through the newest token for that action. */
  readonly #activeByAffordance = new Map<string, string>();
  /** What whole parts brought (the legacy door), by action, the newest last. That one runs and the others wait. */
  readonly #partsOf = new Map<string, RegistryEntry[]>();
  /** @internal What was put on the page anew. The session adds its pages and pop-ups. */
  readonly renewals = new Renewals();
  readonly #warn: (message: string) => void;
  #legacySeq = 0;

  constructor(warn?: (message: string) => void) {
    this.#warn = warn ?? ((message) => console.warn(message));
  }

  register(
    group: string,
    affordanceId: string,
    handler: ActionHandler,
    enabled = true,
    busy?: string,
  ): void {
    const existingToken = this.#activeByAffordance.get(affordanceId);
    const existing =
      existingToken === undefined
        ? undefined
        : this.#byToken.get(existingToken);
    if (existing) {
      this.#warn(
        `hcifootprint: '${affordanceId}' re-registered by group '${group}' (previously '${existing.group}') — ` +
          `last registration wins. Common causes: a component mounted twice without unregistering, or two ` +
          `components claiming the same action.`,
      );
    }
    // A part that joins again replaces its own. A structured sibling is not touched, also
    // where it happens to be the action-level projection.
    const before = this.#partsOf.get(affordanceId) ?? [];
    for (const entry of before) {
      if (entry.group === group) this.#byToken.delete(entry.token);
      else entry.waits = true;
    }
    const token = `legacy-binding#${(this.#legacySeq += 1)}`;
    const entry: RegistryEntry = {
      token,
      affordanceId,
      group,
      handler,
      registeredAt: Date.now(),
      enabled,
      // Presence-only, all the way down: an unsaid busy is an ABSENT key here
      // too, so nothing downstream can read a stored `undefined` as a state.
      ...(busy !== undefined ? { busy } : {}),
    };
    this.#byToken.set(token, entry);
    this.#partsOf.set(affordanceId, [...before.filter((other) => other.group !== group), entry]);
    this.#servedBy(affordanceId, token);
  }

  /**
   * Register one exact live binding. Unlike the compatibility door above, a
   * second binding of the same definition coexists and receives no duplicate
   * warning: one definition mounted in many rows is the intended shape.
   */
  registerBinding(
    group: string,
    binding: ActionBindingRef,
    handler: ActionHandler,
    enabled = true,
    busy?: string,
    options: BindingRegistrationOptions = {},
  ): void {
    const token = binding.bindingId;
    if (!token) {
      throw new TypeError(
        'hcifootprint: a structured action binding needs a non-empty bindingId.',
      );
    }
    const coverage = options.coverage ?? 'executable';
    assertBindingCoverage(coverage, `binding '${token}'`);
    const existing = this.#byToken.get(token);
    if (existing !== undefined) {
      if (existing.binding !== binding) {
        throw new TypeError(
          `hcifootprint: bindingId '${token}' is already owned by another registration.`,
        );
      }
      this.#warn(
        `hcifootprint: binding '${token}' re-registered by group '${group}' (previously '${existing.group}') — ` +
          `the newer registration owns that exact binding identity.`,
      );
      // Map order is the compatibility projection's recency source. Move this
      // exact ref to the end so a later fallback promotes the actual newest.
      this.#byToken.delete(token);
    }
    const affordanceId = binding.definition.definitionId;
    this.#byToken.set(token, {
      token,
      affordanceId,
      group,
      handler,
      registeredAt: Date.now(),
      enabled,
      binding,
      coverage,
      attached: options.attached ?? false,
      locators: options.locators ?? Object.freeze([]),
      ...(options.humanReporting !== undefined
        ? { humanReporting: options.humanReporting }
        : {}),
      ...(options.input !== undefined ? { input: options.input } : {}),
      ...(options.readEnabled !== undefined
        ? { readEnabled: options.readEnabled }
        : {}),
      ...(options.readBusy !== undefined ? { readBusy: options.readBusy } : {}),
      revision: (existing?.revision ?? -1) + 1,
      ...(busy !== undefined ? { busy } : {}),
    });
    this.#servedBy(affordanceId, token);
  }

  /**
   * Flip a registered tool between clickable and greyed-out. Returns true if
   * the state actually changed (so the caller can bump the version / emit only
   * on a real change). No-op + false if the id isn't registered. `group` is the
   * part that says it: while it waits, it keeps this for when it is back.
   */
  setEnabled(affordanceId: string, enabled: boolean, group?: string): boolean {
    const waiting = this.#waiting(affordanceId, group);
    if (waiting !== undefined) waiting.enabled = enabled;
    const reg = this.#activeRegistration(affordanceId);
    if (!reg || reg.enabled === enabled) return false;
    reg.enabled = enabled;
    if (reg.binding !== undefined) bumpRevision(reg);
    return true;
  }

  /**
   * Say (or stop saying) that a registered tool is working right now. Same
   * contract as setEnabled: true only on a real change, so the caller bumps the
   * world exactly once. `undefined` DELETES the key rather than storing one —
   * absence is how this library spells "the app has not said".
   */
  setBusy(affordanceId: string, busy: string | undefined, group?: string): boolean {
    const waiting = this.#waiting(affordanceId, group);
    if (waiting !== undefined) label(waiting, busy);
    const reg = this.#activeRegistration(affordanceId);
    if (!reg || reg.busy === busy) return false;
    label(reg, busy);
    if (reg.binding !== undefined) bumpRevision(reg);
    return true;
  }

  /** Whether a registered tool is currently clickable. Undefined if not registered. */
  isEnabled(affordanceId: string): boolean | undefined {
    return this.#activeRegistration(affordanceId)?.enabled;
  }

  /** The app's own busy label for a registered tool, or undefined if it has not said. */
  busyOf(affordanceId: string): string | undefined {
    return this.#activeRegistration(affordanceId)?.busy;
  }

  /** @internal All that the app says to be at work now, with its label. */
  labels(): Map<string, string> {
    const said = [...this.#activeByAffordance.keys()].map((key) => [key, this.busyOf(key)] as const);
    return new Map(said.filter((each): each is [string, string] => each[1] !== undefined));
  }

  /**
   * Does a whole part that is there bring this very function for the action? One that waits counts.
   * @internal
   */
  brings(affordanceId: string, handler: ActionHandler): boolean {
    return this.#partsOf.get(affordanceId)?.some((entry) => entry.handler === handler) ?? false;
  }

  /** Remove every registration owned by `group`. Returns the ids of those that did not wait: what they ran has changed. */
  unregisterGroup(group: string): string[] {
    const removed: string[] = [];
    for (const [token, reg] of [...this.#byToken]) {
      if (reg.group !== group) continue;
      this.#byToken.delete(token);
      if (reg.binding === undefined) this.#wakeTheOneBefore(reg);
      if (reg.waits) continue;
      removed.push(reg.affordanceId);
      if (this.#activeByAffordance.get(reg.affordanceId) === token) {
        this.#promoteNewest(reg.affordanceId);
      }
    }
    return [...new Set(removed)];
  }

  handlerFor(affordanceId: string): ActionHandler | undefined {
    return this.#activeRegistration(affordanceId)?.handler;
  }

  isRegistered(affordanceId: string): boolean {
    return this.#activeRegistration(affordanceId) !== undefined;
  }

  /** True when anything is registered — the signal that materialization is meaningful. */
  hasAny(): boolean {
    return this.#byToken.size > 0;
  }

  /** All that run something now. One that waits is not among them. */
  registrations(): Registration[] {
    return [...this.#byToken.values()]
      .filter(({ waits }) => !waits)
      .map(({ token: _token, ...r }) => ({ ...r }));
  }

  /** Every structured live binding, without the legacy compatibility rows. */
  bindingRegistrations(): BindingRegistration[] {
    const rows: BindingRegistration[] = [];
    for (const entry of this.#byToken.values()) {
      if (entry.binding === undefined) continue;
      const { token: _token, ...registration } = entry;
      rows.push({
        ...registration,
        binding: entry.binding,
      } as BindingRegistration);
    }
    return rows;
  }

  /** Resolve the handler for one exact structured binding. */
  handlerForBinding(binding: ActionBindingRef): ActionHandler | undefined {
    return this.#bindingEntry(binding)?.handler;
  }

  /** A copy of one exact structured registration, or nothing once disconnected. */
  registrationFor(binding: ActionBindingRef): BindingRegistration | undefined {
    const entry = this.#bindingEntry(binding);
    if (entry?.binding === undefined) return undefined;
    const { token: _token, ...registration } = entry;
    return { ...registration, binding: entry.binding } as BindingRegistration;
  }

  /** Every live binding of one definition, in connection order. */
  bindingsFor(definition: ActionDefinitionRef): BindingRegistration[] {
    const rows: BindingRegistration[] = [];
    for (const entry of this.#byToken.values()) {
      if (
        entry.binding?.definition !== definition ||
        entry.binding === undefined
      ) {
        continue;
      }
      const { token: _token, ...registration } = entry;
      rows.push({
        ...registration,
        binding: entry.binding,
      } as BindingRegistration);
    }
    return rows;
  }

  /** Flip enabledness on one binding without changing any sibling. */
  setBindingEnabled(binding: ActionBindingRef, enabled: boolean): boolean {
    const entry = this.#bindingEntry(binding);
    if (entry === undefined || entry.enabled === enabled) return false;
    entry.enabled = enabled;
    bumpRevision(entry);
    return true;
  }

  /** Set or clear the busy label on one binding without changing any sibling. */
  setBindingBusy(binding: ActionBindingRef, busy: string | undefined): boolean {
    const entry = this.#bindingEntry(binding);
    if (entry === undefined || entry.busy === busy) return false;
    label(entry, busy);
    bumpRevision(entry);
    return true;
  }

  /** Replace committed facts for one stable binding identity. */
  updateBinding(
    binding: ActionBindingRef,
    update: BindingRegistrationUpdate,
  ): boolean {
    const entry = this.#bindingEntry(binding);
    if (entry?.binding === undefined) return false;
    let changed = false;
    if (update.coverage !== undefined) {
      assertBindingCoverage(
        update.coverage,
        `binding '${entry.binding.bindingId}'`,
      );
      if (entry.coverage !== update.coverage) {
        entry.coverage = update.coverage;
        changed = true;
      }
    }
    if (update.attached !== undefined && entry.attached !== update.attached) {
      entry.attached = update.attached;
      changed = true;
    }
    if (update.locators !== undefined && entry.locators !== update.locators) {
      entry.locators = update.locators;
      changed = true;
    }
    if ('humanReporting' in update) {
      if (entry.humanReporting !== update.humanReporting) {
        if (update.humanReporting === undefined) delete entry.humanReporting;
        else entry.humanReporting = update.humanReporting;
        changed = true;
      }
    }
    if ('input' in update) {
      if (entry.input !== update.input) {
        if (update.input === undefined) delete entry.input;
        else entry.input = update.input;
        changed = true;
      }
    }
    if ('readEnabled' in update) {
      if (entry.readEnabled !== update.readEnabled) {
        if (update.readEnabled === undefined) delete entry.readEnabled;
        else entry.readEnabled = update.readEnabled;
        changed = true;
      }
    }
    if ('readBusy' in update) {
      if (entry.readBusy !== update.readBusy) {
        if (update.readBusy === undefined) delete entry.readBusy;
        else entry.readBusy = update.readBusy;
        changed = true;
      }
    }
    if (changed) bumpRevision(entry);
    return changed;
  }

  /** Mark an attachment-host replacement whose public facts are otherwise equal. */
  touchBinding(binding: ActionBindingRef): boolean {
    const entry = this.#bindingEntry(binding);
    if (entry?.binding === undefined) return false;
    bumpRevision(entry);
    return true;
  }

  /** Disconnect one exact binding. Idempotent. */
  unregisterBinding(binding: ActionBindingRef): boolean {
    const entry = this.#bindingEntry(binding);
    if (entry?.binding === undefined) return false;
    const token = entry.binding.bindingId;
    this.#byToken.delete(token);
    if (this.#activeByAffordance.get(entry.affordanceId) === token) {
      this.#promoteNewest(entry.affordanceId);
    }
    return true;
  }

  #bindingEntry(binding: ActionBindingRef): RegistryEntry | undefined {
    const entry = this.#byToken.get(binding.bindingId);
    if (entry?.binding === undefined) return undefined;
    if (entry.binding !== binding) return undefined;
    return entry;
  }

  #waiting(affordanceId: string, group: string | undefined): RegistryEntry | undefined {
    return this.#partsOf.get(affordanceId)?.find((entry) => entry.waits && entry.group === group);
  }

  /** `left` is out of the book. The newest of the parts that stay runs from now on. */
  #wakeTheOneBefore(left: RegistryEntry): void {
    const stay = this.#partsOf.get(left.affordanceId)!.filter((entry) => entry !== left);
    const newest = stay.at(-1);
    if (newest === undefined) this.#partsOf.delete(left.affordanceId);
    else {
      delete newest.waits;
      this.#partsOf.set(left.affordanceId, stay);
    }
  }

  #activeRegistration(affordanceId: string): RegistryEntry | undefined {
    const token = this.#activeByAffordance.get(affordanceId);
    return token === undefined ? undefined : this.#byToken.get(token);
  }

  #promoteNewest(affordanceId: string): void {
    let newest: string | undefined;
    for (const [token, entry] of this.#byToken) {
      if (entry.affordanceId === affordanceId) newest = token;
    }
    this.#servedBy(affordanceId, newest);
  }

  /** Another connection is another button. A row is named by the press itself, so nobody takes it for another one. */
  #servedBy(key: string, token: string | undefined): void {
    if (token === undefined) this.#activeByAffordance.delete(key);
    else this.#activeByAffordance.set(key, token);
    if (key === baseActionId(key)) this.renewals.renew(key);
  }
}
