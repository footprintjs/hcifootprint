/**
 * A JOURNEY THE APP IS NOT READY FOR — refused, or named with the doubt shown.
 *
 * A journey carries a `when`: the app's own statement of what must be true
 * before this flow makes sense at all. Three different things can be true of it
 * at the moment somebody sets out on the journey, and collapsing them into one
 * word teaches a reader to guess:
 *
 * IT IS FALSE — the flow is refused before a frame opens, with the conditions
 * that failed attached. Nothing is broken, the app simply is not there yet.
 *
 * IT CANNOT BE JUDGED — a precondition key this session's state projection never
 * carried. The journey is still offered (a condition taken on faith is not a
 * condition that failed), and the keys nobody could evaluate ride along by name.
 * A reader can then go seed them, which is a fix; "not ready" would have been a
 * lie, and silence would have been worse.
 *
 * IT HOLDS, BUT A STEP'S OWN GUARD CANNOT BE JUDGED — the same honesty one level
 * down. The step is offered as ready, carrying the keys that were assumed rather
 * than checked, on the plan AND on the receipt of the fire that follows. Both
 * readers of one edge see the same doubt.
 *
 * The limit: none of this is a promise. `guardUnevaluated` says a condition was
 * taken on faith, never that it would have passed.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { NavigationGraph } from '../src/index.js';
import { agentPress } from './agent-press.js';

/** A storefront whose purchase journey wants a signed-in shopper. */
function shopMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      catalog: {
        actions: {
          'add-to-cart': { does: 'Add the dress to the cart', when: { inStock: { eq: true } }, writes: ['cart'] },
        },
      },
    },
    journeys: {
      purchase: { does: 'Buy the dress', steps: ['catalog.add-to-cart'], when: { signedIn: { eq: true } } },
    },
  });
}

function sessionWith(state: Record<string, unknown>) {
  const session = shopMap().createSession({ state, onWarn: () => undefined });
  session.registerActions('catalog', { handlers: { 'add-to-cart': () => undefined } });
  return session;
}

describe('setting out on a journey whose precondition does not hold', () => {
  it('is refused with the conditions that failed, and opens no frame', () => {
    const session = sessionWith({ signedIn: false, inStock: true, cart: [] });

    expect(session.commitJourney('purchase')).toEqual({
      ok: false,
      reason: 'PRECONDITION_FAILED',
      evidence: [expect.objectContaining({ key: 'signedIn', result: false })],
    });
    expect(session.journeyFrame()).toBeNull(); // nothing was opened to be left later

    // …and when the app says the shopper signed in, the same call opens the frame.
    session.updateState({ signedIn: true }, { stimulus: 'push' });
    expect(session.commitJourney('purchase')).toMatchObject({ ok: true, frame: { status: 'open' } });
  });
});

describe('a precondition nothing in this session could evaluate', () => {
  it('is still offered — and names the keys it had to take on faith', () => {
    const session = sessionWith({ inStock: true, cart: [] }); // signedIn never projected

    expect(session.availableJourneys().journeys).toEqual([
      expect.objectContaining({
        id: 'purchase',
        preconditionPassed: true, // taken on faith is not the same as proven false
        preconditionUnevaluable: ['signedIn'],
      }),
    ]);
    // Once it is reported, nothing is taken on faith any more, and nothing is said of it.
    session.updateState({ signedIn: true }, { stimulus: 'push' });
    expect(session.availableJourneys().journeys[0]).not.toHaveProperty('preconditionUnevaluable');
  });
});

describe('a step offered while its own condition is unevaluated', () => {
  it('says so on the plan and again on the receipt of the fire — one doubt, both readers', () => {
    const session = sessionWith({ signedIn: true, cart: [] }); // inStock never projected

    expect(session.journeyPlan('purchase').steps).toEqual([
      expect.objectContaining({ affordanceId: 'catalog.add-to-cart', status: 'ready', guardUnevaluated: ['inStock'] }),
    ]);

    const fired = agentPress(session, 'catalog.add-to-cart');
    expect(fired).toMatchObject({ ok: true, transition: { guardUnevaluated: ['inStock'] } });
  });
});
