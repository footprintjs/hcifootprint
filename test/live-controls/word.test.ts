import assert from 'node:assert/strict';
import { test } from 'vitest';
import { ActionInputValidationError } from '../../src/index.js';
import { wordOf } from '../../src/live-controls/word.js';

const performed = { invocationStatus: 'performed', effectStatus: 'unverified' } as const;

test('what the app has proven is done, all of it, also when the function broke after it', () => {
  const proven = { effectStatus: 'verified', evidence: { ok: true } } as const;
  assert.deepEqual(wordOf({ ...performed, ...proven }), { ended: 'done', say: { ok: true }, changed: 'all' });
  assert.equal(wordOf({ invocationStatus: 'failed', error: new Error('late'), ...proven }).ended, 'done');
});

test('it came back, and nobody has said what came of it', () => {
  assert.deepEqual(wordOf(performed), { ended: 'done' });
});

test('a no that the function has brought back says that nothing has happened', () => {
  assert.deepEqual(wordOf({ ...performed, effectStatus: 'refused', reason: 'Too much' }), { ended: 'failed', why: 'Too much', changed: 'nothing' });
});

test('a function that broke can have done anything, also when the app calls that a refusal', () => {
  const error = new Error('no line');
  assert.deepEqual(wordOf({ invocationStatus: 'failed', effectStatus: 'unverified', error }), { ended: 'failed', why: error });
  assert.deepEqual(wordOf({ invocationStatus: 'failed', effectStatus: 'refused', error, reason: 'It broke' }), { ended: 'failed', why: 'It broke' });
});

test('when it never began, the reason holds nothing of what a person has typed', () => {
  const refused = { invocationStatus: 'refused', effectStatus: 'refused' } as const;
  const noOf = (source: 'bound' | 'caller') => new ActionInputValidationError({ definitionId: 'pay' } as never, {} as never, source, ['4111 is no card']);
  assert.deepEqual(wordOf({ ...refused, error: noOf('bound') }), { ended: 'refused', why: 'What stands in the control does not fit yet.' });
  assert.deepEqual(wordOf({ ...refused, error: noOf('caller') }), { ended: 'refused', why: 'What was handed over does not fit.' });
  assert.deepEqual(wordOf({ ...refused, error: new Error('4111 broke') }), { ended: 'refused', why: 'What stands in the control could not be read.' });
  assert.equal(wordOf({ invocationStatus: 'failed', effectStatus: 'unverified', error: noOf('caller') }).ended, 'failed'); // thrown by the function itself
});

test('an empty reason does not look as if it had worked', () => {
  for (const reason of [undefined, null, '', 0, false]) assert.match(String(wordOf({ ...performed, effectStatus: 'refused', reason }).why), /did not say why/);
  assert.match(String(wordOf({ invocationStatus: 'failed', effectStatus: 'unverified', error: undefined }).why), /did not say why/);
});

test('a reason that is an object is told as a text', () => {
  const { why } = wordOf({ ...performed, effectStatus: 'refused', reason: { code: 7 } });
  assert.ok(why instanceof Error);
  assert.equal(why.message, '{"code":7}');
});

test('nobody will hear any more how it ended', () => {
  const given = (authority: object) => String(wordOf({ ...performed, effectStatus: 'abandoned', authority: authority as never }).why);
  assert.equal(given({ kind: 'cancelled', reason: 'The page was closed.' }), 'The page was closed.');
  assert.match(given({ kind: 'cancelled', reason: '' }), /cancelled/);
  assert.match(given({ kind: 'deadline', deadlineAt: 1 }), /the time for it is over/);
  assert.match(given({ kind: 'evidence-exhausted', sources: [] }), /nobody is left/);
  assert.equal(wordOf({ ...performed, effectStatus: 'abandoned' }).ended, 'noAnswer');
});

test('a reason that nobody can write down is still the end of it', () => {
  const itself: Record<string, unknown> = {};
  itself.of = itself;
  const { proxy: letGo, revoke } = Proxy.revocable({}, {});
  revoke();
  for (const reason of [itself, { cents: 5n }, 5n, letGo]) {
    assert.deepEqual(wordOf({ invocationStatus: 'failed', effectStatus: 'unverified', error: reason }), { ended: 'failed', why: 'It broke, and did not say why.' });
  }
});
