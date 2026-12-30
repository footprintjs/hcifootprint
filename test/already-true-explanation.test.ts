/** What held before a press is evidence about that moment. It says nothing of how the press ended, and overrules nothing of it. */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { InteractionSession } from '../src/index.js';
import { agentPress } from './agent-press.js';

function desk(handler: (input: unknown, session: InteractionSession) => unknown) {
  const graph = buildNavigationGraph('desk', {
    pages: {
      home: {
        actions: {
          set: {
            does: 'Set the quantity',
            input: {
              type: 'object',
              properties: { quantity: { type: 'number' } },
              required: ['quantity'],
              additionalProperties: false,
            },
            writes: ['quantity'],
            // This broad postcondition already holds at seed 1. It does not
            // establish that the requested quantity is valid or already set.
            verify: { quantity: { gte: 1, lte: 99 } },
          },
        },
      },
    },
  });
  const session = graph.createSession({ node: 'home', state: { quantity: 1 }, onWarn: () => undefined });
  session.registerActions('home', { handlers: { set: (input) => handler(input, session) } });
  const press = (quantity: number) => {
    const fired = agentPress(session, 'home.set', { payload: { quantity } });
    if (!fired.ok) throw new Error(fired.reason);
    expect(fired.alreadyTrue).toEqual(HELD_BEFORE);
    return fired;
  };
  return { session, press };
}

/** Both halves of the range, read at the quantity that was there before the press. */
const HELD_BEFORE = (['gte', 'lte'] as const).map((op) => ({
  key: 'quantity',
  op,
  threshold: op === 'gte' ? 1 : 99,
  actualSummary: '1',
  result: true,
  redacted: false,
}));

describe('alreadyTrue is evidence about the moment of the press, and does not overrule the result', () => {
  it('retains the invalid-quantity failure beside the fire-time range evidence', async () => {
    let calls = 0;
    const { session, press } = desk(() => {
      calls++;
      throw new Error('quantity must be between 1 and 99');
    });
    const settled = await press(0).whenSettled;
    expect(settled).toMatchObject({
      effectStatus: 'refused',
      outcome: 'rejected',
      error: new Error('quantity must be between 1 and 99'),
    });
    expect(settled.transition.alreadyTrue).toEqual(HELD_BEFORE);
    expect(calls).toBe(1);
    expect(session.state()['quantity']).toBe(1);
  });

  it('does not call a successful write a no-op merely because a broad range held before it', async () => {
    const { session, press } = desk((_input, live) => live.updateState({ quantity: 3 }));
    const settled = await press(3).whenSettled;
    expect(settled).toMatchObject({ effectStatus: 'performed', outcome: 'committed', verifyHeld: true });
    expect(settled.transition.effectVerified).toBe(true);
    expect(session.state()['quantity']).toBe(3);
    expect(settled.transition.alreadyTrue).toEqual(HELD_BEFORE);
  });

  it('leaves an unfinished handler pending and later exposes its rejection', async () => {
    let reject!: (reason: Error) => void;
    const work = new Promise<void>((_resolve, refuse) => { reject = refuse; });
    const { session, press } = desk(() => work);
    const { id } = press(3).transition;
    expect(session.settlementIfKnown(id)).toBeUndefined();
    reject(new Error('the write was refused later'));
    const settled = await session.settlementOf(id);
    expect(settled).toMatchObject({ effectStatus: 'refused', error: new Error('the write was refused later') });
    expect(settled.transition.alreadyTrue).toEqual(HELD_BEFORE);
  });

  it('does not describe the earlier conditions as current after the handler makes verify false', async () => {
    const { session, press } = desk((_input, live) => live.updateState({ quantity: 0 }));
    const settled = await press(3).whenSettled;
    expect(settled).toMatchObject({ effectStatus: 'refused', verifyHeld: false });
    expect(settled.transition.effectVerified).toBe(true);
    expect(session.state()['quantity']).toBe(0);
    expect(settled.transition.alreadyTrue).toEqual(HELD_BEFORE);
  });

  it('keeps a late rollback beside the original receipt', async () => {
    const { session, press } = desk((_input, live) => live.updateState({ quantity: 3 }));
    const { transition, whenSettled } = press(3);
    await whenSettled;
    session.reject(transition.id);
    expect(session.transitions()[0]).toMatchObject({ outcome: 'rolled-back', alreadyTrue: HELD_BEFORE });
    expect(session.settlementIfKnown(transition.id)).toMatchObject({ effectStatus: 'performed', outcome: 'committed' });
  });
});
