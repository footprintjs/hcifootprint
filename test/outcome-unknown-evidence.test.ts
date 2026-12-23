/**
 * WHAT COUNTS AS AN ANSWER — the cases an independent reader broke the first
 * version of `{ ok: 'unknown' }` with.
 *
 * The root of most of them: a fire used to be closed by the FIRST thing reported
 * about it, while its handler was still at work. A loading flag closed it as
 * 'performed', and the app's own `verify`, asked too early, closed it as
 * 'refused', which reopens `once`. Two orders went out.
 *
 * WHAT THIS FILE PINS:
 *
 * 1. While a handler runs, only evidence of the declared effect closes its fire.
 * 2. A yes that the app's own check contradicts closes nothing, on any door.
 * 3. A fire whose outcome is unknown stays that way until something NAMES it, and
 *    its late answer is never credited to a neighbour.
 * 4. Every surface a model or a person decides from keeps saying so.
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

describe('while the handler is at work, only evidence closes its fire', () => {
  const REPORTS = {
    'a loading flag': (session: Session) => session.updateState({ submitting: true }),
    'a snapshot of the whole store': (session: Session) =>
      session.updateState({ 'order.id': '', submitting: true }),
  };

  describe.each(Object.entries(REPORTS))('%s, and then the reply is lost', (_name, report) => {
    it.each([
      ['no verify', undefined],
      ['a verify that does not hold yet', ORDERED],
    ])('with %s: unknown, and a second press is refused', async (_label, verify) => {
      const { session, server, press, pay, row, port } = checkout(
        async (live) => {
          report(live);
          await tick();
          return LOST;
        },
        { verify },
      );
      const id = await pay();
      await tick();

      expect(row(id)).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
      expect(session.unknownOutcomes().map((open) => open.id)).toEqual([id]);
      expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ outcomeUnknown: true });
      expect(session.groundTruth().text).toMatch(/MAY have happened/);
      expect(session.groundTruth().text).not.toMatch(/DID happen|did NOT happen/);
      expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
      expect(server.orders).toBe(1);
    });
  });

  it('a loading flag, and then the app says no: refused, never performed', async () => {
    const { pay, row, port } = checkout(async (live) => {
      live.updateState({ submitting: true });
      await tick();
      return { ok: false, error: 'Card declined' };
    });
    const id = await pay();
    await tick();

    expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ effectStatus: 'refused' });
    expect(row(id)?.outcome).toBe('rolled-back');
  });

  it('a loading flag, and then success: performed once the handler is done, not before', async () => {
    let finish = (): void => {};
    const { session, pay } = checkout(
      async (live) => {
        live.updateState({ submitting: true });
        await new Promise<void>((resolve) => (finish = resolve));
        live.updateState({ 'order.id': 'A1' });
      },
      { verify: ORDERED },
    );
    const id = await pay();
    expect(session.settlementIfKnown(id)).toBeUndefined();

    finish();
    await tick();
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
  });

  it.each([
    ['no verify', undefined],
    ['a verify', ORDERED],
  ])('a loading flag, and then the result by name: kept, and performed (%s)', async (_label, verify) => {
    let id = '';
    const { session, server, press, row } = checkout(
      async (live) => {
        live.updateState({ submitting: true });
        await tick();
        live.updateState({ 'order.id': 'A1' }, { transitionId: id });
        return new Promise(() => {});
      },
      { verify },
    );
    const fired = press();
    if (!fired.ok) throw new Error('the fire was refused');
    id = fired.transition.id;
    await tick();
    await tick();

    expect(session.state()).toMatchObject({ 'order.id': 'A1', submitting: true });
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed' });
    expect(row(id)).toMatchObject({ outcome: 'committed', effectVerified: true });
    expect(session.commitLog().filter((entry) => entry.runtimeStageId === id)).toHaveLength(1);
    expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    expect(server.orders).toBe(1);
  });

  it('a named report that does not satisfy the check yet waits for one that does', async () => {
    const { session, pay, row } = checkout(() => new Promise(() => {}), {
      verify: { status: { eq: 'paid' } },
      session: { node: 'checkout', state: { 'order.id': '', status: 'none' } },
    });
    const id = await pay();
    session.updateState({ 'order.id': 'A1', status: 'processing' }, { transitionId: id });
    expect(session.settlementIfKnown(id)).toBeUndefined();

    session.updateState({ status: 'paid' }, { transitionId: id });
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
    // The first report showed the declared write, and the second does not unsay it.
    expect(row(id)).toMatchObject({ effectVerified: true });
  });

  it("the app's own check is enough, whether or not the declared write was in the report", async () => {
    const { session, pay } = checkout(() => new Promise(() => {}), {
      verify: { status: { eq: 'paid' } },
      session: { node: 'checkout', state: { 'order.id': '', status: 'none' } },
    });
    const id = await pay();
    session.updateState({ status: 'paid' }, { transitionId: id });
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
  });

  it('a fire that is already answered takes no second report, though its handler is still at work', async () => {
    const { session, pay } = checkout(() => new Promise(() => {}));
    const id = await pay();
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(session.updateState({ 'order.id': 'A2' }, { transitionId: id })).toMatchObject({
      ok: false,
      reason: 'UNKNOWN_TRANSITION',
    });
    expect(session.state()).toMatchObject({ 'order.id': 'A1' });
  });

  it('says "not yet known" while the handler is at work, whatever was reported so far', async () => {
    const { session, pay } = checkout((live) => {
      live.updateState({ submitting: true });
      return new Promise(() => {});
    });
    await pay();
    expect(session.groundTruth().text).toMatch(/not yet known/);
    expect(session.groundTruth().text).not.toMatch(/\bran\b|DID happen|did NOT happen/);
  });

  it('the declared effect, observed mid-flight, still closes the fire at once', async () => {
    const { session, pay } = checkout((live) => {
      live.updateState({ 'order.id': 'A1' });
      return new Promise(() => {});
    });
    const id = await pay();
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed' });
  });

  it.each([
    ['the app named the fire', undefined, (s: Session, id: string) => s.updateState({ 'order.id': 'A1' }, { transitionId: id })],
    ['a webhook said so', undefined, (s: Session, id: string) => s.observeEffect(id, { source: 'webhook', status: 'performed' })],
    ['its own check held', ORDERED, (s: Session) => s.updateState({ 'order.id': 'A1' })],
  ])('a real answer outlives the lost reply: %s', async (_label, verify, answer) => {
    let lose = (): void => {};
    const { session, warnings, pay, row } = checkout(
      () => new Promise((resolve) => (lose = () => resolve(LOST))),
      { verify },
    );
    const id = await pay();
    answer(session, id);
    lose();
    await tick();

    expect(row(id)).toMatchObject({ outcome: 'committed' });
    expect(row(id)).not.toHaveProperty('outcomeUnknown');
    expect(warnings.join('\n')).toMatch(/lost contact/);
  });
});

describe("a yes the app's own check contradicts closes nothing", () => {
  it.each([
    ['still running', () => new Promise(() => {})],
    ['finished, waiting for the state', () => undefined],
  ])('a webhook yes while the handler is %s leaves the fire open and once closed', async (_label, handler) => {
    const { session, server, press, pay, row } = checkout(handler, { verify: ORDERED });
    const id = await pay();

    const seen = session.observeEffect(id, { source: 'webhook', status: 'performed' });
    await tick();

    expect(seen).toMatchObject({ ok: true, settled: false });
    expect(row(id)).toMatchObject({ outcome: 'pending', observations: [{ source: 'webhook' }] });
    expect(press().ok).toBe(false);
    expect(server.orders).toBe(1);

    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
  });

  // A processor has confirmed the charge, and then our own side says no: the screen
  // is a moment behind, or the call to our server failed. The two disagree, and a
  // disagreement read as a no would send a second charge.
  it.each([
    ['the handler finishes and the check still fails', ORDERED, { submitting: true }, undefined],
    ['the handler throws', undefined, undefined, new Error('fetch failed')],
    ['the handler throws and the check still fails', ORDERED, undefined, new Error('fetch failed')],
  ])('nor is it turned into a refusal later: %s', async (_label, verify, flag, failure) => {
    let finish = (): void => {};
    const { session, server, press, pay, row, port } = checkout(
      async (live) => {
        if (flag) live.updateState(flag);
        await new Promise<void>((resolve) => (finish = resolve));
        if (failure) throw failure;
      },
      { verify },
    );
    const id = await pay();
    session.observeEffect(id, { source: 'processor', status: 'performed' });
    finish();
    await tick();

    expect(row(id)).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(port.call('shop.did_it_work', { transitionId: id }).effectStatus).not.toBe('refused');
    expect(session.groundTruth().text).toMatch(/MAY have happened/);
    expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    expect(server.orders).toBe(1);

    // And it still takes a real answer, either way.
    session.reject(id);
    expect(row(id)).toMatchObject({ outcome: 'rejected' });
    expect(press().ok).toBe(true);
  });

  it.each([
    ['the app already took it back', 'rolled-back'],
    ['the state showed the effect too', 'committed'],
  ] as const)('a handler that fails afterwards changes nothing when %s', async (_label, outcome) => {
    let fail = (_error: Error): void => {};
    const { session, pay, row } = checkout(() => new Promise((_, reject) => (fail = reject)));
    const id = await pay();
    if (outcome === 'committed') session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    session.observeEffect(id, { source: 'processor', status: 'performed' });
    if (outcome === 'rolled-back') session.reject(id, { outcome });
    fail(new Error('fetch failed'));
    await tick();

    expect(row(id)).toMatchObject({ outcome });
    expect(session.unknownOutcomes()).toEqual([]);
  });

  it('an outright no after that yes is still a no', async () => {
    const { session, press, pay } = checkout(() => new Promise(() => {}), { verify: ORDERED });
    const id = await pay();
    session.observeEffect(id, { source: 'processor', status: 'performed' });
    session.observeEffect(id, { source: 'processor', status: 'refused' });
    expect(session.settlementIfKnown(id)).toMatchObject({ effectStatus: 'refused' });
    expect(press().ok).toBe(true);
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
    expect(again).toMatchObject({ reason: 'DUPLICATE_EXECUTION', priorTransitionId: id });
    expect(again.why).toMatch(/already/i);
    expect(again.why).not.toMatch(/unknown|may have/i);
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
