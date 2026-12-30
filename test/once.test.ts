/**
 * ONCE — a performed action stays performed, and only a person reopens it.
 *
 * The measured failure this exists for (the duplicate-execution row of the
 * context-error corpus): an agent fired a high-effect action, the fire SETTLED,
 * and a later turn — planning from a context that still showed the button —
 * fired it again. `single-flight` cannot catch that: its whole law is "one
 * occurrence at a time", and by the second press the first occurrence had come
 * to rest. The consumer's hand-rolled fix taught the two rules this file pins:
 * the window must survive settlement, and a person acting on the screen between
 * the two presses makes the second one legitimate — REPORT it, don't refuse it.
 *
 * WHAT THIS FILE PINS:
 *
 * 1. OFF BY DEFAULT, and `once` is a third mode at the SAME declaration door as
 *    single-flight — one owner of "what counts as the same fire again".
 * 2. THE RECEIPT SURVIVES SETTLEMENT. A settled occurrence refuses the repeat
 *    with `DUPLICATE_EXECUTION`, naming the receipt and the one door that
 *    clears it. While the first is UNSETTLED, `once` says what single-flight
 *    says (`PRIOR_FIRE_PENDING`) — a pending occurrence is the stronger fact.
 * 3. ONLY AN EXECUTED OCCURRENCE COUNTS. A refused first fire minted nothing;
 *    an UNOBSERVABLE one counts — on a repeat-suppression boundary an
 *    unprovable non-execution is not a non-execution.
 * 4. A PERSON ACTING REOPENS IT — and the repeat then FIRES, carrying
 *    `repeated` so the record says out loud it was a knowing second occurrence.
 *    The person's own press of the control is the occurrence itself, never the
 *    reopening evidence (strictly-after, not at).
 * 5. THE SCOPES ARE single-flight's SCOPES, same words, same decline-toward-
 *    refuse rule on an unrenderable payload.
 * 6. THE ROW SAYS SO BEFORE THE FIRE (`alreadyPerformed`, action scope only) —
 *    never send a human to approve a fire that is about to be turned away.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful } from '../src/index.js';
import type { ConcurrencyPolicy, FireResult } from '../src/index.js';
import { validateConcurrency } from '../src/traverse/single-flight.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const ok = (fired: FireResult): Extract<FireResult, { ok: true }> => {
  expect(fired.ok).toBe(true);
  return fired as Extract<FireResult, { ok: true }>;
};
const refused = (fired: FireResult): Extract<FireResult, { ok: false }> => {
  expect(fired.ok).toBe(false);
  return fired as Extract<FireResult, { ok: false }>;
};

function till(opts: { concurrency?: ConcurrencyPolicy } = {}) {
  const map = buildNavigationGraph('till', {
    pages: {
      counter: {
        actions: {
          pay: {
            does: 'Pay the invoice',
            writes: ['invoice.paid'],
            ...(opts.concurrency ? { concurrency: opts.concurrency } : {}),
          },
          look: { does: 'Look at the invoice' },
        },
      },
      receipt: {},
    },
  });
  const session = map.createSession({
    node: 'counter',
    state: { 'invoice.paid': false },
    onWarn: () => undefined,
  });
  session.registerActions('counter', {
    handlers: {
      pay: () => undefined,
      look: () => undefined,
    },
  });
  return { map, session };
}

/** Fire pay and carry it all the way to a settled, performed occurrence. */
async function performedOnce(
  session: ReturnType<typeof till>['session'],
  fireOpts: Record<string, unknown> = {},
): Promise<string> {
  const first = ok(agentPress(session, 'counter.pay', { ...fireOpts }));
  session.updateState({ 'invoice.paid': true }, { transitionId: first.transition.id });
  await tick();
  return first.transition.id;
}

// ---------------------------------------------------------------------------
// The declaration door
// ---------------------------------------------------------------------------

describe("'once' is a mode at the same door as single-flight", () => {
  it('the declaration validates, with every single-flight scope word', () => {
    expect(() => validateConcurrency('pay', { mode: 'once' })).not.toThrow();
    expect(() => validateConcurrency('pay', { mode: 'once', scope: 'payload' })).not.toThrow();
    expect(() => validateConcurrency('pay', { mode: 'once', scope: 'instance' })).not.toThrow();
  });

  it('a graph carrying it builds, and an undeclared action still repeats freely', async () => {
    const { session } = till(); // no declaration at all
    await performedOnce(session);
    expect(agentPress(session, 'counter.pay').ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// The receipt survives settlement
// ---------------------------------------------------------------------------

describe('once — the settled occurrence refuses the repeat', () => {
  it('the refusal names the receipt, the scope, and the one door that reopens it', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const firstId = await performedOnce(session);
    const second = refused(agentPress(session, 'counter.pay'));
    expect(second).toEqual({
      ok: false,
      reason: 'DUPLICATE_EXECUTION',
      affordanceId: 'counter.pay',
      priorTransitionId: firstId,
      scope: 'action',
      howToRepeat: expect.stringContaining('person') as unknown as string,
    });
    // And it says out loud that no clock reopens it.
    expect(second).toMatchObject({
      howToRepeat: expect.stringContaining('No timeout') as unknown as string,
    });
  });

  it('while the first is UNSETTLED it is PRIOR_FIRE_PENDING — the stronger fact first', () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    ok(agentPress(session, 'counter.pay'));
    expect(refused(agentPress(session, 'counter.pay')).reason).toBe(
      'PRIOR_FIRE_PENDING',
    );
  });

  it('looks, questions, other fires and elapsed turns reopen nothing', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const firstId = await performedOnce(session);
    session.available();
    session.settlementIfKnown(firstId);
    agentPress(session, 'counter.look');
    await tick();
    expect(refused(agentPress(session, 'counter.pay')).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });

  it('a press that its own function makes reopens nothing as the app, and reopens it as a person (the guide says which word to write)', async () => {
    for (const [source, second] of [['system', 'DUPLICATE_EXECUTION'], ['user', 'ran']] as const) {
      const { session } = till({ concurrency: { mode: 'once' } });
      session.registerActions('counter', { handlers: { pay: () => void session.fire('counter.look', { source }) } });
      await performedOnce(session);
      const again = agentPress(session, 'counter.pay');
      expect(again.ok ? 'ran' : again.reason).toBe(second);
    }
  });

  it.each<[whose: string, opts: { principal?: 'user' }, second: string]>([
    ['as a step of nobody, and it reopens nothing', {}, 'DUPLICATE_EXECUTION'],
    ['as a step of a person, and it reopens it', { principal: 'user' }, 'ran'],
  ])('a page or a change that comes from its own function is told %s (the guide says how to tell it)', async (_whose, opts, second) => {
    const tells: ((session: ReturnType<typeof till>['session']) => unknown)[] = [
      (session) => (session.sync('receipt', opts), session.sync('counter')),
      (session) => session.updateState({ total: 0 }, { stimulus: 'push', ...opts }),
    ];
    for (const tell of tells) {
      const { session } = till({ concurrency: { mode: 'once' } });
      session.registerActions('counter', { handlers: { pay: () => void tell(session) } });
      await performedOnce(session);
      const again = agentPress(session, 'counter.pay');
      expect(again.ok ? 'ran' : again.reason).toBe(second);
    }
  });

  it('a REFUSED first occurrence minted no receipt — the retry is clean', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const first = ok(agentPress(session, 'counter.pay'));
    session.reject(first.transition.id);
    await tick();
    expect(agentPress(session, 'counter.pay').ok).toBe(true);
  });

  it.each<[how: string, after: (mail: Promise<never>) => Promise<unknown>, times: object]>([
    ['is caught: each of them is paid once', (mail) => mail.catch(() => undefined), { A: 1, B: 1 }],
    ['is thrown: the report of B counts as the one of A, and B is paid again', (mail) => mail, { A: 1, B: 2 }],
  ])('two invoices are paid at one time, and what breaks after that %s (the guide says so)', async (_how, after, times) => {
    const paid = { A: 0, B: 0 };
    const concurrency: ConcurrencyPolicy = { mode: 'once', scope: 'instance' };
    const pay = { does: 'Pay it', writes: ['paid'], concurrency };
    const session = buildNavigationGraph('till', { pages: { till: { areas: { invoice: { does: 'One invoice', repeats: true, actions: { pay } } } } } })
      .createSession({ node: 'till', state: {}, onWarn: () => undefined });
    const ticks = async (count: number) => { for (let i = 0; i < count; i++) await tick(); };
    for (const [instance, slow] of [['A', 3], ['B', 1]] as const) {
      session.registerActions('till.invoice', { instance, handlers: { pay: async () => {
        await ticks(slow);
        paid[instance]++;
        session.updateState({ paid: `${paid.A} and ${paid.B}` });
        await after(tick().then(() => { throw new Error('no mail today'); }));
      } } });
    }
    for (const _round of [1, 2]) {
      for (const instance of ['A', 'B']) session.fire('till.invoice.pay', { source: 'system', instance });
      await ticks(8);
    }
    expect(paid).toEqual(times);
  });

  it('an UNOBSERVABLE occurrence counts — unprovable non-execution is not non-execution', async () => {
    const map = buildNavigationGraph('till', {
      pages: {
        counter: { actions: { ping: { does: 'Ping', concurrency: { mode: 'once' } } } },
      },
    });
    const session = map.createSession({
      node: 'counter',
      state: {},
      onWarn: () => undefined,
      // An allowed no-op: nothing is registered, the fire records and settles
      // 'unobservable' at once — the exact settlement this test is about.
      allowUnmaterializedFires: true,
    });
    expect(agentPress(session, 'counter.ping').ok).toBe(true);
    await tick();
    expect(refused(agentPress(session, 'counter.ping')).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });
});

// ---------------------------------------------------------------------------
// The person reopens it — report, don't refuse
// ---------------------------------------------------------------------------

describe('once — a person acting on the screen makes the repeat legitimate', () => {
  it('the repeat FIRES and carries `repeated`, naming receipt and evidence', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const firstId = await performedOnce(session);
    const moved = ok(session.fire('counter.look', { source: 'user' }));
    const second = ok(agentPress(session, 'counter.pay'));
    expect(second.repeated).toEqual({
      priorTransitionId: firstId,
      personActedSince: {
        transitionId: moved.transition.id,
        basis: 'caller-asserted',
      },
    });
    // An ordinary first fire never carries the field.
    expect(ok(agentPress(session, 'counter.look')).repeated).toBeUndefined();
  });

  it("a function of the app that an AGENT's press calls is no person acting", async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const note = contextful(() => undefined); // what the app calls directly counts for a person
    session.registerActions('counter', { actions: { note: { does: 'Write a note' }, tidy: { does: 'Tidy up' } } as never, handlers: { note, tidy: () => note() } });
    await performedOnce(session);

    ok(agentPress(session, 'counter.tidy'));
    await tick();
    expect(session.transitions().map(({ cause }) => cause.affordanceId)).toContain('counter.note');
    expect(refused(agentPress(session, 'counter.pay')).reason).toBe('DUPLICATE_EXECUTION');

    note(); // nobody presses anything here: so it is a click of the person
    await tick();
    expect(ok(agentPress(session, 'counter.pay')).repeated).toBeDefined();
  });

  it("the person's own press IS the occurrence, never its own reopening evidence", async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    await performedOnce(session, { source: 'user' });
    expect(refused(agentPress(session, 'counter.pay')).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });

  it('the reopened occurrence starts its own window — a third press is refused again', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    await performedOnce(session);
    session.fire('counter.look', { source: 'user' });
    const second = ok(agentPress(session, 'counter.pay'));
    session.updateState({ 'invoice.paid': true }, { transitionId: second.transition.id });
    await tick();
    expect(refused(agentPress(session, 'counter.pay')).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });
});

// ---------------------------------------------------------------------------
// Scopes — single-flight's words, single-flight's stance
// ---------------------------------------------------------------------------

describe('once — the scopes are the same words as single-flight', () => {
  it("under 'instance', another card is another occurrence — and the record now says which card", async () => {
    const { session } = till({ concurrency: { mode: 'once', scope: 'instance' } });
    const first = ok(agentPress(session, 'counter.pay', { instance: 'inv-1' }));
    expect(first.transition.instance).toBe('inv-1');
    session.updateState({ 'invoice.paid': true }, { transitionId: first.transition.id });
    await tick();
    expect(agentPress(session, 'counter.pay', { instance: 'inv-2' }).ok).toBe(true);
    expect(
      refused(agentPress(session, 'counter.pay', { instance: 'inv-1' })).reason,
    ).toBe('DUPLICATE_EXECUTION');
  });

  it("under 'payload', only a PROVEN difference is a difference", async () => {
    const { session } = till({ concurrency: { mode: 'once', scope: 'payload' } });
    await performedOnce(session, { payload: { amount: 10 } });
    const different = ok(
      agentPress(session, 'counter.pay', { payload: { amount: 20 } }),
    );
    // Settle it: an OPEN flight would (correctly) answer PRIOR_FIRE_PENDING
    // for the unrenderable probe below — pending is the stronger fact.
    session.updateState({ 'invoice.paid': true }, { transitionId: different.transition.id });
    await tick();
    expect(
      refused(agentPress(session, 'counter.pay', { payload: { amount: 10 } })).reason,
    ).toBe('DUPLICATE_EXECUTION');
    // Unrenderable on either side: no provable difference, so no claimed one.
    expect(
      refused(
        agentPress(session, 'counter.pay', { payload: new Map([['amount', 10]]) }),
      ).reason,
    ).toBe('DUPLICATE_EXECUTION');
  });

  it.each([[undefined, 'x'], ['x', undefined], ['x', 'y']])("under 'payload', no agent makes another occurrence of it with a row where there are none (%s, then %s)", async (first, second) => {
    const press = (session: ReturnType<typeof till>['session'], source: 'agent' | 'user', instance?: string) =>
      source === 'agent'
        ? agentPress(session, 'counter.pay', { instance, payload: { amount: 10 } })
        : session.fire('counter.pay', { source, instance, payload: { amount: 10 } });
    const { session } = till({ concurrency: { mode: 'once', scope: 'payload' } });
    const { transition } = ok(press(session, 'agent', first));
    expect(refused(press(session, 'agent', second)).reason).toBe('PRIOR_FIRE_PENDING');
    session.updateState({ 'invoice.paid': true }, { transitionId: transition.id });
    await tick();
    expect(refused(press(session, 'agent', second)).reason).toBe('DUPLICATE_EXECUTION');
    // A person is not stopped by that: their click goes by what the app says of it, as before.
    expect(press(session, 'user', second).ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// The row says so before the fire
// ---------------------------------------------------------------------------

describe('once — the served row carries the verdict', () => {
  it('alreadyPerformed appears after settlement, and a person acting clears it', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const row = () => session.available().edges.find((e) => e.affordanceId === 'counter.pay')!;
    expect(row()).not.toHaveProperty('alreadyPerformed');
    await performedOnce(session);
    expect(row().alreadyPerformed).toBe(true);
    session.fire('counter.look', { source: 'user' });
    expect(row()).not.toHaveProperty('alreadyPerformed');
    // A control that declared nothing never carries the verdict.
    expect(
      session.available().edges.find((e) => e.affordanceId === 'counter.look'),
    ).not.toHaveProperty('alreadyPerformed');
  });
});
