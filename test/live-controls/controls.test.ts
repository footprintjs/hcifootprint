import { expect, it } from 'vitest';
import type { LiveControl, NotOffered } from '../../src/action/inside.js';
import type { ActionBindingRef, ActionOffer } from '../../src/index.js';
import { createControls } from '../../src/live-controls/controls.js';
import type { Standing } from '../../src/live-controls/needs.js';
import type { Control } from '../../src/live-controls/types.js';

type Answer = ActionOffer | NotOffered | Error;
const offer = (inputMode = 'open') => ({ inputMode }) as ActionOffer;

/** A runtime of which only the offers are there, and a list that writes down who comes and goes. */
function desk() {
  const answers = new Map<ActionBindingRef, Answer>();
  const live = new Map<ActionBindingRef, LiveControl>();
  const log: string[] = [];
  const standings = new Map<string, () => Standing>();
  const nameOf = (binding: unknown) => (binding as { name: string }).name;
  const controls = createControls(
    {
      controls: () => [...live.values()],
      offerFor(_, binding) {
        const answer = answers.get(binding)!;
        if (answer instanceof Error) throw answer;
        return answer;
      },
    },
    {
      comes: ({ binding }) => (log.push(`${nameOf(binding)} comes`), { binding, name: nameOf(binding) } as unknown as Control),
      goes: ({ name }) => void log.push(`${name} goes`),
      put({ name }, given, standing) {
        log.push(`${name} in${given ? '' : ', without an offer'}`);
        standings.set(name, standing);
        return () => void log.push(`${name} out`);
      },
    },
  );
  function connect(name: string, answer: Answer, input?: () => unknown) {
    const binding = { name } as unknown as ActionBindingRef;
    live.set(binding, { binding, input } as LiveControl);
    answers.set(binding, answer);
    return { binding, says: (next: Answer) => void answers.set(binding, next), disconnect: () => void live.delete(binding) };
  }
  const after = (act: () => void) => (act(), log.splice(0));
  return { ...controls, connect, after, standingOf: (name: string) => standings.get(name)!() };
}

it('each stands in the list once, and a new offer takes the place of the old one', () => {
  const { refresh, connect, after, standingOf } = desk();
  const orders = connect('orders', offer());
  expect(after(refresh)).toEqual(['orders comes', 'orders in']);
  expect(after(refresh)).toEqual([]);
  orders.says(offer());
  expect(after(refresh)).toEqual(['orders in', 'orders out']);
  orders.says('off');
  expect(after(refresh)).toEqual([]); // it stays, and says why it cannot be done
  expect(standingOf('orders')).toEqual({ why: 'off' });
  orders.disconnect();
  expect(after(refresh)).toEqual(['orders out', 'orders goes']);
});

it('one that breaks stands in the way of nobody else', () => {
  const { refresh, connect, after, standingOf } = desk();
  const fault = new Error('a reader broke');
  connect('form', fault);
  connect('orders', offer());
  expect(after(refresh)).toEqual(['form comes', 'orders comes', 'form in, without an offer', 'orders in']);
  expect(standingOf('form')).toEqual({ fault });
});

it('when something else stands in it, it is another action, also when the runtime knows nothing of that', () => {
  const { refresh, connect, after, standingOf } = desk();
  let name: unknown = 'Ann';
  const form = connect('form', offer('bound'), () => ({ name }));
  expect(after(refresh)).toEqual(['form comes', 'form in']);
  expect(after(refresh)).toEqual([]);
  name = 'Bob';
  expect(after(refresh)).toEqual(['form in', 'form out']);
  name = () => 'nobody can look into this';
  expect(after(refresh)).toEqual([]);
  expect(standingOf('form')).toEqual({ fault: expect.any(TypeError) });
  name = 'Bob';
  expect(after(refresh)).toEqual([]); // the same as before
  form.says(offer('bound'));
  expect(after(refresh)).toEqual(['form in', 'form out']);
});

it('one that nobody has looked for yet is found, and then nothing is looked for twice', () => {
  const { comeAndGo, find, connect, after } = desk();
  const orders = connect('orders', offer());
  expect(after(() => expect(find(orders.binding)).toMatchObject({ name: 'orders' }))).toEqual(['orders comes']);
  expect(after(() => void find(orders.binding))).toEqual([]);
  orders.disconnect();
  expect(after(comeAndGo)).toEqual(['orders goes']);
});

it('all of them can go at once', () => {
  const { refresh, takeAllOut, connect, after } = desk();
  connect('orders', offer());
  connect('form', 'off');
  refresh();
  expect(after(takeAllOut).slice(-4)).toEqual(['orders out', 'orders goes', 'form out', 'form goes']);
});
