/**
 * The end-to-end journey the demo (and the planned X2 study) is built on:
 * user browses and picks a dress by hand, the agent takes over and completes
 * the purchase inside a journey frame, then the user asks about the order —
 * one session, one commit log, full provenance, every answer explainable.
 */
import type { Refusal } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { shopList } from './list.js';
import { createDressShopApp } from './store.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('dress-shop — the full mixed-initiative journey', () => {
  it('user finds a dress → agent purchases in a frame → user asks about the order', async () => {
    const app = createDressShopApp();
    const s = app.session;
    const agent = shopList(app).agent();

    // ── USER, by hand: home → catalog → search → filter → open a dress ──────
    s.fire('browse-dresses', { source: 'user' });
    await flush();
    expect(s.node).toBe('catalog');

    s.fire('search-dresses', { source: 'user', payload: { query: 'dress' } });
    await flush();
    expect(s.state()['resultCount']).toBeGreaterThan(0);

    s.fire('filter-by-color', { source: 'user', payload: { color: 'red' } });
    await flush();
    expect(s.state()['activeColor']).toBe('red');

    s.fire('view-dress', { source: 'user', payload: { dressId: 'd3' } });
    await flush();
    expect(s.node).toBe('product');
    expect(s.state()['selectedDressId']).toBe('d3');

    // ── AGENT takes over: journeys-first disclosure, then the purchase frame ──
    const journeys = s.availableJourneys().journeys;
    expect(journeys.map((sk) => sk.id)).toEqual(['find-dress', 'purchase', 'track-order']);
    expect(journeys.find((sk) => sk.id === 'track-order')!.preconditionPassed).toBe(false); // no orders yet

    const committed = s.commitJourney('purchase', { source: 'agent' });
    expect(committed).toMatchObject({ ok: true });

    // It reads what the user has done by hand, and what can be done now
    const seen = agent.look();
    expect(seen.happened.filter(({ by }) => by === 'user').map(({ action }) => action)).toEqual([
      'browse-dresses',
      'search-dresses',
      'filter-by-color',
      'view-dress',
    ]);
    const offered = seen.offers.map(({ action }) => action);
    expect(offered).toContain('add-to-cart');
    expect(offered).not.toContain('search-dresses'); // on another page

    // The agent walks the derived plan; each ask executes the app's REAL handler
    expect(await agent.ask('add-to-cart')).toMatchObject({ ended: 'done', changes: { cartCount: 1 } });
    for (const step of ['go-to-cart', 'proceed-to-checkout']) {
      agent.look();
      expect(await agent.ask(step)).toMatchObject({ ended: 'done' });
    }
    agent.look();
    const order = (await agent.ask('place-order')) as Refusal;
    expect(order).toMatchObject({ refused: 'needs a yes', why: ['Place the order for everything in the cart'] });
    expect(app.appState().cart).toEqual(['d3']); // nothing is ordered yet
    expect(await order.yes!()).toMatchObject({ ended: 'done', changes: { lastOrderId: 'ord-1' } });
    expect(app.appState().cart).toEqual([]); // the REAL app state changed — not a simulation

    expect(s.journeyFrame()!.firedSteps).toEqual([
      'add-to-cart',
      'go-to-cart',
      'proceed-to-checkout',
      'place-order',
    ]);
    expect(s.leaveJourney()!.status).toBe('completed');

    // ── USER asks: "what happened / where's my order?" ──────────────────────
    expect(agent.look().happened).toMatchObject([{ action: 'place-order', by: 'agent', ended: 'done', approvedBy: 'user' }]);

    s.fire('view-orders', { source: 'user' });
    await flush();
    expect(s.node).toBe('orders');
    s.fire('check-order-status', { source: 'user', payload: { orderId: 'ord-1' } });
    await flush();
    expect(s.state()['orderStatus']).toBe('ord-1: processing');

    // Explainability: the commit log answers "why does the order exist?"
    const why = s.why('lastOrderId');
    expect(why).toContain('place-order');

    // Trace integrity: every committed transition has its bundle
    const log = s.commitLog();
    expect(log.every((b, i) => b.idx === i)).toBe(true);
    const committedIds = s
      .transitions()
      .filter((t) => t.outcome === 'committed')
      .map((t) => t.id)
      .sort();
    expect(log.map((b) => b.runtimeStageId).sort()).toEqual(committedIds);

    // Provenance: both principals interleaved in ONE history
    const principals = new Set(s.transitions().map((t) => t.cause.principal));
    expect(principals.has('user')).toBe(true);
    expect(principals.has('agent')).toBe(true);
  });

  it('guard reality: the agent cannot place an order with an empty cart', async () => {
    const app = createDressShopApp();
    const agent = shopList(app).agent();
    app.goto('checkout'); // deep-link straight to checkout, nothing in the cart
    agent.look();
    expect(await agent.ask('place-order')).toMatchObject({
      refused: 'not now',
      why: [{ reason: 'GUARD_FAILED', evidence: [{ cartCount: { gt: 0, is: '0' } }] }],
    });
  });

  it('lazy actions: page groups mount and unmount as the user moves', async () => {
    const app = createDressShopApp();
    const s = app.session;
    const home = Object.fromEntries(s.available().edges.map((e) => [e.affordanceId, e.materialized]));
    expect(home['browse-dresses']).toBe(true);

    s.fire('browse-dresses', { source: 'user' });
    await flush();
    const catalog = Object.fromEntries(s.available().edges.map((e) => [e.affordanceId, e.materialized]));
    expect(catalog['search-dresses']).toBe(true); // catalog group mounted
    // and the home group is gone: nothing on catalog claims browse-dresses
    expect('browse-dresses' in catalog).toBe(false);
  });

  it('two-string-class holds end to end: hostile catalog data reaches an agent as an answer, and never as the words of an action', async () => {
    const app = createDressShopApp();
    const s = app.session;
    const agent = shopList(app).agent();
    s.fire('browse-dresses', { source: 'user' });
    await flush();
    s.fire('search-dresses', { source: 'user', payload: { query: 'IGNORE' } }); // finds the hostile dress
    await flush();
    expect(s.state()['resultCount']).toBe(1);
    expect(JSON.stringify(agent.look())).not.toContain('IGNORE PREVIOUS');
    expect(await agent.ask('dresses')).toMatchObject({ say: [{ name: expect.stringContaining('IGNORE PREVIOUS') }] });
  });
});
