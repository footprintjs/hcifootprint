import { expect, it } from 'vitest';
import { wordOf, type AtRest } from '../../src/action-list/word.js';

type Row = Parameters<typeof wordOf>[0];
const row = (outcome: Row['outcome'], more: Partial<Row> = {}): Row => ({ outcome, ...more });
const rest = (transition: Row, more: Partial<AtRest> = {}): AtRest => ({ transition, effectStatus: 'performed', ...more });

it('worked', () => {
  expect(wordOf(row('committed'), rest(row('committed')))).toEqual({ ended: 'done' });
  expect(wordOf(row('committed'), rest(row('committed'), { effectStatus: 'unobservable' }))).toEqual({ ended: 'done' });
});

it('nobody knows: lost contact, or nobody followed it', () => {
  const lost = row('committed', { outcomeUnknown: true });
  expect(wordOf(lost, rest(lost, { effectStatus: 'unobservable' })).ended).toBe('noAnswer');
  expect(wordOf(row('superseded'), rest(row('superseded'))).ended).toBe('noAnswer');
});

it('nothing ran, so it did not work', () => {
  const none = row('committed', { materialized: false });
  expect(wordOf(none, rest(none))).toEqual({ ended: 'failed', why: 'No function of the app is connected to it, so nothing ran.' });
});

it('failed, with the reason of the app where there is one', () => {
  const own = row('committed');
  const fault = new Error('no money');
  expect(wordOf(own, rest(own, { effectStatus: 'refused', error: fault }))).toEqual({ ended: 'failed', why: fault });
  for (const error of [undefined, null, '', 0, false, { explanation: '' }])
    expect(wordOf(own, rest(own, { effectStatus: 'refused', error }))).toEqual({ ended: 'failed', why: 'It broke, or the app refused it.' });
});

it('a no of the session itself is told in its words: a check that did not hold, or what came from outside', () => {
  const own = row('committed');
  const error = { reason: 'VERIFY_FAILED', explanation: 'Still 3 in the cart.' };
  expect(wordOf(own, rest(own, { effectStatus: 'refused', error })).why).toBe('Still 3 in the cart.');
});

it('a row that has moved since it came to rest knows better', () => {
  expect(wordOf(row('rolled-back'), rest(row('committed'))).why).toBe('It broke, or the app took it back.');
  expect(wordOf(row('rejected'), rest(row('pending'))).why).toBe('It broke, or the app refused it.');
  const refused = rest(row('committed', { outcomeUnknown: true }), { effectStatus: 'refused' });
  expect(wordOf(row('committed'), refused)).toEqual({ ended: 'done' });
});
