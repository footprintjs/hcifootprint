/**
 * The "act → get data back" channel: a handler's RETURN value (search results,
 * a looked-up record) rides TransitionRecord.produced — sanitized + capped, in
 * the DATA channel so untrusted content is never planner instructions. This is
 * what lets an agent SEE the ids it must pick from for a follow-up step.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { Binding } from '../src/index.js';
import { agentPress } from './agent-press.js';

const binding: Binding = { kind: 'element', locator: { role: 'button', name: 'B' } };
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('produced data — handler return surfaced on the record', () => {
  it('captures a search handler’s returned list, available after the settlement', async () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        catalog: {},
      },
      actions: {
        search: { on: 'catalog', does: 'Search dresses', binding, writes: ['resultCount'] },
      },
    });
    const session = graph.createSession({ node: 'catalog', state: { resultCount: 0 } });
    const results = [
      { id: 'd3', name: 'Floral Wrap Dress', color: 'red', price: 120 },
      { id: 'd6', name: 'Scarlet Cocktail Dress', color: 'red', price: 149 },
    ];
    session.registerHandlers({
      group: 'catalog',
      handlers: {
        search: () => {
          session.updateState({ resultCount: results.length });
          return results; // the app already returns this — we no longer discard it
        },
      },
    });
    const fired = agentPress(session, 'search', { payload: { query: 'red' } }) as {
      transition: { id: string };
    };
    await tick();
    const produced = session.producedFor(fired.transition.id) as typeof results;
    expect(produced).toHaveLength(2);
    expect(produced.map((d) => d.id)).toEqual(['d3', 'd6']);
    expect(produced[1].name).toBe('Scarlet Cocktail Dress');
  });

  it('the returned snapshot is a fresh copy — mutating it cannot corrupt the record', async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
      },
      actions: {
        lookup: { on: 'a', does: 'Look up', binding },
      },
    });
    const session = graph.createSession({ node: 'a', state: {} });
    session.registerHandlers({ group: 'g', handlers: { lookup: () => ({ status: 'processing' }) } });
    const fired = agentPress(session, 'lookup') as { transition: { id: string } };
    await tick();
    const first = session.producedFor(fired.transition.id) as { status: string };
    first.status = 'TAMPERED';
    const second = session.producedFor(fired.transition.id) as { status: string };
    expect(second.status).toBe('processing');
  });

  it('sanitizes: caps long strings, drops functions, bounds arrays', async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
      },
      actions: {
        big: { on: 'a', does: 'Big', binding },
      },
    });
    const session = graph.createSession({ node: 'a', state: {} });
    session.registerHandlers({
      group: 'g',
      handlers: {
        big: () => ({
          long: 'x'.repeat(500),
          fn: () => 42,
          many: Array.from({ length: 100 }, (_, i) => i),
        }),
      },
    });
    const fired = agentPress(session, 'big') as { transition: { id: string } };
    await tick();
    const produced = session.producedFor(fired.transition.id) as { long: string; fn?: unknown; many: number[] };
    expect(produced.long.length).toBeLessThanOrEqual(201);
    expect(produced.fn).toBeUndefined(); // functions dropped
    // 1.13.0 — the cap SAYS its size: 30 kept + one trailing marker element,
    // the same "…" grammar the string cap has always used.
    expect(produced.many).toHaveLength(31);
    expect(produced.many[30]).toMatch(/more omitted/);
  });

  it('each door says the same of what was cut, and counts it right', async () => {
    const graph = buildNavigationGraph('g', { pages: { a: { actions: { read: { does: 'Read', input: 'none', writes: [] } } } } });
    const session = graph.createSession({ node: 'a' });
    const rows = Array.from({ length: 400 }, (_, at) => at);
    const names = Object.fromEntries(Array.from({ length: 100 }, (_, at) => [`k${at}`, at]));
    session.registerActions('a', { handlers: { read: () => ({ rows, names }) } });
    const fired = session.fire('a.read', { source: 'user' });
    if (!fired.ok) throw new Error('refused');
    const { id } = fired.transition;
    const doors = {
      whenSettled: (await fired.whenSettled).produced,
      settlementOf: (await session.settlementOf(id)).produced,
      producedFor: session.producedFor(id),
      transitions: session.transitions().find((row) => row.id === id)?.produced,
    };
    for (const [door, said] of Object.entries(doors)) {
      const { rows: some, names: few } = said as { rows: unknown[]; names: Record<string, unknown> };
      expect([door, some.length, some.at(-1)]).toEqual([door, 31, '… 370 more omitted']);
      expect([door, Object.keys(few).length, few['…']]).toEqual([door, 41, '60 more key(s) omitted']);
    }
    expect(new Set(Object.values(doors)).size).toBe(4); // and each of them is a copy of its own
  });

  it('captureProduced:false opts a session out entirely', async () => {
    const graph = buildNavigationGraph('g', {
      pages: {
        a: {},
      },
      actions: {
        act: { on: 'a', does: 'Act', binding },
      },
    });
    const session = graph.createSession({ node: 'a', state: {}, captureProduced: false });
    session.registerHandlers({ group: 'g', handlers: { act: () => ({ secret: 1 }) } });
    const fired = agentPress(session, 'act') as { transition: { id: string } };
    await tick();
    expect(session.producedFor(fired.transition.id)).toBeUndefined();
  });
});
