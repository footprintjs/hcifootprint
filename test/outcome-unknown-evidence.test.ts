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
 * 5. A report that shows nothing does not use up the fire's wait for the one that
 *    does, whoever sends it and however late.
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
    ['the handler throws', undefined, new Error('fetch failed')],
    ['the handler throws and the check still fails', ORDERED, new Error('fetch failed')],
  ])('nor is it turned into a refusal later: %s', async (_label, verify, failure) => {
    let finish = (): void => {};
    const { session, server, press, pay, row, port } = checkout(
      async () => {
        await new Promise<void>((resolve) => (finish = resolve));
        throw failure;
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

  it.each([
    ['shows the order: it happened', { 'order.id': 'A1' }, { effectStatus: 'performed' }],
    ['still does not: nobody knows', { submitting: false }, { effectStatus: 'unobservable' }],
  ])('if the handler finishes first, the next state decides, and when it %s', async (_label, next, receipt) => {
    const { session, server, press, pay } = checkout((live) => void live.updateState({ submitting: true }), {
      verify: ORDERED,
    });
    const id = await pay();
    session.observeEffect(id, { source: 'processor', status: 'performed' });
    expect(press()).toMatchObject({ ok: false, reason: 'PRIOR_FIRE_PENDING' });
    session.updateState(next);
    expect(await session.settlementOf(id)).toMatchObject(receipt);
    expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    expect(server.orders).toBe(1);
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

describe('a report that shows nothing leaves the fire waiting for the one that does', () => {
  const flag = (session: Session) => session.updateState({ submitting: true });
  const order = (session: Session, id = 'A1') => session.updateState({ 'order.id': id, submitting: false });
  const verifies: Array<[string, VerifyContract | undefined]> = [
    ['no verify', undefined],
    ['a verify', ORDERED],
  ];

  describe.each(verifies)('%s', (_name, verify) => {
    it.each([
      ['in the same breath', false],
      ['after an await', true],
    ])('a flag, then the order %s, then a later step throws: it happened, once', async (_when, wait) => {
      const { press, pay, server, port, row } = checkout(
        async (session) => {
          flag(session);
          if (wait) await tick();
          order(session);
          await tick();
          throw new Error('receipt email failed');
        },
        { verify },
      );
      const id = await pay();
      await tick();
      await tick();
      expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({
        effectStatus: 'performed',
        writesObserved: true,
      });
      expect(row(id)).toMatchObject({ outcome: 'committed', effectVerified: true });
      expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
      expect(server.orders).toBe(1);
    });

    it('a flag, then the order, and all goes well: the facts say that it happened, once', async () => {
      const { session, pay } = checkout(
        async () => {
          flag(session);
          await tick();
          order(session);
        },
        { verify },
      );
      await pay();
      await tick();
      const facts = session.groundTruth().text;
      expect(facts).toContain('DID happen — agent fired checkout.pay');
      expect(facts.match(/fired checkout\.pay/g)).toHaveLength(1);
    });
  });

  it('the state may land after the handler is done, as a render does', async () => {
    const { session, press, pay, server } = checkout(() => void flag(session), { verify: ORDERED });
    const id = await pay();
    expect(session.awaitingSettlement()).toEqual([id]);
    expect(press()).toMatchObject({ ok: false, reason: 'PRIOR_FIRE_PENDING' });
    order(session);
    expect(await session.settlementOf(id)).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
    expect(press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    expect(server.orders).toBe(1);
  });

  it('and if what lands says no, it is a no', async () => {
    const { session, pay } = checkout(() => void flag(session), { verify: ORDERED });
    const id = await pay();
    session.updateState({ error: 'declined', submitting: false });
    expect(await session.settlementOf(id)).toMatchObject({ effectStatus: 'refused', verifyHeld: false });
  });

  it('with no state tap there is nothing to wait for: the check decides when the handler is done', async () => {
    const { session, pay } = checkout(() => void flag(session), {
      verify: ORDERED,
      session: { node: 'checkout', stateTap: false } as SessionOptions,
    });
    expect(await session.settlementOf(await pay())).toMatchObject({ effectStatus: 'refused' });
  });

  it('it keeps its place in the queue, ahead of what was fired later', async () => {
    let finish = (): void => {};
    const { session, pay } = checkout(() => new Promise<void>((resolve) => (finish = resolve)), { verify: ORDERED });
    session.registerActions('checkout', {
      actions: { note: { does: 'Leave a note', writes: ['note'], handler: () => undefined } },
    });
    const id = await pay();
    session.fire('checkout.note', { source: 'agent' });
    await tick();
    session.updateState({ submitting: true }, { transitionId: id });
    expect(session.pending().map((row) => row.affordanceId)).toEqual(['checkout.pay', 'checkout.note']);
    finish();
    await tick();
    order(session);
    expect(session.pending().map((row) => row.affordanceId)).toEqual(['checkout.note']);
  });

  it('every standing line keeps saying that it is still open', async () => {
    const { session, pay, port } = checkout(() => {
      flag(session);
      return new Promise(() => undefined);
    });
    const id = await pay();
    const later = { sinceVersion: session.version };
    expect(session.contextBrief().text).toContain('Pending (awaiting app state): checkout.pay.');
    expect(session.contextBrief().text).toContain('fired checkout.pay — Pay for the order [awaiting app state]');
    expect(session.groundTruth(later).text).toContain("Awaiting the app's report: checkout.pay.");
    expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ settled: false });
  });

  it('a further report gets a row of its own, which says only what the app said about it', async () => {
    let unnamed: unknown;
    const { session, pay } = checkout(() => {
      flag(session);
      unnamed = session.updateState({ progress: 1 });
      return new Promise(() => undefined);
    });
    const id = await pay();
    const named = session.updateState({ progress: 2 }, { transitionId: id });
    expect(unnamed).toMatchObject({ transition: { cause: { stimulus: 'unknown' } } });
    expect(named).toMatchObject({ transition: { cause: { stimulus: 'push' } } });
  });

  it('a listener that takes it back during that report is obeyed: it waits for nothing more', async () => {
    const { session, pay, row } = checkout(() => {
      flag(session);
      return new Promise(() => undefined);
    });
    session.on('transition', (t) => {
      if (t.outcome === 'committed') session.reject(t.id);
    });
    const id = await pay();
    expect(row(id)?.outcome).toBe('rolled-back');
    expect(session.pending()).toEqual([]);
  });

  it('the app can still take it back by name', async () => {
    const { session, press, pay, row } = checkout(() => {
      flag(session);
      return new Promise(() => undefined);
    });
    const id = await pay();
    session.reject(id);
    expect(row(id)?.outcome).toBe('rolled-back');
    expect(session.pending()).toEqual([]);
    expect(press().ok).toBe(true);
  });

  it('an outside yes closes it, with one entry in the log', async () => {
    const { session, pay, row } = checkout(() => {
      flag(session);
      return new Promise(() => undefined);
    });
    const id = await pay();
    const entries = session.commitLog().length;
    expect(session.observeEffect(id, { source: 'webhook', status: 'performed' })).toMatchObject({ settled: true });
    expect(session.commitLog()).toHaveLength(entries);
    expect(row(id)?.outcome).toBe('committed');
    expect(session.pending()).toEqual([]);
  });
});

describe('a check that held before the fire proves nothing about it', () => {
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

  it('a function that cannot read the state from before is not complained about, and still counts', async () => {
    const { session, pay, warnings } = checkout(
      (live) => {
        live.updateState({ receipt: { total: 5 } });
        return new Promise(() => undefined);
      },
      { verify: (state) => (state.receipt as { total: number }).total > 0 },
    );
    expect(await session.settlementOf(await pay())).toMatchObject({ effectStatus: 'performed', verifyHeld: true });
    expect(warnings.filter((message) => message.includes('verify predicate'))).toEqual([]);
  });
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
    expect(session.unknownOutcomes().map((entry) => entry.id)).toEqual([id]);
    expect(row(id)?.outcome).toBe('superseded');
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
