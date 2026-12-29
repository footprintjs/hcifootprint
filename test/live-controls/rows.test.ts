import assert from 'node:assert/strict';
import { test } from 'vitest';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';
import { whenSettled, whenThrough } from '../../src/live-controls/rows.js';
import type { Made } from '../../src/action/inside.js';

const verified = { onReturn: () => ({ status: 'verified', evidence: 'yes' }) as const };
function press(mutate: () => unknown, settle: object, keep = 200) {
  const runtime = createActionRuntime({ history: { keep } });
  const definition = defineAction('go', { does: 'Go', invocation: 'inputless', mutate, settle: { writes: ['a'], ...settle } });
  const control = connectAction(runtime, definition, { node: 'n', coverage: 'verifiable' });
  const made = control.invoke() as unknown as Made;
  return { runtime, control, made };
}

test('what is over at once is said at once', () => {
  const { runtime, made } = press(() => 1, verified);
  const row = whenThrough(runtime, made);
  assert.ok(!(row instanceof Promise));
  assert.deepEqual([row.invocationStatus, row.effectStatus, row.evidence], ['performed', 'verified', 'yes']);
});

test('something slow is said when it is through, with what is known by then', async () => {
  for (const keep of [0, 200]) {
    const { runtime, made } = press(async () => 1, verified, keep);
    const row = await whenThrough(runtime, made);
    assert.deepEqual([row.invocationStatus, row.effectStatus, row.evidence], ['performed', 'verified', 'yes'], `keep ${keep}`);
  }
});

test('it does not wait for a proof that is not there', async () => {
  const { runtime, control, made } = press(async () => 1, {});
  const row = await whenThrough(runtime, made);
  assert.deepEqual([row.invocationStatus, row.effectStatus], ['performed', 'unverified']);
  const later = whenSettled(row, made);
  control.settle(made.transition as never, { status: 'refused', reason: 'taken back' });
  const { effectStatus, reason, invocationStatus } = await later;
  assert.deepEqual([invocationStatus, effectStatus, reason], ['performed', 'refused', 'taken back']);
});

test('a function that broke brings its very error', async () => {
  const error = new Error('no');
  const { runtime, made } = press(async () => {
    throw error;
  }, {});
  const row = await whenThrough(runtime, made);
  assert.equal(row.invocationStatus, 'failed');
  assert.equal(row.error, error);
});
