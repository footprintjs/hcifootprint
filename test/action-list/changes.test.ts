import type { CommitBundle } from 'foottrace';
import { expect, it } from 'vitest';
import { changesOf } from '../../src/action-list/changes.js';
import { insideOf } from '../../src/traverse/inside.js';
import { createSession } from './shop.js';

/** The commits that the session writes for these reports. */
function commitsOf(reports: readonly Record<string, unknown>[], options: { start?: Record<string, unknown>; redactedKeys?: string[] } = {}) {
  const { start = {}, ...rest } = options;
  const session = createSession({ state: start, ...rest });
  for (const report of reports) session.updateState(report);
  return insideOf(session).commits() as readonly CommitBundle[];
}

it('a value that is written anew', () => {
  const [first] = commitsOf([{ order: 'A-17', euros: 5 }]);
  expect(changesOf(first, {})).toEqual({ order: 'A-17', euros: 5 });
});

it('a list that grows is told as a whole, also when it was there before the first commit', () => {
  const start = { lines: ['a', 'b'] };
  const [first, second] = commitsOf([{ lines: ['a', 'b', 'c'] }, { lines: ['a', 'b', 'c', 'd'] }], { start });
  const one = changesOf(first, start);
  expect(one).toEqual({ lines: ['a', 'b', 'c'] });
  expect(changesOf(second, one)).toEqual({ lines: ['a', 'b', 'c', 'd'] });
});

it('what is hidden in the log stays hidden, also in a list that grows', () => {
  const options = { start: { card: ['4111'] }, redactedKeys: ['card'] };
  const [first, second] = commitsOf([{ card: ['4111', '5500'] }, { card: ['4111', '5500', '6011'] }], options);
  const one = changesOf(first, { card: 'REDACTED' });
  expect(JSON.stringify([one, changesOf(second, one)])).not.toMatch(/4111|5500|6011/);
});
