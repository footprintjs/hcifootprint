/**
 * Whether the port asks before it performs an action.
 *
 * The served row shows what an agent is held to, so an agent is asked by the row. A port can also speak for a person or
 * for the app itself (`source: 'user'`, `'system'`). They are judged by the declaration alone, here as in `fire()`.
 */
import type { AvailableEdge, NavigationGraphSpec, Principal } from '../atom/types.js';
import { answersForItself } from '../traverse/agent-rules.js';
import type { Session } from '../traverse/session.js';

/**
 * The declaration behind a row. It is no public part of a session, and this is the one place outside it that reads it.
 * An app can hand over a session of its own making that does not show it. Then the row has to do.
 */
const declared = (session: Session, edge: AvailableEdge): Pick<AvailableEdge, 'highEffect'> =>
  (session as unknown as { spec?: NavigationGraphSpec }).spec?.affordances[edge.affordanceId] ?? edge;

export function asksFirst(session: Session, edge: AvailableEdge, source: Principal): boolean {
  // Any value that says yes: an app without types can write `confirm: 'yes'`.
  return Boolean((answersForItself(source) ? declared(session, edge) : edge).highEffect);
}
