import { describe, expect, it } from 'vitest';
import { connectAction, createActionRuntime, defineAction } from '../src/index.js';
import { watchPage } from '../src/sensor/index.js';
import type { SensorReport } from '../src/sensor/index.js';
import { desk, el, humanClick, mountDesk, settle } from './sensor-fixture.js';

/**
 * sensor/watch-page.ts · projectBinding — a stopped watcher's inert door, an
 * idempotent detach, and ownership of an AMBIGUOUS match.
 */
describe('watchPage · projectBinding', () => {
  function sendAction() {
    return defineAction(desk.send, {
      does: 'Send the message',
      invocation: 'inputless',
      mutate: () => undefined,
    });
  }

  it('a stopped watcher projects nothing: it hands back the same inert handle its attach door does', () => {
    const { session, surface } = mountDesk();
    const button = el('button', { text: 'Send' });
    surface.mount(button);
    const watch = watchPage(session, { root: surface });
    const connection = connectAction(createActionRuntime(), sendAction(), {
      node: 'inbox',
    });
    watch.stop();

    const projected = watch.projectBinding({
      binding: connection.binding,
      element: button,
    });
    expect(projected).toBe(watch.attach({} as never));
    expect(Object.isFrozen(projected)).toBe(true);
    expect(() => projected.detach()).not.toThrow();
  });

  it('detaching twice is the same as detaching once — the sensor reports the element again', async () => {
    const { session, surface } = mountDesk();
    const button = el('button', { text: 'Send' });
    surface.mount(button);
    const watch = watchPage(session, { root: surface });
    const connection = connectAction(createActionRuntime(), sendAction(), {
      node: 'inbox',
    });
    const projected = watch.projectBinding({
      binding: connection.binding,
      element: button,
    });

    humanClick(button);
    await settle();
    expect(session.transitions()).toHaveLength(0);

    projected.detach();
    projected.detach();
    humanClick(button);
    await settle();
    expect(
      session.transitions().filter((t) => t.cause.affordanceId === desk.send),
    ).toHaveLength(1);
    watch.stop();
  });

  it('a connection that owns one of an AMBIGUOUS match stands the sensor down — no ambiguity report, no row', async () => {
    const { session, surface } = mountDesk();
    const button = el('button', { text: 'Save' });
    surface.mount(button);
    const reports: SensorReport[] = [];
    const watch = watchPage(session, { root: surface, onReport: (r) => reports.push(r) });
    const save = defineAction(desk.save, {
      does: 'Save the message',
      invocation: 'inputless',
      mutate: () => undefined,
    });
    const connection = connectAction(createActionRuntime(), save, { node: 'inbox' });

    // Unowned, the shared locator is the refusal it always was.
    humanClick(button);
    await settle();
    expect(reports.filter((r) => r.kind === 'ambiguous')).toHaveLength(1);

    // Owned by the connection for one of the two candidates: that connection
    // reports the act itself, so the sensor says nothing about it.
    const projected = watch.projectBinding({ binding: connection.binding, element: button });
    humanClick(button);
    await settle();
    expect(reports.filter((r) => r.kind === 'ambiguous')).toHaveLength(1);
    expect(session.transitions()).toHaveLength(0);

    projected.detach();
    watch.stop();
  });
});
