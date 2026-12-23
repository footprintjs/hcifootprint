/**
 * WHAT A LISTENER SEES, AND WHAT A TAKEN-BACK MOVE LEAVES BEHIND.
 *
 * 1. A fire is waiting for its report BEFORE anybody hears of it. An app may do the
 *    work from its own 'transition' listener and report right there; a fire that
 *    started to wait only afterwards would wait for ever.
 * 2. An action the app turns down before its handler starts never starts: `once` lets
 *    the next press through because of that no, so running it too would do it twice.
 * 3. Taking back a navigation the app only claimed takes the reader back too, by
 *    whichever door it is taken back. A move the app was seen to make stands.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful, serveToAgent } from '../src/index.js';
import type { Session, SessionOptions } from '../src/index.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function shop(opts: Partial<SessionOptions> = {}) {
  return buildNavigationGraph('shop', {
    pages: {
      catalog: {
        actions: {
          add: { does: 'Add to cart', writes: ['cart'], concurrency: { mode: 'once' } },
          open: { does: 'Open the cart', goTo: 'cart' },
        },
      },
      cart: { actions: { pay: { does: 'Pay' } } },
    },
  }).createSession({ node: 'catalog', state: { cart: 0 }, onWarn: () => undefined, ...opts });
}

describe('a report made while the fire is being announced', () => {
  it('is that fire’s, when the app does the work in its own listener', async () => {
    const session = shop();
    session.on('transition', (t) => {
      if (t.cause.kind === 'fired' && t.outcome === 'pending') session.updateState({ cart: 1 });
    });
    const fired = session.fire('catalog.add', { source: 'user' });
    if (!fired.ok) throw new Error(fired.reason);
    expect(fired.transition).toMatchObject({ outcome: 'committed', effectVerified: true });
    expect(fired.settlement).toBe('settled');
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'performed' });
    expect(session.pending()).toEqual([]);
    expect(session.awaitingSettlement()).toEqual([]);
    expect(session.transitions()).toHaveLength(1);
  });

  it('a flag reported there does not close it: its handler has not even started', async () => {
    const session = shop();
    session.registerActions('catalog', { handlers: { add: () => new Promise(() => undefined) } });
    session.on('transition', (t) => {
      if (t.outcome === 'pending') session.updateState({ busy: true });
    });
    session.fire('catalog.add', { source: 'agent' });
    await tick();
    expect(session.pending().map((row) => row.affordanceId)).toEqual(['catalog.add']);
    expect(session.awaitingSettlement()).toHaveLength(1);
  });

  it('the listener finds the fire among those that are waiting', () => {
    const session = shop();
    const seen: string[][] = [];
    session.on('transition', () => seen.push(session.pending().map((row) => row.affordanceId)));
    session.fire('catalog.add', { source: 'user' });
    expect(seen).toEqual([['catalog.add']]);
  });
});

describe('an action is in progress from the moment it is announced', () => {
  // The listener presses the same action again, as an app that mirrors rows can do.
  const press = (who: 'a person' | 'an agent', mode: 'once' | 'single-flight', writes?: string[]) => {
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', ...(writes ? { writes } : {}), concurrency: { mode } } } } },
    }).createSession({ node: 'till', state: {}, onWarn: () => undefined });
    let ran = 0;
    const pay = contextful(async () => {
      ran++;
      await tick();
    });
    session.registerActions('till', { handlers: { pay } });
    let second: unknown;
    const off = session.on('transition', () => {
      off();
      second = session.fire('till.pay', { source: 'agent' });
    });
    if (who === 'a person') void pay();
    else session.fire('till.pay', { source: 'agent' });
    return { session, second: () => second, ran: () => ran };
  };

  it.each(
    (['a person', 'an agent'] as const).flatMap((who) =>
      (['once', 'single-flight'] as const).flatMap((mode) =>
        [undefined, ['cart']].map((writes) => [who, mode, writes] as const),
      ),
    ),
  )('pressed by %s, %s, writes %s: a second press from the listener is refused', async (who, mode, writes) => {
    const { session, second, ran } = press(who, mode, writes);
    expect(second()).toMatchObject({ ok: false, reason: 'PRIOR_FIRE_PENDING' });
    await tick();
    await tick();
    expect(ran()).toBe(1);

    // And it is over when it is over: nothing is left that blocks the next press.
    for (const id of session.awaitingSettlement()) session.updateState({ cart: 1 }, { transitionId: id });
    if (mode === 'single-flight') expect(session.fire('till.pay', { source: 'agent' }).ok).toBe(true);
  });
});

describe('an app that mirrors its whole store never closes an action that has not started', () => {
  const mirrored = async (
    where: 'the listener' | 'the listener, by name' | 'the listener, as an outside yes' | 'right after fire()',
    verify: boolean,
    works: boolean,
  ) => {
    const store = { order: '' };
    const session = buildNavigationGraph('shop', {
      pages: {
        till: {
          actions: {
            pay: {
              does: 'Pay',
              writes: ['order'],
              concurrency: { mode: 'once' },
              ...(verify ? { verify: { order: { ne: '' } } } : {}),
            },
          },
        },
      },
    }).createSession({ node: 'till', state: { ...store }, onWarn: () => undefined });
    let ran = 0;
    session.registerActions('till', {
      handlers: {
        pay: async () => {
          ran++;
          await tick();
          if (!works) return { ok: false, error: 'declined' };
          store.order = 'A1';
          session.updateState({ ...store });
        },
      },
    });
    if (where !== 'right after fire()')
      session.on('transition', (t) => {
        if (t.outcome !== 'pending') return;
        if (where === 'the listener, as an outside yes')
          session.observeEffect(t.id, { source: 'webhook', status: 'performed' });
        else session.updateState({ ...store }, where === 'the listener' ? undefined : { transitionId: t.id });
      });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    if (where === 'right after fire()') session.updateState({ ...store });
    const settled = await fired.whenSettled;
    await tick();
    await tick();
    return { ran, settled };
  };

  const froms = ['the listener', 'the listener, by name', 'the listener, as an outside yes'] as const;
  it.each(froms.flatMap((from) => [true, false].map((verify) => [from, verify] as const)))(
    'from %s, with a check: %s',
    async (from, verify) => {
      expect(await mirrored(from, verify, true)).toMatchObject({ ran: 1, settled: { effectStatus: 'performed' } });
      expect(await mirrored(from, verify, false)).toMatchObject({ ran: 1, settled: { effectStatus: 'refused' } });
    },
  );

  it('nor does an outside yes right after fire(), where the check does not hold yet', async () => {
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', verify: { order: { ne: '' } } } } } },
    }).createSession({ node: 'till', state: { order: '' }, onWarn: () => undefined });
    let ran = 0;
    session.registerActions('till', { handlers: { pay: () => void ran++ } });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.observeEffect(fired.transition.id, { source: 'webhook', status: 'performed' });
    expect(fired.transition.outcome).toBe('rolled-back'); // by the check, not by the app
    await tick();
    expect(ran).toBe(1);
  });

  it('a listener that answers every row it hears of is asked once, and its answer kept once', async () => {
    const warnings: string[] = [];
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', writes: ['order'] } } } },
    }).createSession({ node: 'till', state: { order: '' }, onWarn: (message) => warnings.push(message) });
    session.registerActions('till', { handlers: { pay: () => undefined } });
    session.on('transition', (t) => {
      if (t.outcome === 'pending') session.observeEffect(t.id, { source: 'webhook', status: 'performed' });
    });
    session.fire('till.pay', { source: 'agent' });
    await tick();
    expect(session.transitions()[0].observations).toHaveLength(1);
    expect(warnings).toEqual([]);
  });

  it('right after fire(), a check that does not hold yet does not stop the handler', async () => {
    expect((await mirrored('right after fire()', true, true)).ran).toBe(1);
  });

  it('but a no after that still does', async () => {
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', writes: ['order'], verify: { order: { ne: '' } } } } } },
    }).createSession({ node: 'till', state: { order: '' }, onWarn: () => undefined });
    let ran = 0;
    session.registerActions('till', { handlers: { pay: () => void ran++ } });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.updateState({ order: '' });
    session.reject(fired.transition.id);
    await tick();
    expect(ran).toBe(0);
  });
});

describe('an action the app turns down before its handler starts', () => {
  const kinds: [string, { writes?: string[]; tap: boolean }][] = [
    ['with writes', { writes: ['cart'], tap: true }],
    ['with writes and no state tap', { writes: ['cart'], tap: false }],
    ['without writes', { tap: true }],
  ];
  function till({ writes, tap }: { writes?: string[]; tap: boolean }) {
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', writes, concurrency: { mode: 'once' } } } } },
    }).createSession({ node: 'till', onWarn: () => undefined, ...(tap ? { state: { cart: 0 } } : {}) });
    const ran: string[] = [];
    session.registerActions('till', { handlers: { pay: () => void ran.push('pay') } });
    return { session, ran };
  }

  it.each(kinds)('never starts, and the next press is the only one that runs (%s)', async (_name, kind) => {
    const { session, ran } = till(kind);
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.reject(fired.transition.id);
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'refused' });
    await tick();
    expect(ran).toEqual([]);
    expect(session.fire('till.pay', { source: 'agent' }).ok).toBe(true);
    await tick();
    expect(ran).toEqual(['pay']);
  });

  it.each(kinds.slice(0, 2))('nor when it is turned down as it is announced (%s)', async (_name, kind) => {
    const { session, ran } = till(kind);
    const off = session.on('transition', (t) => {
      if (t.outcome === 'pending') session.reject(t.id);
    });
    session.fire('till.pay', { source: 'agent' });
    await tick();
    expect(ran).toEqual([]);
    expect(session.awaitingSettlement()).toEqual([]);
    off();
    expect(session.fire('till.pay', { source: 'agent' }).ok).toBe(true);
    await tick();
    expect(ran).toEqual(['pay']);
  });

  it.each([
    ['without writes', {}],
    ['with writes', { writes: ['cart'] }],
    ['that moves', { goTo: 'done' }],
  ])('nor when another source says no as it is announced (an action %s)', async (_name, declared) => {
    const session = buildNavigationGraph('shop', {
      pages: {
        till: { actions: { pay: { does: 'Pay', ...declared, concurrency: { mode: 'once' } } } },
        done: { actions: { print: { does: 'Print' } } },
      },
    }).createSession({ node: 'till', state: { cart: 0 }, onWarn: () => undefined });
    const ran: string[] = [];
    session.registerActions('till', { handlers: { pay: () => void ran.push('pay') } });
    const off = session.on('transition', (t) => {
      off();
      session.observeEffect(t.id, { status: 'refused', source: 'processor' });
    });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    await tick();
    expect(ran).toEqual([]);
    expect(fired.transition.outcome).toBe('rejected');
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'refused', outcome: 'rejected' });
    expect(session.node).toBe('till');
    expect(session.fire('till.pay', { source: 'agent' }).ok).toBe(true);
    await tick();
    expect(ran).toEqual(['pay']);
  });

  it.each([undefined, 'rejected'] as const)('nor when the app takes back its own yes: `once` stays closed (%s)', async (outcome) => {
    const { session, ran } = till({ writes: ['cart'], tap: true });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.updateState({ cart: 1 }, { transitionId: fired.transition.id });
    session.reject(fired.transition.id, outcome && { outcome });
    await tick();
    expect(ran).toEqual([]);
    expect(session.fire('till.pay', { source: 'agent' })).toMatchObject({ reason: 'DUPLICATE_EXECUTION' });
  });

  it('nor when the no comes after a report that showed the write, so the row stays committed', async () => {
    const session = buildNavigationGraph('shop', {
      pages: {
        till: {
          actions: {
            pay: { does: 'Pay', writes: ['cart'], verify: { cart: { eq: 1 } }, concurrency: { mode: 'once' } },
          },
        },
      },
    }).createSession({ node: 'till', state: { cart: 0 }, onWarn: () => undefined });
    const ran: string[] = [];
    session.registerActions('till', { handlers: { pay: () => void ran.push('pay') } });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.updateState({ cart: 5 }, { transitionId: fired.transition.id });
    session.observeEffect(fired.transition.id, { status: 'refused', source: 'processor' });
    expect(fired.transition.outcome).toBe('committed');
    await tick();
    expect(ran).toEqual([]);
  });

  it('nor when the no comes while the row is being announced as committed', async () => {
    const { session, ran } = till({ writes: ['cart'], tap: true });
    session.on('transition', (t) => {
      if (t.outcome === 'committed') session.observeEffect(t.id, { status: 'refused', source: 'processor' });
    });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.updateState({ cart: 1 }, { transitionId: fired.transition.id });
    expect(fired.transition.outcome).toBe('committed');
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'refused' });
    await tick();
    expect(ran).toEqual([]);
  });

  it('and its check is not asked about something that never ran', async () => {
    let asked = 0;
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', writes: ['cart'], verify: () => ++asked > 0 } } } },
    }).createSession({ node: 'till', state: { cart: 0 }, onWarn: () => undefined });
    session.registerActions('till', { handlers: { pay: () => undefined } });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    const before = asked;
    session.reject(fired.transition.id);
    await tick();
    expect(asked).toBe(before);
  });

  it('a handler that fails after its tracking was ended leaves the row as the app left it', async () => {
    const session = shop();
    session.registerActions('catalog', { handlers: { add: () => Promise.reject(new Error('no')) } });
    const fired = session.fire('catalog.add', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.reject(fired.transition.id, { outcome: 'superseded' });
    await tick();
    expect(fired.transition.outcome).toBe('superseded');
  });

  it('runs all the same when only its tracking was ended, and `once` stays closed', async () => {
    const { session, ran } = till({ writes: ['cart'], tap: true });
    const fired = session.fire('till.pay', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    session.reject(fired.transition.id, { outcome: 'superseded' });
    await tick();
    expect(ran).toEqual(['pay']);
    expect(session.fire('till.pay', { source: 'agent' })).toMatchObject({ reason: 'DUPLICATE_EXECUTION' });
  });
});

describe('the app’s own call, which nothing here can stop', () => {
  const says = {
    'reject()': (session: Session, id: string) => void session.reject(id),
    'observeEffect()': (session: Session, id: string) =>
      void session.observeEffect(id, { status: 'refused', source: 'processor' }),
  };
  it.each(
    Object.entries(says).flatMap(([name, no]) =>
      (['once', 'single-flight'] as const).flatMap((mode) =>
        [undefined, ['cart']].map((writes) => ({ name, no, mode, writes })),
      ),
    ),
  )('a no from $name before it runs lets nobody else in ($mode, writes $writes)', async ({ no, mode, writes }) => {
    const session = buildNavigationGraph('shop', {
      pages: { till: { actions: { pay: { does: 'Pay', writes, concurrency: { mode } } } } },
    }).createSession({ node: 'till', state: { cart: 0 }, onWarn: () => undefined });
    let ran = 0;
    let finish = (): void => undefined;
    const pay = contextful(() => {
      ran++;
      return new Promise<void>((resolve) => (finish = resolve));
    });
    session.registerActions('till', { handlers: { pay } });
    const off = session.on('transition', (t) => {
      off();
      no(session, t.id);
    });
    pay();
    expect(session.fire('till.pay', { source: 'agent' })).toMatchObject({ reason: 'PRIOR_FIRE_PENDING' });
    finish();
    await tick();
    expect(ran).toBe(1);
  });
});

describe('a navigation that is taken back', () => {
  it.each([undefined, 'rejected', 'rolled-back'] as const)('takes the reader back (%s)', (outcome) => {
    const session = shop();
    const fired = session.fire('catalog.open', { source: 'user' });
    if (!fired.ok) throw new Error(fired.reason);
    expect(session.node).toBe('cart');
    session.reject(fired.transition.id, outcome && { outcome });
    expect(session.node).toBe('catalog');
    expect(serveToAgent(session).call('shop.whats_here')).toMatchObject({ youAreOn: 'catalog' });
  });

  it('not when it was only superseded: that ends the tracking, and says nothing about the page', () => {
    const session = shop();
    const fired = session.fire('catalog.open', { source: 'user' });
    if (!fired.ok) throw new Error(fired.reason);
    session.reject(fired.transition.id, { outcome: 'superseded' });
    expect(session.node).toBe('cart');
  });

  it('not when its handler fails after the app was seen to arrive', async () => {
    const session = shop();
    session.registerActions('catalog', {
      handlers: {
        open: async () => {
          session.sync('cart');
          await tick();
          throw new Error('a later step failed');
        },
      },
    });
    session.fire('catalog.open', { source: 'agent' });
    await tick();
    await tick();
    expect(session.transitions()[0]).toMatchObject({ outcome: 'rolled-back', arrival: 'observed' });
    expect(session.node).toBe('cart');
  });

  it('not when the app was seen to arrive: the page is a fact by then', () => {
    const session = shop();
    const fired = session.fire('catalog.open', { source: 'user' });
    if (!fired.ok) throw new Error(fired.reason);
    session.sync('cart');
    session.reject(fired.transition.id);
    expect(session.node).toBe('cart');
  });
});
