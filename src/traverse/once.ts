/**
 * ONCE — the receipt that survives settlement, and the one door that reopens it.
 *
 * `single-flight` (next door) suppresses a repeat while the first occurrence is
 * UNRESOLVED; its window closes the moment the fire settles, by design. The
 * measured duplicate-execution failure happened entirely OUTSIDE that window:
 * the first fire had settled, a later turn planned from a context that still
 * showed the button, and the second press executed. `mode: 'once'` is the
 * declaration for that action: one EXECUTED occurrence per scope, and the
 * window survives settlement.
 *
 * WHAT REOPENS IT — a person acting on the screen, and nothing else. Not a
 * timeout (a clock is not evidence the world wants it again), not another look,
 * not the caller asserting it is fine. The rule comes from the consumer's
 * hand-rolled version of this check, which learned it in the field: when a
 * PERSON acted between two identical presses, the second press is legitimately
 * theirs — so it is let through carrying a REPORT (`FireResult.repeated`),
 * never refused. Refusing reality the person asked for would be the library
 * overruling the human; firing it silently would hide that it is a knowing
 * second occurrence. The report is the honest middle.
 *
 * STRICTLY AFTER, NEVER AT. The person's own press of the control is the
 * occurrence itself, not evidence licensing the next one — a receipt reopens
 * only on user-attributed motion at a LATER ledger position.
 *
 * WHAT COUNTS AS EXECUTED, declined toward refuse: 'performed' counts, and so
 * does 'unobservable' — on a repeat-suppression boundary an unprovable
 * non-execution is not a non-execution (same stance as the payload rule in
 * single-flight.ts, same reason: a false block costs one report, a false pass
 * is the second payment). Only a REFUSED settlement provably did not execute,
 * and it erases the receipt.
 *
 * ATTRIBUTION IS RECORDED, NOT VERIFIED — here as everywhere. The reopening
 * evidence carries the motion row's `basis` (`'sensed-click'` vs
 * `'caller-asserted'`), so a consumer can weigh a person the library saw
 * against a person a caller merely claimed.
 */
import type { AttributionBasis, TransitionRecord } from '../atom/types.js';
import { sameFire } from './single-flight.js';
import type { Flight, FlightQuestion } from './single-flight.js';

/** One executed occurrence of a `mode: 'once'` action, kept past settlement. */
export interface PerformedReceipt extends Flight {
  transitionId: string;
  /**
   * The transition-ledger position at which this occurrence was OVER — the first
   * index whose rows are after it. Person-acted evidence must sit at or past it.
   * Infinity while the press it belongs to goes on: what is filed meanwhile may
   * be that press's own work, and nothing on the row can prove that it is not.
   */
  readonly asOfIndex: number;
}

/** The reopening evidence a legitimate repeat carries on its result. */
export interface PersonActedSince {
  transitionId: string;
  basis: AttributionBasis;
}

/** The authored sentence the DUPLICATE_EXECUTION refusal teaches with. */
export const HOW_TO_REPEAT =
  "This action declares concurrency mode 'once': it has already been performed in this session, " +
  'and the receipt names the transition. It reopens only when a person acts on the screen — a ' +
  'user-attributed transition after that occurrence ended — and the repeat then fires carrying a ' +
  "`repeated` report instead of being refused. No timeout reopens it, and no caller's word does: " +
  'ask session.settlementOf(priorTransitionId) for what the first occurrence did.';

/** The same refusal while nobody knows whether the first occurrence happened. */
export const HOW_TO_REPEAT_UNKNOWN =
  "This action declares concurrency mode 'once', and an earlier attempt may or may not have " +
  'happened: the app lost contact before it heard back. It stays closed because a second attempt ' +
  'could do it twice. It reopens when the app learns that it did not happen ' +
  '(session.reject(priorTransitionId), or observeEffect with status refused), or when a person ' +
  'acts on the screen.';

/** One press and every function it set off. It is over when the last of them has ended. */
interface Press {
  running: number;
  readonly transitionIds: string[];
}

/**
 * The settled occurrences of every `mode: 'once'` action in one session.
 * Scanned, not keyed, for single-flight.ts's stated reason: the matcher stays
 * one readable predicate (`sameFire` — shared, so the two suppressions can
 * never disagree about identity), and the population is one receipt per
 * executed once-action, which real sessions can count on one hand.
 */
export class OnceLedger {
  readonly #receipts = new Map<string, PerformedReceipt>();
  /** Ids of receipts a refusal erased. Kept, because that refusal can prove wrong. */
  readonly #erased = new Set<string>();
  /** The press each running function belongs to, by the row that function is filed on. */
  readonly #running = new Map<string, Press>();
  readonly #rowsSoFar: () => number;

  constructor(rowsSoFar: () => number) {
    this.#rowsSoFar = rowsSoFar;
  }

  /** File the occurrence. Minted at fire time; a refusal erases it later. */
  note(receipt: PerformedReceipt): void {
    this.#receipts.set(receipt.transitionId, receipt);
  }

  /**
   * A function started. Nothing filed from here on is a person asking for it
   * again, until the press is over. One started by a function that is still
   * running (`within`) is part of that function's press.
   */
  began(transitionId: string, within: string | null): void {
    const outer = within === null ? undefined : this.#running.get(within);
    const press = outer ?? { running: 0, transitionIds: [] };
    press.running += 1;
    press.transitionIds.push(transitionId);
    this.#running.set(transitionId, press);
    this.#overAt(transitionId, Infinity);
  }

  /**
   * A function ended. Once the whole press has, what a person does next came
   * after it. The end is read when the code running now is done: one click
   * handler can press two buttons in a row, and a person cannot.
   */
  ended(transitionId: string): void {
    const press = this.#running.get(transitionId);
    if (press === undefined) return;
    this.#running.delete(transitionId);
    press.running -= 1;
    if (press.running > 0) return;
    void Promise.resolve().then(() => {
      for (const id of press.transitionIds) this.#overAt(id, this.#rowsSoFar());
    });
  }

  #overAt(transitionId: string, asOfIndex: number): void {
    const receipt = this.#receipts.get(transitionId);
    if (receipt !== undefined) this.#receipts.set(transitionId, { ...receipt, asOfIndex });
  }

  /** A REFUSED settlement provably did not execute — the only erasing fact. */
  erase(transitionId: string): void {
    this.#erased.add(transitionId);
  }

  /** It may have executed after all: the refusal was a guess the app took back. */
  restore(transitionId: string): void {
    this.#erased.delete(transitionId);
  }

  /**
   * The receipt a fire in this scope would duplicate, or nothing — the matching
   * one that was over LAST, because the window is "since the last occurrence":
   * after a person-reopened repeat, ITS receipt governs the next press, and
   * answering with the first occurrence would reopen the action for ever off one
   * motion. One still running is over last of all. (Map iteration is insertion
   * order and receipts are filed in fire order, so the later fire wins a tie.)
   */
  prior(q: FlightQuestion): PerformedReceipt | undefined {
    let latest: PerformedReceipt | undefined;
    for (const receipt of this.#receipts.values()) {
      if (this.#erased.has(receipt.transitionId) || !sameFire(receipt, q)) continue;
      if (latest === undefined || receipt.asOfIndex >= latest.asOfIndex) latest = receipt;
    }
    return latest;
  }
}

/**
 * The first user-attributed transition at or past `fromIndex`, or nothing.
 * Reads the session's own ledger rather than a second counter, so the fact it
 * answers from is the fact every other door answers from (the one-ledger law
 * stated at `#openEffectLatch`).
 */
export function personActedSince(
  transitions: readonly TransitionRecord[],
  fromIndex: number,
): PersonActedSince | undefined {
  for (let i = fromIndex; i < transitions.length; i++) {
    const row = transitions[i];
    if (row.attribution.principal === 'user') {
      return { transitionId: row.id, basis: row.attribution.basis };
    }
  }
  return undefined;
}
