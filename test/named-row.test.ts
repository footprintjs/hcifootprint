/** The row that a press names, by itself. How a session comes by its rows is told in its own tests. */
import { expect, it } from 'vitest';
import { rowRefusal } from '../src/traverse/named-row.js';

const rows = (total: number, enumeration: 'selector' | 'mounted-window' = 'selector') => ({ keys: Array.from({ length: total }, (_, n) => `row-${n + 1}`), enumeration });

it('says nothing against a row that is there, also when no answer would name it', () => {
  expect(rowRefusal(rows(2), 'row-2')).toBeUndefined();
  expect(rowRefusal(rows(51), 'row-51')).toBeUndefined();
});

it('asks which one, and names fifty of them at most', () => {
  expect(rowRefusal(rows(2), undefined)).toEqual({ ok: false, reason: 'INSTANCE_REQUIRED', instances: ['row-1', 'row-2'], instancesTotal: 2 });
  const many = rowRefusal(rows(51), undefined)!;
  expect([many.instances.length, many.instances.at(-1), many.instancesTotal]).toEqual([50, 'row-50', 51]);
});

it('only the app can say that a row does not exist: one that is not on the page now may be there all the same', () => {
  expect(rowRefusal(rows(1), 'row-9')).toEqual({ ok: false, reason: 'INSTANCE_UNKNOWN', instances: ['row-1'], instancesTotal: 1, verdict: 'never-existed' });
  expect(rowRefusal(rows(1, 'mounted-window'), 'row-9')).toMatchObject({ verdict: 'unsupported' });
});
