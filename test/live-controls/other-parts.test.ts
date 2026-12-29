/** The other parts of the runtime, and other things that live in the same list. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createActions, createTrail } from 'foottrailjs';
import { beginWalk, connectAction, createActionRuntime, defineAction, defineJourneyMap, type ActionBindingRef } from '../../src/index.js';
import { joinActionList, joinLiveControls } from '../../src/action-list/index.js';
import { z } from 'zod';
import { createJoinedApp } from './app/app.js';
import { createServer, linesOf } from './app/helpers.js';

test('an agent that the app drives itself, through a port or a walk, stands in the trail too', async () => {
  const { server } = createServer();
  const { runtime, openTable, trail, does } = createJoinedApp(server);
  openTable('orders');
  const port = runtime.forPrincipal('agent');
  port.invoke(port.offers(does.sort)[0] as never, { table: 'orders', column: 'price' } as never);
  const { completed } = await beginWalk(runtime, 'agent').run([{ action: does.filter as never, input: { table: 'orders', text: 'late' } }]);
  assert.ok(completed);
  assert.deepEqual(linesOf(trail), [
    'agent table.sort[orders]: done [orders.table.sort]',
    'agent table.filter[orders]: done [orders.table.filter, orders.table.rows]',
  ]);
});

test('what the person set for the next turn, and all other questions to the runtime, work as before', async () => {
  const trail = createTrail();
  const list = createActions(trail);
  const runtime = createActionRuntime();
  joinLiveControls(runtime, list);
  const range = defineAction('range.set', {
    does: 'Show these days',
    invocation: 'scalar',
    inputSchema: z.string(),
    mutate: (days: string) => days,
    settle: {
      evidence: { kind: 'days' },
      onReturn: (outcome) => (outcome.status === 'performed' ? { status: 'verified', evidence: outcome.produced } : undefined),
    },
  });
  const ranges = runtime.declareContext({ id: 'ranges', from: [range], key: () => 'days', identity: (value) => String(value), fold: 'latest-per-key' });
  connectAction(runtime, range, { node: 'chart', instance: 'sales', coverage: 'verifiable', invokedBy: 'user' }).invoke('May');
  assert.deepEqual(ranges.entries().map(({ value }) => value), ['May']);
  assert.equal(runtime.transitions({ instance: 'sales' })[0]!.attribution.principal, 'user');
  assert.deepEqual(runtime.kindGovernance().kindsSeen, ['days']);
  const agent = list.agent();
  agent.look();
  const heard = await agent.ask('range.set[sales]', 'June');
  // It has proven something, and not said what it writes. So its proof is all that an agent hears of it.
  assert.deepEqual([heard.ended, heard.say, 'changes' in heard && heard.changes], ['done', 'June', 'not known']);
});

test('the controls of two conversations stand beside each other', async () => {
  const trail = createTrail();
  const list = createActions(trail);
  const sort = defineAction('table.sort', {
    does: 'Sort',
    invocation: 'inputless',
    mutate: () => 1,
    settle: { reads: ['table.sort'], writes: ['table.sort'], onReturn: () => ({ status: 'verified', evidence: 1 }) },
  });
  function join(chat: string) {
    const runtime = createActionRuntime();
    const { leave } = joinLiveControls(runtime, list, {
      actionName: ({ instance }) => `table.sort[${chat} ${instance}]`,
      stateName: (key, { instance }) => `${chat}.${instance}.${key}`,
      valueFor: () => chat,
    });
    return { runtime, leave };
  }
  const [one, two] = [join('c1'), join('c2')];
  const at = { node: 't', instance: 'orders', coverage: 'verifiable', invokedBy: 'user' } as const;
  connectAction(one.runtime, sort, at).invoke();
  connectAction(two.runtime, sort, at).invoke();
  assert.deepEqual(trail.state(), { 'c1.orders.table.sort': 'c1', 'c2.orders.table.sort': 'c2' });
  one.leave();
  assert.deepEqual(trail.state(), { 'c2.orders.table.sort': 'c2' });
  assert.deepEqual(list.offers('agent').map(({ action }) => action), ['table.sort[c2 orders]']);
});

test('one definition on two controls: the name says which one, and the function hears only the input', async () => {
  const { server } = createServer();
  const { list, openTable, trail } = createJoinedApp(server);
  openTable('orders');
  openTable('customers');
  const agent = list.agent();
  agent.look();
  const heard = await agent.ask('table.sort[orders]', { table: 'customers', column: 'name' });
  // It did not do what its name says. The runtime does not notice that either, and the trail tells what has really changed.
  assert.deepEqual('changes' in heard && heard.changes, { 'customers.table.sort': { column: 'name', descending: false }, 'orders.table.sort': null });
  assert.deepEqual(linesOf(trail), ['agent table.sort[orders]: done [customers.table.sort, orders.table.sort]']);
});

test('the app can compare the name with the input, in front of the list', async () => {
  const { server } = createServer();
  const names = new Map<string, ActionBindingRef>();
  const { list, openTable } = createJoinedApp(server, {
    actionName(binding) {
      const name = `${binding.definition.definitionId}[${binding.instance ?? binding.node}]`;
      names.set(name, binding);
      return name;
    },
    front: (own) => ({
      ...own,
      add: (name, action) =>
        own.add(name, { ...action, check: ({ input }) => input?.table !== names.get(name)!.instance && `This one is for the table ${names.get(name)!.instance}.` }),
    }),
  });
  openTable('orders');
  const agent = list.agent();
  agent.look();
  const heard = await agent.ask('table.sort[orders]', { table: 'customers', column: 'name' });
  assert.deepEqual([heard.refused, heard.why], ['does not fit', ['This one is for the table orders.']]);
  assert.equal((await agent.ask('table.sort[orders]', { table: 'orders', column: 'name' })).ended, 'done');
});

test('a session and live controls stand in one list, also with the same words for their actions', async () => {
  const trail = createTrail();
  const list = createActions(trail);
  const pages = { table: { does: 'A table', actions: { sort: { does: 'Sort all of the page', writes: [] } } } };
  const session = defineJourneyMap('shop', { pages }).createSession({ node: 'table', state: {}, onWarn: () => {} });
  let sorted = 0;
  session.registerActions('table', { handlers: { sort: () => void (sorted += 1) } });
  joinActionList(session, list as never);
  const sort = defineAction('table.sort', { does: 'Sort this one', invocation: 'inputless', mutate: () => 2 });
  const runtime = createActionRuntime();
  joinLiveControls(runtime, list);
  connectAction(runtime, sort, { node: 'table', coverage: 'verifiable' });
  const names = list.offers('agent').map(({ action }) => action);
  assert.ok(names.includes('table.sort') && names.includes('table.sort[table]'), String(names));
  const agent = list.agent();
  agent.look();
  await agent.ask('table.sort');
  await agent.ask('table.sort[table]');
  assert.deepEqual([sorted, linesOf(trail)], [1, ['agent table.sort: done []', 'agent table.sort[table]: done []?']]);
});

test('a list that a page has put rules in front of is asked like any other', () => {
  const trail = createTrail();
  const list = createActions(trail);
  const runtime = createActionRuntime();
  joinLiveControls(runtime, { ...list, add: (name, action) => (name.startsWith('secret') ? { remove() {} } : list.add(name, action)) });
  for (const id of ['secret', 'open']) connectAction(runtime, defineAction(id, { does: id, invocation: 'scalar', inputSchema: z.string(), mutate: (_: string) => 1 }), { node: 'n', coverage: 'verifiable', invokedBy: 'user' }).invoke('a');
  assert.deepEqual(list.offers('agent').map(({ action }) => action), ['open[n]']);
  assert.equal(trail.steps().length, 2, 'a press of a person is written down all the same');
});
