import { expect, it } from 'vitest';
import { usesOf } from '../../src/action-list/uses.js';

it('what the app has said, and the names in both kinds of condition', () => {
  const guard = { order: { ne: '' }, card: { exists: true } } as never;
  const enabledWhen = { card: { exists: true }, items: { gt: 0 } } as never;
  const effect = { reads: ['order', 'notes'], writes: ['sent'] };
  expect(usesOf({ effect, guard })).toEqual({ reads: ['order', 'notes', 'card'], writes: ['sent'] });
  expect(usesOf({ effect, guard, enabledWhen })).toEqual({ reads: ['order', 'notes', 'card', 'items'], writes: ['sent'] });
});

it('where the app has not said what it reads, that stays open, also with a condition', () => {
  const condition = { order: { ne: '' } } as never;
  expect(usesOf({ effect: { writes: ['sent'] }, guard: condition, enabledWhen: condition })).toEqual({ reads: undefined, writes: ['sent'] });
  expect(usesOf({})).toEqual({});
  expect(usesOf(undefined)).toEqual({});
});

it('gives lists of its own, so nobody can change by them what the session holds', () => {
  const effect = { reads: ['order'], writes: ['sent'] };
  const uses = usesOf({ effect });
  (uses.reads as string[]).push('x');
  (uses.writes as string[]).push('x');
  expect(effect).toEqual({ reads: ['order'], writes: ['sent'] });
});
