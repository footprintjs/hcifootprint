/**
 * App code can throw something that has no words, not even for `String()`. Wherever the library tells of it, it finds
 * some and goes on. One row for each place.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph, contextful } from '../src/index.js';
import type { NavigationGraphDef } from '../src/index.js';
import { FakeAnchor, humanClick } from './contextful-fixture.js';

const WORDS = '[object Object]';
const fail = (): never => {
  throw Object.create(null);
};
const later = () => new Promise((resolve) => setImmediate(resolve));

/** A page with a button and a list. Gives back the session, and all that the log was told. */
function page({ action = {}, list = {}, sources = [] as object[] } = {}) {
  const told: string[] = [];
  const row = { repeats: true, actions: { open: { does: 'Opens a row' } }, ...list };
  const map = { sources, pages: { desk: { actions: { save: { does: 'Saves', ...action } }, areas: { row } } } };
  const session = buildNavigationGraph('shop', map as unknown as NavigationGraphDef).createSession({ node: 'desk', state: {}, onWarn: (message) => void told.push(message) });
  const press = (options: object = {}) => session.fire('desk.save', { source: 'user', ...options });
  return { session, told, press };
}

const inTheLog: Record<string, () => string[] | Promise<string[]>> = {
  'a function': async () => {
    const { session, told, press } = page();
    session.registerActions('desk', { handlers: { save: fail } });
    press();
    await later();
    return told;
  },
  'a function that hands it back as its error': async () => {
    const { session, told, press } = page();
    session.registerActions('desk', { handlers: { save: () => ({ ok: false, error: Object.create(null) }) } });
    press();
    await later();
    return told;
  },
  'a verify': async () => {
    const { session, told, press } = page({ action: { verify: fail } });
    session.registerActions('desk', { handlers: { save: () => {} } });
    press();
    await later();
    return told;
  },
  'a blockedBecause': () => {
    const { session, told } = page();
    session.registerActions('desk', { actions: { send: { does: 'Sends', handler: () => {}, blockedBecause: fail } } }).setEnabled('send', false);
    session.available();
    return told;
  },
  'a holds': () => {
    const { session, told } = page();
    session.registerActions('desk', { handlers: { save: () => {} }, holds: { save: fail } });
    session.available();
    return told;
  },
  'the instances of a list': () => {
    const { session, told } = page({ list: { instances: fail } });
    session.available();
    return told;
  },
  'a source that is taken off': () => {
    const { session, told } = page({ sources: [{ kind: 'live', attach: () => fail }] });
    session.detachSources();
    return told;
  },
  'an onStimulus': async () => {
    const { session, told } = page();
    const anchor = new FakeAnchor();
    session.registerActions('desk', { handlers: { save: contextful(() => {}, { watch: true, anchor, onStimulus: fail }) } });
    humanClick(anchor);
    await later();
    return told;
  },
};

const inTheAnswer: Record<string, () => string | undefined> = {
  'the safeParse of an input': () => (page({ action: { input: { safeParse: fail } } }).press({ payload: 1 }) as { issues?: string }).issues,
  'the parse of an input': () => (page({ action: { input: { parse: fail } } }).press({ payload: 1 }) as { issues?: string }).issues,
  'a part of a report that cannot be copied': () => {
    const report = { cart: { get rows() { return fail(); } } };
    return (page().session.updateState(report) as { issues?: string }).issues;
  },
};

describe('something without words that is thrown by', () => {
  it.each(Object.entries(inTheLog))('%s is told in the log', async (_, told) => {
    expect((await told()).join('\n')).toContain(WORDS);
  });

  it.each(Object.entries(inTheAnswer))('%s is told in the answer', (_, answer) => {
    expect(answer()).toContain(WORDS);
  });
});
