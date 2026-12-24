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
 *    The window starts where the occurrence's own function ENDED: a press made
 *    while it runs may be its own work, and nobody can prove that it is not.
 * 6. THE ROW SAYS SO BEFORE THE FIRE (`alreadyPerformed`, action scope only) —
 *    never send a human to approve a fire that is about to be turned away.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful } from '../src/index.js';
import type { ConcurrencyPolicy, FireResult } from '../src/index.js';
import { validateConcurrency } from '../src/traverse/single-flight.js';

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
  const first = ok(session.fire('counter.pay', { source: 'agent', ...fireOpts }));
  session.updateState({ 'invoice.paid': true }, { transitionId: first.transition.id });
  await tick();
  return first.transition.id;
}

/** Two ordinary buttons, both the app's own wrapped functions. `save` runs `work`. */
function notes(work: (press: { filter: () => void }) => unknown) {
  const session = buildNavigationGraph('notes', {
    pages: {
      list: {
        actions: {
          save: { does: 'Save the note', writes: ['saved'], concurrency: { mode: 'once' } },
          filter: { does: 'Filter the list' },
        },
      },
    },
  }).createSession({ node: 'list', state: { saved: false }, onWarn: () => undefined });
  const filter = contextful(() => undefined, {});
  let saves = 0;
  const save = contextful(() => {
    saves += 1;
    return work({ filter });
  }, {});
  session.registerActions('list', { handlers: { save, filter } });
  const again = (): string => {
    const fired = session.fire('list.save', { source: 'agent' });
    return fired.ok ? 'RAN' : fired.reason;
  };
  const row = () => session.available().edges.find((edge) => edge.affordanceId === 'list.save');
  return { session, save, filter, again, row, saves: () => saves };
}

/** A promise the test finishes when it likes. */
function held(): { until: Promise<void>; finish: () => void } {
  let finish = (): void => undefined;
  const until = new Promise<void>((resolve) => (finish = resolve));
  return { until, finish };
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
    expect(session.fire('counter.pay', { source: 'agent' }).ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// The receipt survives settlement
// ---------------------------------------------------------------------------

describe('once — the settled occurrence refuses the repeat', () => {
  it('the refusal names the receipt, the scope, and the one door that reopens it', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const firstId = await performedOnce(session);
    const second = refused(session.fire('counter.pay', { source: 'agent' }));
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
    ok(session.fire('counter.pay', { source: 'agent' }));
    expect(refused(session.fire('counter.pay', { source: 'agent' })).reason).toBe(
      'PRIOR_FIRE_PENDING',
    );
  });

  it('looks, questions, other fires and elapsed turns reopen nothing', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const firstId = await performedOnce(session);
    session.available();
    session.settlementIfKnown(firstId);
    session.fire('counter.look', { source: 'agent' });
    await tick();
    expect(refused(session.fire('counter.pay', { source: 'agent' })).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });

  it('a REFUSED first occurrence minted no receipt — the retry is clean', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    const first = ok(session.fire('counter.pay', { source: 'agent' }));
    session.reject(first.transition.id);
    await tick();
    expect(session.fire('counter.pay', { source: 'agent' }).ok).toBe(true);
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
    expect(session.fire('counter.ping', { source: 'agent' }).ok).toBe(true);
    await tick();
    expect(refused(session.fire('counter.ping', { source: 'agent' })).reason).toBe(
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
    const second = ok(session.fire('counter.pay', { source: 'agent' }));
    expect(second.repeated).toEqual({
      priorTransitionId: firstId,
      personActedSince: {
        transitionId: moved.transition.id,
        basis: 'caller-asserted',
      },
    });
    // An ordinary first fire never carries the field.
    expect(ok(session.fire('counter.look', { source: 'agent' })).repeated).toBeUndefined();
  });

  it("the person's own press IS the occurrence, never its own reopening evidence", async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    await performedOnce(session, { source: 'user' });
    expect(refused(session.fire('counter.pay', { source: 'agent' })).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });

  it('the reopened occurrence starts its own window — a third press is refused again', async () => {
    const { session } = till({ concurrency: { mode: 'once' } });
    await performedOnce(session);
    session.fire('counter.look', { source: 'user' });
    const second = ok(session.fire('counter.pay', { source: 'agent' }));
    session.updateState({ 'invoice.paid': true }, { transitionId: second.transition.id });
    await tick();
    expect(refused(session.fire('counter.pay', { source: 'agent' })).reason).toBe(
      'DUPLICATE_EXECUTION',
    );
  });
});

// ---------------------------------------------------------------------------
// Scopes — single-flight's words, single-flight's stance
// ---------------------------------------------------------------------------

describe('once — what happens while the work runs is not a person asking for it again', () => {
  it('a press the function makes itself does not reopen it, at once or after a wait', async () => {
    for (const wait of [false, true]) {
      const { session, save, again, saves } = notes(async ({ filter }) => {
        if (wait) await tick();
        filter();
      });
      await save();
      session.updateState({ saved: true });
      await tick();
      const fired = session.transitions().filter((made) => made.cause.kind === 'fired');
      expect(fired.map((made) => made.cause.affordanceId)).toEqual(['list.save', 'list.filter']);
      expect([again(), saves()]).toEqual(['DUPLICATE_EXECUTION', 1]);
    }
  });

  it('the same for work the agent asked for', async () => {
    const { session, again, saves } = notes(async ({ filter }) => {
      await tick();
      filter();
    });
    expect(again()).toBe('RAN');
    await tick();
    await tick();
    session.updateState({ saved: true });
    expect([again(), saves()]).toEqual(['DUPLICATE_EXECUTION', 1]);
  });

  it.each(['a person', 'the agent'])('a real person acting while %s’s run goes on has to act once more', async (who) => {
    const { until, finish } = held();
    const { session, save, filter, again, row } = notes(() => until);
    const running = who === 'a person' ? save() : expect(again()).toBe('RAN');
    await tick();
    // The app reports the change early, so the row is settled while the function still runs.
    session.updateState({ saved: true });
    filter();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    expect(row()?.alreadyPerformed).toBe(true);
    finish();
    await running;
    await tick();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(row()?.alreadyPerformed).toBeUndefined();
    expect(again()).toBe('RAN');
  });

  it('a run that fails after its change was reported has ended as well', async () => {
    const { until, finish } = held();
    const { session, save, filter, again } = notes(async () => {
      await until;
      throw new Error('offline');
    });
    const running = save();
    session.updateState({ saved: true });
    finish();
    await expect(running).rejects.toThrow('offline');
    await tick();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(again()).toBe('RAN');
  });

  it('two runs that end together: the refusal names the later one', async () => {
    const { session, save } = notes(async () => undefined);
    void save();
    void save();
    await tick();
    session.updateState({ saved: true });
    session.updateState({ saved: false });
    await tick();
    const fired = session.transitions().filter((made) => made.cause.kind === 'fired');
    expect(fired).toHaveLength(2);
    expect(refused(session.fire('list.save', { source: 'agent' }))).toMatchObject({
      reason: 'DUPLICATE_EXECUTION',
      priorTransitionId: fired[1]?.id,
    });
  });

  it('two runs at the same time: it stays closed until the last one ends', async () => {
    const slow = held();
    const quick = held();
    const waits = [slow.until, quick.until];
    const { session, save, filter, again } = notes(() => waits.shift());
    const first = save();
    session.updateState({ saved: true });
    const second = save();
    session.updateState({ saved: false });
    quick.finish();
    await second;
    await tick();
    filter();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    slow.finish();
    await first;
    await tick();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(again()).toBe('RAN');
  });

  it('a lost reply ends the run too: a person acting after it opens the action again', async () => {
    const { save, filter, again } = notes(async ({ filter: press }) => {
      press();
      return { ok: 'unknown' };
    });
    await save();
    await tick();
    expect(again()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(again()).toBe('RAN');
  });
});

describe('once — everything one press sets off is one piece of work', () => {
  /** Three wrapped buttons. `tidy` runs `work`, which may press the other two. */
  function desk(work: (press: { save: () => void; filter: () => unknown }) => unknown, filtering?: () => unknown) {
    const session = buildNavigationGraph('desk', {
      pages: {
        list: {
          actions: {
            save: { does: 'Save the note', concurrency: { mode: 'once' } },
            filter: { does: 'Filter the list' },
            tidy: { does: 'Save the note and tidy up' },
          },
        },
      },
    }).createSession({ node: 'list', onWarn: () => undefined });
    const save = contextful(() => undefined, {});
    const filter = contextful(() => filtering?.(), {});
    const tidy = contextful(() => work({ save, filter }), {});
    session.registerActions('list', { handlers: { save, filter, tidy } });
    const agent = (id = 'list.save'): string => {
      const fired = session.fire(id, { source: 'agent' });
      return fired.ok ? 'RAN' : fired.reason;
    };
    return { save, filter, tidy, agent };
  }

  it('one press that saves and then filters does not open the save again', async () => {
    const { tidy, filter, agent } = desk(({ save, filter: press }) => {
      save();
      press();
    });
    tidy();
    await tick();
    expect(agent()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(agent()).toBe('RAN');
  });

  it('the same where nobody wrapped the function that presses both', async () => {
    const { save, filter, agent } = desk(() => undefined);
    const onClick = (): void => {
      save();
      filter();
    };
    onClick();
    await tick();
    expect(agent()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(agent()).toBe('RAN');
  });

  it.each(['a person', 'the agent'])('it stays closed until the whole press of %s has ended', async (who) => {
    const { until, finish } = held();
    const { tidy, filter, agent } = desk(async ({ save, filter: press }) => {
      save();
      await tick();
      press();
      await until;
    });
    if (who === 'a person') void tidy();
    else expect(agent('list.tidy')).toBe('RAN');
    await tick();
    await tick();
    filter();
    expect(agent()).toBe('DUPLICATE_EXECUTION');
    finish();
    await tick();
    expect(agent()).toBe('DUPLICATE_EXECUTION');
    filter();
    expect(agent()).toBe('RAN');
  });

  it('work it set off counts too, when that outlives the function that started it', async () => {
    const { until, finish } = held();
    let waits = 0;
    const { tidy, filter, agent } = desk(
      ({ save, filter: press }) => {
        save();
        press();
      },
      () => (waits++ === 0 ? until : undefined),
    );
    tidy();
    await tick();
    filter();
    expect(agent()).toBe('DUPLICATE_EXECUTION');
    finish();
    await tick();
    filter();
    expect(agent()).toBe('RAN');
  });
});

describe('once — an answer given twice ends a function once', () => {
  it('so the rest of the press still has to end', async () => {
    const { until, finish } = held();
    const session = buildNavigationGraph('desk', {
      pages: {
        list: {
          actions: {
            save: { does: 'Save the note', concurrency: { mode: 'once' } },
            filter: { does: 'Filter the list' },
            tidy: { does: 'Save the note and tidy up' },
          },
        },
      },
    }).createSession({ node: 'list', onWarn: () => undefined });
    let filters = 0;
    const save = contextful(() => undefined, {});
    const filter = contextful(() => (filters++ === 0 ? until : undefined), {});
    // Not a real promise: nothing stops the app's own object from answering twice.
    const tidy = contextful(() => {
      save();
      void filter();
      return { then: (answer: (value: unknown) => void) => [answer(1), answer(1)] };
    }, {});
    session.registerActions('list', { handlers: { save, filter, tidy } });
    const agent = () => session.fire('list.save', { source: 'agent' });
    tidy();
    await tick();
    void filter();
    expect(agent()).toMatchObject({ ok: false, reason: 'DUPLICATE_EXECUTION' });
    finish();
    await tick();
    void filter();
    expect(agent()).toMatchObject({ ok: true });
  });
});

describe('once — the scopes are the same words as single-flight', () => {
  it("under 'instance', another card is another occurrence — and the record now says which card", async () => {
    const { session } = till({ concurrency: { mode: 'once', scope: 'instance' } });
    const first = ok(session.fire('counter.pay', { source: 'agent', instance: 'inv-1' }));
    expect(first.transition.instance).toBe('inv-1');
    session.updateState({ 'invoice.paid': true }, { transitionId: first.transition.id });
    await tick();
    expect(session.fire('counter.pay', { source: 'agent', instance: 'inv-2' }).ok).toBe(true);
    expect(
      refused(session.fire('counter.pay', { source: 'agent', instance: 'inv-1' })).reason,
    ).toBe('DUPLICATE_EXECUTION');
  });

  it("under 'payload', only a PROVEN difference is a difference", async () => {
    const { session } = till({ concurrency: { mode: 'once', scope: 'payload' } });
    await performedOnce(session, { payload: { amount: 10 } });
    const different = ok(
      session.fire('counter.pay', { source: 'agent', payload: { amount: 20 } }),
    );
    // Settle it: an OPEN flight would (correctly) answer PRIOR_FIRE_PENDING
    // for the unrenderable probe below — pending is the stronger fact.
    session.updateState({ 'invoice.paid': true }, { transitionId: different.transition.id });
    await tick();
    expect(
      refused(session.fire('counter.pay', { source: 'agent', payload: { amount: 10 } })).reason,
    ).toBe('DUPLICATE_EXECUTION');
    // Unrenderable on either side: no provable difference, so no claimed one.
    expect(
      refused(
        session.fire('counter.pay', { source: 'agent', payload: new Map([['amount', 10]]) }),
      ).reason,
    ).toBe('DUPLICATE_EXECUTION');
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
