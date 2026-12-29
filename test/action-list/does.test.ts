import { expect, it } from 'vitest';
import { doesOf } from '../../src/action-list/does.js';

const pay = { description: 'Pay' };

it('the words of the app are enough when it has said no more', () => {
  expect([doesOf(pay), doesOf({ ...pay, effect: { writes: ['paid'] } }, {})]).toEqual(['Pay', 'Pay']);
  expect(doesOf(pay, { mayInvoke: ['human', 'agent'], decisionOwner: 'either' })).toBe('Pay');
});

it('says where it leads, and that it is for a person to decide or to do', () => {
  expect(doesOf({ ...pay, effect: { navigatesTo: 'done' } })).toBe('Pay (leads to the page "done")');
  expect(doesOf({ ...pay, humanDecides: { about: 'which card' } })).toBe('Pay (a person decides)');
  expect(doesOf(pay, { decisionOwner: 'human' })).toBe('Pay (a person decides)');
  expect(doesOf(pay, { mayInvoke: ['human'] })).toBe('Pay (not meant for an agent)');
  expect(doesOf({ ...pay, effect: { navigatesTo: 'done' }, humanDecides: {} }, { mayInvoke: ['human'] })).toBe(
    'Pay (leads to the page "done"; a person decides; not meant for an agent)',
  );
});
