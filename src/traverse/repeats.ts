/**
 * A press that comes a second time. One job: what the session says to it. It only looks, so `fire()` goes by it, and
 * whoever wants to know before a press, or before a person is asked for a yes, hears just the same.
 *
 * Two rules (`ActionDef.concurrency`, both opt-in) are one law at two ranges. SINGLE FLIGHT holds a repeat back while the
 * first press has not come to rest. ONCE does that too, a pending press being the stronger fact with a word of its own,
 * and holds the repeat back after the first one is over as well.
 *
 * REPORTED, NOT REFUSED, when a person has acted since: the lesson of an app that had written this check by hand. What a
 * person does on the screen after the first press makes the repeat theirs. It runs, and `repeated` on the result says out
 * loud that it was a knowing second one, with the row that shows it.
 */
import type { Affordance, FireResult, TransitionRecord } from '../atom/types.js';
import { HOW_TO_REPEAT, HOW_TO_REPEAT_UNKNOWN, personActedSince, type OnceLedger } from './once.js';
import { HOW_TO_SETTLE, priorFlight, type Flight, type FlightQuestion } from './single-flight.js';

export interface Repeat {
  /** Why it is not done again now. */
  readonly refusal?: Extract<FireResult, { ok: false; reason: 'PRIOR_FIRE_PENDING' | 'DUPLICATE_EXECUTION' }>;
  /** It is done again, and this is why it may. */
  readonly repeated?: NonNullable<Extract<FireResult, { ok: true }>['repeated']>;
}

/** The session's own books. There is no timer and no second bookkeeping that could say something else. */
export interface Before {
  readonly flights: Iterable<readonly [string, Flight]>;
  readonly receipts: Pick<OnceLedger, 'prior'>;
  readonly rows: readonly TransitionRecord[];
  /** Nobody knows whether this one has happened. */
  isUnknown(rowId: string): boolean;
}

/** @param ask What this press would be a repeat of. Nobody asks for an action that says nothing of repeats. */
export function repeatFor({ id: affordanceId, concurrency }: Affordance, ask: () => FlightQuestion, before: Before): Repeat {
  const mode = concurrency?.mode;
  if (mode !== 'single-flight' && mode !== 'once') return {};
  const question = ask();
  const { scope } = question;
  const pendingTransitionId = priorFlight(before.flights, question);
  if (pendingTransitionId !== undefined) {
    return { refusal: { ok: false, reason: 'PRIOR_FIRE_PENDING', affordanceId, pendingTransitionId, scope, howToSettle: HOW_TO_SETTLE } };
  }
  const receipt = mode === 'once' ? before.receipts.prior(question) : undefined;
  if (receipt === undefined) return {};
  const priorTransitionId = receipt.transitionId;
  const personActed = personActedSince(before.rows, receipt.asOfIndex);
  if (personActed) return { repeated: { priorTransitionId, personActedSince: personActed } };
  const howToRepeat = before.isUnknown(priorTransitionId) ? HOW_TO_REPEAT_UNKNOWN : HOW_TO_REPEAT;
  return { refusal: { ok: false, reason: 'DUPLICATE_EXECUTION', affordanceId, priorTransitionId, scope, howToRepeat } };
}
