/**
 * The input contract: told BEFORE a press, and an agent's press is held against it.
 *
 * The reported bug: an action declared `{value: string}` in plain JSON Schema,
 * the planner sent `{name: 'add milk'}`, and nothing anywhere said no — so the
 * handler destructured undefined and the app carried on with a hole in it. Two
 * halves prevent it: the shape is visible up front (`takes` on every action of
 * the list), and an agent that sends another one hears what was expected, before
 * anything runs.
 *
 * It holds nobody but an agent on the list. A plain description often says less
 * than the page takes, so `fire()` passes over it: a click of a person that works
 * is never refused by it. The app's own checker (Zod, or anything with a
 * `safeParse` or a `parse`) is code that knows, and it is asked for everybody.
 *
 * MUTATION PROOFS:
 * - 'refuses the planner’s guessed key' — hold nobody against the description,
 *   and the handler runs with a payload that it cannot read.
 * - 'runs a person’s press as it came' — hold everybody against it, and a click
 *   that works today is refused.
 * - 'the teach loop closes' — the whole failure, end to end.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';
import type { Binding, NavigationGraph, TransitionRecord } from '../src/index.js';
import { agentPress } from './agent-press.js';

const binding: Binding = { kind: 'element', locator: { role: 'button', name: 'B' } };
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** The reported declaration: the handler reads {value}; the planner guessed {name}. */
const VALUE_SCHEMA = {
  type: 'object',
  properties: { value: { type: 'string', description: 'the task text' } },
  required: ['value'],
};

const TAUGHT = { refused: 'does not fit', why: ['`input.payload.value` is missing, and has to be string.'] };

function tasks(): NavigationGraph {
  return buildNavigationGraph('tasks', {
    does: 'A task list',
    pages: {
      list: { route: '/tasks' },
    },
    actions: {
      'add-task': {
        on: 'list',
        does: 'Add a task to the list',
        binding,
        writes: ['taskCount'],
        input: VALUE_SCHEMA,
      },
      'clear-done': {
        on: 'list',
        does: 'Clear the completed tasks',
        binding,
        writes: ['taskCount'], // declares writes, declares NO input
      },
      search: {
        on: 'list',
        does: 'Search the list',
        binding,
        input: z.object({ query: z.string() }),
      },
      rename: {
        on: 'list',
        does: 'Rename a task',
        binding,
        // A non-serializable validator (yup/superstruct shape) — 'parseable'.
        input: {
          safeParse: (value: unknown) =>
            typeof value === 'object' && value !== null && 'id' in (value as object)
              ? { success: true }
              : { success: false, error: 'id is required' },
        },
      },
    },
  });
}

/** A session with the app's side wired, and the handler's payloads recorded. */
function wiredSession() {
  const session = tasks().createSession({ node: 'list', state: { taskCount: 0 } });
  const seen: unknown[] = [];
  session.registerHandlers({
    group: 'app',
    handlers: {
      'add-task': (payload) => {
        seen.push(payload);
        session.updateState({ taskCount: seen.length });
      },
      'clear-done': () => undefined,
      search: () => undefined,
      rename: () => undefined,
    },
  });
  return { session, seen };
}

/** An agent of a list that this session has joined, and it has looked. */
function agentOf({ session }: Pick<ReturnType<typeof wiredSession>, 'session'>) {
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  return { agent, look: agent.look() };
}

/**
 * Only the rows a FIRE created. The trace also carries world motion the app
 * reports (a registration's coalesced structure-swap, a router sync), which is
 * nobody's fire and must not be counted as one.
 */
function firedRows(session: ReturnType<typeof wiredSession>['session']): TransitionRecord[] {
  return session.transitions().filter((row) => row.cause.kind === 'fired');
}

// ---------------------------------------------------------------------------
// The list — the contract the planner reads
// ---------------------------------------------------------------------------

describe('a look carries the input contract, before anything is fired', () => {
  /** What the list says of the payload of an action. */
  function payloadOf(action: string): unknown {
    const offer = agentOf(wiredSession()).look.offers.find((row) => row.action === action);
    return (offer?.takes as { properties: { payload?: unknown } }).properties.payload;
  }

  it('gives a JSON-Schema declaration as data', () => {
    expect(payloadOf('add-task')).toEqual(VALUE_SCHEMA);
  });

  it('gives a zod declaration through footprint’s converter', () => {
    expect(payloadOf('search')).toMatchObject({ type: 'object', properties: { query: { type: 'string' } } });
  });

  it('says plainly that a non-serializable validator is checked at fire time', () => {
    expect(payloadOf('rename')).toEqual({ description: 'validated at fire time (non-serializable validator)' });
  });

  it('claims no shape for an action that declares no input (honest absence)', () => {
    expect(payloadOf('clear-done')).toEqual({});
  });
});

describe('an agent’s press is held against a plain JSON Schema', () => {
  it('refuses the planner’s guessed key, and the refusal teaches the right one', async () => {
    const wired = wiredSession();
    const { agent } = agentOf(wired);
    expect(await agent.ask('add-task', { payload: { name: 'add milk' } })).toEqual(TAUGHT);
    // Refused means REFUSED: the app was never asked to do the wrong thing.
    expect(wired.seen).toEqual([]);
    expect(firedRows(wired.session)).toEqual([]);
  });

  it('lets the right payload through untouched', async () => {
    const wired = wiredSession();
    const { agent } = agentOf(wired);
    expect(await agent.ask('add-task', { payload: { value: 'add milk' } })).toMatchObject({ ended: 'done' });
    expect(wired.seen).toEqual([{ value: 'add milk' }]);
  });

  it('judges only the shape — an extra key is the app’s business, not ours', async () => {
    const wired = wiredSession();
    const { agent } = agentOf(wired);
    expect(await agent.ask('add-task', { payload: { value: 'milk', at: 'today' } })).toMatchObject({ ended: 'done' });
    expect(wired.seen).toEqual([{ value: 'milk', at: 'today' }]);
  });
});

// ---------------------------------------------------------------------------
// fire() — the door that a person's press goes through
// ---------------------------------------------------------------------------

describe('fire() holds nobody against a plain JSON Schema', () => {
  it('runs a person’s press as it came', async () => {
    const { session, seen } = wiredSession();
    expect(session.fire('add-task', { source: 'user', payload: { name: 'add milk' } }).ok).toBe(true);
    await flush();
    expect(seen).toEqual([{ name: 'add milk' }]);
    expect(session.gaps()).toEqual([]);
  });

  it('writes down what a person has done as it came, and runs nothing', async () => {
    const { session, seen } = wiredSession();
    const result = session.fire('add-task', { source: 'user', payload: { name: 'add milk' }, invoke: false });
    expect(result.ok).toBe(true);
    await flush();
    expect(seen).toEqual([]); // invoke:false — the browser already ran the app's own onClick
    expect(firedRows(session)).toMatchObject([{ payload: { name: 'add milk' } }]);
    expect(session.gaps()).toEqual([]);
  });

  it('runs a press of an agent that comes past the list too: only the list looks at the description', async () => {
    const { session, seen } = wiredSession();
    expect(agentPress(session, 'add-task', { payload: { name: 'add milk' } }).ok).toBe(true);
    await flush();
    expect(seen).toEqual([{ name: 'add milk' }]);
  });
});

describe('the app’s own checker is asked for everybody', () => {
  it('zod speaks for itself', () => {
    const { session } = wiredSession();
    const refused = agentPress(session, 'search', { payload: { query: 7 } });
    expect(refused).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', issues: expect.stringContaining('expected string') });
    expect(agentPress(session, 'search', { payload: { query: 'silk' } }).ok).toBe(true);
  });

  it('a parseable validator speaks for itself', () => {
    const { session } = wiredSession();
    expect(agentPress(session, 'rename', { payload: {} })).toMatchObject({
      ok: false,
      reason: 'PAYLOAD_INVALID',
      issues: expect.stringContaining('id is required'),
    });
    expect(agentPress(session, 'rename', { payload: { id: 't1' } }).ok).toBe(true);
  });

  it.each([
    ['a person’s press', {}],
    ['what is only reported', { invoke: false }],
  ])('%s that it turns away is refused, and is a gap row — a drift the app team can triage', (_what, how) => {
    const { session } = wiredSession();
    expect(session.fire('search', { source: 'user', payload: { query: 7 }, ...how })).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(firedRows(session)).toEqual([]);
    expect(session.gaps()).toMatchObject([
      { kind: 'fire-rejected', rejectionReason: 'PAYLOAD_INVALID', affordanceId: 'search', principal: 'user', node: 'list' },
    ]);
  });
});

// ---------------------------------------------------------------------------
// The reported failure, end to end
// ---------------------------------------------------------------------------

describe('the teach loop closes', () => {
  it('guessed key → taught → corrected → performed', async () => {
    const wired = wiredSession();
    const { agent } = agentOf(wired);

    // 1. The agent guesses, the way the reported one did.
    expect(await agent.ask('add-task', { payload: { name: 'add milk' } })).toEqual(TAUGHT);

    // 2. It corrects from the message alone — no new look, no schema round trip.
    //    The app's side receives the shape it declared, and reports the write.
    expect(await agent.ask('add-task', { payload: { value: 'add milk' } })).toMatchObject({ ended: 'done', changes: { taskCount: 1 } });
    expect(wired.seen).toEqual([{ value: 'add milk' }]);

    // One refusal, one fire: the guess never entered the trace.
    expect(firedRows(wired.session)).toMatchObject([{ effectVerified: true, payload: { value: 'add milk' } }]);
  });
});
