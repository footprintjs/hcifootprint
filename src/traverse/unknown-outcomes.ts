/**
 * THE FIRES NOBODY CAN ANSWER FOR YET — the app sent the work and lost contact
 * before it heard back, or a source said it was done and the app's own side said
 * it was not. Either way it may or may not have happened.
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

/** One such fire. */
export interface UnknownOutcome {
  record: TransitionRecord;
  /**
   * The commit log holds it already: it committed on its own claim, or on a report
   * that did not show its effect. One fire is one entry, so its answer moves the
   * row and commits nothing.
   */
  logged: boolean;
  /** The action as declared when it fired, whatever is mounted by now. */
  affordance: Affordance;
}

/**
 * Whether a receipt some report closed already ANSWERS the fire, so that its own
 * handler losing contact afterwards changes nothing. The app saying no does, and
 * so does its check holding, or a report that named the fire. A report that was
 * only matched to it by its key names does not: it may be a snapshot of the store.
 */
export function wasAnswered(receipt: FireSettlement, record: TransitionRecord): boolean {
  return (
    receipt.effectStatus !== 'performed' ||
    receipt.verifyHeld === true ||
    record.attribution.basis === 'named-by-report' ||
    record.observations?.some(({ status }) => status === 'performed') === true
  );
}

export class UnknownOutcomes {
  readonly #entries = new Map<string, UnknownOutcome>();

  /** File the fire and mark its row. The row is open again: nothing is known. */
  hold(entry: UnknownOutcome): void {
    entry.record.outcome = 'pending';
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

  /** Oldest first. */
  list(): UnknownOutcome[] {
    return [...this.#entries.values()];
  }
}
