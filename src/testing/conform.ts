/**
 * conformSource — A SOURCE ADAPTER CANNOT SILENTLY DROP A DECLARABLE FIELD.
 *
 * A graph source threads somebody else's declaration through copy points.
 * `fromRoutes` reads a route table, `fromJourneys` a journey list, `fromLiveStore`
 * an action store — and every one of them copies a declared field from the app's
 * shape into the library's, by hand, one field at a time. So does every source an
 * app writes for itself, which is the door this exists for.
 *
 * A DROPPED FIELD DOES NOT ERROR. It compiles, it serves, and it looks like a
 * working integration: the app declares `verify`, the agent never sees it, and
 * nothing anywhere says so. Reported from the field — one integration's seam was
 * found dropping FOUR declared fields silently, and one of those had already been
 * fixed at one copy point and was still being dropped at the next, because a fix
 * at one seam proves nothing about the one after it. That is the bug class this
 * makes structurally impossible for any source that runs it.
 *
 * THE MANIFEST IS THE POINT. {@link DECLARABLE_ACTION_FIELDS} is the canonical
 * list of everything an action declaration may carry, and it is COMPILE-LOCKED:
 * add a field to `ActionDef` — or to either of its two extension points, the
 * root-level multi-attach `on` and the mount-time `handler` — without listing it
 * here, and the build stops NAMING the field. A manifest that can drift is a
 * manifest that will, and a conformance checker reading a stale manifest is the
 * same silence one level up.
 *
 * TWO SEAMS, because a field can survive one and die at the next:
 * - `'compile'` — did the declaration reach the compiled record the graph holds
 *   for this action (its affordance)?
 * - `'serve'` — can an agent read it, in what an action list offers it
 *   (`joinActionList`)?
 *
 * A dropped field is reported ONCE, at the seam that lost it. A declaration that
 * never compiled cannot reach an offer either, and saying so twice would send
 * the reader to two places for one fix.
 *
 * WHAT THIS DOES NOT TEST: the library's own presence laws. `blockedBecause` is
 * told only while a control is off, `when` only while it does not hold,
 * `humanDecides` as three words behind the sentence. The fixture puts every field
 * in the state the library PROMISES to tell it in and then asks one question —
 * did the ADAPTER's threading survive. Whether the law itself is right is what the
 * rest of the suite is for. Where a law couples two fields (a blocked sentence
 * needs a switched-off control) the coupling is stated at the field, and a source
 * that drops one honestly loses both.
 *
 * WHAT A FIELD/SEAM PAIR WITH NOTHING TO READ COSTS: a sentence. Every excluded
 * pair carries its reason in `report.excluded`, because a checker whose pass is
 * partly vacuous and does not say which part is the exact silence it exists to
 * end.
 *
 * ```ts
 * import { expectConformance } from 'hcifootprint/testing';
 *
 * // Hand it the one-line FACTORY: the helper supplies the declaration, then goes
 * // looking for it. A finished source is a snapshot with no input door, so it
 * // could only ever be asked the narrower question (see SourceUnderTest).
 * expectConformance((fixture) => fromLiveStore(fixture.store));
 * ```
 */
import { createActions, createTrail } from 'foottrailjs';
import type { Offer } from 'foottrailjs';
import { nameFor } from '../action-list/beginning.js';
import { joinActionList } from '../action-list/join.js';
import { buildNavigationGraph } from '../tree/appmap.js';
import type {
  Affordance,
  AvailableEdge,
  Effect,
  Journey,
  NavigationGraphSpec,
} from '../atom/types.js';
import type { ActionDef, JourneyDef, NavigationGraphDef, PageNodeDef } from '../tree/types.js';
import type { RegisteredActionDef } from '../traverse/action-group.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import type { GraphSource, JourneysSource, LiveAction, LiveActionStore, LiveSource, RoutesSource } from '../graph/sources/types.js';
// Type-only, for the page manifest's compile lock below: `typeof fromRoutes` names
// the route table's REAL shape, so that manifest tracks the factory instead of a
// hand copy of it. Erased at build — this drags no module in.
import type { fromRoutes } from '../graph/sources/from-routes.js';
// Same rule, for the second door into the same source kind: the fixture hands a
// route TREE to fromReactRouter, and this names its shape without importing it.
import type { RouteObjectLike } from '../graph/sources/from-react-router.js';

// ---------------------------------------------------------------------------
// The manifest — compile-locked so it cannot drift
// ---------------------------------------------------------------------------

/**
 * Everything an action declaration may carry: `ActionDef` PLUS its two extension
 * points — the root-level multi-attach `on` (a graph definition's own `actions:`
 * block) and the mount-time `handler` (`RegisteredActionDef`). Derived from both
 * rather than re-typed, so a field added at either door lands here by itself.
 */
export type FullActionDef = RegisteredActionDef & Partial<NonNullable<NavigationGraphDef['actions']>[string]>;

/**
 * THE CANONICAL DECLARABLE-FIELD MANIFEST — every field a source must thread, in
 * one list, so "did you carry all of it?" becomes a question with an answer.
 *
 * The lock below is what makes it trustworthy: this list cannot fall behind
 * {@link FullActionDef} without the build failing and naming the missing field.
 */
export const DECLARABLE_ACTION_FIELDS = [
  'does',
  'binding',
  'when',
  'enabledWhen',
  'blockedBecause',
  'writes',
  'reads',
  'goTo',
  'confirm',
  'input',
  'verify',
  'humanDecides',
  'concurrency',
  'principalPolicy',
  'observability',
  'role',
  'on',
  'handler',
] as const satisfies readonly (keyof FullActionDef)[];

/** One field name from {@link DECLARABLE_ACTION_FIELDS}. */
export type DeclarableActionField = (typeof DECLARABLE_ACTION_FIELDS)[number];

/**
 * THE COMPILE LOCK. A field on `ActionDef` (or on either extension point) that the
 * manifest does not list makes `Unlisted` a real union, and this assignment stops
 * the build with the field's own name in the error:
 *
 *   Type 'true' is not assignable to type
 *   '["field missing from DECLARABLE_ACTION_FIELDS", "myNewField"]'
 *
 * A type-level check rather than a runtime one, because the failure has to land on
 * the author who added the field, at build — not on a consumer at run time.
 */
type Unlisted = Exclude<keyof FullActionDef, DeclarableActionField>;
/** The lock is the TYPE; the value exists only so the compiler has to check it. */
const MANIFEST_COMPLETE: Unlisted extends never
  ? true
  : ['field missing from DECLARABLE_ACTION_FIELDS', Unlisted] = true;
void MANIFEST_COMPLETE;

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

/** Where a declaration is read: in the compiled affordance, or in what an agent is offered. */
export type ConformanceSeam = 'compile' | 'serve';

export interface ConformanceReport {
  /**
   * Every declared field the source did not thread through, named with the seam
   * that lost it. Empty is the whole pass condition.
   */
  dropped: { field: string; seam: ConformanceSeam }[];
  /** The field/seam pairs this run actually put to the test — the pass's denominator. */
  checked: { field: string; seam: ConformanceSeam }[];
  /**
   * The field/seam pairs there was nothing to read at, each with the stated
   * reason. A pass is never silent about the part of itself that was vacuous.
   */
  excluded: { field: string; seam: ConformanceSeam; because: string }[];
}

// ---------------------------------------------------------------------------
// The fixture — one distinguishable sentinel per field, in the state the library
// promises to serve it in
// ---------------------------------------------------------------------------

/**
 * The declaration `conformSource` feeds through a source, plus a ready-made input
 * per source kind. Handed to the BUILDER form, which is how a source under test
 * receives a declaration the helper already knows by heart.
 */
export interface ConformanceFixture {
  /** The page the fixture action lives on. */
  page: string;
  /** A second page, so the fixture's `goTo` names a destination that really exists. */
  destination: string;
  /** The fixture action's leaf name. */
  name: string;
  /** The fixture action's qualified id on the compiled graph (`page.name`). */
  actionId: string;
  /** Every declarable field, populated with a distinguishable sentinel. */
  action: FullActionDef;
  /** A live action store publishing exactly the fixture action — for a live source. */
  store: LiveActionStore;
  /** A route table naming both fixture pages — for a routes source. */
  routes: Record<string, { route: string; does: string }>;
  /**
   * The same two pages as a nested route TREE — for a route-tree source
   * (`fromReactRouter`). DERIVED from {@link ConformanceFixture.routes} rather
   * than written out again, so the two inputs cannot describe different pages:
   * each route carries its label in the handle and lets the factory transcribe
   * the page name from the address, which is exactly the round-trip the routes
   * seam then reads back.
   */
  routeObjects: readonly RouteObjectLike[];
  /** A journey list whose one journey steps through the fixture action — for a journeys source. */
  journeys: Record<string, JourneyDef>;
  /** The journey id in {@link ConformanceFixture.journeys}. */
  journeyId: string;
  /**
   * The projected state the run begins with: the guard PASSES (so the action can
   * be reached at all) and `enabledWhen` FAILS (so it is switched off, the only
   * condition under which a blocked sentence is ever told).
   */
  state: Record<string, unknown>;
}

const DEFAULT_PAGE = 'conformance';
const GRAPH_ID = 'source-conformance';
/**
 * The one no-op this module needs, in two places that both want nothing to
 * happen: the fixture's handler (conformance never FIRES the action — the field
 * only has to be threaded and mounted) and the session's warning sink (a
 * conformance run must not write to somebody's console about a fixture they never
 * wrote).
 */
const noop = (): undefined => undefined;
/** The key the fixture's `when` and the fixture journey's precondition both read. */
const GUARD_KEY = 'conformance.here';
/** The key `enabledWhen` reads — seeded false, so the fixture row is switched off. */
const ENABLED_KEY = 'conformance.enabled';

/**
 * The second page's own segment. One constant, three readings: the flat table's
 * route (`/page/elsewhere`), the route tree's relative `path`, and the page NAME
 * a route-tree source transcribes from that address (`page-elsewhere`) — so the
 * two inputs cannot come to describe different pages.
 */
const LEAF = 'elsewhere';

function makeFixture(page: string): ConformanceFixture {
  const destination = `${page}-${LEAF}`;
  const name = 'conformance-action';
  const journeyId = 'conformance-journey';
  const action: FullActionDef = {
    does: 'Conformance fixture: an action carrying every declarable field',
    // A programmatic gesture — a real binding with nothing for an authoring gate
    // to refuse, so a dropped `binding` is the only way this can go missing.
    binding: { kind: 'programmatic', provider: 'conformance-fixture' },
    when: { [GUARD_KEY]: { eq: true } },
    enabledWhen: { [ENABLED_KEY]: { eq: true } },
    blockedBecause: {
      says: 'The conformance fixture holds this control off on purpose',
      clearedBy: 'app',
    },
    writes: ['conformance.written'],
    reads: ['conformance.read'],
    goTo: destination,
    confirm: true,
    input: { type: 'object', properties: { note: { type: 'string' } } },
    verify: { 'conformance.written': { eq: true } },
    humanDecides: {
      about: 'the conformance fixture decision',
      doneWhen: { 'conformance.decided': { eq: true } },
    },
    // An enforcement declaration, in a shape both authoring doors accept. The
    // fixture never FIRES, so nothing here can refuse anything — the question at
    // both seams is only whether the declaration was threaded.
    concurrency: { mode: 'single-flight', scope: 'payload' },
    // Who may act, whose choice it is, and whether a yes is required — all three
    // populated, because a source that threads one of them and drops the other
    // two would otherwise pass.
    principalPolicy: { mayInvoke: ['human'], decisionOwner: 'human', requiresHumanApproval: true },
    // 'external' rather than 'postcondition', and the reason is this harness's
    // own job: two of the five words are COUPLED to another declaration
    // ('postcondition' needs a `verify`, 'navigation' needs a `goTo`) and the
    // authoring doors refuse an incoherent pair. A fixture built on a coupled
    // word would turn "this source drops `verify`" — the exact bug this module
    // exists to REPORT — into a GraphValidationError thrown from the compiler,
    // and a checker that crashes on the defect it was written to name is a
    // checker that names nothing. 'external' couples to nothing.
    observability: 'external',
    role: 'submit',
    on: [page],
    handler: noop,
  };
  // The live row carries the declaration MINUS `on`: a live action names one
  // `node`, and the compiled affordance's `on` is derived from that node's page.
  const { on: _on, ...forLiveStore } = action;
  const liveAction: LiveAction = { node: page, name, ...forLiveStore };
  const routes = {
    [page]: { route: `/${page}`, does: 'The conformance fixture page' },
    [destination]: { route: `/${page}/${LEAF}`, does: 'The conformance fixture destination' },
  };
  return {
    page,
    destination,
    name,
    actionId: `${page}.${name}`,
    action,
    store: {
      subscribe: () => () => undefined,
      actions: () => [liveAction],
    },
    routes,
    // The same two pages, nested: the child's address composes through the
    // parent's, and each page NAMES ITSELF by transcription from that address —
    // the route-tree door's own contract, exercised rather than described.
    routeObjects: [
      {
        path: routes[page].route,
        handle: { hcifootprint: { does: routes[page].does } },
        children: [{ path: LEAF, handle: { hcifootprint: { does: routes[destination].does } } }],
      },
    ],
    journeys: {
      [journeyId]: {
        does: 'Conformance fixture: a journey carrying every declarable field',
        steps: [name],
        when: { [GUARD_KEY]: { eq: true } },
      },
    },
    journeyId,
    state: {
      [GUARD_KEY]: true,
      [ENABLED_KEY]: false,
      'conformance.written': false,
      'conformance.decided': false,
    },
  };
}

/** The fixture action as a plain `ActionDef` — what a graph definition's `actions:` block accepts. */
function actionForDef(fixture: ConformanceFixture): ActionDef {
  const { on: _on, handler: _handler, ...def } = fixture.action;
  return def;
}

// ---------------------------------------------------------------------------
// Reading a value at a seam
// ---------------------------------------------------------------------------

interface ActionProbe {
  affordance: Affordance;
  edge: AvailableEdge;
  /** What an agent is offered, as the fixture stands. */
  offer: Offer;
  /** The same once its guard does not hold. */
  shut: Offer;
}

interface JourneyProbe {
  compiled: Journey;
  expected: JourneyDef;
  /** The step id the fixture journey's suffix resolves to. */
  stepId: string;
}

interface PageProbe {
  compiled: { route?: string; description?: string };
  expected: PageNodeDef;
}

/** A seam either has a reader, or a stated reason there is nothing to read there. */
type SeamCheck<P> = ((probe: P) => boolean) | { because: string };

interface FieldChecks<P> {
  compile: SeamCheck<P>;
  serve: SeamCheck<P>;
}

/**
 * Structural equality by bytes. Every value compared here is either a
 * structuredClone of the declaration or a detached render of it, so key order is
 * preserved and a string compare is exact — and an absent value never matches a
 * present one, which is the whole question being asked.
 */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** An affordance's effect, or an empty one — `writes` and `goTo` share that field. */
function effectOf(affordance: Affordance): Effect {
  return affordance.effect ?? {};
}

/** One thing that stands in the way of an action, as a list tells it. */
interface InTheWay {
  readonly reason: string;
  readonly evidence?: readonly object[];
  readonly blockedBecause?: unknown;
}

function inTheWay({ why = [] }: Offer, reason: string): InTheWay | undefined {
  return (why as readonly InTheWay[]).find((each) => each.reason === reason);
}

/** Whether it names a condition on this key of the state. */
function isAbout(held: InTheWay | undefined, key: string): boolean {
  return held?.evidence?.some((condition) => key in condition) === true;
}

/**
 * The session's MERGED spec — the compiled record it holds for every action, the
 * ones a live source declared at mount included.
 *
 * `Session.spec` is protected on purpose: what a consumer reads is the
 * projection of it, never the raw spec. Reading the compiled record is this
 * helper's entire job at the compile seam, and there is no other door to it — a live
 * source's declaration lands on a session-private overlay by design, so the
 * graph's own spec does not hold it. The reach is stated here rather than hidden,
 * and it stays inside the library that owns the class.
 */
function mergedSpec(session: InteractionSession): NavigationGraphSpec {
  return (session as unknown as { spec: NavigationGraphSpec }).spec;
}

/**
 * Run one field table against one probe, folding the three lists.
 *
 * `probe === null` means no declaration exists to read AT ALL — the source
 * contributed nothing the graph compiled. Every field it was meant to carry is
 * dropped at both seams: one answer, rather than fourteen guesses about which
 * copy point lost it.
 */
function diff<P>(
  checks: Record<string, FieldChecks<P>>,
  probe: P | null,
  prefix: string,
  report: ConformanceReport,
): void {
  for (const field of Object.keys(checks)) {
    const name = `${prefix}${field}`;
    // ONE ROW PER DROPPED FIELD, at the seam that LOST it. A declaration that
    // never reached the compiled record cannot reach an offer either, and
    // reporting that twice would put the reader in two places at once — the fix
    // is at the first seam, so that is the one the report names.
    let lost: ConformanceSeam | null = null;
    for (const seam of ['compile', 'serve'] as const) {
      const check = checks[field][seam];
      if (typeof check !== 'function') {
        report.excluded.push({ field: name, seam, because: check.because });
        continue;
      }
      report.checked.push({ field: name, seam });
      if (lost !== null) continue;
      if (probe === null) {
        lost = seam;
        continue;
      }
      if (!check(probe)) lost = seam;
    }
    if (lost !== null) report.dropped.push({ field: name, seam: lost });
  }
}

/** Every field of a manifest excluded at both seams, for one stated reason. */
function excludeAll(fields: readonly string[], because: string, report: ConformanceReport): void {
  for (const field of fields) {
    report.excluded.push({ field, seam: 'compile', because });
    report.excluded.push({ field, seam: 'serve', because });
  }
}

// ---------------------------------------------------------------------------
// The action field table — one reader, or one stated absence, per field per seam
// ---------------------------------------------------------------------------

function actionChecks(fixture: ConformanceFixture): Record<DeclarableActionField, FieldChecks<ActionProbe>> {
  const action = fixture.action;
  return {
    does: {
      compile: (p) => p.affordance.description === action.does,
      // What the list knows of an action stands behind the app's own sentence.
      serve: (p) => p.offer.does.startsWith(action.does),
    },
    binding: {
      compile: (p) => same(p.affordance.binding, action.binding),
      serve: {
        because:
          'an agent presses an action by its name. How the control is found on the page stays with the app: ' +
          'that is the firewall, not a drop.',
      },
    },
    when: {
      compile: (p) => same(p.affordance.guard, action.when),
      // A guard is told only as what stands in the way, and so only while it does
      // not hold.
      serve: (p) => isAbout(inTheWay(p.shut, 'GUARD_FAILED'), GUARD_KEY),
    },
    enabledWhen: {
      compile: (p) => same(p.affordance.enabledWhen, action.enabledWhen),
      // The fixture state FAILS the filter, so a surviving declaration stands in the
      // way with its condition and a dropped one leaves the action open.
      serve: (p) => isAbout(inTheWay(p.offer, 'TOOL_DISABLED'), ENABLED_KEY),
    },
    blockedBecause: {
      // PRESENCE, NOT BYTES, at this seam — and deliberately. The field has TWO
      // authored forms, an object and a reader, and an adapter is entitled to
      // hand over either; asking for bytes here would call a legal wrap a drop.
      // Nothing is lost by the looser question: the serve check below compares
      // the app's actual sentence, so a mangled reason is still caught, one seam
      // later, which is also where a reader that answers wrong shows up at all.
      compile: (p) => p.affordance.blockedBecause !== undefined,
      // COUPLED TO THE ACTION BEING OFF, by the library's own presence law: a live
      // control carries no blocked sentence however the app declared one. The
      // fixture supplies that off-state through `enabledWhen`, so a source that
      // drops THAT honestly loses this too — two facts that an agent reads, two rows.
      serve: (p) => same(inTheWay(p.offer, 'TOOL_DISABLED')?.blockedBecause, action.blockedBecause),
    },
    writes: {
      compile: (p) => same(effectOf(p.affordance).writes, action.writes),
      serve: {
        because:
          'the list goes by it and does not tell it: an agent that has not seen the last change of one of these ' +
          'keys has to look again. That needs a change and a press, and this fixture makes neither.',
      },
    },
    reads: {
      compile: (p) => same(effectOf(p.affordance).reads, action.reads),
      serve: {
        because: 'the list goes by it and does not tell it, exactly as for `writes`.',
      },
    },
    goTo: {
      compile: (p) => effectOf(p.affordance).navigatesTo === action.goTo,
      serve: (p) => p.offer.does.includes(`leads to the page ${JSON.stringify(action.goTo)}`),
    },
    confirm: {
      compile: (p) => p.affordance.highEffect === action.confirm,
      serve: {
        because:
          'an agent hears of it when it asks for the action: the list then wants the yes of a person first. This ' +
          'fixture is never pressed.',
      },
    },
    input: {
      compile: (p) => same(p.affordance.schema, action.input),
      serve: (p) => same((p.offer.takes as { properties: { payload?: unknown } }).properties.payload, action.input),
    },
    verify: {
      compile: (p) => same(p.affordance.verify, action.verify),
      serve: {
        because:
          "the app's own post-settlement check is never told — it is evaluated in-process, once, at " +
          'settlement. There is nothing to read at this seam.',
      },
    },
    humanDecides: {
      compile: (p) => same(p.affordance.humanDecides, action.humanDecides),
      // That a person decides is the whole claim; the filter behind it is never told.
      // `decisionOwner` is told in the same words and the fixture declares both, so
      // this says that ONE of them has arrived. Which one was lost, the compile
      // seam says.
      serve: (p) => p.offer.does.includes('a person decides'),
    },
    concurrency: {
      compile: (p) => same(p.affordance.concurrency, action.concurrency),
      serve: {
        because:
          'an agent hears of it only while a press is open or once one is done: PRIOR_FIRE_PENDING or ' +
          'DUPLICATE_EXECUTION then stands in the way. This fixture is never pressed.',
      },
    },
    principalPolicy: {
      compile: (p) => same(p.affordance.principalPolicy, action.principalPolicy),
      // TWO OF THE THREE FACTS REACH A READER, whether or not any session enforces:
      // `mayInvoke` (who may act), and `decisionOwner` (whose choice it is) in the
      // words read at `humanDecides` above. The third — `requiresHumanApproval` — is
      // a rule about a gate, and an agent hears of it when it asks, as of `confirm`.
      serve: (p) => p.offer.does.includes('not meant for an agent'),
    },
    observability: {
      compile: (p) => p.affordance.observability === action.observability,
      serve: {
        because:
          "how an effect can be SEEN is read in-process, at fire time, to decide whether a high-effect " +
          'action may run under `effectPolicy`. An agent hears of it as EFFECT_NOT_VERIFIABLE, which needs an ' +
          'enforcing session — this fixture has none.',
      },
    },
    role: {
      compile: (p) => p.affordance.role === action.role,
      serve: {
        because: 'an agent goes by what an action does. Its role is for whoever draws or finds the control.',
      },
    },
    on: {
      // STATED, NOT CHECKED. `on` is the root-level multi-attach extension, and no
      // first-party source contributes root actions: a live action names one
      // `node`, and the compiled affordance's `on` is derived from that node's
      // page. A source that DOES contribute root actions has to extend this table,
      // and will find this sentence when it does.
      compile: {
        because:
          '`on` is the root-level multi-attach extension. No first-party source contributes root actions — a ' +
          "live action names one `node`, and the affordance's `on` is derived from that node's page.",
      },
      serve: {
        because:
          '`on` decides WHICH pages offer the action, never what is told of it. A source that contributes root ' +
          'actions must extend this table.',
      },
    },
    handler: {
      // A bound handler lands in the registry, never on the affordance, and the
      // library's own read of that registry is the row's `materialized` stamp.
      compile: (p) => p.edge.materialized === true,
      serve: {
        because:
          'a handler is never told. An agent hears only when there is none, and whether one is mounted is the ' +
          'compile-seam read above.',
      },
    },
  };
}

/** The journey vocabulary a journeys source threads — compile-locked to `JourneyDef`. */
function journeyChecks(): Record<keyof Required<JourneyDef>, FieldChecks<JourneyProbe>> {
  const serve = {
    because:
      'an action list has actions and no journeys, so an agent is told of none. The app reads them with ' +
      '`session.availableJourneys()`.',
  };
  return {
    does: { compile: (p) => p.compiled.description === p.expected.does, serve },
    steps: { compile: (p) => same(p.compiled.steps, [p.stepId]), serve },
    when: { compile: (p) => same(p.compiled.precondition, p.expected.when), serve },
  };
}

/** The route table's own keys — compile-locked to what `fromRoutes` accepts. */
type RouteTableEntry = Extract<Parameters<typeof fromRoutes>[0][string], object>;

function pageChecks(): Record<keyof Required<RouteTableEntry>, FieldChecks<PageProbe>> {
  const servedNowhere = {
    because:
      'a page is no action. Its route is the address of a minted navigation gesture and what `sync()` matches ' +
      "against; a page's own `does` rides the compiled graph. There is nothing to read at this seam.",
  };
  return {
    route: { compile: (p) => p.compiled.route === p.expected.route, serve: servedNowhere },
    does: { compile: (p) => p.compiled.description === p.expected.does, serve: servedNowhere },
  };
}

// ---------------------------------------------------------------------------
// Public surface
// ---------------------------------------------------------------------------

/**
 * The source to put under test — a ONE-LINE FACTORY, not a source value, and the
 * asymmetry is the whole method.
 *
 * A graph source is a SNAPSHOT: it read the app's truth once and closed over it,
 * and it has no input door afterwards. So "did you carry every field?" is a
 * question a finished source cannot be asked — the helper has to be the one
 * holding the declaration, hand it in, and go looking for it on the way out.
 * `(fixture) => fromLiveStore(fixture.store)` is that hand-in, and it is why a
 * field dropped ANYWHERE — inside the factory, at compile, at serve — is a field
 * this can name.
 *
 * Taking a finished value instead would answer a narrower question while looking
 * like it answered this one: a source publishing no `verify` and a source that
 * dropped one are the same bytes, so a report over a value would call the bug a
 * pass. That is the silence this whole module exists to end, so the door is not
 * offered.
 */
export type SourceUnderTest = (fixture: ConformanceFixture) => GraphSource;

export interface ConformanceOptions {
  /** The fixture page name (default `'conformance'`). Set it if your source only speaks about one page. */
  page?: string;
}

/**
 * Run a source's declarations through the real compiler and a real action list
 * and report every field that did not come out the other side.
 *
 * @example
 * ```ts
 * const report = conformSource((fixture) => fromLiveStore(fixture.store));
 * report.dropped; // [] — every declared field survived both seams
 * ```
 */
export function conformSource(source: SourceUnderTest, opts?: ConformanceOptions): ConformanceReport {
  const fixture = makeFixture(opts?.page ?? DEFAULT_PAGE);
  const resolved = source(fixture);
  const report: ConformanceReport = { dropped: [], checked: [], excluded: [] };
  if (resolved.kind === 'live') return conformLive(resolved, fixture, report);
  if (resolved.kind === 'journeys') return conformJourneys(resolved, fixture, report);
  if (resolved.kind === 'routes') return conformRoutes(resolved, fixture, report);
  throw new Error(
    `hcifootprint/testing: conformSource does not know the source kind ` +
      `'${String((resolved as { kind: unknown }).kind)}'. A graph source is tagged 'routes', 'journeys' or 'live'.`,
  );
}

/**
 * conformSource as a gate: throws naming EVERY dropped field and the seam that
 * lost it. Nothing is summarised away — a message that named one of four would
 * teach exactly the lesson the original bug already taught.
 */
export function expectConformance(source: SourceUnderTest, opts?: ConformanceOptions): void {
  const report = conformSource(source, opts);
  if (report.dropped.length === 0) return;
  const named = report.dropped.map((row) => `'${row.field}' (${row.seam})`).join(', ');
  throw new Error(
    `hcifootprint/testing: this source dropped ${report.dropped.length} declared field(s) — ${named}. ` +
      `A dropped field does not error: the app declares it, the agent never sees it, and nothing says so. ` +
      `Carry each one through every copy point — a fix at one seam proves nothing about the next.`,
  );
}

// ---------------------------------------------------------------------------
// Per-kind runs
// ---------------------------------------------------------------------------

function conformLive(
  source: LiveSource,
  fixture: ConformanceFixture,
  report: ConformanceReport,
): ConformanceReport {
  const graph = buildNavigationGraph(GRAPH_ID, {
    pages: { [fixture.page]: {}, [fixture.destination]: {} },
    sources: [source],
  } satisfies NavigationGraphDef);
  // createSession is where a live source contributes at all. Its warnings are
  // swallowed: a conformance run must not write to somebody's console about a
  // fixture they never wrote.
  const session = graph.createSession({
    node: fixture.page,
    state: fixture.state,
    onWarn: noop,
  });
  try {
    const edge = session.available().edges.find((candidate) => candidate.affordanceId === fixture.actionId);
    let probe: ActionProbe | null = null;
    if (edge !== undefined) {
      const list = createActions(createTrail());
      joinActionList(session, list);
      // The list has every action of the compiled record, and `edge` is one of them — so this lookup cannot miss.
      const offered = () => list.offers('agent').find(({ action }) => action === nameFor(fixture.actionId))!;
      const offer = offered();
      session.updateState({ [GUARD_KEY]: false });
      probe = { affordance: mergedSpec(session).affordances[fixture.actionId], edge, offer, shut: offered() };
    }
    diff(actionChecks(fixture), probe, '', report);
    return report;
  } finally {
    // A source is a value; a session is a resource. Release whatever the attach
    // registered, whatever the reads above found.
    session.detachSources();
  }
}

function conformJourneys(
  source: JourneysSource,
  fixture: ConformanceFixture,
  report: ConformanceReport,
): ConformanceReport {
  excludeAll(
    DECLARABLE_ACTION_FIELDS,
    'a journeys source contributes JOURNEYS, never action declarations — there is no action declaration here ' +
      'to drop. Its own vocabulary is checked under the journey.* fields.',
    report,
  );
  const graph = buildNavigationGraph(GRAPH_ID, {
    pages: {
      [fixture.page]: { actions: { [fixture.name]: actionForDef(fixture) } },
      [fixture.destination]: {},
    },
    sources: [source],
  } satisfies NavigationGraphDef);
  const compiled = graph.spec.journeys[fixture.journeyId];
  const probe: JourneyProbe | null =
    compiled === undefined
      ? null
      : { compiled, expected: fixture.journeys[fixture.journeyId], stepId: fixture.actionId };
  diff(journeyChecks(), probe, 'journey.', report);
  return report;
}

function conformRoutes(
  source: RoutesSource,
  fixture: ConformanceFixture,
  report: ConformanceReport,
): ConformanceReport {
  excludeAll(
    DECLARABLE_ACTION_FIELDS,
    'a route table contributes PAGES, never controls. fromRoutes (and fromReactRouter, the same law one door ' +
      'over) refuses an action-shaped key BY NAME rather than reading two keys and discarding the rest — that ' +
      "refusal IS this source kind's conformance, and there is no action declaration here to drop. Its own " +
      'vocabulary is checked under the page.* fields.',
    report,
  );
  const graph = buildNavigationGraph(GRAPH_ID, { sources: [source] } satisfies NavigationGraphDef);
  const compiled = graph.spec.pages[fixture.page];
  const probe: PageProbe | null =
    compiled === undefined ? null : { compiled, expected: fixture.routes[fixture.page] };
  diff(pageChecks(), probe, 'page.', report);
  return report;
}
