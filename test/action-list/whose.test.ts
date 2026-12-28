import { expect, it } from 'vitest';
import { isSurelyOf } from '../../src/action-list/whose.js';
import { attributionOf } from '../../src/traverse/attribution.js';

const cause = { kind: 'fired', principal: 'agent' } as const;
const press = (writes: string[] | undefined, basis: Parameters<typeof attributionOf>[0] = 'queue-order') => ({
  writes,
  row: { attribution: attributionOf(basis, 'agent'), cause },
});
const isSure = (own: ReturnType<typeof press>, names: string[], ...atWork: ReturnType<typeof press>[]) => isSurelyOf(own, names, atWork);

it('is sure when the session has seen it', () => {
  expect(isSure(press([], 'handler-window'), ['order'], press(['order']))).toBe(true);
});

it('is sure of the only press at work that writes just this', () => {
  expect(isSure(press(['order']), ['order'])).toBe(true);
  expect(isSure(press(['order']), ['order', 'euros'], press(['mail']))).toBe(true);
});

it('is sure of a change that somebody has only reported, and of one that nobody has pressed anything for', () => {
  expect(isSure(press([], 'unknown'), ['order'], press(['order']))).toBe(true);
  const { row, writes } = press(['order'], 'signature-match');
  const madeUp = { writes, row: { ...row, cause: { ...cause, principal: 'unknown', inferred: true } } } as const;
  expect(isSurelyOf(madeUp, ['mail'], [])).toBe(true);
});

it('is not sure while one is at work that has not said what it writes, as that one can write anything', () => {
  expect(isSure(press(['order'], 'signature-match'), ['order'], press(undefined))).toBe(false);
  expect(isSure(press(['order'], 'signature-match'), ['order'], press([]))).toBe(true); // this one has said that it writes nothing
  expect(isSure(press(['order'], 'handler-window'), ['order'], press(undefined))).toBe(true); // the session has seen it
});

it('is not sure when it was only the next one in line, or looked like it', () => {
  expect(isSure(press(['order'], 'signature-match'), ['mail'])).toBe(false);
  expect(isSure(press(['order'], 'signature-match'), ['order'], press(['order', 'mail']))).toBe(false);
  expect(isSure(press(['order', 'euros']), ['order'])).toBe(false); // not all that it writes
  expect(isSure(press(['order']), ['mail'])).toBe(false);
  for (const nothing of [[], undefined]) expect(isSure(press(nothing), ['order'])).toBe(false);
  expect(isSure(press(['order']), ['order'], press(['order', 'mail']))).toBe(false); // another one can have done it
});
