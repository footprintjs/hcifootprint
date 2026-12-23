/**
 * WHY A GATE THE APP SWITCHED ON TURNED A FIRE AWAY — the authored sentences a
 * model reads beside the refusal word. Text only: which word gets which sentence
 * is decided in ./modes.ts, and no runtime value is ever interpolated here.
 */
import type { FireResult } from '../atom/types.js';

// The requireHumanApproval refusals, in the NOT_MATERIALIZED_WHY shape: name
// what happened, name the next move, name the option. Every one is a fixed
// authored sentence (the two-string-class invariant above) — a refusal that
// interpolated the payload it rejected would leak the value it was protecting.
export const APPROVAL_REQUIRED_WHY =
  'No human has approved this action. confirm: true is your request to proceed, not the human’s ' +
  'answer — this session was created with requireHumanApproval, so only an approval the app ' +
  'recorded from a person can cross this gate. Show the human the receipts and wait; if you were ' +
  'never given a way to collect a yes, tell the human that and stop.';

export const APPROVAL_SPENT_WHY =
  'That approval was already used by an earlier action. One yes authorizes one action, on purpose. ' +
  'Ask again if this needs to happen a second time — and tell the human it is the second time.';

export const APPROVAL_MISMATCH_WHY =
  'The human approved something different from what you just sent (see differs). An approval covers ' +
  'what was on the card and nothing else. Ask again for THIS input; do not reuse the earlier approval.';

export const APPROVAL_UNCOMPARABLE_WHY =
  ' This input also contains a value the library cannot compare faithfully, so it will not guess ' +
  'that they match.';

export const APPROVAL_STALE_WHY =
  'The human’s approval is too old for this session’s rules, or the app’s state changed after they ' +
  'said yes. Show them the current receipts and ask again.';

export const APPROVAL_DECLINED_WHY =
  'The human said no to this. Do not ask again about the same thing — tell them it was not done, and ' +
  'move on or ask about something different.';

// The freshness + single-flight refusals, in the same shape and under the same
// two-string-class invariant: a fixed authored sentence, naming what happened and
// the next move. Every one of them is about a MECHANISM the app switched on —
// none of them second-guesses the caller's judgement, and none carries a value.
export const OFFER_REQUIRED_WHY =
  'This app checks that an action is fired against the row you actually planned from, and this call ' +
  'named no row. Look again (whats_here) and send the offerId that came with the action you pick. It ' +
  'is a reference to what you were shown, not a password — it grants nothing on its own.';

const OFFER_UNKNOWN_WHY =
  'That offerId is not one this session handed out. Look again and use the offerId printed on the ' +
  'row you are firing — an offer belongs to one action, and one row.';

const OFFER_EVICTED_WHY =
  'That offerId was real and this session no longer holds it: it keeps a bounded number of rows and ' +
  'the oldest have been dropped. Nothing is wrong with what you did — look again and fire against a ' +
  'fresh row.';

const OFFER_OTHER_ACTION_WHY =
  'That offerId is on this session’s record, and it names a DIFFERENT action (see offeredFor). An ' +
  'offer answers only the row it was minted for, so it says nothing about this one. Look at the row ' +
  'for the action you are firing and send ITS offerId.';

/**
 * The three answers to "this offer cannot settle this fire", by the word the
 * refusal carries. A `Record` over the union, so a fourth `why` added to the type
 * stops the build rather than silently falling back to the sentence that blames
 * the caller.
 */
export const OFFER_NOT_ON_RECORD_WHY: Record<
  Extract<FireResult, { reason: 'OFFER_NOT_ON_RECORD' }>['why'],
  string
> = {
  unknown: OFFER_UNKNOWN_WHY,
  evicted: OFFER_EVICTED_WHY,
  'other-action': OFFER_OTHER_ACTION_WHY,
};

export const WORLD_MOVED_WHY =
  'Something this action was offered under has changed since you were shown that row (see moved — ' +
  'those are key names, not values). The app asks you to plan again rather than fire on an old ' +
  'reading: look again, and fire against the new row.';

export const ACKNOWLEDGEMENT_REQUIRED_WHY =
  'Something this action was offered under has changed since that row (see moved). The app requires ' +
  'that you record having dealt with it before firing. Do it through the app’s own acknowledgement ' +
  'door and send the id it returns. Recording it means you performed that step — this library makes ' +
  'no claim that anything was understood, and neither should you.';

// THE SAME REFUSAL, WITH THE BLAME PUT WHERE IT BELONGS. The step WAS performed
// and this session's own cap dropped the receipt, so the sentence above — which
// reads as "you have not done this yet" — would be the library charging a caller
// for its own bound. Same split, same reason, as OFFER_EVICTED_WHY.
export const ACKNOWLEDGEMENT_EVICTED_WHY =
  'You did record that step, and this session no longer holds the receipt: it keeps a bounded number ' +
  'of them and the oldest have been dropped. Nothing is wrong with what you did — record it again ' +
  'through the app’s own acknowledgement door and send the new id. Recording it means you performed ' +
  'that step; this library makes no claim that anything was understood, and neither should you.';

export const ACKNOWLEDGEMENT_STALE_WHY =
  'That acknowledgement was recorded before the app’s state moved again, so it does not cover the ' +
  'world you are firing into. Look at what has changed and acknowledge again.';

// The fourth settling door (observeEffect) is the APP's, not the caller's, so
// this sentence names its CONSEQUENCE rather than its API: the wait may depend on
// something no move of yours can hurry. Saying only "ask did_it_work" invites a
// model to read a long wait as a failure and try again somewhere else.
export const PRIOR_FIRE_PENDING_WHY =
  'An earlier attempt at this action has not finished, and this app allows one at a time. It is not ' +
  'stuck because time passed — nothing here expires. It clears when that earlier fire settles, which ' +
  'may be waiting on something outside this app (a payment processor, a queue) and is not something ' +
  'you can do from here. Ask did_it_work about the id in pendingTransitionId; when it has an answer, ' +
  'decide whether this still needs doing.';

export const DUPLICATE_WHY =
  'This was already performed in this session, and the app allows it once. Nothing was sent this ' +
  'time. Do not try again: ask did_it_work about priorTransitionId for how it went. Only a person ' +
  'acting on the screen opens it again.';

export const DUPLICATE_OF_UNKNOWN_WHY =
  'An earlier attempt may or may not have happened: the app lost contact before it heard back. ' +
  'Nothing was sent this time, because a second attempt could do it twice. Do not try again: ask ' +
  'did_it_work about priorTransitionId later, and tell the human that nobody knows yet.';

// The principal-policy refusals, in the same shape: name what happened, name
// the next move, and never suggest a retry — nothing about the world changes
// who this caller is. Two sentences because the useful next move differs: when
// the app says a PERSON must do it, the move is to hand it to them.
export const PRINCIPAL_NOT_ALLOWED_WHY =
  'This app declares who may perform this action, and you are not one of them (see required). This is ' +
  'not a timing problem and not a permission you can be granted here — trying again will be refused ' +
  'the same way. Tell the human what you were asked to do and that this app does not let you do it.';

export const PRINCIPAL_HUMAN_ONLY_WHY =
  'This app declares that a PERSON performs this action, not you. Do not try again: show them what ' +
  'needs doing and let them do it in the app — the flow moves because they acted, and you will see ' +
  'the result like any other change in the world.';

// The effect-policy refusal. The audience is the DEVELOPER, and the sentence
// says so plainly rather than sending a model looking for a workaround it does
// not have.
export const EFFECT_NOT_VERIFIABLE_WHY =
  'This app requires a high-effect action to say how anyone could check that it happened, and this ' +
  'one does not (see needs). Nothing you send can satisfy that — it is a missing declaration in the ' +
  'app itself. Tell the human the action is not available and that their developer needs to declare ' +
  'how its effect is observable.';

export const APPROVAL_REVOKED_WHY =
  'The human approved this and then withdrew that approval before anything acted on it. A withdrawn ' +
  'yes authorizes nothing. Tell them it was not done; if it still needs doing, show them the ' +
  'receipts again and wait for a fresh answer.';
