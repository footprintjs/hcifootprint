/** A person and an agent act in between each other, on two tables and a form. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createJoinedApp } from './app/app.js';
import { createServer, linesOf, NO, settled, shortOf, YES } from './app/helpers.js';

function start(options: Parameters<typeof createJoinedApp>[1] = {}) {
  const { server, replies, asked } = createServer();
  const app = createJoinedApp(server, options);
  return { ...app, replies, asked, orders: app.openTable('orders'), customers: app.openTable('customers'), form: app.openForm() };
}
const GONE_ON = ['gone on', 'You have not seen how things are now. Look for this action by its name first.'];

test('each press is one step, with who, how it ended, and what it has changed', () => {
  const { orders, customers, trail } = start();
  orders.sort('price');
  customers.sort('name', true);
  orders.choose('a', 'b');
  orders.filter('late');
  assert.deepEqual(linesOf(trail), [
    'user table.sort[orders]: done [orders.table.sort]',
    'user table.sort[customers]: done [customers.table.sort]',
    'user table.choose[orders]: done [orders.table.rows]',
    'user table.filter[orders]: done [orders.table.filter, orders.table.rows]',
  ]);
  assert.deepEqual(trail.state(), {
    'orders.table.sort': { column: 'price', descending: false },
    'orders.table.filter': 'late',
    'orders.table.rows': [],
    'customers.table.sort': { column: 'name', descending: true },
    'customers.table.filter': '',
    'customers.table.rows': [],
    'form.status': 'open',
  });
});

test('an agent does the same thing through the list, and hears what it has changed', async () => {
  const { list, trail, store } = start();
  const agent = list.agent();
  agent.look();
  const answer = await agent.ask('table.sort[customers]', { table: 'customers', column: 'name' });
  assert.deepEqual(shortOf(answer), ['done', { 'customers.table.sort': { column: 'name', descending: false } }]);
  assert.deepEqual(store.get().tables.customers!.sort, { column: 'name', descending: false });
  assert.deepEqual(linesOf(trail), ['agent table.sort[customers]: done [customers.table.sort]']);
});

test('a value that changes between look and ask stops an agent, and what it does not use does not', async () => {
  const { list, orders, customers } = start();
  const agent = list.agent();
  agent.look();
  customers.sort('price');
  assert.equal((await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })).ended, 'done');
  orders.sort('name');
  assert.deepEqual(shortOf(await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })), GONE_ON);
  assert.deepEqual(agent.look('table.sort[orders]').state['orders.table.sort' as never], { column: 'name', descending: false });
  assert.equal((await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })).ended, 'done');
});

test('so does a change that nobody has pressed, and it stands there as unknown', async () => {
  const { list, store, trail } = start();
  const agent = list.agent();
  agent.look();
  store.setTable('orders', { sort: { column: 'price', descending: true } });
  assert.deepEqual(shortOf(await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })), GONE_ON);
  assert.deepEqual(linesOf(trail), ['unknown unknown: done [orders.table.sort]']);
});

test('the same action pressed in the same moment: the person goes through, and the agent has to look again', async () => {
  const { list, orders, trail, store } = start();
  const agent = list.agent();
  agent.look();
  const asked = agent.ask('table.sort[orders]', { table: 'orders', column: 'date' });
  orders.sort('name');
  assert.equal((await asked).ended, 'done');
  assert.deepEqual(store.get().tables.orders!.sort!.column, 'name', 'the agent was first, and the person has the last word');

  orders.sort('price');
  const late = agent.ask('table.sort[orders]', { table: 'orders', column: 'date' });
  assert.deepEqual(shortOf(await late), GONE_ON);
  assert.equal(store.get().tables.orders!.sort!.column, 'price');
  assert.deepEqual(linesOf(trail), [
    'agent table.sort[orders]: done [orders.table.sort]',
    'user table.sort[orders]: done [orders.table.sort]',
    'user table.sort[orders]: done [orders.table.sort]',
  ]);
});

test('two agents: the second hears that things have gone on, until it has looked', async () => {
  const { list, trail } = start();
  const [one, two] = [list.agent({ kind: 'agent', run: 'one' }), list.agent({ kind: 'agent', run: 'two' })];
  one.look();
  two.look();
  const sort = { table: 'orders', column: 'date' };
  assert.equal((await one.ask('table.sort[orders]', sort)).ended, 'done');
  assert.equal((await one.ask('table.sort[orders]', sort)).ended, 'done', 'its own change is no news to it');
  assert.deepEqual(shortOf(await two.ask('table.sort[orders]', sort)), GONE_ON);
  two.look();
  assert.equal((await two.ask('table.sort[orders]', sort)).ended, 'done');
  assert.deepEqual(trail.steps().filter(({ by }) => by.kind === 'agent').map(({ by }) => by.run), ['one', 'one', 'two']);
});

test('a form at the server: others go on meanwhile, and its end says what became of it', async () => {
  const { form, orders, trail, replies, list } = start();
  void form.submit({ name: 'Ann', amount: 5 });
  assert.deepEqual(linesOf(trail), ['user form.submit[form]: at work [form.status]']);
  orders.sort('price');
  const agent = list.agent();
  agent.look();
  assert.equal((await agent.ask('table.filter[orders]', { table: 'orders', text: 'late' })).ended, 'done');
  await replies(YES);
  assert.deepEqual(linesOf(trail), [
    'user form.submit[form]: done [form.status, form.receipt]',
    'user table.sort[orders]: done [orders.table.sort]',
    'agent table.filter[orders]: done [orders.table.filter, orders.table.rows]',
  ]);
  assert.deepEqual(trail.state(), { ...trail.state(), 'form.receipt': 'R-1' });
});

test('an agent hears a no of the server in its own words, and what stands there now', async () => {
  const { list, trail, replies } = start();
  const agent = list.agent();
  agent.look();
  const asked = agent.ask('form.submit[form]', { name: 'Ann', amount: 500 });
  await settled();
  await replies(NO);
  assert.deepEqual(shortOf(await asked), ['failed', { 'form.status': 'open' }, 'Too much for one order.']);
  assert.deepEqual(linesOf(trail), ['agent form.submit[form]: failed (Too much for one order.) [form.status]']);
});

test('while the form is at work, an agent that has not seen it is stopped, and one that has goes on', async () => {
  const { list, form, replies, asked } = start();
  const agent = list.agent();
  agent.look();
  void form.submit({ name: 'Ann', amount: 5 });
  assert.deepEqual(shortOf(await agent.ask('form.submit[form]', { name: 'Bob', amount: 6 })), GONE_ON);
  assert.equal(asked(), 1);
  assert.equal(agent.look().state['form.status' as never], 'sending');
  const both = agent.ask('form.submit[form]', { name: 'Bob', amount: 6 });
  await settled();
  assert.equal(asked(), 2, 'it has seen that one is at work, and nobody has forbidden a second one');
  await replies(YES);
  await replies(NO);
  assert.equal((await both).ended, 'failed');
});

test('a table that goes away takes its actions and its values along, also in the middle', async () => {
  const { list, orders, trail, store } = start();
  const agent = list.agent();
  agent.look();
  orders.close();
  assert.equal((await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })).refused, 'no such action');
  assert.throws(() => orders.sort('price'), /disconnected/);
  assert.deepEqual(Object.keys(trail.state()), ['customers.table.sort', 'customers.table.filter', 'customers.table.rows', 'form.status']);
  // Of the press after that nothing has run. So it is no step, as it is no row of the runtime.
  assert.deepEqual(linesOf(trail), ['unknown unknown: done [orders.table.sort, orders.table.filter, orders.table.rows]']);
  assert.equal(store.get().tables.orders, undefined);
});

test('a table that comes back under the same name is another one, so an agent has to look again', async () => {
  const { list, orders, openTable } = start();
  const agent = list.agent();
  agent.look();
  orders.close();
  openTable('orders');
  assert.deepEqual(shortOf(await agent.ask('table.sort[orders]', { table: 'orders', column: 'date' })), GONE_ON);
});

test('a form that closes while it is at work still says how it ended', async () => {
  const { form, trail, replies } = start();
  void form.submit({ name: 'Ann', amount: 5 });
  form.close();
  await replies(YES);
  assert.deepEqual(linesOf(trail), ['user form.submit[form]: done [form.status, form.receipt]']);
});
