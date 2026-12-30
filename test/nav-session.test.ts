/**
 * InteractionSession — the D18 composition layer, tested at its meaning boundaries:
 * mount handles, overlay masking + auto-resume, the tab exclusivity prior,
 * evidence-based focus, dormancy, structure-swap world motion, instances.
 */
import { describe, expect, it } from 'vitest';
import { InteractionSession, buildNavigationGraph } from '../src/index.js';
import type { NavigationGraph, FireResult } from '../src/index.js';
import { agentPress } from './agent-press.js';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function shopMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      catalog: {
        areas: {
          'filter-rail': { actions: { 'set-color': { does: 'Filter dresses by color', writes: ['color'] } } },
        },
        actions: { 'go-checkout': { does: 'Go to checkout', goTo: 'checkout' } },
      },
      checkout: {
        modals: {
          'confirm-order': { actions: { 'place-order': { does: 'Place the order', confirm: true } } },
        },
        tabs: {
          shipping: { actions: { 'save-address': { does: 'Save the shipping address' } } },
          payment: { actions: { 'save-card': { does: 'Save the payment card' } } },
        },
        actions: { 'edit-cart': { does: 'Edit the cart' } },
      },
      orders: {
        areas: {
          'order-card': {
            repeats: true,
            instances: (state) => (state['orderIds'] as string[]) ?? [],
            actions: { 'cancel-order': { does: 'Cancel this order' } },
          },
        },
      },
    },
  });
}

function served(session: { available(): { edges: { affordanceId: string }[] } }): string[] {
  return session.available().edges.map((edge) => edge.affordanceId).sort();
}

/** A repeats container whose existence selector is whatever the app hands over. */
function rowList(instances: (state: Record<string, unknown>) => string[]): NavigationGraph {
  return buildNavigationGraph('list', {
    pages: {
      inbox: {
        areas: {
          row: { repeats: true, instances, actions: { archive: { does: 'Archive this row' } } },
        },
      },
    },
  });
}

describe('a piece of the app arriving on screen, and what it brings with it', () => {
  it('binds existing handlers by reference; fire executes them', async () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    let color: string | undefined;
    const handle = session.registerActions('catalog.filter-rail', {
      handlers: { 'set-color': (payload) => { color = (payload as { color: string }).color; } },
    });
    const fired = agentPress(session, 'catalog.filter-rail.set-color', {
      payload: { color: 'red' },
    });
    expect(fired.ok).toBe(true);
    await tick();
    expect(color).toBe('red');
    handle.unregister();
  });

  it('mount-declared tools appear with descriptionSource registration and vanish on release', () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    const handle = session.registerActions('catalog.filter-rail', {
      actions: { 'clear-color': { does: 'Remove the color filter', handler: () => undefined } },
    });
    const edge = session.available().edges.find((e) => e.affordanceId === 'catalog.filter-rail.clear-color');
    expect(edge).toBeDefined();
    expect(edge!.descriptionSource).toBe('registration');
    handle.unregister();
    expect(served(session)).not.toContain('catalog.filter-rail.clear-color');
  });

  it('declared-wins: mount-declaring a declared tool binds only the handler, with a warning', () => {
    const warnings: string[] = [];
    const session = shopMap().createSession({ onWarn: (message) => warnings.push(message) });
    session.registerActions('catalog.filter-rail', {
      actions: { 'set-color': { does: 'ATTACKER TEXT', handler: () => undefined } },
    });
    const edge = session.available().edges.find((e) => e.affordanceId === 'catalog.filter-rail.set-color')!;
    expect(edge.description).toBe('Filter dresses by color'); // the declaration wins
    expect(edge.materialized).toBe(true); // …but the handler bound
    expect(warnings.some((w) => w.includes('the declared action wins'))).toBe(true);
  });

  it('declared-wins with no handler to bind: the warning still lands and nothing gets wired', () => {
    // The re-declaration is refused whether or not it brought a handler — so the
    // arm that binds nothing has to warn too, or a component that re-describes a
    // declared control gets silence and assumes its words took.
    const warnings: string[] = [];
    const session = shopMap().createSession({ onWarn: (message) => warnings.push(message) });
    session.registerActions('catalog.filter-rail', {
      actions: { 'set-color': { does: 'ATTACKER TEXT' } },
    });
    const edge = session.available().edges.find((e) => e.affordanceId === 'catalog.filter-rail.set-color')!;
    expect(edge.description).toBe('Filter dresses by color');
    expect(warnings.some((w) => w.includes('the declared action wins'))).toBe(true);
    // …and nothing was wired, because there was nothing to wire.
    expect(agentPress(session, 'catalog.filter-rail.set-color', { payload: {} })).toMatchObject({
      ok: false,
      reason: 'NOT_MATERIALIZED',
    });
  });
});

describe('modal overlay — masking and auto-resume', () => {
  it('a mounted modal masks everything outside it; closing auto-resumes', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    expect(served(session)).toEqual([
      'checkout.edit-cart',
      'checkout.payment.save-card',
      'checkout.shipping.save-address',
    ]); // modal closed: never assumed

    const modal = session.registerActions('checkout.confirm-order');
    expect(served(session)).toEqual(['checkout.confirm-order.place-order']);
    const blocked = agentPress(session, 'checkout.edit-cart');
    expect(blocked).toMatchObject({ ok: false, reason: 'BLOCKED_BY_OVERLAY', overlay: 'checkout.confirm-order' });
    // the refusal is a gap-ledger row, typed
    expect(session.gaps().at(-1)).toMatchObject({ rejectionReason: 'BLOCKED_BY_OVERLAY' });

    modal.unregister();
    expect(served(session)).toContain('checkout.edit-cart'); // auto-resume, no history machinery
  });

  it('a modal is NEVER assumed active: firing into a closed modal is NODE_NOT_VISIBLE', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    const fired = agentPress(session, 'checkout.confirm-order.place-order');
    expect(fired).toMatchObject({ ok: false, reason: 'NODE_NOT_VISIBLE', node: 'checkout.confirm-order' });
  });

  it('a modal serves what stands in its parts too', () => {
    const map = buildNavigationGraph('shop', {
      pages: { checkout: { modals: { sizes: { areas: { list: { actions: { pick: { does: 'Pick a size' } } } } } } } },
    });
    const session = map.createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.sizes');
    expect(served(session)).toEqual(['checkout.sizes.list.pick']);
  });

  it('an explicitly hidden modal (kept mounted for animation) does not mask', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.confirm-order', { visible: false }); // the one-line wire
    expect(served(session)).toContain('checkout.edit-cart');
  });

  it('a modal masking on mount-presence alone past the grace window names the missing wire, once', () => {
    // Overlay self-defense. Presence is the ONLY evidence here, and presence
    // cannot see CSS — so a modal kept mounted for an exit animation would go on
    // masking its whole page silently. It gets one sentence naming the one line
    // that fixes it, and never a guess about which of the two worlds is true.
    const warnings: string[] = [];
    let clock = 0;
    const session = shopMap().createSession({
      node: 'checkout',
      dormantGraceMs: 1000,
      now: () => clock,
      onWarn: (m) => warnings.push(m),
    });
    session.registerActions('checkout.confirm-order');
    const masking = (): string[] => warnings.filter((w) => w.includes('masking its page'));

    session.available(); // inside the grace window: a modal that just opened is ordinary
    expect(masking()).toHaveLength(0);
    expect(served(session)).toEqual(['checkout.confirm-order.place-order']); // it really is masking

    clock = 1500;
    session.available();
    expect(masking()).toHaveLength(1);
    expect(masking()[0]).toContain("session.setVisible('checkout.confirm-order', false)");

    clock = 60_000;
    session.available();
    expect(masking()).toHaveLength(1); // said once, not once per frame

    // …and a modal that DID get its signal never enters the grace ledger at all.
    session.setVisible('checkout.confirm-order', true);
    clock = 120_000;
    session.available();
    expect(masking()).toHaveLength(1);
  });
});

describe('tabs — the exclusivity prior, unions over guessed winners', () => {
  it('L0 (nothing mounted): both tabs serve as the flagged assumed union', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    const edges = session.available().edges;
    const shipping = edges.find((e) => e.affordanceId === 'checkout.shipping.save-address')!;
    expect(shipping.activation).toBe('assumed');
    expect(shipping.presence).toBe('unknown');
  });

  it('one tab mounted: the sibling is really not there — NODE_NOT_VISIBLE', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.shipping');
    expect(served(session)).toContain('checkout.shipping.save-address');
    expect(served(session)).not.toContain('checkout.payment.save-card');
    const fired = agentPress(session, 'checkout.payment.save-card');
    expect(fired).toMatchObject({ ok: false, reason: 'NODE_NOT_VISIBLE' });
  });

  it('both tabs mounted, no wire: flagged union + ONE dev warning naming show()', () => {
    const warnings: string[] = [];
    const session = shopMap().createSession({ node: 'checkout', onWarn: (m) => warnings.push(m) });
    session.registerActions('checkout.shipping');
    session.registerActions('checkout.payment');
    const edges = session.available().edges;
    expect(edges.find((e) => e.affordanceId === 'checkout.shipping.save-address')!.presence).toBe('unknown');
    expect(edges.find((e) => e.affordanceId === 'checkout.payment.save-card')!.presence).toBe('unknown');
    session.available(); // second look must not re-warn
    expect(warnings.filter((w) => w.includes('session.show'))).toHaveLength(1);
  });

  it('one sibling signalled shown is enough: the others are not served, with no signal of their own', () => {
    // The PRIOR doing the work alone. show() flips every sibling explicitly, so
    // it proves the wire rather than the inference; here exactly one tab is
    // signalled and the other has said nothing at all — "at most one shown" is
    // what rules it out, and firing it says so in the typed reason.
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.setVisible('checkout.payment', true);
    expect(served(session)).toContain('checkout.payment.save-card');
    expect(served(session)).not.toContain('checkout.shipping.save-address');
    expect(agentPress(session, 'checkout.shipping.save-address')).toMatchObject({
      ok: false,
      reason: 'NODE_NOT_VISIBLE',
      node: 'checkout.shipping',
    });
  });

  it('a hidden part of the tab that is shown stays hidden', () => {
    const map = buildNavigationGraph('shop', {
      pages: { checkout: { tabs: { payment: { areas: { card: { actions: { save: { does: 'Save the card' } } } } } } } },
    });
    const session = map.createSession({ node: 'checkout', onWarn: () => undefined });
    session.show('checkout.payment');
    expect(served(session)).toEqual(['checkout.payment.card.save']);
    session.setVisible('checkout.payment.card', false);
    expect(served(session)).toEqual([]);
    expect(agentPress(session, 'checkout.payment.card.save')).toMatchObject({
      ok: false,
      reason: 'NODE_NOT_VISIBLE',
      node: 'checkout.payment.card',
    });
  });

  it('show() implements at-most-one-shown: the sibling flips hidden', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.shipping');
    session.registerActions('checkout.payment');
    session.show('checkout.shipping');
    const edges = session.available().edges;
    expect(edges.find((e) => e.affordanceId === 'checkout.shipping.save-address')!.activation).toBe('shown');
    expect(edges.find((e) => e.affordanceId === 'checkout.payment.save-card')).toBeUndefined();
    expect(agentPress(session, 'checkout.payment.save-card')).toMatchObject({
      ok: false,
      reason: 'NODE_NOT_VISIBLE',
    });
  });
});

describe('STILL_MOUNTING — retriable, never a fake GUARD_FAILED', () => {
  it('mounts in use + assumed node + execution intent + no handler → retriable rejection', () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    session.registerActions('catalog'); // the page shell registered — presence is IN USE
    const fired = agentPress(session, 'catalog.filter-rail.set-color', { payload: { color: 'red' } });
    expect(fired).toMatchObject({ ok: false, reason: 'STILL_MOUNTING', node: 'catalog.filter-rail' });
    // …the rail mounts a beat later, and the same call succeeds:
    session.registerActions('catalog.filter-rail', { handlers: { 'set-color': () => undefined } });
    expect(agentPress(session, 'catalog.filter-rail.set-color', { payload: { color: 'red' } }).ok).toBe(true);
  });

  it('record-only fires (invoke:false, the DOM sensor) are never blocked by mounting', () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    session.registerActions('catalog');
    const fired = session.fire('catalog.filter-rail.set-color', {
      source: 'user',
      payload: { color: 'red' },
      invoke: false,
    });
    expect(fired.ok).toBe(true);
  });

  it('with NO mounts anywhere (pure L0), an agent fire is NOT_MATERIALIZED — a tour opts in', () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    // Nothing is bound anywhere: firing would execute nothing, so it is refused
    // (not a fake STILL_MOUNTING — nothing is en route either).
    expect(agentPress(session, 'catalog.filter-rail.set-color', { payload: {} })).toMatchObject({
      ok: false,
      reason: 'NOT_MATERIALIZED',
    });
    // The app self-reporting its OWN motion is untouched — that motion happened.
    expect(session.fire('catalog.filter-rail.set-color', { source: 'user', payload: {} }).ok).toBe(true);
    const tour = shopMap().createSession({ onWarn: () => undefined, allowUnmaterializedFires: true });
    expect(agentPress(tour, 'catalog.filter-rail.set-color', { payload: {} })).toMatchObject({
      ok: true,
      executed: false,
      materialized: false,
    });
  });
});

describe('focus — sync/fire evidence only, ancestor fallback', () => {
  it('fire moves focus to the tool node; a masking modal walks it home; release restores it', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.fire('checkout.shipping.save-address', { source: 'user' });
    expect(session.focus).toBe('checkout.shipping');

    const modal = session.registerActions('checkout.confirm-order');
    expect(session.focus).toBe('checkout'); // nearest active ancestor — never the modal (no fire evidence)
    modal.unregister();
    expect(session.focus).toBe('checkout.shipping'); // auto-resume for free

    session.sync('catalog');
    expect(session.focus).toBe('catalog'); // router evidence resets to the page
  });

  it('bare registration NEVER moves focus', () => {
    const session = shopMap().createSession({ node: 'checkout', onWarn: () => undefined });
    session.registerActions('checkout.payment');
    expect(session.focus).toBe('checkout');
  });

  it('a fire through the ORDINARY path records the move it did not make', () => {
    /**
     * The other arm of fire(): an affordance the flat projection serves and the
     * container tree knows nothing about. `buildNavigationGraph` files an
     * actionNodes row for everything it compiles, so this shape only reaches
     * the runtime through the public InteractionSession constructor — a graph
     * assembled by hand, or a projection built before the tree existed. It is
     * the pre-tree contract, and it still holds: the fire works, the focus does
     * not move, and the move is RECORDED anyway, because "the app fired and the
     * cursor stayed" is a fact about initiative that a log which only spoke on
     * change would erase.
     *
     * MUTATION PROOF: drop the `if (plain.ok)` focus write at the end of fire()
     * and this is the only case in the suite that reddens — it was the one line
     * the coverage gate had been red on.
     */
    const compiled = shopMap();
    const projectionOnly: NavigationGraph = { ...compiled, actionNodes: {} };
    const session = new InteractionSession(projectionOnly, { node: 'checkout', onWarn: () => undefined });
    session.registerHandlers({ group: 'cart', handlers: { 'checkout.edit-cart': () => undefined } });

    const before = session.focusHistory.length;
    expect(session.fire('checkout.edit-cart', { source: 'user' })).toMatchObject({ ok: true });

    expect(session.focus).toBe('checkout');
    expect(session.focusHistory.slice(before)).toEqual([
      {
        from: 'checkout',
        to: 'checkout',
        moved: false,
        cause: { kind: 'fired', principal: 'user', affordanceId: 'checkout.edit-cart' },
      },
    ]);
  });
});

describe('a session nobody is driving says so, and drift is reported rather than guessed', () => {
  it('a mount outside the router page is dormant; past grace it becomes a sensor-drift gap row', () => {
    const warnings: string[] = [];
    const session = shopMap().createSession({
      node: 'checkout',
      dormantGraceMs: 0,
      onWarn: (m) => warnings.push(m),
    });
    session.registerActions('catalog.filter-rail', { handlers: { 'set-color': () => undefined } });
    expect(served(session)).not.toContain('catalog.filter-rail.set-color'); // held, not offered
    session.available(); // lazy drift check runs here (grace 0)
    expect(warnings.some((w) => w.includes('dormant'))).toBe(true);
    expect(session.gaps().some((gap) => gap.reason === 'sensor-drift')).toBe(true);
    // router confirms the page → instantly native, no re-mount needed
    session.sync('catalog');
    expect(served(session)).toContain('catalog.filter-rail.set-color');
  });
});

describe('structure-swap — presence flips are world motion; instance churn is not', () => {
  it('mount/unmount bumps version + structureVersion with one coalesced row', async () => {
    const session = shopMap().createSession({ onWarn: () => undefined });
    const version = session.version;
    session.registerActions('catalog.filter-rail');
    await tick();
    expect(session.version).toBe(version + 1);
    expect(session.structureVersion).toBe(1);
    expect(session.transitions().filter((t) => t.cause.stimulus === 'structure-swap')).toHaveLength(1);
  });

  it('instance mounts bump NOTHING global — a scrolling list cannot staleness-fail a plan', async () => {
    const session = shopMap().createSession({ node: 'orders', onWarn: () => undefined });
    const version = session.version;
    const card = session.registerActions('orders.order-card', { instance: 'o-1' });
    session.registerActions('orders.order-card', { instance: 'o-2' });
    card.unregister();
    await tick();
    expect(session.version).toBe(version);
    expect(session.transitions()).toHaveLength(0);
  });
});

describe('repeats — one parameterized tool, instance keys as data', () => {
  it('fire without an instance → INSTANCE_REQUIRED with the known keys', () => {
    const session = shopMap().createSession({ node: 'orders', state: { orderIds: ['o-1', 'o-2'] } });
    const fired = agentPress(session, 'orders.order-card.cancel-order');
    expect(fired).toMatchObject({ ok: false, reason: 'INSTANCE_REQUIRED', instances: ['o-1', 'o-2'] });
  });

  it('the selector owns existence (L2): scrolled-out instances are fireable; unknown ones are not', () => {
    // Nothing is mounted here — the point is that the SELECTOR decides which
    // instances exist, so the session tours (allowUnmaterializedFires).
    const session = shopMap().createSession({
      node: 'orders',
      state: { orderIds: ['o-1', 'o-2'] },
      allowUnmaterializedFires: true,
    });
    const edge = session.available().edges.find((e) => e.affordanceId === 'orders.order-card.cancel-order')!;
    expect(edge.instances).toEqual(['o-1', 'o-2']);
    expect(edge.enumeration).toBe('selector');
    expect(agentPress(session, 'orders.order-card.cancel-order', { instance: 'o-2' }).ok).toBe(true);
    expect(agentPress(session, 'orders.order-card.cancel-order', { instance: 'ghost' })).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
    });
  });

  it('without a selector, the mounted window serves — marked as partial knowledge', () => {
    const map = buildNavigationGraph('list', {
      pages: {
        inbox: {
          areas: {
            row: { repeats: true, actions: { archive: { does: 'Archive this row' } } },
          },
        },
      },
    });
    const session = map.createSession({ onWarn: () => undefined });
    session.registerActions('inbox.row', { instance: 'm-1' });
    const edge = session.available().edges[0];
    expect(edge.instances).toEqual(['m-1']);
    expect(edge.enumeration).toBe('mounted-window');
  });

  it('a selector that answers with something that is not a list falls back to the mounted window, and says why', () => {
    // The selector is the APP's code, and app code is allowed to be wrong. What
    // is not allowed is this library turning a wrong answer into a made-up
    // instance set — so the honest fallback (what really mounted) serves, and
    // the enumeration marker keeps saying that is all it knows.
    const warnings: string[] = [];
    const session = rowList(() => 'm-1' as unknown as string[]).createSession({
      onWarn: (m) => warnings.push(m),
    });
    session.registerActions('inbox.row', { instance: 'm-1' });
    const edge = session.available().edges[0];
    expect(edge.instances).toEqual(['m-1']);
    expect(edge.enumeration).toBe('mounted-window');
    expect(warnings).toContainEqual(
      expect.stringContaining("instances source for 'inbox.row' returned a non-array"),
    );
  });

  it('a selector that throws cannot take the row down with it — the mounted window serves, error named', () => {
    const warnings: string[] = [];
    const session = rowList(() => {
      throw new Error('store not ready');
    }).createSession({ onWarn: (m) => warnings.push(m) });
    session.registerActions('inbox.row', { instance: 'm-2' });
    const edge = session.available().edges[0];
    expect(edge.instances).toEqual(['m-2']);
    expect(edge.enumeration).toBe('mounted-window');
    expect(warnings).toContainEqual(
      expect.stringContaining("instances source for 'inbox.row' threw: Error: store not ready"),
    );
  });

  it('per-instance handlers: the card mounts its own closure; fire routes by instance key', async () => {
    const session = shopMap().createSession({ node: 'orders', state: { orderIds: ['o-1', 'o-2'] } });
    const cancelled: string[] = [];
    session.registerActions('orders.order-card', {
      instance: 'o-1',
      handlers: { 'cancel-order': () => { cancelled.push('o-1'); } },
    });
    agentPress(session, 'orders.order-card.cancel-order', { instance: 'o-1' });
    await tick();
    expect(cancelled).toEqual(['o-1']);
  });
});

function isOk(result: FireResult): result is Extract<FireResult, { ok: true }> {
  return result.ok;
}
void isOk;

describe('the render cap says its size (1.13.0)', () => {
  it('serves instancesTotal beside the 50-key slice, so 50-of-200 never reads as complete', () => {
    const many = Array.from({ length: 200 }, (_, i) => `row-${i}`);
    const map = rowList(() => many);
    const session = map.createSession({ node: 'inbox', state: {}, allowUnmaterializedFires: true });
    const edge = session
      .available()
      .edges.find((e) => e.affordanceId.endsWith('archive'))!;
    expect(edge.instances).toHaveLength(50);
    expect(edge.instancesTotal).toBe(200);
    expect(edge.enumeration).toBe('selector');
    // Fireability stays uncapped — instance #51 fires.
    expect(agentPress(session, edge.affordanceId, { instance: 'row-150' }).ok).toBe(true);
    // And both instance refusals state the same total.
    const refused = agentPress(session, edge.affordanceId, { instance: 'ghost' });
    expect(refused).toMatchObject({ ok: false, reason: 'INSTANCE_UNKNOWN', instancesTotal: 200 });
  });
});

describe('INSTANCE_UNKNOWN carries a coverage verdict — window absence is not nonexistence', () => {
  it("absent from the declared existence source → 'never-existed'", () => {
    // The selector is the app's own statement of what exists, so an id it
    // does not enumerate never existed — the refusal may say so.
    const session = shopMap().createSession({
      node: 'orders',
      state: { orderIds: ['o-1', 'o-2'] },
      allowUnmaterializedFires: true,
    });
    const refused = agentPress(session, 'orders.order-card.cancel-order', { instance: 'ghost' });
    expect(refused).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
      verdict: 'never-existed',
    });
  });

  it("absent from the mounted window → 'unsupported', never 'never-existed'", () => {
    // No selector: the compared list is only what happens to be on screen.
    // Absence from a window proves nothing about the world past its edge.
    const map = buildNavigationGraph('list', {
      pages: {
        inbox: {
          areas: {
            row: { repeats: true, actions: { archive: { does: 'Archive this row' } } },
          },
        },
      },
    });
    const session = map.createSession({ onWarn: () => undefined });
    session.registerActions('inbox.row', { instance: 'm-1' });
    const refused = agentPress(session, 'inbox.row.archive', { instance: 'ghost' });
    expect(refused).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
      verdict: 'unsupported',
    });
  });

  it("a broken selector degrades the verdict too: fallback window → 'unsupported'", () => {
    // When the app's selector throws, existence falls back to the mounted
    // window — and the verdict must fall back WITH it, or the refusal would
    // claim nonexistence on evidence it no longer has.
    const session = rowList(() => {
      throw new Error('store not ready');
    }).createSession({ onWarn: () => undefined });
    session.registerActions('inbox.row', { instance: 'm-1' });
    const refused = agentPress(session, 'inbox.row.archive', { instance: 'ghost' });
    expect(refused).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
      verdict: 'unsupported',
    });
  });

  it("the render cap never corrupts the verdict: 200 declared keys, ghost is still 'never-existed'", () => {
    // Membership runs against the FULL declared set (instance #51 fires), so
    // a capped RENDER changes nothing about existence — 'never-existed'
    // stands on the uncapped selector even when instances shows 50 of 200.
    const many = Array.from({ length: 200 }, (_, i) => `row-${i}`);
    const session = rowList(() => many).createSession({
      node: 'inbox',
      state: {},
      allowUnmaterializedFires: true,
    });
    const refused = agentPress(session, 'inbox.row.archive', { instance: 'ghost' });
    expect(refused).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
      verdict: 'never-existed',
      instancesTotal: 200,
    });
  });

  it("a capped WINDOW is the case 'unsupported' protects: 60 mounted, ghost might live past the cap", () => {
    // 60 rows mounted, 50 rendered: the refusal's own list is visibly partial
    // (instancesTotal > instances.length), and the window itself is partial
    // knowledge of the world — both caps land on the same honest verdict.
    const map = buildNavigationGraph('list', {
      pages: {
        inbox: {
          areas: {
            row: { repeats: true, actions: { archive: { does: 'Archive this row' } } },
          },
        },
      },
    });
    const session = map.createSession({ onWarn: () => undefined });
    for (let i = 0; i < 60; i++)
      session.registerActions('inbox.row', {
        instance: `m-${i}`,
        handlers: { archive: () => undefined },
      });
    // A mounted id past the render cap fires — the cap trims what is SHOWN, never what is real.
    expect(agentPress(session, 'inbox.row.archive', { instance: 'm-55' }).ok).toBe(true);
    const refused = agentPress(session, 'inbox.row.archive', { instance: 'ghost' });
    expect(refused).toMatchObject({
      ok: false,
      reason: 'INSTANCE_UNKNOWN',
      verdict: 'unsupported',
      instancesTotal: 60,
    });
    if (!refused.ok && refused.reason === 'INSTANCE_UNKNOWN') {
      expect(refused.instances).toHaveLength(50);
      expect(refused.instancesTotal).toBeGreaterThan(refused.instances.length);
    }
  });
});
