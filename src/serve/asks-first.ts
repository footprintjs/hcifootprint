/**
 * Whether the port asks before it performs an action.
 *
 * The served row shows what an agent is held to, so an agent is asked by the row. A port can also speak for a person or
 * for the app itself (`source: 'user'`, `'system'`). They are judged by the declaration alone, here as in `fire()`.
 */
import type { AvailableEdge, NavigationGraphSpec, Principal } from '../atom/types.js';
import { answersForItself } from '../traverse/agent-rules.js';
import type { Session } from '../traverse/session.js';

/** The declarations are no public part of a session, and this is the one place outside it that reads them. */
const declarationsOf = (session: Session): NavigationGraphSpec['affordances'] =>
  (session as unknown as { spec: NavigationGraphSpec }).spec.affordances;

export function asksFirst(session: Session, edge: AvailableEdge, source: Principal): boolean {
  return (answersForItself(source) ? declarationsOf(session)[edge.affordanceId]?.highEffect : edge.highEffect) === true;
}
