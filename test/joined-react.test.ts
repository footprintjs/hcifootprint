/**
 * The React hook on a joined runtime: a press through the host's own listener is
 * one act in both records, and publishing a control's on/off state is safe in the
 * phase of React's commit the hook publishes from.
 */
import { StrictMode, createElement, useEffect, useReducer } from 'react';
import type { ReactElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { buildNavigationGraph, createActionRuntime, actionCard, defineAction } from '../src/index.js';
import { composeActionInvocation } from '../src/action/host-adapter.js';
import type { ActionHostAdapter, ActionInvocationMiddleware } from '../src/action/host-adapter.js';
import { useActionBinding } from '../src/react/index.js';
import './react-fixture.js';

interface Props { readonly enabled: boolean; readonly onPress: () => void }

const adapter: ActionHostAdapter<Props, object, object, object, ActionInvocationMiddleware<unknown, [], void>, Props> = {
  composeInvocation: (props, invoke) => ({ ...props, onPress: composeActionInvocation(props.onPress, invoke) }),
  resolve: (_props, host) => ({ kind: 'resolved', interactive: host }),
  readEnabled: (context) => context.props.enabled,
  readCoverage: () => 'executable',
};

const inviteCard = actionCard('team.invite', { does: 'Invite a teammate', input: 'none', concurrency: { mode: 'once' } });

function setup() {
  const session = buildNavigationGraph('team', {
    pages: { team: { cards: [inviteCard] } },
  }).createSession({ node: 'team', onWarn: () => undefined });
  const runtime = createActionRuntime({ session });
  const sent = vi.fn();
  const invite = defineAction(inviteCard, { mutate: () => sent('by the session') });
  const host = {};
  const Button = (props: { enabled: boolean }): ReactElement => {
    const bound = useActionBinding(
      runtime,
      invite,
      { enabled: props.enabled, onPress: () => void sent('by the listener') },
      adapter,
      { node: 'team', invokedBy: 'user' },
    );
    return createElement('div', { ...bound.hostProps, ref: bound.ref } as never);
  };
  /** An app that redraws whenever the session says the page changed. */
  const Panel = (): null => {
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    useEffect(() => session.on('structure', () => redraw()), []);
    return null;
  };
  const view = (enabled: boolean) => createElement(StrictMode, null, createElement(Panel), createElement(Button, { enabled }));
  let renderer!: ReactTestRenderer;
  act(() => { renderer = create(view(true), { createNodeMock: () => host }); });
  const show = (enabled: boolean) => act(async () => renderer.update(view(enabled)));
  const press = () => act(() => (renderer.root.findByType('div').props as unknown as Props).onPress());
  const row = () => session.available().edges.find((edge) => edge.affordanceId === 'team.invite');
  return { session, runtime, sent, show, press, row, renderer };
}

describe('useActionBinding on a joined runtime', () => {
  it('files a press once, as the person it was declared for, and the agent does not repeat it', async () => {
    const { session, runtime, sent, press } = setup();
    press();
    await new Promise((done) => setTimeout(done, 3));
    const rows = session.transitions().filter((entry) => entry.cause.kind === 'fired');
    expect(rows.map((entry) => entry.attribution.principal)).toEqual(['user']);
    expect(runtime.transitions()[0]?.sessionTransitionId).toBe(rows[0]?.id);
    expect(session.fire('team.invite', { source: 'agent' })).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    expect(sent.mock.calls).toEqual([['by the listener']]);
  });

  it('publishes on and off as the component renders, without upsetting React or an app that redraws on it', async () => {
    const complaints = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const { show, row, renderer } = setup();
      expect(row()).toMatchObject({ materialized: true });
      expect(row()).not.toHaveProperty('enabled');
      await show(false);
      expect(row()?.enabled).toBe(false);
      await show(true);
      expect(row()).not.toHaveProperty('enabled');
      act(() => renderer.unmount());
      expect(row()).not.toHaveProperty('materialized');
      const said = complaints.mock.calls.map((call) => String(call[0]));
      expect(said.filter((line) => !line.startsWith('react-test-renderer is deprecated'))).toEqual([]);
    } finally {
      complaints.mockRestore();
    }
  });
});
