/**
 * What an action waits for before anybody can do it, in the words that `fire()` uses when it refuses. One job: say what
 * is known without an input. All else is judged by the session at the press itself.
 */
import type { Explanation, Principal } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';
import { answersForItself } from '../traverse/principal-policy.js';
import { nameFor } from './beginning.js';
import { whyOf } from './refusal.js';
import type { WayTo } from './way.js';

type Doors = Pick<Inside, 'hasRows' | 'heldByTree' | 'isOff' | 'closedTo' | 'couldRun' | 'heldByFirst'>;

/** The rest is for whoever writes the app, and this stands in each look of an agent. */
const reasonOf = (refusal: { readonly reason: string } | undefined) => refusal && { reason: refusal.reason };

export function needsOf({ offeredOnThisNode, guardPassed, node, evidence }: Explanation, doors: Doors, id: string, by: Principal, wayTo: WayTo): object[] {
  if (!offeredOnThisNode) {
    const button = wayTo(id);
    return [{ reason: 'NOT_ON_NODE', node, ...(button === undefined ? {} : { goBy: nameFor(button) }) }];
  }
  return [
    doors.heldByTree(id),
    guardPassed ? undefined : { reason: 'GUARD_FAILED', evidence },
    // Each row can have a button of its own, and nobody has named one yet.
    doors.hasRows(id) ? undefined : doors.isOff(id, by),
    reasonOf(doors.closedTo(id, by)),
    answersForItself(by) || doors.couldRun(id) ? undefined : { reason: 'NOT_MATERIALIZED' },
    reasonOf(doors.heldByFirst(id)),
  ]
    .filter((held) => held !== undefined)
    .map(whyOf);
}
