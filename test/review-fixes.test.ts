/**
 * D18 adversarial-review regression suite — every confirmed finding from the
 * five-lens panel, pinned. Each block names the defect it kills.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { NavigationGraph, Binding } from '../src/index.js';
import { agentPress } from './agent-press.js';

const binding: Binding = { kind: 'element', locator: { role: 'button', name: 'B' } };
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function checkoutMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      checkout: {
        modals: {
          'confirm-order': { actions: { 'place-order': { does: 'Place the order' } } },
          'size-help': { actions: { 'close-help': { does: 'Close the size guide', role: 'close' } } },
        },
        tabs: {
          shipping: {
            modals: { 'address-help': { actions: { help: { does: 'Address help' } } } },
            actions: { 'save-address': { does: 'Save the shipping address' } },
          },
          payment: { actions: { 'save-card': { does: 'Save the payment card' } } },
        },
        actions: { 'edit-cart': { does: 'Edit the cart' } },
      },
    },
  });
}

describe('ghost visibility — a signal must not outlive its mount', () => {
  it('released modal that was mounted visible:true stops masking', () => {
    const session = checkoutMap().createSession({ node: 'checkout', onWarn: () => undefined });
    const modal = session.registerActions('checkout.confirm-order', { visible: true });
    expect(session.available().edges.map((e) => e.affordanceId)).toEqual([
      'checkout.confirm-order.place-order',
    ]);
    modal.unregister();
    expect(session.available().edges.map((e) => e.affordanceId)).toContain('checkout.edit-cart');
  });
});

describe('sibling shown modals — never a mutual deadlock', () => {
  it('each shown modal serves its OWN tools; only the page outside is masked', () => {
    const session = checkoutMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.confirm-order');
    session.registerActions('checkout.size-help', { handlers: { 'close-help': () => undefined } });
    const ids = session.available().edges.map((e) => e.affordanceId).sort();
    expect(ids).toEqual(['checkout.confirm-order.place-order', 'checkout.size-help.close-help']);
    expect(agentPress(session, 'checkout.edit-cart')).toMatchObject({
      ok: false,
      reason: 'BLOCKED_BY_OVERLAY',
    });
    expect(agentPress(session, 'checkout.size-help.close-help').ok).toBe(true);
  });
});

describe('overlay ancestor gating — a modal in a hidden tab is not shown', () => {
  it('kept-mounted modal inside a hidden tab masks nothing', () => {
    const session = checkoutMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.shipping');
    session.registerActions('checkout.shipping.address-help'); // mounted modal inside the tab
    session.show('checkout.payment'); // …and now the tab is hidden
    const ids = session.available().edges.map((e) => e.affordanceId);
    expect(ids).toContain('checkout.edit-cart'); // page NOT masked by the hidden tab's modal
    expect(ids).toContain('checkout.payment.save-card');
    expect(ids).not.toContain('checkout.shipping.address-help.help');
  });
});

describe('tab prior — a mounted-but-hidden sibling must not orphan the others', () => {
  it('tab A mounted+hidden, tab B unmounted: B is the plausibly-shown one', () => {
    const session = checkoutMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.shipping', { visible: false });
    const ids = session.available().edges.map((e) => e.affordanceId);
    expect(ids).not.toContain('checkout.shipping.save-address'); // explicitly hidden
    expect(ids).toContain('checkout.payment.save-card'); // served (assumed), not NODE_NOT_VISIBLE
  });
});

describe('mount-declared action stack — duplicates never steal each other', () => {
  it('releasing the newest duplicate reveals the older declaration; releasing both removes it', () => {
    const map = buildNavigationGraph('list', {
      pages: { inbox: { areas: { toolbar: {} } } },
    });
    const session = map.createSession({ onWarn: () => undefined });
    const first = session.registerActions('inbox.toolbar', {
      actions: { refresh: { does: 'Refresh the inbox', handler: () => undefined } },
    });
    const second = session.registerActions('inbox.toolbar', {
      actions: { refresh: { does: 'Refresh the inbox (v2)', handler: () => undefined } },
    });
    const serving = () => session.available().edges.find((e) => e.affordanceId === 'inbox.toolbar.refresh');
    expect(serving()!.description).toBe('Refresh the inbox (v2)'); // newest serves
    second.unregister();
    expect(serving()!.description).toBe('Refresh the inbox'); // survivor serves — NOT deleted
    first.unregister();
    expect(serving()).toBeUndefined();
  });
});

describe('instances — the render cap must never cap fireability', () => {
  it('instance #55 of 60 is fireable although the edge renders only 50 keys', () => {
    const map = buildNavigationGraph('orders', {
      pages: {
        list: {
          areas: {
            card: {
              repeats: true,
              instances: (state) => (state['ids'] as string[]) ?? [],
              actions: { cancel: { does: 'Cancel this order' } },
            },
          },
        },
      },
    });
    const ids = Array.from({ length: 60 }, (_, i) => `o-${i}`);
    // Nothing is mounted: the story is the render cap vs fireability, so the
    // session tours (an unbound agent fire is NOT_MATERIALIZED by default).
    const session = map.createSession({ node: 'list', state: { ids }, allowUnmaterializedFires: true });
    const edge = session.available().edges[0];
    expect(edge.instances).toHaveLength(50); // render cap
    expect(agentPress(session, 'list.card.cancel', { instance: 'o-55' }).ok).toBe(true);
    expect(agentPress(session, 'list.card.cancel', { instance: 'ghost' })).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
    });
  });
});

describe('attribution — in-flight handlers never fabricate duplicates or strand records', () => {
  it("an async handler's own report settles its OWN record precisely — one row, nothing pending", async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
      },
      actions: {
        login: { on: 'a', does: 'Log in', binding, writes: ['authenticated'] },
      },
    });
    const session = graph.createSession({ node: 'a', state: {} });
    session.registerHandlers({
      group: 'auth',
      handlers: {
        login: async () => {
          await Promise.resolve(); // past the synchronous #invokingRecordId window
          session.updateState({ authenticated: true });
        },
      },
    });
    agentPress(session, 'login');
    await tick();
    const rows = session.transitions().filter((t) => t.cause.affordanceId === 'login');
    expect(rows).toHaveLength(1); // no inferred duplicate
    expect(rows[0].outcome).toBe('committed');
    expect(rows[0].effectVerified).toBe(true);
    expect(session.pending()).toEqual([]); // not stranded
  });

  it('a handler throwing AFTER its real report landed does not roll back the verified commit', async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
        b: {},
      },
      actions: {
        go: { on: 'a', does: 'Go', binding, writes: ['done'], goTo: 'b' },
      },
    });
    const session = graph.createSession({ node: 'a', state: {}, onWarn: () => undefined });
    session.registerHandlers({
      group: 'nav',
      handlers: {
        go: () => {
          session.updateState({ done: true }); // real report, settles synchronously
          throw new Error('post-report render cleanup failed');
        },
      },
    });
    agentPress(session, 'go');
    await tick();
    const record = session.transitions().find((t) => t.cause.affordanceId === 'go')!;
    expect(record.outcome).toBe('committed'); // evidence-backed commit stands
    expect(record.effectVerified).toBe(true);
    expect(session.node).toBe('b'); // no walk-home against observed reality
  });

  it('a late settle never re-applies the navigation CLAIM over an interleaved sync observation', () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
        b: {},
        c: {},
      },
      actions: {
        'go-b': { on: 'a', does: 'Go b', binding, writes: ['x'], goTo: 'b' },
      },
    });
    const session = graph.createSession({ node: 'a', state: {}, stateTap: true });
    session.registerHandlers({ group: 'app', handlers: { 'go-b': () => undefined } });
    const fired = agentPress(session, 'go-b') as { transition: { id: string } };
    session.sync('c'); // the router observed REAL navigation elsewhere
    session.updateState({ x: 1 }, { transitionId: fired.transition.id }); // late report settles the claim
    expect(session.node).toBe('c'); // observation outranks the claim
  });
});

describe('what counts as the WORLD moving, and what is only the app re-rendering', () => {
  it('an empty-delta settle and a structure swap bump version but never stateVersion', async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
      },
      actions: {
        ping: { on: 'a', does: 'Ping', binding },
      },
    });
    const session = graph.createSession({ node: 'a', state: {} });
    const stateVersion = session.stateVersion;
    session.fire('ping', { source: 'user' }); // settles with {} — a cursor stop
    session.registerHandlers({ group: 'g', handlers: { ping: () => undefined } });
    await tick(); // structure swap flushes
    expect(session.stateVersion).toBe(stateVersion);
    expect(session.version).toBeGreaterThan(0);
  });
});

describe('a graph built from hostile names dies loudly, never half-compiled', () => {
  it('prototype-key attacks die loudly or compile as real keys', () => {
    expect(() =>
      buildNavigationGraph('x', { pages: { a: { actions: { t: { does: 'd', goTo: 'toString' } } } } }),
    ).toThrow(/goTo unknown page/);
    expect(() =>
      buildNavigationGraph('x', {
        pages: { a: { actions: { t: { does: 'd' } } } },
        journeys: { s: { does: 'd', steps: ['toString'] } },
      }),
    ).toThrow(/matches no action/);
    // a page literally named __proto__ (JSON-loaded defs — a literal would eat
    // it in the author's own code) compiles as a KEY, not a prototype swap
    const jsonDef = JSON.parse('{"pages": {"__proto__": {"actions": {"t": {"does": "d"}}}}}') as never;
    const map = buildNavigationGraph('x', jsonDef);
    expect(map.nodes['__proto__'].kind).toBe('page');
    expect(map.spec.affordances['__proto__.t'].description).toBe('d');
  });

  it('in/notIn guards require arrays; journey ids obey segment rules', () => {
    expect(() =>
      // Intentionally a non-array `in` (a runtime mistake the builder must reject);
      // cast past the compile-time array requirement to exercise that guard.
      buildNavigationGraph('x', { pages: { a: { actions: { t: { does: 'd', when: { tier: { in: 'gold' as never } } } } } } }),
    ).toThrow(/needs an ARRAY/);
    expect(() =>
      buildNavigationGraph('x', {
        pages: { a: { actions: { t: { does: 'd' } } } },
        journeys: { 'bad|name': { does: 'd', steps: ['t'] } },
      }),
    ).toThrow(/reserved character/);
  });

  it('the compiled tree is deeply frozen, including actionNodes arrays', () => {
    const map = checkoutMap();
    expect(Object.isFrozen(map.actionNodes['checkout.edit-cart'])).toBe(true);
    expect(Object.isFrozen(map.nodes['checkout'].children)).toBe(true);
  });
});
