/**
 * OUTCOME UNKNOWN — the app sent the work and lost contact before it heard back.
 *
 * The measured failure: a handler placed an order, the server took it, and the
 * reply was lost. The handler had two words for that, "it worked" and "it
 * failed", so it threw, and the fire settled as 'refused' — the same answer as
 * work the server turned down. A 'refused' settlement also erases the `mode:
 * 'once'` receipt, so the one declaration that exists to stop a second run let
 * the second run through.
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
    session?: Partial<SessionOptions>;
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
      stepsWithUnknownOutcome: [{ step: 'checkout.place-order', transitionId: id }],
    });
    expect(next.howToAct).toMatch(/do not perform them again/i);
    session.reject(id);
    expect(port.call('shop.journey.buy')).toMatchObject({ readySteps: [{ step: 'checkout.place-order' }] });
    expect(port.call('shop.journey.buy')).not.toHaveProperty('stepsWithUnknownOutcome');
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

  it("a late report the app's own check accepts is a yes", async () => {
    const world = shop({ concurrency: { mode: 'once' }, verify: { 'order.id': { eq: 'A1' } } });
    const { id } = ok(world.press()).transition;
    await tick();
    world.session.updateState({ 'order.id': 'A1' }, { transitionId: id });
    expect(asked(world, id)).toMatchObject({ outcomeNow: 'committed' });
    expect(world.session.groundTruth().text).toMatch(/DID happen/);
    expect(world.press().ok).toBe(false);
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
  it('an action that declares no writes is answered by any report that names it', async () => {
    const { session, port } = shop();
    const { id } = ok(session.fire('checkout.finish', { source: 'agent' })).transition;
    await tick();
    session.updateState({ note: 'the order page opened' }, { transitionId: id });
    expect(session.unknownOutcomes()).toEqual([]);
    expect(port.call('shop.did_it_work', { transitionId: id })).toMatchObject({
      outcomeNow: 'committed',
      effectVerified: 'unobservable',
    });
  });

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

  it('a state report that already landed is overruled, even one naming the fire', async () => {
    const world = shop({
      handler: () => ({ ok: 'unknown' }),
    });
    const fired = ok(world.press());
    world.session.updateState({ 'order.id': 'A1' }, { transitionId: fired.transition.id });
    await tick();
    const row = world.session.transitions().find((entry) => entry.id === fired.transition.id);
    expect(row).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
  });
});

describe("an answer the app gave before contact was lost counts as if it came after", () => {
  type World = { session: ReturnType<typeof shop>['session']; id: string };
  const flag = ({ session }: World) => session.updateState({ note: 'saving' });
  const lands = ({ session }: World) => session.updateState({ 'order.id': 'A1' }, { stimulus: 'push' });
  const outside = (status: 'performed' | 'refused') => ({ session, id }: World) =>
    void session.observeEffect(id, { source: 'processor', status });
  const check: VerifyContract = { 'order.id': { ne: '' } };

  async function lostAfter(verify: VerifyContract | undefined, steps: Array<(world: World) => unknown>) {
    const world = shop({
      concurrency: { mode: 'once' },
      verify,
      handler: async () => {
        const id = world.session.transitions()[0].id;
        for (const step of steps) step({ session: world.session, id });
        return { ok: 'unknown', error: 'reply lost' };
      },
    });
    const { session, press, port } = world;
    const seen: Array<[string, boolean]> = [];
    session.on('transition', (row) => seen.push([row.outcome, row.outcomeUnknown === true]));
    const fired = ok(press());
    await tick();
    const [row] = session.transitions();
    const told = port.call('shop.did_it_work', { transitionId: fired.transition.id });
    // Copied before the second press, which sends events of its own.
    return { row, told, seen: [...seen], session, press, again: press().ok };
  }

  // The flag closes the fire first in every one of these, as done or (with a check) as refused.
  it.each([
    ['no check', undefined],
    ['a check the flag failed', check],
  ])('an outside no: it did not happen, and it may be tried again (%s)', async (_, verify) => {
    const { row, told, seen, again } = await lostAfter(verify, [flag, outside('refused')]);
    expect(row).toMatchObject({ outcome: 'rejected' });
    expect(row.outcomeUnknown).toBeUndefined();
    expect(told).toMatchObject({ outcomeNow: 'rejected' });
    expect(seen.at(-1)).toEqual(['rejected', false]);
    expect(again).toBe(true);
  });

  it("reject() after the check had already failed: the app's no, not only the check's", async () => {
    const { row, again } = await lostAfter(check, [flag, ({ session, id }) => session.reject(id)]);
    expect(row).toMatchObject({ outcome: 'rolled-back' });
    expect(row.outcomeUnknown).toBeUndefined();
    expect(again).toBe(true);
  });

  it('an outside no about a fire whose tracking was ended', async () => {
    const { row, again } = await lostAfter(undefined, [
      ({ session, id }) => session.reject(id, { outcome: 'superseded' }),
      outside('refused'),
    ]);
    expect(row).toMatchObject({ outcome: 'rejected' });
    expect(again).toBe(true);
  });

  it('an outside yes, once the check holds: it happened, and it is not tried again', async () => {
    const { row, told, seen, again } = await lostAfter(check, [flag, lands, outside('performed')]);
    expect(row).toMatchObject({ outcome: 'committed' });
    expect(row.outcomeUnknown).toBeUndefined();
    expect(told).toMatchObject({ outcomeNow: 'committed' });
    expect(seen.at(-1)).toEqual(['committed', false]);
    expect(again).toBe(false);
  });

  it.each([
    ['yes, then no', [outside('performed'), outside('refused')]],
    ['no, then yes', [outside('refused'), outside('performed')]],
    ['yes, then no, after a flag', [flag, outside('performed'), outside('refused')]],
    ['no, then yes, after a flag', [flag, outside('refused'), outside('performed')]],
  ])('outside sources that contradict each other are no answer: %s', async (_, steps) => {
    const { row, again } = await lostAfter(undefined, steps);
    expect(row).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(again).toBe(false);
  });

  it.each([
    ['yes, then no, both after contact was lost', check, [], ['performed', 'refused']],
    ['yes and no before, and the same no again after', undefined, [flag, outside('performed'), outside('refused')], ['refused']],
    ['yes and no before, and the same yes again after', undefined, [flag, outside('refused'), outside('performed')], ['performed']],
  ] as const)('nor when the last word comes later: %s', async (_, verify, before, after) => {
    const { session, press } = await lostAfter(verify, [...before]);
    const { id } = session.transitions()[0];
    for (const status of after) outside(status)({ session, id });
    expect(session.transitions()[0]).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(press().ok).toBe(false);
    session.reject(id); // the app's own no still settles it
    expect(press().ok).toBe(true);
  });

  it('a no that nothing had contradicted counts at once; a yes after it is kept beside it', async () => {
    const { session } = await lostAfter(undefined, []);
    const { id } = session.transitions()[0];
    outside('refused')({ session, id });
    outside('performed')({ session, id });
    expect(session.transitions()[0]).toMatchObject({
      outcome: 'rejected',
      observations: [{ status: 'refused' }, { status: 'performed' }],
    });
  });

  it('a reject() stands whatever outside sources say after it', async () => {
    const { row } = await lostAfter(undefined, [
      ({ session, id }) => session.reject(id),
      outside('refused'),
      outside('performed'),
    ]);
    expect(row).toMatchObject({ outcome: 'rejected' });
    expect(row.outcomeUnknown).toBeUndefined();
  });

  it('an outside no that closed the fire itself keeps its receipt', async () => {
    const { row, told } = await lostAfter(undefined, [outside('refused')]);
    expect(row).toMatchObject({ outcome: 'rejected' });
    expect(told).toMatchObject({ effectStatus: 'refused' });
    expect(told).not.toHaveProperty('outcomeNow'); // nothing was learned after it
  });

  it('the row says that the outside source is who answered', async () => {
    const { row } = await lostAfter(undefined, [flag, outside('refused')]);
    expect(row.attribution.basis).toBe('external-report');
  });

  it.each([
    ['an outside yes the check still contradicts', [flag, outside('performed')]],
    ["the check's own no", [flag]],
  ])('%s is no answer: still unknown, still closed', async (_, steps) => {
    const { row, seen, again } = await lostAfter(check, steps);
    expect(row).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(seen.at(-1)).toEqual(['pending', true]);
    expect(again).toBe(false);
  });
});

describe('what is on record when contact is lost', () => {
  it('no error given: the receipt claims none', async () => {
    const { press } = shop({ handler: () => ({ ok: 'unknown' }) });
    expect(await ok(press()).whenSettled).not.toHaveProperty('error');
  });

  it('a reader holding the last version learns that something changed', async () => {
    let before = -1;
    const { session, press } = shop({
      handler: () => {
        before = session.version;
        return { ok: 'unknown' };
      },
    });
    await tick(); // mounting is a change of its own
    await ok(press()).whenSettled;
    expect(session.version).toBeGreaterThan(before);
  });

  it.each([
    ['an ordinary one', () => new TypeError('fetch failed'), 'TypeError'],
    ['one that cannot be read', () => Object.defineProperty({}, 'constructor', { get: () => { throw new Error('no'); } }), 'String'],
  ])('the captured action keeps the class of the error: %s', async (_, error, errorClass) => {
    const { session } = shop();
    const placeOrder = contextful(() => ({ ok: 'unknown' as const, error: error() }), {});
    session.registerActions('checkout', { handlers: { 'place-order': placeOrder } });
    placeOrder();
    await tick();
    expect(session.transitions()[0]).toMatchObject({ outcomeUnknown: true, captured: { failure: { errorClass } } });
  });
});

describe("nothing the app's own code throws turns a lost reply into a failure", () => {
  const down = new Error('the logger is down');
  const broken = (): never => {
    throw down;
  };
  const revoked = (): object => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    return proxy;
  };

  /** The app's own error still has to reach the app: collected, not swallowed. */
  async function thrownDuring(run: () => Promise<void>): Promise<unknown[]> {
    const others = process.listeners('unhandledRejection');
    const thrown: unknown[] = [];
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', (error) => thrown.push(error));
    try {
      await run();
      await tick();
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const other of others) process.on('unhandledRejection', other);
    }
    return thrown;
  }

  it.each([
    ['its warning function', {}, false],
    ['its warning function, with no state tap', { stateTap: false as const }, false],
    ['a listener and then its warning function', {}, true],
  ])('%s', async (_, session, listener) => {
    const world = shop({
      concurrency: { mode: 'once' },
      handler: () => ({ ok: 'unknown', error: 'reply lost' }),
      session: { ...session, onWarn: broken },
    });
    if (listener) world.session.on('transition', (row) => void (row.outcomeUnknown && broken()));
    const fired = ok(world.press());
    expect(await thrownDuring(async () => void (await fired.whenSettled))).toEqual([down]);
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending' });
    expect(world.session.transitions()[0]).toMatchObject({ outcome: 'pending', outcomeUnknown: true });
    expect(world.press().ok).toBe(false);
  });

  it('nor does it take back a yes the app had given', async () => {
    const world = shop({
      concurrency: { mode: 'once' },
      handler: () => {
        world.session.observeEffect(world.session.transitions()[0].id, { source: 'processor', status: 'performed' });
        return { ok: 'unknown' };
      },
      session: { onWarn: broken },
    });
    const fired = ok(world.press());
    expect(await thrownDuring(async () => void (await fired.whenSettled))).toEqual([down]);
    expect(world.session.transitions()[0]).toMatchObject({ outcome: 'committed' });
    expect(world.press().ok).toBe(false);
  });

  it("the app's own wrapped function still gets its value back", async () => {
    let up = true;
    const { session } = shop({ session: { onWarn: () => up || broken() } });
    const answer = { ok: 'unknown' as const };
    const placeOrder = contextful(() => answer, {});
    session.registerActions('checkout', { handlers: { 'place-order': placeOrder } });
    up = false;
    expect(await thrownDuring(async () => expect(placeOrder()).toBe(answer))).toEqual([down]);
    expect(session.unknownOutcomes()).toHaveLength(1);
  });

  it.each([
    ['whose reason cannot be read', () => ({ ok: 'unknown', error: Object.defineProperty({}, 'reason', { get: broken }) })],
    ['that is a revoked proxy', () => ({ ok: 'unknown', error: revoked() })],
    ['that cannot be read at all', () => Object.defineProperty({ ok: 'unknown' }, 'error', { get: broken })],
  ])('an error %s', async (_, handler) => {
    const { session, press, port } = shop({ concurrency: { mode: 'once' }, handler });
    const fired = ok(press());
    expect(await fired.whenSettled).toMatchObject({ effectStatus: 'unobservable', outcome: 'pending' });
    expect(session.unknownOutcomes()).toHaveLength(1);
    expect(port.call('shop.did_it_work', { transitionId: fired.transition.id })).toMatchObject({
      outcomeUnknown: true,
      error: '(an error that cannot be read)',
    });
    expect(press().ok).toBe(false);
  });
});
