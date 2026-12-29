import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { attempt, faultsTo } from '../../src/live-controls/faults.js';

test('a fault is told, and stops nobody', () => {
  const heard: unknown[] = [];
  const fault = new Error('no');
  const broken = () => {
    throw fault;
  };
  assert.equal(attempt(broken, (each) => heard.push(each)), undefined);
  assert.deepEqual(heard, [fault]);
  assert.equal(attempt(() => 7, () => assert.fail('told')), 7);
});

test('nor does one who listens and breaks', () => {
  faultsTo(() => {
    throw new Error('the listener');
  })('a fault');
});

test('nor does one who breaks a moment later, such as one that tells a server', async () => {
  const loose: unknown[] = [];
  const hears = (reason: unknown) => void loose.push(reason);
  process.on('unhandledRejection', hears);
  faultsTo((() => Promise.reject(new Error('no line'))) as never)('a fault');
  await new Promise((resolve) => setTimeout(resolve, 5));
  process.off('unhandledRejection', hears);
  assert.deepEqual(loose, []);
});

test('without one who listens, it stands in the console', () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {});
  faultsTo()('a fault');
  assert.deepEqual(said.mock.calls, [['The live controls in the action list:', 'a fault']]);
  said.mockRestore();
});
