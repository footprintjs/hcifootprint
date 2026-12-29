/** The same with a real React tree: with controls that connect in an effect, and with the library's own hook. */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createActions, createTrail } from 'foottrailjs';
import { composeActionInvocation, connectAction, createActionRuntime, defineAction, type ActionRuntime } from '../../src/index.js';
import { useActionBinding } from '../../src/react/index.js';
import { createElement, StrictMode, useEffect, useRef, useSyncExternalStore } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { z } from 'zod';
import { joinLiveControls } from '../../src/action-list/index.js';
import { linesOf, settled } from './app/helpers.js';
import { createStore } from './app/view.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const realError = console.error;
console.error = (...said: unknown[]) => void (String(said[0]).startsWith('react-test-renderer is deprecated') || realError(...said));

const verified = () => ({ status: 'verified', evidence: 'yes' }) as const;

function page() {
  const store = createStore();
  const trail = createTrail();
  const list = createActions(trail);
  const runtime = createActionRuntime();
  const joined = joinLiveControls(runtime, list, { valueFor: () => store.get().theme });
  store.subscribe(joined.heard);
  const settle = { reads: ['theme'], writes: ['theme'], onReturn: verified };
  const mutate = (theme: string) => store.set({ theme: theme as never });
  const choose = defineAction('theme.choose', { does: 'Choose a theme', invocation: 'scalar', inputSchema: z.string(), mutate, settle });
  return { store, trail, list, runtime, choose };
}
function render(element: Parameters<typeof create>[0]): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => void (tree = create(createElement(StrictMode, null, element), { createNodeMock: () => ({ kind: 'button' }) })));
  return tree;
}

test('controls that connect in an effect: strict mode mounts them twice, and one of each stands in the list', async () => {
  const { store, trail, list, runtime, choose } = page();
  let rendered = 0;
  function Page({ runtime }: { runtime: ActionRuntime }) {
    const { theme } = useSyncExternalStore(store.subscribe, store.get);
    const press = useRef<(theme: string) => unknown>(() => assert.fail('not connected'));
    useEffect(() => {
      const control = connectAction(runtime, choose, { node: 'page', coverage: 'verifiable', invokedBy: 'user' });
      press.current = control.invoke;
      return control.disconnect;
    }, [runtime]);
    rendered += 1;
    return createElement('button', { onClick: () => press.current('dark') }, theme);
  }
  const tree = render(createElement(Page, { runtime }));
  assert.deepEqual(list.offers('agent').map(({ action }) => action), ['theme.choose[page]']);
  act(() => tree.root.findByType('button').props.onClick());
  assert.deepEqual(tree.root.findByType('button').children, ['dark']);

  const agent = list.agent();
  agent.look();
  await act(async () => void assert.equal((await agent.ask('theme.choose[page]', 'light')).ended, 'done'));
  assert.deepEqual(tree.root.findByType('button').children, ['light']);
  assert.deepEqual(linesOf(trail), ['user theme.choose[page]: done [page.theme]', 'agent theme.choose[page]: done [page.theme]']);
  assert.ok(rendered >= 3);

  act(() => tree.unmount());
  assert.deepEqual(list.offers('agent'), []);
});

interface Props {
  readonly onPress: (theme: string) => unknown;
}
const adapter = {
  composeInvocation: (props: Props, invoke: never) => ({ ...props, onPress: composeActionInvocation(props.onPress, invoke) }),
  resolve: (_: Props, host: object) => ({ kind: 'resolved', interactive: host, valueElement: host }),
  readCoverage: () => 'verifiable',
  readEnabled: () => true,
};

test('the hook of the library: its presses stand in the trail as unknown, as it cannot say who presses', async () => {
  const { store, trail, list, runtime, choose } = page();
  function Button({ onPress }: Props) {
    const { theme } = useSyncExternalStore(store.subscribe, store.get);
    const binding: any = useActionBinding(runtime, choose, { onPress }, adapter as never, { node: 'page' } as never);
    return createElement('button', { ref: binding.ref, ...binding.hostProps }, theme);
  }
  const tree = render(createElement(Button, { onPress: (theme) => store.set({ theme: theme as never }) }));
  const press = (theme: string) => act(() => void tree.root.findByType('button').props.onPress(theme));
  press('dark');
  await settled();
  assert.deepEqual(linesOf(trail), ['unknown theme.choose[page]: done [page.theme]?'], 'and `onReturn` is never asked, so its end is not proven');

  const agent = list.agent();
  agent.look();
  await act(async () => void assert.equal((await agent.ask('theme.choose[page]', 'light')).ended, 'done'));
  assert.deepEqual(tree.root.findByType('button').children, ['light']);
  assert.deepEqual(linesOf(trail).at(-1), 'agent theme.choose[page]: done [page.theme]');

  assert.equal(agent.look().offers.length, 1);
  act(() => store.set({ form: { status: 'open' } })); // another part of the page has changed, and the button is drawn again
  await act(async () => {
    const { refused } = await agent.ask('theme.choose[page]', 'dark');
    assert.equal(refused, 'gone on', 'with `readEnabled` and without `availabilityKey`, each new drawing is a new offer');
  });
  act(() => tree.unmount());
});

test('the hook with `onInvocation` and an `availabilityKey`: what a press has changed is known, and an offer lives on', async () => {
  const { store, trail, list, runtime, choose } = page();
  const options = { node: 'page', availabilityKey: 'on', onInvocation: (_: unknown, effects: { settle(proof: unknown): void }) => effects.settle(verified()) };
  function Button({ onPress }: Props) {
    const { theme } = useSyncExternalStore(store.subscribe, store.get);
    const binding: any = useActionBinding(runtime, choose, { onPress }, adapter as never, options as never);
    return createElement('button', { ref: binding.ref, ...binding.hostProps }, theme);
  }
  const tree = render(createElement(Button, { onPress: (theme) => store.set({ theme: theme as never }) }));
  act(() => void tree.root.findByType('button').props.onPress('dark'));
  await settled();
  assert.deepEqual(linesOf(trail), ['unknown theme.choose[page]: done [page.theme]']);

  const agent = list.agent();
  agent.look();
  act(() => store.set({ form: { status: 'open' } }));
  await act(async () => void assert.equal((await agent.ask('theme.choose[page]', 'light')).ended, 'done'));
  act(() => tree.unmount());
});
