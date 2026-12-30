/**
 * The press of an agent, as an action list brings it to the session. For a test that asks what the session does with it.
 * What the list does before that, such as asking a person, is not in here: nobody has said yes, unless the test says so.
 */
import type { FireResult, Session } from '../src/index.js';
import { VIA_LIST, type FireViaList, type Press, type ViaList } from '../src/traverse/inside.js';

export function agentPress(
  session: Pick<Session, 'fire'>,
  id: string,
  press: Omit<Press, 'source' | 'invoke'> = {},
  isApproved = false,
): FireResult {
  const via: ViaList = { isApproved, wrote: () => undefined };
  return session.fire(id, { ...press, source: 'agent', [VIA_LIST]: via } as FireViaList);
}
