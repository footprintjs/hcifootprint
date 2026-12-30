/**
 * THE NAVIGATION CLAIM, DISCLOSED BEFORE THE PRESS.
 *
 * A navigation declares no writes, so from the element's side success looks
 * exactly like nothing happening: the control the agent clicked is still there,
 * no state key moved, and an agent watching for either signal reads a working
 * link as a dead one. The evidence that it WORKED is page motion.
 *
 * So the claim is told BEFORE anything is fired: `available()` stamps the declared
 * destination, and the list says it in the action's own sentence.
 *
 * MUTATION PROOFS:
 * - 'absent stays absent' — default it to the current page (or to anything) and
 *   the library starts claiming a destination the app never declared.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';
import type { InteractionSession, NavigationGraph } from '../src/index.js';

function shopMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      catalog: {
        actions: {
          'go-checkout': { does: 'Go to checkout', goTo: 'checkout' },
          'add-to-cart': { does: 'Add the dress to the cart', writes: ['cart'] },
          'empty-cart': { does: 'Empty the cart', confirm: true, goTo: 'catalog', writes: ['cart'] },
        },
      },
      checkout: { actions: { 'place-order': { does: 'Place the order', writes: ['orders'] } } },
    },
  });
}

function shop(): InteractionSession {
  const session = shopMap().createSession({
    node: 'catalog',
    state: { cart: [] },
    onWarn: () => undefined,
  });
  session.registerActions('catalog', {
    handlers: {
      'go-checkout': () => undefined,
      'add-to-cart': () => undefined,
      'empty-cart': () => undefined,
    },
  });
  return session;
}

const edgeOf = (session: InteractionSession, action: string) =>
  session.available().edges.find((edge) => edge.affordanceId === action);

/** The sentence an agent reads of an action. */
function readsOf(session: InteractionSession, action: string): string | undefined {
  const list = createActions(createTrail());
  joinActionList(session, list);
  return list.offers('agent').find((offer) => offer.action === action)?.does;
}

describe('the declared destination is told before the fire', () => {
  it('available() stamps navigatesTo from the declared effect', () => {
    expect(edgeOf(shop(), 'catalog.go-checkout')?.navigatesTo).toBe('checkout');
  });

  it('the list says it in the sentence — an agent knows before it asks', () => {
    expect(readsOf(shop(), 'catalog.go-checkout')).toBe('Go to checkout (leads to the page "checkout")');
  });

  it('absent stays absent — an action that declares no destination claims none', () => {
    const session = shop();
    expect(edgeOf(session, 'catalog.add-to-cart')).not.toHaveProperty('navigatesTo');
    expect(readsOf(session, 'catalog.add-to-cart')).toBe('Add the dress to the cart');
  });

  it('it is a CLAIM, told whether or not anything is wired to make it true', () => {
    // Nothing registered: the edge still discloses what the app DECLARED, beside
    // the honest marker saying nothing is bound. A claim and its verification are
    // two different facts and the row carries both.
    const session = shopMap().createSession({
      node: 'catalog',
      state: { cart: [] },
      allowUnmaterializedFires: true,
      onWarn: () => undefined,
    });
    expect(edgeOf(session, 'catalog.go-checkout')).toMatchObject({ navigatesTo: 'checkout', materialized: false });
  });

  it('the row survives structuredClone', () => {
    expect(() => structuredClone(shop().available())).not.toThrow();
  });
});
