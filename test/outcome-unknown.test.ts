/**
 * OUTCOME UNKNOWN — the app sent the work and lost contact before it heard back.
 *
 * The measured failure: a handler placed an order, the server took it, and the
 * reply was lost. The handler had two words for that, "it worked" and "it
 * failed", so it threw, and the fire settled as 'refused' — the same answer a
 * declined card gets. A 'refused' settlement also erases the `mode: 'once'`
 * receipt, so the one declaration that exists to stop a second payment let the
 * second payment through.
 *
 * WHAT THIS FILE PINS:
 *
 * 1. `{ ok: 'unknown' }` is not a success and not a refusal, on every surface.
 * 2. `once` still holds after it. `single-flight` reopens, as documented.
 * 3. The real answer can arrive later through the doors that already exist, and
 *    it never rewrites the receipt.
 * 4. It never takes another fire's report.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful, serveToAgent } from '../src/index.js';
import type { ConcurrencyPolicy, FireResult, SessionOptions, VerifyContract } from '../src/index.js';
import { isUnknownOutcome } from '../src/traverse/handler-result.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const ok = (fired: FireResult): Extract<FireResult, { ok: true }> => {
  expect(fired.ok).toBe(true);
  return fired as Extract<FireResult, { ok: true }>;
};

function shop(
  opts: {
    concurrency?: ConcurrencyPolicy;
    verify?: VerifyContract;
    handler?: () => unknown;
    session?: SessionOptions;
  } = {},
) {
  const map = buildNavigationGraph('shop', {
    pages: {
      checkout: {
        actions: {
          'place-order': {
            does: 'Place the order',
            writes: ['order.id'],
            ...(opts.concurrency ? { concurrency: opts.concurrency } : {}),
            ...(opts.verify ? { verify: opts.verify } : {}),
          },
          'save-note': { does: 'Save a note', writes: ['note'] },
          finish: { does: 'Finish and leave', goTo: 'thanks' },
        },
      },
      thanks: { actions: { back: { does: 'Go back' } } },
    },
    journeys: { buy: { does: 'Buy it', steps: ['place-order'] } },
  });
  const session = map.createSession({
    node: 'checkout',
    state: { 'order.id': '', note: '' },
    onWarn: () => {},
    ...opts.session,
  });
  const server = { orders: 0 };
  const lost = opts.handler ?? (() => ({ ok: 'unknown', error: new TypeError('fetch failed') }));
  session.registerActions('checkout', {
    handlers: {
      'place-order': async () => {
        server.orders++;
        return lost();
      },
      'save-note': async () => undefined,
      finish: async () => lost(),
    },
  });
  const press = () => session.fire('checkout.place-order', { source: 'agent' });
  return { session, server, press, port: serveToAgent(session) };
}

describe('the shape is narrow', () => {
  it('reads an own ok of exactly "unknown", and nothing near it', () => {
    expect(isUnknownOutcome({ ok: 'unknown' })).toBe(true);
    expect(isUnknownOutcome({ ok: 'unknown', error: 'x' })).toBe(true);
    for (const data of [null, undefined, 'unknown', { ok: false }, { ok: true }, { ok: undefined }, { status: 'unknown' }, ['unknown']])
      expect(isUnknownOutcome(data)).toBe(false);
    expect(isUnknownOutcome(Object.create({ ok: 'unknown' }))).toBe(false);
  });
});

describe('it is neither a success nor a refusal', () => {
  it('settles unobservable, with the record still open and the reason kept', async () => {
    const { session, press } = shop();
    const settled = await ok(press()).whenSettled;
    expect(settled.effectStatus).toBe('unobservable');
    expect(settled.outcome).toBe('pending');
    expect(settled.transition.outcomeUnknown).toBe(true);
    expect(settled.error).toBeInstanceOf(TypeError);
    expect(settled.produced).toBeUndefined();
    expect(session.pending()).toEqual([]);
    expect(session.awaitingSettlement()).toEqual([]);
  });

  it('a declined card still reads as refused, with no unknown marker', async () => {
    const { press, port } = shop({ handler: () => ({ ok: false, error: 'Card declined' }) });
    const fired = ok(press());
    expect((await fired.whenSettled).effectStatus).toBe('refused');
    const answer = port.call('shop.did_it_work', { transitionId: fired.transition.id });
    expect(answer).toMatchObject({ effectStatus: 'refused', outcome: 'rejected' });
    expect(answer).not.toHaveProperty('outcomeUnknown');
  });

  it('tells the model not to repeat it and not to call it failed', async () => {
    const { press, port } = shop();
    const fired = ok(press());
    await fired.whenSettled;
    const answer = port.call('shop.did_it_work', { transitionId: fired.transition.id });
    expect(answer).toMatchObject({ settled: true, effectStatus: 'unobservable', outcomeUnknown: true });
    expect(answer.howToAct).toMatch(/may or may not have happened/i);
    expect(answer.howToAct).toMatch(/do not perform it again/i);
    expect(answer).not.toHaveProperty('outcomeNow');
  });

  it('a later turn sees it on the row and in the facts block', async () => {
    const { session, press, port } = shop();
    const id = ok(press()).transition.id;
    await tick();
    const here = port.call('shop.whats_here') as unknown as { actions: Array<Record<string, unknown>> };
    expect(here.actions.find((row) => row.action === 'checkout.place-order')).toMatchObject({ priorOutcomeUnknown: id });
    expect(here.actions.find((row) => row.action === 'checkout.save-note')).not.toHaveProperty('priorOutcomeUnknown');
    expect(session.groundTruth().text).toMatch(/MAY have happened/);
    expect(session.groundTruth().text).not.toMatch(/DID happen|did NOT happen/);
    expect(session.contextBrief().text).toMatch(/outcome unknown/);
    expect(session.contextBrief().text).not.toMatch(/awaiting app state/);
  });

  it('a journey neither completes the step nor offers it again', async () => {
    const { session, port } = shop();
    const id = (port.call('shop.journey.buy', { step: 'place-order' }) as { transitionId: string }).transitionId;
    await tick();
    const next = port.call('shop.journey.buy');
    expect(session.journeyPlan('buy').steps[0].status).not.toBe('done');
    expect(next).toMatchObject({
      standing: 'in-progress',
      readySteps: [],
      laterSteps: [],
      outcomeUnknown: [{ step: 'checkout.place-order', transitionId: id }],
    });
    expect(next.howToAct).toMatch(/do not perform them again/i);
    session.reject(id);
    expect(port.call('shop.journey.buy')).toMatchObject({ readySteps: [{ step: 'checkout.place-order' }] });
    expect(port.call('shop.journey.buy')).not.toHaveProperty('outcomeUnknown');
  });

  it('lists the fire for the app to reconcile, and drops it once answered', async () => {
    const { session, press } = shop();
    const id = ok(press()).transition.id;
    await tick();
    expect(session.unknownOutcomes()).toMatchObject([{ id, affordanceId: 'checkout.place-order', does: 'Place the order' }]);
    session.reject(id);
    expect(session.unknownOutcomes()).toEqual([]);
  });
});

describe('what may be pressed again', () => {
  it("mode 'once' still holds: the lost reply is not proof that nothing ran", async () => {
    const { press, server } = shop({ concurrency: { mode: 'once' } });
    await ok(press()).whenSettled;
    const again = press();
    expect(again).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    // Nobody knows that it was performed, so the refusal may not say so.
    expect((again as { howToRepeat: string }).howToRepeat).toMatch(/may or may not have happened/);
    expect((again as { howToRepeat: string }).howToRepeat).not.toMatch(/already been performed/);
    await tick();
    expect(server.orders).toBe(1);
  });

  it("mode 'once' reopens when the app later learns it was refused", async () => {
    const { session, press } = shop({ concurrency: { mode: 'once' } });
    const fired = ok(press());
    await fired.whenSettled;
    session.reject(fired.transition.id);
    expect(press().ok).toBe(true);
  });

  it("'single-flight' covers one attempt at a time, so it reopens", async () => {
    const { press } = shop({ concurrency: { mode: 'single-flight' } });
    await ok(press()).whenSettled;
    expect(press().ok).toBe(true);
  });
});

describe('the real answer may arrive later, beside the receipt', () => {
  const asked = (world: ReturnType<typeof shop>, id: string) =>
    world.port.call('shop.did_it_work', { transitionId: id });

  it('a state report naming the fire: it happened', async () => {
    const world = shop();
    const { id } = ok(world.press()).transition;
    await tick();
    expect(world.session.updateState({ 'order.id': 'A1' }, { transitionId: id })).toMatchObject({ ok: true, attributed: true });
    const answer = asked(world, id);
    expect(answer).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending', outcomeNow: 'committed' });
    expect(answer).not.toHaveProperty('outcomeUnknown');
    expect(world.session.groundTruth().text).toMatch(/DID happen/);
  });

  it('a report that names no fire is not an answer, even on the same state keys', async () => {
    const { session, press } = shop();
    const { id } = ok(press()).transition;
    await tick();
    // A refetch, a reset to empty, a person ordering by hand: the keys cannot say.
    for (const value of ['', 'A1']) {
      expect(session.updateState({ 'order.id': value })).toMatchObject({ ok: true, attributed: false });
      const fires = session.transitions().filter((row) => row.cause.kind === 'fired');
      expect(fires).toMatchObject([{ id, outcome: 'pending', outcomeUnknown: true }]);
    }
  });

  it('a late yes completes the journey step', async () => {
    const { session, port } = shop();
    const { transitionId } = port.call('shop.journey.buy', { step: 'place-order' }) as { transitionId: string };
    await tick();
    session.updateState({ 'order.id': 'A1' }, { transitionId });
    expect(session.journeyPlan('buy').steps[0].status).toBe('done');
    expect(port.call('shop.journey.buy')).toMatchObject({ frame: 'completed', judgment: 'done' });
  });

  it('a fire already in the log takes its answer without a second entry or a page jump', async () => {
    const { session, port } = shop();
    const { id } = ok(session.fire('checkout.finish', { source: 'agent' })).transition;
    await tick();
    const entries = () => session.commitLog().filter((entry) => entry.runtimeStageId === id).length;
    expect(entries()).toBe(1);
    // It declared no writes, so it takes no state report, as before.
    expect(session.updateState({ note: 'x' }, { transitionId: id })).toMatchObject({ ok: false, reason: 'UNKNOWN_TRANSITION' });
    expect(session.unknownOutcomes()).toHaveLength(1);
    expect(session.observeEffect(id, { source: 'webhook', status: 'performed' }).ok).toBe(true);
    expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({ outcome: 'pending', outcomeNow: 'committed' });
    expect(entries()).toBe(1);
    expect(session.node).toBe('checkout');
  });

  it('reject(): it did not happen', async () => {
    const world = shop();
    const { id } = ok(world.press()).transition;
    await tick();
    expect(world.session.reject(id).outcome).toBe('rejected');
    expect(asked(world, id)).toMatchObject({ outcomeNow: 'rejected' });
    expect(asked(world, id)).not.toHaveProperty('outcomeUnknown');
  });

  it.each([
    ['performed', 'committed'],
    ['refused', 'rejected'],
  ] as const)('observeEffect(%s) from a webhook', async (status, outcomeNow) => {
    const world = shop({ concurrency: { mode: 'once' } });
    const { id } = ok(world.press()).transition;
    await tick();
    expect(world.session.observeEffect(id, { source: 'webhook', status })).toMatchObject({ ok: true, settled: false });
    expect(asked(world, id)).toMatchObject({ outcomeNow });
    expect(asked(world, id)).not.toHaveProperty('outcomeUnknown');
    expect(world.press().ok).toBe(status === 'refused');
  });

  it.each([
    ['A1', 'committed', /DID happen/],
    ['declined', 'rejected', /did NOT happen/],
  ])("the app's own check still has the last word on a late report (%s)", async (value, outcomeNow, facts) => {
    const world = shop({ concurrency: { mode: 'once' }, verify: { 'order.id': { eq: 'A1' } } });
    const { id } = ok(world.press()).transition;
    await tick();
    world.session.updateState({ 'order.id': value }, { transitionId: id });
    expect(asked(world, id)).toMatchObject({ outcomeNow });
    expect(world.session.groundTruth().text).toMatch(facts);
    expect(world.press().ok).toBe(outcomeNow === 'rejected');
  });

  it('a webhook yes against a check that does not hold settles nothing, and once stays closed', async () => {
    // The reply was lost, so this screen may simply be out of date. Two sources
    // disagree: that is still "nobody knows", never a licence to pay again.
    const world = shop({ concurrency: { mode: 'once' }, verify: { 'order.id': { eq: 'A1' } } });
    const { id } = ok(world.press()).transition;
    await tick();
    const paid = { source: 'webhook', status: 'performed' } as const;
    expect(world.session.observeEffect(id, paid)).toMatchObject({ ok: true, settled: false });
    expect(asked(world, id)).toMatchObject({ outcomeUnknown: true });
    expect(world.session.observationsOf(id)).toMatchObject([paid]);
    expect(world.press()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    // The state catches up, and the same report now answers it.
    world.session.updateState({ 'order.id': 'A1' });
    world.session.observeEffect(id, paid);
    expect(asked(world, id)).toMatchObject({ outcomeNow: 'committed' });
  });

  it('answers once: a second named report is refused by name', async () => {
    const { session, press } = shop();
    const { id } = ok(press()).transition;
    await tick();
    session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(session.updateState({ 'order.id': 'A2' }, { transitionId: id })).toMatchObject({ ok: false, reason: 'UNKNOWN_TRANSITION' });
  });
});

describe('it never takes a neighbour’s report', () => {
  it('a bare report goes to the fire still waiting for one', async () => {
    const { session, press } = shop();
    const lost = ok(press()).transition.id;
    await tick();
    const note = ok(session.fire('checkout.save-note', { source: 'agent' })).transition.id;
    await tick();
    session.updateState({ note: 'hello' });
    const outcome = (id: string) => session.transitions().find((row) => row.id === id)?.outcome;
    expect(outcome(note)).toBe('committed');
    expect(outcome(lost)).toBe('pending');
  });

  it('a report about something else settles nothing', async () => {
    const { session, press } = shop();
    ok(press());
    await tick();
    session.updateState({ banner: 'offline' });
    expect(session.transitions().filter((row) => row.outcomeUnknown).length).toBe(1);
  });
});

describe('fires that commit before the handler runs', () => {
  it('a claimed navigation is withdrawn: nobody knows the app left the page', async () => {
    const { session, port } = shop();
    const fired = ok(session.fire('checkout.finish', { source: 'agent' }));
    expect(session.node).toBe('thanks');
    const settled = await fired.whenSettled;
    expect(settled).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending' });
    expect(session.node).toBe('checkout');
    expect(port.call('shop.did_it_work', { transitionId: fired.transition.id })).toMatchObject({ outcomeUnknown: true });
  });

  it('a page move the app reported is kept: that part was observed', async () => {
    const { session } = shop();
    const fired = ok(session.fire('checkout.finish', { source: 'agent' }));
    session.sync('thanks');
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'unobservable' });
    expect(session.node).toBe('thanks');
  });

  it("the app's own wrapped function says it too, and still gets its value back", async () => {
    const { session } = shop();
    const answer = { ok: 'unknown' as const };
    const placeOrder = contextful(() => answer, {});
    session.registerActions('checkout', { handlers: { 'place-order': placeOrder } });
    expect(placeOrder()).toBe(answer);
    await tick();
    expect(session.unknownOutcomes()).toMatchObject([{ affordanceId: 'checkout.place-order' }]);
  });

  it.each([
    ['writes', { writes: ['order.id'] }],
    ['no writes', {}],
  ])('survives its component unmounting before the reply is lost (%s)', async (_, effect) => {
    const { session, port } = shop();
    let lose = (): void => {};
    const group = session.registerActions('checkout', {
      actions: {
        gift: {
          does: 'Send a gift',
          ...effect,
          handler: () => new Promise((resolve) => (lose = () => resolve({ ok: 'unknown' }))),
        },
      },
    });
    await tick();
    const fired = ok(session.fire('checkout.gift', { source: 'agent' }));
    await tick();
    group.unregister();
    lose();
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'unobservable' });
    expect(session.unknownOutcomes()).toMatchObject([{ affordanceId: 'checkout.gift', does: 'Send a gift' }]);
    expect(port.call('shop.whats_here').ok).not.toBe(false);
    expect(session.updateState({ 'order.id': 'A9' })).toMatchObject({ ok: true });
    expect(session.reject(fired.transition.id).outcome).toBe('rejected');
  });

  it('works in a session with no state tap', async () => {
    const { press } = shop({ session: { node: 'checkout', stateTap: false } });
    expect(await ok(press()).whenSettled).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending' });
  });

  it('a state report that already landed is stronger, and stands', async () => {
    const world = shop({
      handler: () => ({ ok: 'unknown' }),
    });
    const fired = ok(world.press());
    world.session.updateState({ 'order.id': 'A1' }, { transitionId: fired.transition.id });
    await tick();
    const row = world.session.transitions().find((entry) => entry.id === fired.transition.id);
    expect(row).toMatchObject({ outcome: 'committed', effectVerified: true });
    expect(row).not.toHaveProperty('outcomeUnknown');
  });
});
