/**
 * WHAT COUNTS AS AN ANSWER — the cases an independent reader broke the first
 * version of `{ ok: 'unknown' }` with.
 *
 * The root of most of them: a fire is closed by the FIRST thing reported about it,
 * and that can be a loading flag. It closes the fire as 'performed', or, where the
 * app's own `verify` is asked that early, as 'refused', which reopens `once`. The
 * handler's later "I do not know" used to be dropped, and two orders went out.
 *
 * WHAT THIS FILE PINS:
 *
 * 1. "Unknown" overrules a receipt that a state report closed, and closes `once`
 *    again. Only an explicit answer (`reject`, `observeEffect`) stands against it.
 * 2. A fire whose outcome is unknown stays that way until something NAMES it, and
 *    its late answer is never credited to a neighbour.
 * 3. Every surface a model or a person decides from keeps saying so.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, serveToAgent } from '../src/index.js';
import type { NavigationGraphDef, Session, SessionOptions, VerifyContract } from '../src/index.js';
import { mcpServer } from '../src/mcp.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const ORDERED: VerifyContract = { 'order.id': { ne: '' } };
const LOST = { ok: 'unknown', error: new TypeError('fetch failed') } as const;

/** One checkout whose `pay` sends the order and then does what the test says. */
function checkout(
  after: (session: Session) => unknown,
  opts: { verify?: VerifyContract; goTo?: string; session?: SessionOptions } = {},
) {
  const map = buildNavigationGraph('shop', {
    pages: {
      checkout: {
        actions: {
          pay: {
            does: 'Pay for the order',
            writes: ['order.id'],
            concurrency: { mode: 'once' },
            ...(opts.verify ? { verify: opts.verify } : {}),
            ...(opts.goTo ? { goTo: opts.goTo } : {}),
          },
        },
      },
      thanks: { actions: { back: { does: 'Go back' } } },
    },
    journeys: { buy: { does: 'Buy it', steps: ['checkout.pay'] } },
  });
  const warnings: string[] = [];
  const session = map.createSession({
    node: 'checkout',
    state: { 'order.id': '', submitting: false },
    onWarn: (message) => warnings.push(message),
    ...opts.session,
  });
  const server = { orders: 0 };
  session.registerActions('checkout', {
    handlers: {
      pay: () => {
        server.orders++;
        return after(session);
      },
    },
  });
  const press = () => session.fire('checkout.pay', { source: 'agent' });
  const pay = async () => {
    const fired = press();
    if (!fired.ok) throw new Error(`refused: ${fired.reason}`);
    await tick();
    return fired.transition.id;
  };
  const row = (id: string) => session.transitions().find((t) => t.id === id);
  return { session, server, warnings, press, pay, row, port: serveToAgent(session) };
}

/** A spec with a handler that loses contact on every action named in `lost`. */
function world(spec: NavigationGraphDef, lost: string[], node: string, state: Record<string, unknown> = {}) {
  const session = buildNavigationGraph('shop', spec).createSession({ node, state, onWarn: () => {} });
  for (const [page, def] of Object.entries(spec.pages ?? {})) {
    const handlers = Object.fromEntries(
      Object.keys(def.actions ?? {}).map((name) => [name, async () => (lost.includes(name) ? LOST : undefined)]),
    );
    session.registerActions(page, { handlers });
  }
  return { session, port: serveToAgent(session) };
}

describe('"unknown" overrules what was guessed while the handler ran', () => {
  const report = (delta: Record<string, unknown>, named = false) => (session: Session, id: string) =>
    void session.updateState(delta, named ? { transitionId: id } : undefined);
  const guesses: [string, (session: Session, id: string) => void][] = [
    ['a loading flag', report({ submitting: true })],
    ['a loading flag by name', report({ submitting: true }, true)],
    ['a snapshot of the whole store', report({ 'order.id': '', submitting: true })],
    ['a progress step on the declared key, by name', report({ 'order.id': 'sending' }, true)],
  ];
  for (const verify of [undefined, ORDERED]) {
    it.each(guesses)(`%s, then the reply is lost (${verify ? 'with a check' : 'no check'})`, async (_label, guess) => {
      let lose = (): void => {};
      const { session, server, press, pay, row, port } = checkout(
        (live) => {
          guess(live, live.transitions()[0].id); // from inside the handler, as an app does
          return new Promise((resolve) => (lose = () => resolve(LOST)));
        },
        { verify },
      );
      const id = await pay();
      expect(session.settlementIfKnown(id)).toBeDefined();
      lose();
      await tick();

      expect(row(id)).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
      expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending' });
      expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({
        effectStatus: 'unobservable',
        outcomeUnknown: true,
      });
      expect(session.groundTruth().text).toContain('MAY have happened — agent fired checkout.pay');
      expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION', priorTransitionId: id });
      expect(server.orders).toBe(1);

      // The real answer still moves the row, without a second entry in the log.
      session.observeEffect(id, { source: 'webhook', status: 'refused' });
      expect(row(id)).toMatchObject({ outcome: 'rejected' });
      expect(press().ok).toBe(true);
    });
  }

  it('and when the answer is yes, every surface says yes, though the check said no at first', async () => {
    const { session, press, pay, port } = checkout(
      async (live) => {
        live.updateState({ submitting: true });
        await tick();
        return LOST;
      },
      { verify: ORDERED },
    );
    const id = await pay();
    await tick();
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ outcomeNow: 'committed' });
    expect(session.groundTruth().text).toContain('DID happen — agent fired checkout.pay');
    expect(press().ok).toBe(false);
  });

  const answers: [string, (session: Session, id: string) => void, string][] = [
    ['the app said no', (s, id) => { s.reject(id); }, 'rejected'],
    ['the app took it back', (s, id) => {
      s.updateState({ 'order.id': 'A1' }, { transitionId: id });
      s.reject(id);
    }, 'rolled-back'],
    ['a webhook said no', (s, id) => { s.observeEffect(id, { source: 'webhook', status: 'refused' }); }, 'rejected'],
    ['a webhook said yes', (s, id) => { s.observeEffect(id, { source: 'webhook', status: 'performed' }); }, 'committed'],
  ];
  it('and what was captured about the call says the same, with its timing kept', async () => {
    const { buildNavigationGraph, contextful } = await import('../src/index.js');
    const session = buildNavigationGraph('shop', {
      pages: { checkout: { actions: { pay: { does: 'Pay', writes: ['order.id'] } } } },
    }).createSession({ node: 'checkout', state: {}, onWarn: () => {} });
    const after = () => session.transitions()[0].captured?.after;
    let early: ReturnType<typeof after>;
    session.registerActions('checkout', {
      handlers: {
        pay: contextful(async () => {
          session.updateState({ submitting: true });
          early = after();
          return LOST;
        }),
      },
    });
    session.fire('checkout.pay', { source: 'agent' });
    await tick();
    expect(early).toMatchObject({ effectStatus: 'performed' });
    expect(after()).toEqual({ ...early, effectStatus: 'unobservable', outcome: 'pending' });
  });

  it.each(answers)('but not an explicit answer: %s', async (_label, answer, outcome) => {
    let lose = (): void => {};
    const { session, warnings, pay, row } = checkout(() => new Promise((resolve) => (lose = () => resolve(LOST))));
    const id = await pay();
    answer(session, id);
    lose();
    await tick();
    expect(row(id)).toMatchObject({ outcome });
    expect(row(id)).not.toHaveProperty('outcomeUnknown');
    expect(warnings.join('\n')).toMatch(/lost contact, after the app had answered/);
  });

  it.each([
    ['the check contradicted the yes', ORDERED, ['performed']],
    ['a no came after the yes', undefined, ['performed', 'refused']],
  ] as const)('nor one that something contradicts: %s', async (_label, verify, statuses) => {
    let lose = (): void => {};
    const { session, press, pay, row } = checkout(
      () => new Promise((resolve) => (lose = () => resolve(LOST))),
      { verify },
    );
    const id = await pay();
    for (const status of statuses) session.observeEffect(id, { source: 'webhook', status });
    lose();
    await tick();
    expect(row(id)).toMatchObject({ outcomeUnknown: true });
    expect(press().ok).toBe(false);
  });
});

describe('naming the fire answers it only with something that shows it', () => {
  it('a named report with its write answers nothing while the check still fails', async () => {
    const { session, press, pay, row } = checkout(() => LOST, { verify: { 'order.id': { eq: 'A2' } } });
    const id = await pay();
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(row(id)).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(session.state()).toMatchObject({ 'order.id': 'A1' });
    expect(press().ok).toBe(false);

    session.updateState({ 'order.id': 'A2' }, { transitionId: id });
    expect(row(id)).toMatchObject({ outcome: 'committed' });
    expect(row(id)).not.toHaveProperty('outcomeUnknown');
  });

  it('a progress report naming an unknown fire keeps the state and answers nothing', async () => {
    const { session, press, pay, row } = checkout(() => LOST, { verify: { 'order.status': { eq: 'paid' } } });
    const id = await pay();

    for (const status of ['processing', 'still processing']) {
      expect(session.updateState({ 'order.status': status }, { transitionId: id })).toMatchObject({ ok: true, attributed: false });
      expect(session.state()['order.status']).toBe(status);
      expect(row(id)).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
      expect(press().ok).toBe(false);
    }

    session.updateState({ 'order.status': 'paid', 'order.id': 'A1' }, { transitionId: id });
    expect(row(id)).toMatchObject({ outcome: 'committed', effectVerified: true });
    expect(session.groundTruth().text).toMatch(/DID happen/);
  });

  it('a fire that is in the log already takes a named report too, and still has one entry', async () => {
    const { session, pay, row } = checkout(async (live) => {
      live.updateState({ submitting: true });
      await tick();
      return LOST;
    });
    const id = await pay();
    await tick();

    expect(session.updateState({ 'order.id': 'A1' }, { transitionId: id })).toMatchObject({ ok: true });
    expect(row(id)).toMatchObject({ outcome: 'committed' });
    expect(session.state()['order.id']).toBe('A1');
    expect(session.commitLog().filter((entry) => entry.runtimeStageId === id)).toHaveLength(1);
  });
});

describe('the late answer is nobody else’s', () => {
  const SHARED: NavigationGraphDef = {
    pages: {
      checkout: { actions: { pay: { does: 'Pay', writes: ['order.status'] } } },
      orders: { actions: { refund: { does: 'Refund the order', writes: ['order.status'] } } },
    },
    journeys: { refunds: { does: 'Refund', steps: ['orders.refund'] } },
  };

  it('a report on the same key is not read as another action happening', async () => {
    const { session, port } = world(SHARED, ['pay'], 'checkout', { 'order.status': '' });
    session.fire('checkout.pay', { source: 'agent' });
    await tick();
    session.sync('orders');
    port.call('shop.journey.refunds');

    expect(session.updateState({ 'order.status': 'paid' })).toMatchObject({ attributed: false });
    expect(session.transitions().filter((t) => t.cause.affordanceId === 'orders.refund')).toEqual([]);
    expect(port.call('shop.journey.refunds')).toMatchObject({ frame: 'open' });
  });

  it('a component that went away cannot take that knowledge along', async () => {
    const { session } = world(SHARED, [], 'orders', { 'order.status': '' });
    let lose = (): void => {};
    const mounted = session.registerActions('orders', {
      actions: {
        charge: {
          does: 'Charge the card',
          writes: ['order.status'],
          handler: () => new Promise((resolve) => (lose = () => resolve(LOST))),
        },
      },
    });
    session.fire('orders.charge', { source: 'agent' });
    await tick();
    mounted.unregister();
    lose();
    await tick();

    session.updateState({ 'order.status': 'paid' });
    expect(session.transitions().filter((t) => t.cause.inferred)).toEqual([]);
  });

  it('does not move the page: the person may have walked on since', async () => {
    for (const answer of [
      (s: Session, id: string) => s.observeEffect(id, { source: 'webhook', status: 'performed' }),
      (s: Session, id: string) => s.updateState({ 'order.id': 'A1' }, { transitionId: id }),
    ]) {
      const { session, pay, row } = checkout(() => LOST, { goTo: 'thanks' });
      const id = await pay();
      answer(session, id);
      expect(row(id)?.outcome).toBe('committed');
      expect(session.node).toBe('checkout');
    }
  });
});

describe('every surface keeps saying it', () => {
  it('the facts and the brief keep a standing line on later turns', async () => {
    const { session, port } = world(
      {
        pages: {
          checkout: { actions: { pay: { does: 'Pay' } } },
          orders: { actions: { look: { does: 'Look' } } },
        },
      },
      ['pay'],
      'checkout',
    );
    session.fire('checkout.pay', { source: 'agent' });
    await tick();
    session.sync('orders');
    const later = port.call('shop.whats_here', { sinceVersion: session.version });

    expect(JSON.stringify(later)).toMatch(/Outcome unknown[^.]*checkout\.pay/);
    for (const text of [
      session.contextBrief({ sinceVersion: session.version }).text,
      session.groundTruth({ sinceVersion: session.version }).text,
    ])
      expect(text).toMatch(/Outcome unknown[^.]*checkout\.pay/);
  });

  it("the person's confirm card says the earlier attempt may have happened", async () => {
    const { session } = world(
      { pages: { checkout: { actions: { pay: { does: 'Pay', confirm: true } } } } },
      ['pay'],
      'checkout',
    );
    session.fire('checkout.pay', { source: 'agent' });
    await tick();
    const { receipts } = session.confirmAsk('checkout.pay', { source: 'agent' });
    expect(receipts.recentSteps).toContainEqual(expect.objectContaining({ what: 'checkout.pay', outcomeUnknown: true }));
  });

  it("'superseded' stops the tracking, not the not-knowing", async () => {
    const { session, press, pay, row, port } = checkout(() => LOST);
    const id = await pay();
    session.reject(id, { outcome: 'superseded' });

    expect(row(id)).toMatchObject({ outcome: 'superseded', outcomeUnknown: true });
    expect(port.call('shop.journey.buy')).toMatchObject({ readySteps: [], stepsWithUnknownOutcome: [{ step: 'checkout.pay', transitionId: id }] });
    expect(press()).toMatchObject({ ok: false, howToRepeat: expect.stringMatching(/may or may not have/) });
    expect(session.unknownOutcomes()).toEqual([]);
  });

  it('a journey step on another page keeps the warning', async () => {
    const { session, pay, port } = checkout(() => LOST);
    const id = await pay();
    port.call('shop.journey.buy');
    session.sync('thanks');
    expect(port.call('shop.journey.buy')).toMatchObject({
      stepsWithUnknownOutcome: [{ step: 'checkout.pay', transitionId: id }],
      laterSteps: [],
    });
  });

  it('a second press is refused with the reason, not a bare code', async () => {
    const { pay, port } = checkout(() => LOST);
    const id = await pay();
    expect(port.call('shop.do_action', { action: 'pay' })).toMatchObject({
      reason: 'DUPLICATE_EXECUTION',
      priorTransitionId: id,
      why: expect.stringMatching(/may or may not have happened/),
    });
  });

  it('and the reason for one that worked does not say that nobody knows', async () => {
    const { pay, port } = checkout((live) => {
      live.updateState({ 'order.id': 'A1' });
    });
    const id = await pay();
    const again = port.call('shop.do_action', { action: 'checkout.pay' });
    expect(id).toBeTruthy();
    expect(again).toMatchObject({ reason: 'DUPLICATE_EXECUTION' });
    expect(again).not.toHaveProperty('why');
  });

  it('over MCP, a step that worked is not marked unknown because a neighbour is', async () => {
    const { session } = world(
      {
        pages: { checkout: { actions: { pay: { does: 'Pay' }, mail: { does: 'Mail' }, sms: { does: 'Text' } } } },
        journeys: { buy: { does: 'Buy it', steps: ['pay', 'mail', 'sms'] } },
      },
      ['pay', 'sms'],
      'checkout',
    );
    const client = new Client({ name: 'test', version: '1' });
    const [ours, theirs] = InMemoryTransport.createLinkedPair();
    await Promise.all([mcpServer(session).connect(ours), client.connect(theirs)]);
    const step = async (name: string): Promise<Record<string, unknown>> => {
      const result = await client.callTool({ name: 'shop.journey.buy', arguments: { step: name } });
      return JSON.parse((result.content as { text: string }[])[0].text) as Record<string, unknown>;
    };

    await step('pay');
    const mail = await step('mail');
    expect(mail).toMatchObject({ effectStatus: 'performed', stepsWithUnknownOutcome: [{ step: 'checkout.pay' }] });
    expect(mail).not.toHaveProperty('outcomeUnknown');

    const sms = await step('sms');
    expect(sms).toMatchObject({ outcomeUnknown: true });
    expect(sms['stepsWithUnknownOutcome']).toEqual(
      expect.arrayContaining([expect.objectContaining({ step: 'checkout.pay' })]),
    );
  });
});

describe('nor is a check that held all along an answer', () => {
  const placed: VerifyContract = (state) => state['order.id'] !== '';
  const reports = {
    'a loading flag': () => ({ submitting: true }),
    'a snapshot of the store': (session: Session) => ({ ...session.state(), submitting: true }),
  };
  for (const [what, report] of Object.entries(reports)) {
    it.each([
      ['a filter', ORDERED],
      ['a function', placed],
    ])(`the second order of a session, ${what}, reply lost: nobody knows (%s)`, async (_kind, verify) => {
      const { session, pay, port } = checkout(
        async () => {
          session.updateState(report(session));
          await tick();
          return LOST;
        },
        { verify, session: { node: 'checkout', state: { 'order.id': 'FIRST', submitting: false } } },
      );
      const id = await pay();
      await tick();
      expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ outcomeUnknown: true });
      expect(session.unknownOutcomes().map((row) => row.id)).toEqual([id]);
      expect(session.groundTruth().text).toContain('MAY have happened — agent fired checkout.pay');
    });
  }

});

describe('while an outcome is unknown, a report it may have written closes nothing by guess', () => {
  function counter(refund: () => unknown, session?: SessionOptions) {
    const s = buildNavigationGraph('shop', {
      pages: {
        checkout: {
          actions: {
            pay: { does: 'Pay', writes: ['order.status'] },
            refund: { does: 'Refund', writes: ['order.status'] },
          },
        },
      },
    }).createSession({ node: 'checkout', state: { 'order.status': '' }, onWarn: () => undefined, ...session });
    s.registerActions('checkout', { handlers: { pay: () => LOST, refund } });
    const fire = async (id: 'checkout.pay' | 'checkout.refund') => {
      const fired = s.fire(id, { source: 'agent' });
      if (!fired.ok) throw new Error(fired.reason);
      await tick();
      return fired.transition.id;
    };
    return { s, fire };
  }

  it.each([
    ['waits for its report', () => undefined],
    ['is still at work', () => new Promise(() => undefined)],
  ])('not even for a neighbour that %s', async (_state, handler) => {
    const { s, fire } = counter(handler);
    await fire('checkout.pay');
    const refund = await fire('checkout.refund');
    s.updateState({ 'order.status': 'paid' });
    expect(s.state()['order.status']).toBe('paid');
    expect(s.awaitingSettlement()).toEqual([refund]);
    expect(s.groundTruth().text).not.toContain('DID happen');
    // Naming it settles it, and so does the app's answer for the first one.
    s.updateState({ 'order.status': 'refunded' }, { transitionId: refund });
    expect(await s.settlementOf(refund)).toMatchObject({ effectStatus: 'performed' });
  });

  it('a report from inside its own handler is still its own', async () => {
    const { s, fire } = counter(() => void s.updateState({ 'order.status': 'refunded' }));
    await fire('checkout.pay');
    expect(await s.settlementOf(await fire('checkout.refund'))).toMatchObject({ effectStatus: 'performed' });
  });

  it('a named report with none of its declared writes is not an answer', async () => {
    const { session, pay } = checkout(() => LOST);
    const id = await pay();
    session.updateState({ submitting: false }, { transitionId: id });
    expect(session.unknownOutcomes().map((row) => row.id)).toEqual([id]);
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(session.unknownOutcomes()).toEqual([]);
  });

  it('not even while the check holds, because it may have held all along', async () => {
    const { session, pay } = checkout(() => LOST, {
      verify: ORDERED,
      session: { node: 'checkout', state: { 'order.id': 'FIRST', submitting: true } },
    });
    const id = await pay();
    session.updateState({ submitting: false }, { transitionId: id });
    expect(session.unknownOutcomes().map((row) => row.id)).toEqual([id]);
  });

  it('one of several declared writes is an answer: the rest can follow', async () => {
    const { session } = world(
      { pages: { home: { actions: { order: { does: 'Order', writes: ['order.id', 'order.total'] } } } } },
      ['order'],
      'home',
    );
    const fired = session.fire('home.order', { source: 'agent' });
    if (!fired.ok) throw new Error(fired.reason);
    await tick();
    session.updateState({ 'order.id': 'A1' }, { transitionId: fired.transition.id });
    expect(session.unknownOutcomes()).toEqual([]);
    expect(session.transitions().find((t) => t.id === fired.transition.id)).toMatchObject({ outcome: 'committed' });
  });

  it('superseded first and lost after is held the same way as lost first', async () => {
    const { session, press, pay, port, row } = checkout(async () => {
      await tick();
      return LOST;
    });
    const fired = press();
    if (!fired.ok) throw new Error(fired.reason);
    const { id } = fired.transition;
    session.reject(id, { outcome: 'superseded' });
    await tick();
    await tick();
    expect(session.unknownOutcomes()).toEqual([]);
    expect(row(id)).toMatchObject({ outcome: 'superseded', outcomeUnknown: true });
    expect(port.call('shop.do_action', { action: 'checkout.pay' })).toMatchObject({
      reason: 'DUPLICATE_EXECUTION',
      why: expect.stringContaining('may or may not'),
    });
    const entries = session.commitLog().length;
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(row(id)).toMatchObject({ outcome: 'committed', effectVerified: true });
    expect(session.commitLog()).toHaveLength(entries + 1);
    void pay;
  });

  it('and an outside no reopens it', async () => {
    const { session, press } = checkout(async () => {
      await tick();
      return LOST;
    });
    const fired = press();
    if (!fired.ok) throw new Error(fired.reason);
    session.reject(fired.transition.id, { outcome: 'superseded' });
    await tick();
    await tick();
    session.observeEffect(fired.transition.id, { source: 'webhook', status: 'refused' });
    expect(press().ok).toBe(true);
  });
});
