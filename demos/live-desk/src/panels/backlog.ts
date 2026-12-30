/**
 * WHAT IS MISSING on the desk: all that somebody has asked for in vain. One job: put it into groups.
 *
 * What an agent did not get, the trail of the one list tells. What a person did not get stands in the session's `gaps()`.
 * A group with a gesture is a work item: the desk has declared that gesture, and nobody has wired it. One without is not:
 * the desk has said no for a reason of its own, such as a button that is off.
 */
import type { GapRecord } from 'hcifootprint';
import type { Refusal } from '../desk/one-list.js';
import { ruleOf } from '../desk/words.js';

export interface Group {
  /** The kind of the gesture that nobody has wired, or 'none'. */
  readonly gesture: string;
  readonly reason: string;
  readonly count: number;
  readonly actions: readonly string[];
}

interface Row {
  readonly gesture: string | undefined;
  readonly reason: string;
  readonly action: string | undefined;
}

const UNWIRED = 'NOT_MATERIALIZED';

function ofAgent({ action, refused, why, gesture }: Refusal): Row {
  const reason = ruleOf(why[0]) ?? refused;
  return { action, reason, gesture: reason === UNWIRED ? gesture : undefined };
}

const ofPerson = ({ affordanceId, rejectionReason, reason, kind, gestureKind }: GapRecord): Row => ({
  action: affordanceId,
  reason: rejectionReason ?? reason ?? kind,
  gesture: gestureKind,
});

export function backlogOf(refusals: readonly Refusal[], gaps: readonly GapRecord[]): Group[] {
  const persons = gaps.filter(({ principal }) => principal !== 'agent'); // an agent's come from the trail, which has all of them
  const groups = new Map<string, { gesture: string; reason: string; count: number; actions: Set<string> }>();
  for (const { gesture = 'none', reason, action } of [...refusals.map(ofAgent), ...persons.map(ofPerson)]) {
    const name = `${gesture} ${reason}`;
    const group = groups.get(name) ?? { gesture, reason, count: 0, actions: new Set<string>() };
    group.count += 1;
    if (action !== undefined) group.actions.add(action);
    groups.set(name, group);
  }
  return [...groups.entries()]
    .sort(([a, { count: ofA }], [b, { count: ofB }]) => ofB - ofA || a.localeCompare(b)) // the same order at each redraw
    .map(([, group]) => ({ ...group, actions: [...group.actions].sort() }));
}
