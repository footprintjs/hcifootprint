/**
 * `availableJourneys()` names every journey the graph declares, and says of each
 * whether it can be STARTED from here.
 *
 * THE SIGNAL IS `entryAvailable`, NOT `preconditionPassed`: on a 60-page app
 * declaring 57 journeys, 56 passed their precondition at one cursor (a journey
 * declaring none passes trivially) and 2 had an available entry.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { InteractionSession, NavigationGraph } from '../src/index.js';

function shopMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      catalog: {
        actions: {
          'add-to-cart': { does: 'Add the selected dress to the cart', writes: ['cart'] },
          'go-checkout': { does: 'Go to checkout', goTo: 'checkout' },
        },
      },
      checkout: {
        actions: {
          'place-order': { does: 'Place the order', confirm: true, writes: ['orders'] },
          'edit-address': { does: 'Edit the delivery address', writes: ['address'] },
        },
      },
      account: {
        actions: { 'change-password': { does: 'Change the password', writes: ['password'] } },
      },
    },
    journeys: {
      purchase: { does: 'Buy a dress end to end', steps: ['add-to-cart', 'go-checkout', 'place-order'] },
      // Starts on checkout — declared, and not startable from the catalog.
      amend: { does: 'Fix the delivery address', steps: ['edit-address'] },
      // Starts on account — same.
      security: { does: 'Change the password', steps: ['change-password'] },
    },
  });
}

function freshSession(): InteractionSession {
  const session = shopMap().createSession({ state: { cart: [] }, onWarn: () => undefined });
  session.registerActions('catalog', {
    handlers: { 'add-to-cart': () => undefined, 'go-checkout': () => undefined },
  });
  session.registerActions('checkout', {
    handlers: { 'place-order': () => undefined, 'edit-address': () => undefined },
  });
  session.registerActions('account', { handlers: { 'change-password': () => undefined } });
  return session;
}

const startable = (session: InteractionSession): string[] =>
  session.availableJourneys().journeys.filter((row) => row.entryAvailable).map((row) => row.id);

describe('which journeys can be started depends on the position', () => {
  it('says so of the journeys whose first step is available here, and of no other', () => {
    expect(startable(freshSession())).toEqual(['purchase']);
  });

  it('and it MOVES with the cursor — the same app, a different page, different journeys', () => {
    const session = freshSession();
    session.sync('checkout');
    expect(startable(session)).toEqual(['amend']);
    session.sync('account');
    expect(startable(session)).toEqual(['security']);
  });

  it('every declared journey is named, startable here or not', () => {
    expect(freshSession().availableJourneys().journeys.map((row) => row.id)).toEqual([
      'purchase',
      'amend',
      'security',
    ]);
  });
});
