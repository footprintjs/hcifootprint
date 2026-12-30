/**
 * The never-trap invariant, commit half: "a journey whose first step cannot
 * materialise is never committed to." commitJourney() gains exactly one typed
 * refusal — ENTRY_NOT_MATERIALIZED — after its existing four, answering the
 * SAME widened handlerFor question fire() asks (one code path, no second
 * lookup). The frame that could never act is never opened.
 *
 * Mutation proofs: before this change every agent commit below with an
 * unbound entry answered ok:true and opened the trap frame; the gap ledger
 * had no ENTRY_NOT_MATERIALIZED reason and no journeyId field.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { NavigationGraphDef } from '../src/index.js';
import { agentPress } from './agent-press.js';

// Annotated (not `as const`): the annotation keeps the binding literals
// contextually typed against the Binding union while arrays stay mutable.
function graphDef(): NavigationGraphDef {
  return {
    pages: {
      catalog: {
        actions: {
          'add-to-cart': {
            does: 'Add the dress to the cart',
            binding: { kind: 'element', locator: { role: 'button', name: 'Add' }, actuation: 'click' },
            writes: ['cart'],
          },
        },
      },
      cart: { route: '/cart', actions: { 'place-order': { does: 'Place the order', writes: ['orders'] } } },
    },
    actions: {
      'open-cart': { does: 'Open the cart', on: 'catalog', goTo: 'cart' },
    },
    journeys: {
      purchase: { does: 'Buy a dress', steps: ['add-to-cart', 'place-order'] },
      'to-cart': { does: 'Go look at the cart', steps: ['open-cart'] },
    },
  };
}

describe('ENTRY_NOT_MATERIALIZED — the fifth typed refusal', () => {
  it('an agent commit with an unbound entry is refused; the frame never opens; nothing touches state', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    const versionBefore = session.version;
    const bundlesBefore = session.commitLog().length;

    const refused = session.commitJourney('purchase', { source: 'agent' });
    expect(refused).toEqual({
      ok: false,
      reason: 'ENTRY_NOT_MATERIALIZED',
      affordanceId: 'catalog.add-to-cart',
      gesture: { kind: 'element', locator: { role: 'button', name: 'Add' }, actuation: 'click' },
    });
    expect(session.journeyFrame()).toBeNull(); // the trap room was never entered
    expect(session.version).toBe(versionBefore); // no world motion
    expect(session.transitions()).toHaveLength(0); // NO transition…
    expect(session.commitLog()).toHaveLength(bundlesBefore); // …and NO commit bundle
  });

  it('exactly ONE gap row per refusal — fire-rejected, naming the entry step, the journey and the gesture kind', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    session.commitJourney('purchase', { source: 'agent' });
    const gaps = session.gaps();
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({
      kind: 'fire-rejected',
      rejectionReason: 'ENTRY_NOT_MATERIALIZED',
      affordanceId: 'catalog.add-to-cart',
      journeyId: 'purchase',
      gestureKind: 'element',
      principal: 'agent',
    });
  });

  it('a bare commitJourney() gates identically, and says of nobody that it was theirs', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    expect(session.commitJourney('purchase')).toMatchObject({ ok: false, reason: 'ENTRY_NOT_MATERIALIZED' });
    expect(session.gaps()).toMatchObject([{ principal: 'unknown' }]);
    session.registerActions('catalog', { handlers: { 'add-to-cart': () => undefined } });
    expect(session.commitJourney('purchase')).toMatchObject({ ok: true, frame: { principal: 'unknown' } });
  });

  it('order preserved: the existing four refusals still answer FIRST', () => {
    const gated = buildNavigationGraph('shop', {
      ...graphDef(),
      journeys: {
        purchase: {
          does: 'Buy a dress',
          steps: ['add-to-cart', 'place-order'],
          when: { authenticated: { eq: true } },
        },
      },
    }).createSession({ node: 'catalog', state: { authenticated: false } });
    // PRECONDITION_FAILED wins over the entry gate — same unbound entry either way.
    expect(gated.commitJourney('purchase')).toMatchObject({ ok: false, reason: 'PRECONDITION_FAILED' });
    // …and the un-ledgered stance of the first four holds (protocol events, not gaps).
    expect(gated.gaps()).toHaveLength(0);
  });
});

describe('who passes the gate — every arm that can actually act', () => {
  it('a registered entry handler commits fine', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    session.registerActions('catalog', { handlers: { 'add-to-cart': () => undefined } });
    expect(session.commitJourney('purchase', { source: 'agent' })).toMatchObject({ ok: true });
  });

  it('a navigate-materialisable entry commits fine — the SAME widened handlerFor question', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({
      node: 'catalog',
      navigate: () => undefined,
    });
    // 'to-cart' enters through 'open-cart' (goTo cart, literal route '/cart').
    expect(session.commitJourney('to-cart', { source: 'agent' })).toMatchObject({ ok: true });
  });

  it('a tour session (allowUnmaterializedFires) commits fine — its fires are already honest no-ops', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({
      node: 'catalog',
      allowUnmaterializedFires: true,
    });
    expect(session.commitJourney('purchase', { source: 'agent' })).toMatchObject({ ok: true });
  });

  it("a 'user' commit never gates — a human drives the app itself", () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    expect(session.commitJourney('purchase', { source: 'user' })).toMatchObject({ ok: true });
  });

  it('a registered-but-DISABLED entry commits fine — TOOL_DISABLED is retriable, not missing wiring', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    const handle = session.registerActions('catalog', {
      handlers: { 'add-to-cart': () => undefined },
    });
    handle.setEnabled('add-to-cart', false);
    expect(session.commitJourney('purchase', { source: 'agent' })).toMatchObject({ ok: true });
  });
});

describe("the gate asks 'could the entry act AT ALL' — instance-keyed wiring counts", () => {
  // A repeats container: one parameterized action, wired per card under
  // 'cancel-order[o-123]' — the seam the gate must not be blind to.
  function ordersDef(): NavigationGraphDef {
    return {
      pages: {
        orders: {
          areas: {
            'order-card': {
              repeats: true,
              instances: (state) => (state['orderIds'] as string[]) ?? [],
              actions: {
                'cancel-order': { does: 'Cancel this order' },
                'track-order': { does: 'Track this order' },
              },
            },
          },
        },
      },
      journeys: {
        cancel: { does: 'Cancel an order', steps: ['cancel-order'] },
        track: { does: 'Track an order', steps: ['track-order'] },
      },
    };
  }

  it('an entry wired ONLY per instance commits fine — the fire that follows carries the instance key', () => {
    // MUTATION PROOF: before this fix the gate asked handlerFor with no
    // instance, answered undefined, and refused this fully agent-drivable
    // journey ENTRY_NOT_MATERIALIZED — a factually false refusal.
    const session = buildNavigationGraph('shop', ordersDef()).createSession({
      node: 'orders',
      state: { orderIds: ['o-123'] },
    });
    session.registerActions('orders.order-card', {
      instance: 'o-123',
      handlers: { 'cancel-order': () => undefined },
    });
    // Sanity: the entry really is agent-drivable right now…
    expect(agentPress(session, 'orders.order-card.cancel-order', { instance: 'o-123' }).ok).toBe(true);
    // …so the frame must open.
    expect(session.commitJourney('cancel', { source: 'agent' })).toMatchObject({ ok: true });
  });

  it('a repeats entry with NO wiring at all is still refused — the gate is widened, not weakened', () => {
    const session = buildNavigationGraph('shop', ordersDef()).createSession({
      node: 'orders',
      state: { orderIds: ['o-123'] },
    });
    expect(session.commitJourney('cancel', { source: 'agent' })).toMatchObject({
      ok: false,
      reason: 'ENTRY_NOT_MATERIALIZED',
      affordanceId: 'orders.order-card.cancel-order',
    });
  });

  it("a SIBLING action's instance keys never open a different entry's gate — the scan is per-affordance", () => {
    const session = buildNavigationGraph('shop', ordersDef()).createSession({
      node: 'orders',
      state: { orderIds: ['o-123'] },
    });
    session.registerActions('orders.order-card', {
      instance: 'o-123',
      handlers: { 'cancel-order': () => undefined },
    });
    // 'track' enters on track-order, which has no wiring under ANY key.
    expect(session.commitJourney('track', { source: 'agent' })).toMatchObject({
      ok: false,
      reason: 'ENTRY_NOT_MATERIALIZED',
      affordanceId: 'orders.order-card.track-order',
    });
  });
});

describe('an open frame shuts nobody in', () => {
  it('page actions remain reachable while a frame is open, and it can always be left', () => {
    const session = buildNavigationGraph('shop', graphDef()).createSession({ node: 'catalog' });
    session.registerActions('catalog', { handlers: { 'add-to-cart': () => undefined } });
    const reachable = () => session.available().edges.map((edge) => edge.affordanceId);
    const before = reachable();
    expect(session.commitJourney('purchase', { source: 'agent' }).ok).toBe(true);
    expect(reachable()).toEqual(before);
    expect(session.leaveJourney()?.status).toBe('cancelled');
  });
});
