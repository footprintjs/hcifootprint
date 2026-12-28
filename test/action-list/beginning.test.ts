import { expect, it } from 'vitest';
import { beginningOf, nameFor, nameOf } from '../../src/action-list/beginning.js';
import type { Affordance, TransitionRecord } from '../../src/index.js';
import { attributionOf } from '../../src/traverse/attribution.js';

const row = (more: Partial<TransitionRecord>) =>
  ({ id: 'pay#4', fromNode: 'desk', cause: { kind: 'fired', principal: 'user' }, attribution: attributionOf('caller-asserted', 'user'), ...more }) as TransitionRecord;

it('is named after the action, or after what the app says of it', () => {
  const cause = { kind: 'stimulus', principal: 'unknown' } as const;
  expect(nameOf({ cause: { ...cause, kind: 'fired', affordanceId: 'desk.pay' } })).toBe('desk.pay');
  expect(nameOf({ cause: { ...cause, stimulus: 'push' } })).toBe('push');
  expect(nameOf({ cause })).toBe('stimulus');
});

it('goes by no name where the session has only seen a change, and by its own where a click was seen', () => {
  const cause = { kind: 'fired', affordanceId: 'desk.pay', inferred: true } as const;
  expect(nameOf({ cause: { ...cause, principal: 'unknown' } })).toBe('unknown');
  expect(nameOf({ cause: { ...cause, principal: 'user' } })).toBe('desk.pay');
});

it('has no signs and no words in its name that mean something in a record', () => {
  expect(nameFor('desk.pay/refund#7~a')).toBe('desk.pay-refund-7-a');
  expect(['joined', 'outside', 'desk.joined', 'joined.up'].map(nameFor)).toEqual(['joined-', 'outside-', 'desk.joined', 'joined.up']);
});

it('says who, with what, where, and how sure the session is', () => {
  const pay = { effect: { reads: ['order'], writes: ['paid'] } } as Affordance;
  expect(beginningOf(row({ payload: 5, instance: 'A', toNode: 'done' }), pay)).toEqual({
    by: 'user',
    input: { payload: 5, instance: 'A' },
    reads: ['order'],
    writes: ['paid'],
    about: { transitionId: 'pay#4', certainty: 'observed', page: 'done' },
  });
});

it('has the words that the action had then, as another part can stand there by now', () => {
  const cause = { kind: 'fired', principal: 'user', affordanceId: 'desk.pay', does: 'Pays order A-17 back' } as const;
  expect(beginningOf(row({ cause }), { description: 'Pays order B-20 back' } as Affordance)).toMatchObject({ does: 'Pays order A-17 back' });
  // What nobody was seen to press has neither a name nor words.
  expect(beginningOf(row({ cause: { ...cause, inferred: true, principal: 'unknown' } }), undefined)).not.toHaveProperty('does');
});

it('is a copy, so nobody can change by it what a function gets', () => {
  const payload = { card: '4111' };
  (beginningOf(row({ payload }), undefined).input as { payload: typeof payload }).payload.card = 'hidden';
  expect(payload).toEqual({ card: '4111' });
  const cannotBeCopied = { go: () => {} };
  expect(beginningOf(row({ payload: cannotBeCopied }), undefined).input).toEqual({ payload: cannotBeCopied });
});

it('leaves out what nobody has said', () => {
  const said = beginningOf(row({ attribution: attributionOf('signature-match', 'unknown') }), undefined);
  expect(said).toEqual({ by: 'unknown', about: { transitionId: 'pay#4', certainty: 'inferred', page: 'desk' } });
  expect(said).not.toHaveProperty('input');
});
