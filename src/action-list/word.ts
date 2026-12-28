/** What a press has come to, in the words of the list. One job: read it from its row and from how it came to rest. */
import type { FireSettlement, TransitionRecord } from '../atom/types.js';

const LOST_CONTACT = 'The app lost contact, so nobody knows whether it happened.';
const NOT_FOLLOWED = 'Nobody followed it to its end.';
const NOTHING_RAN = 'No function of the app is connected to it, so nothing ran.';
const REFUSED = 'It broke, or the app refused it.';
const TAKEN_BACK = 'It broke, or the app took it back.';

export interface Word {
  readonly ended: 'done' | 'failed' | 'noAnswer';
  readonly why?: unknown;
}
type Row = Pick<TransitionRecord, 'outcome' | 'outcomeUnknown' | 'materialized'>;
export type AtRest = Pick<FireSettlement, 'effectStatus' | 'error'> & { readonly transition: Row };

/** What the app threw goes on as it is. A no of the session itself is an object with a sentence in it. */
const faultOf = ({ error }: AtRest): unknown => (error as { explanation?: unknown } | null | undefined)?.explanation ?? error;

/** `row` is the row as it stands now. When it has moved since the press came to rest, it knows better. */
export function wordOf({ outcome, outcomeUnknown, materialized }: Row, atRest: AtRest): Word {
  if (outcomeUnknown) return { ended: 'noAnswer', why: LOST_CONTACT };
  if (outcome === 'superseded') return { ended: 'noAnswer', why: NOT_FOLLOWED };
  if (materialized === false) return { ended: 'failed', why: NOTHING_RAN };
  const { transition, effectStatus } = atRest;
  const hasMoved = transition.outcome !== outcome || transition.outcomeUnknown !== outcomeUnknown;
  // An empty reason, such as the text of an answer without a body, can count as nothing said.
  if (!hasMoved && effectStatus === 'refused') return { ended: 'failed', why: faultOf(atRest) || REFUSED };
  if (outcome === 'rejected') return { ended: 'failed', why: REFUSED };
  return outcome === 'rolled-back' ? { ended: 'failed', why: TAKEN_BACK } : { ended: 'done' };
}
