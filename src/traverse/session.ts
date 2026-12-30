/**
 * Session — the traverse() driver: available / fire / sync.
 *
 * footprint's executor drives a chart to completion and its decide() picks one
 * branch. A live UI is inverted: the user/agent drives edge-by-edge, and from
 * any node the driver exposes all guard-passing edges and waits for the world
 * to pick one. So this driver never touches footprint's engine. It writes
 * the shared record directly instead, through `foottrace/write` — the
 * record layer footprint's own engine writes with: a heap, a commit log and
 * one `RecordFrame` per transition (no StageContext, scope or executor):
 *
 *   one fired-or-stimulus transition
 *     → one fresh RecordFrame at the root address
 *     → noted reads (guard keys) + staged writes (the settled delta)
 *     → commit() → one CommitBundle in the EventLog
 *
 * which makes foottrace's whole post-hoc toolchain (causalChain, sliceForKey,
 * arrayProvenance, commitValueAt) work on UI sessions unchanged. Guard
 * evaluation itself is footprint's pure `evaluateFilter` — no scope, no
 * commit, evidence-emitting, worker-safe.
 *
 * Longevity rules honored (from the footprint execution-model adjudication):
 * a fresh frame per transition (nothing holds it after its commit), every
 * write at the root address (a namespaced address would break slice
 * matching), runtimeStageId uniqueness via a monotonic counter.
 */
import type { FilterCondition } from "footprintjs/advanced";
import type { WhereFilter } from "footprintjs";
import {
  buildRuntimeStageId,
  createExecutionCounter,
  formatSlice,
  keysReadFromMap,
  sliceForKey,
} from "foottrace";
import type { CommitBundle, ExecutionCounter } from "foottrace";
import {
  EventLog,
  LOG_PLACEHOLDER,
  RecordFrame,
  SharedMemory,
} from "foottrace/write";
import type { RecordEncoding, WriteScrub } from "foottrace/write";
import { matchRoute } from "../graph/route-match.js";
import type {
  Affordance,
  AttributionBasis,
  AvailableEdge,
  AvailableJourney,
  AvailableSlice,
  BeginWorkOptions,
  Binding,
  BlockedBecause,
  Cause,
  CommitJourneyResult,
  DecisionStatus,
  Explanation,
  ExternalObservation,
  EffectStatus,
  FireOptions,
  FireResult,
  FireSettlement,
  GapRecord,
  ObserveEffectOptions,
  ObserveEffectResult,
  PendingInfo,
  Principal,
  PrincipalPort,
  RedactedFields,
  ReportGapOptions,
  SessionEventName,
  SessionEvents,
  SessionOptions,
  JourneyFrame,
  NavigationGraphSpec,
  DependencyEdge,
  JourneyPlan,
  JourneyPlanStep,
  JourneyStanding,
  StimulusKind,
  SyncResult,
  ActionGroup,
  TransitionRecord,
  TryJourneyPlanResult,
  UpdateOptions,
  UpdateResult,
  WorkHandle,
  WorkRow,
} from "../atom/types.js";
import { describeThrown } from "../action/describe-thrown.js";
import { errorText } from "./error-text.js";
import { safeSink, tellListeners } from "./app-listeners.js";
import { copyProduced, sanitizeProduced } from "./data-channel.js";
import { failureOf, guardReads, projectInput } from "../contextful/capture.js";
import { readContextful } from "../contextful/contextful.js";
import type { ContextfulSite } from "../contextful/contextful.js";
import { watchAnchor } from "../contextful/anchor.js";
import type { AnchorWatch } from "../contextful/anchor.js";
import { resolveAnchor } from "../contextful/anchor-port.js";
import type { AnchorElement } from "../contextful/anchor-port.js";
import type {
  ContextfulOptions,
  SenseDeclaration,
  SensedEvent,
  SensedSummary,
} from "../contextful/types.js";
import { createSettlementLatch, settledNow } from "./settlement.js";
import type { SettlementLatch } from "./settlement.js";
import { priorFlight, repeatOf, scopeOf } from "./single-flight.js";
import type { Flight, FlightQuestion } from "./single-flight.js";
import { OnceLedger, personActedSince } from "./once.js";
import { repeatFor, type Repeat } from "./repeats.js";
import {
  failureReason,
  isAnothersFailure,
  isReturnedFailure,
  isUnknownOutcome,
  ownAnswer,
  saidByApp,
} from "./handler-result.js";
import {
  UnknownOutcomes,
  inLog,
  lostContactReason,
  outsideAnswer,
  wasAnswered,
} from "./unknown-outcomes.js";
import type { UnknownOutcome } from "./unknown-outcomes.js";
import { AgentRules, type HeldTo, type SaidRules } from "./agent-rules.js";
import { INSIDE, viaList, type Inside, type Press } from "./inside.js";
import { evaluateGuard } from "./guard-eval.js";
import type { GuardEvaluation } from "./guard-eval.js";
import { copyRecord } from "./record-copy.js";
import { NO_DECLARED_CAUSE } from "./authored-lines.js";
import { redactFields } from "./redact-fields.js";
import { checkNoInput } from "./no-input.js";
import { tidied, validatePayload } from "./validate-payload.js";
import { gestureHref } from "./gesture-href.js";
import { NO_INPUT, expectsOf } from "./expects.js";
import { checkVerify, filterVerdict } from "./verify.js";
import type { VerifyCheck } from "./verify.js";
import { alreadyTrueNow } from "./already-true.js";
import {
  CERTAINTY_OF,
  CERTAINTY_RANK,
  attributionOf,
  mayHaveWritten,
  soleSignatureMatch,
  writesObserved,
} from "./attribution.js";
import { answersForItself, checkPrincipalPolicy, wantsYes } from "./principal-policy.js";
import {
  EXTERNAL_REFUSAL_EXPLANATION,
  capObservationText,
  checkEffectPolicy,
  observationFault,
} from "./effect-policy.js";
import { blockedBecauseFault } from "../graph/guards.js";
import {
  stepDependencies,
  unblockingDependencies,
} from "../graph/step-deps.js";
import { routeBetween, type RouteStep } from "../graph/reach.js";
import { ActionRegistry } from "../registry/registry.js";
import type { ActionHandler } from "../registry/registry.js";
import { baseActionId, rowOfKey } from "../registry/registry-key.js";
import { registrationMark } from "../registry/registration-mark.js";

/** The exact executable selected before a transition becomes observable. */
interface ResolvedInvocation {
  readonly handler: ActionHandler;
  /** Context declaration captured with the exact executable, before observers run. */
  readonly captureOptions?: ContextfulOptions;
}

/**
 * Whose a press is that does not say it. `FireOptions.source` is required in the
 * types, so that is a caller in plain JS, or options that were built at runtime.
 *
 * Nobody has said that it was an agent, and it can be the click of a person, so
 * it runs. And nobody has said that it was a person, so it is held to all that
 * an agent is held to (`answersForItself`).
 */
const DEFAULT_PRINCIPAL: Principal = "unknown";

/** What `fire(id)` with no options at all is read as — shared, frozen, read-only. */
export const UNATTRIBUTED_FIRE: FireOptions = Object.freeze({
  source: DEFAULT_PRINCIPAL,
});

/**
 * How many times a page-change broadcast will run again for a listener that
 * moved the cursor from inside it. Two listeners CAN bounce a cursor between
 * them forever; this is where the library stops and says so.
 */
const MAX_PAGE_CHANGE_ROUNDS = 5;

/**
 * CARRY A CAPTURED NAME ONTO A DERIVED ROW — the one door for copying an
 * already-frozen `does` ({@link Cause.does}) from the row that captured it onto
 * a row built out of it (a pending entry, a work row).
 *
 * It is a copy and never a fresh lookup, which is the whole law: the moment a
 * derived row re-asks the CURRENT spec what an id means, it can get a different
 * answer than the row it was derived from — and two rows of one history
 * disagreeing about the same action is worse than either being silent.
 *
 * Absence stays absence. A row derived from something that captured nothing
 * (work bound to nothing) gets NO KEY, because "was not declared at that moment" is a fact worth being able to read.
 */
function carriedDoes(does: string | undefined): { does?: string } {
  return does === undefined ? {} : { does };
}

/**
 * WHICH DOOR a fire came through, as an {@link AttributionBasis}.
 *
 * Module scope and three lines, because it is a reading of ONE value and the
 * order of its questions is the law: a sense-only anchor's guess is checked
 * FIRST, so a channel that is both direct and inferred could never round up to
 * the observation. (Such a channel: the app's own call of one function that
 * stands for several buttons.)
 */
function fireBasis(assist: ContextAssist | null): AttributionBasis {
  if (assist?.inferred === true) return "sensed-click";
  if (assist?.direct === true) return "direct-call";
  return "caller-asserted";
}

/** The principal of a fire, tolerating a caller who omitted `source` entirely. */
export function principalOf(opts: Press): Principal {
  // The cast is the honest part: JS callers are not held to FireOptions, so
  // `source` really can be missing here even though the type says otherwise.
  return (opts as Partial<Press>).source ?? DEFAULT_PRINCIPAL;
}

/**
 * The two facts a settlement can carry BESIDE its status: why it was refused,
 * and what the declared verify contract said. Both optional, both absent by
 * default — a settlement never carries a field it did not earn.
 */
interface SettlementExtra {
  error?: unknown;
  verifyHeld?: boolean | "unevaluable";
}

/**
 * One row of the work ledger, as it is HELD (what {@link Session.openWork}
 * serves is a copy of the open ones, {@link WorkRow}).
 *
 * The two extra fields are the closed stamp. They are held and never served:
 * `closedAt` is what makes `done()` first-close-wins rather than merely
 * idempotent, and `error` is where a `done(error)` lands — on the work row,
 * ONLY. Nothing reads it back out, on purpose: every door that could carry it
 * answers "how did this FIRE come to rest", and an app's note about its own
 * bookkeeping arriving there would read as a settlement.
 *
 * `error` is the app's OWN object, held by reference — the same choice
 * `#detachSettlement` makes and for the same reason: cloning an Error quietly
 * drops its stack, and a bounded copy of a thing nobody serves would buy
 * nothing. The consequence is worth saying out loud, because it is the one
 * un-summarised app value this ledger keeps: whatever graph you hand `done()`
 * (a captured DOM node, a response body) stays reachable for the session's
 * life, alongside the row itself. That is the ledger's disclosed retention
 * policy — nothing here expires — applied to the value as well as the row.
 */
interface WorkEntry {
  workId: string;
  label?: string;
  transitionId?: string;
  affordanceId?: string;
  /** The bound fire's captured name ({@link Cause.does}) — copied, never re-read. */
  does?: string;
  startedAt: number;
  principal: Principal;
  closedAt?: number;
  error?: unknown;
}

interface PendingTransition {
  record: TransitionRecord;
  affordance: Affordance;
  /**
   * Tapless-session mode (stateTap false): nothing will ever call
   * updateState(), so the handler's successful completion settles this record
   * with an empty delta and effectVerified 'unobservable' — instead of the v1
   * behavior of pending-forever (the D18 rung-killer fix).
   */
  settleOnCompletion?: boolean;
}

/**
 * One watched anchor. `refs` is the mount refcount (StrictMode), `element` is
 * what a second registration is compared against to tell a remount from a move.
 */
interface AnchorEntry {
  element: AnchorElement;
  watch: AnchorWatch;
  refs: number;
}

/** What {@link Session.#contextFire} carries into one fire. See the field. */
interface ContextAssist {
  /** The app is invoking its own handler around this fire — hold the settlement open. */
  direct?: true;
  /** Which action it was is a guess rather than an observation (law 3). */
  inferred?: boolean;
  /** Nobody can say which row it was, so the record names none. */
  noRow?: boolean;
  /** What the RECORD may carry as payload — the allowlist projection, never the raw input. */
  recordPayload?: unknown;
  /** The declaration owned by the exact direct-call wrapper, not a registry successor. */
  captureOptions?: ContextfulOptions;
}

/**
 * How many by-reference event trails a session keeps. Twenty is "the recent
 * past a person is debugging", and the number is stated here rather than
 * guessed at each door — the record's own `count` survives eviction, so the
 * fact that there were 300 events is never lost, only the events themselves.
 */
const TRAILS_RETAINED = 20;

/** What an anchor-less (or watch-less) contextful registration hands back. */
const NOTHING_TO_RELEASE = (): void => {};

/** A value the app returned that a later turn will answer for. */
function isThenable(value: unknown): value is Promise<unknown> {
  return typeof (value as { then?: unknown })?.then === "function";
}

/** registerHandlers() input: one group per component/section, existing handlers by reference. */
export interface RegisterHandlersOptions {
  group: string;
  handlers: Record<string, ActionHandler>;
}

/** registerHandlers() output: optional exact-provenance triggers + the group's cleanup. */
export interface RegisteredHandlers {
  /**
   * Wrapped manual triggers (same signature as the app's handlers): calling
   * one records the action as source 'user' AND invokes the handler — the
   * opt-in precision tier. Wire a trigger IN PLACE OF the handler at the call
   * site (the trigger invokes it for you); keeping both wired executes the
   * handler twice. If you cannot replace the call site, rely on the zero-touch
   * tiers instead (DOM sensor / effect-signature inference).
   */
  triggers: Record<string, (payload?: unknown) => FireResult>;
  /**
   * Grey out (or restore) one of the actions THIS group registered — the same
   * control that the tree API's group handle offers, scoped the same way.
   * Reaching for an action the group did not register is refused by name.
   */
  setEnabled: (actionId: string, enabled: boolean) => void;
  /**
   * Say this control is WORKING right now — the app's own label for it, or
   * `undefined` to clear. The third state a control has, scoped and refused the
   * same way `setEnabled` is.
   *
   * It is here for the same reason `setEnabled` is: the door that mounted a
   * control owns its state, and greyed/working are not two different kinds of
   * ownership. Its absence also had a consequence beyond symmetry —
   * `useWorking` (hcifootprint/react) takes handles by their `setBusy`, so a
   * flat-session app could mount its controls through this door and then could
   * not hand the result to the React binding at all.
   */
  setBusy: (actionId: string, label: string | undefined) => void;
  /** Unregister everything this call registered (call on unmount). */
  unregister: () => void;
}

export class Session {
  readonly #spec: NavigationGraphSpec;
  #node: string;
  #version = 0;
  /** Committed state deltas only (settle / stimulus / inference). */
  #stateVersion = 0;
  /** Served-structure changes only (frames + coalesced registration/presence swaps). */
  #structureVersion = 0;
  /** Whether updateState() reports are expected (see SessionOptions.stateTap). */
  readonly #stateTap: boolean;
  /** Whether handler return values are captured onto records (act → data back). */
  readonly #captureProduced: boolean;
  /**
   * Whether an agent may press a declared-but-unbound tool as an honest no-op
   * (guide/tour flows) instead of being refused NOT_MATERIALIZED. Default false
   * — fail closed, so a success-shaped no-op can never read as "it worked".
   */
  readonly #allowUnmaterialized: boolean;
  /**
   * The caller's OWN router navigation, when provided (the opt-in that lets a
   * url gesture materialise without a fake handler — see SessionOptions).
   */
  readonly #navigate?: (href: string) => void | Promise<void>;
  /**
   * THE THREE POLICIES, read once at construction like every other dial, and
   * each of them off by default.
   *
   * `#attributionStrict` governs how hard {@link Session.updateState} may guess;
   * `#enforcePrincipals` turns each action's {@link PrincipalPolicy.mayInvoke}
   * from disclosure into refusals; `#requireVerifiableEffects` holds a high-effect
   * fire to a declared, checkable {@link Observability}.
   */
  readonly #attributionStrict: boolean;
  readonly #enforcePrincipals: boolean;
  readonly #requireVerifiableEffects: boolean;
  readonly #now: () => number;
  /** Fingerprint of the served structure at the last coalesced flush. */
  #structureFingerprint = "";
  #structureFlushScheduled = false;
  /**
   * This session's foottrace record, written through `foottrace/write` —
   * the record layer footprintjs's own engine writes with, so a session's log
   * and a flowchart's come from the same code and the same bytes:
   *
   * - `#state`: the heap (`SharedMemory`), seeded once with the session's
   *   initial state; every transition's commit swaps in its next generation.
   * - `#log`: the commit log (`EventLog`); its fold base is that seed.
   * - `#encoding`: the two dials every transition's frame encodes under,
   *   frozen and handed BY REFERENCE (`RecordFrame · useEncoding`), so no
   *   transition commits under another dial. `commitValues` comes from
   *   SessionOptions (default 'delta'); `writeProvenance: 'reads-prefix'`
   *   always, so each committed write names the guard keys read before it —
   *   what `why`'s slice attributes with.
   *
   * Redaction is per key and decided HERE (`#commitDelta`): a key in
   * `#redacted` is written with the `{ whole: true }` scrub, so the log and
   * every reader of it carry footprintjs's `'REDACTED'` placeholder while the
   * heap keeps the value. No mirror: the session serves no redacted heap.
   */
  readonly #state: SharedMemory;
  readonly #log: EventLog;
  readonly #encoding: RecordEncoding;
  readonly #counter: ExecutionCounter;
  readonly #redacted: Set<string>;
  /**
   * Paths hidden inside the DATA a transition carries (SessionOptions.
   * redactedFields) — the sibling of #redacted, which governs state keys only.
   *
   * Applied at the FOUR points where a value is written onto something a caller
   * can reach: the record's `payload`, the record's `produced`, the input as an
   * action list shows it, and the served row's `holds` — what a control is
   * holding IS the future fire's payload one turn early, so the payload list
   * governs it too or the secret simply rides out a turn sooner. At the capture
   * site and never at the export door, because there are six doors (transitions(),
   * the 'transition' event, three settlement readers, producedFor()) and a filter
   * on each is a leak waiting for the seventh. The raw value simply never lands on
   * the artifact.
   */
  readonly #redactedFields: RedactedFields;
  readonly #transitions: TransitionRecord[] = [];
  readonly #pending: PendingTransition[] = [];
  /**
   * Open settlement latches by record id — the promises fire() handed out that
   * nothing has answered yet. An entry lives exactly as long as the question
   * does: it is deleted the moment the fire comes to rest, and a fire whose
   * app report never arrives keeps its latch for the same reason its #pending
   * entry stays (the honest mirror of a record that is still 'pending').
   */
  readonly #effectLatches = new Map<string, SettlementLatch>();
  /** Fires the app lost contact with ({@link Session.unknownOutcomes}). */
  readonly #unknown = new UnknownOutcomes();
  /**
   * Every settlement this session has DELIVERED, by record id — the answer
   * kept after the question closed, so `settlementOf()` can still be asked long
   * after the fire came to rest (by a relay, a poll, a tool call three turns
   * later). Written by #resolveEffect BEFORE the latch is dropped, and by the
   * fire arms that are born at rest, so the waiting door and the asking door
   * can never give different answers.
   *
   * Grows for the session's life — the same policy as #transitions and the gap
   * ledger, and for the same reason: one small snapshot per fire, and pruning
   * would turn a legitimate late question into a fabricated "unknown".
   */
  readonly #settlements = new Map<string, FireSettlement>();
  /** The frame of each fire till it lands: its guard was read when it was fired. One that never lands keeps it as long as its row. */
  readonly #firedFrames = new WeakMap<TransitionRecord, RecordFrame>();
  /** runtimeStageId → the guard keys its transition read, noted by `#commitDelta`. */
  readonly #readsByStep = new Map<string, string[]>();
  /**
   * The fires this session is still holding a settlement question open for, with
   * the two facts a repeat check needs and the record cannot give it: the card
   * that was named, and a canonical rendering of the payload (never the caller's
   * object, which they could mutate under us, and never the record's copy, which
   * is redacted).
   *
   * Its lifetime is `#effectLatches`': an entry is written when a latch opens and
   * dropped in `#resolveEffect`, the ONE place a latch closes.
   */
  readonly #flights = new Map<string, Flight>();
  /**
   * The receipts that SURVIVE settlement — one per executed occurrence of a
   * `mode: 'once'` action, erased only by a REFUSED settlement (the one fact
   * that proves nothing executed). Populated exclusively for once-actions, so
   * a session that declared none holds an empty ledger and pays nothing.
   */
  readonly #onceReceipts = new OnceLedger();
  /** The one open journey frame (v0: one at a time). */
  #frame: JourneyFrame | null = null;
  /**
   * The fire whose handler is executing its SYNCHRONOUS portion right now.
   * updateState() called from inside that portion attributes directly to its
   * record (like transitionId targeting) — the fix for the burst-fire race
   * where another handler's report would FIFO-steal an earlier record.
   *
   * THE CALL WINDOW. Named, because there are now two windows in this file and
   * they are different primitives with different lifetimes: this one is open
   * only while a handler's synchronous portion runs (one turn of the microtask
   * queue) and answers "which fire is this call inside of?"; the arrival CLAIM
   * WINDOW (`#navClaim`) lives from a fire until the next fire or the next
   * observation and answers "which navigation claim could this observation
   * corroborate?". They must stay two — collapsing them would let a late
   * observation attribute a call, or a call close a claim.
   *
   * `actionId` answers one question more, asked by a contextful wrapper the
   * instant it is entered: "is this call the one the session is already
   * recording?" (contextful/contextful.ts). A wrapped handler invoked from
   * INSIDE another action's handler must answer no — otherwise it would attach
   * itself to the neighbour's fire and the ledger would name the wrong action.
   */
  #invoking: { readonly record: TransitionRecord; readonly actionId: string } | null = null;
  /** The fires whose function is still at work, by record. It has first claim on its own record, also when a guess has closed it. */
  readonly #running = new Set<string>();
  /**
   * D21 — the one-shot channel a contextful fire opens for itself, read and
   * CLEARED on the first line of `fire()`.
   *
   * Two facts fire() cannot learn from its arguments, because neither is a
   * caller's to state: that the app is invoking its own handler right now (so
   * the settlement must stay open until it reports, exactly as it does for a
   * handler the session itself ran), and that a listener — not an observation —
   * is what attributed this row (`cause.inferred`, law 3). A public FireOptions
   * field for either would be a boolean the caller controls, which is precisely
   * what this library refuses to call evidence.
   */
  #contextFire: ContextAssist | null = null;
  /**
   * Anchors being watched right now, by ACTION. One action, one anchor: a
   * second registration on the SAME element refcounts (React StrictMode mounts
   * twice before it unmounts once, and a double attach would double every
   * listener), a registration on a DIFFERENT element replaces — the registry's
   * own last-registration-wins rule, one field over.
   */
  readonly #anchors = new Map<string, AnchorEntry>();
  /** Sense-only declarations, by action — {@link Session.sense}'s ledger. */
  readonly #senses = new Map<string, ContextfulOptions>();
  /** What each open capture needs at settlement: the options that opened it, and its anchor. */
  readonly #captures = new Map<
    string,
    { options: ContextfulOptions; actionId: string }
  >();
  /**
   * Event trails too long to ride the record inline, by transition id — what
   * {@link Session.sensedTrail} answers with. Bounded (the newest
   * {@link TRAILS_RETAINED}), because a trail is bulk evidence about one action
   * rather than a ledger row, and the record itself always says how many events
   * there were.
   */
  readonly #trails = new Map<string, SensedEvent[]>();
  /** Oversized trails evicted by the {@link TRAILS_RETAINED} cap. */
  #trailsDropped = 0;
  /** Contextful teardowns owned by a mount group — released with its handlers. */
  readonly #contextReleases = new Map<string, Array<() => void>>();
  readonly #sites = new WeakMap<ActionHandler, ContextfulSite>();
  /** What the mounted parts say to hold back an agent. The gates below read it from here and nowhere else. */
  readonly #agentRules = new AgentRules((message) => this.#warn(message));
  /** Contextful complaints already made (the #warnedOnce discipline). */
  readonly #contextWarned = new Set<string>();
  /**
   * THE WORK LEDGER — every piece of work the app said it started, by work id.
   *
   * A fire can come to rest while the app is still working (an upload that
   * reports its delta and keeps uploading, a handler that hands off to a job),
   * and every other list here answers "nothing is live" about it:
   * `#pending` has settled, the latch has been dropped. This is the app's own
   * imperative statement of what it is doing, held where the readers can see it.
   *
   * ONE MAP, TWO STATES. A row STAYS after `done()` closes it, carrying
   * `closedAt` (and whatever `done(error)` was handed) — the ledger policy this
   * file already runs on (#settlements above, #transitions, the gap ledger):
   * ledgers keep their rows, and pruning is how a real past becomes a fabricated
   * "unknown". {@link Session.openWork} serves the OPEN ones only, which is what
   * its name promises; the closed stamp is what makes a second `done()` unable
   * to reopen or re-stamp anything, and it is deliberately served nowhere. A
   * closed row's `error` is the app's word about WORK, and every door that could
   * carry it is a door about how a FIRE came to rest.
   *
   * It grows for the session's life, and an un-closed row grows with it: nothing
   * expires work, because a clock is never evidence.
   */
  readonly #openWork = new Map<string, WorkEntry>();
  /** Monotonic counter behind every generated work id (never caller-supplied). */
  #workSeq = 0;
  /** Unbound-work complaints already made (the #warnedOnce discipline — see #warnWorkOnce). */
  readonly #workWarned = new Set<string>();
  /** Closed frames (completed / cancelled / demoted), oldest first. */
  readonly #frames: JourneyFrame[] = [];
  readonly #registry: ActionRegistry;
  /**
   * THE VALUE DOOR — how the app says what a control HOLDS, keyed by canonical
   * affordance id. Two maps rather than one because the two doors are not peers:
   * a per-element DECLARATION outranks a registration-time reader.
   *
   * A STACK on the declared side, for the same reason `#dynamic` keeps one: two
   * elements may declare the same edge (a mobile button and a desktop one, a
   * React StrictMode double-invoke), the newest serves, and releasing the newer
   * must hand the row back to the older rather than silencing an edge that is
   * still declared. The registration side follows the handler registry instead —
   * last write wins, and an unregister only removes what its own group still
   * owns — because that is the lifecycle a mount handle already has.
   *
   * A READER AND NOTHING ELSE: no instance dimension, no free-form keys. The
   * door files one reader per SERVED ACTION, which is what keeps this a fact
   * about a control and not a data channel (LIBRARY_ASK.md, "The app's DATA as a
   * fourth pillar" — declined).
   */
  readonly #holdsDeclared = new Map<string, Array<() => unknown>>();
  readonly #holdsRegistered = new Map<
    string,
    { group: string; read: () => unknown }
  >();
  /** Value-reader complaints already made, keyed `reason:affordanceId` (the #warnedOnce discipline). */
  readonly #holdsWarned = new Set<string>();
  /** Busy-label complaints already made, keyed `busy:affordanceId` (same discipline). */
  readonly #busyWarned = new Set<string>();
  /** Blocked-reason reader complaints already made, keyed by affordance id (same discipline). */
  readonly #blockedWarned = new Set<string>();
  /** Actions already told that they were switched off with no cause declared (same discipline). */
  readonly #noCauseWarned = new Set<string>();
  /** Actions of which it was said that an agent needs a person's yes, and how to get one (same discipline). */
  readonly #noYesWarned = new Set<string>();
  #hasToldOfList = false;
  readonly #warn: (message: string) => void;
  /** Unmet demand: rejected fires + explicitly reported unserved asks. */
  readonly #gaps: GapRecord[] = [];
  /** Names of pages that the app has said and the map does not know. Each was told once. */
  readonly #offGraphTold = new Set<string>();
  /**
   * THE DECISIONS BOOK — per `humanDecides` action, who the LATEST committed
   * delta touching any of its `doneWhen` keys was attributed to.
   *
   * SET OR CLEARED at commit time, which is the only moment attribution is
   * knowable (collect during traversal, never post-process). Set by the three
   * identity-bearing rungs of the ladder in {@link Session.updateState} — a
   * delta naming a fired transition, a handler's own call window, an attributed
   * report — and CLEARED by every matching rung, because a computed join never
   * attributes a human decision: FIFO can mis-attribute predictably, the
   * single-cover arm is a signature match, inference is a guess the record
   * itself flags, and the unknown-stimulus floor names nobody.
   *
   * An absent entry is the honest answer, and it is the common one. A stale
   * stamp never survives an unattributed touch: a person picks `standard`, an
   * unattributed delta later rewrites the key to `express` while the condition
   * still holds, and the book CLEARS rather than attributing a value to somebody
   * who never chose it.
   */
  readonly #decisionsBook = new Map<string, Principal>();
  /** Passive observer listeners, by event name (the recorder category, session grain). */
  readonly #listeners = new Map<
    SessionEventName,
    Set<(payload: unknown) => void>
  >();
  /**
   * Page-change listeners — a SEPARATE surface from `on()` on purpose. These run
   * inside a write path and are EXPECTED to change the session (a live source
   * re-reads its store and mounts/releases bindings); `on()` promises the exact
   * opposite ("listeners never change what the session does"), and quietly
   * handing an active reaction that passive contract would make the contract a
   * lie for every other listener on it.
   */
  readonly #pageChangeListeners = new Set<() => void>();
  /** Guard: a listener that drives the cursor again must not recurse into its own broadcast. */
  #notifyingPageChange = false;
  /** …and the move it made is not lost: the broadcast runs again for everyone else. */
  #pageChangeMissed = false;
  /**
   * Whether an app REPORT has established the position the cursor is on. True at
   * construction (the caller said where the app is), false the moment a claimed
   * navigation moves the cursor on the app's word alone — so the report that
   * follows is the FIRST word anything outside gets about that position, even
   * though the cursor was already there.
   */
  #positionReported = true;
  /**
   * The newest navigation CLAIM still open to corroboration: the fire whose
   * `arrival` may still become 'observed'. Holds ONE claim and only the newest;
   * the claim's own record carries the version stamp (`cursorVersion`), so no
   * second counter is invented here. Null between windows.
   */
  #navClaim: { recordId: string; target: string } | null = null;
  /** Monotonic counter for generated tool-group ids (never caller-supplied). */
  #groupSeq = 0;
  /** The parts that are there. One that has left says nothing more: its word would land on the part that is back. */
  readonly #parts = new Set<string>();

  constructor(spec: NavigationGraphSpec, opts: SessionOptions) {
    // `opts?.` where the type says the argument is required: a JS caller who
    // wrote `createSession()` deserves this library's own sentence naming the
    // pages it could have started on, not a TypeError from reading `.node` off
    // undefined. There is no default to invent here — a flat graph's starting
    // page is a real decision, so the refusal stays; only its voice changes.
    if (!spec.pages[opts?.node]) {
      throw new Error(
        `hcifootprint: unknown starting node '${opts?.node}'. Known pages: ${Object.keys(spec.pages).join(", ")}.`,
      );
    }
    this.#spec = spec;
    this.#node = opts.node;
    this.#stateTap = opts.stateTap ?? opts.state !== undefined;
    this.#captureProduced = opts.captureProduced ?? true;
    this.#allowUnmaterialized = opts.allowUnmaterializedFires ?? false;
    this.#navigate = opts.navigate;
    // ABSENCE IS THE DEFAULT, THREE TIMES. `attributionPolicy` absent (or
    // 'default') is the whole ladder, guesses too; `enforcePrincipalPolicy`
    // absent leaves every `mayInvoke` disclosure; `effectPolicy` absent refuses
    // nothing. Read with `=== ` rather than truthiness so a caller who writes the
    // word gets the policy and everything else gets the default — a typo must not
    // silently arm an enforcement.
    this.#attributionStrict = opts.attributionPolicy === "strict";
    this.#enforcePrincipals = opts.enforcePrincipalPolicy === true;
    this.#requireVerifiableEffects =
      opts.effectPolicy?.highEffectRequiresVerify === true;
    this.#now = opts.now ?? Date.now;
    const initial = structuredClone(opts.state ?? {});
    // The heap is seeded once (the seed is detached again inside SharedMemory),
    // and the log's fold base is that seed — the state before the first commit.
    this.#state = new SharedMemory(undefined, initial);
    this.#log = new EventLog(this.#state.getState());
    // MUTATION PROOF: leave a frame on footprintjs's defaults (no
    // `useEncoding`: 'full', no read provenance) and the two dial tests in
    // test/trace.test.ts go red — every frame encodes under this one object.
    this.#encoding = Object.freeze({
      commitValues: opts.commitValues ?? "delta",
      writeProvenance: "reads-prefix",
    });
    this.#counter = createExecutionCounter();
    this.#redacted = new Set(opts.redactedKeys ?? []);
    // Detached at construction: a consumer mutating the array they passed must not
    // be able to widen or narrow this session's redaction afterwards (the same
    // stance every other option takes — the policy is read once).
    this.#redactedFields = {
      ...(opts.redactedFields?.payload !== undefined
        ? { payload: [...opts.redactedFields.payload] }
        : {}),
      ...(opts.redactedFields?.produced !== undefined
        ? { produced: [...opts.redactedFields.produced] }
        : {}),
    };
    this.#warn = safeSink(opts.onWarn ?? ((message) => console.warn(message)));
    this.#registry = new ActionRegistry(this.#warn);
  }

  get node(): string {
    return this.#node;
  }

  /** The compiled graph's id. */
  get graphId(): string {
    return this.spec.id;
  }

  /** The one cursor: total order over ALL world motion. */
  get version(): number {
    return this.#version;
  }

  /** @internal For the library's own folders, see inside.ts. */
  [INSIDE](): Inside {
    const rulesOf = (id: string): HeldTo | undefined => {
      const aff = this.spec.affordances[id];
      return aff && this.#agentRules.strictest(aff);
    };
    return {
      spec: () => this.spec,
      renewals: this.#registry.renewals,
      node: () => this.#node,
      rows: () => this.#transitions,
      atRest: (rowId) => this.#settlements.get(rowId),
      isRunning: (rowId) => this.#running.has(rowId),
      commitCount: () => this.#log.length,
      commits: () => this.#log.recorded(),
      state: () => {
        const covered = Object.entries(this.#stateView()).map(
          ([key, value]) => [
            key,
            this.#redacted.has(key) ? LOG_PLACEHOLDER : value,
          ],
        );
        return structuredClone(Object.fromEntries(covered));
      },
      broke: (what, error) =>
        this.#warn(`hcifootprint: ${what}: ${errorText(error)}`),
      // REDACTION POINT 3 of 4 (SessionOptions.redactedFields.payload): the same list as the record's, for the same value
      // in the question that a person reads.
      covered: (payload) => redactFields(payload, this.#redactedFields.payload),
      tidied: (id, payload) => tidied(this.spec.affordances[id]?.schema, payload),
      wordsOf: (id, instance) => this.wordsOf(id, instance),
      labels: () => this.#registry.labels(),
      hasRows: (id) => this.hasRows(id),
      popUps: () => [],
      heldByTree: () => undefined,
      isOff: (id, by) => {
        if (!this.isActionDisabled(id, { source: by })) return undefined;
        const evidence = this.#disabledEvidence(id);
        return {
          reason: "TOOL_DISABLED",
          ...(evidence ? { evidence } : {}),
          ...this.#blockedBecauseFor(this.spec.affordances[id]!),
        };
      },
      policyOf: (id) => rulesOf(id)?.principalPolicy,
      closedTo: (id, principal) => {
        const held = rulesOf(id);
        return held && this.#closedTo(this.spec.affordances[id]!, held, principal);
      },
      couldRun: (id) => this.#allowUnmaterialized || this.couldMaterialise(id),
      wantsYes: (id) => {
        const held = rulesOf(id);
        return held !== undefined && wantsYes(held);
      },
      heldByFirst: (id) => {
        const aff = this.spec.affordances[id];
        return aff && scopeOf(aff.concurrency) === "action" ? this.#repeatFor(aff, { source: "agent" }).refusal : undefined;
      },
      refusalOf: (id, by, press) => {
        const aff = this.spec.affordances[id];
        if (aff === undefined) return undefined;
        const input = aff.noInput ? checkNoInput(press.payload) : undefined;
        if (input?.ok === false) return { ...input, reason: "PAYLOAD_INVALID" };
        const opts = { ...press, source: by };
        return this.#buttonSays(aff, opts, this.resolveInvocation(id, opts)).refusal;
      },
    };
  }

  /**
   * D18 version split — `version` is the single total-order cursor; these two
   * say WHAT moved, so whoever renders again on a change can go by the axis they
   * care about.
   */
  get stateVersion(): number {
    return this.#stateVersion;
  }

  get structureVersion(): number {
    return this.#structureVersion;
  }

  /** The compiled spec every lookup goes through — NavSession overlays mount-declared tools here. */
  protected get spec(): NavigationGraphSpec {
    return this.#spec;
  }

  /** Whether a fire of this action has to name a row. Without a tree there are none. */
  protected hasRows(_affordanceId: string): boolean {
    return false;
  }

  /** The live-binding registry (protected seam for NavSession's per-instance handlers). */
  protected get registry(): ActionRegistry {
    return this.#registry;
  }

  /**
   * The session's dev-warning sink (SessionOptions.onWarn, console.warn by
   * default) — the seam subclass layers already warn through.
   *
   * PUBLIC because the React hooks are a separate module and consume only this
   * surface: a warning they could not route through the host's own sink is a
   * warning a host that captures `onWarn` would never see. It says nothing about
   * state, so nothing can be forged with it.
   */
  warn(message: string): void {
    this.#warn(message);
  }

  // -------------------------------------------------------------------------
  // Events — a PASSIVE observer surface (recorder category, session grain).
  // Listeners never change what the session does; a throwing listener is
  // isolated (caught + warned), never aborting the session.
  // -------------------------------------------------------------------------

  /** Subscribe to a session event. Returns an unsubscribe function. */
  on<N extends SessionEventName>(
    event: N,
    listener: (payload: SessionEvents[N]) => void,
  ): () => void {
    const set =
      this.#listeners.get(event) ?? new Set<(payload: unknown) => void>();
    set.add(listener as (payload: unknown) => void);
    this.#listeners.set(event, set);
    return () => {
      this.#listeners
        .get(event)
        ?.delete(listener as (payload: unknown) => void);
    };
  }

  #emit<N extends SessionEventName>(event: N, payload: SessionEvents[N]): void {
    tellListeners(this.#listeners.get(event), () => payload, `'${event}'`, this.#warn);
  }

  #emitTransition(record: TransitionRecord): void {
    this.#emit("transition", copyRecord(record));
  }

  /**
   * Run something every time the app REPORTS that it is on a different page —
   * after the hop is recorded, the version has moved and observers have seen it.
   *
   * FIRES ON {@link Session.sync} ONLY, and only when the reported node differs
   * from where the cursor was. Not on a claimed navigation: that moves the cursor
   * on the app's word, before the app's own handler has run, so anything read
   * there would describe the page the app has not left yet. Not on a structure
   * change either — the cursor did not move, and that flush is usually a listener
   * here seeing its own mount come back around.
   *
   * The door a LIVE SOURCE needs and `on('transition')` cannot be: the transition
   * event fires BEFORE the version bump, and its listeners are documented passive
   * (they never change what the session does), while the whole point here is a
   * reaction that DOES — re-reading an action store and mounting or releasing
   * bindings. So this is its own surface, and the two contracts stay true.
   *
   * ONE SYNC IS THE LIBRARY'S OWN: when a fire that moved the cursor on a claim
   * is rolled back by its handler failing, the session walks the cursor home with
   * a `sync(fromNode, { principal: 'system' })`. That is a position report like
   * any other — the cursor really is back — so this fires for it too, and a live
   * source re-reads the page it is actually on.
   *
   * Listeners run in registration order and are ISOLATED (a throw is caught and
   * warned, never aborting the hop). A listener that moves the cursor again does
   * not recurse into this broadcast; the move is remembered and the pass runs
   * again, so no listener is left holding a page the session has left. Returns
   * the unsubscribe.
   */
  whenPageChanges(listener: () => void): () => void {
    this.#pageChangeListeners.add(listener);
    return () => {
      this.#pageChangeListeners.delete(listener);
    };
  }

  /** Increment the state axis and notify observers. (`+= 1` so global bump-replaces skip this.) */
  #bumpState(): void {
    this.#stateVersion += 1;
    this.#emit("state", {
      version: this.#version,
      stateVersion: this.#stateVersion,
    });
  }

  /** Increment the structure axis and notify observers. */
  #bumpStructure(): void {
    this.#structureVersion += 1;
    this.#emit("structure", {
      version: this.#version,
      structureVersion: this.#structureVersion,
    });
  }

  /** Generate an opaque group identity (never caller-supplied — see ActionGroup). */
  protected nextGroupId(prefix = "group"): string {
    const group = `${prefix}#${(this.#groupSeq += 1)}`;
    this.#parts.add(group);
    return group;
  }

  /**
   * Flip a registered action between clickable and greyed-out (used by the
   * ActionGroup handle). A real change is world motion — it bumps the structure
   * axis, so whoever goes by that looks again.
   */
  protected setActionEnabled(affordanceId: string, enabled: boolean, group: string): void {
    if (!this.#parts.has(group) || !this.#registry.setEnabled(affordanceId, enabled, group)) return;
    if (!enabled) this.#warnNoDeclaredCause(affordanceId);
    this.noteStructureChange();
  }

  /**
   * A CONTROL SWITCHED OFF WITH NOTHING DECLARED ABOUT WHY — said once, to the
   * developer, at the moment it happens.
   *
   * A disable with no declared cause serves a refusal with no evidence: the
   * agent is told no and taught nothing, and a hole in an answer is where a
   * guess goes (the same failure that `enabled: false` on an edge and
   * `whatUnblocks()` were each built to close, one layer up). Both cures already
   * exist and neither is discoverable from the imperative call, so the call is
   * where they get named — a production integration carried a hand-rolled
   * workaround for months because nothing pointed at either door.
   *
   * THE ONE CHOKE POINT, deliberately. Every imperative switch-off reaches this
   * method — a group handle's `setEnabled`, and the live-store reconcile, which
   * drives that same handle for both a first-sight disabled row and a later
   * flip. The registry itself would be the wrong place: it knows nothing about
   * sessions, guards or declarations by design, so it cannot ask the question.
   *
   * WARNS ONLY ON A REAL CHANGE (the caller has already asked the registry), and
   * only for a control the app said nothing about. Declaring either door — the
   * derived evidence of `enabledWhen`, or the app's own sentence in
   * `blockedBecause` — silences it for good, because then the refusal carries
   * something. Keyed by the BASE action id, so greying twenty cards of one
   * repeats container is one action's mistake and one line.
   */
  #warnNoDeclaredCause(registryKey: string): void {
    const affordanceId = baseActionId(registryKey);
    const aff = this.spec.affordances[affordanceId];
    if (aff?.enabledWhen !== undefined || aff?.blockedBecause !== undefined)
      return;
    if (this.#noCauseWarned.has(affordanceId)) return;
    this.#noCauseWarned.add(affordanceId);
    this.#warn(`hcifootprint: '${affordanceId}' ${NO_DECLARED_CAUSE}`);
  }

  /**
   * Say — or stop saying — that a registered action is WORKING RIGHT NOW (the
   * ActionGroup handle's `setBusy`). A real change is world motion for the same
   * reason a `setEnabled` flip is: the served row now reads differently, so a
   * plan made against the old one is stale.
   *
   * The label is normalised on the way in, never on the way out, so the
   * fingerprint below and the served row can never disagree about which bytes
   * the app said. No timer is started here or anywhere else — see
   * {@link AvailableEdge.busy}: a clock is not evidence, and the ceiling on
   * waiting belongs to whoever is waiting.
   */
  protected setActionBusy(
    affordanceId: string,
    busy: string | undefined,
    group: string,
  ): void {
    const label = this.busyLabel(affordanceId, busy);
    // A REFUSED label is not a CLEAR. `undefined` in means "stop saying it";
    // anything else that failed the door leaves the standing word exactly where
    // it was, because clearing it would be this library deciding, off a
    // malformed call, that the app had finished.
    if (label === undefined && busy !== undefined) return;
    if (this.#parts.has(group) && this.#registry.setBusy(affordanceId, label, group)) this.noteStructureChange();
  }

  /**
   * THE LABEL, OR NOTHING — the one door every busy wire passes through
   * (registration, the handle, a live store row), so all three store the same
   * bytes and none of them can invent a state.
   *
   * A STRING IS THE ONLY THING THAT IS A LABEL. `true` is the shape this field
   * deliberately does not have: a flag says "something is happening" and leaves
   * the meaning to whoever renders it, who would then have to author sentences
   * about a state only the app can describe.
   * So a boolean, a number, an object — anything but a string — is REFUSED, with
   * one warning that teaches the shape, and the row keeps saying nothing rather
   * than saying a guess. An all-whitespace label goes the same way: presence
   * with no content would print an empty box for a state that has words.
   *
   * `undefined` is not a refusal — it is the CLEAR, and the only way to stop
   * saying busy.
   *
   * Capped through the same function every app string crosses under, so a runaway
   * label costs a model 200 characters and not its context window.
   */
  protected busyLabel(affordanceId: string, busy: unknown): string | undefined {
    if (busy === undefined) return undefined;
    if (typeof busy !== "string" || busy.trim() === "") {
      const said =
        typeof busy === "string" ? "an empty label" : `a ${describeKind(busy)}`;
      this.#warnBusyOnce(
        affordanceId,
        `hcifootprint: busy for '${affordanceId}' was ${said}, not a label — so the row says ` +
          `nothing about it. busy is the app's OWN WORDS for what it is doing ('Saving…'), never a flag: ` +
          `there is no boolean form, because a flag would leave this library to author the meaning. Pass a ` +
          `non-empty string, or undefined to stop saying it.`,
      );
      return undefined;
    }
    return sanitizeProduced(busy) as string;
  }

  /** One busy warning per action — a store reconcile can call this on every emission. */
  #warnBusyOnce(affordanceId: string, message: string): void {
    const key = `busy:${affordanceId}`;
    if (this.#busyWarned.has(key)) return;
    this.#busyWarned.add(key);
    this.#warn(message);
  }

  /**
   * Whether firing this action should be refused as TOOL_DISABLED. Protected seam
   * so InteractionSession can consult the INSTANCE-keyed registration first —
   * a per-row disabled button ('id[instance]') must block, not just the base id.
   *
   * ANY wire saying "disabled" lands here: an app that greys a button knows it
   * in one place, and whichever place that is — a registration field, a handle
   * flip, a live store row, or the authored `enabledWhen` — should reach the
   * agent as the same retriable refusal.
   */
  protected isActionDisabled(
    affordanceId: string,
    _opts: Press,
  ): boolean {
    return (
      this.declaredDisabled(affordanceId) ||
      this.#registry.isEnabled(affordanceId) === false
    );
  }

  /**
   * The DECLARATIVE half of disabledness: does the authored `enabledWhen` prove
   * this control is currently greyed out? Protected because the tree layer's
   * instance-aware override still has to ask it — a declaration disables every
   * row of a repeats container at once.
   */
  protected declaredDisabled(affordanceId: string): boolean {
    return this.#disabledByDeclaration(this.spec.affordances[affordanceId]);
  }

  /**
   * `enabledWhen` under the same asymmetry `verify` uses: DISABLED needs proof
   * (one false conjunct proves the conjunction false, whatever the unknown keys
   * hold), and everything else serves the edge unmarked. A key missing from the
   * state view can only ever weaken the answer toward enabled — the library
   * refuses an action because the app said so, never because it could not look.
   */
  #disabledByDeclaration(aff: Affordance | undefined): boolean {
    if (!aff?.enabledWhen) return false;
    return filterVerdict(this.#evalGuard(aff.enabledWhen)) === "failed";
  }

  /**
   * WHICH CONJUNCTS proved it — the evidence behind a `TOOL_DISABLED` refusal.
   *
   * `enabledWhen` is machine-evaluated to decide that refusal and the failing
   * half was then thrown away, so the one reader who cannot see the screen was
   * handed a CONCLUSION it could not name a field for. That hole is where an
   * integration's relay put an invented diagnosis. The proof existed the whole
   * time; nothing new is computed here that the gate did not already compute.
   *
   * THE FAILING CONJUNCTS ONLY, in the shape `GUARD_FAILED` already serves. The
   * ones that held are not why the control is off. Unevaluable keys cannot
   * appear at all — `#evalGuard` drops them before evaluating — so this can
   * never name a key the library did not read.
   *
   * DECLARATION-DRIVEN ONLY, which is the honesty half. An imperative
   * `setEnabled(false)` (registration, group handle, live store row) declares no
   * conditions, and there is nothing to infer from: the app switched the control
   * off and said nothing about why, so the refusal says exactly that much and
   * the authored sentence beside it keeps forbidding a guess.
   *
   * Re-read on the refusal path rather than threaded through
   * {@link isActionDisabled}: that seam is a boolean a subclass overrides
   * (nav-session.ts), and this asks the same declaration against the same state
   * view one statement later, so the two cannot disagree.
   */
  #disabledEvidence(affordanceId: string): FilterCondition[] | undefined {
    const enabledWhen = this.spec.affordances[affordanceId]?.enabledWhen;
    if (!enabledWhen) return undefined;
    const evaluation = this.#evalGuard(enabledWhen);
    if (filterVerdict(evaluation) !== "failed") return undefined;
    // Copy the condition objects: the same shapes ride the gap ledger, and a
    // consumer annotating a refusal must never rewrite the trace.
    const failing = evaluation.conditions
      .filter((condition) => !condition.result)
      .map((condition) => ({ ...condition }));
    // An `enabledWhen: {}` proves disabled while naming nothing (evaluateFilter
    // never matches an empty filter). No conjuncts, no key — absence, not [].
    /* v8 ignore next -- the `undefined` arm is unreachable: it stands for an `enabledWhen: {}` (which proves disabled while naming nothing), and BOTH authoring doors refuse an empty filter before a graph exists. It keeps 'no conjuncts' spelled as absence rather than as an empty list. */
    return failing.length > 0 ? failing : undefined;
  }

  /**
   * Re-baseline the coalesced structure fingerprint. A subclass whose
   * structureFingerprint() override reads its OWN fields must call this once
   * at the end of its constructor (the base constructor cannot: a virtual
   * call there would touch subclass fields before they initialize).
   */
  protected resetStructureBaseline(): void {
    this.#structureFingerprint = this.structureFingerprint();
  }

  /** Detached snapshot of the projected state (live state is immutable-after-swap; never hand out references). */
  state(): Record<string, unknown> {
    return structuredClone(this.#stateView());
  }

  // -------------------------------------------------------------------------
  // available — the LLM's action space
  // -------------------------------------------------------------------------

  available(): AvailableSlice {
    // A touring session (allowUnmaterializedFires) stamps the marker even with
    // an empty registry: every edge honestly says "nothing is bound here"
    // BEFORE the agent fires it, instead of staying silent. A session holding
    // a navigate fn arms the flag for the same reason — materialisation is a
    // meaningful question there even before any handler mounts.
    const flagMaterialized =
      this.#registry.hasAny() ||
      this.#allowUnmaterialized ||
      this.#navigate !== undefined;
    const edges: AvailableEdge[] = [];
    for (const aff of Object.values(this.spec.affordances)) {
      if (!aff.on.includes(this.#node)) continue;
      const { matched, conditions, unevaluable } = this.#evalGuard(aff.guard);
      if (!matched) continue;
      // The wire-shaped input contract, derived once and cached per schema —
      // so this hot path (every refused fire calls available() for its gap
      // row's context) never re-normalizes a zod schema.
      const expects = expectsOf(aff);
      const held = this.#agentRules.strictest(aff);
      // Read ONCE, used twice: the marker below and the app's own reason beside
      // it must answer the same question in the same breath, or a row could
      // carry a reason for a control it also calls clickable.
      const switchedOff =
        this.#registry.isEnabled(aff.id) === false ||
        this.#disabledByDeclaration(aff);
      edges.push({
        affordanceId: aff.id,
        description: aff.description,
        role: aff.role,
        // The stamp mirrors the ONE materialisation question handlerFor
        // answers: registered, OR url-materialisable through navigate.
        ...(flagMaterialized
          ? {
              materialized:
                this.#registry.isRegistered(aff.id) ||
                this.#urlMaterialisable(aff),
            }
          : {}),
        // A disabled tool is served WITH the marker (a greyed button the agent
        // can see), never silently hidden — whether the registration site said
        // so or the authored `enabledWhen` proves it.
        ...(switchedOff ? { enabled: false } : {}),
        // WHY THE APP SAYS IT IS OFF — read HERE, and only on a control that is
        // actually off. A live control carries no blocked sentence however the
        // app declared one (the presence law `whatUnblocks()` keeps, for the same
        // reason: a reason for an open door is a reason to wait for nothing),
        // so an app that declares nothing serves the same bytes it always did.
        ...(switchedOff ? this.#blockedBecauseFor(aff) : {}),
        // THE THIRD STATE, if the app has said it: working right now, in the
        // app's own words. Read exactly where `enabled` is read (the base
        // registration for this action) and stamped exactly how it is stamped —
        // presence only, so silence stays "the library does not know" rather
        // than becoming a cheerful "not busy". Nothing is derived here: no
        // declaration proves it, no clock expires it, no element is consulted.
        ...this.#busyFor(aff.id),
        // What the control HOLDS right now, read HERE — on the fresh row, never
        // stored on `expects` or `binding`, which are shared and deep-frozen so
        // one rendered contract can reach every caller. A value that changes
        // between two turns cannot live on an object built to be shared.
        ...this.#holdsFor(aff, expects),
        evidence: conditions,
        ...(unevaluable.length > 0 ? { guardUnevaluated: unevaluable } : {}),
        schema: aff.schema,
        ...(expects !== undefined ? { expects } : {}),
        highEffect: held.highEffect,
        // The declared destination, served BEFORE the fire: a claim of the app.
        ...(aff.effect?.navigatesTo !== undefined
          ? { navigatesTo: aff.effect.navigatesTo }
          : {}),
        // WHAT THIS CONTROL'S OUTCOME DEPENDS ON, as the app declared it. Copied,
        // not shared: the affordance is frozen, but an edge is a fresh row per
        // call and a consumer that sorts this list in place must not reach the
        // spec. Presence-only — an app that declares no reads serves the row it
        // always served.
        ...(aff.effect?.reads !== undefined
          ? { reads: [...aff.effect.reads] }
          : {}),
        // AND WHAT IT CLAIMS IT WILL CHANGE, copied under the same law.
        ...(aff.effect?.writes !== undefined
          ? { writes: [...aff.effect.writes] }
          : {}),
        // THE DECISION HERE IS A PERSON'S, said on the row a model reads BEFORE
        // it reaches for anything. Presence is the whole claim, and the filter
        // behind it never rides: a served row carries verdicts and stamps, not
        // conditions — the same reason `enabledWhen` itself is not here.
        ...(aff.humanDecides !== undefined
          ? { humanDecides: true as const }
          : {}),
        // WHO MAY PERFORM IT, AND WHOSE CHOICE IT IS — copied, never shared: the
        // affordance is frozen, but an edge is a fresh row per call and a
        // consumer that sorts this list in place must not reach the spec (the
        // law `reads` and `writes` are copied under, one line down).
        //
        // SERVED ON EVERY SESSION, enforcing or not, and that is the disclosure
        // half doing its own job: what the app declared is true whether or not
        // this session refuses on it. Two separate keys because they are two
        // separate facts — folding ownership into permission is the conflation
        // this whole declaration exists to avoid.
        ...(held.principalPolicy?.mayInvoke !== undefined
          ? { mayInvoke: [...held.principalPolicy.mayInvoke] }
          : {}),
        ...(held.principalPolicy?.decisionOwner !== undefined
          ? { decisionOwner: held.principalPolicy.decisionOwner }
          : {}),
        binding: aff.binding,
        ...(aff.descriptionSource === "registration"
          ? { descriptionSource: "registration" as const }
          : {}),
        // AND WHETHER THIS ROW IS HELD BY A FIRE THAT HAS NOT COME TO REST —
        // the verdict, so nobody sends a person to approve an action this
        // session is about to refuse. Only for the scope a ROW can
        // answer for (see AvailableEdge.heldByPriorFire).
        ...(this.#heldByPriorFire(aff)
          ? { heldByPriorFire: true as const }
          : {}),
        // AND WHETHER IT ALREADY EXECUTED under mode 'once' with no person
        // acting since — the same verdict-not-fact contract, same scope limit.
        ...(this.#alreadyPerformed(aff)
          ? { alreadyPerformed: true as const }
          : {}),
      });
    }
    return { version: this.#version, node: this.#node, edges };
  }

  /**
   * The app's "working right now" for one action, or NO KEY. Whatever the app
   * stored is what is served — there is no arithmetic here, and deliberately no
   * per-instance dimension: one served row stands for every mounted card of a
   * repeats container, so picking a card's label would name a card nobody asked
   * about (the reason {@link servesHolds} exists, and the same answer).
   */
  #busyFor(affordanceId: string): { busy: string } | Record<string, never> {
    const busy = this.#registry.busyOf(affordanceId);
    return busy === undefined ? {} : { busy };
  }

  /**
   * THE APP'S OWN REASON THIS CONTROL IS OFF, or NO KEY — the read side of
   * {@link BlockedBecause}, and every arm but the last is absence.
   *
   * Called only from the switched-off arm of a row, which is the whole presence
   * law: this never answers about a live control.
   *
   * - nothing declared → nothing. No fallback: not the failing conjuncts (those
   *   are `evidence`, and they are ours, not the app's words), not a sentence
   *   built here. The refusal's authored line already says nothing here knows
   *   why, and it must stay true wherever the app did not say.
   * - a written sentence → it, REBUILT field by field. The row owns its bytes,
   *   and a reader answering a wider object cannot smuggle extra fields onto a
   *   surface a model reads.
   * - a READER → called fresh, at every row assembly, never cached: the whole
   *   point of the form is a reason that changes while the page is open, and a
   *   cached one would be this library reporting the sentence from last turn.
   *   Returning `undefined` says NOTHING — the same spelling of absence every
   *   other reader in this file uses.
   * - a reader that THROWS, or answers a shape this library cannot read as a
   *   reason → nothing, plus ONE dev warning per action (this runs on every
   *   served row, and every refused fire assembles rows for its gap context, so
   *   a per-call warning is the console flood `watch-page.ts` already refuses).
   *   Keyed by ACTION rather than by action-and-reason — the narrower grain
   *   `holds` uses — because both faults have one correction, "make the reader
   *   answer a usable reason", and one action shouting twice for one mistake
   *   teaches nothing the first line did not.
   *
   * READING THE ANSWER IS PART OF THE READ, exactly as it is for `holds`: a
   * returned object whose own getter throws fails one level below the call, so
   * the whole read — call, judge, copy — sits inside the one guard. Outside it,
   * a single app closure would take down `available()` and, through the gap
   * context, every refused fire.
   */
  #blockedBecauseFor(
    aff: Affordance,
  ): { blockedBecause: BlockedBecause } | Record<string, never> {
    const declared = aff.blockedBecause;
    if (declared === undefined) return {};
    if (typeof declared !== "function")
      return {
        blockedBecause: { says: declared.says, clearedBy: declared.clearedBy },
      };
    try {
      const answered = declared();
      if (answered === undefined) return {};
      // The SAME reading both authoring doors apply to a written sentence, one
      // turn later — whatever the compiler would have refused, a reader is
      // refused for, so the two can never teach different shapes.
      if (blockedBecauseFault(answered) !== undefined) {
        this.#warnBlockedOnce(
          aff.id,
          `hcifootprint: the blockedBecause reader for '${aff.id}' answered something this library cannot ` +
            `read as a reason — the row says nothing about why this control is off rather than printing a ` +
            `reason nobody wrote. Return { says, clearedBy } with a non-empty says and clearedBy one of ` +
            `'app', 'user', 'invalid' — or undefined to say nothing.`,
        );
        return {};
      }
      return {
        blockedBecause: { says: answered.says, clearedBy: answered.clearedBy },
      };
    } catch (error) {
      this.#warnBlockedOnce(
        aff.id,
        `hcifootprint: the blockedBecause reader for '${aff.id}' threw: ${describeThrown(error)} — the row says ` +
          `nothing about why this control is off rather than reporting a reason nobody read.`,
      );
      return {};
    }
  }

  /** One blocked-reason warning per action — this path runs on every served row. */
  #warnBlockedOnce(affordanceId: string, message: string): void {
    if (this.#blockedWarned.has(affordanceId)) return;
    this.#blockedWarned.add(affordanceId);
    this.#warn(message);
  }

  // -------------------------------------------------------------------------
  // holds — what a control is holding right now (the value door)
  // -------------------------------------------------------------------------

  /**
   * Hand over a reader for what one control HOLDS — the per-element
   * DECLARATION door, and the one the sensor forwards `ControlDeclaration.value`
   * into. Returns the release, token-identity like every other declaration pair
   * in this library: it drops the reader it was handed and nothing else, so
   * attach → attach → detach nets to the surviving declaration rather than to
   * silence.
   *
   * PRECEDENCE, stated once: this door OUTRANKS the registration-time `holds:`
   * reader for the same action. A declaration is the more specific statement —
   * it is about the element on screen, not about the tool — which is the same
   * rank order the sensor's own two evidence levels keep.
   *
   * An id no affordance answers to is filed and simply never served. Not a
   * refusal, and deliberately not a warning: a control can be handed over before
   * the tool that declares it is mounted, and shouting at a mount race would
   * teach nothing true.
   *
   * A READING, NOT A BINDING — see {@link AvailableEdge.holds}. Nothing here
   * changes what a fire sends; the fire reads its own payload at act time. And
   * the reader must BE a read: it runs once per served row, on a path every
   * refused fire also walks.
   */
  declareHolds(affordanceId: string, read: () => unknown): () => void {
    const key = canonicalHoldsKey(affordanceId);
    const stack = this.#holdsDeclared.get(key);
    if (stack) stack.push(read);
    else this.#holdsDeclared.set(key, [read]);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const live = this.#holdsDeclared.get(key);
      /* v8 ignore next -- unreachable: these closures are the ONLY writers of #holdsDeclared, each releases once (the `released` latch above), and a stack is deleted only when its last reader leaves — so this reader's own stack is always still here. */
      if (!live) return;
      const at = live.lastIndexOf(read);
      /* v8 ignore next -- and its own entry is always still in that stack, for the same reason. */
      if (at === -1) return;
      live.splice(at, 1);
      if (live.length === 0) this.#holdsDeclared.delete(key);
    };
  }

  /**
   * File a REGISTRATION-time reader, owned by the mount group that declared it —
   * so `unregisterGroup` releases it with the handlers beside it and an unmounted
   * component's closure can never keep answering. Protected: the public
   * registration doors live on the tree layer, which resolves a leaf name to its
   * qualified id first.
   */
  protected registerHolds(
    affordanceId: string,
    group: string,
    read: () => unknown,
  ): void {
    const key = canonicalHoldsKey(affordanceId);
    const existing = this.#holdsRegistered.get(key);
    // The same sentence the handler registry says about the same event, because
    // it is the same event one field over: two groups claiming one control. Last
    // write wins here as it does there — but only the handler side stacks back to
    // a survivor, so a silent replace here ends with the row going BARE when the
    // newer group unmounts while the older one is still on screen.
    if (existing !== undefined && existing.group !== group) {
      this.#warn(
        `hcifootprint: the value reader for '${affordanceId}' was replaced by group '${group}' ` +
          `(previously '${existing.group}') — last registration wins, and releasing '${group}' takes the ` +
          `row's value with it rather than handing it back. Two components claiming one control is the ` +
          `usual cause.`,
      );
    }
    this.#holdsRegistered.set(key, { group, read });
  }

  /**
   * May this edge serve `holds` at all? Yes wherever one action names one
   * control. The tree layer overrides it for a repeats container, where the row
   * stands for many rows at once.
   *
   * Consulted ONLY when a reader exists, so an override that teaches does so to
   * an app that actually declared one.
   */
  protected servesHolds(_affordanceId: string): boolean {
    return true;
  }

  /**
   * What this control holds right now, or NO KEY — the whole read side, and
   * every arm but the last one is absence.
   *
   * - the author's `'none'` → nothing. An action that refuses a value has no
   *   value to hold, and a reader must not be able to re-open a door the author
   *   shut (the sensor's `refusesAValue` law, aimed at this surface).
   * - nothing declared → nothing. There is no fallback: not the app's state
   *   under a same-looking key, not a rendered node. `sensor/payload.ts` states
   *   why in full, and it is the same reason here — a plausible wrong value is
   *   indistinguishable, on the row, from a right one.
   * - a row standing for many rows → nothing (see {@link servesHolds}).
   * - a reader that THROWS → nothing, plus a dev warning (once per action —
   *   this runs on every served row). Never `null`: `null` is a value the app
   *   chose, and stamping it for a failure would report a cleared box the human
   *   never cleared. READING THE VALUE IS PART OF THE READ: a returned object
   *   whose own property getter throws (a revoked proxy, a component mid-
   *   teardown) fails one level below the reader, so the whole read — call,
   *   bound, redact — is inside the one guard. Outside it, a single app value
   *   took down `available()` and, through the gap context, every refused fire.
   * - a value this library cannot read as data → nothing, plus a dev warning. A
   *   Map, a Set, a Date has no own enumerable fields, so bounding it produces
   *   `{}` — and `holds: {}` says THE BOX IS EMPTY about a box that is full.
   *   Absence says the one true thing instead.
   * - a reader answering `undefined` → nothing. `undefined` is how this library
   *   spells absence everywhere else, so building the key here would produce the
   *   one shape this surface promises never to serve.
   * - otherwise → the value, READ LATE (the getter runs at row assembly, so the
   *   row carries what the box holds now rather than a copy of what it held),
   *   bounded exactly like a handler's return, then redacted through
   *   `redactedFields.payload` — REDACTION POINT 4 of 4, because what a control
   *   holds IS the future fire's payload one turn early.
   */
  #holdsFor(
    aff: Affordance,
    expects: unknown,
  ): { holds: unknown } | Record<string, never> {
    // The SERVED contract, not the compiled flag: `'none'` is the author's word
    // and this is the one place both spellings of it arrive as the same value.
    // An ABSENT contract is not 'none' — it neither demands a value nor refuses
    // one — so a declared reader still answers, exactly as a declared value still
    // rides a fire (sensor/payload.ts `takesAValue` / `refusesAValue`).
    if (expects === NO_INPUT) return {};
    const key = canonicalHoldsKey(aff.id);
    const declared = this.#holdsDeclared.get(key);
    const read =
      declared?.[declared.length - 1] ?? this.#holdsRegistered.get(key)?.read;
    if (read === undefined) return {};
    if (!this.servesHolds(aff.id)) return {};
    try {
      const raw = read();
      if (raw === undefined) return {};
      // Bounded first, then hidden: sanitizeProduced flattens what it can into
      // plain objects, so the redaction walk is over a shape it can see all of —
      // the same order, for the same reason, as the record's `produced`. A reader
      // answering a function sanitizes to nothing, which is absence, not
      // `holds: undefined`.
      const bounded = sanitizeProduced(raw);
      if (bounded === undefined) return {};
      if (emptyBoxFor(raw, bounded)) {
        this.#warnHoldsOnce(
          `unreadable:${aff.id}`,
          `hcifootprint: the holds reader for '${aff.id}' answered a ${describeKind(raw)}, which this ` +
            `library cannot carry on a row as data — serving it would print an EMPTY box for a box that ` +
            `is not empty, so the row says nothing about it. Return the plain value the control holds ` +
            `(a string, a number, or an object of them).`,
        );
        return {};
      }
      return { holds: redactFields(bounded, this.#redactedFields.payload) };
    } catch (error) {
      this.#warnHoldsOnce(
        `threw:${aff.id}`,
        `hcifootprint: the holds reader for '${aff.id}' threw: ${describeThrown(error)} — the row says nothing ` +
          `about what this control holds rather than reporting a value nobody read.`,
      );
      return {};
    }
  }

  /**
   * One warning per action per reason. This path runs on every served row — and
   * every refused fire assembles rows for its gap context — so a per-call warning
   * is a console flood, which is the sibling bug `watch-page.ts` already refuses
   * to ship ("an every-click console flood is its own bug").
   */
  #warnHoldsOnce(key: string, message: string): void {
    if (this.#holdsWarned.has(key)) return;
    this.#holdsWarned.add(key);
    this.#warn(message);
  }

  // -------------------------------------------------------------------------
  // registerHandlers — the live-binding wire (declare statically, bind dynamically)
  // -------------------------------------------------------------------------

  /**
   * Build an ActionGroup handle for a generated group id. Protected: the PUBLIC
   * node-scoped entry points (registerActions / registerAction) live on
   * InteractionSession (the tree API — they take a node path). A flat Session
   * binds through {@link registerHandlers}. `setEnabled` may be overridden for
   * instance-aware key mapping.
   */
  protected makeActionGroup(
    group: string,
    node?: string,
    setEnabled?: (actionId: string, enabled: boolean) => void,
    setBusy?: (actionId: string, busy: string | undefined) => void,
  ): ActionGroup {
    return {
      id: group,
      ...(node !== undefined ? { node } : {}),
      setEnabled:
        setEnabled ??
        ((actionId: string, enabled: boolean) =>
          this.setActionEnabled(actionId, enabled, group)),
      setBusy:
        setBusy ??
        ((actionId: string, busy: string | undefined) =>
          this.setActionBusy(actionId, busy, group)),
      unregister: () => this.unregisterGroup(group),
    };
  }

  /**
   * Bind the app's existing handlers to declared actions on a FLAT graph (no
   * node tree). Takes a caller `group` string; the tree API
   * (InteractionSession.registerActions) is preferred where you have a node
   * path — it returns a handle so you never invent a group name.
   */
  registerHandlers(opts: RegisterHandlersOptions): RegisteredHandlers {
    const unknown = Object.keys(opts.handlers).filter(
      (id) => !this.spec.affordances[id],
    );
    if (unknown.length > 0) {
      throw new Error(
        `hcifootprint: registerHandlers group '${opts.group}' includes undeclared affordance(s) ` +
          `${unknown.map((u) => `'${u}'`).join(", ")} — declare them in the navigation graph first ` +
          `(known: ${Object.keys(this.spec.affordances).join(", ")}).`,
      );
    }
    this.#parts.add(opts.group);
    const triggers: Record<string, (payload?: unknown) => FireResult> = {};
    for (const [affordanceId, handler] of Object.entries(opts.handlers)) {
      this.bindHandler(opts.group, affordanceId, handler);
      triggers[affordanceId] = (payload?: unknown) =>
        this.fire(affordanceId, { source: "user", payload });
    }
    this.noteStructureChange();
    const registered = new Set(Object.keys(opts.handlers));
    return {
      triggers,
      // A door that registers an action should be able to grey it out, as the
      // group handle on the tree API does. Else a flat session could mount a
      // control and had no way to say it is currently unclickable.
      //
      // SCOPED TO WHAT THIS GROUP REGISTERED, which is why the capability is not
      // simply public on the session: enablement belongs to whoever mounted the
      // control, and a caller reaching past that would be switching off someone
      // else's button.
      setEnabled: (actionId: string, enabled: boolean) => {
        this.#assertGroupGoverns(
          opts.group,
          registered,
          actionId,
          "enable/disable",
        );
        this.setActionEnabled(actionId, enabled, opts.group);
      },
      // THE THIRD STATE, through the same door and under the same scope. A
      // control is clickable, switched off, or working; two of the three had a
      // wire here and the third did not, which is an asymmetry rather than a
      // decision — and one with a consequence, since `useWorking` takes handles
      // by their `setBusy`.
      setBusy: (actionId: string, label: string | undefined) => {
        this.#assertGroupGoverns(
          opts.group,
          registered,
          actionId,
          "set busy on",
        );
        this.setActionBusy(actionId, label, opts.group);
      },
      unregister: () => this.unregisterGroup(opts.group),
    };
  }

  /**
   * A group governs only what it mounted. Shared by both state wires on the
   * handle so they can never drift into two different scoping rules — the
   * refusal names what this group actually registered, so the caller can see
   * whose control they reached for.
   */
  #assertGroupGoverns(
    group: string,
    registered: ReadonlySet<string>,
    actionId: string,
    verb: string,
  ): void {
    if (registered.has(actionId)) return;
    throw new Error(
      `hcifootprint: group '${group}' cannot ${verb} '${actionId}' — it registered ` +
        `${[...registered].map((id) => `'${id}'`).join(", ")}. A group governs only what it mounted.`,
    );
  }

  /** Remove every live binding currently owned by `group` (component unmount). */
  unregisterGroup(group: string): string[] {
    this.#parts.delete(group);
    const removed = this.#registry.unregisterGroup(group);
    // D21 — a contextful wrapper's site and its anchor go with the handlers that
    // brought them, on the same terms: a group that still brings one keeps its wire.
    for (const release of this.#contextReleases.get(group) ?? []) release();
    this.#contextReleases.delete(group);
    // The group's value readers go with its handlers: an unmounted component's
    // closure still answering "what does this control hold" is the stale-read bug
    // this whole surface exists to avoid. Ownership-checked like the registry's
    // own removal — a group that re-declared after this one keeps its reader.
    for (const [id, entry] of this.#holdsRegistered) {
      if (entry.group === group) this.#holdsRegistered.delete(id);
    }
    this.#agentRules.drop(group);
    if (removed.length > 0) this.noteStructureChange();
    return removed;
  }

  /** What a mounted part says to hold back an agent, kept until the part leaves (agent-rules.ts). */
  protected holdAgents(actionId: string, group: string, said: SaidRules): void {
    this.#agentRules.add(actionId, group, said);
  }

  /** Why an affordance is (or is not) available right now — per-condition evidence. */
  explain(affordanceId: string): Explanation {
    const aff = this.spec.affordances[affordanceId];
    if (!aff) {
      throw new Error(
        `hcifootprint: unknown affordance '${affordanceId}'. Known: ${Object.keys(this.spec.affordances).join(", ")}.`,
      );
    }
    const offeredOnThisNode = aff.on.includes(this.#node);
    const { matched, conditions, unevaluable } = this.#evalGuard(aff.guard);
    return {
      affordanceId,
      node: this.#node,
      offeredOnThisNode,
      guardPassed: matched,
      available: offeredOnThisNode && matched,
      evidence: conditions,
      ...(unevaluable.length > 0 ? { guardUnevaluated: unevaluable } : {}),
    };
  }

  /** Journey-level disclosure for the planning LLM (descriptions + feasibility, no tool detail). */
  availableJourneys(): {
    version: number;
    node: string;
    journeys: AvailableJourney[];
  } {
    const journeys: AvailableJourney[] = [];
    for (const journey of Object.values(this.spec.journeys)) {
      const pre = this.#evalGuard(journey.precondition);
      const entry = this.spec.affordances[journey.steps[0]];
      const entryGuard = this.#evalGuard(entry.guard);
      journeys.push({
        id: journey.id,
        description: journey.description,
        steps: [...journey.steps],
        preconditionPassed: pre.matched,
        evidence: pre.conditions,
        ...(pre.unevaluable.length > 0
          ? { preconditionUnevaluable: pre.unevaluable }
          : {}),
        entryAvailable: entry.on.includes(this.#node) && entryGuard.matched,
      });
    }
    return { version: this.#version, node: this.#node, journeys };
  }

  // -------------------------------------------------------------------------
  // Journey frames — which journey is on the way, and which of its steps are done
  // -------------------------------------------------------------------------

  /**
   * Commit to a journey: opens its frame, the record of who set out on it, when,
   * and which of its steps have been done since. One frame at a time.
   *
   * Never-trap invariant: an agent commit whose entry step cannot materialise
   * right now is refused ENTRY_NOT_MATERIALIZED instead of opening a frame
   * that could never act (see the gate below).
   */
  commitJourney(
    journeyId: string,
    opts?: { source?: Principal },
  ): CommitJourneyResult {
    const journey = this.spec.journeys[journeyId];
    if (!journey) {
      return {
        ok: false,
        reason: "UNKNOWN_JOURNEY",
        known: Object.keys(this.spec.journeys),
      };
    }
    if (this.#frame) {
      return {
        ok: false,
        reason: "FRAME_ALREADY_OPEN",
        journeyId: this.#frame.journeyId,
      };
    }
    const pre = this.#evalGuard(journey.precondition);
    if (!pre.matched) {
      return {
        ok: false,
        reason: "PRECONDITION_FAILED",
        evidence: pre.conditions,
      };
    }
    const principal = opts?.source ?? DEFAULT_PRINCIPAL;
    // THE NEVER-TRAP COMMIT GATE (the last refusal): a journey whose ENTRY step
    // could not act right now must never open its frame — the agent would be on
    // the way where the first thing it was promised cannot act. The question is
    // couldMaterialise: handlerFor's
    // widened resolution (registered, else navigate-derived) PLUS any
    // instance-keyed wiring, because the gate refuses only frames that could
    // NEVER act — a repeats entry bound per card CAN act (the fire that
    // follows carries the instance key). Commits of an agent, and of nobody in
    // particular, gate here: a person drives the app itself, and a tour's fires
    // are already honest no-ops. Registered-but-disabled entries pass (TOOL_DISABLED is
    // retriable, not missing wiring). The refusal lands ONE gap row and
    // touches no state — no transition, no commit bundle.
    if (!answersForItself(principal) && !this.#allowUnmaterialized) {
      const entryId = journey.steps[0];
      const entry = this.spec.affordances[entryId];
      if (!this.couldMaterialise(entryId)) {
        this.recordRejection(
          entryId,
          "ENTRY_NOT_MATERIALIZED",
          principal,
          undefined,
          undefined,
          {
            gestureKind: entry?.binding?.kind,
            journeyId,
          },
        );
        return {
          ok: false,
          reason: "ENTRY_NOT_MATERIALIZED",
          affordanceId: entryId,
          ...(entry?.binding ? { gesture: entry.binding } : {}),
        };
      }
    }
    this.#frame = {
      journeyId,
      status: "open",
      principal,
      openedAt: Date.now(),
      openedAtVersion: this.#version,
      firedSteps: [],
      inferredSteps: [],
    };
    this.#version++;
    this.#bumpStructure();
    return ownAnswer({ ok: true, frame: this.#frameCopy()!, plan: this.journeyPlan(journeyId), version: this.#version });
  }

  /**
   * Close the open frame. Default reason: 'completed' if every step
   * came to rest successfully while the frame was open, else 'cancelled'. Returns the closed
   * frame, or null when none was open.
   */
  leaveJourney(opts?: {
    reason?: "completed" | "cancelled";
  }): JourneyFrame | null {
    if (!this.#frame) return null;
    const journey = this.spec.journeys[this.#frame.journeyId];
    const completed = this.#journeyCompletions(this.#frame);
    const allDone = journey.steps.every((step) => completed.has(step));
    if (opts?.reason === "completed" && !allDone) {
      throw new Error(
        `hcifootprint: journey '${journey.id}' cannot be completed while steps are unsettled or unsuccessful. Read journeyPlan() and settlementOf() before closing it, or leave with reason 'cancelled'.`,
      );
    }
    this.#frame.status = opts?.reason ?? (allDone ? "completed" : "cancelled");
    this.#frame.closedAtVersion = this.#version;
    this.#frames.push(this.#frame);
    const closed = this.#frameCopy(this.#frame);
    this.#frame = null;
    this.#version++;
    this.#bumpStructure();
    return closed;
  }

  /** The open journey frame (snapshot), or null. */
  journeyFrame(): JourneyFrame | null {
    return this.#frameCopy();
  }

  /** Frame history: every closed frame (completed / cancelled / demoted), oldest first. */
  frames(): JourneyFrame[] {
    return this.#frames.map((f) => this.#frameCopy(f)!);
  }

  /**
   * HOW DO I GET THERE — the fewest declared hops from where the cursor is to
   * `pageId`, each naming the action whose claim makes the hop.
   *
   * `[]` when you are already there; `null` when nobody declares a route — the
   * honest absence, not "it cannot be reached", because an app may navigate in
   * ways it never declared.
   *
   * DERIVED from `effect.navigatesTo`, which exists for other reasons. Pages
   * declare no edges to each other; an action's claim IS the edge, so there is
   * nothing to author and nothing that can drift.
   *
   * A ROUTE IS NOT A PLAN, and not a permission. It reports declared hops in
   * fewest-hops order — arithmetic, not preference; a preferred order toward a
   * goal is a journey, which is declared. And it does not promise the hops are
   * open: a guard may be closed or a control greyed. Availability is answered
   * on the row of the action you are about to reach for, and is deliberately
   * NOT guessed here for pages you have not arrived at, because the state at a
   * page this session has never seen is a thing it cannot honestly speak to.
   */
  howToReach(pageId: string): RouteStep[] | null {
    // A PAGE NOBODY DECLARED IS A DIFFERENT ANSWER FROM A PAGE NOBODY ROUTES TO,
    // and `null` cannot be both. Read as honest absence, a typo or a renamed page
    // would say "this app declares no way there" — turning a caller's mistake
    // into a finding about the app, and an under-declared graph is exactly what a
    // reader of this method is trying to detect. Every sibling read refuses an
    // unknown id by name (`explain`, `journeyPlan`), and the known list is right
    // here, so the refusal teaches instead of misinforming.
    if (!Object.hasOwn(this.spec.pages, pageId)) {
      throw new Error(
        `hcifootprint: unknown page '${pageId}'. Known: ${Object.keys(this.spec.pages).join(", ")}.`,
      );
    }
    return routeBetween(this.spec.affordances, this.#node, pageId);
  }

  /**
   * WHAT WOULD FREE THIS ACTION — the actions whose declared writes touch a key
   * this one is waiting on, each with the specific keys.
   *
   * The same rule `journeyPlan` runs over a journey's steps, widened to every
   * declared action: DERIVED, never authored. Both halves already exist for
   * other reasons (`writes` powers verification; `guard` and `enabledWhen`
   * power availability), so nothing new is declared and nothing can drift.
   *
   * IT ANSWERS A QUESTION A GREYED CONTROL OTHERWISE CANNOT. `enabled: false`
   * says a control is off; this says what the app itself claims would change
   * that — so a reader stops re-firing a dead button to find out.
   *
   * FOUR HONESTY LIMITS, each a test:
   * - **Only the conditions that did NOT hold.** The keys are evaluated against
   *   live state, never read off the declaration. A control is offered at all
   *   only once its guard HOLDS, so naming actions that write a satisfied
   *   condition's keys would answer with the actions that DESTROY the thing the
   *   control is standing on — "discard the draft", "log out" — and read as
   *   advice to fire them. Inverted, and inverted toward the highest-effect
   *   actions in the app. What is not holding it back is not an answer to what
   *   would free it.
   * - **A claim, not a promise.** `writes` is the app's claim that an action
   *   changes a key. This reports the claim; firing that action is not promised
   *   to free this one.
   * - **Silence over guessing.** An action nobody claims to write a key for
   *   returns `[]` — the honest "nothing here knows what would change it",
   *   never an invented suggestion. A condition the library could not evaluate
   *   is dropped by the same law: it is not evidence of a block.
   * - **Never a plan.** The list is unordered and unranked. Ordering intent is
   *   a journey, which is declared, not derived.
   *
   * Scope is every declared action, not just this node's: the control that
   * frees a greyed button often lives on another page, and hiding a true
   * answer to keep the list short would be the wrong trade.
   */
  whatUnblocks(affordanceId: string): DependencyEdge[] {
    const aff = this.spec.affordances[affordanceId];
    return unblockingDependencies(
      this.spec.affordances,
      Object.keys(this.spec.affordances),
      affordanceId,
      [...this.#unmetKeys(aff?.guard), ...this.#unmetKeys(aff?.enabledWhen)],
    );
  }

  /**
   * The conjunct keys of one declared condition that the app's CURRENT state
   * does not meet. Unevaluable keys never appear — `#evalGuard` drops them
   * before evaluating, so this can only ever name a key the library actually
   * read and actually found wanting.
   */
  #unmetKeys(filter: WhereFilter | undefined): string[] {
    if (!filter) return [];
    return this.#evalGuard(filter)
      .conditions.filter((condition) => !condition.result)
      .map((condition) => condition.key);
  }

  /**
   * One completion decision over existing frame membership and settlement facts.
   * A committed record is not a finished handler. No copied task ledger is kept:
   * each read folds the latest actual attempt in this pass, and keeps inferred
   * completion marked as such until an actual attempt supersedes that guess.
   */
  #journeyCompletions(frame: JourneyFrame | null): ReadonlyMap<string, "done" | "inferred-done"> {
    const completed = new Map<string, "done" | "inferred-done">();
    if (!frame) return completed;
    for (const step of frame.inferredSteps) completed.set(step, "inferred-done");
    const fired = new Set(frame.firedSteps);
    for (const step of fired) completed.delete(step);
    const candidates = new Set([...fired, ...frame.inferredSteps]);
    const latest = new Map<string | undefined, TransitionRecord | undefined>(
      [...candidates].map((step) => [step, undefined]),
    );
    let remaining = candidates.size;
    for (let index = this.#transitions.length - 1; index >= 0 && remaining > 0; index--) {
      const row = this.#transitions[index];
      if (row.cursorVersion <= frame.openedAtVersion) break;
      if (row.cause.kind !== "fired" ||
          (row.cause.inferred && row.attribution.basis === "signature-match")) continue;
      const step = row.cause.affordanceId;
      if (!latest.has(step) || latest.get(step) !== undefined) continue;
      latest.set(step, row);
      remaining--;
    }
    for (const step of candidates) {
      const row = latest.get(step);
      if (!row) continue;
      completed.delete(step);
      const settlement = this.#settlements.get(row.id);
      // An unknown receipt never says 'committed'; the row does once the app knows.
      if (fired.has(step) && row.outcome === "committed" && settlement !== undefined &&
          (settlement.outcome === "committed" || settlement.transition.outcomeUnknown) &&
          settlement.effectStatus !== "refused") {
        completed.set(step, "done");
      }
    }
    return completed;
  }

  /**
   * The DERIVED intra-journey dependency DAG with live status. Dependencies are
   * computed, never authored: step B depends on step A when A's declared
   * effect.writes overlap B's guard keys — the guard×effect atoms already
   * encode the ordering, so it cannot drift from the graph.
   */
  journeyPlan(journeyId: string): JourneyPlan {
    const journey = this.spec.journeys[journeyId];
    if (!journey) {
      throw new Error(
        `hcifootprint: unknown journey '${journeyId}'. Known: ${Object.keys(this.spec.journeys).join(", ")}.`,
      );
    }
    const frameForJourney = this.#frame?.journeyId === journeyId ? this.#frame : null;
    const completed = this.#journeyCompletions(frameForJourney);
    const steps: JourneyPlanStep[] = journey.steps.map((stepId) => {
      const aff = this.spec.affordances[stepId];
      const dependsOn = stepDependencies(
        this.spec.affordances,
        journey.steps,
        stepId,
      );

      const { matched, conditions, unevaluable } = this.#evalGuard(aff.guard);
      const status = completed.get(stepId) ?? (!matched
            ? "blocked"
            : aff.on.includes(this.#node)
              ? "ready"
              : "off-node");
      return {
        affordanceId: stepId,
        description: aff.description,
        status,
        dependsOn,
        onNodes: [...aff.on],
        ...(status === "blocked"
          ? { blockedOn: conditions.filter((c) => !c.result) }
          : {}),
        ...(unevaluable.length > 0 ? { guardUnevaluated: unevaluable } : {}),
        // The per-step conditional facts already ride this row; ownership is
        // one more, so nobody has to derive it a second time and risk two lists
        // that disagree about one control's owner.
        ...(aff.humanDecides !== undefined
          ? { humanDecides: true as const }
          : {}),
      } as JourneyPlanStep;
    });
    return { journeyId, description: journey.description, steps };
  }

  /**
   * journeyPlan() for an id the caller did not author — a model's, a URL's, a
   * config file's — answering with a value instead of a throw. Same plan; the
   * failure arm is the UNKNOWN_JOURNEY shape commitJourney() already returns.
   *
   * journeyPlan() keeps throwing, deliberately. Every caller inside the library
   * passes an id the spec itself just yielded, and there an unknown id is a bug
   * that should stop the program, not a branch someone forgets to write. This
   * is the door for ids that arrive from outside, where not-a-journey is an
   * ordinary answer.
   *
   * Membership is Object.hasOwn rather than a truthiness lookup BECAUSE the ids
   * here are untrusted: `journeys['constructor']` is truthy on any plain object,
   * so a lookup would sail past the guard and fail downstream reading `.steps`
   * off Object's constructor — a TypeError where the caller asked for exactly
   * the honest "no such journey" this method exists to give.
   */
  tryJourneyPlan(journeyId: string): TryJourneyPlanResult {
    if (!Object.hasOwn(this.spec.journeys, journeyId)) {
      return {
        ok: false,
        reason: "UNKNOWN_JOURNEY",
        known: Object.keys(this.spec.journeys),
      };
    }
    return { ok: true, plan: this.journeyPlan(journeyId) };
  }

  /**
   * WHERE ONE JOURNEY STANDS — one settled word for the whole chain, and the
   * facts behind it.
   *
   * The question a reader actually has between turns is not "what may I fire
   * next" (that is the plan's) but "whose turn is it, and is
   * this thing moving". Answering it from the plan alone means re-implementing
   * library law outside the library — whose decision a step is, when a refusal is
   * a failure and when it is nothing of the kind — and two surfaces that
   * re-derive it can disagree about one chain.
   *
   * A PURE FOLD over the plan, the decisions book, retained settlements and frame
   * history. No state of its own, no cache, no timer, and
   * it never fires: computed fresh on every call, so the word is true about NOW
   * rather than about the last time somebody asked. Two calls in a row change
   * nothing and agree with each other.
   *
   * The walk, stated as the walk it is:
   *
   * 1. An OPEN frame for this journey governs. Otherwise a latest-closed
   *    `'completed'` frame answers `'done'`; a cancelled or demoted one
   *    contributes history and never a verdict — abandonment is not completion
   *    and not failure — so the live plan is walked instead.
   * 2. Walk the steps in chain order. The FIRST step that is not done is the
   *    GOVERNING step, and its hold names the standing: a decision that belongs
   *    to a person (`'with-the-human'`), a last attempt that came to rest badly
   *    (`'failed'`), an evaluated failing guard (`'blocked'`), else
   *    `'in-progress'`.
   * 3. Every step done → `'done'`. A journey nobody has started walks arm 2 like
   *    any other, and `'in-progress'` with `stepsDone: 0` is the honest reading
   *    of "open, and nothing holds it" — the counts say plainly that nothing has
   *    fired.
   *
   * `'failed'` IS NEVER MINTED FROM A PAUSE. Not from a press that wants a
   * person's yes, not from a guard, disabled or materialization refusal. A refusal is not an execution: nothing ran, so
   * nothing failed. `'failed'` requires a fire that actually came to rest badly,
   * and the evidence carries a POINTER to it — the receipt itself stays
   * {@link Session.settlementOf}'s to give.
   *
   * Throws on an id this graph does not have, exactly as
   * {@link Session.journeyPlan} does and through that method's own refusal —
   * ask {@link Session.tryJourneyPlan} first where the id is not your own.
   */
  journeyStanding(journeyId: string): JourneyStanding {
    // journeyPlan's throw IS this method's throw: one refusal, so an unknown id
    // can never be answered one way here and another way there.
    const plan = this.journeyPlan(journeyId);
    const stepsTotal = plan.steps.length;
    const isDone = (step: JourneyPlanStep): boolean =>
      step.status === "done" || step.status === "inferred-done";

    if (this.#frame?.journeyId !== journeyId) {
      const closed = this.#frames
        .filter((frame) => frame.journeyId === journeyId)
        .pop();
      if (closed?.status === "completed") {
        const journeySteps = this.spec.journeys[journeyId].steps;
        const stepsDone = journeySteps.filter(
          (step) =>
            closed.firedSteps.includes(step) ||
            closed.inferredSteps.includes(step),
        ).length;
        return {
          journeyId,
          standing: "done",
          evidence: { stepsDone, stepsTotal },
        };
      }
    }

    const stepsDone = plan.steps.filter(isDone).length;
    const governing = plan.steps.find((step) => !isDone(step));
    if (governing === undefined) {
      return {
        journeyId,
        standing: "done",
        evidence: { stepsDone, stepsTotal },
      };
    }
    const step = governing.affordanceId;
    const counts = { step, stepsDone, stepsTotal };

    // THE DECISION IS THEIRS. `made: true` stays here rather than moving the
    // chain on by itself — that is the resumption cue, said in data, and acting
    // on it is the caller's move.
    const decision = this.#decisionFor(step);
    if (decision !== undefined && governing.status === "ready") {
      return {
        journeyId,
        standing: "with-the-human",
        evidence: {
          ...counts,
          ...(decision.about !== undefined ? { about: decision.about } : {}),
          made: decision.made,
          ...(decision.madeBy !== undefined ? { madeBy: decision.madeBy } : {}),
        },
      };
    }

    const failedAt = this.#lastAttemptCameToRestBadly(step,
      this.#frame?.journeyId === journeyId ? this.#frame.openedAtVersion : undefined);
    if (failedAt !== undefined) {
      return {
        journeyId,
        standing: "failed",
        evidence: { ...counts, transitionId: failedAt },
      };
    }
    // EVALUATED failing conditions, and the plan already answers exactly that:
    // it carries `blockedOn` on a step whose guard was evaluated and failed, and
    // on no other. A step held only by keys nobody could read is not blocked,
    // carries none, and falls through to the honest word below.
    if (governing.blockedOn !== undefined) {
      return {
        journeyId,
        standing: "blocked",
        evidence: { ...counts, blockedOn: governing.blockedOn },
      };
    }
    // Taken-on-faith is not blocked — the same asymmetry as everywhere else —
    // so the marker is carried rather than resolved into a verdict.
    return {
      journeyId,
      standing: "in-progress",
      evidence: {
        ...counts,
        ...(governing.guardUnevaluated
          ? { guardUnevaluated: governing.guardUnevaluated }
          : {}),
      },
    };
  }

  /** The decision row for one action, or nothing where the app declared none. */
  #decisionFor(affordanceId: string): DecisionStatus | undefined {
    return this.decisions().find((row) => row.affordanceId === affordanceId);
  }

  /**
   * The id of this action's LAST fire, when that fire came to rest badly and
   * nothing has succeeded since — a refused settlement, or a record the app
   * rejected or rolled back.
   *
   * The LAST attempt only, which is what makes "with no later success" true
   * without a second pass: a fire that went well after a failed one is simply
   * the row this walk stops on.
   */
  #lastAttemptCameToRestBadly(affordanceId: string, afterVersion?: number): string | undefined {
    for (let i = this.#transitions.length - 1; i >= 0; i--) {
      const row = this.#transitions[i];
      if (afterVersion !== undefined && row.cursorVersion <= afterVersion) break;
      if (row.cause.kind !== "fired" ||
          (row.cause.inferred && row.attribution.basis === "signature-match") ||
          row.cause.affordanceId !== affordanceId)
        continue;
      const badly =
        this.#settlements.get(row.id)?.effectStatus === "refused" ||
        row.outcome === "rejected" ||
        row.outcome === "rolled-back";
      return badly ? row.id : undefined;
    }
    return undefined;
  }

  // -------------------------------------------------------------------------
  // Principal-bound ports — say who you are ONCE, at the boundary
  // -------------------------------------------------------------------------

  /**
   * THIS SESSION'S DOORS, WITH THE PRINCIPAL ALREADY ON THEM. This one speaks as
   * a person, and files its acts under `'user'`.
   *
   * ```ts
   * const person = session.asHuman();
   * person.fire('checkout.place-order');   // no `source` to forget, or to get wrong
   * ```
   *
   * An argument on every call is an argument that gets omitted, or copied from the
   * wrong line. Said once, at the boundary where the caller's identity is actually
   * known, it cannot drift call by call.
   *
   * IT IS THE SAME ASSERTION, NOT A STRONGER ONE. A port fire stamps
   * `attribution.basis: 'caller-asserted'`, exactly as `fire({ source })` does —
   * the same caller making the same claim with less repetition. Recording
   * ergonomics as evidence would be laundering convenience into proof.
   *
   * WHAT IS DELIBERATELY NOT ON IT: `updateState` (see {@link PrincipalPort}).
   * And an agent has no such door: it presses through an action list (`joinActionList`).
   */
  asHuman(): PrincipalPort {
    return this.#portFor("human");
  }

  /** The same door, speaking as the app itself. */
  asSystem(): PrincipalPort {
    return this.#portFor("system");
  }

  /**
   * One port. Every method routes through `this`, so a subclass's own gates
   * (InteractionSession's tree checks) hold for a port exactly as they do for a
   * direct call — a port that reached past them would be a way around the
   * library rather than a way into it.
   */
  #portFor(as: PrincipalPort["as"]): PrincipalPort {
    const principal = as === "human" ? "user" : as;
    return {
      as,
      principal,
      // The bound principal is spread LAST on purpose: a caller cannot pass
      // `source` (the type forbids it) and a plain-JS caller who tries cannot
      // win — a port that could be talked out of its own principal would be
      // worse than no port at all.
      fire: (affordanceId, opts) =>
        this.fire(affordanceId, { ...opts, source: principal }),
      sync: (observedNode, opts) =>
        this.sync(observedNode, { ...opts, principal }),
      reportGap: (opts) => this.reportGap({ ...opts, principal }),
    };
  }

  // -------------------------------------------------------------------------
  // fire — apply a transition with provenance
  // -------------------------------------------------------------------------

  /**
   * Returned transition records are LIVE views — settlement updates them in
   * place. `effectStatus` is the opposite: a reading taken at return time, and
   * because the handler is always deferred it can never say 'performed' here.
   * `whenSettled` carries the later truth, once, as a snapshot.
   *
   * `opts` is optional at RUNTIME and required in TypeScript: a JS caller's
   * `fire('page.tool')` is answered instead of crashing on `opts.source`,
   * while a typed caller is still made to name the principal. An omitted
   * source reads as 'unknown'.
   *
   * AN AGENT PRESSES THROUGH AN ACTION LIST (`joinActionList`): it has looked
   * there first, the list judges what it hands over, and asks a person where the
   * app wants a yes. So a press that says 'agent' and that no list brings is
   * refused LIST_REQUIRED, whatever the action. `invoke: false` reports motion
   * that really happened, and is written down for everybody.
   *
   * A PERSON'S YES. Where the app wants one (`confirm: true`, or a policy with
   * `requiresHumanApproval`), only an action list can bring it. There is no field
   * for one on {@link FireOptions} and there never will be: a word the caller
   * controls is not evidence. 'user' and 'system' answer for themselves. So the
   * press of a list without a yes is refused APPROVAL_REQUIRED, and so is a press
   * that does not say whose it is.
   */
  fire(affordanceId: string, opts: FireOptions): FireResult {
    opts ??= UNATTRIBUTED_FIRE;
    // READ AND CLEARED ON THE FIRST LINE. The contextful channel is one-shot by
    // construction (see #contextFire): a fire that never reached this line —
    // refused by a tree gate in the InteractionSession override — cannot leave
    // the channel armed for somebody else's fire, and neither can a nested fire
    // inherit it.
    const assist = this.#contextFire;
    this.#contextFire = null;
    // One reading of the principal for every gate, ledger row and cause below
    // — an opts object built at runtime can arrive with `source` missing even
    // though the default above covered the no-arguments call.
    const source = principalOf(opts);
    const via = viaList(opts);
    if (source === "agent" && opts.invoke !== false && via === undefined) {
      this.recordRejection(affordanceId, "LIST_REQUIRED", source);
      this.#warnNoList(affordanceId);
      return { ok: false, reason: "LIST_REQUIRED", affordanceId };
    }
    const aff = this.spec.affordances[affordanceId];
    if (!aff) {
      const available = this.available().edges.map((e) => e.affordanceId);
      this.recordRejection(
        affordanceId,
        "UNKNOWN_AFFORDANCE",
        source,
        undefined,
        available,
      );
      return { ok: false, reason: "UNKNOWN_AFFORDANCE", available };
    }
    if (!aff.on.includes(this.#node)) {
      this.recordRejection(affordanceId, "NOT_ON_NODE", source);
      return { ok: false, reason: "NOT_ON_NODE", node: this.#node };
    }
    // Guards are re-evaluated at fire time — plan-time guards are advisory.
    const { matched, conditions, unevaluable } = this.#evalGuard(aff.guard);
    if (!matched) {
      this.recordRejection(affordanceId, "GUARD_FAILED", source, conditions);
      return { ok: false, reason: "GUARD_FAILED", evidence: conditions };
    }
    const frame = this.#frameReading(Object.keys(aff.guard ?? {}));
    // The input-less action's door, and the ONE place its law applies. An
    // action the author declared `'none'` on takes nothing: a real payload is
    // refused with the shape it sent (PAYLOAD_INVALID), and a BLANK one
    // normalizes to nothing at all.
    //
    // Normalizing is no convenience: a uniform { value: string, required }
    // relay contract forces a model to send `value: ''` to a click-only
    // control, and in the handler that empty string would OVERRIDE the app's
    // own authored default — selecting nothing. Erased here, it can never reach
    // the handler.
    //
    // Exactly this door: a schema-bearing action is untouched ('' is a real
    // value there — clearing a field), and an action that declared no input at
    // all is untouched too, because the library cannot know and does not guess.
    if (aff.noInput) {
      const check = checkNoInput(opts.payload);
      if (!check.ok) {
        this.recordRejection(affordanceId, "PAYLOAD_INVALID", source);
        return { ok: false, reason: "PAYLOAD_INVALID", issues: check.issues };
      }
      // Every downstream reader — the record, the handler — sees one normalized
      // truth, because there is one object to read it from.
      opts = { ...opts, payload: undefined };
    }
    // The app's own checker is asked for EVERY source, deliberately — including
    // the record-only sensor and the app's own 'user'/'system' fires, which the
    // rules below DO exempt. It is the app's code at its own door, so a fire it
    // turns away is drift worth a ledger row wherever it came from.
    // What a person has said yes to in a list was checked there, and a checker can write: it does not get it again.
    if (aff.schema !== undefined && !via?.isApproved) {
      const validation = validatePayload(aff.schema, opts.payload);
      if (!validation.ok) {
        this.recordRejection(affordanceId, "PAYLOAD_INVALID", source);
        return {
          ok: false,
          reason: "PAYLOAD_INVALID",
          issues: validation.issues,
        };
      }
    }
    // SELECT ONCE. The transition event below is synchronous, and a listener
    // may unregister/remount from inside it. Re-reading the registry after that
    // emit would let the capability gates approve binding A while this exact
    // occurrence executed binding B.
    const invocation =
      opts.invoke === false
        ? undefined
        : this.resolveInvocation(affordanceId, opts);
    // Read at the same moment: the app's own code ran above, and it can have mounted the part whose function was picked.
    const held = answersForItself(source) ? aff : this.#agentRules.strictest(aff);
    const unmaterialized = opts.invoke !== false && invocation === undefined;
    const honestNoOp = unmaterialized && !answersForItself(source);
    // The one question every settlement arm below asks: will OUR side actually
    // execute anything? (`unmaterialized` already answered "invoke wanted but
    // nothing bound" — this is the same lookup, not a second one.)
    //
    // A DIRECT contextful call answers YES through the second arm, and it is the
    // whole reason that arm exists: the fire is record-only (the app is running
    // its own function, and a session that invoked as well would run one human
    // click twice), yet somebody IS executing it — so the settlement must stay
    // open until that somebody reports, exactly as it does for a handler this
    // session ran itself. Without it a human's click on a no-writes action
    // settles 'unobservable' before the app's own function has even started.
    const handlerWillRun =
      (opts.invoke !== false && !unmaterialized) || assist?.direct === true;
    // Last of the CAPABILITY refusals, and still ahead of the two gates below,
    // which are the AUTHORITY question: never send a human to approve an
    // action that is guard-closed, mis-shaped, greyed out, wired to nothing or
    // about to be turned away as a repeat.
    const { refusal, ...repeatMark } = this.#buttonSays(aff, opts, invocation);
    if (refusal !== undefined) {
      const evidence = refusal.reason === "TOOL_DISABLED" ? refusal.evidence : undefined;
      const gestureKind = refusal.reason === "NOT_MATERIALIZED" ? refusal.gesture?.kind : undefined;
      this.recordRejection(affordanceId, refusal.reason, source, evidence, undefined, { gestureKind });
      return refusal;
    }
    // THE PRINCIPAL GATE (enforcePrincipalPolicy — opt-in, absent by default).
    //
    // AHEAD OF THE YES BELOW, and the order is the law it encodes: "may this
    // actor perform this at all?" outranks "did a person approve this one?".
    // No yes can authorize an act the app says this principal may never make, so
    // asking a human to approve it would spend their attention on the wrong
    // question — the never-trap in its politest form.
    //
    // BEHIND every capability refusal above, exactly as the yes is: never refuse
    // on AUTHORITY an action that is guard-closed, mis-shaped, greyed out or
    // wired to nothing.
    //
    // A REQUEST TO ACT IS GATED; A REPORT OF AN ACT IS RECORDED. That is the one
    // line, and `invoke: false` is which side of it a call is on — the DOM
    // sensor and a contextful direct call are the app telling this library what
    // already happened, and refusing those would be the library denying reality.
    // Note what the line is NOT: it is not keyed on 'agent'. A `mayInvoke:
    // ['agent']` declaration that refused nobody but agents would be a policy
    // that cannot say what it plainly says.
    //
    // THE EFFECT GATE (effectPolicy — opt-in, absent by default) stands in the
    // same function: the same line about requests and reports, for the same
    // reason. It refuses on a fact about the APP's declaration rather than about
    // the caller, so it comes after the principal question: "you may not do this"
    // is a better first answer to a caller than "the app has a declaration to
    // write", and both are better than asking a human for nothing.
    const closed =
      opts.invoke === false ? undefined : this.#closedTo(aff, held, source);
    if (closed !== undefined) {
      // The ledger row, and no dev warning: enforcement here is something the
      // integrator switched on deliberately, so the refusal is the disclosure —
      // and a gap row of a SECURITY kind is already the auditable record of it.
      this.recordRejection(affordanceId, closed.reason, source);
      return closed;
    }
    // THE YES OF A PERSON. Where the app wants one, and whoever presses does not
    // answer for themself, only an action list can bring it: it has asked the
    // person. What is only reported (`invoke: false`) is written down and never
    // refused, by the same line about requests and reports as above.
    //
    // Here, in base fire(), because this is the ONE chokepoint: #invokeHandler is
    // the only thing that executes, and its four call sites are all below this
    // line. InteractionSession gates the tree then delegates to super.fire.
    //
    // BEFORE the tour arm below, and that is the non-obvious half. After it,
    // somebody could enumerate the doors that want a yes by firing them, and read
    // success-shaped results back.
    const isAsked = opts.invoke !== false && !answersForItself(source) && wantsYes(held);
    if (isAsked && via?.isApproved !== true) {
      this.recordRejection(affordanceId, "APPROVAL_REQUIRED", source);
      if (via === undefined) this.#warnNoYes(affordanceId);
      return { ok: false, reason: "APPROVAL_REQUIRED", affordanceId };
    }
    if (honestNoOp) {
      // Allowed tour fire: the binding the app team still has to build.
      this.#recordUnmaterializedFire(affordanceId, source, aff.binding?.kind);
    }
    // Only ever present on the allowed-no-op path — absence means normal.
    const noOpMarks = honestNoOp
      ? ({ executed: false, materialized: false } as const)
      : {};
    // DO THE VERIFY CONDITIONS ALREADY HOLD? Asked HERE, before the record is
    // minted, the only moment the answer is about the world this fire arrived into —
    // one line later the handler has been invoked and any answer is about a
    // world this fire may itself have changed.
    //
    // NEVER ON AN ALLOWED-UNMATERIALIZED FIRE. That fate already has its word
    // (`materialized: false` — nothing in the app was wired to execute this),
    // and a second marker beside it would be two words for one press. See
    // ./already-true.ts for the five conditions and what each one refuses to
    // over-claim.
    const alreadyTrue = honestNoOp
      ? undefined
      : alreadyTrueNow(aff, (filter) => this.#evalGuard(filter), this.#node);
    const alreadyTrueMark = alreadyTrue ? { alreadyTrue } : {};

    const record: TransitionRecord = {
      id: buildRuntimeStageId(affordanceId, this.#counter.value++),
      // THE NAME IS CAPTURED HERE, at the only moment it is certainly true: the
      // spec has this action right now — the gate above proved it — and nothing
      // guarantees it still will when someone reads this row back.
      cause: {
        kind: "fired",
        affordanceId,
        principal: source,
        ...this.#captureDoes(affordanceId, opts.instance),
        // LAW 3, stamped at the source. A sense-only anchor saw a trusted click
        // and nothing else: that is evidence a person acted, never proof this
        // action is what they performed, and the marker says so in the field
        // every reader of a cause already checks. A DIRECT call is not stamped —
        // the app called its own function, which is an observation.
        ...(assist?.inferred === true ? { inferred: true as const } : {}),
      },
      // WHICH DOOR THIS CAME THROUGH, on the row, at the moment it came through
      // it. Three doors reach this line and they are not worth the same: an
      // anchor that saw a click INFERRED which action it was (the `inferred` law
      // one line up, said in the field a reader can compare across every row);
      // the app calling its own wrapped function is an observation the library
      // was present for; and everything else is a caller ASSERTING who it is —
      // which this library records and does not verify, here as everywhere.
      attribution: attributionOf(fireBasis(assist), source),
      timestamp: Date.now(),
      // REDACTION POINT 1 of 4 (SessionOptions.redactedFields.payload). The
      // RECORD's copy only: the handler is still handed `opts.payload` below.
      // Written redacted here rather than filtered at each export door, so
      // transitions(), the 'transition' event and every settlement's `transition`
      // are covered by one line and a new door cannot forget.
      //
      // MUTATION PROOF: drop the redactFields() call and five tests in
      // redacted-fields.test.ts go red with the card number in hand — all three
      // under "a fire's payload" (the record, every export, the live listener),
      // the one list for every home of a value, and the one proving a passed
      // array cannot be widened after the fact.
      //
      // AND A DIRECT CONTEXTFUL CALL RECORDS ITS ALLOWLIST, NOT ITS ARGUMENT
      // (law 1). Every gate above judged the REAL value — a schema must see what
      // the app actually passed — but the argument to a human's own click is a
      // value this library never saw before D21, so what it may keep is what the
      // app named in `include` and nothing else. An agent's fire is untouched:
      // it sent that payload through this door itself, under the redaction dial
      // the app already controls.
      payload: redactFields(
        assist?.direct === true ? assist.recordPayload : opts.payload,
        this.#redactedFields.payload,
      ),
      // WHICH CARD, on the receipt itself. A record that says what was pressed
      // but not which row cannot answer "did we already cancel order #57?" —
      // recorded for every fire that named one, not only under a policy.
      ...(opts.instance !== undefined && assist?.noRow !== true ? { instance: opts.instance } : {}),
      outcome: "pending",
      evidence: conditions,
      // Unevaluated conditions are taken on faith (the app is the enforcer at
      // L0/L1) — the record says so instead of pretending the guard passed.
      ...(unevaluable.length > 0 ? { guardUnevaluated: unevaluable } : {}),
      fromNode: this.#node,
      cursorVersion: this.#version,
      // Nothing executed: every effect on this record — including any
      // navigation — is a claim (the tour's honesty marker).
      ...(honestNoOp ? { materialized: false as const } : {}),
      // …and the other honesty marker, about a different cause: something WAS
      // wired to execute this, and its declared verify conditions held before
      // firing. On the ROW as well as the result: this earlier evidence remains
      // visible whether the handler later changes state, succeeds or fails.
      ...alreadyTrueMark,
      // A knowing second occurrence says so on the ROW too (the alreadyTrue
      // precedent one line up): the trace must show this fire re-performed a
      // once-action because a person acted, not that the gate missed it.
      ...repeatMark,
    };
    this.#firedFrames.set(record, frame);
    // A new fire closes any older navigation claim's window, and — when this one
    // declares a destination — opens its own.
    //
    // OPENED HERE, AT FIRE TIME, and this is the whole of the window's ordering
    // law: its closers (the next fire, the next observation) run in FIRE order,
    // so an opener that ran at SETTLE would re-open a window that an intervening
    // fire or a contradicting observation has already closed — and a settle that
    // lands late (two rapid fires, the second handler resolving first) would hand
    // the window to the OLDER fire. Both would say 'observed' about a navigation
    // nothing corroborated. The stamp lands at settle; only the window lives here.
    //
    // NOT FOR AN ALLOWED NO-OP: nothing executed it, so there is nothing for an
    // observation to corroborate. It still stamps 'claimed' at settle — the app
    // did declare a destination — and simply can never be upgraded.
    this.#closeArrivalWindow();
    if (aff.effect?.navigatesTo !== undefined && !honestNoOp) {
      this.#navClaim = { recordId: record.id, target: aff.effect.navigatesTo };
    }
    // D21 — the capture envelope opens BEFORE the first emit, so the very first
    // observer of this row already sees what was true the moment before it ran.
    this.#openCapture(
      record,
      aff,
      conditions,
      unevaluable,
      opts,
      invocation,
      assist,
    );
    this.#transitions.push(record);
    via?.wrote(record);
    this.#emitTransition(record);
    this.#version++; // firing changes the world the next plan must see

    // WHAT A LATER REPEAT WOULD BE COMPARED AGAINST, built ONCE and handed to
    // whichever arm below opens a latch. The card is the one this fire NAMED: a
    // click that could be in any row holds the newest one, though its record names none.
    const flight: Flight = this.#repeatOf(aff, opts);
    // THE RECEIPT THAT SURVIVES SETTLEMENT (mode 'once'). Minted at fire time —
    // including `invoke: false`, because the app reporting the person performed
    // it is the occurrence arriving, not a repeat to gate — and erased later
    // only by a REFUSED settlement, the one fact that proves nothing executed.
    // `asOfIndex` is the ledger length WITH this fire's own row already pushed:
    // person-acted evidence must sit strictly after the occurrence, so the
    // occurrence's own row (at asOfIndex - 1) never reopens itself.
    if (aff.concurrency?.mode === "once") {
      this.#onceReceipts.note({
        ...flight,
        transitionId: record.id,
        asOfIndex: this.#transitions.length,
      });
    }
    // Read when it goes out: a function of the app can have moved the session on by then.
    const pressed = (
      settlement: "settled" | "awaiting-state",
      effectStatus: EffectStatus,
      whenSettled: Promise<FireSettlement>,
    ) => {
      const about = { transition: record, version: this.#version, settlement, effectStatus, whenSettled };
      return ownAnswer({ ok: true as const, ...about, ...noOpMarks, ...alreadyTrueMark, ...repeatMark });
    };
    const declaredWrites = aff.effect?.writes ?? [];
    // An allowed no-op never pends on the state tap: nothing ran, so no report
    // is coming for it. Pending here would (a) hang 'awaiting-state' forever and
    // (b) let the NEXT real app report settle this phantom by FIFO — certifying
    // the agent's no-op as the verified cause of motion a human performed. It
    // settles unobservably below instead.
    // …AND NOT AN ALREADY-TRUE ONE. Preheld verify conditions select the handler
    // rail below, so an idempotent write need not wait for an absent state
    // report. That earlier check does not promise a no-op or a successful
    // handler; the normal execution and settlement still record what happens.
    if (
      declaredWrites.length > 0 &&
      this.#stateTap &&
      !honestNoOp &&
      alreadyTrue === undefined
    ) {
      // The app owns the real handler; the delta arrives via updateState().
      this.#pending.push({ record, affordance: aff });
      const latch = this.#openEffectLatch(record, flight);
      this.#invokeHandler(record, aff, opts, invocation);
      // A report and/or the handler will decide; neither has happened yet.
      return pressed("awaiting-state", "pending", latch.promise);
    }
    if (declaredWrites.length > 0) {
      // Nothing will ever report a delta for this record — either the session
      // has no state tap, or it is an allowed no-op that ran nothing. A
      // registered handler settles on ITS completion; with nothing to execute,
      // settle now. Either way effectVerified is honestly 'unobservable'.
      if (handlerWillRun) {
        this.#pending.push({
          record,
          affordance: aff,
          settleOnCompletion: true,
        });
        const latch = this.#openEffectLatch(record, flight);
        this.#invokeHandler(record, aff, opts, invocation);
        return pressed("awaiting-state", "pending", latch.promise);
      }
      this.#settle(record, aff, {}, { forceUnobservable: true });
      this.#invokeHandler(record, aff, opts, invocation); // structurally a no-op: nothing is bound
      // Nothing ran and nothing ever will: this fire is already at rest, and
      // 'unobservable' is the whole truth about an effect no one performed.
      return pressed("settled", "unobservable", this.#settledEffect(record, "unobservable").promise);
    }
    this.#settle(record, aff, {});
    // THE P0-1 SEAM. The record is committed — but #invokeHandler defers, so
    // with a handler bound the app's side has NOT run yet and can still fail a
    // microtask later (flipping this very record to 'rolled-back'). 'settled'
    // says a commit bundle exists; effectStatus says whether anyone did it.
    const latch = handlerWillRun
      ? this.#openEffectLatch(record, flight)
      : this.#settledEffect(record, "unobservable");
    this.#invokeHandler(record, aff, opts, invocation);
    return pressed("settled", handlerWillRun ? "pending" : "unobservable", latch.promise);
  }

  // -------------------------------------------------------------------------
  // What fire() asks before it presses
  // -------------------------------------------------------------------------

  /**
   * What the button itself says to a press, in this order: it is off, nothing is bound to it, or it was pressed before.
   * This only looks. So `fire()` goes by it, and a list hears the same before it asks a person for a yes.
   *
   * OFF: registered but not clickable. It blocks only what would run (`invoke: false` is the sensor, which writes down what
   * has happened), it can be on again a moment later, and with rows it is the button of that row. The conditions of
   * `enabledWhen` that do not hold ride along, so a reader can NAME the field; see #disabledEvidence.
   *
   * NOTHING BOUND: a press would run nothing and look like a success, so an agent is refused, and so is one that nobody
   * knows. What the app says of its own motion is real and passes. The declared gesture rides the refusal: "this is a click
   * on the checkout button", not "nothing is bound". The binding is deep-frozen spec data, so it is safe to share.
   *
   * PRESSED BEFORE: see repeats.ts.
   */
  #buttonSays(aff: Affordance, opts: Press, invocation: ResolvedInvocation | undefined) {
    if (opts.invoke === false) return {};
    const affordanceId = aff.id;
    if (this.isActionDisabled(affordanceId, opts)) {
      const evidence = this.#disabledEvidence(affordanceId);
      const isOff = { ok: false, reason: "TOOL_DISABLED", affordanceId, ...(evidence ? { evidence } : {}) } as const;
      return { refusal: isOff };
    }
    if (invocation === undefined && !answersForItself(principalOf(opts)) && !this.#allowUnmaterialized) {
      const gesture = aff.binding ? { gesture: aff.binding } : {};
      return { refusal: { ok: false, reason: "NOT_MATERIALIZED", affordanceId, ...gesture } as const };
    }
    return this.#repeatFor(aff, opts);
  }

  /** Why nobody of this kind does it here at all: the app keeps it for others, or nobody could check what came of it. */
  #closedTo({ id: affordanceId, observability }: Affordance, held: HeldTo, principal: Principal) {
    const may = checkPrincipalPolicy({ policy: held.principalPolicy, principal, enforcing: this.#enforcePrincipals });
    // The kinds the app NAMED — an agent told only "no" tries again, an agent told "a human must do this" asks the person.
    if (!may.ok) return { ...may, affordanceId };
    const seen = checkEffectPolicy({ highEffect: held.highEffect, observability, requiresVerify: this.#requireVerifiableEffects });
    return seen.ok ? undefined : { ...seen, affordanceId };
  }

  /** Tells the app, once, how an agent presses here. */
  #warnNoList(affordanceId: string): void {
    if (this.#hasToldOfList) return;
    this.#hasToldOfList = true;
    this.#warn(
      `hcifootprint: fire('${affordanceId}') was refused, because an agent presses through an action list (joinActionList). ` +
        `What an agent has already done is reported with invoke: false.`,
    );
  }

  /** Tells the app, once for each action, what to do instead of a press that wants a person's yes and brings none. */
  #warnNoYes(affordanceId: string): void {
    if (this.#noYesWarned.has(affordanceId)) return;
    this.#noYesWarned.add(affordanceId);
    this.#warn(
      `hcifootprint: fire('${affordanceId}') was refused, because the app wants a person's yes to it: a press by a ` +
        `person says source: 'user', and an agent asks through an action list (joinActionList), which asks the person first.`,
    );
  }

  /** What a repeat is told. The app reporting motion it already performed is none, and is not asked about here. */
  #repeatFor(aff: Affordance, opts: Press): Repeat {
    return repeatFor(aff, () => this.#repeatOf(aff, opts), {
      flights: this.#flights,
      receipts: this.#onceReceipts,
      rows: this.#transitions,
      isUnknown: (rowId) => this.#unknown.get(rowId) !== undefined,
    });
  }

  /** What this fire would be a repeat of. A person's word for a row is taken as it is. */
  #repeatOf(aff: Affordance, opts: Press): FlightQuestion {
    return repeatOf(aff, opts, !answersForItself(principalOf(opts)) && !this.hasRows(aff.id));
  }

  /**
   * Is a fire of this control, right now, one this session would turn away as a
   * repeat? Answered only where the declaration's scope is the whole ACTION —
   * a narrower scope belongs to the card or the input a future fire names, and a
   * row cannot answer for those without naming a card nobody asked about.
   */
  #heldByPriorFire(aff: Affordance): boolean {
    if (aff.concurrency?.mode !== "single-flight") return false;
    if (scopeOf(aff.concurrency) !== "action") return false;
    return (
      priorFlight(this.#flights, {
        actionId: aff.id,
        scope: "action",
        instance: undefined,
        render: undefined,
      }) !== undefined
    );
  }

  /**
   * Would a fire of this `mode: 'once'` control, right now, be turned away as a
   * duplicate? The verdict twin of {@link Session.available}'s
   * `heldByPriorFire`, with its scope limit and one addition: the SAME
   * person-acted question the gate itself asks — a row saying "already
   * performed" about a fire the gate would let through (carrying `repeated`)
   * would be the served surface and the gate disagreeing on one screen.
   */
  #alreadyPerformed(aff: Affordance): boolean {
    if (aff.concurrency?.mode !== "once") return false;
    if (scopeOf(aff.concurrency) !== "action") return false;
    const receipt = this.#onceReceipts.prior({
      actionId: aff.id,
      scope: "action",
      instance: undefined,
      render: undefined,
    });
    if (receipt === undefined) return false;
    return personActedSince(this.#transitions, receipt.asOfIndex) === undefined;
  }

  /**
   * Ledger an ALLOWED no-op agent fire (allowUnmaterializedFires): nothing was
   * refused, so it is not a 'fire-rejected' row — it is the missing binding.
   * Same token-lean shape as every other gap row; exporters see it via onGap.
   */
  #recordUnmaterializedFire(
    affordanceId: string,
    principal: Principal,
    gestureKind?: Binding["kind"],
  ): void {
    this.#pushGap({
      kind: "unmaterialized-fire",
      timestamp: Date.now(),
      node: this.#node,
      version: this.#version,
      ...this.#gapContext(),
      affordanceId,
      principal,
      // The kind string only (token-lean): the backlog says WHICH wiring is
      // missing — a click handler vs a navigate fn — without carrying objects.
      ...(gestureKind !== undefined ? { gestureKind } : {}),
    });
  }

  /**
   * D13: fire() executes when a live binding exists. Fire-and-forget — the
   * app's state tap reports the real delta as usual; a FAILING handler
   * auto-rejects its still-pending transition (or rolls back an
   * already-committed immediate settle) instead of leaving a lie in the log.
   * Failing means thrown OR returned `{ok:false}` (see handler-result.ts):
   * both are the app saying it did not do the thing, so both route
   * identically — only the warning text tells them apart.
   *
   * Attribution safety: while the handler's synchronous portion runs,
   * updateState() attributes to THIS record directly; while the handler is in
   * flight (or failed), bare-FIFO skips this record so a neighbor's report
   * can never steal it.
   */
  #invokeHandler(
    record: TransitionRecord,
    declared: Affordance,
    opts: FireOptions,
    invocation: ResolvedInvocation | undefined,
  ): void {
    if (opts.invoke === false) return; // record-only (the DOM sensor's mode)
    const handler = invocation?.handler;
    if (handler === undefined) return;
    this.#running.add(record.id);
    void Promise.resolve()
      .then(() => {
        this.#invoking = { record, actionId: declared.id };
        try {
          return handler(opts.payload);
        } finally {
          this.#invoking = null;
        }
      })
      .then((returnValue) =>
        this.#invocationSucceeded(record, declared, returnValue),
      )
      .catch((error) => this.#invocationFailed(record, declared.id, error));
  }

  /**
   * ONE ACTION FINISHED — whichever side ran it.
   *
   * Extracted from #invokeHandler when D21 gave the app's OWN call the same
   * settlement it always gave the agent's: a human clicking a wrapped handler
   * and an agent firing it now come to rest through this exact code, so the two
   * doors cannot drift into two settlement stories. (contextful/contextful.ts is
   * the other caller, via #directRun.)
   */
  #invocationSucceeded(
    record: TransitionRecord,
    /** The action as declared when it fired: a component can take it away meanwhile. */
    declared: Affordance,
    returnValue: unknown,
    /**
     * The APP called its own function, so the value came back to the app's own
     * code — not to an agent that asked for it. Set on the direct contextful
     * path, and the reason is law 1: `produced` is the act → get data back
     * channel for a caller who ASKED, and a wrapper must not turn a human's own
     * return value into a channel the agent reads. An agent's fire captures it
     * exactly as it always did.
     */
    returnedToTheApp = false,
  ): void {
    this.#running.delete(record.id);
    const affordanceId = declared.id;
    const aff = this.spec.affordances[affordanceId];
    // A handler that FAILED BY RETURNING takes the throw's path, exactly —
    // checked BEFORE the produced capture, because a refusal is the
    // settlement's reason, never planner-visible data. While only a throw
    // reached .catch, a returned {ok:false,error} was stamped onto a
    // COMMITTED transition as `produced`: the failure read as a success.
    if (isReturnedFailure(returnValue)) {
      const reason = failureReason(returnValue);
      const answered = wasAnswered(this.#settlements.get(record.id), record);
      this.#handleHandlerFailure(record, reason);
      // Another press failed, and this function has run: `once` stays closed, unless the app has said that nothing was done.
      if (isAnothersFailure(returnValue) && !answered) this.#onceReceipts.restore(record.id);
      // Not "threw:", so that a reader of the log can tell a refusal from an exception.
      this.#warn(
        `hcifootprint: handler for '${affordanceId}' returned failure: ${describeThrown(reason)}`,
      );
      return;
    }
    if (isUnknownOutcome(returnValue)) {
      this.#invocationOutcomeUnknown(record, declared, lostContactReason(returnValue));
      return;
    }
    // Act → get data back: whatever the handler returned (search results, a
    // looked-up record) rides the DATA channel on the record — sanitized +
    // capped so untrusted content can never become planner instructions.
    const said = saidByApp(returnValue);
    if (said !== undefined && said !== null && !returnedToTheApp && this.#captureProduced) {
      // REDACTION POINT 2 of 4 (SessionOptions.redactedFields.produced).
      // AFTER the sanitizer, deliberately: sanitizeProduced has already
      // flattened Maps and class instances into plain objects and dropped
      // whatever exceeded its caps, so the walk below is over a plain shape
      // and can never be defeated by an exotic one. Nothing is lost by the
      // order — a value the sanitizer dropped reaches no audience either —
      // and the marker survives its later re-sanitizing (it is an 11-char
      // string, far inside the 200-char cap).
      //
      // MUTATION PROOF: drop the redactFields() call and two tests under
      // "a handler's return value" (redacted-fields.test.ts) go red — the
      // reader's door and the settlement, one each.
      record.produced = redactFields(
        sanitizeProduced(said),
        this.#redactedFields.produced,
      );
    }
    const entry = this.#pending.find((p) => p.record.id === record.id);
    if (!entry) {
      // No pending entry: this fire committed synchronously (no declared
      // writes) and its handler has now run to completion — the only event
      // that will ever answer the 'pending' this fire() returned. If a
      // state report already answered it, resolve-once keeps that answer.
      //
      // The verify contract matters MOST here: a click with no declared
      // writes is precisely the fire that would say 'performed' on the
      // strength of a handler returning, while nothing on screen moved.
      this.#comeToRest(record, aff);
      return;
    }
    if (entry.settleOnCompletion) {
      // Tapless session: the handler finishing IS the settlement signal.
      this.#pending.splice(this.#pending.indexOf(entry), 1);
      this.#settle(
        entry.record,
        entry.affordance,
        {},
        { forceUnobservable: true },
      );
      // Our side ran to completion, which is what 'performed' claims —
      // orthogonal to effectVerified, which stays honestly 'unobservable'
      // because no report exists to check the declared writes against.
      this.#comeToRest(entry.record, entry.affordance);
      return;
    }
    // Async app: it stays pending, and the tap's later report may FIFO-settle it.
  }

  /** Out of the queue, if it is still in it. */
  #takePending(transitionId: string): PendingTransition | undefined {
    const index = this.#pending.findIndex((p) => p.record.id === transitionId);
    return index < 0 ? undefined : this.#pending.splice(index, 1)[0];
  }

  /** The other half of the same pair: an action that threw, whichever side ran it. */
  #invocationFailed(
    record: TransitionRecord,
    affordanceId: string,
    error: unknown,
  ): void {
    this.#running.delete(record.id);
    this.#handleHandlerFailure(record, error);
    this.#warn(
      `hcifootprint: handler for '${affordanceId}' threw: ${describeThrown(error)}`,
    );
  }

  /**
   * NEITHER HALF: the app lost contact with its own work, so nobody can say whether
   * it happened. The fire comes to rest as 'unobservable', so `once` keeps its
   * receipt, and the row opens again for whatever the app learns later
   * (traverse/unknown-outcomes.ts).
   *
   * THIS WORD OVERRULES AN EARLIER GUESS. A state report made while the handler ran
   * may have closed the fire already, and a loading flag is enough for that: the
   * receipt then says 'performed', or 'refused' with `once` open again. The app knew
   * less then than it knows now, so the unknown takes that receipt's place. Only an
   * explicit answer stands (see `wasAnswered`). It is the one case where a receipt is
   * replaced; a `whenSettled` that already resolved keeps the earlier word.
   */
  #invocationOutcomeUnknown(
    record: TransitionRecord,
    declared: Affordance,
    error: unknown,
  ): void {
    const guess = this.#settlements.get(record.id);
    const answered = wasAnswered(guess, record);
    if (error !== undefined) this.#captureFailure(record, error);
    if (!answered) {
      this.#takePending(record.id);
      this.#onceReceipts.restore(record.id);
      this.#unknown.hold({ record, affordance: declared });
      const reason = error === undefined ? undefined : { error };
      if (guess === undefined) this.#resolveEffect(record, "unobservable", reason);
      else this.#settlements.set(record.id, this.#effectSnapshot(record, "unobservable", reason));
      this.#version++;
    }
    if (!answered) this.#announceUnknown(record);
    this.#warn(
      `hcifootprint: handler for '${declared.id}' lost contact, ` +
        `${answered ? "after the app had answered for it" : "so its outcome is unknown"}: ${errorText(error)}`,
    );
  }

  /** Tell the listeners, with the outside answer that came before contact was lost, if any. */
  #announceUnknown(record: TransitionRecord): void {
    this.#answerFromOutside(record);
    // Unless the app reported arriving there: that move is an observation.
    if (record.arrival !== "observed") this.#withdrawClaimedHop(record);
  }

  /** Apply what outside sources say of a fire whose outcome is unknown, if that is an answer. */
  #answerFromOutside(record: TransitionRecord): void {
    const { affordance } = this.#unknown.get(record.id)!;
    const said = outsideAnswer(record);
    // Sources that contradict each other are no answer. Nor is a yes that the app's own
    // check contradicts: contact was lost, so this state may be stale, and calling it a
    // no would reopen `once`.
    if (
      said === undefined ||
      (said === "performed" && this.#checkVerify(affordance).verdict === "failed")
    ) {
      this.#emitTransition(record);
      return;
    }
    this.#unknown.take(record.id);
    this.#foldAttribution(record, "external-report");
    if (said === "refused" || inLog(record))
      this.#answerUnknown(record, said === "refused" ? "rejected" : "committed");
    else
      this.#settle(record, affordance, {}, { forceUnobservable: true, late: true });
  }

  /**
   * A state report NAMING a fire whose outcome is unknown: the app's yes, unless
   * its own check of that state says otherwise, or it carries nothing the action
   * writes. "Still processing" is not a no, so then the state is kept as a row of
   * its own and the fire stays unknown. A fire in the log already gets such a row
   * too, because one fire is one entry.
   */
  #reportOnUnknown(
    { record, affordance }: UnknownOutcome,
    delta: Record<string, unknown>,
  ): UpdateResult {
    const { verdict } = this.#checkVerify(affordance, { ...this.#stateView(), ...delta });
    // One of its writes is enough when it declares several: the rest can follow. None
    // is a report about something else, and a check that holds may have held all along.
    const written = writesObserved(affordance, delta);
    const yes =
      verdict !== "failed" && (written !== false || mayHaveWritten(affordance, Object.keys(delta)));
    if (yes) {
      this.#unknown.take(record.id);
      this.#foldAttribution(record, "named-by-report");
    }
    if (inLog(record) || !yes) {
      const kept = this.#recordMotion(delta, { stimulus: "push" });
      if (yes) {
        record.effectVerified = written;
        this.#answerUnknown(record, "committed");
      }
      return kept;
    }
    this.#noteDecisionDelta(delta, this.#decisionPrincipalOf(record));
    this.#settle(record, affordance, delta, { late: true });
    return { ok: true, attributed: true, transition: record, version: this.#version };
  }

  /**
   * The app now knows what became of a fire it had lost contact with. The receipt
   * stands and only the record moves.
   */
  #answerUnknown(
    record: TransitionRecord,
    outcome: Exclude<TransitionRecord["outcome"], "pending">,
  ): TransitionRecord {
    record.outcome = outcome;
    // The latch closed long ago, so the erasure #resolveEffect makes is made here.
    if (outcome !== "committed" && refusalStatus(outcome) === "refused")
      this.#onceReceipts.erase(record.id);
    this.#version++;
    this.#emitTransition(record);
    return record;
  }

  /** Walk the cursor back off a page only this fire's CLAIM had moved it to. */
  #withdrawClaimedHop(record: TransitionRecord): void {
    if (
      record.toNodeClaimed &&
      record.toNode === this.#node &&
      record.fromNode !== this.#node
    ) {
      this.sync(record.fromNode, {
        stimulus: "navigation",
        principal: "system",
      });
    }
  }

  /**
   * A handler failed — thrown or returned, same routing, because the app's
   * side did not do the thing either way.
   *
   * Idempotent by construction (a repeat pass finds no pending and an outcome
   * that is no longer 'committed'), which is what lets both call sites use it
   * without coordinating.
   */
  #handleHandlerFailure(
    record: TransitionRecord,
    reason: unknown,
    /** Stamped only by the verify route — the third axis, carried, never averaged in. */
    verifyHeld?: false,
  ): void {
    // D21 — stamped HERE rather than at settlement, because a failure can land
    // after this fire has already come to rest (an app function that throws two
    // turns later, a verify contract that refuses a committed row). The
    // settlement receipt is never rewritten; the live record still gains the
    // class of what went wrong.
    this.#captureFailure(record, reason);
    // Out of the queue, so later deltas are not mis-attributed.
    if (this.#takePending(record.id) !== undefined) {
      record.outcome = "rejected"; // effect never landed
      this.#version++;
      this.#emitTransition(record); // observers see the settled (rejected) occurrence
    } else if (
      record.outcome === "committed" &&
      record.effectVerified === "unobservable"
    ) {
      // Immediate/tapless settle committed BEFORE the handler ran and the
      // handler failed: the commit was a claim about an action that never
      // happened. Roll it back and, if the settle moved the cursor on the
      // navigation CLAIM, walk the cursor back honestly. A commit backed by
      // REAL evidence (a state report settled it, effectVerified true) is
      // stronger than the handler's failure — that one stands.
      record.outcome = "rolled-back";
      this.#version++;
      this.#emitTransition(record); // observers see the rolled-back occurrence
      this.#withdrawClaimedHop(record);
    }
    // 'refused' is the INVOCATION truth and stands even when the commit does
    // (the evidence-backed case above): the handler failed AND the effect
    // landed are both facts, and the settlement carries them side by side
    // rather than averaging them into one comfortable word.
    this.#resolveEffect(record, "refused", {
      error: reason,
      ...(verifyHeld !== undefined ? { verifyHeld } : {}),
    });
  }

  /**
   * THE LAST QUESTION A SETTLEMENT ASKS: now that this fire has come to rest,
   * does the app's own {@link VerifyContract} agree that it happened?
   *
   * Called from exactly the three places a fire currently comes to rest as a
   * SUCCESS — an attributed state report, a tapless handler completing, and a
   * synchronous commit whose handler completed. Nowhere else, because nowhere
   * else did anything run: a fire with nothing bound already settles
   * 'unobservable', and re-asking there would only invent a verdict about an
   * action nobody performed.
   *
   * A failure routes through the ordinary failure spine, so the rollback rules
   * are the ones already written and tested: a claims-only commit rolls back
   * (with the honest cursor walk-back a claimed navigation earned), and a
   * commit backed by a REAL state report stands while the settlement still
   * says 'refused' — both truths carried, neither averaged.
   *
   * Idempotent, like that spine: a report that settled this record from inside
   * its own handler's synchronous portion has already asked and answered, and
   * first settlement wins.
   */
  #comeToRest(record: TransitionRecord, aff: Affordance | undefined): void {
    if (!this.#effectLatches.has(record.id)) return; // already at rest — nothing to answer
    const check = this.#checkVerify(aff);
    if (check.verdict === "failed") {
      this.#handleHandlerFailure(record, check.failure, false);
      return;
    }
    this.#resolveEffect(
      record,
      "performed",
      check.verdict === "none"
        ? undefined
        : { verifyHeld: check.verdict === "held" ? true : "unevaluable" },
    );
  }

  /** The app's own check, asked of the state as it stands unless another one is given. */
  #checkVerify(
    aff: Affordance | undefined,
    state: Record<string, unknown> = this.#stateView(),
  ): VerifyCheck {
    return checkVerify(
      aff?.verify,
      (filter) => this.#evalGuard(filter, state),
      () => structuredClone(state), // DETACHED: a predicate must never hold live state
      (message) => this.#warn(message),
    );
  }

  // -------------------------------------------------------------------------
  // D21 — contextful actions: the capture envelope, and the anchor that senses
  // -------------------------------------------------------------------------

  /**
   * SENSE-ONLY — declare that this action lives at that element, with no handler
   * to wrap. The L0 on-ramp, and the human-interleave path: an app whose button
   * does its own thing still gets its people into the record.
   *
   * A TRUSTED click inside the anchor opens a record-only fire (the browser has
   * already run the app's code — a fire that also invoked would run one human
   * click twice) stamped `cause.inferred`, carrying the correlation rule on the
   * record. Nothing here performs anything, and nothing here reads a value.
   *
   * Returns the release, token-identity like every other declaration pair in
   * this library. An id no affordance answers to is filed and simply reports
   * whatever refusal its own fire earns — a control can be handed over before
   * the action that declares it is mounted, and refusing at this door would only
   * shout at a mount race.
   */
  sense(affordanceId: string, declaration: SenseDeclaration): () => void {
    const options = declaration.options;
    this.#senses.set(affordanceId, options);
    const releaseAnchor = this.#openAnchor(affordanceId, options, () =>
      this.#senseClick(affordanceId),
    );
    let released = false;
    return () => {
      if (released) return;
      released = true;
      releaseAnchor();
      // Token identity: a newer declaration for this action has already taken
      // the slot, and deleting it here is how a StrictMode remount goes blind.
      if (this.#senses.get(affordanceId) === options)
        this.#senses.delete(affordanceId);
    };
  }

  /**
   * The whole event trail behind one contextful fire — the door the record
   * points at when the trail was too long to ride inline.
   *
   * ONE DOOR FOR BOTH SHAPES: an inline trail is answered off the record itself,
   * so a caller never has to branch on which shape it got (the record still SAYS
   * which, because a reader deserves to know whether they are holding everything
   * or a pointer to it). Copies, never the live arrays.
   *
   * Throws for an id this session cannot answer for — the same stance
   * {@link Session.settlementOf} takes, and for the same reason: a silent `[]`
   * would read as "nothing happened" about an action that may have had three
   * hundred events.
   */
  sensedTrail(transitionId: string): readonly SensedEvent[] {
    const retained = this.#trails.get(transitionId);
    if (retained !== undefined) return retained.map((event) => ({ ...event }));
    const trail = this.#transitions.find((t) => t.id === transitionId)?.captured
      ?.sensed?.trail;
    if (trail?.shape === "inline")
      return trail.events.map((event) => ({ ...event }));
    // EVICTED IS NOT NEVER-SENSED. The transition record is the
    // standing oracle: a by-reference trail whose events are gone from the cap
    // was real — say so, with the surviving count — instead of an answer a
    // reader cannot tell from "this fire never sensed anything".
    if (trail?.shape === "by-reference") {
      throw new Error(
        `hcifootprint: the event trail for '${transitionId}' was EVICTED — it held ` +
          `${trail.count} event(s), and only the newest ${TRAILS_RETAINED} oversized trails are ` +
          `kept (${this.#trailsDropped} evicted so far this session). The record's own ` +
          `\`captured.sensed.trail.count\` survives; the events themselves are gone.`,
      );
    }
    throw new Error(
      `hcifootprint: no event trail for '${transitionId}'. A trail exists only for a contextful fire ` +
        `whose action was watching an anchor, and only the newest ${TRAILS_RETAINED} oversized trails are ` +
        `kept — the record's own \`captured.sensed.trail.count\` survives either way.`,
    );
  }

  /**
   * HOW MANY OVERSIZED TRAILS the {@link TRAILS_RETAINED} cap has evicted — the
   * bound made visible. Nonzero here is why {@link Session.sensedTrail} said
   * 'evicted' about a fire that really sensed.
   */
  sensedTrailsDropped(): number {
    return this.#trailsDropped;
  }

  /**
   * THE ONE REGISTRATION DOOR, and the reason D21 needed no new option: every
   * way an app binds a handler — the flat `registerHandlers`, the tree's
   * `registerActions`, a mount-declared action, a live source — lands here, so
   * recognising a contextful wrapper happens once instead of at four call sites
   * that could each forget.
   *
   * Recognition is a BRAND ON THE FUNCTION (contextful/contextful.ts): the
   * registry is deliberately session-blind and stores plain handlers, so the
   * declaration travels on the handler itself. Registering binds the site the
   * wrapper reports through and attaches its anchor; unregistering takes both
   * back, the site with the last part here that brings the handler.
   */
  protected bindHandler(
    group: string,
    registryKey: string,
    handler: ActionHandler,
    enabled = true,
    busy?: string,
  ): void {
    this.#registry.register(group, registryKey, handler, enabled, busy);
    const brand = readContextful(handler);
    if (brand === undefined) return;
    const site = this.#siteOf(handler, brand.options);
    site.broughtFor.delete(registryKey); // the newest comes last
    site.broughtFor.add(registryKey);
    brand.site = site;
    const releaseAnchor = this.#openAnchor(baseActionId(registryKey), brand.options);
    const releases = this.#contextReleases.get(group) ?? [];
    releases.push(() => {
      if (!this.#registry.brings(registryKey, handler)) site.broughtFor.delete(registryKey);
      // Never the site of a newer session: that is how a StrictMode remount ends up reporting to nobody.
      if (site.broughtFor.size === 0 && brand.site === site) brand.site = null;
      releaseAnchor();
    });
    this.#contextReleases.set(group, releases);
  }

  /** The contextful declaration behind one action: the handler's brand, or a sense-only one. */
  #contextOptions(
    affordanceId: string,
    opts: FireOptions,
    invocation: ResolvedInvocation | undefined,
    assist: ContextAssist | null,
  ): ContextfulOptions | undefined {
    if (assist?.captureOptions !== undefined) return assist.captureOptions;
    if (
      opts.invoke !== false &&
      invocation?.captureOptions !== undefined
    ) {
      return invocation.captureOptions;
    }
    // An executing fire already selected one exact handler before the row was
    // emitted. Re-reading the registry here could attach replacement handler
    // B's capture policy to a transition that will execute handler A.
    const handler =
      opts.invoke === false
        ? this.handlerFor(affordanceId, opts)
        : invocation?.handler;
    const brand = handler === undefined ? undefined : readContextful(handler);
    return brand?.options ?? this.#senses.get(affordanceId);
  }

  /**
   * Open the envelope: what was true the moment before this action ran.
   *
   * LAW 1 LIVES IN THE ARGUMENTS. The guard block is built from key NAMES and
   * outcomes — never from the conditions themselves, which carry state — and the
   * input block is the app's allowlist projection or nothing at all.
   */
  #openCapture(
    record: TransitionRecord,
    aff: Affordance,
    conditions: FilterCondition[],
    unevaluable: string[],
    opts: FireOptions,
    invocation: ResolvedInvocation | undefined,
    assist: ContextAssist | null,
  ): void {
    const options = this.#contextOptions(aff.id, opts, invocation, assist);
    if (options === undefined) return;
    const input = projectInput(opts.payload, options);
    record.captured = {
      before: {
        at: record.timestamp,
        node: record.fromNode,
        cursorVersion: record.cursorVersion,
        guard: guardReads(
          Object.keys(aff.guard ?? {}),
          conditions,
          unevaluable,
        ),
        ...(input !== undefined ? { input } : {}),
      },
    };
    this.#captures.set(record.id, { options, actionId: aff.id });
    this.#anchors.get(aff.id)?.watch.open();
  }

  /** The failure block: the error CLASS always, its message only behind the allowlist. */
  #captureFailure(record: TransitionRecord, reason: unknown): void {
    const entry = this.#captures.get(record.id);
    if (entry === undefined || record.captured === undefined) return;
    // First failure wins, like every other settlement fact on this record.
    /* v8 ignore next -- unreachable today: the failure spine is entered once per invocation (a handler either throws, returns a refusal, or succeeds and meets its verify contract), so no record reaches it twice. The guard is what keeps a SECOND failure — a rollback re-entering the spine, an app that rejects a row its own handler already failed — from rewriting the first thing the app said went wrong. */
    if (record.captured.failure !== undefined) return;
    record.captured.failure = failureOf(reason, entry.options);
  }

  /** Close the envelope at rest, and ask the anchor for what it saw. */
  #closeCapture(
    record: TransitionRecord,
    effectStatus: FireSettlement["effectStatus"],
  ): void {
    const entry = this.#captures.get(record.id);
    if (entry === undefined || record.captured === undefined) return;
    if (record.captured.after !== undefined) {
      // Only an overruled guess comes to rest twice: its timing stands, its word goes.
      Object.assign(record.captured.after, { effectStatus, outcome: record.outcome });
      return;
    }
    const at = Date.now();
    record.captured.after = {
      at,
      ms: at - record.captured.before.at,
      effectStatus,
      outcome: record.outcome,
    };
    this.#anchors
      .get(entry.actionId)
      ?.watch.close((summary, events) =>
        this.#stampSensed(record, summary, events),
      );
  }

  /**
   * The sensing block, one turn after rest (see contextful/anchor.ts's header
   * for why the window ends where it does).
   *
   * It lands on the LIVE record and is announced like the `arrival: 'observed'`
   * upgrade it is modelled on — same shape, same reason: the receipt taken at
   * rest is never rewritten, and an observer that mirrors rows still learns.
   */
  #stampSensed(
    record: TransitionRecord,
    summary: SensedSummary,
    events: readonly SensedEvent[],
  ): void {
    /* v8 ignore next -- unreachable: the only caller is #closeCapture, which has already proved this record HAS a capture, and nothing deletes one. The guard is what keeps a future caller from inventing a sensing block on a record that never opened an envelope. */
    if (record.captured === undefined) return;
    record.captured.sensed = summary;
    if (summary.trail.shape === "by-reference")
      this.#retainTrail(record.id, events);
    this.#emitTransition(record);
  }

  /** Keep an oversized trail, newest {@link TRAILS_RETAINED} — bulk evidence, not a ledger row. */
  #retainTrail(transitionId: string, events: readonly SensedEvent[]): void {
    this.#trails.set(transitionId, [...events]);
    for (const oldest of this.#trails.keys()) {
      if (this.#trails.size <= TRAILS_RETAINED) break;
      this.#trails.delete(oldest);
      // COUNTED, so that sensedTrail() can say 'evicted' instead of an
      // answer indistinguishable from 'never sensed'. The record's `count`
      // survives either way.
      this.#trailsDropped += 1;
    }
  }

  /**
   * Start (or join) the watch at one action's anchor. Returns the release.
   *
   * REFCOUNTED ON THE ELEMENT, because React StrictMode mounts twice before it
   * unmounts once: the second registration of the same control must not double
   * every listener, and the first release must not silence the survivor. A
   * registration naming a DIFFERENT element is a move, not a remount — the old
   * watch stops and the new one takes over (last registration wins, the
   * registry's own rule).
   */
  #openAnchor(
    actionId: string,
    options: ContextfulOptions,
    onHumanClick?: () => void,
  ): () => void {
    if (options.watch !== true) return NOTHING_TO_RELEASE;
    const element = resolveAnchor(options.anchor);
    if (element === undefined) {
      this.#warnContextOnce(
        `anchor:${actionId}`,
        `hcifootprint: '${actionId}' is contextful with watch: true, but no anchor was handed over — ` +
          `nothing is being sensed. Pass the element the action lives at: ` +
          `contextful(fn, { watch: true, anchor: () => ref.current }). A getter is the SSR-safe form.`,
      );
      return NOTHING_TO_RELEASE;
    }
    const existing = this.#anchors.get(actionId);
    if (existing !== undefined && existing.element === element) {
      existing.refs += 1;
      return () => this.#releaseAnchor(actionId, existing);
    }
    existing?.watch.stop();
    const entry: AnchorEntry = {
      element,
      refs: 1,
      watch: watchAnchor(element, {
        ...(options.expect !== undefined ? { expect: options.expect } : {}),
        ...(options.onStimulus !== undefined
          ? { onStimulus: options.onStimulus }
          : {}),
        ...(onHumanClick !== undefined ? { onHumanClick } : {}),
        now: () => Date.now(),
        warn: (message) => this.#warn(message),
      }),
    };
    this.#anchors.set(actionId, entry);
    return () => this.#releaseAnchor(actionId, entry);
  }

  /** One release of one anchor reference; the last one stops the watch. */
  #releaseAnchor(actionId: string, entry: AnchorEntry): void {
    entry.refs -= 1;
    if (entry.refs > 0) return;
    // Only if this entry is still the live one: a MOVE already stopped it and
    // put a newer watch in the slot, and deleting that one would blind the
    // control that is actually on screen.
    if (this.#anchors.get(actionId) !== entry) return;
    entry.watch.stop();
    this.#anchors.delete(actionId);
  }

  /** One contextful complaint per reason — the #warnedOnce discipline. */
  #warnContextOnce(key: string, message: string): void {
    if (this.#contextWarned.has(key)) return;
    this.#contextWarned.add(key);
    this.#warn(message);
  }

  /**
   * The wire a wrapped handler reports through: one for each handler, whatever
   * number of parts brings it. It CARRIES the declaration it was built from.
   */
  #siteOf(handler: ActionHandler, options: ContextfulOptions): ContextfulSite {
    const known = this.#sites.get(handler);
    if (known !== undefined) return known;
    const broughtFor = new Set<string>();
    const site: ContextfulSite = {
      broughtFor,
      // Keyed on the ACTION: a wrapped handler called from inside ANOTHER
      // action's handler must answer no, or its call would attach itself to the
      // neighbour's fire and the ledger would name the wrong action.
      invoking: () => [...broughtFor].some((key) => baseActionId(key) === this.#invoking?.actionId),
      direct: (payload, run) => {
        // A group can have put another function in its place, and an old button still calls this one.
        const now = [...broughtFor].filter((key) => this.#registry.brings(key, handler));
        const keys = now.length > 0 ? now : [...broughtFor];
        const newest = keys[keys.length - 1];
        const isShared = keys.length > 1;
        const isGuess = keys.some((key) => baseActionId(key) !== baseActionId(newest));
        if (isShared) {
          this.#warnContextOnce(
            `shared:${baseActionId(newest)}`,
            `hcifootprint: one contextful function stands for '${keys[0]}' and for '${newest}'. When your app calls it, ` +
              `nobody can say which of them was meant. So where they differ, the record names no row, and a button only as a guess ` +
              `(cause.inferred). Wrap a function of its own for each.`,
          );
        }
        const noRow = keys.some((key) => rowOfKey(key) !== rowOfKey(newest));
        return this.#directRun(newest, { noRow, inferred: isGuess }, options, payload, run);
      },
    };
    this.#sites.set(handler, site);
    return site;
  }

  /**
   * THE APP CALLING ITS OWN ACTION — the second direction of one declaration.
   *
   * Record first (record-only: the app is about to run its own function, and a
   * fire that also invoked would run one human click twice), then run it, then
   * come to rest through the SAME two methods an agent's fire uses — so a human
   * click and an agent call settle identically, verify contract and all.
   *
   * A REFUSED FIRE STILL RUNS THE APP'S FUNCTION. Severability is the whole
   * promise of this wrapper: deleting it must change nothing about behaviour, so
   * a guard the graph has closed can ledger a rejection but can never stop the
   * app's own button from working. The refusal is on the record either way.
   */
  #directRun(
    key: string,
    doubt: Pick<ContextAssist, "noRow" | "inferred">,
    options: ContextfulOptions,
    payload: unknown,
    run: () => unknown,
  ): unknown {
    const [actionId, instance] = [baseActionId(key), rowOfKey(key)];
    const declared = this.spec.affordances[actionId];
    const result = this.#fireAssisted(
      actionId,
      {
        // Inside the function of another press it counts for whoever has made that one.
        source: options.principal ?? this.#invoking?.record.attribution.principal ?? "user",
        // The one canonical door: RECORD, never perform (sensor/types.ts).
        invoke: false,
        payload,
        ...(instance !== undefined ? { instance } : {}),
      },
      {
        direct: true,
        ...doubt,
        recordPayload: projectInput(payload, options),
        captureOptions: options,
      },
    );
    if (!result.ok) return run();
    const record = result.transition;
    this.#running.add(record.id);
    // The same attribution window #invokeHandler opens: an updateState() the
    // app's function makes inline lands on THIS record rather than being
    // FIFO-matched to a neighbour.
    const outer = this.#invoking; // it can have been called by the function of another press
    this.#invoking = { record, actionId };
    let returned: unknown;
    let thrown: unknown;
    let failed = false;
    try {
      returned = run();
    } catch (error) {
      failed = true;
      thrown = error;
    }
    this.#invoking = outer;
    if (failed) {
      this.#invocationFailed(record, actionId, thrown);
      throw thrown; // the app's own error reaches the app, exactly as it did before
    }
    if (isThenable(returned)) {
      // The ORIGINAL promise is what the app gets back; this is a second reader
      // of it, so nothing is swallowed and no unhandled rejection is invented.
      void returned.then(
        (value) => this.#invocationSucceeded(record, declared, value, true),
        (error: unknown) => this.#invocationFailed(record, actionId, error),
      );
      return returned;
    }
    this.#invocationSucceeded(record, declared, returned, true);
    return returned;
  }

  /** Arm the one-shot contextful channel for exactly one fire. */
  #fireAssisted(
    affordanceId: string,
    opts: FireOptions,
    assist: ContextAssist,
  ): FireResult {
    this.#contextFire = assist;
    try {
      return this.fire(affordanceId, opts);
    } finally {
      // fire() clears it on its first line; this covers the fire that never got
      // there — an InteractionSession tree gate refusing before super.fire().
      this.#contextFire = null;
    }
  }

  /** A trusted click inside a sense-only anchor: evidence a person acted, never proof. */
  #senseClick(affordanceId: string): void {
    this.#fireAssisted(
      affordanceId,
      { source: "user", invoke: false },
      { inferred: true },
    );
  }

  // -------------------------------------------------------------------------
  // Settlement latches — the promise side of fire() (see traverse/settlement.ts)
  // -------------------------------------------------------------------------

  /**
   * Open the question: a later event (report, handler, reject) will answer it.
   *
   * `flight` rides here rather than being written at the three call sites,
   * because "this fire is unresolved" and "this latch is open" must be ONE fact.
   * A second ledger with its own write points would eventually hold a fire the
   * latch map had already released — and a repeat check reading it would refuse
   * a legitimate fire for ever, with nothing left that could clear it.
   *
   * REQUIRED, not optional, and that is the invariant in the signature: a latch
   * that could open without a flight is the very drift described above, one
   * `undefined` away.
   */
  #openEffectLatch(record: TransitionRecord, flight: Flight): SettlementLatch {
    this.#flights.set(record.id, flight);
    const latch = createSettlementLatch();
    this.#effectLatches.set(record.id, latch);
    return latch;
  }

  /**
   * A fire whose truth is known at the instant it is asked: retained AND
   * delivered in one act. The retention is not bookkeeping — without it,
   * `settlementOf()` would refuse a real fire whose answer this session was
   * already holding, and a refusal that names a live id is a lie.
   */
  #settledEffect(
    record: TransitionRecord,
    effectStatus: FireSettlement["effectStatus"],
  ): SettlementLatch {
    const snapshot = this.#effectSnapshot(record, effectStatus);
    this.#settlements.set(record.id, snapshot);
    return settledNow(snapshot);
  }

  /**
   * The fire's truth as of right now. The transition rides as a COPY: a
   * settlement is a receipt of how the fire came to rest, so handing over the
   * LIVE record would both keep changing under a caller who already read it
   * and let that caller rewrite the trace.
   */
  #effectSnapshot(
    record: TransitionRecord,
    effectStatus: FireSettlement["effectStatus"],
    extra?: SettlementExtra,
  ): FireSettlement {
    // D21 — THE ONE PLACE A FIRE COMES TO REST, whichever arm brought it here,
    // so the capture's `after` block is timed exactly once and BEFORE the copy
    // below: a receipt carries how the action came to rest, and the sensing that
    // lands a turn later rides the live record alone (the `arrival: 'observed'`
    // precedent — a receipt taken at rest is never rewritten).
    this.#closeCapture(record, effectStatus);
    return ownAnswer({
      effectStatus,
      outcome: record.outcome,
      transition: copyRecord(record),
      // Only handler-failure paths pass one: reject() refuses without an error
      // object, and inventing one would be a guess. Membership, not truthiness:
      // a handler can genuinely fail with `undefined` as its reason, and the
      // field must still say a reason was given.
      ...(extra && "error" in extra ? { error: extra.error } : {}),
      // Absent unless a verify contract was declared AND asked (see #comeToRest).
      ...(extra?.verifyHeld !== undefined
        ? { verifyHeld: extra.verifyHeld }
        : {}),
      // Parity with producedFor(): a fresh copy, never the record's own.
      ...(record.produced !== undefined
        ? { produced: copyProduced(record.produced) }
        : {}),
    });
  }

  /**
   * Answer an open latch. A missing entry means this fire already came to rest
   * (or never had a caller-visible question) — first settlement wins, and the
   * later motion stays visible through transitions() and the 'transition' event.
   */
  #resolveEffect(
    record: TransitionRecord,
    effectStatus: FireSettlement["effectStatus"],
    extra?: SettlementExtra,
  ): void {
    const latch = this.#effectLatches.get(record.id);
    if (!latch) return;
    const snapshot = this.#effectSnapshot(record, effectStatus, extra);
    // RETAINED BEFORE THE LATCH IS DROPPED. Between these two statements the
    // fire must never be answerable by neither door — and because the guard
    // above returns on an already-closed latch, first-settlement-wins governs
    // the retained copy too: settlementOf() and whenSettled cannot disagree.
    this.#settlements.set(record.id, snapshot);
    this.#effectLatches.delete(record.id);
    // THE ONE PLACE A FIRE STOPS BEING IN FLIGHT, and it is the same statement
    // that closes the latch — which is the whole of the single-flight promise.
    // A settlement is what clears it: nothing here reads a clock, and no other
    // door writes this map.
    this.#flights.delete(record.id);
    // A REFUSED settlement is the one fact that proves nothing executed — the
    // only erasure the once-receipt honors, at the only place a fire comes to
    // rest through a latch. 'unobservable' keeps its receipt on purpose: an
    // unprovable non-execution is not a non-execution (traverse/once.ts).
    if (effectStatus === "refused") this.#onceReceipts.erase(record.id);
    latch.settle(snapshot);
  }

  /**
   * How a fire came to rest — asked at ANY time by anyone holding its
   * transitionId. `fire()` hands ITS caller `whenSettled`; this is the same
   * answer for everyone else, and it is the hole the field report named: a
   * promise cannot cross a wire, so a remote agent (or the relay in front of
   * it) held the id and had no way to learn the truth.
   *
   * - Still open → that fire's own latch promise. Same law as `whenSettled`:
   *   one answer, first settlement wins, never rejects.
   * - Already at rest → resolves immediately with a detached copy.
   * - NEVER REPORTED (a fire whose app report never arrives) → the promise
   *   honestly stays open, exactly as `whenSettled` does. There is no timeout
   *   arm on purpose: {@link FireSettlement} excludes 'pending' by
   *   construction, so a timed-out answer could only be a guessed
   *   'unobservable'. When you need an answer that cannot wait, ask the
   *   non-blocking doors — {@link Session.pending} or {@link
   *   Session.settlementIfKnown}.
   * - Unknown id, or a stimulus/sync/structure-swap row → THROWS
   *   synchronously. A promise that could never resolve is precisely the
   *   failure this method exists to prevent: a mistyped id that waits under
   *   someone's ceiling and then reports a fabricated outcome.
   */
  settlementOf(transitionId: string): Promise<FireSettlement> {
    const open = this.#effectLatches.get(transitionId);
    // Detached on BOTH paths. A latch resolves with ONE snapshot object, and
    // this door is the reason several callers can now be holding it at once —
    // so each asker gets its own copy rather than a shared thing any one of
    // them can edit under the others.
    if (open)
      return open.promise.then((settlement) =>
        this.#detachSettlement(settlement),
      );
    return Promise.resolve(this.#retainedSettlement(transitionId));
  }

  /**
   * The same answer WITHOUT waiting: the settlement if this fire has already
   * come to rest, `undefined` while its question is still open. Refuses an
   * unknown id exactly as {@link Session.settlementOf} does — one law, two
   * doors.
   *
   * This is the door a SYNCHRONOUS caller needs. `undefined` means "no settlement
   * yet", never a guessed outcome — the caller reports still-pending, which is
   * the truth at that instant.
   */
  settlementIfKnown(transitionId: string): FireSettlement | undefined {
    if (this.#effectLatches.has(transitionId)) return undefined;
    return this.#retainedSettlement(transitionId);
  }

  /**
   * The fires whose settlement question is still OPEN — every id
   * {@link Session.settlementOf} has an answer coming for, in fire order.
   *
   * NOT the same list as {@link Session.pending}, and the difference is the
   * reason this door exists. `pending()` names fires awaiting the app's STATE
   * report, which a fire declaring no writes NEVER joins — it still has a
   * handler running and a settlement coming. So every pending fire is awaiting
   * a settlement, and not every fire awaiting a settlement is pending. Asked
   * "what is still live?", `pending()` alone answers "nothing" about an action
   * that is at that moment running.
   *
   * Ids, not rows: a runtimeStageId already carries the affordance that made it
   * (`catalog.go-checkout#0`), so nothing has to be looked up — or guessed —
   * to say which action is still out there.
   */
  awaitingSettlement(): string[] {
    return [...this.#effectLatches.keys()];
  }

  /**
   * SOMETHING THIS CLIENT CANNOT SEE HAS REPORTED — the external-observation
   * door, and the other half of `observability: 'external'`.
   *
   * A payment clears at a processor, a job finishes on a queue, a letter is
   * posted. The browser sees none of it, so without this door the honest answer
   * for such a fire would be 'unobservable' forever. The app holds the answer,
   * and hands it in here.
   *
   * WHAT IS RECORDED IS THE REPORT, NEVER THE FACT. The row says a source the
   * app named said this happened, with a REFERENCE to evidence this library
   * never fetches, dereferences or interprets. Nothing here is proof the effect
   * occurred, and no sentence anywhere in this library will say it is.
   *
   * ```ts
   * const fired = session.fire('checkout.pay', { source: 'user' });
   * // …the webhook arrives, minutes later…
   * session.observeEffect(fired.transition.id, {
   *   source: 'stripe-webhook',
   *   status: 'performed',
   *   evidenceRef: 'evt_1P2x…',
   * });
   * ```
   *
   * FIRST REPORT SETTLES, EVERY REPORT IS KEPT. The first one answers the fire's
   * open question (`whenSettled`, `settlementOf`) exactly as a state report or a
   * handler completing would; a later one — a reversal, a second source — is
   * APPENDED to {@link TransitionRecord.observations} and `settled: false` says
   * the receipt it did not rewrite. That is the append-only law this library
   * keeps everywhere: a record taken at rest is never edited, and new facts are
   * new rows beside it.
   *
   * IT DOES NOT MOVE STATE. The delta is `updateState`'s job and this door
   * writes none: an effect nobody here can see is exactly the effect whose state
   * consequences this library has no business inventing. So a settled fire's
   * `effectVerified` stays honestly `'unobservable'` — no report exists to check
   * the declared writes against, and that has not changed because somebody said
   * the work was done.
   */
  observeEffect(
    transitionId: string,
    report: ObserveEffectOptions,
  ): ObserveEffectResult {
    const fault = observationFault(report);
    if (fault !== undefined)
      return { ok: false, reason: "INVALID_OBSERVATION", issues: fault };
    const record = this.#transitions.find((t) => t.id === transitionId);
    if (record === undefined) {
      // The ids this door can still ANSWER for, not every id it has ever seen: a
      // refusal that listed the whole log would spend a context window teaching
      // one typo.
      return {
        ok: false,
        reason: "UNKNOWN_TRANSITION",
        awaiting: this.awaitingSettlement(),
      };
    }
    const affordanceId = record.cause.affordanceId;
    if (record.cause.kind !== "fired" || affordanceId === undefined) {
      // A stimulus or sync row is the world moving with nobody performing
      // anything, so there is no effect for an outside source to have observed.
      // Refused rather than recorded, for `settlementOf`'s own reason: an answer
      // filed against a row that can never have a settlement is a lie in waiting.
      return { ok: false, reason: "NOT_A_FIRE", transitionId };
    }
    const observation: ExternalObservation = {
      source: capObservationText(report.source),
      status: report.status,
      ...(report.evidenceRef !== undefined
        ? { evidenceRef: capObservationText(report.evidenceRef) }
        : {}),
      recordedAt: this.#now(),
    };
    // APPENDED FIRST, so the settlement below is emitted with the observation
    // that caused it already on the row — a listener never sees an effect come
    // to rest for a reason the record does not yet carry.
    (record.observations ??= []).push(observation);
    const refused = report.status === "refused";
    if (this.#unknown.get(transitionId) !== undefined) {
      this.#answerFromOutside(record);
      return { ok: true, transition: copyRecord(record), settled: false };
    }
    if (!this.#effectLatches.has(transitionId)) {
      // Already at rest. The receipt stands; this is a new fact beside it, and
      // the event is the corroboration channel `arrival: 'observed'` already uses.
      this.#emitTransition(record);
      return { ok: true, transition: copyRecord(record), settled: false };
    }
    // THIS REPORT IS WHAT CLOSED THE FIRE, so it is what the row's basis should
    // say — rule 3 of #foldAttribution (among equals, the settlement's rung is
    // the more specific fact). Every other settling door folds; leaving this one
    // out left the newest door in the release missing from `AttributionBasis`,
    // which is documented as the closed, total set of ways a motion gets filed.
    // Rank-neutral: both bases are 'observed', so nothing is upgraded — and the
    // arm above is deliberately NOT folded, because a report landing on a record
    // already at rest closed nothing and must not describe itself as having.
    this.#foldAttribution(record, "external-report");
    if (refused) {
      // The ordinary failure spine, so the rollback rules are the ones already
      // written and tested — including the honest cursor walk-back a claimed
      // navigation earned. The reason is a structured sentence, so `errorText`
      // renders it verbatim instead of '[object Object]'.
      this.#handleHandlerFailure(record, {
        reason: "EXTERNAL_REFUSAL",
        explanation: EXTERNAL_REFUSAL_EXPLANATION,
        source: observation.source,
      });
      return { ok: true, transition: copyRecord(record), settled: true };
    }
    // It was waiting on a state report that is never coming — this source is
    // what answered instead. Out of the queue first (the law every arm of
    // updateState keeps), and settled with NO delta: 'unobservable' is the
    // whole truth about writes nobody reported.
    const pending = this.#takePending(transitionId);
    if (pending !== undefined)
      this.#settle(record, pending.affordance, {}, { forceUnobservable: true });
    // The same last question every other success arm asks: the app's own verify
    // contract, if it declared one. An `'external'` action usually declares
    // none — and where it does, the app's condition still governs, because a
    // report from outside is not a licence to skip the app's own check.
    this.#comeToRest(record, this.spec.affordances[affordanceId]);
    return { ok: true, transition: copyRecord(record), settled: true };
  }

  /**
   * EVERY EXTERNAL REPORT ABOUT ONE FIRE, oldest first — copies, so a reader
   * cannot rewrite the trail. Empty for a fire nobody reported on, and for an id
   * this session does not know: this is a question, and asking it refuses
   * nothing.
   */
  observationsOf(transitionId: string): ExternalObservation[] {
    const record = this.#transitions.find((t) => t.id === transitionId);
    return (record?.observations ?? []).map((row) => ({ ...row }));
  }

  /** The retained answer, or the teaching refusal for an id that can never have one. */
  #retainedSettlement(transitionId: string): FireSettlement {
    const retained = this.#settlements.get(transitionId);
    if (retained) return this.#detachSettlement(retained);
    throw new Error(this.#noSettlementMessage(transitionId));
  }

  /**
   * Why this id can never have a settlement, said in words that let a caller
   * fix it. A throw follows reject()'s precedent, and it is the point: the
   * alternative — a promise nobody will ever resolve — is the field failure
   * mode itself (a mistyped key waits out a ceiling and then lies). So the
   * message names what IS live.
   */
  #noSettlementMessage(transitionId: string): string {
    // The public door's own list, so the sentence a caller reads and the list
    // a caller can query can never name different fires.
    const open = this.awaitingSettlement();
    const known = this.#transitions.find((t) => t.id === transitionId);
    /* v8 ignore next 6 -- two of the three arms below are unreachable, and v8 can only exempt the statement they live in. The 'opened no settlement' arm: every ok fire leaves an open latch or a RETAINED settlement, so a fired id never gets this far. The `?? 'stimulus'` fallback: a stimulus row's name is defaulted where the row is recorded, so it is never missing here. Both keep the refusal a sentence rather than a shrug if either invariant is relaxed. */
    const what =
      known === undefined
        ? `no transition '${transitionId}' in this session`
        : known.cause.kind === "fired"
          ? `fire '${transitionId}' opened no settlement`
          : `'${transitionId}' is a '${known.cause.stimulus ?? "stimulus"}' row — the world moved, nobody fired it`;
    return (
      `hcifootprint: ${what}. Only fire() opens a settlement. ` +
      `Fires still awaiting one: ${open.length > 0 ? open.join(", ") : "(none)"}.`
    );
  }

  /**
   * Hand a retained settlement out without letting the caller rewrite it —
   * the same law #effectSnapshot applies at creation, applied again at every
   * later ask, because the retained copy now outlives its readers. `error`
   * stays by reference, as it does at creation: it is the app's own object,
   * and cloning an Error would quietly drop its stack.
   */
  #detachSettlement(settlement: FireSettlement): FireSettlement {
    return ownAnswer({
      ...settlement,
      transition: copyRecord(settlement.transition),
      ...(settlement.produced !== undefined
        ? { produced: copyProduced(settlement.produced) }
        : {}),
    });
  }

  // -------------------------------------------------------------------------
  // updateState — the app reports reality; pending transitions settle
  // -------------------------------------------------------------------------

  /**
   * Report a projected-state delta from the app (router/store tap).
   *
   * Attribution, in priority order:
   * 1. `opts.transitionId` — settles that pending transition precisely (preferred).
   * 2. `opts.stimulus`/`opts.principal` set — recorded as a stimulus transition,
   *    NEVER attributed to a pending fire (explicit attribution wins; a server
   *    push must not hijack a pending action's provenance).
   * 3. Otherwise: FIFO to the oldest pending fired transition. With several
   *    pendings and out-of-order app handlers this can mis-attribute — pass
   *    transitionId from your tap when you can; effectVerified=false is the
   *    designed detector for key mismatches.
   * 4. No pendings, no hints: recorded as a `stimulus:'unknown'` transition —
   *    state never moves silently.
   *
   * Undefined-valued entries are dropped from the report before anything else
   * (uniformly — new and existing keys): a report cannot store undefined, and
   * a declared write reported as undefined counts as missing
   * (`effectVerified: false`).
   */
  updateState(delta: Record<string, unknown>, opts?: UpdateOptions): UpdateResult {
    return ownAnswer(this.#takeReport(delta, opts));
  }

  #takeReport(delta: Record<string, unknown>, opts?: UpdateOptions): UpdateResult {
    // Uniform undefined semantics: entries whose value is undefined are DROPPED
    // from the report — new and existing keys alike, on every attribution path.
    // A stored undefined would slip through value guards (`ne ''` matches
    // undefined), and let a wrong-payload handler put a null item in a cart
    // while the "item selected" guard passes. A JSON tap cannot even express
    // undefined; from in-process handlers it is always an accident.
    // Consequence: a declared write reported as undefined is a MISSING write —
    // effectVerified flips false, the designed drift detector.
    delta = Object.fromEntries(
      Object.entries(delta).filter(([, value]) => value !== undefined),
    );

    // Validate BEFORE consuming a pending: a non-cloneable value (function, DOM
    // node) must reject loudly without destroying the attribution queue.
    try {
      structuredClone(delta);
    } catch (error) {
      return { ok: false, reason: "UNCLONEABLE_DELTA", issues: describeThrown(error) };
    }

    if (opts?.transitionId !== undefined) {
      const index = this.#pending.findIndex(
        (p) => p.record.id === opts.transitionId,
      );
      if (index < 0) {
        const unknown = this.#unknown.get(opts.transitionId);
        if (unknown !== undefined) return this.#reportOnUnknown(unknown, delta);
        return {
          ok: false,
          reason: "UNKNOWN_TRANSITION",
          pending: this.#pending.map((p) => p.record.id),
        };
      }
      // RUNG 1 — the report NAMES the fire, so the book takes that fire's own
      // recorded principal.
      return this.#credit(this.#pending[index], delta, "named-by-report");
    }

    const explicitStimulus =
      opts?.stimulus !== undefined || opts?.principal !== undefined;

    // A handler reporting synchronously from inside its own invocation settles
    // its OWN record — precise attribution, immune to the burst-fire race.
    const own = explicitStimulus ? undefined : this.#invoking?.record;
    if (own !== undefined) {
      const index = this.#pending.findIndex(({ record }) => record.id === own.id);
      // RUNG 2 — the report IS that fire's, by construction: nothing is
      // matched, so nothing can be mismatched.
      if (index >= 0) return this.#credit(this.#pending[index], delta, "handler-window");
    }

    // EVERY RUNG BELOW IS A MATCH, and a match needs the right fire to be among
    // the candidates. While the outcome of one is unknown its late report may be
    // this one, and key names cannot say whose it is: the state is kept, and
    // nothing is credited with it.
    const deltaKeys = Object.keys(delta);
    const matchable =
      !explicitStimulus &&
      !this.#unknown.list().some(({ affordance }) => mayHaveWritten(affordance, deltaKeys));

    if (matchable && this.#pending.length > 0) {
      // Bare FIFO skips records whose handler is still in flight — the handler
      // has first claim on its own record (see #invokeHandler).
      //
      // NOT UNDER STRICT. Arrival order is not evidence, and this is the rung
      // that says otherwise — so `attributionPolicy: 'strict'` skips it entirely
      // and the pending stays pending. The delta then reaches the signature rung
      // below and, failing that, the unknown-stimulus floor: the motion is still
      // recorded, and no fire is closed by a guess.
      if (!this.#attributionStrict) {
        const index = this.#pending.findIndex((p) => !this.#running.has(p.record.id));
        if (index >= 0) return this.#credit(this.#pending[index], delta, "queue-order");
      }
      // THE SIGNATURE RUNG. Under the default policy this is reached only when
      // every pending is handler-in-flight (the arm above returned otherwise),
      // and it settles the ONE record whose declared writes the delta covers —
      // that handler's own report, arriving from its async portion past the
      // #invoking window, instead of stranding it forever.
      //
      // Under STRICT it is the first rung a bare report meets, and the rule it
      // is judged by tightens: nothing else pending may even partly explain the
      // delta (traverse/attribution.ts, THE SIGNATURE RULE). Same call, one
      // boolean — so the two modes cannot drift into two different matchers.
      const match = soleSignatureMatch(
        this.#pending.map((p) => ({
          candidate: p,
          /* v8 ignore next -- the `?? []` arm is unreachable: a fire only joins #pending when its affordance DECLARED writes, so every pending here has some. */
          writes: p.affordance.effect?.writes ?? [],
        })),
        deltaKeys,
        this.#attributionStrict,
      );
      if (match !== undefined) return this.#credit(match, delta, "signature-match");
      // Ambiguous or non-matching: fall through to stimulus (never inference —
      // guessing while fires are in flight fabricates duplicates).
    }

    // Tier-2 effect-signature inference — only with NO hints and NO pendings.
    // The no-pendings condition is load-bearing: with an async handler still in
    // flight, ITS own report would otherwise match its affordance's signature
    // and fabricate a duplicate inferred transition while the real pending
    // starves. In-flight world = wait for the pending machinery; guessing is
    // for quiet moments only.
    if (matchable && this.#pending.length === 0) {
      const inferred = this.#inferAffordanceForDelta(deltaKeys);
      if (inferred) {
        // A MATCHING RUNG, and the one the record itself flags as a guess
        // (`Cause.inferred`). A guess never names who decided something.
        this.#noteDecisionDelta(delta, null);
        const guardEval = this.#evalGuard(inferred.guard);
        const record: TransitionRecord = {
          id: buildRuntimeStageId(inferred.id, this.#counter.value++),
          cause: {
            kind: "fired",
            affordanceId: inferred.id,
            principal: "unknown",
            inferred: true,
            // A guessed ATTRIBUTION is still a real action: the match came out
            // of the spec, so the row captures its name like any other. What
            // stays a guess is `inferred`, and nothing here softens that.
            ...this.#captureDoes(inferred.id),
          },
          // The same guess, in the field every row carries. STRICT LEAVES THIS
          // ARM ALONE on purpose: `#inferAffordanceForDelta` already refuses
          // unless EXACTLY ONE registered action on this page could have written
          // this delta, which is the unambiguity strict asks of a signature —
          // and this rung closes no fire, because it only runs with none
          // pending. What it does is refuse to let state move silently.
          attribution: attributionOf("signature-match", "unknown"),
          timestamp: Date.now(),
          outcome: "pending",
          evidence: guardEval.conditions,
          ...(guardEval.unevaluable.length > 0
            ? { guardUnevaluated: guardEval.unevaluable }
            : {}),
          fromNode: this.#node,
          cursorVersion: this.#version,
        };
        this.#commitDelta(
          inferred.id,
          record.id,
          Object.keys(inferred.guard ?? {}),
          delta,
        );
        record.outcome = "committed";
        record.toNode = this.#node; // inference never moves the cursor — that would be guessing twice
        record.effectVerified = true; // writes ⊆ delta by construction of the match
        // This row is a GUESS about who acted, and the library invoked nothing
        // to make it: no handler ran, no fire() opened a latch. So its retained
        // settlement is 'unobservable' — 'performed' would launder the guess
        // into a fact for whoever asks settlementOf() later. The state axis is
        // separate and stays true above: the declared writes really did land.
        this.#settlements.set(
          record.id,
          this.#effectSnapshot(record, "unobservable"),
        );
        // A guessed fire is still a fire: it closes an older claim's window, for
        // the same reason a real one does — two candidates, no way to tell which
        // moved the app, so nothing is corroborated.
        this.#closeArrivalWindow();
        this.#transitions.push(record);
        this.#emitTransition(record);
        this.#version++;
        this.#bumpState();
        // A guessed completion never advances firedSteps, but it must be VISIBLE
        // to the plan — 'inferred-done' — or the agent blind-refires the step.
        if (
          this.#frame &&
          this.spec.journeys[this.#frame.journeyId].steps.includes(
            inferred.id,
          ) &&
          !this.#frame.firedSteps.includes(inferred.id) &&
          !this.#frame.inferredSteps.includes(inferred.id)
        ) {
          this.#frame.inferredSteps.push(inferred.id);
        }
        this.#checkFrameAfterWorldChange();
        return {
          ok: true,
          attributed: false,
          transition: record,
          version: this.#version,
        };
      }
    }

    return this.#recordMotion(delta, opts);
  }

  /** State that moved and closes no fire: a row of its own, never a silent change. */
  #recordMotion(delta: Record<string, unknown>, opts?: UpdateOptions): UpdateResult {
    const explicitStimulus =
      opts?.stimulus !== undefined || opts?.principal !== undefined;
    const stimulus = opts?.stimulus ?? "unknown";
    // RUNG 3 AND THE FLOOR, in one arm because the code has one. A caller that
    // STATED a principal is naming it outright, and it rides the book verbatim.
    // A report that stated none names nobody — the floor's `'system'` is this
    // library's honest default for a record, never somebody's claim to a
    // decision — so the book clears.
    this.#noteDecisionDelta(delta, opts?.principal ?? null);
    const record: TransitionRecord = {
      id: buildRuntimeStageId(`stimulus:${stimulus}`, this.#counter.value++),
      cause: {
        kind: "stimulus",
        stimulus,
        principal: opts?.principal ?? "system",
      },
      // THE TWO ARMS THIS ONE BLOCK SERVES, told apart. A caller that
      // named a stimulus or a principal DECLARED this motion — the app is the
      // only one who can know a server pushed, and it said so. A caller that
      // named neither has told us nothing, and the row says `'unknown'` on both
      // axes rather than inheriting `cause.principal`'s `'system'`, which is
      // this library's honest default FOR A RECORD and never somebody's
      // claim to have acted. This field is where the true thing goes.
      attribution: attributionOf(
        explicitStimulus ? "declared-stimulus" : "unknown",
        opts?.principal ?? "unknown",
      ),
      timestamp: Date.now(),
      outcome: "pending",
      fromNode: this.#node,
      cursorVersion: this.#version,
    };
    // No tracked reads: the causal layer will honestly flag untracked sources.
    this.#commitDelta(`stimulus:${stimulus}`, record.id, [], delta);
    record.outcome = "committed";
    record.toNode = this.#node;
    record.effectVerified = "unobservable";
    this.#transitions.push(record);
    this.#emitTransition(record);
    this.#version++;
    if (Object.keys(delta).length > 0) this.#bumpState();
    this.#checkFrameAfterWorldChange();
    return {
      ok: true,
      attributed: false,
      transition: record,
      version: this.#version,
    };
  }

  /**
   * FOLD A SETTLEMENT'S OWN BASIS INTO THE FIRE'S STAMP — the weakest link wins,
   * and among equals the settlement's own rung takes the field.
   *
   * A fire is stamped when it happens, by the door it came through. The report
   * that closes it is a SECOND association, made by a different rung, and two
   * rules decide what the row says afterwards:
   *
   * 1. A WEAKER RUNG ALWAYS WINS. A fire closed by FIFO is an inferred row
   *    whatever door it came through — the delta on it was placed by arrival
   *    order, and no amount of confidence about who fired changes that.
   * 2. A STRONGER RUNG NEVER WINS. A fire whose ACTION an anchor guessed stays
   *    inferred however precisely the app then names the row. This is the
   *    laundering the whole stamp exists to prevent: an observed report would
   *    otherwise upgrade a guessed action into a fact.
   * 3. AMONG EQUALS, THE SETTLEMENT'S RUNG IS THE MORE SPECIFIC FACT and takes
   *    the field ('named-by-report' over 'caller-asserted'). Nothing is lost —
   *    the two are the same certainty — and the row gains the one thing a reader
   *    cannot get anywhere else: HOW the motion on it was placed.
   *
   * Every (basis, certainty) pair stays exactly what the table says, because the
   * pair is always minted together by `attributionOf`.
   *
   * The PRINCIPAL never changes here: the delta is attributed to this fire, and
   * this fire's principal is whoever the door said acted. Only how the
   * association was made, and what it is worth, can move.
   *
   * On the LIVE record, before the settlement is emitted — the same place
   * `effectVerified` and `arrival` are written. The receipt taken at rest is a
   * copy, so nothing already handed out is rewritten.
   *
   * MUTATION PROOF: flip the comparison to `<` (let a stronger rung win) and 'an
   * anchor's guess is not laundered by a precise report' goes red in
   * attribution-basis.test.ts.
   */
  #foldAttribution(record: TransitionRecord, basis: AttributionBasis): void {
    const next = attributionOf(basis, record.attribution.principal);
    if (
      CERTAINTY_RANK[next.certainty] >
      CERTAINTY_RANK[record.attribution.certainty]
    )
      return;
    record.attribution = next;
  }

  /**
   * One committed delta, written into the decisions book — set where identity
   * travelled with the report, CLEARED where it did not.
   *
   * Called from every arm of {@link Session.updateState} and nowhere else,
   * because those arms are the only place a state delta and its attribution are
   * both known. `principal: null` means "no door that carries identity said
   * anything", and the entry is removed rather than left standing: a stamp that
   * outlives the report that earned it is a person's name on somebody else's
   * value.
   *
   * Untouched decisions keep whatever they held. The book is keyed by ACTION,
   * and a delta that misses every one of an action's `doneWhen` keys is not news
   * about that action.
   */
  #noteDecisionDelta(
    delta: Record<string, unknown>,
    principal: Principal | null,
  ): void {
    const deltaKeys = Object.keys(delta);
    if (deltaKeys.length === 0) return; // an empty commit is a cursor stop, not a touch
    for (const aff of Object.values(this.spec.affordances)) {
      const doneWhen = aff.humanDecides?.doneWhen;
      if (doneWhen === undefined) continue;
      if (!Object.keys(doneWhen).some((key) => deltaKeys.includes(key)))
        continue;
      if (principal === null) this.#decisionsBook.delete(aff.id);
      else this.#decisionsBook.set(aff.id, principal);
    }
  }

  /**
   * The principal a FIRE carries, for the book — or nothing, when the row itself
   * says its attribution was guessed.
   *
   * A row flagged `inferred` is the library's own admission that nobody observed
   * who did this, and such a row must never mint an entry on ANY path, not only on
   * the arm that creates it: one function that stands for several buttons is a
   * guess about which one it was, and a guess is no maker.
   */
  #decisionPrincipalOf(record: TransitionRecord): Principal | null {
    if (record.cause.inferred === true) return null;
    return record.cause.principal;
  }

  /**
   * EVERY DECISION IN THIS GRAPH THAT BELONGS TO A PERSON, and whether it has
   * been made — read at the moment you ask.
   *
   * It answers "is anything a person's to DECIDE?", and not "does a press wait
   * for a yes?". Two different questions with two different next moves — present
   * options and stop, or wait until the person has answered — so nothing here
   * asks for a yes, and nothing here ever will.
   *
   * GRAPH-WIDE. A decision on another page still holds a
   * journey, so every declaring control has a row wherever it lives — the row is
   * about a declaration, not about where the cursor happens to be.
   *
   * A LIVE READ. `made` is evaluated fresh against projected state on every
   * call, and `madeBy` is served only beside `made: true` and only from the
   * decisions book. Nothing is cached, nothing is timed, and nothing here fires:
   * `made: true` is a state reading, not a command.
   *
   * No per-instance rows: the declaration is action-level and `doneWhen` reads
   * flat projected-state keys. An app modelling per-row decisions models them in
   * its own keys — a stated limit, not a roadmap promise.
   */
  decisions(): DecisionStatus[] {
    const rows: DecisionStatus[] = [];
    for (const aff of Object.values(this.spec.affordances)) {
      const declared = aff.humanDecides;
      if (declared === undefined) continue;
      const made = this.#decisionMade(declared.doneWhen);
      const madeBy =
        made === true ? this.#decisionsBook.get(aff.id) : undefined;
      rows.push({
        affordanceId: aff.id,
        ...(declared.about !== undefined ? { about: declared.about } : {}),
        made,
        ...(madeBy !== undefined ? { madeBy } : {}),
      });
    }
    return rows;
  }

  /**
   * Whether the app's own "it has been decided" holds — `true`, `false`, or the
   * third answer that is not a softer `false`.
   *
   * `'unknown'` WHENEVER ANY KEY IS UNEVALUABLE, and that is the `guardUnevaluated`
   * asymmetry applied to decisions. `made` is a claim about the WHOLE
   * declaration, so a filter half-read is a filter unread: `false` is reserved
   * for a condition this library actually evaluated, because "it was evaluated
   * and does not hold" and "nobody could tell" are answers to different
   * questions and only one of them says a person has not answered yet.
   */
  #decisionMade(doneWhen: WhereFilter | undefined): boolean | "unknown" {
    if (doneWhen === undefined) return "unknown";
    const { matched, unevaluable } = this.#evalGuard(doneWhen);
    return unevaluable.length > 0 ? "unknown" : matched;
  }

  /** Exactly-one match rule: ambiguity refuses to guess (falls through to stimulus). */
  #inferAffordanceForDelta(deltaKeys: string[]): Affordance | null {
    const candidates = Object.values(this.spec.affordances).filter((aff) => {
      if (!this.#registry.isRegistered(aff.id)) return false;
      if (!aff.on.includes(this.#node)) return false;
      const writes = aff.effect?.writes ?? [];
      if (writes.length === 0) return false;
      if (!writes.every((key) => deltaKeys.includes(key))) return false;
      return this.#evalGuard(aff.guard).matched;
    });
    return candidates.length === 1 ? candidates[0] : null;
  }

  /** Fired transitions still awaiting their state report (oldest first). */
  pending(): PendingInfo[] {
    return this.#pending.map((entry) => firedInfo(entry.record));
  }

  /**
   * Fires the app lost contact with, so nobody knows whether they happened
   * (oldest first): the list to reconcile. Answer one with `observeEffect(...)`,
   * `reject(transitionId)` or `updateState(delta, { transitionId })`.
   */
  unknownOutcomes(): PendingInfo[] {
    return this.#unknown.list().map((entry) => firedInfo(entry.record));
  }

  // -------------------------------------------------------------------------
  // The work ledger — the app says what it is still doing (beginWork/openWork)
  // -------------------------------------------------------------------------

  /**
   * SAY THE APP IS WORKING ON SOMETHING, and get back the handle that closes it.
   *
   * The imperative sibling of {@link AvailableEdge.busy}. `busy` is a fact about
   * a CONTROL — the spinner in the button, standing until the app changes it.
   * This is a fact about a PIECE OF WORK: it opens where the work starts, closes
   * where the work ends, and while it is open the readers can say so about the
   * FIRE it belongs to. A fire can come to rest while the app is still working
   * (the delta is reported, the upload continues), and every other
   * list answers "nothing is live" about exactly that.
   *
   * ```ts
   * const work = session.beginWork('Uploading the photo');
   * try {
   *   await upload(file);
   * } finally {
   *   work.done();
   * }
   * ```
   *
   * WHERE IT LANDS IS DECIDED AT CALL TIME, and never revisited — three homes:
   *
   * 1. `{ transitionId }` — the exact fire, and EXPLICIT WINS, the same order
   *    {@link Session.updateState} keeps. An id this session does not know as a
   *    fire binds to nothing (see below).
   * 2. Inside a handler's synchronous portion — the fire whose handler is
   *    running, read from the same call window `updateState()` reads. No id to
   *    pass, no correlation to get wrong.
   * 3. Neither — an UNBOUND row at principal `'system'`, plus one dev warning.
   *    Work never runs silently: the row is still opened and still served, it
   *    simply does not claim a fire nothing named. The warning exists so an app
   *    cannot believe unbound work is bound.
   *
   * TWO CAVEATS ABOUT HOME 2, and both are the window's shape rather than a bug:
   *
   * - **Call it before the first `await`.** The window is open for the handler's
   *   SYNCHRONOUS portion only. Past an await the handler is no longer "the call
   *   we are inside of" — another fire may be mid-flight — so a later call is
   *   unbound rather than bound to a record that is merely the most recent. (A
   *   handler that must open work late passes `{ transitionId }`.)
   * - **App code around `fire()` is outside the window.** Calling `fire()` and
   *   then `beginWork()` on the next line is home 3: the handler is deferred, so
   *   nothing is running yet. Bind it with the `transitionId` the fire result
   *   just handed you.
   *
   * NOTHING ABOUT THIS IS A GATE OR A CLOCK. Opening work refuses no fire,
   * changes no served row, and does not bump the session version (a plan made
   * before it is not stale — nothing an agent can act on changed). No timer
   * expires a row, and a row that outlives everyone's patience keeps saying the
   * one true thing: the app said it was working and has not said otherwise.
   */
  beginWork(label?: string, opts?: BeginWorkOptions): WorkHandle {
    const workId = `work#${this.#workSeq++}`;
    const entry: WorkEntry = {
      workId,
      ...this.#workLabel(label),
      ...this.#bindWork(label, opts?.transitionId),
      // The session's clock, so a test can hold it still — and DATA either way.
      // Nothing here renders a duration from it and nothing expires a row
      // because of it: a clock is never evidence (answer-grammar.md, rule 2).
      startedAt: this.#now(),
    };
    this.#openWork.set(workId, entry);
    return {
      workId,
      done: (error?: unknown) => this.#closeWork(workId, error),
    };
  }

  /**
   * Work the app has open RIGHT NOW, oldest first — the third "what is still
   * live?" door, beside {@link Session.pending} (fires awaiting the app's state
   * report) and {@link Session.awaitingSettlement} (fires that can still be
   * asked about).
   *
   * OPEN ONLY, which is what the name promises: a closed row leaves this list
   * the moment `done()` runs and never comes back. Copies, so a caller holding
   * one cannot edit the ledger.
   *
   * Every row here is the APP'S CLAIM about itself. Nothing in this library
   * checks that work is running, measures it, or ends it.
   */
  openWork(): WorkRow[] {
    const rows: WorkRow[] = [];
    for (const entry of this.#openWork.values()) {
      if (entry.closedAt !== undefined) continue;
      rows.push({
        workId: entry.workId,
        ...(entry.label !== undefined ? { label: entry.label } : {}),
        ...(entry.transitionId !== undefined
          ? { transitionId: entry.transitionId }
          : {}),
        ...(entry.affordanceId !== undefined
          ? { affordanceId: entry.affordanceId }
          : {}),
        ...carriedDoes(entry.does),
        startedAt: entry.startedAt,
        principal: entry.principal,
      });
    }
    return rows;
  }

  /**
   * Close one row. FIRST CLOSE WINS — a second `done()` finds a closed row and
   * returns, so a handle passed around cannot resurrect or re-stamp anything.
   *
   * WHAT IT DELIBERATELY DOES NOT DO is the whole design. It settles no
   * transition, resolves no latch and flips no outcome — not even when an error
   * is handed in. The failure spine is a handler throw, a returned
   * `{ ok: false }`, and {@link Session.reject}. A `done(error)` that resolved
   * a settlement would fork first-settlement-wins (two independent things
   * racing to write one receipt) and turn an app's note about its own
   * bookkeeping into the library's verdict on an action.
   *
   * The version is not bumped either, for the reason given on
   * {@link Session.beginWork}: nothing an agent can act on changed.
   */
  #closeWork(workId: string, error: unknown): void {
    const entry = this.#openWork.get(workId);
    if (entry === undefined || entry.closedAt !== undefined) return;
    entry.closedAt = this.#now();
    // Recorded on the WORK ROW, and nowhere else — see WorkEntry.
    if (error !== undefined) entry.error = error;
  }

  /**
   * The app's words for one piece of work, or NO KEY — bounded exactly as every
   * other app string that crosses is bounded, and never rendered into a
   * sentence.
   *
   * A non-string (a JS caller's object, a thrown-together template that came out
   * `undefined`) simply does not become a label: the row still opens, because
   * the row is the point and a name for it is not. No warning is minted here —
   * unlike `busy`, this string enters no served row and no authored line, so a
   * bad one costs a reader nothing.
   */
  #workLabel(label: unknown): { label: string } | Record<string, never> {
    if (typeof label !== "string" || label.trim() === "") return {};
    return { label: sanitizeProduced(label) as string };
  }

  /**
   * WHICH FIRE THIS WORK BELONGS TO — decided here, at call time, once.
   *
   * Explicit id, then the call window, then nothing. That order is
   * {@link Session.updateState}'s own, and it is one law rather than two: what
   * the caller SAID outranks what the library inferred, everywhere.
   *
   * RECENCY IS NOWHERE IN IT. There is no "the newest fire" arm and no FIFO arm:
   * a work row is opened by app code that either knows its fire or does not, and
   * a guess would be right exactly when nothing was racing — unfalsifiable
   * precisely when the answer matters (`docs/design/answer-grammar.md`, "How
   * completion is correlated"). Unbound is the honest floor, and it is loud.
   */
  #bindWork(
    label: string | undefined,
    transitionId: string | undefined,
  ): {
    transitionId?: string;
    affordanceId?: string;
    does?: string;
    principal: Principal;
  } {
    if (transitionId !== undefined) {
      const record = this.#transitions.find((t) => t.id === transitionId);
      // A FIRE, specifically. A stimulus row is the world moving with nobody
      // firing anything, so there is no work "for" it and no settlement it could
      // ride — the same line #noSettlementMessage draws, drawn once.
      if (record !== undefined && record.cause.kind === "fired") {
        return {
          transitionId,
          /* v8 ignore next 3 -- the `{}` arm is unreachable: a record of kind 'fired' always names the action that was fired. It is written this way because TransitionRecord.cause types the field across BOTH kinds. */
          ...(record.cause.affordanceId !== undefined
            ? { affordanceId: record.cause.affordanceId }
            : {}),
          // The id and the name travel together, off the SAME row — a work row
          // that re-looked-up its action could outlive the mount and start
          // disagreeing with the fire it belongs to.
          ...carriedDoes(record.cause.does),
          principal: record.cause.principal,
        };
      }
      this.#warnWorkOnce(
        // Keyed by the CALLSITE, like the arm below — never by the id, which is
        // the one thing here a caller can rotate. `beginWork('save', {
        // transitionId: job.id })` in a loop is ONE place in the app getting one
        // thing wrong; keyed by id it warned on every pass and grew the warned
        // set by one caller-supplied string each time, for the session's life.
        `unusable-id:${label ?? ""}`,
        // CAPPED, exactly as the label in this same feature is: the id is app
        // text too, and a templated one that came out as a whole response body
        // would cross to onWarn whole.
        `hcifootprint: beginWork({ transitionId: '${sanitizeProduced(transitionId) as string}' }) names ` +
          `${record === undefined ? "no transition in this session" : "a row nobody fired (the world moved)"}, ` +
          `so this work row is UNBOUND — it says the app is working and does not say which action. ` +
          `Pass a transitionId from a fire result. Fires still awaiting a settlement: ` +
          `${this.awaitingSettlement().join(", ") || "(none)"}.`,
      );
      return { principal: "system" };
    }
    if (this.#invoking !== null) {
      const { record: { id, cause }, actionId } = this.#invoking;
      return { transitionId: id, affordanceId: actionId, ...carriedDoes(cause.does), principal: cause.principal };
    }
    this.#warnWorkOnce(
      `nothing-to-bind:${label ?? ""}`,
      "hcifootprint: beginWork() had nothing to bind to, so this work row is UNBOUND — it says the " +
        "app is working, and does not say which action it belongs to. Bind it by calling beginWork() " +
        "inside a handler BEFORE its first await, or by passing { transitionId } from the fire result " +
        "you are working on (app code around fire() is outside that window — the handler has not run " +
        "yet). Nothing was dropped: the row is open, and openWork() serves it.",
    );
    return { principal: "system" };
  }

  /**
   * One unbound-work warning per callsite — a save button pressed forty times
   * must teach once, not forty times.
   *
   * Keyed by the LABEL on both arms — prefixed by which arm, so the two
   * complaints about one label are still two — because the label is the only
   * thing here that tells one callsite from another: two different labels are
   * two different places in the app, and one label in a loop is one place. A
   * stack-frame key would be exact and would also charge every unbound call for
   * an Error it will usually throw away.
   *
   * NOT keyed by the transitionId, which was the earlier shape and the one thing
   * a caller can rotate: a callsite templating a stale id warned once per CALL
   * and grew this set by one caller-supplied string each time. A warn-once set
   * that grows with traffic is not a warn-once set.
   */
  #warnWorkOnce(key: string, message: string): void {
    if (this.#workWarned.has(key)) return;
    this.#workWarned.add(key);
    this.#warn(message);
  }

  /**
   * The app rejected/rolled back a transition's effect (optimistic UI).
   * Works on a PENDING transition (effect never landed → no bundle) and on an
   * already-SETTLED one (server rejected after the optimistic report): the
   * record flips to rolled-back and the app's compensating delta should follow
   * via updateState — the commit log keeps both writes, honestly.
   */
  reject(
    transitionId: string,
    opts?: { outcome?: "rejected" | "rolled-back" | "superseded" },
  ): TransitionRecord {
    const pending = this.#takePending(transitionId);
    if (pending !== undefined) {
      const outcome = opts?.outcome ?? "rejected";
      pending.record.outcome = outcome;
      this.#version++;
      this.#emitTransition(pending.record);
      this.#resolveEffect(pending.record, refusalStatus(outcome));
      return pending.record;
    }
    const unknown = this.#unknown.get(transitionId);
    if (unknown !== undefined) {
      const outcome = opts?.outcome ?? "rejected";
      // 'superseded' ends the tracking, not the not-knowing: the row keeps its mark.
      if (outcome !== "superseded") this.#unknown.take(transitionId);
      return this.#answerUnknown(unknown.record, outcome);
    }
    const settled = this.#transitions.find(
      (t) => t.id === transitionId && t.outcome === "committed",
    );
    if (settled) {
      const outcome = opts?.outcome ?? "rolled-back";
      settled.outcome = outcome;
      this.#version++;
      this.#emitTransition(settled);
      this.#resolveEffect(settled, refusalStatus(outcome));
      return settled;
    }
    throw new Error(
      `hcifootprint: no pending or committed transition '${transitionId}' to reject.`,
    );
  }

  // -------------------------------------------------------------------------
  // sync — reconcile the cursor when the world moved without an offered edge
  // -------------------------------------------------------------------------

  /**
   * The observed node is runtime input from the world, so an unauthored page
   * is NOT an error: the cursor follows reality (off-graph), available()
   * honestly serves zero edges there, and the hop is still recorded.
   */
  sync(observedNode: string, opts?: { stimulus?: StimulusKind; principal?: Principal }): SyncResult {
    return ownAnswer(this.#moveTo(observedNode, opts));
  }

  #moveTo(observedNode: string, opts?: { stimulus?: StimulusKind; principal?: Principal }): SyncResult {
    if (observedNode === this.#node) {
      // An OBSERVATION, not a hop — and the one that matters most to a
      // navigation claim: a claimed nav moves the cursor optimistically, so the
      // app's own router confirming that page arrives HERE, not below.
      //
      // A FIRST report of this position is a full rest even though nothing
      // moved: until it landed, the only thing that had placed the cursor here
      // was the app's word, and this is the moment anyone outside can act on it.
      // A REPEAT report is not — the position was already established, and
      // re-reading the world on every redundant router tick would be motion the
      // session invented. Either way the join runs: corroboration is what the
      // report is for.
      if (this.#positionReported) this.#joinArrival(observedNode);
      else {
        this.#positionReported = true;
        this.#cursorCameToRest(observedNode);
      }
      return { changed: false, node: this.#node, version: this.#version };
    }
    const offGraph = !this.spec.pages[observedNode];
    const record: TransitionRecord = {
      id: buildRuntimeStageId(`sync:${observedNode}`, this.#counter.value++),
      cause: {
        kind: "stimulus",
        stimulus: opts?.stimulus ?? "navigation",
        principal: opts?.principal ?? "system",
      },
      // DECLARED, even bare: this door MEANS "the app observed the world here",
      // which is a report about motion however little else was said. So the
      // MOTION is observed while the ACTOR stays `'unknown'` unless a caller
      // named one — the two axes of one stamp answering two different questions,
      // and neither borrowing the other's confidence. (`unverifiedEdge` above is
      // untouched and still says no guard was passed.)
      attribution: attributionOf(
        "declared-stimulus",
        opts?.principal ?? "unknown",
      ),
      timestamp: Date.now(),
      outcome: "committed",
      effectVerified: "unobservable",
      unverifiedEdge: true, // this hop passed no guard — slices treat it as inferred
      fromNode: this.#node,
      toNode: observedNode,
      cursorVersion: this.#version,
    };
    // Empty commit — footprint's own idiom: empty commits are deliberate cursor stops.
    this.#commitDelta(`sync:${observedNode}`, record.id, [], {});
    this.#node = observedNode;
    this.#registry.renewals.renew(observedNode);
    this.#positionReported = true; // this report is what established the new position
    this.#transitions.push(record);
    this.#emitTransition(record);
    this.#version++;
    this.#checkFrameAfterWorldChange();
    this.#cursorCameToRest(observedNode);
    return offGraph
      ? {
          changed: true,
          transition: record,
          node: this.#node,
          version: this.#version,
          offGraph: true,
        }
      : {
          changed: true,
          transition: record,
          node: this.#node,
          version: this.#version,
        };
  }

  // -------------------------------------------------------------------------
  // Trace surface — footprint's post-hoc toolchain over this session
  // -------------------------------------------------------------------------

  /**
   * The foottrace commit log: one bundle per SETTLED/stimulus/sync transition.
   * Treat returned bundles as read-only. Foottrace serves protected copies of
   * Dates, Maps, Sets and ordinary typed-array values, so changing those copies
   * cannot rewrite later reads. Shared-memory buffers remain an exception:
   * their backing memory is shared by copies, so changing shared memory can
   * affect later readers. Other opaque values follow Foottrace's capture
   * policy.
   */
  commitLog(): CommitBundle[] {
    return [...this.#log.list()];
  }

  /**
   * The interaction log. Settled/stimulus/sync rows join 1:1 to commitLog()
   * bundles by TransitionRecord.id; pending and rejected/rolled-back rows
   * exist only here (their effects never touched state). Rows are snapshots —
   * live records are the ones returned by fire()/updateState()/reject().
   */
  transitions(): readonly TransitionRecord[] {
    return this.#transitions.map((t) => copyRecord(t));
  }

  /** "Why does this state key hold its value?" — footprint backward slice, formatted. */
  why(key: string): string {
    const slice = sliceForKey(
      this.#log.list(),
      key,
      keysReadFromMap(this.#readsByStep),
    );
    return formatSlice(slice);
  }

  /**
   * runtimeStageId → the guard keys each committed transition read, in guard
   * order (feed to causalChain's keysRead lookup). An empty key name is left out
   * here; the bundle's `readKeys` names it.
   */
  readsByStep(): ReadonlyMap<string, string[]> {
    return this.#readsByStep;
  }

  /**
   * Data the given transition's handler RETURNED (search results, a looked-up
   * record) — a fresh snapshot, safe to serialize into a tool result. Available
   * once the handler has resolved, so read it AFTER awaiting the settlement.
   * Returns undefined when the handler returned nothing (or capture is off).
   */
  producedFor(transitionId: string): unknown {
    const record = this.#transitions.find((t) => t.id === transitionId);
    if (record?.produced === undefined) return undefined;
    return copyProduced(record.produced); // consumer mutation must not touch the record
  }

  // -------------------------------------------------------------------------
  // Gap ledger — unmet demand, the input to "which journey should we build next"
  // -------------------------------------------------------------------------

  /**
   * Report an ask that no available action or journey could serve (typically by
   * a chat, when the agent has to say that it cannot help). The row is
   * token-lean by design: the ask plus NAME lists, never descriptions.
   */
  reportGap(opts: ReportGapOptions): GapRecord {
    const row: GapRecord = {
      kind: "reported",
      timestamp: Date.now(),
      node: this.#node,
      version: this.#version,
      ...this.#gapContext(),
      request: opts.request.slice(0, 500),
      reason: opts.reason ?? "other",
      ...(opts.note !== undefined ? { note: opts.note.slice(0, 500) } : {}),
      ...(opts.principal !== undefined ? { principal: opts.principal } : {}),
      ...(opts.actionsMayBeStale === true ? { actionsMayBeStale: true } : {}),
    };
    this.#pushGap(row);
    return structuredClone(row);
  }

  /** The unmet-demand ledger (DEEP copies) — export it to your analytics/triage pipeline. */
  gaps(): GapRecord[] {
    return this.#gaps.map((g) => structuredClone(g));
  }

  /** Live export hook: fires once per new gap row. Sugar for `on('gap', …)`. */
  onGap(listener: (gap: GapRecord) => void): () => void {
    return this.on("gap", listener);
  }

  /** Every refused fire becomes a gap-ledger row (protected: NavSession adds tree rejections). */
  protected recordRejection(
    affordanceId: string,
    rejectionReason: NonNullable<GapRecord["rejectionReason"]>,
    principal: Principal,
    evidence?: FilterCondition[],
    precomputedActions?: string[],
    /** Extra triage words for wiring-shaped refusals (which gesture; which journey asked). */
    detail?: { gestureKind?: Binding["kind"]; journeyId?: string },
  ): void {
    this.#pushGap({
      kind: "fire-rejected",
      timestamp: Date.now(),
      node: this.#node,
      version: this.#version,
      availableActions:
        precomputedActions ?? this.available().edges.map((e) => e.affordanceId),
      availableJourneys: Object.keys(this.spec.journeys),
      affordanceId,
      // A refusal is history too, and it splits exactly where the truth does: a
      // real control refused (greyed out, guard closed, approval missing) was
      // DECLARED at this moment and keeps its name for ever after; a name
      // nobody ever authored captures nothing, and goes on rendering as the
      // constant no matter what mounts later.
      ...this.#captureDoes(affordanceId),
      rejectionReason,
      principal,
      // Copy the CONDITION OBJECTS too — the same objects ride FireResult.evidence,
      // and a caller annotating those must not rewrite the ledger.
      ...(evidence !== undefined
        ? { evidence: evidence.map((c) => ({ ...c })) }
        : {}),
      ...(detail?.gestureKind !== undefined
        ? { gestureKind: detail.gestureKind }
        : {}),
      ...(detail?.journeyId !== undefined
        ? { journeyId: detail.journeyId }
        : {}),
    });
  }

  /** Names only — token-lean and injection-safe context for triage. */
  #gapContext(): { availableActions: string[]; availableJourneys: string[] } {
    return {
      availableActions: this.available().edges.map((e) => e.affordanceId),
      availableJourneys: Object.keys(this.spec.journeys),
    };
  }

  /**
   * THE APP HAS SAID WHERE IT IS. Two phases, and the order is the contract:
   *
   *   1. SESSION-INTERNAL. The join the session owes itself: a claim meeting the
   *      observation that corroborates it. Nothing outside has run yet, so it
   *      reads a settled, self-consistent session.
   *   2. EXTERNAL. Whoever hears of a page that the map does not know, and
   *      reactions that may drive the session back — a live source re-reading its
   *      action store and mounting or releasing bindings. (An app's store has no
   *      reason to emit on a route change.)
   *
   * WHY EXTERNAL IS HERE rather than on the 'transition' event: `#emitTransition`
   * fires BEFORE `#version++`, so a reaction riding it would register tools
   * against a version the world had already moved past — and `on()` promises its
   * listeners never change what the session does. This slot is strictly after the
   * record is pushed, the version is bumped and observers have seen it, which is
   * the only point where "the cursor is HERE now" is true for everyone.
   *
   * A CLAIMED NAVIGATION DOES NOT COME HERE. It moves the cursor at a moment when
   * the app's handler has not run: asking the app's own store what is available
   * there would read the page it has not left yet and bind those answers to the
   * new position — worse than not asking.
   */
  #cursorCameToRest(node: string): void {
    this.#joinArrival(node);
    if (this.spec.pages[node] === undefined) this.#tellOffGraph(node);
    this.#notifyPageChanged();
  }

  /** The app says that it is on a page which the map does not know: one row and one warning for each such name. */
  #tellOffGraph(node: string): void {
    if (this.#offGraphTold.has(node)) return;
    this.#offGraphTold.add(node); // before the row: whoever hears of it can bring the session here again
    this.#pushGap({
      kind: "off-graph",
      timestamp: Date.now(),
      node,
      version: this.#version,
      ...this.#gapContext(),
    });
    this.#warn(
      `hcifootprint: the app says that it is on '${node}', and the map has no such page. So nothing is offered there. ` +
        `Add the page to the map, or give sync() the name that the map has for it.`,
    );
  }

  /**
   * Phase 2: hand the rest to whoever asked for it. Isolated per listener (the
   * recorder rule — a live source's failure never aborts a hop that already
   * happened) and non-re-entrant: a listener that moves the cursor again does not
   * nest a second broadcast inside this one.
   *
   * DEFERRED, NOT DROPPED. The nested move is remembered and the pass runs again
   * afterwards, because a dropped broadcast leaves every OTHER listener holding
   * the page the session has already left — a live source that re-read at the old
   * page and never heard about the new one serves that page's bindings under this
   * page's name, and the worst version of that is a confident empty list. Bounded,
   * because two listeners can bounce the cursor between them forever, and a
   * library that spins is worse than one that says so.
   *
   * Iterates a COPY: a listener may unsubscribe itself — or another — mid-loop.
   */
  #notifyPageChanged(): void {
    if (this.#notifyingPageChange) {
      this.#pageChangeMissed = true;
      return;
    }
    if (this.#pageChangeListeners.size === 0) return;
    this.#notifyingPageChange = true;
    try {
      for (let round = 0; round < MAX_PAGE_CHANGE_ROUNDS; round++) {
        this.#pageChangeMissed = false;
        tellListeners([...this.#pageChangeListeners], () => undefined, "a page-change", this.#warn);
        if (!this.#pageChangeMissed) return;
      }
      this.#warn(
        `hcifootprint: page-change listeners kept moving the cursor after ${MAX_PAGE_CHANGE_ROUNDS} rounds ` +
          `— the re-read stops here, so a listener may be holding an older page than the session is on. A ` +
          `listener that syncs on every page change is the usual cause.`,
      );
    } finally {
      this.#notifyingPageChange = false;
      this.#pageChangeMissed = false;
    }
  }

  /**
   * ARRIVAL — the claim and the observation, joined where they meet.
   *
   * A fire that declared `navigatesTo` stamped `arrival: 'claimed'`: the app
   * SAID it navigates. This is the other half — an observation landing on the
   * page that claim named upgrades it to 'observed'. Nothing else does, and
   * nothing ever writes a third value: see {@link TransitionRecord.arrival}.
   *
   * THE MATCH LAW, and it is narrow on purpose. Two ways to match, no third:
   * exact page-id equality, or — when the observation is a raw path the graph
   * has no page named for — the answer `matchRoute` gives over the WHOLE route
   * table. Never string similarity, never `endsWith` on a pathname. The whole
   * table rather than the claimed page's own route, because a claim on
   * '/orders/:id' would otherwise swallow an observation of '/orders/new' that a
   * more literal route describes exactly; asking the matcher lets the better
   * route win and this join correctly find nothing.
   *
   * THE WINDOW is one claim wide, opens where the fire is RECORDED, and closes on
   * whichever comes first: the next FIRED transition, or the next OBSERVATION.
   * Fire order on both ends, deliberately — a window opened at settle could be
   * re-opened after its own closers had run, and handed to whichever fire settled
   * last rather than the one that fired last. Two rapid fires claiming the same
   * page can never both be corroborated by one observation — the older keeps
   * 'claimed', which is the truth about it. And an observation that landed
   * SOMEWHERE ELSE closes the window without being a verdict: nothing is marked
   * failed, but it is evidence the claim did not describe, and corroborating a
   * later hop across a contradiction would be a guess wearing the word
   * 'observed'.
   *
   * The upgrade does NOT bump the version: nothing about the world changed here,
   * and invalidating live plans for a record annotation would be motion the
   * session invented. It re-emits the record so observers see the join, and it
   * touches nothing else — `toNodeClaimed` stands, and the settlement receipt
   * taken when the fire came to rest was copied at that moment and is never
   * rewritten.
   */
  #joinArrival(observed: string): void {
    const claim = this.#navClaim;
    if (claim === null) return;
    // An authored page id is compared exactly; only an off-graph observation
    // (a raw pathname — what watchLocation reports) is put to the route table.
    const landed =
      this.spec.pages[observed] !== undefined
        ? observed
        : matchRoute(this.spec.pages, observed);
    // One observation per claim, whichever way it goes: the window closes here.
    this.#navClaim = null;
    if (landed !== claim.target) return; // elsewhere, or unplaceable: no verdict either way
    const record = this.#transitions.find((t) => t.id === claim.recordId);
    // `!== 'observed'` rather than `=== 'claimed'`: the fire may not have settled
    // yet — a router that moves before its own promise resolves is the ordinary
    // case — so the stamp lands here and #settle's `??=` leaves it standing.
    /* v8 ignore next -- unreachable: the claim window is closed one line above, so no second observation can re-enter with the same claim, and the record a live claim points at is always still in the log. The guard is what makes 'one observation per claim' true of the STAMP and not just of the window. */
    if (record === undefined || record.arrival === "observed") return;
    record.arrival = "observed";
    this.#emitTransition(record);
  }

  /**
   * Close the arrival window. Called wherever a FIRED transition is recorded:
   * once anything else has been fired, an observation can no longer be told
   * apart from that fire's own doing, and the library does not guess which of
   * two candidates moved the app.
   */
  #closeArrivalWindow(): void {
    this.#navClaim = null;
  }

  #pushGap(row: GapRecord): void {
    this.#gaps.push(row);
    // Per-listener deep copy: exporter mutation must never touch the ledger,
    // nor another listener's view. Routes through the 'gap' observer channel.
    tellListeners(this.#listeners.get("gap"), () => structuredClone(row), "gap", this.#warn);
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  #stateView(): Record<string, unknown> {
    /* v8 ignore next -- the `?? {}` arm is unreachable: the heap is constructed with the session's initial state, so it always has one to answer with. */
    return (this.#state.getState() ?? {}) as Record<string, unknown>;
  }

  /**
   * Resolve what would EXECUTE a fire — the one materialisation question,
   * answered in one place. Protected seam: NavSession keys repeats-container
   * handlers by instance ('cancel-order[o-123]'). Resolution order:
   *
   *   (a) a registry handler wins;
   *   (b) else, IF the session holds `navigate` AND the edge's gesture yields
   *       a literal href (an explicit url binding, else the fully-literal
   *       route of the page named by effect.navigatesTo), a SYNTHESIZED
   *       handler `() => navigate(href)` — it rides the existing invocation
   *       machinery, so resolve → 'performed' and throw → 'refused' with the
   *       honest rollback, exactly like a registered handler;
   *   (c) else undefined → NOT_MATERIALIZED (#buttonSays).
   *
   * click/tab/programmatic gestures NEVER synthesize — they are not addresses;
   * for them navigate changes only the WORDS of the refusal (FireResult.gesture).
   */
  protected handlerFor(
    affordanceId: string,
    _opts: Press,
  ): ActionHandler | undefined {
    const registered = this.#registry.handlerFor(affordanceId);
    if (registered) return registered;
    const navigate = this.#navigate;
    if (navigate === undefined) return undefined;
    const aff = this.spec.affordances[affordanceId];
    /* v8 ignore next -- unreachable: every caller has already found this affordance in the spec (fire resolves it first; the commit gate asks about a declared journey step). The guard states the precondition where the url synthesis depends on it. */
    if (!aff) return undefined;
    const href = gestureHref(aff, this.spec.pages);
    if (href === undefined) return undefined;
    return () => navigate(href);
  }

  /**
   * Resolve one exact executable for a fire. A structured-binding session can
   * widen this seam later to carry the binding reference beside the handler;
   * the base runtime already guarantees the handler itself is never re-read.
   */
  protected resolveInvocation(
    affordanceId: string,
    opts: Press,
  ): ResolvedInvocation | undefined {
    const handler = this.handlerFor(affordanceId, opts);
    if (handler === undefined) return undefined;
    const brand = readContextful(handler);
    if (brand === undefined || typeof brand.invokeOriginal !== "function") {
      return { handler };
    }
    const invokeOriginal = brand.invokeOriginal;
    return {
      // Session handlers own one optional payload slot. Capture the underlying
      // execution door now; the wrapper's mutable site may belong to another
      // Session by the time the deferred invocation microtask runs.
      handler: (payload?: unknown) => invokeOriginal(payload),
      captureOptions: brand.options,
    };
  }

  /** Whether navigate could materialise this edge right now (the available() stamp's half of the question). */
  #urlMaterialisable(aff: Affordance): boolean {
    return (
      this.#navigate !== undefined &&
      gestureHref(aff, this.spec.pages) !== undefined
    );
  }

  /**
   * The COMMIT gate's materialisation question — deliberately broader than one
   * fire's. handlerFor answers "would THIS call execute?" and needs the
   * caller's instance to say so; the never-trap gate asks "could this edge act
   * AT ALL right now, for any caller?" — refusing an edge that CAN act is the
   * false refusal the gate exists to prevent. The base session has no instance
   * convention, so here the two questions coincide; NavSession widens this
   * with its instance-keyed registrations ('cancel-order[o-123]').
   */
  protected couldMaterialise(affordanceId: string): boolean {
    return this.handlerFor(affordanceId, { source: "agent" }) !== undefined;
  }

  /**
   * D18: registration/presence flips ARE world motion — but coalesced. Raw
   * registry edits apply immediately; the trace row + version bump flush once
   * per microtask, and a leave+enter of the same shape within one window
   * cancels to nothing (StrictMode double-mounts and HMR never pollute the
   * trace).
   */
  protected noteStructureChange(): void {
    if (this.#structureFlushScheduled) return;
    this.#structureFlushScheduled = true;
    queueMicrotask(() => {
      this.#structureFlushScheduled = false;
      const now = this.structureFingerprint();
      if (now === this.#structureFingerprint) return; // net-zero churn: no row, no bump
      this.#structureFingerprint = now;
      const record: TransitionRecord = {
        id: buildRuntimeStageId(
          "stimulus:structure-swap",
          this.#counter.value++,
        ),
        cause: {
          kind: "stimulus",
          stimulus: "structure-swap",
          principal: "system",
        },
        // DECLARED, in the only sense that matters here: the app called a mount
        // door and this row is the library reporting the change the app itself
        // made through its own API. Nothing was matched and nothing was guessed
        // — the registry is the library's own book — so the actor really is the
        // system, and this is the one row where saying so is not a claim about
        // anybody.
        attribution: attributionOf("declared-stimulus", "system"),
        timestamp: Date.now(),
        outcome: "committed",
        effectVerified: "unobservable",
        fromNode: this.#node,
        toNode: this.#node,
        cursorVersion: this.#version,
      };
      // Empty commit — footprint's deliberate-cursor-stop idiom.
      this.#commitDelta("stimulus:structure-swap", record.id, [], {});
      this.#transitions.push(record);
      this.#emitTransition(record);
      this.#version++;
      this.#bumpStructure();
      this.#checkFrameAfterWorldChange();
    });
  }

  /**
   * What "the served structure" looks like right now — compared at flush time
   * against the last flushed value. NavSession extends this with the presence
   * set and visibility signals.
   */
  protected structureFingerprint(): string {
    // Include enabled state so a setEnabled() flip is world motion (the served
    // surface changed), just like a mount/unmount. Busy joins it for the same
    // reason and on the same terms: the row a planner read now says something
    // else, whether the app started working, stopped, or reworded the label.
    return this.#registry
      .registrations()
      .map(registrationMark)
      .sort()
      .join("|");
  }

  #evalGuard(guard: WhereFilter | undefined, state = this.#stateView()): GuardEvaluation {
    return evaluateGuard(guard, state, (key) => this.#redacted.has(key));
  }

  /**
   * A state report the ladder credited to a pending fire, by the rung that matched
   * it: commit it, then close the fire if this shows how it ended.
   *
   * The latch is answered HERE and not inside #settle, because #settle is also
   * how a fire with no declared writes commits synchronously — before its
   * handler has run. Resolving there would re-tell the exact lie this fixes
   * ("committed" read as "the app did it"). Only a credited report, plus a
   * handler running to completion, is evidence that anyone performed it.
   */
  #credit(
    pending: PendingTransition,
    delta: Record<string, unknown>,
    basis: AttributionBasis,
  ): UpdateResult {
    const { record, affordance } = pending;
    // OUT OF THE QUEUE FIRST: coming to rest asks the verify contract, and a
    // refusal there re-enters the failure spine, which reads this very queue.
    this.#takePending(record.id);
    // Only a rung that OBSERVED whose report this is may say who decided. A match
    // can be wrong, so any decision this delta touches then loses its maker.
    const observed = CERTAINTY_OF[basis] === "observed";
    this.#noteDecisionDelta(delta, observed ? this.#decisionPrincipalOf(record) : null);
    this.#foldAttribution(record, basis);
    this.#settle(record, affordance, delta);
    // AFTER the delta has landed, never before: a verify contract asks about
    // the world the report just created.
    this.#comeToRest(record, affordance);
    return { ok: true, attributed: true, transition: record, version: this.#version };
  }

  #settle(
    record: TransitionRecord,
    aff: Affordance,
    delta: Record<string, unknown>,
    settleOpts?: {
      forceUnobservable?: boolean;
      /** An answer that came long after the fire: the person may have walked on. */
      late?: boolean;
    },
  ): void {
    // Read provenance = the guard keys this transition's availability rested on.
    this.#commitDelta(aff.id, record.id, Object.keys(aff.guard ?? {}), delta, this.#firedFrames.get(record));
    this.#firedFrames.delete(record); // it holds a copy of what it wrote

    const deltaKeys = Object.keys(delta);
    record.effectVerified = settleOpts?.forceUnobservable
      ? "unobservable" // tapless settlement: no report will ever exist to check against
      : writesObserved(aff, delta);
    if (aff.effect?.navigatesTo) {
      // Declared target = expectation, flagged as a CLAIM; sync() records reality.
      record.toNode = aff.effect.navigatesTo;
      record.toNodeClaimed = true;
      // …and the claim is stamped, for EVERY gesture that declares a destination.
      // Including 'tab': the cursor hop below has never been gated on the gesture
      // either, so excluding tabs here minted a session where the cursor moved on
      // the app's word and nothing could ever corroborate it — the asymmetry, not
      // the honesty. The declaration is the app's, whichever gesture carries it.
      //
      // `??=`: an observation that landed while this fire was still in flight has
      // already written 'observed', and a claim written over it would forget the
      // corroboration between a router that moves first and a promise that
      // resolves second — the ordinary shape of a real navigation.
      record.arrival ??= "claimed";
      // The claim moves the LIVE cursor only if nothing else moved it since
      // this transition fired — a weaker claim must never clobber a newer
      // sync() observation that interleaved while the fire was pending.
      if (
        !settleOpts?.late &&
        this.#node === record.fromNode &&
        this.#node !== aff.effect.navigatesTo
      ) {
        this.#node = aff.effect.navigatesTo;
        this.#registry.renewals.renew(this.#node);
        // Moved on the app's WORD. Nothing has reported this position, so the
        // router's confirmation — a sync that changes no node — still counts as
        // the first report of it.
        this.#positionReported = false;
      }
    } else {
      // A non-navigating affordance never moves the record's cursor — even if
      // an interleaved sync() moved the session's.
      record.toNode = record.fromNode;
    }
    record.outcome = "committed";
    this.#version++;
    if (deltaKeys.length > 0) this.#bumpState(); // empty settles are cursor stops, not state motion

    if (
      this.#frame &&
      this.spec.journeys[this.#frame.journeyId].steps.includes(aff.id) &&
      !this.#frame.firedSteps.includes(aff.id)
    ) {
      this.#frame.firedSteps.push(aff.id);
    }
    this.#emitTransition(record); // now committed — observers see the settled record
    this.#checkFrameAfterWorldChange();
  }

  /**
   * Demotion: after any world change, an open frame whose journey PRECONDITION
   * no longer holds is closed as 'demoted' — the served context re-collapses
   * to journey level and the agent replans. Step guards failing is normal DAG
   * progress and never demotes; journeys without a precondition never demote.
   */
  #checkFrameAfterWorldChange(): void {
    if (!this.#frame) return;
    const journey = this.spec.journeys[this.#frame.journeyId];
    if (!journey.precondition) return;
    if (this.#evalGuard(journey.precondition).matched) return;
    this.#frame.status = "demoted";
    this.#frame.closedAtVersion = this.#version;
    this.#frames.push(this.#frame);
    this.#frame = null;
    this.#version++;
    this.#bumpStructure();
  }

  #frameCopy(frame: JourneyFrame | null = this.#frame): JourneyFrame | null {
    return frame
      ? {
          ...frame,
          firedSteps: [...frame.firedSteps],
          inferredSteps: [...frame.inferredSteps],
        }
      : null;
  }

  /**
   * FREEZE WHAT THE APP SAYS THIS ACTION DOES, NOW — the one door every history
   * row goes through to capture its {@link Cause.does}, and the only place the
   * authored sentence is ever read for a record.
   *
   * Read from the spec THIS SESSION SERVES (the merged one, on the tree API), so
   * a mount-declared action is captured exactly as a built-in one is: at the
   * moment the row is minted, both are simply actions this app has.
   *
   * NO KEY when the graph does not have the id, which is how a name a model
   * invented stays out of the authored channel forever — with nothing captured,
   * every render below falls through to the UNKNOWN_ACTION constant.
   *
   * `hasOwn`, because 'constructor' is truthy on any plain object and would sail
   * straight through a lookup — the same reason `actionLabel` uses it.
   */
  #captureDoes(id: string, instance?: string): { does?: string } {
    const does = Object.hasOwn(this.spec.affordances, id) ? this.wordsOf(id, instance) : undefined;
    return does === undefined ? {} : { does };
  }

  /** What the app says that a declared action does. In the tree a row can say it for itself, and for no other. */
  protected wordsOf(id: string, _instance: string | undefined): string | undefined {
    return this.spec.affordances[id]!.description;
  }

  /**
   * One transition = one record frame = one CommitBundle, written through
   * `foottrace/write`: a frame at the root address over the session's heap and
   * log, under the session's dials. Nothing holds the frame after its commit.
   *
   * - Reads: see `#frameReading`. Filed under the transition's id for `why()`
   *   (`#readsByStep`); an empty key is not filed.
   * - Writes: every reported key is staged as a `set`; a key in `#redacted`
   *   with the whole-value scrub, so the log carries footprintjs's 'REDACTED'
   *   and the heap the value.
   * - Commit: the bundle is named by the transition — its stage name as
   *   `stage` and `stageId`, its record id as `runtimeStageId`. A report that
   *   changes nothing commits the empty bundle: still a cursor stop.
   */
  #commitDelta(
    stageName: string,
    runtimeStageId: string,
    readKeys: string[],
    delta: Record<string, unknown>,
    frame = this.#frameReading(readKeys),
  ): void {
    const filed = readKeys.filter((key) => key !== "");
    if (filed.length > 0) this.#readsByStep.set(runtimeStageId, filed);
    for (const [key, value] of Object.entries(delta)) {
      const scrub = this.#redacted.has(key) ? REDACT_WHOLE : undefined;
      frame.write(frame.at([], key), value, "set", scrub);
    }
    frame.commit(() => ({ stage: stageName, stageId: stageName, runtimeStageId }));
  }

  /**
   * A frame that reads these guard keys NOW, and names them to every row it writes
   * (`readKeys`). `readLive` dates the read (`beganAt`) and holds no state: a fire
   * can wait with it, and its writes are compared with the state they land on.
   */
  #frameReading(keys: string[]): RecordFrame {
    const frame = new RecordFrame(this.#state, this.#log);
    frame.useEncoding(this.#encoding);
    for (const key of keys) {
      frame.readLive(key);
      frame.noteRead([], key);
    }
    return frame;
  }
}

/** The scrub a `redactedKeys` write carries: the log shows the placeholder for the whole value. */
const REDACT_WHOLE: WriteScrub = Object.freeze({ whole: true });

/**
 * The id a value reader is filed under, and the id a served row looks it up by.
 *
 * CANONICAL IS SELF TODAY — an action has exactly one name, so this is identity.
 * It exists as one function anyway because a future alias feature has to resolve
 * THROUGH it: an alias that filed its own key would give one control two readers
 * and serve whichever was written last, which is the guessed-value class this
 * whole surface refuses. One place to change, and both sides change together.
 */
function canonicalHoldsKey(affordanceId: string): string {
  return affordanceId;
}

/**
 * Did bounding this value produce an EMPTY BOX — `{}` for something that was not
 * empty? True for a Map, a Set, a Date, a RegExp: containers whose contents live
 * nowhere `Object.entries` can see, so the bounded copy comes out with no keys at
 * all. An app's genuinely empty `{}` is not one of these and still serves, because
 * there the empty box is the truth.
 */
function emptyBoxFor(raw: unknown, bounded: unknown): boolean {
  if (typeof bounded !== "object" || bounded === null) return false;
  if (Array.isArray(bounded) || Object.keys(bounded).length > 0) return false;
  const proto: unknown = Object.getPrototypeOf(raw as object);
  return proto !== Object.prototype && proto !== null;
}

/**
 * One fire, named. Off the fire's own row, not off the spec: it can still be
 * waiting long after the component that declared it unmounted, and that is
 * precisely the row a reader most needs named.
 */
function firedInfo(record: TransitionRecord): PendingInfo {
  return {
    id: record.id,
    affordanceId: record.cause.affordanceId as string, // a fire always names its action
    ...carriedDoes(record.cause.does),
    firedAt: record.timestamp,
  };
}

/** What kind of thing the app handed back, for the warning only — never served. */
function describeKind(raw: unknown): string {
  const name: unknown = (raw as { constructor?: { name?: unknown } })
    ?.constructor?.name;
  return typeof name === "string" && name.length > 0 ? name : "value";
}

/**
 * How an app-declared rejection reads on the INVOCATION axis. 'superseded'
 * means the library stopped tracking this fire — not that it failed — so
 * calling it 'refused' would dress a guess up as a fact.
 */
function refusalStatus(
  outcome: "rejected" | "rolled-back" | "superseded",
): FireSettlement["effectStatus"] {
  return outcome === "superseded" ? "unobservable" : "refused";
}

