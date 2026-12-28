/**
 * What an action waits for before anybody can do it, in the words that `fire()` uses when it refuses. One job: say what
 * is known without an input. All else is judged by the session at the press itself.
 */
import type { Explanation, Principal } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';

type Doors = Pick<Inside, 'hasRows' | 'heldByTree' | 'isOff' | 'isClosedTo' | 'couldRun'>;

export function needsOf({ offeredOnThisNode, guardPassed, node, evidence }: Explanation, doors: Doors, id: string, by: Principal): object[] {
  if (!offeredOnThisNode) return [{ reason: 'NOT_ON_NODE', node }];
  return [
    doors.heldByTree(id),
    guardPassed ? undefined : { reason: 'GUARD_FAILED', evidence },
    // Each row can have a button of its own, and nobody has named one yet.
    doors.hasRows(id) ? undefined : doors.isOff(id, by),
    doors.isClosedTo(id, by) ? { reason: 'PRINCIPAL_NOT_ALLOWED' } : undefined,
    by !== 'agent' || doors.couldRun(id) ? undefined : { reason: 'NOT_MATERIALIZED' },
  ].filter((held) => held !== undefined);
}
