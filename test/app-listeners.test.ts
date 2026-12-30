/**
 * What the app's own listeners and its log throw stops nothing: no press, no report, and none of the other listeners.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineJourneyMap } from '../src/index.js';
import type { SessionOptions } from '../src/index.js';
import { safeSink, tellListeners } from '../src/traverse/app-listeners.js';
import { agentPress } from './agent-press.js';

const later = () => new Promise((resolve) => setImmediate(resolve));
/** Not even `String()` can turn these into words. */
const gone = Proxy.revocable({}, {});
gone.revoke();
const withoutWords = {
  'an object without a prototype': Object.create(null),
  'one whose words throw as well': { toString: () => { throw new Error('no words either'); } },
  'a proxy that is gone': gone.proxy,
};
const kinds = Object.keys(withoutWords) as (keyof typeof withoutWords)[];

/** Errors that nobody has caught reach the app here, as they do in a browser. */
const unheard: unknown[] = [];
const hear = (error: unknown) => void unheard.push(error);
let others: NodeJS.UnhandledRejectionListener[];
beforeEach(() => {
  unheard.length = 0;
  others = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection').on('unhandledRejection', hear);
});
afterEach(() => {
  process.removeAllListeners('unhandledRejection');
  for (const other of others) process.on('unhandledRejection', other);
});

describe('tellListeners', () => {
  it('tells every listener, and what one throws is a warning', () => {
    const heard: string[] = [], warned: string[] = [];
    const listeners = [() => { throw new Error('mine'); }, (word: string) => heard.push(word)];
    tellListeners(listeners, () => 'news', "'state'", (message) => warned.push(message));
    expect(heard).toEqual(['news']);
    expect(warned).toEqual(["hcifootprint: 'state' listener threw: Error: mine"]);
  });

  it('makes what it hands on anew for each of them', () => {
    const got: object[] = [];
    const keep = (row: object) => got.push(row);
    tellListeners([keep, keep], () => ({ row: 1 }), 'gap', () => {});
    expect(got).toEqual([{ row: 1 }, { row: 1 }]);
    expect(got[0]).not.toBe(got[1]);
  });

  it('has nothing to do where nobody listens', () => {
    const payload = vi.fn();
    tellListeners(undefined, payload, 'gap', () => {});
    expect(payload).not.toHaveBeenCalled();
  });

  it.each(kinds)('finds words for something that has none: %s', (kind) => {
    const warned: string[] = [];
    tellListeners([() => { throw withoutWords[kind]; }], () => 0, 'gap', (message) => warned.push(message));
    expect(warned).toEqual([expect.stringContaining('gap listener threw: ')]);
  });
});

describe('safeSink', () => {
  it('hands every message on, and what the log throws goes to the app as an error of its own', async () => {
    const heard: string[] = [];
    const broken = new Error('the log is full');
    const warn = safeSink((message) => { heard.push(message); throw broken; });
    expect(() => warn('one')).not.toThrow();
    warn('two');
    await later();
    expect(heard).toEqual(['one', 'two']);
    expect(unheard).toEqual([broken, broken]);
  });
});

describe('a press', () => {
  const open = (options: Partial<SessionOptions> = {}) => {
    const done: string[] = [];
    const session = defineJourneyMap('shop', {
      pages: { desk: { actions: { save: { does: 'Saves', goTo: 'done' } } }, done: {} },
    }).createSession({ node: 'desk', state: {}, onWarn: () => {}, ...options });
    session.registerActions('desk', { handlers: { save: () => void done.push('saved') } });
    return { session, done };
  };

  it.each(kinds)('of a person does its work, also when every listener throws %s', async (kind) => {
    const { session, done } = open();
    for (const event of ['transition', 'state', 'structure', 'gap'] as const)
      session.on(event, () => { throw withoutWords[kind]; });
    session.whenPageChanges(() => { throw withoutWords[kind]; });
    const pressed = session.fire('desk.save', { source: 'user' });
    expect(pressed.ok).toBe(true);
    await later();
    expect(done).toEqual(['saved']);
    expect(session.node).toBe('done');
    expect(unheard).toEqual([]);
  });

  it('of a person does its work, also when the log throws while it tells of a broken listener', async () => {
    const { session, done } = open({ onWarn: () => { throw new Error('the log is full'); } });
    session.on('transition', () => { throw new Error('mine'); });
    expect(session.fire('desk.save', { source: 'user' }).ok).toBe(true);
    await later();
    expect(done).toEqual(['saved']);
    expect(unheard.map(String)).toContain('Error: the log is full');
  });

  it('that is refused is still written down, with a broken listener for gaps', () => {
    const { session } = open();
    session.on('gap', () => { throw withoutWords['a proxy that is gone']; });
    expect(agentPress(session, 'desk.nothing').ok).toBe(false);
    expect(session.gaps().at(-1)).toMatchObject({ kind: 'fire-rejected' });
  });

  it('comes to rest, also when its verify throws something without words', async () => {
    const session = defineJourneyMap('shop', {
      pages: { desk: { actions: { save: { does: 'Saves', verify: () => { throw withoutWords['a proxy that is gone']; } } } } },
    }).createSession({ node: 'desk', state: {}, onWarn: () => {} });
    session.registerActions('desk', { handlers: { save: () => {} } });
    const pressed = session.fire('desk.save', { source: 'user' });
    expect(await (pressed as { whenSettled: Promise<object> }).whenSettled).toMatchObject({ effectStatus: 'performed', verifyHeld: 'unevaluable' });
  });
});
