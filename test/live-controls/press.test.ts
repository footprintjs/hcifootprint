import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createTrail } from 'foottrailjs';
import { pressOf } from '../../src/live-controls/press.js';
import type { Control } from '../../src/live-controls/types.js';

const control = {} as Control;
function press() {
  const trail = createTrail();
  const step = trail.begin('sort', { by: 'user', reads: [] });
  return { press: pressOf(control, step), row: () => trail.steps()[0]!, trail };
}

test('what it has changed is told once', () => {
  const { press: own, row, trail } = press();
  own.has('sort', 'price');
  assert.deepEqual(row().changed, []);
  own.land();
  own.land();
  assert.deepEqual([row().changed, row().ended, own.hasTold('sort')], [['sort'], 'at work', true]);
  assert.equal(row().entries.length, 1);
  own.has('rows', ['a']);
  own.ends({ changes: own.rest() });
  assert.deepEqual([row().changed, row().ended, trail.state()], [['sort', 'rows'], 'done', { sort: 'price', rows: ['a'] }]);
});

test('each end is told in the words of the list', () => {
  const endOf = (told: object) => {
    const { press: own, row } = press();
    own.ends(told);
    const { ended, why, incomplete } = row();
    return [ended, why, incomplete];
  };
  assert.deepEqual(endOf({ changes: {} }), ['done', undefined, undefined]);
  assert.deepEqual(endOf({}), ['done', undefined, ['changed']]);
  assert.deepEqual(endOf({ failed: 'no', changes: {} }), ['failed', 'no', undefined]);
  assert.deepEqual(endOf({ refused: new Error('It is gone'), changes: {} }), ['failed', 'It is gone', undefined]);
  assert.deepEqual(endOf({ noAnswer: 'Nobody knows' }), ['no answer', 'Nobody knows', ['changed']]);
  assert.deepEqual(endOf({ noAnswer: 'Nobody knows', changes: {} }), ['no answer', 'Nobody knows', undefined]);
});
