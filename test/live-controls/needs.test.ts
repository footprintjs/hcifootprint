import { expect, it } from 'vitest';
import { z } from 'zod';
import { insideOf } from '../../src/action/inside.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';
import { whyNot, type Standing } from '../../src/live-controls/needs.js';

const form = { invocation: 'scalar', inputSchema: z.object({ name: z.string().min(1) }) };

/** What stands in the way of an agent, as the runtime itself answers. */
function why(parts: object, at: object = {}): unknown {
  const runtime = createActionRuntime();
  const inside = insideOf(runtime);
  const definition = defineAction('go', { does: 'Go', invocation: 'inputless', mutate: () => 1, ...parts } as never);
  const { binding } = connectAction(runtime, definition as never, { node: 'n', ...at } as never);
  let standing: Standing;
  try {
    const offer = inside.offerFor('agent', binding);
    standing = typeof offer === 'string' ? { why: offer } : { offer };
  } catch (fault) {
    standing = { fault };
  }
  return whyNot(inside.controls()[0]!.contract, standing);
}

it('nothing stands in the way of what the runtime offers', () => {
  expect([why({}), why(form), why(form, { input: () => ({ name: 'Ann' }) })]).toEqual([false, false, false]);
  expect(why(form, { input: () => ({ name: '' }) })).toBe(false); // the checker of the app says that at the press
});

it('each other case has its own words', () => {
  expect(why({ principal: { mayInvoke: ['human'] } })).toMatch(/does not let an agent/);
  expect(why({ invocation: 'host' })).toMatch(/control itself/);
  expect(why({ ...form, inputSchema: undefined })).toMatch(/not said what it takes/);
  expect(why({}, { coverage: 'semantic' })).toMatch(/nobody press it from here/);
  expect(why({}, { enabled: () => false })).toMatch(/switched off/);
  expect(whyNot({}, { why: 'gone on' })).toMatch(/just changing/);
});

it('the reason of the app goes on as it has said it, and only where the control is switched off', () => {
  const blockedBecause = { says: 'Choose a row first.', clearedBy: 'user' } as const;
  const off = { enabled: () => false };
  expect(why({ guard: { blockedBecause } }, off)).toEqual(blockedBecause);
  expect(why({ guard: { blockedBecause: () => blockedBecause } }, off)).toEqual(blockedBecause);
  expect(why({ guard: { blockedBecause: () => undefined } }, off)).toMatch(/switched off/);
  expect(why({ guard: { blockedBecause } }, { coverage: 'semantic' })).toMatch(/nobody press it from here/);
});

it('when something of the app breaks, nobody can tell', () => {
  const broken = () => {
    throw new Error('the reader broke');
  };
  expect(() => why({}, { enabled: broken })).toThrow(/the reader broke/);
  expect(() => why({}, { busy: broken })).toThrow(/the reader broke/);
});
