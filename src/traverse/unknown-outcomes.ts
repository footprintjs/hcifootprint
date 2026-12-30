/**
 * THE FIRES NOBODY CAN ANSWER FOR YET — the app sent the work and lost contact
 * before it heard back, so it may or may not have happened.
 *
 * WHY THEY LEAVE THE PENDING QUEUE. A pending fire is owed the next state
 * report, and arrival order may hand it one. A fire in here is owed nothing: the
 * report it was waiting for is the thing that got lost. Left in the queue it
 * would take a neighbour's report and turn "unknown" into a false "it worked".
 *
 * WHAT TAKES ONE OUT: the app NAMING it, and nothing else (`updateState` with its
 * transitionId, `reject`, `observeEffect`). A report that only touches the same
 * state keys is not an answer: it may be a refetch, a reset, or a person doing the
 * thing by hand, and reading it as "it happened" is the guess this file exists to
 * avoid. Never a clock either, and never another attempt at the same action.
 */
import type { Affordance, FireSettlement, TransitionRecord } from '../atom/types.js';
import { failureOf } from '../contextful/capture.js';
import { errorText } from './error-text.js';
import type { UnknownOutcomeReturn } from './handler-result.js';

/** One such fire. */
export interface UnknownOutcome {
  record: TransitionRecord;
  /** The action as declared when it fired, whatever is mounted by now. */
  affordance: Affordance;
}

/**
 * What outside sources (`observeEffect`) say of this fire, when they agree. Sources
 * that contradict each other are no answer.
 */
export function outsideAnswer(record: TransitionRecord): 'performed' | 'refused' | undefined {
  const [first, ...rest] = record.observations ?? [];
  return rest.every(({ status }) => status === first.status) ? first?.status : undefined;
}

/**
 * Whether the row already SAYS what the app answered for this fire, so that its
 * handler losing contact afterwards changes nothing: the app rejected it, or the
 * outside sources agree with where it stands. A state report is no such answer, named
 * or not: it can be a loading flag, a progress step or a snapshot of the store. Nor is
 * the app's own `verify`, which is asked of that same state.
 *
 * An outside answer can also come too late to move a row that a guess had closed. The
 * session then applies it as if it came after contact was lost.
 */
export function wasAnswered(receipt: FireSettlement | undefined, record: TransitionRecord): boolean {
  if (receipt === undefined) return false;
  const said = outsideAnswer(record);
  if (record.outcome === 'rejected' || record.outcome === 'rolled-back')
    // `reject` gives no error. A receipt with one was closed by the check or from
    // outside, and then only a row that moved since says that the app rejected it.
    return said === 'refused' || !('error' in receipt) || record.outcome !== receipt.outcome;
  return said === 'performed' && receipt.verifyHeld !== false;
}

/**
 * Why contact was lost, as the handler gave it. An error whose own getters throw is
 * replaced by a sentence, HERE, where it comes in: everything downstream reads it,
 * and a throw there would be taken for the action failing.
 */
export function lostContactReason(returned: UnknownOutcomeReturn): unknown {
  try {
    const { error } = returned;
    errorText(error);
    failureOf(error, { include: ['error.message'] });
    return error;
  } catch {
    return '(an error that cannot be read)';
  }
}

/**
 * Whether the commit log holds this fire already: it committed on its own claim, or
 * on a report. One fire is one entry, so whatever is learned later moves the row and
 * commits nothing. (The field is written by the commit, and by nothing before it.)
 */
export function inLog(record: TransitionRecord): boolean {
  return record.effectVerified !== undefined;
}

export class UnknownOutcomes {
  readonly #entries = new Map<string, UnknownOutcome>();

  /** File the fire and mark its row. The row is open again, unless it was superseded. */
  hold(entry: UnknownOutcome): void {
    if (entry.record.outcome !== 'superseded') entry.record.outcome = 'pending';
    entry.record.outcomeUnknown = true;
    this.#entries.set(entry.record.id, entry);
  }

  /** The app has an answer for this one. The row stops saying it is unknown. */
  take(transitionId: string): void {
    delete this.#entries.get(transitionId)?.record.outcomeUnknown;
    this.#entries.delete(transitionId);
  }

  get(transitionId: string): UnknownOutcome | undefined {
    return this.#entries.get(transitionId);
  }

  /**
   * Oldest first. Not one whose tracking the app has ended: it no longer waits for
   * an answer or holds up a neighbour's report, though naming it still answers it.
   */
  list(): UnknownOutcome[] {
    return [...this.#entries.values()].filter(({ record }) => record.outcome !== 'superseded');
  }
}
