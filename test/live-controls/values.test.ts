import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Control } from '../../src/live-controls/types.js';
import { createValues } from '../../src/live-controls/values.js';

const controlOf = (instance: string, ...keys: string[]) =>
  ({ binding: { instance }, keys: new Map(keys.map((key) => [`${instance}.${key}`, key])) }) as unknown as Control;
const quiet = () => assert.fail('a fault');

function valuesOf(state: Record<string, unknown>, onFault: (fault: unknown) => void = quiet) {
  const values = createValues((key, { instance }) => {
    const value = state[`${instance}.${key}`];
    if (value instanceof Error) throw value;
    return value;
  }, onFault);
  return { state, values };
}
/** What nobody can say is a symbol for the trail. */
const isUnsaid = (value: unknown) => typeof value === 'symbol';

test('what stands there is told once, and then only what is news', () => {
  const { state, values } = valuesOf({ 'orders.sort': 'price' });
  values.follow(controlOf('orders', 'sort', 'rows'));
  assert.deepEqual(values.news(), {}, 'nobody has told the first ones yet');
  assert.deepEqual(values.firsts(), { 'orders.sort': 'price' }, 'nothing is said of a name without a value');
  assert.deepEqual(values.firsts(), {});
  assert.deepEqual(values.news(), {});
  state['orders.sort'] = 'name';
  state['orders.rows'] = ['a'];
  assert.deepEqual(values.news(), { 'orders.sort': 'name', 'orders.rows': ['a'] });
  assert.deepEqual(values.news(), {});
  delete state['orders.rows'];
  assert.deepEqual(Object.entries(values.news()), [['orders.rows', undefined]]);
});

test('without a reader nothing is made up: nobody can say it, and only a press says that it has changed', () => {
  const values = createValues(undefined, quiet);
  const control = controlOf('orders', 'sort');
  values.follow(control);
  assert.deepEqual([values.firsts(), values.news()], [{}, {}]);
  assert.ok(isUnsaid(values.now(['orders.sort'], control)['orders.sort']));
});

test('what breaks, or is no plain data, counts as unknown, and the app hears it once', () => {
  const faults: unknown[] = [];
  const { state, values } = valuesOf({ 'orders.rows': new Set(['a']) }, (fault) => faults.push(fault));
  values.follow(controlOf('orders', 'rows'));
  assert.ok(isUnsaid(values.firsts()['orders.rows']));
  state['orders.rows'] = new Error('it broke');
  assert.deepEqual(values.news(), {});
  assert.equal(faults.length, 1);
  assert.match(String(faults[0]), /Give a list in the place of a Set/);
  state['orders.rows'] = ['a'];
  assert.deepEqual(values.news(), { 'orders.rows': ['a'] });
  state['orders.rows'] = new Error('again');
  assert.ok(isUnsaid(values.news()['orders.rows']));
  assert.equal(faults.length, 2);
});

test('two controls can share a name, and the one that is left goes on asking', () => {
  const { state, values } = valuesOf({ 'orders.sort': 'price' });
  const [first, second] = [controlOf('orders', 'sort'), controlOf('orders', 'sort')];
  values.follow(first);
  values.follow(second);
  values.firsts();
  values.letGo(first);
  state['orders.sort'] = 'name';
  assert.deepEqual(values.news(), { 'orders.sort': 'name' });
});

test('without a control a name stays as long as the app has a value for it', () => {
  const { state, values } = valuesOf({ 'orders.sort': 'price' });
  const control = controlOf('orders', 'sort');
  values.follow(control);
  values.firsts();
  values.letGo(control);
  assert.deepEqual(values.news(), {});
  state['orders.sort'] = 'name';
  assert.deepEqual(values.news(), { 'orders.sort': 'name' });
  delete state['orders.sort'];
  assert.deepEqual(Object.entries(values.news()), [['orders.sort', undefined]]);
  state['orders.sort'] = 'late';
  assert.deepEqual(values.news(), {}, 'nobody asks for it any more');
});

test('what nobody can say goes with its last control', () => {
  const values = createValues(undefined, quiet);
  const control = controlOf('orders', 'sort');
  values.follow(control);
  values.now(['orders.sort'], control);
  values.letGo(control);
  assert.deepEqual(Object.entries(values.news()), [['orders.sort', undefined]]);
  assert.deepEqual(values.news(), {});
});

test('of what has gone, and was never told, the app is not asked again and again', () => {
  const asked: string[] = [];
  const values = createValues((key) => (asked.push(key), key === 'sort' ? 'price' : undefined), quiet);
  const [empty, untold] = [controlOf('orders', 'rows'), controlOf('orders', 'sort')];
  values.follow(empty);
  values.firsts();
  values.follow(untold);
  for (const gone of [empty, untold]) values.letGo(gone);
  assert.deepEqual([asked.splice(0), values.firsts(), values.news(), asked], [['rows'], {}, {}, []]);
});

test('a press that ends after its control is gone still says what it has done', () => {
  const { state, values } = valuesOf({});
  const control = controlOf('orders', 'sort');
  values.follow(control);
  values.firsts();
  values.letGo(control);
  assert.deepEqual(Object.entries(values.now(['orders.sort'], control)), [['orders.sort', undefined]]);
  state['orders.sort'] = 'price';
  assert.deepEqual(values.now(['orders.sort'], control), { 'orders.sort': 'price' });
  delete state['orders.sort'];
  assert.deepEqual(Object.entries(values.news()), [['orders.sort', undefined]], 'what was told is followed');
});

test('at the end all that was told is taken back', () => {
  const { values } = valuesOf({ 'orders.sort': 'price' });
  values.follow(controlOf('orders', 'sort', 'rows'));
  values.firsts();
  values.follow(controlOf('bills', 'sort'));
  assert.deepEqual(Object.entries(values.close()), [['orders.sort', undefined]], 'and nothing else');
  assert.deepEqual([values.firsts(), values.news()], [{}, {}]);
});
