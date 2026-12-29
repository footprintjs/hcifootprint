/**
 * The row that a press names. One job: what stands against it on a node with rows. It only looks.
 */
import type { FireResult } from '../atom/types.js';

/** All the rows that are there, and who says so. */
export interface Rows {
  readonly keys: readonly string[];
  /** `selector`: the app has said which ones exist. `mounted-window`: these are only the ones that are on the page now. */
  readonly enumeration: 'selector' | 'mounted-window';
}

/** How many names an answer tells. */
const MOST_NAMES = 50;

/** `undefined`: the row is there. It is looked for among all of them, so row 51 can be pressed although no answer names it. */
export function rowRefusal(
  { keys, enumeration }: Rows,
  instance: string | undefined,
): Extract<FireResult, { reason: 'INSTANCE_REQUIRED' | 'INSTANCE_UNKNOWN' }> | undefined {
  const known = { instances: keys.slice(0, MOST_NAMES), instancesTotal: keys.length };
  if (instance === undefined) return { ok: false, reason: 'INSTANCE_REQUIRED', ...known };
  if (keys.includes(instance)) return undefined;
  // A row that is not on the page now can exist all the same.
  return { ok: false, reason: 'INSTANCE_UNKNOWN', ...known, verdict: enumeration === 'selector' ? 'never-existed' : 'unsupported' };
}
