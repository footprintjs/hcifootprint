/**
 * GUARD EVALUATION — a declared condition, asked of the state the session holds.
 * Pure: the state and the redaction rule are handed in, and nothing is kept.
 */
import type { WhereFilter } from 'footprintjs';
import { evaluateFilter } from 'footprintjs/advanced';
import type { FilterCondition } from 'footprintjs/advanced';

export interface GuardEvaluation {
  matched: boolean;
  conditions: FilterCondition[];
  /** Condition keys the state has never contained: not false, only unasked. */
  unevaluable: string[];
}

/**
 * Guard evaluation with the D18 honesty split: conditions over keys the
 * state view has never contained are UNEVALUABLE, not false. Evaluable
 * conditions decide matched; unevaluable keys are returned as a marker so
 * edges are served-with-honesty instead of silently hidden — the rung-killer
 * fix that lets one authored graph work at every rung of the ladder.
 */
export function evaluateGuard(
  guard: WhereFilter | undefined,
  state: Readonly<Record<string, unknown>>,
  isRedacted: (key: string) => boolean,
): GuardEvaluation {
  if (!guard) return { matched: true, conditions: [], unevaluable: [] };
  // A key holding undefined is as unevaluable as an absent one: operators
  // like `ne ''` would MATCH undefined, so a guard authored to mean "a
  // value is set" would pass exactly when it is not. Honesty over guessing:
  // serve the edge with the guardUnevaluated marker instead. (updateState
  // drops undefined from reports; this also covers undefined handed in via
  // the initial state.)
  const evaluableKey = (key: string) => state[key] !== undefined;
  const unevaluable = Object.keys(guard).filter((key) => !evaluableKey(key));
  if (unevaluable.length === 0) {
    const { matched, conditions } = evaluateFilter(
      (key) => state[key],
      (key) => isRedacted(key),
      guard,
    );
    return { matched, conditions, unevaluable };
  }
  const evaluable = Object.fromEntries(
    Object.entries(guard).filter(([key]) => evaluableKey(key)),
  ) as WhereFilter;
  // evaluateFilter deliberately never matches {} — an all-unevaluable guard
  // must not fall into that anti-vacuous-truth rule, so short-circuit.
  if (Object.keys(evaluable).length === 0)
    return { matched: true, conditions: [], unevaluable };
  const { matched, conditions } = evaluateFilter(
    (key) => state[key],
    (key) => isRedacted(key),
    evaluable,
  );
  return { matched, conditions, unevaluable };
}
