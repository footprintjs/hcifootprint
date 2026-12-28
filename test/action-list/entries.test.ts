import { expect, it } from 'vitest';
import { createEntries } from '../../src/action-list/entries.js';
import type { Affordance } from '../../src/index.js';
import { Renewals } from '../../src/registry/renewals.js';

const action = (id: string, on: string[] = []) => ({ id, on }) as unknown as Affordance;

function book() {
  const lines: string[] = [];
  const renewals = new Renewals();
  const entries = createEntries(({ id }) => {
    lines.push(`+${id}`);
    return () => void lines.push(`-${id}`);
  });
  const match = (actions: Parameters<typeof entries.match>[0]) => entries.match(actions, renewals);
  return { match, renewals, lines: () => lines.splice(0) };
}

it('puts in what is declared, once', () => {
  const { match, lines } = book();
  const both = { open: action('open'), pay: action('pay') };
  match(both);
  match(both);
  match({ ...both });
  expect(lines()).toEqual(['+open', '+pay']);
});

it('follows what comes and goes, and one that was declared anew is another one', () => {
  const { match, lines } = book();
  const open = action('open');
  match({ open, pay: action('pay') });
  lines();
  match({ open, pay: action('pay'), send: action('send') });
  expect(lines()).toEqual(['-pay', '+pay', '+send']);
  match({ open });
  expect(lines()).toEqual(['-pay', '-send']);
  match({});
  expect(lines()).toEqual(['-open']);
});

it('one that was put on the page anew is another one, and the others stay', () => {
  const { match, renewals, lines } = book();
  const actions = { 'desk.open': action('desk.open'), 'desk.sure.pay': action('desk.sure.pay') };
  match(actions);
  lines();
  renewals.renew('desk.sure');
  match(actions);
  expect(lines()).toEqual(['-desk.sure.pay', '+desk.sure.pay']);
  renewals.renew('other');
  match(actions);
  expect(lines()).toEqual([]);
});

it('an action of the root is another one when one of its pages is entered', () => {
  const { match, renewals, lines } = book();
  const actions = { help: action('help', ['desk', 'shop']), leave: action('leave', ['shop']) };
  match(actions);
  lines();
  renewals.renew('desk');
  match(actions);
  expect(lines()).toEqual(['-help', '+help']);
  match(actions);
  expect(lines()).toEqual([]);
});
