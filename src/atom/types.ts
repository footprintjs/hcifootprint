/**
 * hcifootprint — the domain atom and its supporting types.
 *
 * The atom (adjudicated against 8 real-world UI pattern families before any
 * code was written — see the project's RESEARCH_STATE, hypothesis H1'):
 *
 *   Affordance  = binding × guard × effect × schema     (the static capability)
 *   Transition  = cause × payload × outcome             (each occurrence)
 *
 * Design commitments this file encodes:
 * - `guard` is a serializable footprintjs WhereFilter, evaluated OUTSIDE any
 *   engine run by the pure `evaluateFilter` — it filters what is OFFERED
 *   (footprint's decide() chooses one branch; hcifootprint's available()
 *   exposes every passing edge and waits for the world to pick).
 * - `effect` is a CLAIM about the app's handler, not a truth. Every settled
 *   transition carries `effectVerified` — the honesty-marker pattern
 *   footprintjs uses for untracked reads, applied to writes.
 * - `cause` replaces a bare user/agent enum: system-initiated motion
 *   (redirects, server pushes, timeouts) is recorded first-class as a
 *   `stimulus`, never silently patched over.
 * - Provenance is accountability for COOPERATING agents, not a security
 *   boundary. An uncooperative driver is indistinguishable from a human at
 *   the DOM; enforcement belongs server-side.
 */
import type { WhereFilter } from "footprintjs";
import type { FilterCondition } from "footprintjs/advanced";
// TYPE-ONLY, and one direction only: contextful/ is a leaf that imports this
// file's vocabulary, and the one thing that travels back is the shape of what a
// contextful fire recorded (TransitionRecord.captured). No value crosses, so
// neither module drags the other into a consumer's bundle.
import type { ActionCapture } from "../contextful/types.js";
export type { BeginWorkOptions, WorkHandle, WorkRow } from "./work.js";

// ---------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------

/** Who initiated a transition. Open beyond user/agent by design. */
export type Principal = "user" | "agent" | "system" | "unknown";

/** What kind of world-initiated motion a stimulus transition records. */
export type StimulusKind =
  "navigation" | "timeout" | "push" | "structure-swap" | "unknown";

/**
 * Why a transition exists.
 * - `fired`   — an affordance was fired through the driver (guard-checked).
 * - `stimulus`— the world moved without an offered edge (back button, server
 *               push, session expiry). Recorded, never silent.
 */
export interface Cause {
  kind: "fired" | "stimulus";
  principal: Principal;
  /** Set when kind === 'fired'. */
  affordanceId?: string;
  /**
   * THE AUTHORED SENTENCE FOR THAT ACTION, FROZEN AT THIS MOMENT — the
   * affordance's own `does`, copied off the spec as this row was minted.
   *
   * A NAME IS EVIDENCE CAPTURED AT ITS MOMENT, and this field is that law
   * written down. To look the id up in the spec AS IT STANDS WHEN YOU READ is a
   * different question, and it has a different answer the instant a component
   * unmounts. THE FIELD FAILURE: a compose pane mount-declares `send`, an agent
   * fires it, the pane unmounts; the merged spec drops the id, and the history
   * then calls a genuinely-fired action one that this app does not have.
   *
   * PRESENCE-ONLY, and absence is a fact rather than a gap: this row's action was NOT declared at the moment the row was
   * made — which is exactly what a refused fire of an id the graph never had should say — or it was a press on one row of
   * a list, and only another row has said what it does.
   *
   * IT COMES FROM THE SPEC AND NOWHERE ELSE. Never from a fire's arguments,
   * never from a payload, never from a caller's string: this is the authored
   * channel, and caller text has no way into it.
   */
  does?: string;
  /** Set when kind === 'stimulus'. */
  stimulus?: StimulusKind;
  /**
   * True when the attribution was GUESSED rather than observed: an unattributed delta matched exactly one registered
   * affordance's declared writes, or the app called one contextful function that stands for several actions, and the
   * newest one is named. Honesty marker — never laundered as fact.
   */
  inferred?: boolean;
}

/**
 * WHICH RUNG FILED THIS MOTION under the principal it names. A closed set, one
 * word per way this library can come to associate a transition with an actor —
 * and the reason the set is closed is that three of the ten are guesses and a
 * reader has to be able to tell which.
 *
 * The certainty each one is worth is a TABLE, not a judgement call:
 * `CERTAINTY_OF` in traverse/attribution.ts, total over this union.
 *
 * - `'caller-asserted'`   — a fire came through `fire()` and named its
 *   principal (or a principal-bound port did). This library watched the call;
 *   who was behind it is the caller's word.
 * - `'named-by-report'`   — `updateState({ transitionId })`: the app's own
 *   report named the fire it is about.
 * - `'handler-window'`    — the report arrived from inside that fire's own
 *   handler call. Nothing was matched, so nothing could be mismatched.
 * - `'direct-call'`       — the app called its own wrapped (`contextful`)
 *   function; the library was in the call.
 * - `'declared-stimulus'` — the caller said the world moved (`stimulus` and/or
 *   `principal` on the report).
 * - `'external-report'`   — `observeEffect(transitionId, …)`: the app handed in
 *   a report from a source THIS CLIENT CANNOT SEE and named the fire it closes.
 *   The ASSOCIATION is observed (the id was given, nothing was matched); what
 *   the report SAYS is a claim nobody here watched, and no word in this union
 *   grades that — {@link TransitionRecord.observations} names who said it.
 * - `'sensed-click'`      — an anchor observed a trusted click, or the app called one contextful function that stands
 *   for several actions. Evidence a person acted; WHICH action is inferred (see {@link Cause.inferred}).
 * - `'signature-match'`   — the delta matched exactly one action's declared
 *   writes. A shape, never an identity.
 * - `'queue-order'`       — the oldest pending fire, in arrival order. Order is
 *   not evidence.
 * - `'unknown'`           — nobody named anything and nothing matched. The row
 *   exists because state never moves silently.
 */
export type AttributionBasis =
  | "caller-asserted"
  | "named-by-report"
  | "handler-window"
  | "direct-call"
  | "declared-stimulus"
  | "external-report"
  | "sensed-click"
  | "signature-match"
  | "queue-order"
  | "unknown";

/**
 * How strong the basis is. It grades THE ASSOCIATION between this record and the
 * motion — never an identity, and never a value. See traverse/attribution.ts for
 * the whole of the reasoning; the short version is that `'observed'` means a
 * door that carries identity said so (or the library was in the call),
 * `'inferred'` means the library matched a shape or an order, and `'unknown'`
 * means nobody said and nothing matched.
 */
export type AttributionCertainty = "observed" | "inferred" | "unknown";

/**
 * WHO THIS TRANSITION IS FILED UNDER, HOW IT GOT THERE, AND WHAT THAT IS WORTH.
 *
 * Present on every transition — fires, stimulus rows, sync hops. It is a
 * DISCLOSURE and refuses nothing; the enforcement half is
 * {@link SessionOptions.attributionPolicy}, which an integrator turns on.
 *
 * `principal` is not always `cause.principal`, and the difference is the point.
 * A stimulus nobody attributed records `cause.principal: 'system'` — this
 * library's honest default for a ROW — while this field says `'unknown'`,
 * because nobody claimed it. The record keeps its old bytes (a consumer reading
 * `cause` sees exactly what it always saw); the new field says the true thing.
 */
export interface Attribution {
  /** The principal this motion is filed under. `'unknown'` when nobody claimed it. */
  principal: Principal;
  basis: AttributionBasis;
  certainty: AttributionCertainty;
}

/**
 * Settlement of a transition's declared effect.
 * fire() → 'pending' when the affordance declares writes; the app reports the
 * real state delta via updateState() which settles to 'committed'. Async and
 * optimistic UI reject/rollback/supersede instead of lying in the record.
 */
export type Settlement =
  "pending" | "committed" | "rejected" | "rolled-back" | "superseded";

// ---------------------------------------------------------------------------
// Binding — the ONLY layer that knows how to reach the app's surface
// ---------------------------------------------------------------------------

/** ARIA-first element locator: role + accessible name, never CSS classes. */
export interface ElementLocator {
  role: string;
  name: string;
}

export type Actuation =
  "click" | "type" | "select" | "hover" | "drag" | "press";

/**
 * Activation descriptor. Generalized past "element selector" because keyboard
 * shortcuts have no element and canvas surfaces have no ARIA — those bind via
 * `keychord` and `programmatic` (the component publishes its own affordance).
 * With `url` and `tab` the set covers the four gestures a routed web app
 * actually performs: url | click (element) | tab | programmatic.
 */
export type Binding =
  | { kind: "element"; locator: ElementLocator; actuation?: Actuation }
  | { kind: "keychord"; chord: string }
  | { kind: "programmatic"; provider: string }
  /**
   * A literal address the app's OWN router can be handed (see
   * `SessionOptions.navigate`). `href` must be FULLY literal — a ':param'
   * segment is refused loudly at authoring, because the library never guesses
   * params: an address either exists as bytes or the gesture does not exist.
   */
  | { kind: "url"; href: string }
  /**
   * A tab switch to a sibling node path. Its own gesture, DESCRIPTIVE in v1: it
   * materialises only via a registered handler, and the GESTURE never moves the
   * page cursor — flipping a tab is not, by itself, changing the page you are on.
   * After the app's handler flips tabs, the existing visibility wire
   * (show/setVisible) reports the result; fire() itself never writes the
   * PresenceIndex.
   *
   * What DOES move the cursor is the app declaring `effect.navigatesTo` on the
   * edge, and that is true of every gesture including this one — a graph that
   * models a tab as a page is saying the page changes, and the library takes the
   * declaration rather than second-guessing it by gesture. Such a fire claims its
   * destination ({@link TransitionRecord.arrival}) exactly like a link would.
   */
  | { kind: "tab"; target: string };

// ---------------------------------------------------------------------------
// Effect — a checkable claim, never a truth
// ---------------------------------------------------------------------------

export interface Effect {
  /** State keys this affordance claims to change. Verified at settlement. */
  writes?: string[];
  /**
   * State keys this affordance's OUTCOME DEPENDS ON — the read side of the same
   * declaration, and the half that was missing.
   *
   * An app could always say what a control CHANGES and never what it is ABOUT.
   * Declare it and the row carries it ({@link AvailableEdge.reads}), and an
   * action list knows by it which changes an agent has to have seen before it
   * presses this control.
   *
   * NOT the guard. `guard` keys are the PRECONDITION read set — whether the
   * control is on offer at all — and they are already served as `evidence`.
   * These are the keys whose values the outcome is computed FROM: a "settle the
   * claim" button guarded on `claim.stage` may compute its amount from
   * `order.total`, and it is the second one that nobody could guess.
   *
   * DECLARED, NEVER INFERRED. The library does not read your handler, guess
   * from co-occurrence, or promote a guard key. Which keys matter is meaning,
   * and meaning stays on the app's side of the seam — the same law `writes`
   * lives under. An app that declares nothing here serves rows without it.
   *
   * Key NAMES only. No value crosses on this wire.
   */
  reads?: string[];
  /** Page this affordance claims to move to. Reconciled by sync(). */
  navigatesTo?: string;
}

/**
 * HOW WOULD ANYONE SEE THAT THIS ACTION HAPPENED — the app's own answer,
 * declared once next to the action.
 *
 * Five words, and the split that matters runs between the first two:
 * - `'state-delta'`   — the declared `writes` appear in a reported delta. THIS
 *   IS KEY PRESENCE, NOT VALUE CORRECTNESS: a handler that wrote `orderId:
 *   null` satisfies it exactly as a real order does. Nothing in this library
 *   ever claims more of it, and {@link EffectPolicy} refuses it as a
 *   verification for precisely that reason.
 * - `'postcondition'` — the app declared a {@link VerifyContract}: a real check,
 *   asked once, at settlement.
 * - `'navigation'`    — the effect IS page motion, to the destination the action
 *   declares. Corroborated by a later `sync()` ({@link TransitionRecord.arrival}),
 *   which is corroboration and never causal proof.
 * - `'external'`      — it happens somewhere this client cannot see (a payment
 *   processor, a queue). The app reports completion through
 *   {@link Session.observeEffect}; the library records the reference and invents
 *   nothing.
 * - `'unobservable'`  — the app itself says nobody can tell from here. An honest
 *   answer, and the one a high-effect policy will not accept.
 *
 * DECLARED, NEVER INFERRED — the law `writes` and `reads` live under. The
 * library does not read your handler, watch the DOM, or promote a `writes` list
 * into an answer. An app that declares nothing behaves and serves identically.
 */
export type Observability =
  "state-delta" | "postcondition" | "navigation" | "external" | "unobservable";

/**
 * WHAT A HIGH-EFFECT ACTION MUST BE ABLE TO PROVE before this session will run
 * it. Opt-in, absent by default, and it refuses nothing else.
 *
 * With `highEffectRequiresVerify: true`, a high-effect fire is refused
 * (`EFFECT_NOT_VERIFIABLE`) unless the action declared an
 * {@link Observability} that is actually checkable: a postcondition, a declared
 * navigation, or an external observation the app promises to report. The two it
 * refuses are `'state-delta'` (key presence is not value correctness) and
 * `'unobservable'` (the app said nobody can tell), and an action that declared
 * nothing at all is refused with `needs: 'observability'` — say how, or do not
 * mark it high-effect.
 */
export interface EffectPolicy {
  highEffectRequiresVerify?: boolean;
}

/**
 * WHAT SOMEBODY ELSE SAW — one report about an effect this client cannot
 * observe, handed in through {@link Session.observeEffect}.
 *
 * A RECORD OF A REPORT, NEVER A FACT ABOUT THE WORLD. The library did not watch
 * the payment clear; the app said a source it trusts said so, and that sentence
 * is what is written down — source, status, and a REFERENCE to evidence nobody
 * here ever fetches, dereferences or interprets.
 *
 * APPEND-ONLY. Observations accumulate on the live record in arrival order and
 * are never rewritten; the FIRST one decides the settlement (first settlement
 * wins, traverse/settlement.ts), and a later one is a new record beside the old,
 * exactly as an `arrival: 'observed'` upgrade rides beside its receipt.
 */
export interface ExternalObservation {
  /** WHO reported it, in the app's own words ('stripe-webhook'). App data, capped, never a sentence. */
  source: string;
  /** What they said happened. Two words, because a settlement has two answers. */
  status: "performed" | "refused";
  /**
   * A POINTER at the evidence — a receipt id, a URL, a log key. Recorded
   * verbatim (capped) and never followed: the library cannot check it, so it
   * does not pretend to have.
   */
  evidenceRef?: string;
  /** When this session recorded the report (epoch ms). Never when the effect happened — nobody here knows that. */
  recordedAt: number;
}

/** What {@link Session.observeEffect} takes. `recordedAt` is stamped by the session, not the caller. */
export interface ObserveEffectOptions {
  source: string;
  status: "performed" | "refused";
  evidenceRef?: string;
}

/**
 * What became of one external observation.
 *
 * `settled: false` is not a failure — it means the fire had already come to rest
 * (its receipt stands, never rewritten) and this report was recorded beside it.
 */
export type ObserveEffectResult =
  | { ok: true; transition: TransitionRecord; settled: boolean }
  | {
      ok: false;
      reason: "UNKNOWN_TRANSITION";
      /** The fires still awaiting a settlement — the ids this door can still answer for. */
      awaiting: string[];
    }
  | { ok: false; reason: "NOT_A_FIRE"; transitionId: string }
  | { ok: false; reason: "INVALID_OBSERVATION"; issues: string };

/**
 * ONE OCCURRENCE AT A TIME, OR AS MANY AS THE CALLER MAKES — the declaration
 * behind the `PRIOR_FIRE_PENDING` refusal.
 *
 * `'parallel'` is the default: fire twice, get two occurrences.
 * `'single-flight'` refuses a fire while a prior occurrence in the same scope
 * is UNRESOLVED — and unresolved means exactly one thing: this session is still
 * holding that fire's settlement question open. It clears on real settlement
 * and on nothing else. No timeout expires it (a clock is not evidence), no read
 * clears it, and the caller saying the first one is finished is not the first
 * one finishing.
 *
 * ```ts
 * 'pay-invoice': {
 *   does: 'Pay the invoice', confirm: true, writes: ['invoice.paid'],
 *   concurrency: { mode: 'single-flight', scope: 'payload' },
 * }
 * ```
 */
export interface ConcurrencyPolicy {
  /**
   * `'once'` extends `'single-flight'` past settlement: one EXECUTED occurrence
   * per scope for the life of the session, reopened only by a person acting on
   * the screen (a user-attributed transition after the occurrence's receipt) —
   * and the reopened repeat FIRES, carrying `FireResult.repeated`, rather than
   * being refused. While the first occurrence is still unresolved, `'once'`
   * refuses exactly as `'single-flight'` does (`PRIOR_FIRE_PENDING`); once it
   * settles, the repeat is refused `DUPLICATE_EXECUTION` with the receipt in
   * hand. A REFUSED occurrence never counts — it provably did not execute.
   * See `traverse/once.ts` for the whole of the law.
   */
  mode: "parallel" | "single-flight" | "once";
  /**
   * WHAT COUNTS AS "THE SAME FIRE AGAIN". Default `'action'`.
   *
   * - `'action'` — one occurrence of this control at a time, whatever it carries.
   * - `'instance'` — one per repeats-container card (`FireOptions.instance`), so
   *   cancelling order #57 does not block cancelling #58.
   * - `'payload'` — one per identical input, compared over one canonical
   *   rendering of it. A payload this library cannot render faithfully (a Map, a Date, a cycle, anything past the caps) is treated as
   *   THE SAME as the pending one and refused: on a repeat-suppression boundary
   *   an unprovable difference is not a difference — the same stance
   *   `traverse/same-input.ts` takes, for the same reason.
   */
  scope?: "action" | "instance" | "payload";
}

/**
 * The app's OWN check that an action actually happened — declared once, next to
 * the action, and evaluated at settlement.
 *
 * The library can observe that a handler ran to completion; it cannot observe
 * that a radio got selected or that the button it clicked was live. Reported
 * from the field: a fire returned `effectStatus: 'performed'` while nothing had
 * been selected, and the agent looped — correctly, on what it was told. This is
 * the one line that closes that gap.
 *
 * Two forms, one meaning ("this must hold once the action has settled"):
 * - a serializable `WhereFilter` over projected state — evaluated by the
 *   same evaluator (and the same honesty split) as every guard;
 * - a synchronous predicate handed a DETACHED state snapshot, whose closure may
 *   read whatever the app itself can see, the DOM included.
 *
 * A contract that does not hold turns the settlement's `effectStatus` into
 * 'refused'. A contract that cannot be evaluated — an unknown state key, a
 * predicate that threw — never refuses: a wrong rejection blocks an action the
 * app would have accepted, and the caller has no appeal.
 */
export type VerifyContract =
  WhereFilter | ((state: Record<string, unknown>) => boolean);

/**
 * Why a settlement said 'refused' when the app's own verify contract found
 * nothing had happened. Rides {@link FireSettlement.error} — the same field a
 * thrown handler's error rides, because to a caller both mean "the app did not
 * do the thing", and one branch should read both.
 */
export interface VerifyFailure {
  reason: "VERIFY_FAILED";
  /** An authored constant naming the contract — safe to show a model verbatim. */
  explanation: string;
  /**
   * The conditions that did NOT hold (declarative form only). Absent for a
   * predicate: it answers yes or no and hands over no conditions, so naming one
   * would be a guess about code the library cannot see.
   */
  evidence?: FilterCondition[];
}

// ---------------------------------------------------------------------------
// Authoring definitions (the compiled vocabulary a Session runs on)
// ---------------------------------------------------------------------------

/** Derived when omitted: effect.navigatesTo → 'next', otherwise 'action'. */
export type CanonicalRole =
  "next" | "prev" | "submit" | "cancel" | "back" | "open" | "close" | "action";

export interface PageDef {
  route?: string;
  description?: string;
}

/**
 * A journey in the COMPILED vocabulary, before its id is attached — the shape
 * that lands in {@link NavigationGraphSpec.journeys} as a {@link Journey}.
 *
 * Not to be confused with `JourneyDef` (tree/types.ts), which is the AUTHORING
 * shape: authors write `does`/`when`, the compiler emits `description`/
 * `precondition`. Two vocabularies, two names, one thing — the dual identity
 * this whole layer is built on (navigation in, journey graph out).
 */
export interface JourneySpec {
  /** AUTHORED planner-facing text (same string class as affordance descriptions). */
  description: string;
  /** Affordance ids, in canonical order. v0: linear; step-DAG is roadmap. */
  steps: string[];
  precondition?: WhereFilter;
}

// ---------------------------------------------------------------------------
// Compiled graph (build() output — plain frozen data, worker-transferable)
// ---------------------------------------------------------------------------

export interface Page extends PageDef {
  id: string;
}

/**
 * THE APP'S OWN REASON A CONTROL IS OFF — and WHO can clear it.
 *
 * `enabled: false` says a control is switched off, and the authored refusal
 * beside it says out loud that nothing here knows why. That silence is correct
 * — the library must never invent a cause — but it is silence the app itself
 * could have filled: the component that greys the button usually knows exactly
 * what it is waiting for. This is the wire for saying it, in the app's own
 * words, as DATA.
 *
 * `clearedBy` is the half a reader cannot infer from any sentence, and it is
 * the half that decides the next move. Three words, and each one is a different
 * turn:
 *
 * - `'app'` — the app clears it. The agent WAITS; there is nothing to relay.
 * - `'user'` — a person clears it. The agent INTERRUPTS the human, which is the
 *   one move worth a turn here and the one it will not make from a sentence
 *   alone.
 * - `'invalid'` — something is wrong with what was supplied. The agent REPORTS
 *   a validation problem rather than waiting for a state that is not coming.
 *
 * SAME TRUST TIER AS `does`: a registration-site source-code literal, carried
 * as data and never spliced into an authored sentence. The refusal's own words
 * are unchanged — this rides BESIDE them.
 */
export interface BlockedBecause {
  /** Registration-site app text — the same string class, and the same trust tier, as `does`. */
  says: string;
  /** Who clears it: 'app' → the agent waits; 'user' → interrupt the person; 'invalid' → report a validation problem. */
  clearedBy: "app" | "user" | "invalid";
}

/**
 * A DECISION THAT BELONGS TO A PERSON — declared once, on the control they
 * answer through.
 *
 * `confirm: true` answers one question: may the agent ACT — a person's yes lets
 * one press through. This answers a different one. Some choices are the person's
 * to MAKE: which plan, which shipping speed, whether to sell at all. The agent's
 * correct move there is to present options and stop; the human answers through
 * the app's OWN control, and the flow moves because the world moved.
 *
 * The library had no word for that, so a model met a choice control like any
 * other and fired it — or, told not to in prose, invented its own vocabulary for
 * the pause. Every near word this library already had describes something the
 * SYSTEM holds: a question, a gate, a greyed button. Here the system holds
 * nothing. There is no question and no refusal; the flow is simply in a person's
 * hands, and the standing word for that is `'with-the-human'`.
 *
 * ```ts
 * 'choose-shipping-speed': {
 *   does: 'Choose a shipping speed',
 *   writes: ['checkout.shipping'],
 *   humanDecides: {
 *     about: 'which shipping speed',                 // app data — rides data fields only
 *     doneWhen: { 'checkout.shipping': { ne: '' } }, // the app's own "it has been decided"
 *   },
 * }
 * ```
 *
 * DISCLOSURE, NOT ENFORCEMENT. Declaring it refuses nothing: an agent fire of
 * such a control still succeeds, records principal `'agent'`, and the decisions
 * book then says `madeBy: 'agent'` — the app and the person can SEE that the
 * agent made a decision it was told to leave alone. No refusal word is minted
 * for it, here or anywhere, because enforcement would grow
 * {@link FireResult}'s reasons and {@link GapRecord}'s, which grow only in
 * lockstep.
 *
 * IT IS NOT A YES. A person who has decided has not said yes to a press of the
 * agent, and a yes to a press decides nothing. One control may carry BOTH
 * declarations: `confirm: true` and `humanDecides` are independent facts, and
 * both are served.
 */
export interface HumanDecides {
  /**
   * The app's own words for WHAT is being decided ('which shipping speed').
   *
   * DATA, AND ONLY DATA. It rides a structured field — on the
   * {@link DecisionStatus} rows — and never enters an authored sentence, exactly
   * as a `busy` label and a {@link WorkRow.label} do not. The authored `does`
   * already names the control in the planner-facing string class; this exists for
   * the app's own domain phrasing.
   *
   * Capped at 200 characters and refused LOUDLY at build when over — the same
   * cap every app string that crosses under, and a build-time refusal is kinder
   * than silent truncation for a string the author can fix once.
   */
  about?: string;
  /**
   * The app's own "it has been decided", as a plain serializable `WhereFilter`
   * over projected state — evaluated by the same evaluator, and under the same
   * honesty split, as every guard.
   *
   * DELIBERATELY NOT A PREDICATE: a condition can prove a state, and only the
   * app's own filter grammar keeps the declaration exportable, explainable and
   * composable.
   *
   * OMITTING IT IS LEGAL and says something exact — ownership is declared while
   * the app gave the library no way to know when the decision lands, so
   * {@link DecisionStatus.made} is `'unknown'` forever. Absence of a condition
   * is absence of knowledge, never a verdict. `doneWhen: {}` is a different
   * thing and is refused at build: footprint's evaluator never matches an empty
   * filter, so it could never hold.
   *
   * Its keys join `NavigationGraph.requiredStateKeys()` — a projector that never
   * seeds them leaves `made` at `'unknown'` forever, which is honest and
   * degraded.
   */
  doneWhen?: WhereFilter;
}

/**
 * A KIND OF ACTOR a policy may name — deliberately NOT {@link Principal}.
 *
 * A record files an act: `'user'` is how a person's fire is FILED. A policy
 * names who may act: `'human'` is the actor. Two questions, two vocabularies,
 * one bridge (`actorKindOf`, traverse/principal-policy.ts) — and writing
 * `mayInvoke: ['user']` is refused LOUDLY at the authoring door rather than
 * silently locking a person out of their own control.
 *
 * `'unknown'` is not a kind, because you cannot grant a permission to nobody. A
 * fire whose principal this library never learned is refused by any declared
 * list, which is the fail-closed direction.
 */
export type ActorKind = "human" | "agent" | "system";

/**
 * WHO MAY PERFORM THIS ACTION, WHOSE CHOICE IT IS, AND WHETHER A PERSON'S YES IS
 * NEEDED — three separate facts that this library refuses to fold into one word.
 *
 * `humanDecides` stays what it is: disclosure, never enforcement, the app's
 * statement that a CHOICE belongs to a person. This is the enforceable
 * neighbour, and it exists because disclosure alone has a measured ceiling — in
 * 20 of 33 residual-harm rows of a preregistered campaign the decisive warning
 * was on the exact control at the exact turn and the model fired anyway.
 *
 * WHAT COUNTS WHEN. `requiresHumanApproval` counts in every session, exactly as
 * `confirm: true` does. `mayInvoke` is disclosure until
 * {@link SessionOptions.enforcePrincipalPolicy} is on, and an integrator owns
 * that switch. `decisionOwner` is never enforced.
 *
 * ```ts
 * 'transfer-funds': {
 *   does: 'Transfer the balance',
 *   confirm: true,
 *   principalPolicy: {
 *     mayInvoke: ['human'],          // the agent may never perform it
 *     decisionOwner: 'human',        // …and the choice is theirs too (disclosure)
 *     requiresHumanApproval: true,   // …and an agent needs a person's yes, whoever `mayInvoke` names
 *   },
 * }
 * ```
 */
export interface PrincipalPolicy {
  /**
   * ACTOR IDENTITY — the kinds that may invoke this action. The ONE half
   * enforcement gates: a fire from any other principal is refused
   * `PRINCIPAL_NOT_ALLOWED`, naming the kinds required.
   *
   * Omitted means the app said nothing, never "everyone" as a decision — the
   * refusal only exists where a list does. `[]` is refused at authoring: an
   * action nobody may ever perform is an action not to declare.
   */
  mayInvoke?: readonly ActorKind[];
  /**
   * DECISION OWNERSHIP — whose call the choice is. DISCLOSURE, and enforcement
   * never reads it: an owner is not a permission, and making "this is the
   * customer's choice" silently mean "the agent is forbidden" would be a refusal
   * nobody wrote. An app that wants ownership enforced says `mayInvoke: ['human']`
   * and means it.
   *
   * `'either'` is a real answer, not a shrug: the app looked and says both may.
   */
  decisionOwner?: "human" | "agent" | "either";
  /**
   * CONSENT — an agent needs a person's yes for this action, whether or not it is
   * marked `confirm`. The same rule, and the same refusal: `APPROVAL_REQUIRED`.
   */
  requiresHumanApproval?: boolean;
}

export interface Affordance {
  id: string;
  on: string[];
  description: string;
  /**
   * Optional since D18: a spine tool may exist with only its description
   * (plannable/tour-able) and gain a binding or handler at mount time.
   * The v1 fluent builder still requires it at authoring.
   */
  binding?: Binding;
  guard?: WhereFilter;
  effect?: Effect;
  schema?: unknown;
  /**
   * True when the author declared `'none'`: this action takes NO input, and a
   * caller sending one is refused. Compiled as a FLAG with `schema` left
   * undefined — deliberately not a synthetic empty schema: whoever asks this
   * action for a schema hears that it has none.
   */
  noInput?: true;
  /** The app's own post-settlement check that this action really happened. */
  verify?: VerifyContract;
  /**
   * Declarative DISABLEDNESS — distinct from `guard`, which decides whether the
   * edge exists here at all. A failed guard HIDES the edge; a false
   * `enabledWhen` SERVES it carrying `enabled: false` (a greyed button an agent
   * can see) and refuses an execution fire as TOOL_DISABLED. Authored via
   * `ActionDef.enabledWhen`, ideally from the same expression that renders
   * `<button disabled={…}>`. Keys it cannot evaluate never disable anything:
   * the library does not guess a control greyed out.
   */
  enabledWhen?: WhereFilter;
  /**
   * The app's own reason this control is off, compiled from
   * `ActionDef.blockedBecause` at either authoring door. The OBJECT form is
   * owned by the graph (cloned, frozen); the FUNCTION form stays by reference,
   * because it is code — like a validator, and like the value reader `holds`
   * takes — and is called fresh at every row assembly.
   *
   * Served ONLY while the row is `enabled: false` (see
   * {@link AvailableEdge.blockedBecause}). Declaring it changes nothing about a
   * live control.
   */
  blockedBecause?: BlockedBecause | (() => BlockedBecause | undefined);
  /**
   * The app's declaration that this control's DECISION belongs to a person,
   * compiled verbatim from `ActionDef.humanDecides` at either authoring door.
   * See {@link HumanDecides}. Absent means no ownership was declared — never
   * "the agent's to make", which the library cannot know.
   */
  humanDecides?: HumanDecides;
  /**
   * The app's declaration about WHO may perform this and whose choice it is,
   * compiled verbatim from `ActionDef.principalPolicy` at either authoring door.
   * See {@link PrincipalPolicy}. Absent means nothing was declared — never
   * "anyone may", which the library cannot know.
   */
  principalPolicy?: PrincipalPolicy;
  /**
   * How this action's effect can be SEEN, compiled verbatim from
   * `ActionDef.observability` at either authoring door. See
   * {@link Observability}. Absent means the app did not say — and under
   * {@link EffectPolicy} that absence is what a high-effect fire is refused for.
   */
  observability?: Observability;
  /**
   * Whether a second fire may overlap an unresolved first, compiled verbatim
   * from `ActionDef.concurrency`. Absent means `'parallel'`.
   * See {@link ConcurrencyPolicy}.
   */
  concurrency?: ConcurrencyPolicy;
  highEffect: boolean;
  role: CanonicalRole;
  /**
   * Where the planner-facing description came from. Both classes are
   * developer-AUTHORED source-code literals (the firewall holds either way);
   * the marker keeps the origin auditable. Default 'declared'.
   */
  descriptionSource?: "declared" | "registration";
}

/**
 * How much evidence backs "this node is active" for a served edge (D18).
 * 'synced'     — the router confirmed this page (page-level tools).
 * 'assumed'    — declared subtree of the routed page, nothing registered there.
 * 'registered' — a live mount handle exists on the node.
 * 'shown'      — an explicit visibility signal says it is visible.
 * 'hidden'     — an explicit visibility signal says it is NOT visible.
 */
export type ActivationLevel =
  "synced" | "assumed" | "registered" | "shown" | "hidden";

/** One compiled journey: {@link JourneySpec} with the id it is filed under. */
export interface Journey extends JourneySpec {
  id: string;
}

export interface NavigationGraphSpec {
  id: string;
  description?: string;
  pages: Record<string, Page>;
  affordances: Record<string, Affordance>;
  /** The compiled journeys, by id — the same word the definition declares them under. */
  journeys: Record<string, Journey>;
}

// ---------------------------------------------------------------------------
// Traversal (session) types
// ---------------------------------------------------------------------------

/**
 * WHICH FIELDS TO HIDE INSIDE THE DATA A TRANSITION CARRIES — the redaction
 * `redactedKeys` never did.
 *
 * `redactedKeys` governs state keys and never governed a payload. These govern
 * the values that ride the record: a fire's payload and a handler's return. Dot
 * paths, exactly footprintjs's `RedactionPolicy.fields` grammar
 * (`'payment.token'`), and a named field that is present is replaced by the
 * literal `'[REDACTED]'` — a marker, never a drop, so a reader can tell hidden
 * from empty.
 *
 * OPT-IN, AND YOU AIM IT. Two lists rather than one, because the two channels
 * have opposite duties. `produced` is data the app hands back and no human
 * decision rests on it. `payload` is what a person says yes to, and a field
 * hidden there is hidden in the question that the person reads too. Naming a
 * field must therefore be a separate, deliberate act per channel; one list would
 * let "hide the token the API returned" quietly blank the amount in somebody's
 * question.
 *
 * THE AUDIENCES ARE NOT SEPARABLE HERE, said plainly. An action list gets ONE
 * question, whoever reads it, so there is no per-audience redaction to offer:
 * redact a field and it is gone for the model, for the person who is asked, and
 * for every export alike. An app that puts the question before the person itself
 * can still show it there: the list hands it the real input beside the text.
 *
 * WHAT STAYS UNREDACTED, ON PURPOSE: what runs. The app's function gets the real
 * values, and so do the rules of the session. A yes is bound to a copy of the
 * real input that nobody outside can reach, and that very copy is what runs, so
 * hiding a field can never let another value through.
 */
export interface RedactedFields {
  /**
   * Paths inside the value a fire CARRIES. Governs every rendering of it at once
   * — `TransitionRecord.payload`, the question that an action list asks a person,
   * and {@link AvailableEdge.holds}, which is that same value one turn EARLY —
   * because a field hidden from the log that still stands in the question (or on
   * the action row the model reads before it fires) is not hidden.
   */
  payload?: string[];
  /**
   * Paths inside the value a handler RETURNS
   * ({@link TransitionRecord.produced}): the act → get-data-back channel, which
   * reaches the model through `producedFor()`, the settlement, and any export.
   * `captureProduced: false` remains the switch for "capture none of it".
   */
  produced?: string[];
}

export interface SessionOptions {
  /** Starting page id. */
  node: string;
  /** Initial projected state (the lean snapshot guards read — not the whole app). */
  state?: Record<string, unknown>;
  /**
   * Whether this session receives updateState() reports (a router/store tap).
   * Default: true when `state` was provided, false otherwise. Without a tap,
   * declared-writes fires settle on handler completion (or immediately when
   * nothing executes) with effectVerified 'unobservable' — instead of staying
   * pending forever (the D18 rung-killer fix).
   */
  stateTap?: boolean;
  /** Keys stored as 'REDACTED' in the commit log while live state keeps raw values. */
  redactedKeys?: string[];
  /**
   * Fields to hide INSIDE the data a transition carries — a fire's payload, a
   * handler's return. The sibling of `redactedKeys` (which governs state keys and
   * never touched a payload), aimed per channel and opt-in: absent, nothing
   * changes. See {@link RedactedFields}.
   */
  redactedFields?: RedactedFields;
  /** Commit-log value encoding (footprintjs dial). Default 'delta'. */
  commitValues?: "full" | "delta";
  /** Dev-warning sink (StrictMode re-registrations, handler errors). Default console.warn. */
  onWarn?: (message: string) => void;
  /**
   * Capture each handler's RETURN value onto its transition (sanitized+capped)
   * as the "act → get data back" channel — TransitionRecord.produced. Default
   * true. Set false to opt a session out entirely (handlers whose returns are
   * internal and should never reach the agent).
   */
  captureProduced?: boolean;
  /**
   * Let AGENT fires of declared-but-unbound tools proceed as honest no-ops
   * (executed: false, materialized: false on the result) instead of the
   * default NOT_MATERIALIZED rejection. For guide/tour/plan flows — the
   * Phase-0 rung walking the graph without touching the app. Navigation
   * claims still move the cursor (that is the tour); re-sync() before
   * trusting position. Default false (fail-closed).
   */
  allowUnmaterializedFires?: boolean;
  /**
   * The caller's OWN router navigation (e.g. `(href) => router.push(href)`).
   * PRESENCE of this option is the opt-in: with it, an edge whose gesture
   * yields a literal href — an explicit `url` binding, else the fully-literal
   * route of the page it claims to navigate to — materialises through this
   * function, so a pure URL navigation needs no fake do-nothing
   * handler to get past NOT_MATERIALIZED. Registered handlers still win, and
   * the synthesized navigation rides the SAME invocation machinery: resolve →
   * effectStatus 'performed'; throw → 'refused' with the honest rollback.
   * Without this option such an edge stays NOT_MATERIALIZED: fail-closed.
   */
  navigate?: (href: string) => void | Promise<void>;
  /**
   * HOW HARD THIS SESSION IS ALLOWED TO GUESS when a state report does not say
   * which fire it is about. Default `'default'` — today's ladder, byte for byte.
   *
   * `'strict'` turns off the two rungs that are guesses:
   * - FIFO (`'queue-order'`) is never used. Arrival order is not evidence.
   * - a signature match must be UNAMBIGUOUS — nothing else pending may even
   *   partly explain the delta (traverse/attribution.ts, THE SIGNATURE RULE).
   *
   * An unplaceable delta is then recorded as an `'unknown'` stimulus and the
   * fire STAYS PENDING rather than being falsely closed. That is the trade, and
   * it is the whole reason this is opt-in: a fire that never gets its report
   * waits forever, visibly ({@link Session.pending},
   * {@link Session.awaitingSettlement}), instead of quietly borrowing somebody
   * else's report. Apps whose taps pass `transitionId` lose nothing at all.
   *
   * The STAMP is not affected by this option: every transition carries its
   * {@link Attribution} in both modes, because disclosure is never a policy.
   */
  attributionPolicy?: AttributionPolicy;
  /**
   * ENFORCE `mayInvoke`, as actions declare it in {@link PrincipalPolicy}. Off by
   * default, and with it off that list is disclosure exactly as `humanDecides`
   * is. On, a fire from a principal outside of it is refused
   * (`PRINCIPAL_NOT_ALLOWED`, naming the kinds required).
   *
   * The rest of a policy does not go by this switch. `requiresHumanApproval`
   * counts in every session. `decisionOwner` is NEVER enforced: an owner is not a
   * permission; an app that wants the agent kept out says `mayInvoke: ['human']`.
   */
  enforcePrincipalPolicy?: boolean;
  /**
   * REQUIRE THAT A HIGH-EFFECT ACTION CAN BE CHECKED. Off by default. See
   * {@link EffectPolicy} — and note the thing it deliberately does not do:
   * `'state-delta'` does not satisfy it, because key presence is not value
   * correctness.
   */
  effectPolicy?: EffectPolicy;
  /**
   * The clock for the times that the session itself writes down (epoch ms): when
   * work began and ended, when a report from outside came in. Defaults to
   * `Date.now`. Inject one to hold it still in a test — the same option name and
   * default the tree layer uses for its grace timers (traverse/nav-session.ts), so
   * the two never disagree.
   */
  now?: () => number;
}

/**
 * How hard {@link Session.updateState} may guess. See
 * {@link SessionOptions.attributionPolicy} — `'default'` is today's ladder,
 * `'strict'` refuses the two rungs that are guesses.
 */
export type AttributionPolicy = "default" | "strict";

// ---------------------------------------------------------------------------
// Events — a PASSIVE observer surface (the footprintjs recorder category, at
// the session's grain). Listeners are notified after the fact; they never
// change what the session does, and a throwing listener is isolated (caught +
// warned), never aborting the session. This is telemetry/reaction, NOT logic.
// ---------------------------------------------------------------------------

export interface SessionEvents {
  /**
   * A new, newly-settled, or newly-corroborated occurrence (a snapshot of the
   * record). The third case is {@link TransitionRecord.arrival} turning
   * 'observed': the record did not change otherwise and the version did not
   * move, so a consumer counting events per fire sees one more for a fire whose
   * edge declares `navigatesTo`.
   */
  transition: TransitionRecord;
  /** A committed state delta landed (the `state` version moved). */
  state: { version: number; stateVersion: number };
  /** What is on offer changed — a mount or an enable flip — or a journey frame opened or closed. */
  structure: { version: number; structureVersion: number };
  /** A new unmet-demand row was recorded (a deep copy). */
  gap: GapRecord;
}

export type SessionEventName = keyof SessionEvents;

/**
 * The handle returned by registerActions — the group's IDENTITY. You never
 * name a group with a string (two components would collide and you'd have to
 * invent unique names); registration hands you this handle and you act through
 * it. `id` is a generated opaque token, exposed only for telemetry/warnings.
 */
export interface ActionGroup {
  /** Generated identity of this registration (for telemetry/debug — not caller-supplied). */
  readonly id: string;
  /** The node path this group is registered on (tree API); undefined for the flat API. */
  readonly node?: string;
  /** Grey out / re-enable one action in this group (a disabled button). */
  setEnabled(actionId: string, enabled: boolean): void;
  /**
   * Say that one action in this group is WORKING RIGHT NOW, in your own words —
   * or hand `undefined` to stop saying it. See {@link AvailableEdge.busy}: the
   * label is yours, presence is the whole claim, and there is no boolean form.
   *
   * Required, exactly like `setEnabled` beside it: this handle is MINTED by the
   * library and never implemented by a consumer, so every handle in existence
   * can say the third state rather than some of them.
   */
  setBusy(actionId: string, busy: string | undefined): void;
  /** Remove this group's registrations (call on unmount). Idempotent. */
  unregister(): void;
}

/** The handle returned by registerAction — a single-action ActionGroup. */
export interface ActionHandle {
  readonly id: string;
  readonly node?: string;
  readonly actionId: string;
  /** Grey out / re-enable this action. */
  setEnabled(enabled: boolean): void;
  /** Say this action is working right now, in your own words — `undefined` stops saying it. */
  setBusy(busy: string | undefined): void;
  unregister(): void;
}

/**
 * One occurrence: a row in the interaction log. SETTLED (and stimulus/sync)
 * transitions join 1:1 to a CommitBundle by `id`; pending and
 * rejected/rolled-back rows exist only here — that asymmetry is deliberate
 * (a rejected effect never touched state, so it has no commit).
 */
export interface TransitionRecord {
  /** runtimeStageId — the join key into the footprintjs commit log. */
  id: string;
  cause: Cause;
  /**
   * WHICH RUNG FILED THIS ROW, AND WHAT THAT IS WORTH — on every transition, of
   * every kind, always. See {@link Attribution}.
   *
   * Not part of `cause`, deliberately: `cause` says WHAT this row is (a fire, a
   * stimulus). This says how the library came to believe it, which is a
   * different question with a different answer — and on a stimulus nobody
   * attributed the two honestly disagree (`cause.principal: 'system'`,
   * `attribution.principal: 'unknown'`).
   */
  attribution: Attribution;
  /**
   * WHAT SOMEBODY ELSE SAW about this fire's effect — every
   * {@link Session.observeEffect} report, in arrival order, appended and never
   * rewritten. Absent until one arrives; a fire nobody reported on has no key,
   * which is the honest shape of "nothing was said".
   *
   * The FIRST report decides the settlement; later ones ride the live record
   * beside a receipt that is never rewritten (the `arrival: 'observed'`
   * precedent). Nothing here is proof the effect happened — it is proof a source
   * the app named reported that it did.
   */
  observations?: ExternalObservation[];
  /** Epoch milliseconds when the transition was created. */
  timestamp: number;
  payload?: unknown;
  /**
   * The repeats-container card this fire named (`FireOptions.instance`), when
   * it named one. Recorded because a receipt that says WHAT was pressed but
   * not WHICH ROW cannot answer "did we already cancel order #57?" — the
   * blindness the duplicate-execution corpus row turned on. Absent on a fire that named no card, on every non-fire row,
   * and where nobody can say which card it was: the app called one contextful function that stands for several.
   */
  instance?: string;
  outcome: Settlement;
  /**
   * Present (true) while the app does not know whether this fire happened: its
   * handler returned `{ ok: 'unknown' }` because it lost contact after sending
   * the work. `outcome` reads `'pending'` for as long (`'superseded'` once the app
   * stops tracking it), and the fire's receipt reads `'unobservable'`. It goes
   * away when the app answers, naming the fire, through `updateState`, `reject` or
   * `observeEffect`. It is not a failure, and never a reason to fire again.
   */
  outcomeUnknown?: true;
  /**
   * Whether every DECLARED write key was present in the settled delta.
   * 'unobservable' when the affordance declared no writes. This checks key
   * presence only — not values, extra writes, or navigation claims.
   */
  effectVerified?: boolean | "unobservable";
  /** Guard evidence captured at fire time (why this edge was passable). */
  evidence?: FilterCondition[];
  fromNode: string;
  toNode?: string;
  /**
   * True when toNode came from the affordance's declared navigatesTo — a
   * CLAIM about the app, not an observation. sync() records observations.
   */
  toNodeClaimed?: boolean;
  /**
   * WHERE THE CLAIM AND THE OBSERVATION MEET — present only on a fire whose edge
   * declared `effect.navigatesTo`, whichever gesture carries it, and absent
   * everywhere else.
   *
   * Exactly two values, ever:
   * - `'claimed'` — stamped when the navigation claim is written, beside
   *   `toNodeClaimed`. It means the app SAID this action navigates and nothing
   *   has observed the app arrive. A fire under
   *   {@link SessionOptions.allowUnmaterializedFires} that nothing executed says
   *   this and can never say more: there is no action for an observation to
   *   corroborate, and the record's `materialized: false` is the other half.
   * - `'observed'` — a later {@link Session.sync} landed on the page this fire
   *   claimed. It means A MATCHING OBSERVATION LANDED. It is corroboration, not
   *   causal proof: the sync row that produced it still carries
   *   `unverifiedEdge: true`, because the cursor moved without passing a guard
   *   and nothing here can see the app's router.
   *
   * WHAT IT NEVER SAYS. There is no third value for "did not arrive": a sync
   * somewhere else, or no sync at all, leaves `'claimed'` standing forever. A
   * later legitimate hop and a failed navigation are indistinguishable from
   * here, a session with no sync channel observes nothing by construction, and a
   * clock is not evidence — so silence is the honest answer and the field simply
   * stops moving. `toNodeClaimed` is never retroactively flipped, and the
   * settlement receipt taken at rest is never rewritten (the upgrade lands on the
   * live record and rides ALONGSIDE the receipt — see docs/design/answer-grammar.md).
   */
  arrival?: "claimed" | "observed";
  /**
   * True on sync()-recorded hops: the cursor moved without passing any guard.
   * Backward slices must treat the hop as inferred, not authorized.
   */
  unverifiedEdge?: boolean;
  /**
   * Guard keys that could NOT be evaluated at fire time because the session's
   * state view never contained them (L0/L1 — no state tap for those keys).
   * The fire proceeded — the app remains the enforcer — but the record says
   * honestly which conditions were taken on faith (D18 rung-killer fix).
   */
  guardUnevaluated?: string[];
  /**
   * Data the fired handler RETURNED (search results, a looked-up record) —
   * sanitized + capped. This is the "act → get data back" channel: an action
   * that produces something the agent needs to pick from (a list of ids to
   * open next) hands it back here. It rides the DATA channel, so untrusted
   * content (user-generated names) is safe — it is never planner instructions.
   * Populated once the handler resolves (await the settlement to read it).
   */
  produced?: unknown;
  /** Cursor version when the transition was created. */
  cursorVersion: number;
  /**
   * Present (false) only on an allowed unmaterialized fire (the
   * `allowUnmaterializedFires` tour): the fire invoked NOTHING — nothing was
   * bound to execute it — so every effect on this record is a claim, including
   * any navigation. The same honesty stance as `toNodeClaimed` and
   * `guardUnevaluated`: absence means normal, a stamped false means the
   * library is telling you what it could not do.
   */
  materialized?: false;
  /**
   * THE CONDITIONS THIS ACTION'S OWN VERIFY CONTRACT ALREADY MET, at the moment
   * it fired — fire-time evidence, not a verdict on what the handler did.
   *
   * Matching verify conditions are fire-time evidence, not an action result.
   * When an action's declarative verify contract covers every key it declares
   * it writes and already holds at fire time, the fire settles on its handler
   * path rather than waiting for a state report and answers `alreadyTrue`.
   *
   * ON THE ROW, not only on the result: the earlier check remains recorded even
   * if the handler later writes, fails, or is rolled back. It does not establish
   * that the requested work was unnecessary or that the current conditions still
   * hold. Read the actual outcome, effect verification and error separately.
   *
   * WHY THE VERIFY CONTRACT AND NOT `effect.writes`. `writes` is key names only,
   * by the law stated on it: this library never learns the value an action would
   * set, and it does not read your handler to find out. The declarative
   * {@link VerifyContract} is the one declaration carrying VALUES, so it is the
   * one that can answer. An action declaring `writes` and no declarative verify
   * behaves exactly as it always did — nothing is guessed on its behalf.
   *
   * The conditions are a COPY: the same shapes ride guard evidence elsewhere,
   * and a consumer annotating a row must never rewrite the trace.
   */
  alreadyTrue?: FilterCondition[];
  /**
   * THIS FIRE WAS A KNOWING SECOND OCCURRENCE of a `mode: 'once'` action, let
   * through because a person acted on the screen after the first occurrence's
   * receipt. The same object rides `FireResult.repeated` (see there for the
   * fields' law); on the ROW so the trace shows the repeat was judged
   * legitimate, never that the gate missed it.
   */
  repeated?: {
    priorTransitionId: string;
    personActedSince: { transitionId: string; basis: AttributionBasis };
  };
  /**
   * D21 — THE CAPTURE ENVELOPE, present only on a fire of a `contextful()`
   * action: what was true the moment before it ran, how it came to rest, what
   * went wrong, and what its anchor saw while it was in flight.
   *
   * DATA CHANNEL, ALWAYS. Nothing in here is ever composed into agent-facing
   * prose — not what an action says it does, not why it is refused — which
   * is what makes it safe for it to describe a page the library does not
   * control. And nothing in here carries a value the app did not allowlist: key
   * NAMES and event TYPES are the default, and `include` is the only door out of
   * it (see `ContextfulOptions`).
   *
   * `before` and `after`/`failure` are stamped by the fire itself, so a
   * settlement receipt carries them; `sensed` lands one turn later on the LIVE
   * record, exactly as an `arrival: 'observed'` upgrade does, because a receipt
   * taken at rest is never rewritten.
   */
  captured?: ActionCapture;
}

export interface AvailableEdge {
  affordanceId: string;
  description: string;
  role: CanonicalRole;
  /**
   * A PRIOR FIRE OF THIS CONTROL IS UNRESOLVED AND THIS CONTROL DECLARES
   * `single-flight` — so a fire right now would be refused `PRIOR_FIRE_PENDING`.
   * Presence-only, and absent on every control that declared no
   * {@link ConcurrencyPolicy} (the default).
   *
   * A VERDICT: this session will turn the next one away. It exists so that
   * nobody sends a human to approve an action that is about to be refused,
   * without re-deriving a policy they cannot see.
   *
   * ONLY WHERE THE ROW CAN ANSWER FOR ITSELF: `scope: 'action'`. A narrower scope
   * is decided by the card or the input a FUTURE fire will carry, and one served
   * row stands for every mounted card — so putting a per-card verdict here would
   * name a card nobody asked about (the same limit `busy` states).
   */
  heldByPriorFire?: true;
  /**
   * THIS ACTION ALREADY EXECUTED, THE RECEIPT STANDS, AND THIS CONTROL DECLARES
   * `mode: 'once'` — so a fire right now would be refused `DUPLICATE_EXECUTION`.
   * An attempt whose outcome is unknown counts: it may have executed.
   * Presence-only; it CLEARS when a person acts on the screen (the repeat is
   * then legitimate and fires carrying `repeated`), and it is absent on every
   * control that declared no {@link ConcurrencyPolicy}.
   *
   * The same limits as {@link AvailableEdge.heldByPriorFire}, for the same
   * reasons: a VERDICT this session will enforce, answered only where the
   * declaration's scope is the whole ACTION — a narrower scope is decided by
   * the card or the input a future fire will carry.
   */
  alreadyPerformed?: true;
  /**
   * Present only when the session has live registrations: true = a handler is
   * mounted right now (fireable-with-execution), false = declared here but
   * nothing registered it (plannable; firing records but nothing executes —
   * on the current page this doubles as live binding-drift telemetry).
   */
  materialized?: boolean;
  /** Per-condition guard evidence (key/op/threshold/actual) — why it is passable. */
  evidence: FilterCondition[];
  /**
   * Guard keys absent from the session's state view (or holding undefined —
   * a value guard like `ne ''` would match undefined, so an unset value is
   * unevaluable, not passable) — the edge is served anyway, WITH this
   * marker, instead of being silently hidden (D18 fix).
   */
  guardUnevaluated?: string[];
  /**
   * The LIVE validator, exactly as authored — an in-process convenience, and
   * the reason `expects` exists beside it. Absent when nothing was declared.
   */
  schema?: unknown;
  /**
   * What a caller must SEND, wire-shaped: zod normalized, a plain JSON Schema
   * detached, a non-serializable validator named in one authored sentence, and
   * the literal `'none'` for an action that takes no input. Absent means the
   * library does not know the shape — never "send nothing".
   *
   * One derivation, shared with the action list, so nobody has to re-derive
   * library law (which kinds serialize, which decline) by hand. This row carries
   * BOTH the live validator and the wire contract; an agent is given only the wire
   * contract. A live validator never crosses the wire — that is the firewall.
   *
   * Shared and deep-frozen: one rendered contract reaches every caller, the
   * same stance `binding` takes above.
   */
  expects?: unknown;
  highEffect: boolean;
  /**
   * The page this edge CLAIMS it will move you to (from `effect.navigatesTo`),
   * BEFORE anything is fired. Absent when the app declared none — never a
   * guessed destination.
   *
   * A CLAIM about the app's handler. It says that this edge's success evidence is
   * PAGE MOTION rather than an element surviving: a navigation declares no writes,
   * so "nothing changed here" is what success looks like from the element's side.
   */
  navigatesTo?: string;
  /**
   * The state keys this edge CLAIMS its outcome depends on (from
   * `effect.reads`), BEFORE anything is fired — the read side of the same
   * declaration `navigatesTo` and `writes` are the other two thirds of.
   *
   * The row is the whole of what `available()` tells a caller about an edge: this
   * list intersected with the keys committed since the caller last looked says
   * which controls the change was about. Absent when the app declared none, and
   * never inferred from a guard, a handler or a write.
   */
  reads?: string[];
  /**
   * The state keys this edge CLAIMS it will change (from `effect.writes`),
   * BEFORE anything is fired — the third of the three.
   *
   * Here for the same reason `reads` is, and for a fact that `reads` cannot give:
   * *someone has written what you are about to write, since you last looked*. A
   * control that overwrites a key correctly declares no `reads` of it, and it is
   * the control whose repeat does the most damage.
   *
   * A COPY, never the frozen spec array, and absent when the app declared none.
   */
  writes?: string[];
  binding?: Binding;
  /** See Affordance.descriptionSource. */
  descriptionSource?: "declared" | "registration";
  // --- D18 tree stamps (NavSession only) ---------------------------------
  /** Owning node path in the navigation tree (e.g. 'catalog.filter-rail'). */
  node?: string;
  /** Evidence level behind "this node is active" (see ActivationLevel). */
  activation?: ActivationLevel;
  /**
   * 'unknown' when several exclusive-tab siblings are mounted and no
   * visibility wire exists — a flagged union, never a guessed winner.
   */
  presence?: "unknown";
  /**
   * False when the app says the control is currently DISABLED (a grey button:
   * on screen, not clickable). Served honestly with the marker — like a human
   * seeing it — and firing it is a typed TOOL_DISABLED rejection.
   *
   * FOUR wires land here, so an app can say it wherever it already knows it:
   * `enabled:` at registration, `handle.setEnabled(…)`, a live store's
   * `LiveAction.enabled`, and the declarative `ActionDef.enabledWhen`.
   */
  enabled?: boolean;
  /**
   * WHY THE APP SAYS IT IS OFF, and who clears it — the app's own sentence
   * beside the state, present ONLY while this row carries `enabled: false`.
   *
   * PRESENCE-ONLY, AND ONLY WHILE BLOCKED. A live control carries no blocked
   * sentence, however the app declared one: the question does not arise, and
   * answering it anyway would leave a reader with a reason for a door that is
   * open. An app that declares nothing serves rows without it.
   *
   * DATA, NOT A SENTENCE OF OURS. `says` is the app's runtime-adjacent text and
   * it never enters an authored `why` — the refusal's own words are unchanged
   * and still forbid inventing a cause; this rides beside them. `clearedBy`
   * reaches the reader verbatim, because it is the half that decides the next
   * move: wait, interrupt a person, or report a validation problem.
   *
   * READ LATE where the app declared a reader. A function form is called at the
   * moment this row is assembled — never cached — so two reads a turn apart can
   * honestly say two different things. A reader that throws, or answers a shape
   * this library cannot read as a reason, serves NO KEY plus one dev warning:
   * absence, exactly as {@link AvailableEdge.holds} does, and for the same
   * reason — a plausible wrong reason is worse than none.
   */
  blockedBecause?: BlockedBecause;
  /**
   * WHAT THIS CONTROL HOLDS RIGHT NOW — the draft in the box, the option
   * currently selected — read at the moment the row is assembled.
   *
   * A READING, NEVER A BINDING. The fire still reads its own payload at act
   * time: `holds` says what the control had when the row was served, and a human
   * typing between the two makes the row stale by design. So it is a fact about
   * the app's state one turn early, and firing does not send it.
   *
   * TWO WIRES land here, and only where the app already holds the value in a
   * variable: `holds:` at registration ({@link RegisterActionGroupOptions}), and
   * the sensor forwarding a declared control's `value()` getter. The sensor's
   * per-element declaration wins when both exist — most specific, the same
   * declaration-outranks rule the sensor's own two evidence levels follow.
   *
   * ABSENCE IS THE DEFAULT AND IT IS HONEST. No reader declared, a reader that
   * answers `undefined`, a reader that throws, an action whose contract is the
   * author's `'none'`, a row standing for many rows of a repeats container: each
   * one serves NO KEY rather than a guess. Nothing is ever read off the DOM —
   * that is the sensor's law (`sensor/payload.ts`), and it holds here for the
   * same reason: a plausible-looking wrong value is the worst thing this library
   * can ship.
   *
   * REDACTED like the payload it will become, through `redactedFields.payload`
   * — what a control holds IS the future fire's payload one turn early, and a
   * field hidden from the log that still rides the row is not hidden. Same dot
   * paths, same `'[REDACTED]'` marker, same honest limit: a path names a field
   * inside a value, so a control holding a bare string is named the same way it
   * is on the record, which is to say it cannot be.
   */
  holds?: unknown;
  /**
   * THE THIRD STATE — the app says this control is WORKING RIGHT NOW, and the
   * value is the app's own label for it ('Saving…', 'Placing your order').
   *
   * A control has three states a person can see and an agent could not: it is
   * clickable, it is switched off, or it is mid-flight — the spinner in the
   * button. Only the first two had a wire, so working looked exactly like broken
   * from here, and the two moves an agent makes about broken (re-fire it, or tell
   * the human it failed) are the two worst moves about working.
   *
   * PRESENCE IS THE WHOLE CLAIM, like every other stamp on this row. A key means
   * the app said so. NO KEY MEANS THE LIBRARY DOES NOT KNOW — never "not busy":
   * an app that never wired this says nothing about any of its controls, and a
   * cheerful `busy: false` on all of them would be a claim about every session
   * that was never asked.
   *
   * A STRING, AND ONLY A STRING. There is deliberately no boolean form: a flag
   * would leave the meaning to whoever renders it, who would then have to author a
   * sentence about a state only the app can describe — which is the exact
   * conflation this field exists to end. The label is the app's word, carried as
   * DATA, and it never enters an authored sentence.
   *
   * THREE WIRES, mirroring `enabled`'s, so an app says it wherever it already
   * knows it: `busy:` at registration, `handle.setBusy(actionId, label)`, and a
   * live store's `LiveAction.busy`. There is deliberately NO declarative
   * `busyWhen` — a condition can prove a state, but it cannot author a label, and
   * a library-written label is a library-written meaning. Nothing is read off the
   * DOM either: no `aria-busy`, no spinner-hunting, the same sensor law `holds`
   * keeps for the same reason.
   *
   * IT DOES NOT GATE THE FIRE. Busy is what the app SAID, not a door the app
   * shut: a control that is busy and not disabled still fires, because the
   * library never invents a gate an app did not declare. An app that means "and
   * do not let anyone press it" already has the wire that says so — disable it,
   * and the fire is refused as `TOOL_DISABLED`.
   *
   * THERE IS NO TIMER ON IT, EVER. Nothing in this library expires a busy label,
   * because a clock is not evidence (docs/design/answer-grammar.md, rule 2): a
   * long wait proves that waiting happened and nothing whatever about the work.
   * A busy that outlives anyone's patience is answered by the row still saying
   * busy and {@link Session.settlementIfKnown} still saying nothing — and that pair
   * is the truth. THE CEILING BELONGS TO THE CALLER: stop waiting whenever you
   * like, and report UNFINISHED. Never done, never failed.
   *
   * CAPPED, NOT REDACTED, and that is a stance rather than an oversight. The
   * label is authored-style app text, so it crosses under the same 200-character
   * law an app's error text crosses under (`traverse/error-text.ts`) — but it is
   * a bare string, and a redaction path names a field INSIDE a value, so there is
   * nothing here for `redactedFields` to name (the same honest limit `holds`
   * already documents above). Write labels a stranger may read: never interpolate
   * a secret, a customer's name, or the payload into one.
   */
  busy?: string;
  /**
   * THE DECISION HERE IS A PERSON'S — the app declared {@link HumanDecides} on
   * this control, and the row says so before anything is reached for.
   *
   * PRESENCE IS THE WHOLE CLAIM, like every other stamp on this row. A key means
   * the app declared ownership; NO KEY means no ownership was declared — never
   * "the agent's to make", which the library cannot know. There is deliberately
   * no `humanDecides: false`.
   *
   * The row does NOT re-serve `doneWhen` (a served row carries verdicts and
   * stamps, not filters — the same reason `enabledWhen` itself never rides here)
   * and does not carry `about`: {@link Session.decisions} does, and an action row
   * stays lean.
   *
   * IT GATES NOTHING, and that has not changed: a fire of this control is not
   * refused, in v1 or after it. The ENFORCEABLE neighbour is a different
   * declaration with a different name — `principalPolicy.mayInvoke`, switched on
   * by {@link SessionOptions.enforcePrincipalPolicy} — precisely so that an app
   * saying "this choice is the customer's" never silently becomes "the agent is
   * forbidden". Two facts, two fields, two words.
   */
  humanDecides?: true;
  /**
   * WHO THE APP SAYS MAY PERFORM THIS — `principalPolicy.mayInvoke`, less the agent
   * where a mounted part does not let it in. Served before anything is reached for.
   *
   * DISCLOSURE ON EVERY SESSION, enforcement only where the integrator turned it
   * on: the row says the same thing either way, because what the app declared is
   * true whether or not this session refuses on it. A caller that reads it and
   * stops has saved itself a refusal; a caller that ignores it meets
   * `PRINCIPAL_NOT_ALLOWED` if enforcement is on, and is recorded acting outside
   * a declared policy if it is not. Presence-only — an app that declares nothing
   * serves the row it always served.
   */
  mayInvoke?: ActorKind[];
  /**
   * WHOSE CHOICE THIS IS, as `principalPolicy.decisionOwner` declared it. Never a
   * permission, in any session: see {@link PrincipalPolicy}. Served beside
   * `mayInvoke` and deliberately not folded into it.
   */
  decisionOwner?: "human" | "agent" | "either";
  /** Live instance keys for a repeats-container tool (runtime DATA, never schema). */
  instances?: string[];
  /**
   * How many keys EXIST in the enumerated set, before the 50-key render cap
   * trimmed `instances`. Present exactly when `instances` is.
   * `instancesTotal > instances.length` is the honest sentence the cap owes:
   * without it, 50 keys of 200 would wear the word that the enumeration doc
   * defines as complete. Fireability is uncapped — this makes the SERVED row
   * say so.
   */
  instancesTotal?: number;
  /**
   * Where `instances` came from: 'selector' = the declared existence source
   * (complete), 'mounted-window' = only what is mounted right now (partial —
   * stated, not silently presented as complete).
   *
   * This coverage is also what the `INSTANCE_UNKNOWN` refusal's `verdict`
   * stands on: absence from a 'selector' set refuses as `'never-existed'`;
   * absence from a window only as `'unsupported'`.
   */
  enumeration?: "selector" | "mounted-window";
}

export interface AvailableSlice {
  version: number;
  node: string;
  edges: AvailableEdge[];
}

export interface AvailableJourney {
  id: string;
  description: string;
  steps: string[];
  preconditionPassed: boolean;
  evidence: FilterCondition[];
  /** Precondition keys absent from the state view — feasibility unknown, said so. */
  preconditionUnevaluable?: string[];
  /** Whether the journey's first step is available right now (on-node + guard). */
  entryAvailable: boolean;
}

export interface Explanation {
  affordanceId: string;
  node: string;
  offeredOnThisNode: boolean;
  guardPassed: boolean;
  available: boolean;
  evidence: FilterCondition[];
  /** Guard keys that could not be evaluated (absent from the state view, or holding undefined). */
  guardUnevaluated?: string[];
}

export type FireOptions = {
  payload?: unknown;
  /** Instance key for a tool on a repeats container (e.g. an order-card id). */
  instance?: string;
} & (
  | {
      /**
       * Who is acting: `'user'` where a person has pressed, `'system'` where a function of yours presses another button. With
       * `'user'` there, an agent could do again what may run only `once`. A caller that the types never reached (plain JS)
       * can leave it out. Then it reads as `'unknown'`, and is held to all that an agent is held to.
       */
      source: Exclude<Principal, "agent">;
      /**
       * Invoke the registered handler (default true when one exists). The DOM
       * sensor passes false: the browser already runs the app's own onClick, so
       * the sensor's fire() is record-only.
       */
      invoke?: boolean;
    }
  /** An agent presses through an action list (`joinActionList`). Here it only reports what it has already done. */
  | { source: "agent"; invoke: false }
);

/**
 * What became of a fire's effect — the INVOCATION axis, deliberately separate
 * from `TransitionRecord.effectVerified` (the STATE axis: were the declared
 * writes actually observed?). The two disagree honestly all the time: a
 * handler can run to completion in a session with no state tap ('performed'
 * with effectVerified 'unobservable'), and a handler can fail AFTER its real
 * state report already landed ('refused' with effectVerified true). Both
 * truths are carried; neither is averaged into the other.
 *
 * - `pending`      — deferred, not yet decided. Only ever seen on the
 *                    synchronous FireResult: fire() returns before the handler
 *                    runs, so at that instant this is the honest answer.
 * - `performed`    — our side ran to completion, or the app's state report
 *                    settled the record.
 * - `refused`      — the handler threw, returned a failure, the app called
 *                    reject(), OR the action's declared `verify` contract found
 *                    that nothing happened. Four routes, one word: to a caller
 *                    they all mean "the app did not do the thing".
 * - `unobservable` — nothing was bound to run, tracking stopped
 *                    ('superseded'), or the app lost contact with its own work
 *                    and said so ({@link TransitionRecord.outcomeUnknown}). The
 *                    library cannot know, so it says so rather than guessing.
 */
export type EffectStatus = "pending" | "performed" | "refused" | "unobservable";

/** The final truth about one fire, delivered once through `FireResult.whenSettled`. */
export interface FireSettlement {
  /** 'pending' is excluded by construction — a final answer is never "not yet". */
  effectStatus: Exclude<EffectStatus, "pending">;
  /** The record's outcome at the moment it came to rest. */
  outcome: Settlement;
  /** A snapshot — never the live record, which may keep moving afterwards. */
  transition: TransitionRecord;
  /**
   * Why it was refused (or why the app lost contact, on an `outcomeUnknown`
   * fire), when a handler failure caused the refusal: the thrown
   * error, or the returned failure's `error` (else the returned object
   * itself) — or a {@link VerifyFailure} when the action's declared verify
   * contract is what refused it. Absent when the app itself declared the
   * refusal via reject() — there is no error object there and inventing one
   * would be a guess.
   */
  error?: unknown;
  /**
   * What the action's declared {@link VerifyContract} said, once the fire came
   * to rest: `true` it held, `false` it did not (and this settlement is
   * 'refused' because of it), `'unevaluable'` the check could not be run —
   * an unknown state key, or a predicate that threw. ABSENT when the action
   * declares no verify at all: silence, never a passing grade.
   *
   * A THIRD axis, and deliberately not folded into either of the other two:
   * `effectStatus` asks whether anyone performed it, `transition.effectVerified`
   * asks whether the declared write KEYS appeared, and this asks whether the
   * app's own condition holds. All three can disagree honestly.
   *
   * NAMED FOR THE DECLARATION THAT PRODUCED IT, not for the bare word
   * "verified" — which is the ambiguity that let two of these three axes share
   * one name on the wire and print opposite values in a single payload
   * (`verified: true` beside "the app was asked whether this happened, and
   * answered no"). A status a reader can attribute to the wrong question is a
   * status this library treats as unreported, so no axis here is called
   * `verified` alone: this one says which contract held.
   */
  verifyHeld?: boolean | "unevaluable";
  /** The handler's return value, sanitized (parity with `Session.producedFor()`). */
  produced?: unknown;
}

/**
 * What became of one fire — the success arm, or one typed refusal.
 *
 * The REFUSAL SET GROWS, and a consumer should be written for that. What never
 * happens is a reason CHANGING meaning: every value keeps exactly what it had,
 * and a new one is always a new fact, never an old one relabelled. So read the
 * reasons you know (`if (!fired.ok && fired.reason === 'GUARD_FAILED') …`) and
 * let the rest fall through as "refused, and here is the word" — an exhaustive
 * `never` check over today's set is the one consumer shape a future reason will
 * stop compiling, and adding the case is the whole fix.
 */
export type FireResult =
  | {
      ok: true;
      transition: TransitionRecord;
      version: number;
      settlement: "settled" | "awaiting-state";
      /**
       * Whether the app's side has run — the truth AT RETURN TIME. The handler
       * is always deferred, so this can never be 'performed' here: a fire with
       * something bound to run returns 'pending', and `whenSettled` carries the
       * answer. `settlement` answers a different question (does a commit bundle
       * exist yet?) — it does not say "the app did it".
       */
      effectStatus: EffectStatus;
      /**
       * Resolves ONCE with what actually happened. NEVER rejects: a refusal
       * arrives as data (`effectStatus: 'refused'`), because most callers drop
       * this result unread and an orphaned rejecting promise would be noise
       * they never opted into.
       */
      whenSettled: Promise<FireSettlement>;
      /** Present (false) only where `allowUnmaterializedFires` let a press of an unbound action through: nothing ran. */
      executed?: false;
      /** Present (false) only there too: nothing is bound. */
      materialized?: false;
      /**
       * THE VERIFY CONDITIONS HELD BEFORE FIRING — this action's own declarative
       * verify conditions that already held when it fired, present
       * only then and absent on every ordinary fire.
       *
       * Matching verify conditions are fire-time evidence, not an action result.
       * When an action's declarative verify contract covers every key it declares
       * it writes and already holds at fire time, the fire settles on its handler
       * path rather than waiting for a state report and answers `alreadyTrue`.
       *
       * The handler is still invoked and may change state, remain pending or
       * fail. This marker establishes none of those results and never says the
       * requested work was unnecessary. See {@link TransitionRecord.alreadyTrue},
       * which carries the same historical array, and `src/traverse/already-true.ts`
       * for the five conditions.
       */
      alreadyTrue?: FilterCondition[];
      /**
       * THIS FIRE IS A KNOWING SECOND OCCURRENCE of a `mode: 'once'` action —
       * present exactly when a settled receipt matched and a person acting on
       * the screen since made the repeat legitimate (see `traverse/once.ts`:
       * report, don't refuse). `personActedSince` carries the motion row and
       * its attribution BASIS, because a person the library sensed and a
       * person a caller asserted are not worth the same — recorded, not
       * verified, here as everywhere.
       */
      repeated?: {
        priorTransitionId: string;
        personActedSince: { transitionId: string; basis: AttributionBasis };
      };
    }
  /** An agent presses through an action list (`joinActionList`), and no list brought this one. So nothing ran, whatever
   *  the action. What an agent has already done is reported with `invoke: false`. */
  | { ok: false; reason: "LIST_REQUIRED"; affordanceId: string }
  | { ok: false; reason: "UNKNOWN_AFFORDANCE"; available: string[] }
  | { ok: false; reason: "NOT_ON_NODE"; node: string }
  | { ok: false; reason: "GUARD_FAILED"; evidence: FilterCondition[] }
  | { ok: false; reason: "PAYLOAD_INVALID"; issues: string }
  // --- D18 tree rejections (NavSession) — all typed, all gap-ledger rows ---
  /** A shown blocking modal masks this tool's node. Close the modal first. */
  | { ok: false; reason: "BLOCKED_BY_OVERLAY"; overlay: string }
  /** The tool's node carries an explicit not-visible signal (hidden tab, closed modal). */
  | { ok: false; reason: "NODE_NOT_VISIBLE"; node: string }
  /** RETRIABLE: the node's mounts have not arrived yet (mid-navigation / deep link). */
  | { ok: false; reason: "STILL_MOUNTING"; node: string }
  /** A repeats-container tool fired with no instance key — the known keys ride along. */
  | {
      ok: false;
      reason: "INSTANCE_REQUIRED";
      instances: string[];
      instancesTotal: number;
    }
  /** The named instance is not in the compared existence set — `verdict` says how strong that absence is. */
  | {
      ok: false;
      reason: "INSTANCE_UNKNOWN";
      instances: string[];
      instancesTotal: number;
      /**
       * WHICH KIND OF WRONG THIS ID IS — the honest strength of "not in the
       * list", decided by the COVERAGE of the list it was compared against
       * (the same source the served row's `enumeration` states):
       *
       * - `'never-existed'` — the compared set came from the app's DECLARED
       *   existence source (`enumeration: 'selector'`), which enumerates
       *   everything that exists right now. An id absent from it does not
       *   exist, and the refusal may say so.
       * - `'unsupported'` — the compared set is only the mounted window
       *   (`enumeration: 'mounted-window'`): what happens to be on screen.
       *   Absence from a window proves nothing about the world past its edge —
       *   the id is not backed by anything served, and that is ALL this
       *   refusal knows. Never relay it as nonexistence: the row the agent
       *   named may be real and simply not mounted.
       *
       * The render cap changes neither verdict: membership always runs against
       * the FULL compared set (instance #51 is real), so `instances` here may
       * be a 50-key slice of `instancesTotal` keys while the verdict stands on
       * all of them — under a capped window, an id past the cap is exactly the
       * case `'unsupported'` protects. And a selector that throws or answers a
       * non-array falls back to the mounted window, so the verdict falls back
       * WITH it: a nonexistence claim must never outlive its evidence.
       */
      verdict: "never-existed" | "unsupported";
    }
  /** RETRIABLE: the control is registered but currently greyed out (disabled). */
  | {
      ok: false;
      reason: "TOOL_DISABLED";
      affordanceId: string;
      /**
       * The `enabledWhen` conjuncts that did NOT hold — the machine proof of this
       * refusal, in the shape `GUARD_FAILED` serves. It exists so a reader can
       * name the FIELD instead of relaying a conclusion it cannot explain.
       *
       * Present only where the app DECLARED a condition. An imperative
       * `setEnabled(false)` names no conditions, so this stays absent rather than
       * inventing one — and it is never a promise: meeting the condition may
       * still leave the control off through a wire that declares no reason.
       */
      evidence?: FilterCondition[];
    }
  /** Declared but nothing is bound: an agent fire would execute NOTHING (register
   *  a tool group, or opt the session into read-only touring via
   *  allowUnmaterializedFires). The app-self-report tier (source 'user'/'system'
   *  or invoke:false) is never gated — that motion really happened. */
  | {
      ok: false;
      reason: "NOT_MATERIALIZED";
      affordanceId: string;
      /**
       * The DECLARED gesture nothing is wired to perform — so the refusal says
       * "this is a click on the checkout button", not "nothing is bound".
       * Absent when the edge declared no binding.
       */
      gesture?: Binding;
    }
  // --- a person's yes -------------------------------------------------------
  /** The app wants a person's yes for this, and none came with the press. Only an
   *  action list can bring one: it asks the person first. Never asked of a press
   *  that a person makes themself (`source: 'user'`). */
  | { ok: false; reason: "APPROVAL_REQUIRED"; affordanceId: string }
  // --- single-flight refusal (opt-in; see ConcurrencyPolicy) ----------------
  /** A prior occurrence of this control has not come to rest, and the action
   *  declares `concurrency: { mode: 'single-flight' }`. It clears on SETTLEMENT
   *  and nothing else — no timeout, no read, and not the caller reporting it
   *  done. `howToSettle` names the doors that can. */
  | {
      ok: false;
      reason: "PRIOR_FIRE_PENDING";
      affordanceId: string;
      /** The fire that is still out there — ask `session.settlementOf(id)` about it. */
      pendingTransitionId: string;
      /** Which scope matched: the action, this card, or this exact input. */
      scope: "action" | "instance" | "payload";
      /** The authored sentence naming every door that can settle it. */
      howToSettle: string;
    }
  // --- once refusal (opt-in; see ConcurrencyPolicy mode 'once') -------------
  /** This action already EXECUTED in this session and declares
   *  `concurrency: { mode: 'once' }`. The receipt survives settlement; only a
   *  person acting on the screen after it reopens the action — and the repeat
   *  then fires carrying `repeated` instead of being refused. A refused first
   *  occurrence never minted a receipt, so a clean retry is never caught here. */
  | {
      ok: false;
      reason: "DUPLICATE_EXECUTION";
      affordanceId: string;
      /** The occurrence already on the record — ask `session.settlementOf(id)`. */
      priorTransitionId: string;
      /** Which scope matched: the action, this card, or this exact input. */
      scope: "action" | "instance" | "payload";
      /** The authored sentence naming the one door that reopens it. */
      howToRepeat: string;
    }
  // --- principal policy (opt-in; see SessionOptions.enforcePrincipalPolicy) --
  /** This principal may not perform this action — the app declared who may, and
   *  this is not one of them. `required` NAMES the kinds, because an agent told
   *  only "no" tries again while an agent told "a human must do this" asks the
   *  person. Never a retry: nothing about the world changes this one. */
  | {
      ok: false;
      reason: "PRINCIPAL_NOT_ALLOWED";
      affordanceId: string;
      required: ActorKind[];
      /** The principal that tried, echoed so one row answers the whole question. */
      attempted: Principal;
    }
  // --- effect policy (opt-in; see SessionOptions.effectPolicy) --------------
  /** This session requires a high-effect action to say how its effect can be
   *  checked, and this one cannot. `needs` says which half is missing:
   *  `'observability'` — nothing was declared; `'postcondition'` — what was
   *  declared is not a check (key presence is not value correctness). Fixed by
   *  the APP, at the keyboard, not by the caller at run time. */
  | {
      ok: false;
      reason: "EFFECT_NOT_VERIFIABLE";
      affordanceId: string;
      needs: "observability" | "postcondition";
      /** What the app did declare, when it declared something. */
      observability?: Observability;
    };

/**
 * A SESSION DOOR WITH THE PRINCIPAL ALREADY ON IT — `session.asHuman()` and
 * `asSystem()`. An agent has none: it presses through an action list.
 *
 * A repeated argument is a forgotten argument: a relay that omits `source` files
 * a press under nobody, and one that copies the wrong line files it under a
 * person. The port says it ONCE, at the boundary where the caller's identity is
 * actually known.
 *
 * IT IS THE SAME ASSERTION, NOT A STRONGER ONE. A port stamps
 * `attribution.basis: 'caller-asserted'` exactly as `fire({ source })` does,
 * because it is the same caller making the same claim with less repetition —
 * recording ergonomics as evidence would be this library laundering convenience
 * into proof.
 */
export interface PrincipalPort {
  /** The actor kind this port speaks as. Read-only — a port never changes principals. */
  readonly as: Exclude<ActorKind, "agent">;
  /** The principal its acts are FILED under ('human' files as 'user'). */
  readonly principal: Principal;
  /** Fire, as this principal. Every other {@link FireOptions} field still applies. */
  fire(affordanceId: string, opts?: Omit<FireOptions, "source">): FireResult;
  /** Report where the app now is, as this principal. */
  sync(observedNode: string, opts?: { stimulus?: StimulusKind }): SyncResult;
  /** Record unmet demand, as this principal. */
  reportGap(opts: Omit<ReportGapOptions, "principal">): GapRecord;
  /**
   * NO `updateState` HERE, and the absence is the design.
   *
   * `UpdateOptions.principal` does not mean "I am reporting this" — it means
   * "THIS MOTION WAS WORLD-INITIATED, attribute it to X", and it is one half of
   * the explicit-stimulus signal that deliberately stops a report from settling
   * a pending fire. A port that helpfully filled it in would turn the most
   * natural call an app makes (`port.updateState({ cart: 1 })`) into a stimulus
   * row that closes nothing, and the fire it was meant to answer would wait
   * forever. Report state through `session.updateState(...)`, where the two
   * meanings stay apart.
   */
  updateState?: never;
}

export interface UpdateOptions {
  /** Settle THIS pending transition (precise attribution — preferred over FIFO). */
  transitionId?: string;
  /**
   * Mark the delta as world-initiated. When set, the delta is NEVER
   * attributed to a pending fired transition — explicit attribution wins.
   */
  stimulus?: StimulusKind;
  principal?: Principal;
}

export type UpdateResult =
  | {
      ok: true;
      attributed: boolean;
      transition: TransitionRecord;
      version: number;
    }
  | { ok: false; reason: "UNCLONEABLE_DELTA"; issues: string }
  | { ok: false; reason: "UNKNOWN_TRANSITION"; pending: string[] };

export type SyncResult =
  | { changed: false; node: string; version: number }
  | {
      changed: true;
      transition: TransitionRecord;
      node: string;
      version: number;
      /**
       * True when the observed node is not an authored page. The cursor
       * follows reality anyway (available() honestly serves zero edges there)
       * — external motion is recorded, never dropped.
       */
      offGraph?: boolean;
    };

/** A fired transition still awaiting its state report. */
export interface PendingInfo {
  id: string;
  affordanceId: string;
  /**
   * What the app said this action does, frozen when the fire was recorded —
   * see {@link Cause.does}. Carried here so a fire still awaiting its report can
   * be NAMED after the component that declared it has gone: the row a reader
   * sees is the one the session minted, not a fresh look at a spec that moved.
   */
  does?: string;
  firedAt: number;
}

// ---------------------------------------------------------------------------
// Gap ledger — unmet demand (what was asked for that nothing could serve)
// ---------------------------------------------------------------------------

export type GapReason =
  | "no-journey-matched"
  | "guard-blocked"
  | "needs-backend-data"
  /** Sensor-health drift: e.g. a registration outside the router-confirmed page persisted past the grace window. */
  | "sensor-drift"
  | "other";

/**
 * One row of unmet demand. Four kinds:
 * - 'fire-rejected'      — an attempted action the session refused (unknown id,
 *   failed guard, wrong page, bad payload). Recorded automatically.
 * - 'reported'           — an ask no available action or journey could serve,
 *   reported explicitly ({@link Session.reportGap}).
 * - 'unmaterialized-fire' — an ALLOWED no-op agent fire: the session runs with
 *   `allowUnmaterializedFires` (a guide/tour flow) and the tool it fired has no
 *   binding, so nothing executed. Nothing was refused and nobody reported it —
 *   it is the binding still to build. Tour rows are the demand backlog for
 *   Phase-1 wiring: cluster them to see which handlers agents keep reaching for.
 * - 'off-graph'          — the app says that it is on a page which the map does
 *   not know ({@link Session.sync}). Nothing is offered there, and no mount can
 *   change that. Recorded once for each such name. Cure: add the page to the
 *   map, or sync() the name that the map has for it.
 *
 * `kind` GROWS, and a consumer should be written for that: the ledger's whole
 * job is recording what nobody could serve — the day the library can see a new
 * shape of that, it says so rather than filing it under an old word. What never
 * happens is a kind CHANGING meaning. So read a row by the kind you know
 * (`if (gap.kind === 'fire-rejected') …`) and let the rest fall through as
 * informational — an exhaustive `never` check over today's four is the one
 * consumer shape a future kind will stop compiling.
 *
 * Rows are deliberately TOKEN-LEAN and structured — the ask plus NAME lists,
 * never descriptions or transcripts — so a consumer's batch triage LLM can
 * cluster thousands of them cheaply to discover which journeys/actions to build
 * next. `request` is runtime data (user text): export it as data, never feed
 * it to a planner as instructions.
 *
 * Triage notes: 'APPROVAL_REQUIRED' is a SECURITY row, not demand: the capability
 * exists and was refused because no person's yes came with the press. Route it to
 * your audit sink, never to a "what to build next" query — a triage model that
 * reads a blocked press as a feature request will propose a way around the yes.
 * 'LIST_REQUIRED' is no demand either: the app has let an agent press past the
 * action list.
 * `availableActions` lists full capability at that position. The ledger grows
 * unbounded for the session's life — export via onGap and drain, like the
 * transition log.
 */
export interface GapRecord {
  kind: "fire-rejected" | "reported" | "unmaterialized-fire" | "off-graph";
  timestamp: number;
  node: string;
  version: number;
  /** Names only — what existed at that moment (token-lean, injection-safe). */
  availableActions: string[];
  availableJourneys: string[];
  // fire-rejected rows:
  /** The id the caller ASKED for — kept even when unknown (that is the signal). */
  affordanceId?: string;
  /**
   * What the app said that action does, frozen when the refusal was recorded —
   * see {@link Cause.does}. PRESENT ONLY FOR AN ACTION THE GRAPH REALLY HAD at
   * that moment, which makes it the row's own answer to the question its
   * `affordanceId` cannot answer later: a `TOOL_DISABLED` refusal of a real
   * control carries it, an `UNKNOWN_AFFORDANCE` refusal of a name a model
   * invented carries nothing — and absence is the honest answer there, not a
   * hole. It is also why that invented name can never reach an authored
   * sentence: with no capture, every render falls back to the constant.
   */
  does?: string;
  /**
   * WHY the fire was refused — the same word {@link FireResult} returned.
   *
   * This list GROWS with the refusals the gate can make, and never re-points an
   * existing one at a new meaning. Read the reasons you know; treat the rest as "refused, reason
   * recorded". See the triage notes above for which of them are security rows
   * rather than missing capability.
   */
  rejectionReason?:
    // An agent pressed past the action list. That says something about the app's code, and nothing about the action.
    | "LIST_REQUIRED"
    | "UNKNOWN_AFFORDANCE"
    | "NOT_ON_NODE"
    | "GUARD_FAILED"
    | "PAYLOAD_INVALID"
    | "BLOCKED_BY_OVERLAY"
    | "NODE_NOT_VISIBLE"
    | "STILL_MOUNTING"
    | "INSTANCE_REQUIRED"
    | "INSTANCE_UNKNOWN"
    | "TOOL_DISABLED"
    | "NOT_MATERIALIZED"
    /** commitJourney refused: the journey's ENTRY step could not materialise (never-trap gate). */
    | "ENTRY_NOT_MATERIALIZED"
    // No person's yes came with it — a SECURITY row, not missing capability.
    | "APPROVAL_REQUIRED"
    // Single-flight: one occurrence of this control is still unresolved.
    | "PRIOR_FIRE_PENDING"
    // Once: this action already executed, and no person has acted since.
    | "DUPLICATE_EXECUTION"
    // Principal policy — a SECURITY row like APPROVAL_REQUIRED, never demand:
    // the capability exists and this principal is not allowed to use it.
    | "PRINCIPAL_NOT_ALLOWED"
    // Effect policy — neither security nor demand: the APP has a declaration to
    // write. Route these to the team that owns the graph.
    | "EFFECT_NOT_VERIFIABLE";
  principal?: Principal;
  evidence?: FilterCondition[];
  /**
   * The refused edge's declared gesture KIND ('fire-rejected' and
   * 'unmaterialized-fire' rows) — the demand backlog now says WHICH wiring is
   * missing (a click handler vs a navigate fn). Token-lean by design: the kind
   * string only, never the binding object.
   */
  gestureKind?: Binding["kind"];
  /**
   * The journey whose commit was refused (ENTRY_NOT_MATERIALIZED rows) —
   * `affordanceId` on those rows is the entry STEP; this names the journey the
   * planner actually asked for.
   */
  journeyId?: string;
  // reported rows:
  /** The user's ask (runtime data; length-capped). */
  request?: string;
  reason?: GapReason;
  note?: string;
  /** See {@link ReportGapOptions.actionsMayBeStale} — copied from the report. */
  actionsMayBeStale?: boolean;
}

export interface ReportGapOptions {
  /** The ask that could not be served (length-capped to stay token-lean). */
  request: string;
  reason?: GapReason;
  note?: string;
  principal?: Principal;
  /**
   * This row also says the ACTIONS ON OFFER may be out of date — the source they
   * come from could not be re-read, so what is being served is from before that.
   *
   * Every other 'reported' row is triage for the app (unmet demand, read from
   * {@link Session.gaps} / {@link Session.onGap}); this one is a fact about the
   * actions on the screen: a broken read, after which the session goes on with the
   * list from before it.
   *
   * Use it for exactly that: a row that marks itself this way while the list is
   * fine spends the one word the library keeps for saying the room may have moved.
   */
  actionsMayBeStale?: boolean;
}

// ---------------------------------------------------------------------------
// What is a person's to decide, and where a journey stands
// ---------------------------------------------------------------------------

/**
 * ONE DECISION THAT BELONGS TO A PERSON, and whether it has been made — the rows
 * {@link Session.decisions} serves, read at the moment you ask.
 *
 * It answers "is anything a person's to decide?", and not "does a press wait for
 * a yes?": that question is asked by an action list, and no row of it is here.
 *
 * Graph-wide: a decision on another page still holds a journey, so a row exists
 * for every declaring control wherever it lives.
 */
export interface DecisionStatus {
  affordanceId: string;
  /** The app's own words for what is being decided — DATA (see {@link HumanDecides.about}). */
  about?: string;
  /**
   * Whether the app's own `doneWhen` holds RIGHT NOW, evaluated fresh on every
   * call:
   *
   * - `true` — it holds.
   * - `false` — it was evaluated and does not hold. Only an evaluable, failing
   *   condition may say this.
   * - `'unknown'` — it could not be evaluated (a key absent from the state view,
   *   or holding `undefined` — the same rule `guardUnevaluated` applies to
   *   guards), or no `doneWhen` was declared at all.
   *
   * `'unknown'` IS NEVER COLLAPSED INTO "not yet". They are different answers to
   * different questions, exactly as an unevaluable guard is served with a marker
   * rather than treated as failed.
   */
  made: boolean | "unknown";
  /**
   * WHO MADE IT — served beside `made: true` only, and minted from exactly the
   * identity-bearing rungs of `updateState`'s attribution ladder: a delta naming
   * a fired transition, a handler's own call window, or an attributed
   * `updateState(delta, { principal })`.
   *
   * ABSENT IS THE HONEST ANSWER and the common one. The matching rungs — FIFO
   * settlement, the single-cover arm, effect-signature inference, the
   * unknown-stimulus floor — compute a JOIN, and a computed join never
   * attributes a human decision, so each of them CLEARS whatever the book held.
   * The decision is then visibly made and nobody is named: the library does not
   * say the human did it, and does not say they didn't.
   *
   * Never inferred, never defaulted, and **never `'user'`** unless a door that
   * carries identity said `'user'`. A sentence typed in conversation reaches no
   * such door.
   */
  madeBy?: Principal;
}

/**
 * WHERE ONE JOURNEY STANDS — {@link Session.journeyStanding}'s answer, folded
 * fresh from the plan, the decisions book, retained settlements and frame
 * history every time you ask.
 *
 * Its `standing` strings are data on THIS type alone.
 */
export interface JourneyStanding {
  journeyId: string;
  /**
   * - `'done'` — every step is done, or a completed frame closed it.
   * - `'in-progress'` — open, and nothing is holding it (including a journey
   *   nobody has started: `stepsDone: 0` says plainly that nothing has fired).
   * - `'with-the-human'` — the governing step's decision belongs to a person and
   *   nothing was fired: the human answers through the app's own control.
   * - `'blocked'` — the governing step's guard was evaluated and failed.
   * - `'failed'` — the governing step's LAST attempt came to rest badly. NEVER
   *   minted from any pause: a refusal is not an execution, so nothing ran and
   *   nothing failed.
   */
  standing:
    | "done"
    | "in-progress"
    | "with-the-human"
    | "blocked"
    | "failed";
  /** Why that word, in facts — pointers and structural evidence. */
  evidence: {
    /** The governing step (the first not-done step in chain order), where one exists. */
    step?: string;
    /** `'with-the-human'` — the app's own words for what is being decided (DATA). */
    about?: string;
    /** `'with-the-human'` — whether the app's own `doneWhen` holds (see {@link DecisionStatus.made}). */
    made?: boolean | "unknown";
    /** `'with-the-human'` — who made it, from the decisions book. Absent unless identity carried it. */
    madeBy?: Principal;
    /** `'blocked'` — the conditions that did not hold. */
    blockedOn?: FilterCondition[];
    /** Guard keys taken on faith — carried, never resolved. Taken-on-faith is not blocked. */
    guardUnevaluated?: string[];
    /** `'failed'` — a POINTER to the settled fire. The receipt itself is {@link Session.settlementOf}'s to give. */
    transitionId?: string;
    stepsDone: number;
    stepsTotal: number;
  };
}

// ---------------------------------------------------------------------------
// Journey frames — which journey is on the way, and which of its steps are done
// ---------------------------------------------------------------------------

export type StepStatus =
  "done" | "inferred-done" | "ready" | "blocked" | "off-node";

/** B depends on A when A's declared writes overlap B's guard keys — DERIVED, never authored. */
export interface DependencyEdge {
  affordanceId: string;
  viaKeys: string[];
}

export interface JourneyPlanStep {
  affordanceId: string;
  description: string;
  /**
   * 'done' = a fire in the current frame has a successful retained settlement
   * and its live record is still committed; 'blocked' = guard
   * fails (see blockedOn); 'ready' = fireable here and now; 'off-node' =
   * guard passes but the step lives on another page (navigate first).
   */
  status: StepStatus;
  dependsOn: DependencyEdge[];
  onNodes: string[];
  blockedOn?: FilterCondition[];
  /** Guard keys absent from the state view — the step shows 'ready', taken on faith. */
  guardUnevaluated?: string[];
  /**
   * THE DECISION AT THIS STEP IS A PERSON'S — the presence stamp
   * {@link AvailableEdge.humanDecides} carries, on the plan row, beside
   * `blockedOn` and `guardUnevaluated`.
   *
   * Presence-only, and {@link StepStatus} does NOT grow for it: whose decision it
   * is says nothing of how far the step has come.
   */
  humanDecides?: true;
}

/** The derived intra-journey dependency DAG with live status. */
export interface JourneyPlan {
  /** The journey this plan is for. */
  journeyId: string;
  description: string;
  steps: JourneyPlanStep[];
}

export type FrameStatus = "open" | "completed" | "cancelled" | "demoted";

/** One committed pass at a journey. 'demoted' = the journey's precondition broke mid-flow. */
export interface JourneyFrame {
  /** The journey this frame is open on. */
  journeyId: string;
  status: FrameStatus;
  principal: Principal;
  openedAt: number;
  openedAtVersion: number;
  /** Steps committed while this frame was open (observed fires). */
  firedSteps: string[];
  /**
   * Steps attributed by effect-signature INFERENCE while this frame was open
   * — guesses, kept separate from observed fires. journeyPlan shows them as
   * 'inferred-done' so an agent re-executes only as a visible choice.
   */
  inferredSteps: string[];
  closedAtVersion?: number;
}

/**
 * tryJourneyPlan()'s answer: the plan, or the unknown-id refusal as a VALUE.
 *
 * Its failure arm is CommitJourneyResult's UNKNOWN_JOURNEY arm, field for field
 * — same reason string, same `known` list. Two methods that answer the same
 * question ("is this a journey?") must not teach a caller two shapes for the
 * answer, or handling one of them is no preparation for the other.
 */
export type TryJourneyPlanResult =
  | { ok: true; plan: JourneyPlan }
  | { ok: false; reason: "UNKNOWN_JOURNEY"; known: string[] };

export type CommitJourneyResult =
  | { ok: true; frame: JourneyFrame; plan: JourneyPlan; version: number }
  | { ok: false; reason: "UNKNOWN_JOURNEY"; known: string[] }
  | { ok: false; reason: "PRECONDITION_FAILED"; evidence: FilterCondition[] }
  | { ok: false; reason: "FRAME_ALREADY_OPEN"; journeyId: string }
  /**
   * The never-trap commit gate: the journey's ENTRY step would answer an agent
   * fire NOT_MATERIALIZED right now, so the frame that could never act is
   * never opened (an agent on its way through a journey where nothing it was
   * promised works is a planning trap). Fires only for agent commits outside a
   * tour (allowUnmaterializedFires). `gesture`
   * carries the entry step's declared binding, when it has one — the refusal
   * names the wiring that is missing.
   */
  | {
      ok: false;
      reason: "ENTRY_NOT_MATERIALIZED";
      affordanceId: string;
      gesture?: Binding;
    };

/**
 * One move of a navigation session's focus, and who moved it.
 *
 * `moved: false` is kept on purpose — "the agent fired and the focus stayed
 * where it was" is a fact about initiative, and a log that dropped it would make
 * a stationary cursor look like one nobody touched.
 */
export interface FocusMove {
  readonly from: string;
  readonly to: string;
  readonly moved: boolean;
  readonly cause: Cause;
}
