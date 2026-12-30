/**
 * lintGraph — STATIC stale-logic detection over a navigation graph.
 *
 * The graph is a second artifact you maintain alongside the real app; as the
 * app evolves the graph drifts from it. This function reads ONLY the compiled
 * graph (no app, no run, no test code) and reports the structural drift it can
 * prove from the graph alone: a control gated on state nothing produces, a
 * guard that can never be true, a journey that can never finish, a page nothing
 * can reach. It is the cheap CI gate — run it on every commit.
 *
 * Two design commitments:
 * 1. It SURFACES, never dictates. Every finding names what drifted and where,
 *    and states the two remedies — update the graph to match the app, or treat
 *    it as a sign the app changed by mistake. The choice is the team's.
 * 2. It never cries "dead" over something it cannot prove. A guard key that no
 *    action writes is only a WARNING by default (the app may seed it from
 *    outside). Declare `initialState` + `externalKeys` and the linter knows the
 *    whole producible set — then a truly unproducible key becomes an ERROR.
 *
 * Honest boundary: this reasons about which state KEYS move, never their
 * VALUES (effect.writes is keys-only). It cannot catch an action that writes
 * the right key with a wrong value a downstream guard rejects — that is the
 * job of the runtime harness (testApp's effectVerified). And it cannot know
 * the app REMOVED a page or handler; only the driven harness sees that (a node
 * that never mounts). Pure graph-consistency, not an integration guarantee.
 *
 * Layer note: imports ONLY compiled-graph types + the shared guard helpers.
 * It never imports Session (which pulls in the footprint engine), so a
 * lint-only CI step stays engine-free and tree-shakeable.
 */
import type { NavigationGraphSpec } from '../../atom/types.js';
import type { NavigationGraph } from '../../tree/types.js';
import { stepDependencies } from '../../graph/step-deps.js';
import { unsatisfiableKeys } from './satisfiable.js';
import { yesWithoutReads } from './yes-without-reads.js';

export type LintSeverity = 'error' | 'warning' | 'info';

export type LintCode =
  | 'dangling-guard-key'
  | 'unsatisfiable-guard'
  | 'uncompletable-journey'
  | 'journey-step-order'
  | 'journey-step-cycle'
  | 'unreachable-page'
  | 'dead-end-page'
  | 'unconsumed-write'
  | 'waypoint-page'
  | 'ambiguous-binding'
  | 'unevidenceable-tab'
  | 'yes-without-reads';

export interface LintFinding {
  code: LintCode;
  severity: LintSeverity;
  /** Plain-language statement of what drifted or is wrong. */
  message: string;
  /** The two consumer remedies — surfaced, never dictated. */
  remedy: string;
  /** The action (affordance) the finding is about, when it is action-scoped. */
  affordance?: string;
  /** The journey the finding is about, when journey-scoped. */
  journey?: string;
  /** The page the finding is about, when page-scoped. */
  page?: string;
  /** The state key(s) implicated. */
  keys?: string[];
}

export interface LintOptions {
  /**
   * The keys (or a sample object) the app guarantees before any action runs —
   * the initial projected state. Supplying it lets the linter PROMOTE
   * "gated on a key nothing produces" from a warning to an error: with the
   * initial world known, an unproducible key is provably dead.
   */
  initialState?: string[] | Record<string, unknown>;
  /**
   * Keys supplied from OUTSIDE the graph's own writes (a server push, a store
   * the app seeds, a parent app). Listed here they count as producible, so a
   * guard over them is not flagged as dangling.
   */
  externalKeys?: string[];
  /** Which page the app starts on (default: the first declared page). */
  startPage?: string;
}

const REMEDY_ACTION =
  'Two ways to resolve, your call: update the graph so it matches the app (adjust or drop this guard/effect), ' +
  'or treat it as a sign the app changed by mistake and revert that change. This check only surfaces the drift.';
const REMEDY_PAGE =
  'Two ways to resolve, your call: add an action that reaches/leaves this page (or remove the page if the app dropped it), ' +
  'or confirm it is reached another way (a deep link the app syncs). This check only surfaces the drift.';
const REMEDY_WRITE =
  "If the app genuinely uses this write (for its own UI, not for gating), leave it. If it's a leftover from removed " +
  'logic, drop it from the graph. Either way, the choice is yours.';

/** Quote a key list for a message: `a`, `b` and `c`. */
function list(keys: string[]): string {
  const quoted = keys.map((k) => `“${k}”`);
  if (quoted.length <= 1) return quoted.join('');
  return `${quoted.slice(0, -1).join(', ')} and ${quoted[quoted.length - 1]}`;
}

/**
 * Report every stale-logic drift provable from the graph alone. Returns an
 * empty array for a clean graph. Advisory by default; pass initialState +
 * externalKeys to promote provably-dead findings to errors.
 */
export function lintGraph(graph: NavigationGraph, opts?: LintOptions): LintFinding[] {
  const spec: NavigationGraphSpec = graph.spec;
  const affordances = spec.affordances;
  const affList = Object.values(affordances);
  const findings: LintFinding[] = [];

  const initialKeys = Array.isArray(opts?.initialState)
    ? opts.initialState
    : opts?.initialState
      ? Object.keys(opts.initialState)
      : [];
  const externalKeys = opts?.externalKeys ?? [];
  // "Grounded" = the consumer told us the world outside the graph's own writes,
  // so an unproducible key is provably dead (error), not merely unproven (warn).
  // Declaring initialState AT ALL grounds it — even `{}` says "nothing is seeded".
  const grounded = opts?.initialState !== undefined || externalKeys.length > 0;

  const writeKeys = new Set<string>();
  for (const aff of affList) for (const key of aff.effect?.writes ?? []) writeKeys.add(key);
  const producible = new Set<string>([...writeKeys, ...initialKeys, ...externalKeys]);

  // --- 1. dangling guard key: gated on state nothing produces ----------------
  for (const aff of affList) {
    const dangling = Object.keys(aff.guard ?? {}).filter((key) => !producible.has(key));
    if (dangling.length > 0) {
      findings.push({
        code: 'dangling-guard-key',
        severity: grounded ? 'error' : 'warning',
        affordance: aff.id,
        keys: dangling,
        message: grounded
          ? `Action “${aff.id}” is gated on ${list(dangling)}, which nothing produces — no action writes it, and you did not list it in the initial or external state. This action can never become available.`
          : `Action “${aff.id}” is gated on ${list(dangling)}, which no action in the graph writes. If the app seeds it from initial or external state that is fine — declare initialState/externalKeys to confirm; otherwise the gate can never pass.`,
        remedy: REMEDY_ACTION,
      });
    }
  }

  // --- 2. unsatisfiable guard: operators that can never be jointly true ------
  for (const aff of affList) {
    for (const { key, reason } of unsatisfiableKeys(aff.guard)) {
      findings.push({
        code: 'unsatisfiable-guard',
        severity: 'error',
        affordance: aff.id,
        keys: [key],
        message: `Action “${aff.id}” has a guard on “${key}” that can never be true (${reason}) — the control it maps to can never light up.`,
        remedy: REMEDY_ACTION,
      });
    }
  }

  // --- 3/4/5. journey completability, step order, and cycles -------------------
  for (const journey of Object.values(spec.journeys)) {
    const steps = journey.steps;
    const producedSoFar = new Set<string>([...initialKeys, ...externalKeys]);
    for (let i = 0; i < steps.length; i++) {
      const stepId = steps[i];
      const aff = affordances[stepId];
      /* v8 ignore next -- unreachable: buildNavigationGraph refuses a journey step that matches no action ("step 'x' matches no action"), so every id in `steps` resolves by the time a graph exists to lint. */
      if (!aff) continue;
      for (const guardKey of Object.keys(aff.guard ?? {})) {
        if (producedSoFar.has(guardKey)) continue;
        const laterWriter = steps
          .slice(i + 1)
          .find((other) => (affordances[other]?.effect?.writes ?? []).includes(guardKey));
        if (laterWriter) {
          findings.push({
            code: 'journey-step-order',
            severity: 'warning',
            journey: journey.id,
            affordance: stepId,
            keys: [guardKey],
            message: `In journey “${journey.id}”, step “${stepId}” needs “${guardKey}”, but the step that produces it (“${laterWriter}”) is listed after it. As ordered, this step is blocked when the journey reaches it.`,
            remedy: REMEDY_ACTION,
          });
        } else if (!producible.has(guardKey)) {
          findings.push({
            code: 'uncompletable-journey',
            severity: grounded ? 'error' : 'warning',
            journey: journey.id,
            affordance: stepId,
            keys: [guardKey],
            message: `Journey “${journey.id}” can never finish: step “${stepId}” is gated on “${guardKey}”, which nothing produces (no step writes it, and it is not in the initial/external state).`,
            remedy: REMEDY_ACTION,
          });
        }
      }
      for (const written of aff.effect?.writes ?? []) producedSoFar.add(written);
    }
    // Order-insensitive reachability from the grounded state: a step becomes
    // runnable once all its guard keys are available, accumulating writes. A key
    // supplied by initialState/externalKeys — or by an earlier step — breaks a
    // structural "cycle" that is not actually a deadlock.
    const runnable = new Set<string>();
    const reachable = new Set<string>([...initialKeys, ...externalKeys]);
    for (let changed = true; changed; ) {
      changed = false;
      for (const stepId of steps) {
        if (runnable.has(stepId)) continue;
        if (Object.keys(affordances[stepId]?.guard ?? {}).every((key) => reachable.has(key))) {
          runnable.add(stepId);
          for (const written of affordances[stepId]?.effect?.writes ?? []) reachable.add(written);
          changed = true;
        }
      }
    }
    // A true deadlock: two steps each need state the other writes AND neither is
    // reachable from grounded state on its own.
    for (const stepId of steps) {
      if (runnable.has(stepId)) continue;
      const deps = stepDependencies(affordances, steps, stepId);
      for (const dep of deps) {
        if (
          !runnable.has(dep.affordanceId) &&
          stepId < dep.affordanceId && // report each pair once
          stepDependencies(affordances, steps, dep.affordanceId).some((d) => d.affordanceId === stepId)
        ) {
          findings.push({
            code: 'journey-step-cycle',
            severity: 'error',
            journey: journey.id,
            keys: [...new Set(dep.viaKeys)],
            message: `Journey “${journey.id}” has steps “${stepId}” and “${dep.affordanceId}” that each need state the other writes — a dependency cycle, so neither can go first.`,
            remedy: REMEDY_ACTION,
          });
        }
      }
    }
  }

  // --- 6/7. page reachability ------------------------------------------------
  const pageIds = Object.keys(spec.pages);
  const startPage = opts?.startPage ?? pageIds[0];
  const navTargets = new Set<string>();
  for (const aff of affList) if (aff.effect?.navigatesTo) navTargets.add(aff.effect.navigatesTo);
  // Collected here, judged ONCE below against a floor.
  const waypoints = pageIds.filter((id) => {
    const onPage = affList.filter((a) => a.on.includes(id));
    return onPage.length > 0 && onPage.every((a) => a.effect?.navigatesTo !== undefined);
  });

  for (const pageId of pageIds) {
    if (pageId !== startPage && !navTargets.has(pageId)) {
      findings.push({
        code: 'unreachable-page',
        severity: 'warning',
        page: pageId,
        message: `Page “${pageId}” is not the start page and no action navigates to it — nothing in the graph can reach it.`,
        remedy: REMEDY_PAGE,
      });
    }
    if (pageIds.length > 1) {
      const leaves = affList.some(
        (aff) => aff.on.includes(pageId) && aff.effect?.navigatesTo && aff.effect.navigatesTo !== pageId,
      );
      if (!leaves) {
        findings.push({
          code: 'dead-end-page',
          severity: 'info',
          page: pageId,
          message: `Page “${pageId}” has no action that navigates away — once here, the graph offers no way out.`,
          remedy: REMEDY_PAGE,
        });
      }
    }
  }

  // --- 8. unconsumed write: a declared write no guard ever reads --------------
  const readKeys = new Set<string>();
  for (const aff of affList) for (const key of Object.keys(aff.guard ?? {})) readKeys.add(key);
  for (const journey of Object.values(spec.journeys)) {
    for (const key of Object.keys(journey.precondition ?? {})) readKeys.add(key);
  }
  for (const aff of affList) {
    const orphan = (aff.effect?.writes ?? []).filter((key) => !readKeys.has(key));
    if (orphan.length > 0) {
      findings.push({
        code: 'unconsumed-write',
        severity: 'info',
        affordance: aff.id,
        keys: orphan,
        message: `Action “${aff.id}” declares it writes ${list(orphan)}, but no guard anywhere reads ${orphan.length > 1 ? 'them' : 'it'} — the write does nothing for planning (the app UI may still use it).`,
        remedy: REMEDY_WRITE,
      });
    }
  }

  // ── Layers are evidence; capabilities are where the work stops ──────────
  //
  // A page whose every action only moves somewhere else is a WAYPOINT: a step in
  // a route, not a place a person gets an answer. ONE of those is a hub — a menu,
  // a landing page — and entirely correct, which is why this says nothing about a
  // single one. Several, and most of the map, is the shape of a graph partitioned
  // by structure rather than by what somebody came to do: the map grows, every
  // question crosses more of it, and none of the extra nodes is where anything is
  // decided.
  //
  // The floor is the whole design. An advisory that fires on an ordinary graph is
  // one people learn to scroll past, which costs more than not having it.
  if (waypoints.length >= 3 && waypoints.length * 2 >= pageIds.length) {
    findings.push({
      code: 'waypoint-page',
      severity: 'info',
      message:
        `${waypoints.length} of ${pageIds.length} pages (${waypoints.join(', ')}) have ` +
        `actions that ONLY navigate elsewhere — nothing on them does anything a person ` +
        `came for.`,
      remedy:
        'A hub or a menu is legitimately this shape. When most of the map is, the graph ' +
        'may be partitioned by structure rather than by intent — the places where work ' +
        'STOPS with an answer are the ones worth being nodes.',
    });
  }

  // ── An address that names two things is not an address ──────────────────
  //
  // An element binding is a (role, name) pair — the SAME pair an agent reads out
  // of the accessibility tree and a screen reader announces. That is the point of
  // binding this way: one identity serves the person, the agent, the test and the
  // graph.
  //
  // It is also the oldest defect in this library's family. Two affordances on one
  // page bound to the same role and name is a FOLD: the sensor keys them
  // identically, and whichever the resolver reaches first wins — silently, and
  // differently between renders. Two "Delete" buttons on one screen is not exotic,
  // it is Tuesday.
  //
  // Error, not advisory. A collision check belongs in the same change as the
  // address it guards, and this one arrives late: the binding shape has been
  // (role, name) all along.
  const seen = new Map<string, string[]>();
  for (const aff of affList) {
    const b = aff.binding;
    if (b?.kind !== 'element') continue;
    for (const page of aff.on) {
      const key = `${page}\u0000${b.locator.role}\u0000${b.locator.name.trim().toLowerCase()}`;
      const bucket = seen.get(key);
      if (bucket) bucket.push(aff.id);
      else seen.set(key, [aff.id]);
    }
  }
  for (const [key, ids] of seen) {
    if (ids.length < 2) continue;
    const [page, role, name] = key.split('\u0000');
    findings.push({
      code: 'ambiguous-binding',
      severity: 'error',
      page,
      message:
        `On page “${page}”, ${ids.length} actions (${ids.join(', ')}) all bind to the same ` +
        `control — role “${role}”, name “${name}”. One address cannot name two things: the ` +
        `sensor keys them identically and whichever resolves first wins, silently.`,
      remedy:
        'Give the controls distinct accessible names — which also makes them distinguishable ' +
        'to a screen reader and to an agent reading the accessibility tree — or bind the ' +
        'ambiguous one through a different gesture.',
    });
  }

  // ── A tab bucket is a claim about WHERE THE READER IS ───────────────────
  //
  // `areas` coexist and `modals` mask; a `tabs` bucket says something neither
  // of them says — at most ONE of these is the one you are looking at. That is
  // a position claim, and position below the page comes from EVIDENCE: a fire
  // that lands on the node, or a sync that names it.
  //
  // What this can prove from the graph alone is the half that is authored: a
  // tab that no declared control can ever reach INTO — nothing lives in it, and
  // nothing anywhere binds to it as a tab switch. Such a tab is a label. It
  // tracks presence and it narrows guards; it never says where anybody is, and
  // "You are on" stops at the page while the reader is somewhere the map can
  // name and does not.
  //
  // What it CANNOT see is the cure, because every cure is a runtime call:
  // `session.observeFocus('page.tab')`, a fire that lands inside the tab, or a
  // mount that declares the tab's controls when the panel renders. So this is a
  // note, never an error — an app that observes the deepest container on screen
  // has already handled it, and the message says so rather than nagging.
  // Grouped per bucket for the same reason: four barren tabs are one design
  // decision, not four defects.
  //
  // THE FLOOR. A page that declares no controls of its own is not authored
  // here at all — it is a live-store or mount-declared app whose whole action
  // surface arrives at runtime (the live-desk demo is exactly that), and every
  // tab in it would be barren on paper while being perfectly wired in life.
  // Saying anything there would be noise on the one shape that can never be
  // judged statically, so the note is reserved for a page that DOES author
  // controls and authors them beside its tabs rather than inside them.
  const actionNodePaths = new Set<string>();
  for (const paths of Object.values(graph.actionNodes)) for (const path of paths) actionNodePaths.add(path);
  const tabTargets = new Set<string>();
  for (const aff of affList) if (aff.binding?.kind === 'tab') tabTargets.add(aff.binding.target);

  const holdsAnAction = (path: string): boolean =>
    [...actionNodePaths].some((held) => held === path || held.startsWith(`${path}.`));

  const barrenByParent = new Map<string, string[]>();
  for (const node of Object.values(graph.nodes)) {
    if (node.kind !== 'tab') continue;
    if (holdsAnAction(node.path) || tabTargets.has(node.path)) continue;
    if (!holdsAnAction(node.page)) continue; // the page authors nothing — see THE FLOOR above
    /* v8 ignore next -- the `?? node.page` arm is unreachable: walkNode only ever passes a null parent for a PAGE, so a node of kind 'tab' always carries the container that declared it. It names the bucket this tab would be grouped under rather than reading a key off null. */
    const parent = node.parent ?? node.page;
    barrenByParent.set(parent, [...(barrenByParent.get(parent) ?? []), node.path]);
  }
  for (const [parent, barren] of barrenByParent) {
    findings.push({
      code: 'unevidenceable-tab',
      severity: 'info',
      page: graph.nodes[parent].page,
      message:
        `“${parent}” declares ${barren.length === 1 ? 'a tab' : `${barren.length} tabs`} ` +
        `(${list(barren)}) that nothing in the graph can put the cursor inside: no action lives ` +
        `in ${barren.length === 1 ? 'it' : 'them'}, and no control binds to ` +
        `${barren.length === 1 ? 'it' : 'them'} as a tab switch. As authored ` +
        `${barren.length === 1 ? 'it tracks' : 'they track'} presence, never position — ` +
        `“You are on” stops at “${graph.nodes[parent].page}”.`,
      remedy:
        'Sync pages; observe the deeper place: session.observeFocus(<the tab path>) when the app ' +
        'flips the tab is what puts the reader inside it (session.show(...) says which tab is ' +
        'VISIBLE; observeFocus says where the READER is, and neither moves the cursor). Or move ' +
        'the tab’s own controls under it, so a fire lands there. If your app already observes the ' +
        'tab, this note is handled — a static check cannot see a runtime call.',
    });
  }

  return [...findings, ...yesWithoutReads(affList)];
}

const SEVERITY_RANK: Record<LintSeverity, number> = { error: 3, warning: 2, info: 1 };

/** A plain-text report of the findings, most severe first. Empty string when clean. */
export function formatFindings(findings: LintFinding[]): string {
  if (findings.length === 0) return '';
  const ordered = [...findings].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return ordered
    .map((f) => {
      const where = f.affordance ?? f.journey ?? f.page ?? '';
      return `[${f.severity.toUpperCase()}] ${f.code}${where ? ` (${where})` : ''}\n  ${f.message}\n  → ${f.remedy}`;
    })
    .join('\n\n');
}

/**
 * Throw if the graph has stale-logic findings at or above `failOn` (default
 * 'error'). The opt-in CI gate: `expectNoStaleLogic(graph, { initialState })`
 * fails a commit that drifts the graph. Report-by-default stays the norm —
 * call lintGraph directly to inspect without failing.
 */
export function expectNoStaleLogic(
  graph: NavigationGraph,
  opts?: LintOptions & { failOn?: LintSeverity },
): void {
  const failOn = opts?.failOn ?? 'error';
  const threshold = SEVERITY_RANK[failOn];
  const findings = lintGraph(graph, opts);
  const failing = findings.filter((f) => SEVERITY_RANK[f.severity] >= threshold);
  if (failing.length > 0) {
    throw new Error(
      `hcifootprint: the navigation graph has ${failing.length} stale-logic finding(s) at or above ${failOn}:\n\n` +
        formatFindings(failing),
    );
  }
}
