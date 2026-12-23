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
import type { Affordance, TransitionRecord } from '../atom/types.js';

/**
 * One such fire. A fire that committed on its own claim before the handler ran is
 * in the commit log ALREADY. One fire is one entry: its answer moves the row and
 * commits nothing, and like any such fire it takes no state report.
 *
 * Its affordance can be missing, because an action declared by a component goes
 * away with the component while its handler is still out there. The row's own
 * `cause` still names it, so nothing here reads the id off the affordance.
 */
export type UnknownOutcome =
  | { record: TransitionRecord; logged: false; affordance: Affordance }
  | { record: TransitionRecord; logged: true; affordance: Affordance | undefined };

export class UnknownOutcomes {
  readonly #entries = new Map<string, UnknownOutcome>();

  /** File the fire and mark its row. The row is open again: nothing is known. */
  hold(entry: UnknownOutcome): void {
    entry.record.outcome = 'pending';
    entry.record.outcomeUnknown = true;
    this.#entries.set(entry.record.id, entry);
  }

  /** The app has an answer for this one. The row stops saying it is unknown. */
  take(transitionId: string): UnknownOutcome | undefined {
    const entry = this.#entries.get(transitionId);
    if (entry === undefined) return undefined;
    this.#entries.delete(transitionId);
    delete entry.record.outcomeUnknown;
    return entry;
  }

  /** {@link take}, for a state report naming its fire. */
  takeForReport(transitionId: string): Extract<UnknownOutcome, { logged: false }> | undefined {
    const entry = this.#entries.get(transitionId);
    if (entry?.logged !== false) return undefined;
    this.take(transitionId);
    return entry;
  }

  get(transitionId: string): UnknownOutcome | undefined {
    return this.#entries.get(transitionId);
  }

  holdsAction(affordanceId: string): boolean {
    return this.list().some(({ record }) => record.cause.affordanceId === affordanceId);
  }

  /** Oldest first. */
  list(): UnknownOutcome[] {
    return [...this.#entries.values()];
  }
}
