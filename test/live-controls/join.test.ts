import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinLiveControls, type LiveControlsOptions } from '../../src/action-list/index.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';

const verified = { onReturn: () => ({ status: 'verified', evidence: 'yes' }) as const };
function page(options: LiveControlsOptions = {}) {
  const state: Record<string, unknown> = { theme: 'light' };
  const trail = createTrail();
  const list = createActions(trail);
  const runtime = createActionRuntime();
  const toggle = defineAction('theme.toggle', {
    does: 'Toggle',
    invocation: 'inputless',
    mutate: () => void (state.theme = state.theme === 'light' ? 'dark' : 'light'),
    settle: { reads: ['theme'], writes: ['theme'], ...verified },
  });
  const connect = (node = 'page') => connectAction(runtime, toggle, { node, coverage: 'verifiable', invokedBy: 'user' });
  const join = () => joinLiveControls(runtime, list, { valueFor: (key) => state[key], ...options });
  const lines = () => trail.steps().map(({ action, by, ended, changed }) => `${by.kind} ${action}: ${ended} ${changed}`);
  return { state, trail, list, runtime, connect, join, lines };
}

it('a press of a person stands in the record, and an agent can do the same', async () => {
  const { join, connect, list, lines } = page();
  join();
  connect().invoke();
  const agent = list.agent();
  expect(agent.look().state).toEqual({ 'page.theme': 'dark' });
  expect(await agent.ask('theme.toggle[page]')).toMatchObject({ ended: 'done', say: 'yes', changes: { 'page.theme': 'light' } });
  expect(lines()).toEqual(['unknown joined: done page.theme', 'user theme.toggle[page]: done page.theme', 'agent theme.toggle[page]: done page.theme']);
});

it('it can come after the controls, and tells what stood there then', () => {
  const { join, connect, list, trail, state } = page();
  const control = connect();
  control.invoke();
  join();
  expect(trail.state()).toEqual({ 'page.theme': 'dark' }); // at once, before anybody looks
  expect(list.offers('agent').map(({ action }) => action)).toEqual(['theme.toggle[page]']);
  control.invoke();
  expect([trail.steps().length, state.theme]).toEqual([2, 'light']);
});

it('when it leaves, the app goes on, and the list holds nothing of it that nobody follows', () => {
  const { join, connect, list, runtime, trail, state } = page();
  const joined = join();
  const control = connect();
  control.invoke();
  joined.leave();
  joined.leave();
  expect([list.offers('agent'), trail.state()]).toEqual([[], {}]);
  const steps = trail.steps().length;
  control.invoke();
  connect('other').invoke();
  joined.heard();
  list.agent().look();
  expect([state.theme, trail.steps().length, runtime.transitions().length]).toEqual(['dark', steps, 3]);
});

it('it stands in a list once, and can come back when it has left', () => {
  const { join, connect, trail } = page();
  const joined = join();
  expect(join).toThrow('this runtime is in that action list already. Join it once.');
  joined.leave();
  join();
  joined.leave(); // the first one has gone already, and takes nobody's place away
  expect(join).toThrow('Join it once.');
  connect().invoke();
  expect(trail.steps().filter(({ action }) => action === 'theme.toggle[page]')).toHaveLength(1);
});

it('nothing that breaks beside the app stops a control', () => {
  const faults: unknown[] = [];
  const broken = () => {
    throw new Error('no');
  };
  const { join, connect, list, state, lines } = page({ actionName: broken, noted: broken, onFault: (fault) => faults.push(fault) });
  join();
  connect().invoke();
  expect([state.theme, faults.length, list.offers('agent').length]).toEqual(['dark', 1, 1]);
  expect(lines().at(-1)).toBe('user theme.toggle[page]: done page.theme');
});

it('a list that takes nothing stops no control either', () => {
  const { runtime, connect, state } = page();
  const faults: unknown[] = [];
  const full = createActions(createTrail());
  const broken = () => {
    throw new Error('the list is full');
  };
  const control = connect();
  joinLiveControls(runtime, { ...full, add: broken }, { onFault: (fault) => faults.push(String(fault)) }).leave();
  joinLiveControls(runtime, { ...full, add: broken, begin: broken }, { onFault: (fault) => faults.push(String(fault)) });
  control.invoke();
  expect([state.theme, new Set(faults)]).toEqual(['dark', new Set(['Error: the list is full'])]);
});

it('what a press closes goes as its work, also when nobody can say what stood there', () => {
  const { join, connect, runtime, list, trail } = page({ valueFor: undefined });
  join();
  const inner = connect('inner');
  inner.invoke();
  const close = defineAction('close', { does: 'Close it', invocation: 'inputless', mutate: () => inner.disconnect(), settle: { writes: ['open'], ...verified } });
  connectAction(runtime, close, { node: 'page', coverage: 'verifiable', invokedBy: 'user' }).invoke();
  expect(trail.steps().map(({ action, changed }) => [action, changed])).toEqual([['theme.toggle[inner]', ['inner.theme']], ['close[page]', ['inner.theme', 'page.open']]]);
  expect(list.offers('agent').map(({ action }) => action)).toEqual(['close[page]']);
});

it('only a runtime of this library can be joined', () => {
  const { list } = page();
  expect(() => joinLiveControls({} as never, list)).toThrow(/the very runtime/);
});
