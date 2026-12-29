/**
 * The session's no, in the words of the list. One job: say each condition under the name that it is about. So what
 * hides that name hides its values here too, whoever has hidden it.
 */
import type { Reason } from '../traverse/inside.js';

/** That it is a no is said by where this stands. Of the conditions, only what does not hold is in the way. */
export function whyOf({ ok: _no, evidence, ...why }: Reason & { readonly ok?: false }): object {
  if (!evidence) return why;
  const missing = evidence.filter(({ result }) => !result);
  return { ...why, evidence: missing.map(({ key, op, threshold, actualSummary }) => ({ [key]: { [op]: threshold, is: actualSummary } })) };
}
