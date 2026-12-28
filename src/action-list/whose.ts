/** Whose change it was. One job: say whether the session could be sure, or only took the likeliest press. */
import type { TransitionRecord } from '../atom/types.js';
import { soleSignatureMatch } from '../traverse/attribution.js';

const GUESSES: readonly string[] = ['queue-order', 'signature-match'];

interface Press {
  readonly row: Pick<TransitionRecord, 'attribution' | 'cause'>;
  /** What the app has said that it writes. */
  readonly writes: readonly string[] | undefined;
}

/** The session has seen a change, and taken the likeliest action for it. Nobody has seen anybody do that. */
export const isMadeUp = ({ cause }: Pick<TransitionRecord, 'cause'>): boolean => cause.inferred === true && cause.principal === 'unknown';

/**
 * An app that reports its state after each change does not say whose change it was. It is this press's when it holds all
 * that this one says it writes, and no other press at work writes any of it.
 */
export function isSurelyOf<Some extends Press>(press: Some, names: readonly string[], atWork: readonly Some[]): boolean {
  if (isMadeUp(press.row) || !GUESSES.includes(press.row.attribution.basis)) return true;
  if (atWork.some(({ writes }) => writes === undefined)) return false; // it has not said so, and can have written anything
  const candidates = [press, ...atWork].map((candidate) => ({ candidate, writes: candidate.writes ?? [] }));
  return soleSignatureMatch(candidates, names, true) === press;
}
