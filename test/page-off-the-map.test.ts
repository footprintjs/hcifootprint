/**
 * WHAT A RUNNING SESSION SAYS OF A PAGE, AND WHAT IT DOES NOT.
 *
 * The app says that it is on a page which the map does not know: that is a stated
 * fact, so there is one row in `gaps()` and one warning for each such name.
 *
 * Whether anything can be done on a page is not asked. While the app is on its way,
 * its buttons are not there yet, and the session cannot know that they will come. An
 * agent hears from the list why it cannot have something. The map checker finds the
 * pages without a way out (`lint`, `dead-end-page`).
 */
import { describe, expect, it } from 'vitest';
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';
import type { InteractionSession, InteractionSessionOptions } from '../src/index.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const shop = buildNavigationGraph('shop', {
  pages: {
    home: { route: '/', actions: { 'go-to-cart': { does: 'Open the cart', goTo: 'cart' }, wave: { does: 'Wave' } } },
    cart: { route: '/cart', actions: { pay: { does: 'Pay' } } },
    empty: { route: '/empty' },
  },
});

type Options = Pick<InteractionSessionOptions, 'navigate' | 'allowUnmaterializedFires'>;

function open(options: Options = {}): { session: InteractionSession; warnings: string[] } {
  const warnings: string[] = [];
  const session = shop.createSession({ node: 'home', ...options, onWarn: (text) => warnings.push(text) });
  return { session, warnings };
}

function agentOf(session: InteractionSession) {
  const list = createActions(createTrail());
  joinActionList(session, list);
  return list.agent();
}

describe('a page that the map does not know', () => {
  it.each<[string, Options, (session: InteractionSession) => void]>([
    ['nothing is registered', {}, () => undefined],
    ['a page is wired', {}, (session) => void session.registerActions('home', { handlers: { wave: () => undefined } })],
    ['the app has given its router', { navigate: () => undefined }, () => undefined],
    ['nothing has to run, as in a tour', { allowUnmaterializedFires: true }, () => undefined],
  ])('is one row and one warning, where %s', async (_where, options, wire) => {
    const { session, warnings } = open(options);
    wire(session);
    await tick();

    expect(session.sync('/some/unknown/url')).toMatchObject({ changed: true, offGraph: true });

    // The whole row: nothing was asked for, and nothing was refused.
    expect(session.gaps()).toEqual([
      {
        kind: 'off-graph',
        timestamp: expect.any(Number),
        node: '/some/unknown/url',
        version: session.version,
        availableActions: [],
        availableJourneys: [],
      },
    ]);
    expect(warnings).toEqual([expect.stringContaining("'/some/unknown/url', and the map has no such page")]);
  });

  it('is told once, however often the app goes there and whatever it mounts', async () => {
    const { session, warnings } = open();
    session.sync('/some/unknown/url');
    const handle = session.registerActions('home', { handlers: { wave: () => undefined } });
    await tick();
    handle.unregister();
    await tick();
    session.sync('home');
    session.sync('/some/unknown/url');
    session.sync('/some/unknown/url');

    expect(session.structureVersion).toBeGreaterThan(0);
    expect(session.gaps()).toHaveLength(1);
    expect(warnings).toHaveLength(1);
  });

  it('is told for each such name', () => {
    const { session, warnings } = open();
    session.sync('/one');
    session.sync('/two');
    expect(session.gaps().map(({ node }) => node)).toEqual(['/one', '/two']);
    expect(warnings).toHaveLength(2);
  });

  it('is told once, also where whoever hears of it brings the session there again', () => {
    const { session, warnings } = open();
    session.on('gap', () => {
      if (session.gaps().length > 5) return;
      session.sync('home');
      session.sync('/some/unknown/url');
    });
    session.sync('/some/unknown/url');
    expect(session.gaps()).toHaveLength(1);
    expect(warnings).toHaveLength(1);
  });

  it('is told after the claim that it answers, so whoever hears of it finds the claim closed', () => {
    const { session } = open();
    const arrivals: (string | undefined)[] = [];
    session.on('gap', () => {
      session.sync('cart'); // the page that the press had claimed, but the app was elsewhere before
      arrivals.push(session.transitions().find(({ cause }) => cause.kind === 'fired')?.arrival);
    });
    session.fire('home.go-to-cart', { source: 'user' });
    session.sync('/some/unknown/url');
    expect(arrivals).toEqual(['claimed']);
  });

  it('writes nothing more for a look, and for a refused press only the row of that press', () => {
    const { session } = open();
    session.sync('/some/unknown/url');
    for (let i = 0; i < 5; i += 1) session.available();
    expect(session.gaps()).toHaveLength(1);

    expect(agentPress(session, 'home.wave')).toMatchObject({ reason: 'NOT_ON_NODE' });
    expect(session.gaps().map(({ kind }) => kind)).toEqual(['off-graph', 'fire-rejected']);
  });

  it('is cured as the warning says, and not by a mount', () => {
    const { session, warnings } = open();
    session.sync('/cart');
    expect(warnings[0]).toContain('Add the page to the map, or give sync() the name that the map has for it.');
    expect(warnings[0]).not.toContain('registerActions');
    // `sync` takes any name, so a name with a slip of the pen gets as far as this.
    expect(() => session.registerActions('/cart' as never, { handlers: {} })).toThrow(/unknown node '\/cart'/);

    session.sync('cart');
    expect(session.gaps()).toHaveLength(1);
    expect(warnings).toHaveLength(1);
  });
});

describe('a page that the map knows', () => {
  type Step = 'leave' | 'sync' | 'come';
  const orders: [string, readonly Step[]][] = [
    ['the old buttons leave, the app says where it is, the new buttons come', ['leave', 'sync', 'come']],
    ['the app says it first, as a router does that tells at once', ['sync', 'leave', 'come']],
    ['the new buttons come first, as in the effects of React', ['leave', 'come', 'sync']],
  ];

  /** An app that goes to the cart in this order. */
  async function appThatMoves(order: readonly Step[]) {
    const { session, warnings } = open();
    let buttons = session.registerActions('home', { handlers: { 'go-to-cart': () => move() } });
    const steps: Record<Step, () => void> = {
      leave: () => buttons.unregister(),
      sync: () => void session.sync('cart'),
      come: () => void (buttons = session.registerActions('cart', { handlers: { pay: () => 'paid' } })),
    };
    const move = (): void => order.forEach((step) => steps[step]());
    await tick();
    return { session, warnings, move };
  }

  it.each(orders)('is not judged while the app goes there: %s. An agent has pressed', async (_way, order) => {
    const { session, warnings } = await appThatMoves(order);
    const agent = agentOf(session);
    agent.look();

    expect(await agent.ask('home.go-to-cart')).toMatchObject({ ended: 'done' });
    await tick();

    expect(session.gaps()).toEqual([]);
    expect(warnings).toEqual([]);
    agent.look();
    expect(await agent.ask('cart.pay')).toMatchObject({ ended: 'done' });
  });

  it.each(orders)('is not judged while the app goes there: %s. A click is reported', async (_way, order) => {
    const { session, warnings, move } = await appThatMoves(order);

    expect(session.fire('home.go-to-cart', { source: 'user', invoke: false }).ok).toBe(true);
    move();
    await tick();

    expect(session.node).toBe('cart');
    expect(session.gaps()).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it.each([
    ['nobody has wired it', 'cart', { reason: 'NOT_MATERIALIZED' }, 'cart.pay'],
    ['it has no action at all', 'empty', { reason: 'NOT_ON_NODE', node: 'empty' }, 'home.wave'],
  ])('is not judged where %s. An agent hears why from the list', async (_where, page, why, action) => {
    const { session, warnings } = open();
    session.registerActions('home', { handlers: { wave: () => undefined } });
    await tick();
    const agent = agentOf(session);

    session.sync(page);
    await tick();

    expect(agent.look().notNow).toContainEqual({ why: [why], actions: expect.arrayContaining([action]) });
    expect(await agent.ask(action)).toEqual({ refused: 'not now', why: [why] });
    expect(session.gaps()).toEqual([]);
    expect(warnings).toEqual([]);
  });
});
