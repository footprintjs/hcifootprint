import { expect, it } from 'vitest';
import type { Affordance } from '../../src/atom/types.js';
import { createWays, firstSteps } from '../../src/action-list/way.js';

type Said = [on: string, to?: string, writes?: string[]];
const actions = (all: Record<string, Said>): Record<string, Affordance> =>
  Object.fromEntries(Object.entries(all).map(([id, [on, navigatesTo, writes]]) => [id, { id, on: [on], effect: { navigatesTo, writes } } as unknown as Affordance]));

/** A session that stands on `desk`. */
function ways(all: Record<string, Said>, wantsYes: string[] = []) {
  const affordances = actions(all);
  const now = { node: 'desk', count: 0, asked: 0 };
  const wayTo = createWays({
    spec: () => ({ affordances }) as never,
    node: () => now.node,
    renewals: { get count() { return now.count; }, lastOf: () => 0 },
    wantsYes: (id) => (now.asked++, wantsYes.includes(id)),
  });
  return { wayTo, now, wantsYes };
}

it('it is the button that leads there, or the first one on the way', () => {
  const { wayTo } = ways({ toStock: ['desk', 'stock'], toShelf: ['stock', 'shelf'], print: ['stock'], move: ['shelf'] });
  expect([wayTo('print'), wayTo('move')]).toEqual(['toStock', 'toStock']);
});

it('the shortest way counts, and a way in a circle comes to an end', () => {
  const { wayTo } = ways({ toStock: ['desk', 'stock'], back: ['stock', 'desk'], toShelf: ['stock', 'shelf'], jump: ['desk', 'shelf'], move: ['shelf'] });
  expect(wayTo('move')).toBe('jump');
});

it('it never goes by a button that changes something, or that a person has to agree to', () => {
  const all: Record<string, Said> = { remove: ['desk', 'list', ['member']], send: ['desk', 'list'], more: ['desk', 'more', []], toList: ['more', 'list'], print: ['list'] };
  expect(ways(all, ['send']).wayTo('print')).toBe('more');
  const { more: _more, ...without } = all;
  expect(ways(without, ['send']).wayTo('print')).toBeUndefined();
});

it('it says nothing where no way is known', () => {
  const { wayTo } = ways({ toStock: ['desk', 'stock'], move: ['shelf'], print: ['desk'] });
  expect([wayTo('move'), wayTo('print'), wayTo('unheard-of')]).toEqual([undefined, undefined, undefined]);
});

it('it goes by the page that is open now, and by the rules that hold now', () => {
  const { wayTo, now, wantsYes } = ways({ toStock: ['desk', 'stock'], toDesk: ['stock', 'desk'], print: ['stock'], pay: ['desk'] });
  expect(wayTo('print')).toBe('toStock');
  const { asked } = now;
  wayTo('print');
  expect(now.asked).toBe(asked); // a look asks for each action, so it is worked out once
  now.node = 'stock';
  expect([wayTo('print'), wayTo('pay')]).toEqual([undefined, 'toDesk']);
  wantsYes.push('toDesk');
  now.count++;
  expect(wayTo('pay')).toBeUndefined();
});

it('it is quick in a large app', () => {
  const all: Record<string, Said> = {};
  for (let page = 0; page < 300; page++) for (let to = 0; to < 7; to++) all[`${page}-${to}`] = [`p${page}`, `p${(page * 7 + to + 1) % 300}`];
  const started = performance.now();
  expect(firstSteps(Object.values(actions(all)), 'p0').size).toBe(299);
  expect(performance.now() - started).toBeLessThan(500);
});
