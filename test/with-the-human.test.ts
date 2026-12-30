/**
 * A STEP THAT IS A PERSON'S TO DECIDE — said on the journey's plan, and never
 * enforced.
 *
 * DISCLOSURE, NOT ENFORCEMENT: `fire()` accepts such a step for every principal,
 * no refusal word was minted, and the gap ledger gains nothing. An agent that
 * fills a human's decision is DISCLOSED — in the book and in the transitions log.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { GapRecord } from '../src/index.js';
import { CHOOSE, PLACE, SHIPPING_ABOUT, checkout, checkoutSession, seeded } from './human-decisions-fixture.js';
import { agentPress } from './agent-press.js';

describe('the plan says which step is the person’s', () => {
  it('a decision that is not their turn YET carries the stamp', () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        checkout: {
          actions: {
            'enter-address': { does: 'Enter the delivery address', writes: ['checkout.address'] },
            'choose-shipping-speed': {
              does: 'Choose a shipping speed',
              when: { 'checkout.address': { ne: '' } },
              writes: ['checkout.shipping'],
              humanDecides: { about: SHIPPING_ABOUT, doneWhen: { 'checkout.shipping': { ne: '' } } },
            },
          },
        },
      },
      journeys: { buy: { does: 'Buy', steps: ['enter-address', 'choose-shipping-speed'] } },
    });
    const session = graph.createSession({
      node: 'checkout',
      state: { 'checkout.address': '', 'checkout.shipping': '' },
      onWarn: () => undefined,
    });
    session.registerActions('checkout', {
      handlers: { 'enter-address': () => undefined, 'choose-shipping-speed': () => undefined },
    });
    session.commitJourney('buy', { source: 'agent' });

    const planned = session.journeyPlan('buy').steps.find((step) => step.affordanceId === CHOOSE);
    expect(planned).toMatchObject({ status: 'blocked', humanDecides: true });
  });

  it('an undeclared step carries NO key — presence, all the way down', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    const planned = session.journeyPlan('buy').steps.find((step) => step.affordanceId === PLACE)!;
    expect(planned.status).toBe('blocked');
    expect(Object.hasOwn(planned, 'humanDecides')).toBe(false);
  });
});

describe('v1 is disclosure — every fire still lands, and no refusal word was minted', () => {
  it('a humanDecides control fires for every principal', () => {
    for (const source of ['user', 'agent', 'system'] as const) {
      const session = checkoutSession();
      const fired = source === 'agent' ? agentPress(session, CHOOSE) : session.fire(CHOOSE, { source });
      expect(fired.ok).toBe(true);
      expect(session.gaps()).toEqual([]);
    }
  });

  it('an AGENT that fills the decision is disclosed, not refused', async () => {
    let session = checkoutSession();
    session = checkoutSession({
      handlers: {
        'enter-address': () => undefined,
        'choose-shipping-speed': () => session.updateState({ 'checkout.shipping': 'express' }),
        'place-order': () => undefined,
      },
    });
    expect(agentPress(session, CHOOSE).ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    // The disclosure IS the v1 posture: it happened, and the book names who.
    expect(session.decisions()[0]).toMatchObject({ made: true, madeBy: 'agent' });
    expect(session.transitions().some((row) => row.cause.affordanceId === CHOOSE)).toBe(true);
  });

  it('the gap ledger gains no new rejection word', () => {
    const session = checkoutSession();
    // Everything this control can be refused for is something it was already
    // refused for. Fire it in a position where it is not offered:
    session.sync('checkout');
    const refused = agentPress(session, 'checkout.nonesuch');
    expect(refused.ok).toBe(false);
    const words = new Set(session.gaps().map((gap: GapRecord) => gap.rejectionReason));
    expect([...words]).toEqual(['UNKNOWN_AFFORDANCE']);
    // …and nothing anywhere in the ledger speaks this feature's vocabulary.
    expect(JSON.stringify(session.gaps())).not.toContain('humanDecides');
    expect(JSON.stringify(session.gaps())).not.toContain('with-the-human');
  });

  it('an unwired session still refuses in the word it always used', () => {
    const unwired = checkout().createSession({
      node: 'checkout',
      state: { ...seeded },
      onWarn: () => undefined,
    });
    const refused = agentPress(unwired, CHOOSE);
    expect(refused.ok === false && refused.reason).toBe('NOT_MATERIALIZED');
  });
});
