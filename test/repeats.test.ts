/** A press that comes a second time, by itself: the books of the session are stand-ins here. */
import { expect, it, vi } from 'vitest';
import type { Affordance, ConcurrencyPolicy, TransitionRecord } from '../src/index.js';
import { HOW_TO_REPEAT, HOW_TO_REPEAT_UNKNOWN, OnceLedger } from '../src/traverse/once.js';
import { repeatFor, type Before } from '../src/traverse/repeats.js';
import { HOW_TO_SETTLE, repeatOf } from '../src/traverse/single-flight.js';

const pay = (concurrency?: ConcurrencyPolicy) => ({ id: 'pay', concurrency }) as Affordance;
const nobody = { flights: [], receipts: new OnceLedger(), rows: [], isUnknown: () => false };
const at = { actionId: 'pay', instance: undefined, render: undefined };
const after = (action: Affordance, before: Partial<Before>) => repeatFor(action, () => repeatOf(action, {}, false), { ...nobody, ...before });

function done(asOfIndex = 0) {
  const receipts = new OnceLedger();
  receipts.note({ ...at, transitionId: 'pay#1', asOfIndex });
  return { receipts };
}
const atWork = { flights: [['pay#1', at]] as const };
const by = (principal: string) => ({ id: `other#${principal}`, attribution: { principal, basis: 'asserted' } }) as unknown as TransitionRecord;

it('says nothing of an action whose app says nothing of repeats, and does not even look', () => {
  const ask = vi.fn();
  for (const action of [pay(), pay({ mode: 'parallel' })]) expect(repeatFor(action, ask, { ...nobody, ...atWork, ...done() })).toEqual({});
  expect(ask).not.toHaveBeenCalled();
});

it('one at a time: held back until the first one has come to rest', () => {
  const pending = { ok: false, reason: 'PRIOR_FIRE_PENDING', affordanceId: 'pay', pendingTransitionId: 'pay#1', scope: 'action', howToSettle: HOW_TO_SETTLE };
  for (const mode of ['single-flight', 'once'] as const) expect(after(pay({ mode }), { ...atWork, ...done() })).toEqual({ refusal: pending });
  expect(after(pay({ mode: 'single-flight' }), done())).toEqual({});
});

it('only once: held back after that too, and it says when nobody knows whether the first one happened', () => {
  const again = { ok: false, reason: 'DUPLICATE_EXECUTION', affordanceId: 'pay', priorTransitionId: 'pay#1', scope: 'action' };
  const once = pay({ mode: 'once' });
  expect(after(once, {})).toEqual({});
  expect(after(once, done())).toEqual({ refusal: { ...again, howToRepeat: HOW_TO_REPEAT } });
  expect(after(once, { ...done(), isUnknown: (id) => id === 'pay#1' })).toEqual({ refusal: { ...again, howToRepeat: HOW_TO_REPEAT_UNKNOWN } });
});

it('what a person has done since makes a repeat theirs, and what an agent has done does not', () => {
  const once = pay({ mode: 'once' });
  const rows = [by('user'), by('agent')];
  expect(after(once, { ...done(1), rows }).refusal?.reason).toBe('DUPLICATE_EXECUTION');
  expect(after(once, { ...done(1), rows: [...rows, by('user')] })).toEqual({
    repeated: { priorTransitionId: 'pay#1', personActedSince: { transitionId: 'other#user', basis: 'asserted' } },
  });
});
