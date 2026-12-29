import { expect, it } from 'vitest';
import { insideOf } from '../../src/action/inside.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';
import { controlFor } from '../../src/live-controls/control.js';

/** What the runtime knows of one control. */
function live(settle?: object, at: object = { node: 'table', instance: 'orders' }) {
  const runtime = createActionRuntime();
  connectAction(runtime, defineAction('table.sort', { does: 'Sort', invocation: 'inputless', mutate: () => 1, settle } as never) as never, at as never);
  return insideOf(runtime).controls()[0]!;
}
const never = () => expect.unreachable('a fault');
const sort = { reads: ['table.filter'], writes: ['table.sort', 'theme'] };

it('has a name of its own, and so has each of its keys', () => {
  const { name, reads, writes, keys } = controlFor(live(sort), {}, never);
  expect([name, reads, writes]).toEqual(['table.sort[orders]', ['orders.table.filter'], ['orders.table.sort', 'orders.theme']]);
  expect(keys.get('orders.table.sort')).toBe('table.sort');
});

it('the app can name them itself', () => {
  const stateName = (key: string) => (key === 'theme' ? key : `t1/${key}`);
  const { name, writes } = controlFor(live(sort), { actionName: () => 'sort orders #1', stateName }, never);
  expect([name, writes]).toEqual(['sort orders %231', ['t1/table.sort', 'theme']]);
  const some = { actionName: () => undefined, stateName: (key: string) => (key === 'theme' ? key : undefined) };
  expect(controlFor(live(sort), some, never)).toMatchObject({ name: 'table.sort[orders]', writes: ['orders.table.sort', 'theme'] });
});

it('what the app has not said stays unsaid', () => {
  const { name, reads, writes, keys } = controlFor(live(undefined, { node: 'page' }), {}, never);
  expect([name, reads, writes, keys.size]).toEqual(['table.sort[page]', undefined, undefined, 0]);
  expect(controlFor(live({ reads: ['a'] }), {}, never)).toMatchObject({ reads: ['orders.a'], writes: undefined });
});

it('where a name of the app breaks, it goes by the one that it would have without it', () => {
  const faults: unknown[] = [];
  const broken = () => {
    throw new Error('no name');
  };
  const { name, writes } = controlFor(live({ writes: ['theme'] }), { actionName: broken, stateName: broken }, (fault) => faults.push(fault));
  expect([name, writes, faults.length]).toEqual(['table.sort[orders]', ['orders.theme'], 2]);
});
