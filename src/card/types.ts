import type { WhereFilter } from 'footprintjs';
import type {
  BlockedBecause,
  CanonicalRole,
  ConcurrencyPolicy,
  FreshnessPolicy,
  HumanDecides,
  Observability,
  PrincipalPolicy,
  VerifyContract,
} from '../atom/types.js';

/** One named input or output an action declares, by governed kind. */
export interface ActionChannel {
  readonly kind: string;
  readonly schema?: unknown;
}

/**
 * Everything true of an action wherever it appears: the words an agent reads,
 * what it takes, what it changes, and who may do it. Only `does` is required.
 *
 * How to reach the control (`binding`) is absent, because that belongs to each
 * live button: `connectAction()` locators.
 */
export interface ActionCardFacts {
  /** AUTHORED intent, one string two readers (consumer label = agent tool description). */
  does: string;
  /** Availability guard over projected state (AND-composed with every ancestor `when`). */
  when?: WhereFilter;
  /**
   * Is this control currently CLICKABLE? Declarative disabledness — a different
   * question from `when`, which decides whether the control is here at all. A
   * failed `when` HIDES the action; a false `enabledWhen` SERVES it as a greyed
   * button (`enabled: false` on the edge) and refuses a fire as TOOL_DISABLED.
   *
   * Declare it from the same expression that renders `<button disabled={…}>` and
   * an agent stops discovering the answer by clicking. Keys it cannot evaluate
   * never disable anything — the library does not guess a control greyed out.
   *
   * NOT composed with ancestor `when`s: this is the control's own state, not
   * its position in the tree.
   */
  enabledWhen?: WhereFilter;
  /**
   * YOUR OWN REASON THIS CONTROL IS OFF, and who clears it — served only while
   * the control is off, and only ever as data.
   *
   * `enabledWhen` proves a control is greyed and hands the reader the conjuncts
   * that failed; that is EVIDENCE, and it is derived. This is the other half:
   * the sentence your component already knows ("waiting for the upload to
   * finish") and the one fact no evidence carries — WHO can clear it. See
   * {@link BlockedBecause}.
   *
   * ```ts
   * next: {
   *   does: 'Continue to review',
   *   blockedBecause: { says: 'Waiting for the receipt to finish uploading', clearedBy: 'app' },
   * }
   * ```
   *
   * The FUNCTION form is for a reason that changes while the page is open. It
   * is a READER, declared like `holds`: it runs at the moment a row is
   * assembled, never cached, and returning `undefined` says nothing at all.
   * Keep it a read — it runs on a hot path, and a reader that throws costs the
   * row its sentence and nothing else.
   *
   * ```ts
   * blockedBecause: () => (upload.pending
   *   ? { says: `Uploading ${upload.name}…`, clearedBy: 'app' }
   *   : undefined),
   * ```
   *
   * It never disables anything: declaring it on a control nothing has switched
   * off changes not one byte of what is served. Say WHY here; say WHETHER with
   * `enabledWhen`, `enabled:`, `setEnabled`, or a live store row.
   */
  blockedBecause?: BlockedBecause | (() => BlockedBecause | undefined);
  /** State keys this action claims to change. */
  writes?: readonly string[];
  /**
   * State keys this action's OUTCOME DEPENDS ON — the read side of `writes`,
   * and the one an app is asked for so a reader can be told that something it
   * depends on moved.
   *
   * ```ts
   * settle: { does: 'Settle the claim', writes: ['purse.left'], reads: ['claim.total'] },
   * ```
   *
   * Not `when`: that decides whether the control is HERE. This says what the
   * outcome is computed FROM. Declared, never inferred — see {@link Effect.reads}
   * for the law and for what the serving layer does with it.
   */
  reads?: readonly string[];
  /** Page this action claims to navigate to (a top-level page id). */
  goTo?: string;
  /** Requires explicit confirmation (the high-effect gate). */
  confirm?: boolean;
  /**
   * The app's OWN check that firing this really did something — evaluated once,
   * at settlement, and the only thing that can turn a handler that merely RAN
   * into an honest refusal. Either a filter over projected state
   * (`{ 'wizard.recipe': { ne: '' } }`) or a synchronous predicate whose closure
   * may read whatever the app can see, the DOM included.
   */
  verify?: VerifyContract;
  /**
   * THIS CHOICE IS THE PERSON'S TO MAKE — not a gate on the agent acting, but a
   * statement that the decision itself belongs to a human.
   *
   * `confirm` asks whether the agent may ACT after a human's yes. This says the
   * agent's correct move is to PRESENT options and stop: the human answers
   * through this control in the app, and the flow moves because the world moved.
   *
   * ```ts
   * 'choose-shipping-speed': {
   *   does: 'Choose a shipping speed',
   *   writes: ['checkout.shipping'],
   *   humanDecides: {
   *     about: 'which shipping speed',
   *     doneWhen: { 'checkout.shipping': { ne: '' } },
   *   },
   * }
   * ```
   *
   * It is a fact about the CONTROL, declared once and inherited by every journey
   * that names it — a per-journey split would let two lists disagree about one
   * control's owner. It is DISCLOSURE: nothing is refused, and no refusal word
   * exists for it. See {@link HumanDecides}.
   */
  humanDecides?: HumanDecides;
  /**
   * WHO MAY PERFORM THIS, WHOSE CHOICE IT IS, AND WHETHER A RECORDED YES IS
   * NEEDED — three separate facts, three fields, never one word.
   *
   * `humanDecides` above is disclosure and stays disclosure. This is its
   * enforceable neighbour, and it enforces NOTHING until the session is created
   * with `enforcePrincipalPolicy: true` — declaring it changes not one byte
   * otherwise.
   *
   * ```ts
   * 'transfer-funds': {
   *   does: 'Transfer the balance',
   *   confirm: true,
   *   principalPolicy: { mayInvoke: ['human'], requiresHumanApproval: true },
   * }
   * ```
   *
   * Note the vocabulary: a policy names an ACTOR (`'human'`), while a record
   * files an act under a principal (`'user'`). Writing `mayInvoke: ['user']` is
   * refused at this door with the correction, rather than silently locking a
   * person out of their own control. See {@link PrincipalPolicy}.
   */
  principalPolicy?: PrincipalPolicy;
  /**
   * HOW WOULD ANYONE SEE THAT THIS HAPPENED — `'state-delta'`,
   * `'postcondition'`, `'navigation'`, `'external'` or `'unobservable'`.
   *
   * Declared, never inferred, and it refuses nothing on its own. A session
   * created with `effectPolicy: { highEffectRequiresVerify: true }` reads it and
   * refuses a high-effect action whose effect nobody could check — where
   * `'state-delta'` deliberately does NOT count, because key presence is not
   * value correctness. See {@link Observability}.
   *
   * Two coherence rules are refused HERE, at authoring, whether or not any
   * session enforces anything: `'postcondition'` needs a `verify`, and
   * `'navigation'` needs a `goTo`.
   */
  observability?: Observability;
  /**
   * WHAT THIS CONTROL DOES WHEN SOMETHING IT WAS OFFERED UNDER HAS SINCE MOVED
   * — declared per axis, and `'disclose'` (today's behaviour) wherever you say
   * nothing.
   *
   * ```ts
   * 'settle-claim': {
   *   does: 'Settle the claim',
   *   reads: ['claim.total'], writes: ['purse.left'],
   *   freshness: { readChanges: 'require-ack', writeChanges: 'refuse' },
   * }
   * ```
   *
   * It is the enforceable sibling of the `staleReads` / `staleWrites` stamps,
   * which say the same thing and refuse nothing. Declaring it overrides the
   * session default AXIS BY AXIS, and an enforcing axis makes one new demand of
   * the caller: cite the offer you planned against
   * ({@link FireOptions.offerId}). See {@link FreshnessPolicy}.
   */
  freshness?: FreshnessPolicy;
  /**
   * MAY A SECOND FIRE OVERLAP AN UNRESOLVED FIRST? Default `'parallel'` — what
   * every release before this one did.
   *
   * ```ts
   * 'pay-invoice': {
   *   does: 'Pay the invoice', confirm: true, writes: ['invoice.paid'],
   *   concurrency: { mode: 'single-flight', scope: 'payload' },
   * }
   * ```
   *
   * Under `'single-flight'` a fire made while a prior occurrence is still
   * unresolved is refused `PRIOR_FIRE_PENDING`, carrying that fire's id and the
   * doors that can settle it. It clears on settlement and on nothing else — no
   * timeout, no second look, and not the caller reporting it done. See
   * {@link ConcurrencyPolicy}.
   */
  concurrency?: ConcurrencyPolicy;
  role?: CanonicalRole;
  /**
   * What a caller sends: a schema or validator, or `'none'` for an action that
   * takes nothing. Left out, the action takes a payload nobody has described.
   */
  input?: 'none' | object;
  /** Named inputs a plan may fill from an earlier step or ask a person for. */
  needs?: Readonly<Record<string, ActionChannel & { readonly from?: string }>>;
  /** The kind of value the action hands back. */
  produces?: ActionChannel;
}

/** What a card said about its input. `undefined`: it did not say, so a payload is expected and not described. */
export type ActionCardInput = ActionCardFacts['input'];

declare const ACTION_CARD_INPUT: unique symbol;

/**
 * One action, described once. Made by `actionCard()`, listed by a map under
 * `cards:`, and given a function by `defineAction()`. A copy of a card is not a
 * card: both sides hold the same one, which is how they cannot disagree.
 */
export type ActionCard<Id extends string = string, Input extends ActionCardInput = ActionCardInput> = Readonly<ActionCardFacts> & {
  readonly id: Id;
  /** Type-only: what the card's `input` said, so its function can be checked against it. */
  readonly [ACTION_CARD_INPUT]: Input;
};
