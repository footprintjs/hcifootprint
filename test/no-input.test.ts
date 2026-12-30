/**
 * `input: 'none'` — the action that takes NO input, and can finally say so.
 *
 * Reported from a production integration: a uniform `{ value: string, required }`
 * contract forced the model to send `value: ""` to click-only controls, and
 * that empty string reached the handler and OVERRODE the app's authored default
 * — selecting nothing. The library had no way to be told "this control takes
 * nothing", so it could not refuse, and could not teach.
 *
 * Three properties, in the order they matter:
 * 1. the author can DECLARE it, at all three authoring doors;
 * 2. the model is TOLD before it guesses (`expects: 'none'` on the edge, and in
 *    the list an action that takes no payload);
 * 3. a payload that arrives anyway is REFUSED with the shape it sent — and a
 *    blank one is erased before it can reach the handler.
 *
 * Absence keeps meaning what it always meant: an action with no `input` at all
 * advertises nothing, because the library does not know its shape and never
 * guesses one. That distinction is the whole design.
 *
 * MUTATION PROOFS:
 * - 'a payload is refused' — accept it and the reported bug returns: the model's
 *   protocol residue reaches the handler and overrides the app's own default.
 * - 'a blank payload is erased' — forward it and `value: ''` is back at the
 *   handler under a different name.
 * - 'blank stops at THIS door' — apply the erasure to a schema-bearing action
 *   and clearing a field (a real, intended `''`) silently stops working.
 * - 'an explicit null still answers for its shape' — call null blank and a
 *   caller's deliberate value is swallowed without a word.
 * - 'the sentinel is read BEFORE detectSchema' — drop the check at any door and
 *   that door refuses the very declaration this feature exists to accept.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';
import type { InteractionSession, NavigationGraph } from '../src/index.js';
import { describeReceivedShape } from '../src/traverse/no-input.js';
import { agentPress } from './agent-press.js';

/** A wizard whose 'pick-a' is a click-only radio and whose 'search' takes a real input. */
function wizard(): NavigationGraph {
  return buildNavigationGraph('wizard', {
    pages: {
      setup: {
        actions: {
          'pick-a': { does: 'Pick option A', input: 'none' },
          search: {
            does: 'Search the recipe catalogue',
            input: { type: 'object', properties: { query: { type: 'string' } } },
          },
          undeclared: { does: 'An action whose input nobody declared' },
        },
      },
    },
  });
}

function wired(): { session: InteractionSession; seen: unknown[] } {
  const seen: unknown[] = [];
  const session = wizard().createSession({ node: 'setup', state: {}, onWarn: () => undefined });
  session.registerActions('setup', {
    handlers: {
      'pick-a': (payload) => {
        seen.push(payload);
      },
      search: (payload) => {
        seen.push(payload);
      },
      undeclared: (payload) => {
        seen.push(payload);
      },
    },
  });
  return { session, seen };
}

// ---------------------------------------------------------------------------
// Declaring it — all three authoring doors
// ---------------------------------------------------------------------------

describe("input: 'none' — the declaration", () => {
  it('compiles to a FLAG, leaving the schema undefined', () => {
    const spec = wizard().spec;
    expect(spec.affordances['setup.pick-a'].noInput).toBe(true);
    expect(spec.affordances['setup.pick-a'].schema).toBeUndefined();
  });

  it('the fluent builder accepts it — and still refuses a schema it cannot recognize', () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        catalog: {},
      },
      actions: {
        like: { on: 'catalog', does: 'Like this product', binding: { kind: 'element', locator: { role: 'button', name: 'Like' } }, input: 'none' },
      },
    });
    expect(graph.spec.affordances['like'].noInput).toBe(true);

    expect(() =>
      buildNavigationGraph('shop', {
        pages: {
          catalog: {},
        },
        actions: {
          like: { on: 'catalog', does: 'Like it', binding: { kind: 'element', locator: { role: 'button', name: 'Like' } }, input: 42 },
        },
      }),
    ).toThrow(/unrecognized input schema/);
  });

  it('the navigation-graph compiler accepts it — and still refuses garbage', () => {
    expect(wizard().spec.affordances['setup.pick-a'].noInput).toBe(true);
    expect(() =>
      buildNavigationGraph('wizard', {
        pages: { setup: { actions: { pick: { does: 'Pick', input: 42 } } } },
      }),
    ).toThrow(/unrecognized input schema/);
  });

  it('the mount door accepts it — and still refuses garbage', () => {
    const graph = buildNavigationGraph('wizard', { pages: { setup: {} } });
    const session = graph.createSession({ node: 'setup', state: {}, onWarn: () => undefined });
    session.registerActions('setup', {
      actions: { 'pick-a': { does: 'Pick option A', input: 'none', handler: () => undefined } },
    });
    expect(session.available().edges.find((e) => e.affordanceId === 'setup.pick-a')?.expects).toBe('none');

    expect(() =>
      session.registerActions('setup', {
        actions: { bad: { does: 'Bad', input: 42, handler: () => undefined } },
      }),
    ).toThrow(/unrecognized input schema/);
  });
});

// ---------------------------------------------------------------------------
// Being told, before guessing
// ---------------------------------------------------------------------------

describe("input: 'none' — the model is told first", () => {
  it("says the literal 'none' on the edge, and in the list that it takes no payload", () => {
    const { session } = wired();
    const list = createActions(createTrail());
    joinActionList(session, list);

    expect(session.available().edges.find((e) => e.affordanceId === 'setup.pick-a')?.expects).toBe('none');
    expect(list.offers('agent').find((offer) => offer.action === 'setup.pick-a')?.takes).toEqual({
      type: 'object',
      properties: {},
      additionalProperties: false,
    });
  });

  it('an action that declared NO input still advertises nothing — absence is not "send nothing"', () => {
    const { session } = wired();
    const edge = session.available().edges.find((e) => e.affordanceId === 'setup.undeclared')!;
    expect(edge).not.toHaveProperty('expects');
  });
});

// ---------------------------------------------------------------------------
// The refusal, and the erasure
// ---------------------------------------------------------------------------

describe("input: 'none' — a payload sent anyway", () => {
  it('is refused with the shape it sent, in the arm every consumer already handles', () => {
    const { session, seen } = wired();
    const result = agentPress(session, 'setup.pick-a', { payload: { value: '' } });

    expect(result).toEqual({
      ok: false,
      reason: 'PAYLOAD_INVALID',
      issues: 'this action takes no input — omit the payload (received { value: string })',
    });
    expect(seen).toEqual([]); // it never reached the handler, so it overrode nothing
  });

  it.each([
    ['a person’s press', { source: 'user' }],
    ['the app’s own press', { source: 'system' }],
    ['what is only reported', { source: 'user', invoke: false }],
  ] as const)('counts for everybody: %s', async (_what, how) => {
    const { session, seen } = wired();
    expect(session.fire('setup.pick-a', { ...how, payload: { value: 'x' } })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    await Promise.resolve();
    expect([seen, session.transitions().filter((row) => row.cause.kind === 'fired')]).toEqual([[], []]);
  });

  it('lands a gap row like every other refused fire', () => {
    const { session } = wired();
    agentPress(session, 'setup.pick-a', { payload: { value: 'x' } });
    expect(session.gaps().at(-1)).toMatchObject({
      kind: 'fire-rejected',
      affordanceId: 'setup.pick-a',
      rejectionReason: 'PAYLOAD_INVALID',
    });
  });

  it('an explicit null is NOT blank — it still has to answer for its shape', () => {
    const { session } = wired();
    expect(agentPress(session, 'setup.pick-a', { payload: null })).toMatchObject({
      ok: false,
      reason: 'PAYLOAD_INVALID',
    });
  });
});

describe("input: 'none' — a BLANK payload is protocol residue, not intent", () => {
  it.each([
    ['nothing at all', undefined],
    ['an empty string', ''],
    ['an empty object', {}],
    ['an object of undefined-valued keys', { value: undefined }],
  ])('accepts %s, and forwards NOTHING to the handler', async (_label, payload) => {
    const { session, seen } = wired();
    const fired = agentPress(session, 'setup.pick-a', { payload });
    expect(fired.ok).toBe(true);
    await Promise.resolve();
    expect(seen).toEqual([undefined]); // erased, never relayed
  });

  it('erases it from the RECORD as well — the trace carries no residue either', async () => {
    const { session } = wired();
    const withResidue = agentPress(session, 'setup.pick-a', { payload: '' });
    const withNothing = agentPress(session, 'setup.pick-a');
    if (!withResidue.ok || !withNothing.ok) throw new Error('refused');
    await Promise.resolve();

    const rowFor = (id: string) => session.transitions().find((row) => row.id === id);
    expect(rowFor(withResidue.transition.id)?.payload).toBeUndefined();
    // Indistinguishable from having sent nothing at all — which is what the
    // caller meant, and now what the trace says they did.
    expect(rowFor(withResidue.transition.id)?.payload).toEqual(rowFor(withNothing.transition.id)?.payload);
  });

  it('applies at THIS door only: a schema-bearing action keeps `` as a real value', async () => {
    // Clearing a field is a legitimate action. Erasing '' here would break it,
    // and the library would be guessing about a shape its author declared.
    const { session, seen } = wired();
    const fired = agentPress(session, 'setup.search', { payload: { query: '' } });
    expect(fired.ok).toBe(true);
    await Promise.resolve();
    expect(seen).toEqual([{ query: '' }]);
  });

  it('…and an UNDECLARED-input action is untouched: the library cannot know, so it does not act', async () => {
    const { session, seen } = wired();
    agentPress(session, 'setup.undeclared', { payload: { value: '' } });
    await Promise.resolve();
    expect(seen).toEqual([{ value: '' }]);
  });
});

describe('what actually arrived, described by keys and types — never by values', () => {
  it('renders an object’s own keys with their runtime types', () => {
    expect(describeReceivedShape({ name: 'add milk', count: 2, done: false })).toBe(
      '{ name: string, count: number, done: boolean }',
    );
  });

  it('renders a non-object as its bare type', () => {
    expect(describeReceivedShape('add milk')).toBe('string');
    expect(describeReceivedShape(['a'])).toBe('array');
    expect(describeReceivedShape(null)).toBe('null');
    expect(describeReceivedShape(undefined)).toBe('undefined');
    expect(describeReceivedShape({})).toBe('{}');
  });

  it('caps at 10 keys and marks the truncation', () => {
    const wide = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`k${i}`, i]));
    const rendered = describeReceivedShape(wide);
    expect(rendered).toContain('k0: number');
    expect(rendered).toContain('k9: number');
    expect(rendered).not.toContain('k10');
    expect(rendered.endsWith(', … }')).toBe(true);
  });

  it('never carries a value into the string', () => {
    const rendered = describeReceivedShape({ token: 'sk-secret-42', note: 'buy milk' });
    expect(rendered).toBe('{ token: string, note: string }');
  });

  it('caps a key NAME as well as the key count — the caller chose that name', () => {
    const rendered = describeReceivedShape({ ['k'.repeat(100_000)]: 1 });
    expect(rendered).toBe(`{ ${'k'.repeat(40)}…: number }`);
    // A real key is never touched: the cap is a ceiling, not a formatter.
    expect(describeReceivedShape({ deliveryInstructionsForTheCourier: 'x' })).toBe(
      '{ deliveryInstructionsForTheCourier: string }',
    );
  });
});
