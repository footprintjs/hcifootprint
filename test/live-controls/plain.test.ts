import assert from 'node:assert/strict';
import { test } from 'vitest';
import { textOf } from '../../src/live-controls/plain.js';

test('equal values have the same text, and nothing has none', () => {
  assert.equal(textOf({ rows: ['a'] }), textOf({ rows: ['a'] }));
  assert.notEqual(textOf({ rows: ['a'] }), textOf({ rows: ['b'] }));
  assert.equal(textOf(undefined), undefined);
  assert.equal(textOf(null), 'null');
  assert.equal(textOf(new Date(0)), '"1970-01-01T00:00:00.000Z"');
  assert.equal(textOf(Object.assign(Object.create(null), { a: 1 })), '{"a":1}');
});

test('what would look the same as another one is refused, also deep inside', () => {
  const odd = [new Set(['a']), new Map(), () => 1, Symbol('a'), 1n, new (class Row {})(), { rows: new Set() }, [new Map()], { a: { b: () => 1 } }];
  for (const value of odd) assert.throws(() => textOf(value), TypeError);
});
