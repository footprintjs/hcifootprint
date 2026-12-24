/**
 * TWO COMPONENTS, ONE CONTROL — a list twin, a remount that overlaps, a dialog
 * over the same button. The newest one serves, and they may leave in any order.
 *
 * WHAT THIS FILE PINS:
 *
 * 1. When the newest leaves, the one still on screen serves again: its handler,
 *    its enabled and busy state, its value reader, its own declaration.
 * 2. A handle does not reach a neighbour. After its component is gone, or while
 *    another one covers it, it cannot switch off the one that serves.
 * 3. An action declared at mount obeys the same rules as one declared in the
 *    graph, and nobody can edit it through a served row.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { SessionOptions } from '../src/index.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function shop(opts: Partial<SessionOptions> = {}) {
  const warnings: string[] = [];
  const session = buildNavigationGraph('shop', {
    pages: {
      catalog: {
        actions: {
          save: { does: 'Save the draft' },
        },
        areas: { cards: { repeats: true, actions: { open: { does: 'Open the card' } } } },
      },
    },
  }).createSession({ node: 'catalog', onWarn: (message) => warnings.push(message), ...opts });
  const ran: string[] = [];
  const claim = (name: string, more: object = {}) =>
    session.registerActions('catalog', { handlers: { save: () => void ran.push(name) }, ...more });
  const row = (id = 'catalog.save') => session.available().edges.find((edge) => edge.affordanceId === id);
  const press = async (id = 'catalog.save') => {
    const fired = session.fire(id, { source: 'agent' });
    await tick();
    return fired.ok ? ran.at(-1) : fired.reason;
  };
  return { session, ran, claim, row, press, warnings };
}

describe('the one still on screen serves again', () => {
  it('its handler', async () => {
    const { claim, press } = shop();
    claim('first');
    const second = claim('second');
    expect(await press()).toBe('second');
    second.unregister();
    expect(await press()).toBe('first');
  });

  it('in whatever order they leave', async () => {
    const { claim, press } = shop();
    const first = claim('first');
    const second = claim('second');
    const third = claim('third');
    second.unregister();
    expect(await press()).toBe('third');
    third.unregister();
    expect(await press()).toBe('first');
    first.unregister();
    expect(await press()).toBe('NOT_MATERIALIZED');
  });

  it('its own busy label and switch, as it left them', async () => {
    const { claim, row, press } = shop();
    const first = claim('first', { busy: { save: 'Saving…' } });
    const second = claim('second');
    expect(row()).not.toHaveProperty('busy');
    first.setEnabled('save', false);
    expect(await press()).toBe('second');
    second.unregister();
    expect(row()).toMatchObject({ busy: 'Saving…', enabled: false });
    expect(await press()).toBe('TOOL_DISABLED');
  });

  it('its value reader', () => {
    const { claim, row } = shop();
    claim('first', { holds: { save: () => 'draft one' } });
    const second = claim('second', { holds: { save: () => 'draft two' } });
    expect(row()).toMatchObject({ holds: 'draft two' });
    second.unregister();
    expect(row()).toMatchObject({ holds: 'draft one' });
  });

  it('and warns about two readers only when they come from two components', () => {
    const { claim, warnings } = shop();
    const readers = (): string[] => warnings.filter((warning) => warning.includes('value reader'));
    claim('first', { holds: { save: () => 'one', 'catalog.save': () => 'the same one, by its full name' } });
    expect(readers()).toEqual([]);
    claim('second', { holds: { save: () => 'two' } });
    expect(readers()).toHaveLength(1);
  });

  it('on one card of a list, without touching the others', async () => {
    const { session, press } = shop();
    const card = (instance: string, name: string) =>
      session.registerActions('catalog.cards', { instance, handlers: { open: () => name } });
    card('a', 'first');
    const second = card('a', 'second');
    card('b', 'other');
    second.unregister();
    const fired = session.fire('catalog.cards.open', { source: 'agent', instance: 'a' });
    expect(fired.ok && (await fired.whenSettled).transition.produced).toBe('first');
    expect(await press('catalog.cards.open')).not.toBe('first');
  });

  it('through the flat door too', async () => {
    const { session, press, ran } = shop();
    const bind = (group: string) =>
      session.registerHandlers({ group, handlers: { 'catalog.save': () => void ran.push(group) } });
    bind('first');
    const second = bind('second');
    second.unregister();
    expect(await press()).toBe('first');
  });
});

describe('a handle does not reach a neighbour', () => {
  it.each(['gone', 'covered'])('not a neighbour, once it is %s', async (state) => {
    const { claim, row, press } = shop();
    const old = claim('old');
    if (state === 'gone') old.unregister();
    claim('new', { busy: { save: 'Saving…' } });
    old.setBusy('save', undefined);
    old.setEnabled('save', false);
    expect(row()).toMatchObject({ busy: 'Saving…' });
    expect(row()?.enabled).not.toBe(false);
    expect(await press()).toBe('new');
  });

  it('and moves nothing it does not serve, so no plan goes stale', async () => {
    const { session, claim } = shop();
    const old = claim('old');
    claim('new');
    await tick();
    const before = session.version;
    old.setEnabled('save', false);
    await tick();
    expect(session.version).toBe(before);
  });
});

describe('the flat door keeps the same rule', () => {
  it('a covered handle cannot switch the one that serves, and finds its own state when it serves again', () => {
    const { session, row } = shop();
    const bind = (group: string) => session.registerHandlers({ group, handlers: { 'catalog.save': () => undefined } });
    const first = bind('first');
    const second = bind('second');
    second.setBusy('catalog.save', 'Saving…');
    first.setBusy('catalog.save', 'Old');
    first.setEnabled('catalog.save', false);
    expect(row()).toMatchObject({ busy: 'Saving…' });
    expect(row()?.enabled).not.toBe(false);
    second.unregister();
    expect(row()).toMatchObject({ busy: 'Old', enabled: false });
  });
});

describe('a page may switch an action that another component bound', () => {
  it('while it is mounted, and not after', () => {
    const { session, claim, row } = shop();
    claim('button');
    const page = session.registerActions('catalog', {});
    page.setBusy('save', 'Saving…');
    page.setEnabled('save', false);
    expect(row()).toMatchObject({ busy: 'Saving…', enabled: false });
    page.unregister();
    page.setBusy('save', undefined);
    page.setEnabled('save', true);
    expect(row()).toMatchObject({ busy: 'Saving…', enabled: false });
  });
});

describe('an action declared at mount obeys the rules of the graph', () => {
  const declare = (name: string, def: object) =>
    shop({ enforcePrincipalPolicy: true }).session.registerActions('catalog', {
      actions: { [name]: { does: 'Delete it', handler: () => 'done', ...def } },
    } as never);

  it.each(['', '  '])('it needs a name (%j)', (name) => {
    expect(() => declare(name, {})).toThrow(/empty name/);
  });

  it('neither can go to something that is not a page', () => {
    const del = { does: 'Delete it', goTo: 'constructor' };
    expect(() => declare('del', del)).toThrow(/unknown page 'constructor'/);
    expect(() => buildNavigationGraph('shop', { pages: { catalog: { actions: { del } } } })).toThrow(/unknown page 'constructor'/);
  });

  it('a mount that is refused leaves nothing behind for an agent to press', () => {
    const { session, row } = shop();
    const before = session.version;
    expect(() =>
      session.registerActions('catalog', {
        handlers: { save: () => undefined },
        actions: { good: { does: 'Fine', handler: () => undefined }, bad: { does: '' } },
      }),
    ).toThrow(/needs a 'does'/);
    expect(row('catalog.good')).toBeUndefined();
    expect(session.fire('catalog.save', { source: 'agent' })).toMatchObject({ reason: 'NOT_MATERIALIZED' });
    expect(session.version).toBe(before);
  });

  it('a served row cannot be used to change who may do it, or where it leads', () => {
    const { session, row } = shop({ enforcePrincipalPolicy: true });
    session.registerActions('catalog', {
      actions: {
        del: {
          does: 'Delete it',
          principalPolicy: { mayInvoke: ['human'] },
          binding: { kind: 'url', href: '/bin' },
          handler: () => 'done',
        },
      },
    });
    const served = row('catalog.del') as { mayInvoke: string[]; binding: { href: string } };
    expect(() => {
      served.binding.href = '/elsewhere';
    }).toThrow(TypeError);
    served.mayInvoke.push('agent'); // the row's own copy
    expect(session.fire('catalog.del', { source: 'agent' }).ok).toBe(false);
  });

  it('what it writes is read when it is declared, not from the list the app still holds', () => {
    const { session, row } = shop();
    const writes = ['bin'];
    session.registerActions('catalog', { actions: { del: { does: 'Delete it', writes, handler: () => 'done' } } });
    writes.push('drafts');
    expect(row('catalog.del')).toMatchObject({ writes: ['bin'] });
  });

  it('it is offered while its component is mounted, and the newest declaration serves', () => {
    const { session, row } = shop();
    const mount = (does: string) =>
      session.registerActions('catalog', { actions: { del: { does, handler: () => 'done' } } });
    expect(row('catalog.del')).toBeUndefined();
    const first = mount('Delete it');
    expect(row('catalog.del')).toMatchObject({ description: 'Delete it', descriptionSource: 'registration' });
    const second = mount('Delete it for good');
    expect(row('catalog.del')).toMatchObject({ description: 'Delete it for good' });
    second.unregister();
    expect(row('catalog.del')).toMatchObject({ description: 'Delete it' });
    first.unregister();
    expect(row('catalog.del')).toBeUndefined();
  });
});
