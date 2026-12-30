/** What can go wrong, and that nobody hears more than is known. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createActions, createTrail } from 'foottrailjs';
import { connectAction, createActionRuntime, defineAction, type ActionRuntime } from '../../src/index.js';
import { z } from 'zod';
import { joinLiveControls, type LiveControlsOptions } from '../../src/action-list/index.js';
import { createJoinedApp } from './app/app.js';
import { createServer, linesOf, settled, shortOf, YES } from './app/helpers.js';

/** One page with a state that all of its controls share, and whatever controls a test wants. */
function page(options: LiveControlsOptions & { runtime?: ActionRuntime; redact?: string[] } = {}) {
  const state: Record<string, unknown> = { a: 1, b: 1 };
  const faults: unknown[] = [];
  const trail = createTrail({ redact: options.redact ?? [], onFault: (fault) => void faults.push(fault) });
  const list = createActions(trail);
  const runtime = options.runtime ?? createActionRuntime();
  const joined = joinLiveControls(runtime, list, { valueFor: (key) => state[key], stateName: (key) => key, onFault: (fault) => void faults.push(fault), ...options });
  const put = (id: string, mutate: (...given: any[]) => unknown, parts: object = {}, at: object = {}): any =>
    connectAction(
      runtime,
      defineAction(id, { does: id, invocation: 'inputless', settle: { reads: ['a'], writes: ['a'] }, mutate, ...parts } as never) as never,
      { node: 'n', coverage: 'verifiable', invokedBy: 'user', ...at } as never,
    );
  return { state, faults, trail, list, runtime, joined, put };
}
const verified = { reads: ['a'], writes: ['a'], onReturn: () => ({ status: 'verified', evidence: 'yes' }) };

test('a function that throws: the app gets its error as before, and nobody claims that nothing has happened', async () => {
  const { put, trail, list, state } = page();
  const error = new Error('no line');
  const broken = put('send', () => {
    state.a = 2;
    throw error;
  });
  const { whenInvoked } = broken.invoke();
  assert.deepEqual(await whenInvoked.then(({ status, error: thrown }: any) => [status, thrown]), ['failed', error]);
  await settled();
  assert.deepEqual(linesOf(trail), ['user send[n]: failed (no line) [a]?']);
  const agent = list.agent();
  agent.look();
  assert.deepEqual(shortOf(await agent.ask('send[n]')), ['failed', 'not known', 'no line']);
});

test('an answer that nobody can read: it failed, nobody knows how far it came, and what comes later is not its work', async () => {
  const { put, trail, list, state, joined } = page();
  const { proxy: draft, revoke } = Proxy.revocable({}, {});
  revoke();
  const onReturn = ({ status }: { status: string }) => (status === 'performed' ? { status: 'verified', evidence: 'yes' } : undefined);
  const set = put('set', () => ((state.a = 2), draft), { settle: { ...verified, onReturn } });
  set.invoke();
  await settled();
  const agent = list.agent();
  agent.look();
  assert.deepEqual(shortOf(await agent.ask('set[n]')).slice(0, 2), ['failed', 'not known']);
  state.a = 3;
  joined.heard();
  assert.deepEqual(linesOf(trail).map((line) => line.replace(/\(.*\)/, '(…)')), ['user set[n]: failed (…) [a]?', 'agent set[n]: failed (…) []?', 'unknown unknown: done [a]']);
});

test('something that never ends stays at work, stops nobody, and is no guess', async () => {
  const { put, trail, list, state } = page();
  put('hang', () => new Promise(() => {})).invoke();
  put('set', () => void (state.a = 3), { settle: verified }).invoke();
  await settled();
  assert.deepEqual(linesOf(trail), ['user hang[n]: at work []', 'user set[n]: done [a]']);
  const agent = list.agent();
  assert.equal(agent.look().happened[1]!.ended, 'at work');
  assert.equal((await agent.ask('set[n]')).ended, 'done');
});

test('while a press of a person is at work, an agent can do all that this one does not change', async () => {
  const { put, list, state } = page();
  const save = put('save', () => new Promise(() => {}), { settle: { ...verified, reads: ['b'], writes: ['b'] } });
  put('set', () => void (state.a = 2), { settle: verified });
  put('count', () => 1, { settle: { ...verified, reads: ['b'] } });
  const agent = list.agent();
  agent.look();
  save.invoke();
  assert.equal((await agent.ask('set[n]')).ended, 'done');
  assert.equal((await agent.ask('count[n]')).refused, 'gone on', 'what it reads can be another one at any moment');
});

test('what is proven at once is told once', async () => {
  const { put, trail, state } = page();
  put('set', () => void (state.a = 2), { settle: verified }).invoke();
  await settled();
  assert.deepEqual([linesOf(trail), trail.steps()[1]!.entries.length], [['user set[n]: done [a]'], 1]);
});

test('a wrong input never runs: an agent hears what is wrong with it, and leaves no step', async () => {
  const { put, trail, list } = page();
  let ran = 0;
  const pick = put('pick', () => ran++, { invocation: 'scalar', inputSchema: z.object({ row: z.number() }) });
  const agent = list.agent();
  agent.look();
  const heard = await agent.ask('pick[n]', { row: 'three' });
  assert.equal(heard.refused, 'does not fit');
  assert.match(String(heard.why), /expected number/);
  assert.deepEqual([ran, linesOf(trail)], [0, []]);
  const { whenInvoked } = pick.invoke({ row: 'three' });
  assert.equal((await whenInvoked).status, 'refused');
  assert.deepEqual(linesOf(trail), ['user pick[n]: failed (What was handed over does not fit.) []']);
});

test('an agent that is not allowed sees that it is there, and cannot do it', async () => {
  const { put, list, state } = page();
  put('pay', () => void (state.a = 'paid'), { principal: { mayInvoke: ['human'] } });
  const agent = list.agent();
  assert.deepEqual(agent.look().notNow, [{ why: ['The app does not let an agent do this.'], actions: ['pay[n]'] }]);
  assert.equal((await agent.ask('pay[n]')).refused, 'not now');
  assert.equal(state.a, 1);
});

test('a control that is switched off after the look cannot be done, and its reason is told', async () => {
  let isOn = true;
  const { put, list } = page();
  const blockedBecause = { says: 'Choose a row first.', clearedBy: 'user' };
  put('open', () => assert.fail('ran'), { guard: { blockedBecause } }, { enabled: () => isOn });
  const agent = list.agent();
  assert.equal(agent.look().offers.length, 1);
  isOn = false;
  assert.deepEqual(shortOf(await agent.ask('open[n]')), ['not now', blockedBecause]);
});

test('a reader that breaks closes its own kind for agents, and nobody else', async () => {
  const { put, list, faults, state } = page();
  let isBroken = false;
  const enabled = () => {
    if (isBroken) throw new Error('the reader broke');
    return true;
  };
  put('odd', () => 1, {}, { enabled });
  const set = put('set', () => void (state.a = 2), { settle: verified });
  isBroken = true;
  const agent = list.agent();
  const { offers, notNow } = agent.look();
  assert.deepEqual([offers.map(({ action }) => action), notNow[0]!.actions], [['set[n]'], ['odd[n]']]);
  assert.equal((await agent.ask('odd[n]')).refused, 'cannot tell');
  assert.ok(faults.length > 0);
  set.invoke();
  assert.equal(state.a, 2);
});

test('a `valueFor` that breaks: the press goes on, and only this value is unknown', async () => {
  const { put, list, faults, state, trail } = page({
    valueFor: (key) => {
      if (key === 'a') throw new Error('no value');
      return state[key];
    },
  });
  const set = put('set', () => Object.assign(state, { a: 2, b: 2 }), { settle: { ...verified, writes: ['a', 'b'] } });
  set.invoke();
  const agent = list.agent();
  agent.look();
  assert.deepEqual(shortOf(await agent.ask('set[n]')), ['done', { a: null, b: 2 }]);
  assert.deepEqual(trail.steps()[1]!.unseen, ['a']);
  assert.equal(faults.filter((fault) => /no value/.test(String(fault))).length, 1);
});

test('the yes of a person: the page asks for it in front of the list', async () => {
  const { server, replies, asked } = createServer();
  const app = createJoinedApp(server, {
    front: (list) => ({
      ...list,
      add: (name, action) =>
        list.add(name, name.startsWith('form.submit') ? { ...action, confirm: ({ input }) => `Send an order over ${input.amount}?` } : action),
    }),
  });
  const form = app.openForm();
  const agent = app.list.agent();
  agent.look();
  const order = { name: 'Ann', amount: 5 };
  const heard = await agent.ask('form.submit[form]', order);
  assert.deepEqual(shortOf(heard), ['needs a yes', 'Send an order over 5?']);
  assert.equal(asked(), 0);
  const { yes } = heard as { yes(who: { kind: 'user'; id: string }): Promise<typeof heard> };
  const done = yes({ kind: 'user', id: 'ann' });
  await settled();
  await replies(YES);
  assert.equal((await done).ended, 'done');
  assert.equal(app.trail.steps().at(-1)!.approved?.id, 'ann');

  agent.look();
  const second = (await agent.ask('form.submit[form]', order)) as typeof heard & { yes(): Promise<typeof heard> };
  void form.submit(order);
  assert.equal((await second.yes()).refused, 'gone on', 'a person was faster, so this yes counts no more');
  assert.equal(asked(), 1);
});

test('a press inside of a press: two steps, by the one who asked, and each keeps what it has done', async () => {
  const { put, list, state, trail } = page();
  const inner = put('inner', () => void (state.b = 2), { settle: { reads: ['b'], writes: ['b'], onReturn: verified.onReturn } });
  put('outer', () => (inner.invoke(), void (state.a = 2)), { settle: verified });
  const agent = list.agent();
  agent.look();
  assert.deepEqual(shortOf(await agent.ask('outer[n]')), ['done', { a: 2 }]);
  assert.deepEqual(linesOf(trail), ['agent outer[n]: done [a]', 'agent inner[n]: done [b]']);
});

test('what turns out later is a second word on the same step', async () => {
  const { put, list, trail, runtime, state } = page();
  const save = put('save', async () => void (state.a = 2));
  const { transition } = save.invoke();
  await settled();
  assert.deepEqual(linesOf(trail), ['user save[n]: done [a]?']);
  save.settle(transition, { status: 'verified', evidence: 'the server says so' });
  await settled();
  assert.deepEqual(linesOf(trail), ['user save[n]: done [a]']);

  const agent = list.agent();
  agent.look();
  assert.deepEqual(shortOf(await agent.ask('save[n]')), ['done', 'not known']);
  const last = runtime.transitions().at(-1)!;
  save.settle(last.ref, { status: 'refused', reason: 'The server took it back.' });
  await settled();
  assert.deepEqual(linesOf(trail)[1], 'agent save[n]: failed (The server took it back.) []?', 'nobody has said what it had done before that');
  assert.deepEqual(agent.look().happened.map(({ ended, why }) => [ended, why]), [['failed', 'The server took it back.']]);
});

test('given up: nobody will hear any more how it ended', async () => {
  const { put, trail } = page();
  const save = put('save', () => 1);
  const { transition } = save.invoke();
  save.settle(transition, { status: 'abandoned', authority: { kind: 'evidence-exhausted', sources: ['server'] } });
  await settled();
  assert.deepEqual(linesOf(trail), ['user save[n]: no answer (Nobody will hear any more whether it happened: nobody is left to say it.) []?']);
});

test('an app that keeps no history loses nothing in the trail', async () => {
  const { put, trail, state } = page({ runtime: createActionRuntime({ history: { keep: 0 } }) });
  let end!: () => void;
  const slow = put('slow', () => new Promise<void>((resolve) => (end = resolve)), { settle: verified });
  slow.invoke();
  put('set', () => void (state.b = 2), { settle: { ...verified, writes: ['b'] } }).invoke();
  end();
  await settled();
  assert.deepEqual(linesOf(trail), ['user slow[n]: done [a]', 'user set[n]: done [b]']);
});

test('an agent never sends what stood in a form before, also when the app forgets to say that it has changed', async () => {
  const sent: string[] = [];
  let name = 'Ann';
  const { put, list } = page();
  const parts = { invocation: 'scalar', inputSchema: z.object({ name: z.string().min(1) }) };
  const send = put('send', (input: { name: string }) => void sent.push(input.name), parts, { input: () => ({ name }) });
  const agent = list.agent();
  assert.match(agent.look().offers[0]!.does, /sends what stands in the control/);
  name = 'Bob';
  assert.equal((await agent.ask('send[n]')).refused, 'gone on');
  agent.look();
  assert.equal((await agent.ask('send[n]')).ended, 'done');
  assert.deepEqual(sent, ['Bob']);
  name = '';
  agent.look();
  const heard = await agent.ask('send[n]');
  assert.deepEqual([heard.refused, heard.why, sent], ['by the app', ['What stands in the control does not fit yet.'], ['Bob']]);

  let other = 'Cem';
  send.update({ input: () => ({ name: other }) }); // the app looks somewhere else for it from now on
  agent.look();
  other = 'Dan';
  assert.equal((await agent.ask('send[n]')).refused, 'gone on');
});

test('when the controls leave in the middle, what is at work ends without them', async () => {
  const { put, list, trail, joined } = page();
  let end!: () => void;
  const slow = put('slow', () => new Promise<void>((resolve) => (end = resolve)), { settle: verified });
  slow.invoke();
  const agent = list.agent();
  agent.look();
  const asked = agent.ask('slow[n]');
  await settled();
  joined.leave();
  end();
  assert.deepEqual(shortOf(await asked), ['done', 'not known']);
  assert.deepEqual(linesOf(trail), [
    'user slow[n]: no answer (The live controls have left the list, so nobody here follows it any more.) []?',
    'agent slow[n]: done []?',
    'unknown left: done [a]',
  ]);
  assert.deepEqual(trail.state(), {});
});

test('a press inside of a press that takes the controls out of the list: nothing is told after that', () => {
  const { put, trail, state, joined } = page();
  const close = put('close', () => (joined.leave(), void (state.a = 2)), { settle: verified });
  put('outer', () => (close.invoke(), void (state.a = 3)), { settle: verified }).invoke();
  const left = '(The live controls have left the list, so nobody here follows it any more.) []?';
  assert.deepEqual(linesOf(trail), [`user outer[n]: no answer ${left}`, `user close[n]: no answer ${left}`, 'unknown left: done [a]']);
  assert.deepEqual(trail.state(), {});
});

test('what is hidden stays hidden, in the values and in what a function throws', async () => {
  const { put, trail, state, list } = page({ redact: ['card'], valueFor: (key) => state[key], stateName: undefined });
  put('fill', () => void (state.card = '4111'), { settle: { ...verified, writes: ['form.card'] } }, { instance: 'orders' });
  put('pay', () => {
    throw new Error('4111 is no card');
  }).invoke();
  state['form.card'] = '4111';
  await settled();
  const agent = list.agent();
  agent.look();
  await agent.ask('fill[orders]');
  assert.ok(!JSON.stringify([trail.save(), agent.look()]).includes('4111'));
});

test('a plain text that is thrown goes to the agent whole, also where the trail hides a name (the guide says so)', async () => {
  const { put, list } = page({ redact: ['card'] });
  put('pay', () => {
    throw '4111 is no card';
  });
  const agent = list.agent();
  agent.look();
  const { ended, why } = await agent.ask('pay[n]');
  assert.deepEqual([ended, why], ['failed', '4111 is no card']);
});

test('a function that presses another action of the list, and names nobody, passes for a person (the guide says: call the plain function)', async () => {
  const { put, trail, list } = page();
  const paid: number[] = [];
  const pay = list.add('pay', { does: 'Pay', reads: [], writes: [], confirm: () => ['Pay'], run: () => void paid.push(1) });
  put('close', () => pay.press(), { settle: verified });
  const agent = list.agent();
  agent.look();
  await agent.ask('close[n]');
  assert.deepEqual([paid, trail.steps().slice(-2).map(({ action, by }) => `${by.kind} ${action}`)], [[1], ['agent close[n]', 'user pay']]);
});

test('what turns out after the controls have left is told to nobody', async () => {
  const { put, trail, joined } = page();
  const save = put('save', () => 1);
  const { transition } = save.invoke();
  await settled();
  joined.leave();
  save.settle(transition, { status: 'refused', reason: 'The server took it back.' });
  await settled();
  assert.deepEqual(linesOf(trail), ['user save[n]: done []?', 'unknown left: done [a]']);
});
