/** What was put on the page anew. Whoever has seen a button can tell by it whether it is still the one that it was. */
import { expect, it } from 'vitest';
import { Renewals } from '../src/registry/renewals.js';

it('gives a higher number each time, and nothing to a name that it has never heard', () => {
  const renewals = new Renewals();
  expect([renewals.count, renewals.lastOf('desk.pay')]).toEqual([0, 0]);
  renewals.renew('desk.pay');
  expect([renewals.count, renewals.lastOf('desk.pay')]).toEqual([1, 1]);
  renewals.renew('desk.pay');
  expect([renewals.count, renewals.lastOf('desk.pay')]).toEqual([2, 2]);
});

it('what stands in a place is there anew with it, however deep, and nothing beside it', () => {
  const renewals = new Renewals();
  renewals.renew('desk.sure');
  const isAnew = (name: string) => renewals.lastOf(name) > 0;
  expect(['desk.sure', 'desk.sure.remove', 'desk.sure.list.drop'].map(isAnew)).toEqual([true, true, true]);
  expect(['desk', 'desk.pay', 'desk.surely', 'sure', 'logout', ''].map(isAnew)).toEqual([false, false, false, false, false, false]);
});

it('the later one of a name and the places around it counts', () => {
  const renewals = new Renewals();
  for (const name of ['desk', 'desk.sure', 'desk.sure.remove', 'desk.sure']) renewals.renew(name);
  expect([renewals.lastOf('desk.sure.remove'), renewals.lastOf('desk.pay')]).toEqual([4, 1]);
});
