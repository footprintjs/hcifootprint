/** Layer test: registry/ imports ONLY registry/registry.ts — no session, no spec. */
import { describe, expect, it } from 'vitest';
import { ActionRegistry } from '../src/registry/registry.js';

describe('the layer that knows which declared actions are really wired up', () => {
  it('registers, resolves, and reports materialization', () => {
    const warnings: string[] = [];
    const r = new ActionRegistry((m) => warnings.push(m));
    expect(r.hasAny()).toBe(false);
    const handler = () => 'ok';
    r.register('cart-panel', 'add-to-cart', handler);
    expect(r.hasAny()).toBe(true);
    expect(r.isRegistered('add-to-cart')).toBe(true);
    expect(r.handlerFor('add-to-cart')).toBe(handler);
    expect(warnings).toEqual([]);
  });

  it('last registration wins, with a dev warning (StrictMode double-mount)', () => {
    const warnings: string[] = [];
    const r = new ActionRegistry((m) => warnings.push(m));
    const first = () => 1;
    const second = () => 2;
    r.register('cart-panel', 'add-to-cart', first);
    r.register('cart-panel', 'add-to-cart', second);
    expect(r.handlerFor('add-to-cart')).toBe(second);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('last registration wins');
  });

  it("unregisterGroup removes only what the group CURRENTLY owns — a stale unmount can't tear down another component's binding", () => {
    const r = new ActionRegistry(() => {});
    r.register('list-page', 'open-item', () => 'a');
    r.register('detail-page', 'open-item', () => 'b'); // re-registered by another mount
    r.register('list-page', 'sort-items', () => 'c');
    expect(r.unregisterGroup('list-page')).toEqual(['sort-items']); // open-item now belongs to detail-page
    expect(r.isRegistered('open-item')).toBe(true);
    expect(r.isRegistered('sort-items')).toBe(false);
  });

  it('says that nothing served changed when a covered registration is switched', () => {
    const r = new ActionRegistry(() => {});
    r.register('page', 'save', () => 'page');
    r.register('dialog', 'save', () => 'dialog');
    expect(r.setEnabled('save', false, 'page')).toBe(false);
    expect(r.setBusy('save', 'Saving…', 'page')).toBe(false);
    r.unregisterGroup('dialog');
    expect(r.isEnabled('save')).toBe(false);
    expect(r.busyOf('save')).toBe('Saving…');
  });

  it('serves only its public fields', () => {
    const r = new ActionRegistry(() => {});
    r.register('desk', 'save', () => 1);
    expect(Object.keys(r.registrations()[0]).sort()).toEqual(['affordanceId', 'enabled', 'group', 'handler', 'registeredAt']);
  });

  it('carries a busy label as a KEY that is there or is not — never a stored undefined', () => {
    // This layer stores the app's word and reads it back; it does not judge it,
    // and it certainly does not time it out. Absence is the only "not said", so
    // clearing DELETES rather than assigning undefined — a stored undefined
    // would let a downstream `'busy' in reg` read silence as a state.
    const r = new ActionRegistry(() => {});
    r.register('desk', 'save', () => 1);
    expect(r.busyOf('save')).toBeUndefined();
    expect(r.registrations()[0]).not.toHaveProperty('busy');

    expect(r.setBusy('save', 'Saving…')).toBe(true);
    expect(r.busyOf('save')).toBe('Saving…');
    expect(r.setBusy('save', undefined)).toBe(true);
    expect(r.registrations()[0]).not.toHaveProperty('busy');
    // …and a registration that arrives already working says so from the start.
    r.register('desk', 'send', () => 1, true, 'Sending…');
    expect(r.busyOf('send')).toBe('Sending…');
  });

  it('setBusy reports a REAL change only — so a caller bumps the world exactly once', () => {
    const r = new ActionRegistry(() => {});
    r.register('desk', 'save', () => 1, true, 'Saving…');
    expect(r.setBusy('save', 'Saving…')).toBe(false); // the same word twice is not motion
    expect(r.setBusy('save', 'Still saving')).toBe(true);
    expect(r.setBusy('nobody-registered-this', 'Saving…')).toBe(false);
  });

  it('registrations() returns copies with group ownership visible', () => {
    const r = new ActionRegistry(() => {});
    r.register('g1', 'a', () => 1);
    const regs = r.registrations();
    expect(regs).toMatchObject([{ affordanceId: 'a', group: 'g1' }]);
    regs[0].group = 'hacked';
    expect(r.registrations()[0].group).toBe('g1');
  });

  it('A WARNING IS NEVER SWALLOWED: built with no sink, it still reaches the console', () => {
    // The warn sink is how a developer hears about a double-mount. A registry
    // constructed without one is the direct door (a test, a script, a consumer
    // wiring it by hand) — and the honest default is the console every other
    // warn seam in this library falls back to, not silence.
    const said: unknown[] = [];
    const real = console.warn;
    console.warn = (...args: unknown[]): void => void said.push(args[0]);
    try {
      const r = new ActionRegistry(); // no sink
      r.register('g1', 'a', () => 1);
      r.register('g2', 'a', () => 2); // the double-mount the warning exists for
    } finally {
      console.warn = real;
    }
    expect(said).toHaveLength(1);
    expect(String(said[0])).toContain('a');
  });
});
