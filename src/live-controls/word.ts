/** How a press has gone, in the words of the list. One job: read it from the two answers that the runtime has for it. */
import { ActionInputValidationError } from '../action/input-validation.js';
import type { ActionAbandonmentAuthority } from '../action/types.js';
import type { Row } from './types.js';

const REFUSED = 'The app has refused it, and did not say why.';
const BROKE = 'It broke, and did not say why.';
const CANCELLED = 'It was cancelled, and nobody has said why.';
const GIVEN_UP = 'Nobody will hear any more whether it happened';

export interface Word {
  /** `refused`: it never began, so nothing has happened. */
  readonly ended: 'done' | 'failed' | 'noAnswer' | 'refused';
  readonly why?: unknown;
  /** The proof of the app, which an agent may hear. */
  readonly say?: unknown;
  /** Of what it says that it writes: `all` is done, or `nothing`. Without it, nobody knows. */
  readonly changed?: 'all' | 'nothing';
}

/** An empty word would count as none, and then it would look as if it had worked. */
function inWords(why: unknown, otherwise: string): unknown {
  if (!why) return otherwise;
  if (typeof why === 'string') return why;
  try {
    return why instanceof Error ? why : new Error(JSON.stringify(why)); // as an error, so that a trail that hides something keeps it to itself
  } catch {
    return otherwise; // nobody can look at it, and the press has ended all the same
  }
}
function givenUp(authority: ActionAbandonmentAuthority | undefined): unknown {
  if (authority?.kind === 'cancelled') return inWords(authority.reason, CANCELLED);
  return `${GIVEN_UP}: ${authority?.kind === 'deadline' ? 'the time for it is over' : 'nobody is left to say it'}.`;
}
/** What a person has typed is private, and an error can hold it. So this says no more than where the trouble is. */
function whyNeverBegan(error: unknown): string {
  if (!(error instanceof ActionInputValidationError)) return 'What stands in the control could not be read.';
  return error.source === 'bound' ? 'What stands in the control does not fit yet.' : 'What was handed over does not fit.';
}

/**
 * What the app has proven goes first, as a function can come back before the work is done, or break after it.
 *
 * When the function broke, nobody knows how far it came, also when the app calls that a refusal: a lost answer looks the same.
 * So only a refusal that the function has brought back says that nothing has happened.
 */
export function wordOf({ invocationStatus, effectStatus, error, evidence, reason, authority }: Row): Word {
  if (effectStatus === 'verified') return { ended: 'done', say: evidence, changed: 'all' };
  if (effectStatus === 'abandoned') return { ended: 'noAnswer', why: givenUp(authority) };
  if (invocationStatus === 'refused') return { ended: 'refused', why: whyNeverBegan(error) };
  if (invocationStatus === 'failed') return { ended: 'failed', why: inWords(reason ?? error, BROKE) };
  if (effectStatus === 'refused') return { ended: 'failed', why: inWords(reason, REFUSED), changed: 'nothing' };
  return { ended: 'done' }; // it came back, and nobody has said what came of it
}
