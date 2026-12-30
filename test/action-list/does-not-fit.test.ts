/**
 * An input, held against what the app has said of it in plain JSON Schema. An agent hears what does not fit before a person is
 * asked. A person is never held by it: a page often takes more than its description says. With the real FootTrail, as it is
 * the one that judges.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap } from '../../src/index.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A shop with one button, and what its function has got. */
function shop(input: unknown, more: object = {}) {
  const got: unknown[] = [];
  const order = { does: 'Order it', writes: [], input, ...more };
  const session = defineJourneyMap('shop', { pages: { shop: { actions: { order } } } }).createSession({ node: 'shop' });
  session.registerActions('shop', { handlers: { order: (form) => void got.push(form) } });
  const trail = createTrail();
  const list = createActions(trail);
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  return { session, trail, agent, got, ask: (payload: unknown) => agent.ask('shop.order', { payload }) };
}

const LINE = { type: 'object', properties: { item: { type: 'string' } }, required: ['item'] };
const ORDER = { type: 'object', properties: { size: { enum: ['S', 'M'] }, lines: { type: 'array', items: LINE } }, required: ['size'] };

describe.each([
  ['a value that is none of those there are', { size: 'XL' }, '`input.payload.size` has to be "S" or "M".'],
  ['a wrong part deep in a list', { size: 'S', lines: [{ item: 'shirt' }, { item: 7 }] }, '`input.payload.lines[1].item` has to be string.'],
  ['a part that is missing', { lines: [] }, '`input.payload.size` is missing, and has to be "S" or "M".'],
])('%s', (_what, payload, why) => {
  it('an agent hears it before a person is asked, and nothing of it comes to the session', async () => {
    const { agent, session, got } = shop(ORDER, { confirm: true });
    const confirm = vi.fn(() => 'user' as const);
    expect(await agent.turn([{ ask: 'shop.order', input: { payload } }], confirm)).toEqual([{ refused: 'does not fit', why: [why] }]);
    expect([confirm.mock.calls, got, session.gaps()]).toEqual([[], [], []]);
  });

  it('a person does it, and what is only reported is written down', async () => {
    const { session, got } = shop(ORDER, { confirm: true });
    expect(session.fire('shop.order', { source: 'user', payload }).ok).toBe(true);
    await later();
    expect(got).toEqual([payload]);
    expect(session.fire('shop.order', { source: 'user', payload, invoke: false })).toMatchObject({ ok: true, transition: { payload } });
    expect([got.length, session.gaps()]).toEqual([1, []]);
  });
});

it('names the parts, and never a value that was sent', async () => {
  const secret = 'sk-secret-42';
  const parts = { size: { enum: ['S'] }, kind: { const: 'gift' }, euros: { type: 'number' }, lines: { type: 'array', items: LINE } };
  const { ask } = shop({ type: 'object', properties: parts, additionalProperties: false });
  const { why } = await ask({ size: secret, kind: secret, euros: secret, lines: [secret], note: secret });
  expect(why).toHaveLength(5);
  expect(JSON.stringify(why)).not.toContain(secret);
});

it.each([
  ['names that nobody takes', false],
  ['parts that are wrong', { type: 'string' }],
])('stays short, however many there are of %s, and however long they are', async (_what, additionalProperties) => {
  const names = Array.from({ length: 100 }, (_, i) => `${i}${'k'.repeat(10_000)}`);
  const { why } = await shop({ type: 'object', additionalProperties }).ask(Object.fromEntries(names.map((name) => [name, 1])));
  expect(JSON.stringify(why).length).toBeLessThan(500);
});

it('without an input it is as if there were an empty one: what needs nothing runs, and its function gets nothing', async () => {
  const { agent, got } = shop({ type: 'object', properties: { words: { type: 'string' } } });
  for (const none of [undefined, null, {}]) expect(await agent.ask('shop.order', none)).toMatchObject({ ended: 'done' });
  expect(got).toEqual([undefined, undefined, undefined]);
  expect(await shop(ORDER).agent.ask('shop.order')).toEqual({ refused: 'does not fit', why: ['`input.payload.size` is missing, and has to be "S" or "M".'] });
});

it('where the app has a checker of its own, that one alone judges, once, and in its own words', async () => {
  const checker = z.object({ euros: z.coerce.number().max(50, 'No more than 50') });
  const { ask, got, session, trail } = shop(checker);
  const refused: string[] = [];
  trail.subscribe((event) => void (event.type === 'refused' && refused.push(event.refused)));
  expect(await ask({ euros: '5' })).toMatchObject({ ended: 'done' }); // its JSON Schema asks for a number, and it takes this text
  expect(await ask({ euros: '500' })).toMatchObject({ refused: 'by the app', why: [{ reason: 'PAYLOAD_INVALID', issues: expect.stringContaining('No more than 50') }] });
  expect([got, refused, session.gaps().length]).toEqual([[{ euros: '5' }], ['by the app'], 1]);
});

const one = (part: object) => ({ type: 'object', properties: { part } });
const NAMED = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const CLOSED = { ...NAMED, additionalProperties: false };
const has = (words: string) => `\`input.payload.part\` has to be ${words}.`;

it.each<[string, object, unknown, ...string[]]>([
  ['a text for a number', one({ type: 'number' }), { part: '3' }, has('number')],
  ['a broken number for a whole one', one({ type: 'integer' }), { part: 2.5 }, has('integer')],
  ['an object for a list', one({ type: 'array' }), { part: { 0: 'a' } }, has('array')],
  ['a list for an object', one({ type: 'object' }), { part: ['id'] }, has('object')],
  ['a word for a yes or no', one({ type: 'boolean' }), { part: 'true' }, has('boolean')],
  ['nothing for a text', one({ type: 'string' }), { part: null }, has('string')],
  ['a text where there is to be nothing', one({ type: 'null' }), { part: 'someone' }, has('null')],
  ['none of several kinds', one({ type: ['string', 'number'] }), { part: true }, has('string or number')],
  ['a part of a part', one(one({ type: 'object', required: ['city'] })), { part: { part: {} } }, '`input.payload.part.part.city` is missing, and has to be there.'],
  ['a part that holds nothing', NAMED, { name: undefined }, '`input.payload.name` is missing, and has to be string.'],
  ['a part that nobody takes', CLOSED, { name: 'x', a: 1, b: 2 }, '`input.payload` does not take `a`, `b`. It takes `name`.'],
  ['a part that every object has', CLOSED, { name: 'x', toString: 'y' }, '`input.payload` does not take `toString`. It takes `name`.'],
  ['a text for all of it', NAMED, 'add milk', '`input.payload` has to be object.'],
  ['a list for all of it', NAMED, ['add milk'], '`input.payload` has to be object.'],
  ['nothing at all, though it was sent', NAMED, null, '`input.payload` has to be object.'],
  ['a number for a text', { type: 'string' }, 42, '`input.payload` has to be string.'],
  ['all that is wrong, at once', { ...one({ type: 'number' }), required: ['name'] }, { part: 'three' }, '`input.payload.name` is missing, and has to be there.', has('number')],
  ['a wrong part beside one that nobody can judge', { type: 'object', properties: { part: { type: 'number' }, other: { $ref: '#/other' } } }, { part: 'three', other: 7 }, has('number')],
  ['a wrong part beside a pattern', { ...one({ type: 'number' }), patternProperties: { '^x-': {} }, additionalProperties: false }, { part: 'three', 'x-trace': 'abc' }, has('number')],
])('an agent hears of %s', async (_what, input, payload, ...why) => {
  const { ask, got } = shop(input);
  expect(await ask(payload)).toEqual({ refused: 'does not fit', why });
  expect(got).toEqual([]);
});

/** Whoever refuses what the app would take blocks an agent for good. So what cannot be judged is let through. */
it.each<[string, object, unknown]>([
  ['what fits', ORDER, { size: 'M', lines: [{ item: 'shirt' }] }],
  ['a whole number', one({ type: 'integer' }), { part: 2 }],
  ['nothing, where there is to be nothing', one({ type: 'null' }), { part: null }],
  ['one of several kinds', one({ type: ['string', 'number'] }), { part: 7 }],
  ['a part of which the app has not spoken', NAMED, { name: 'x', note: 'more' }],
  ['a part that nobody takes and that holds nothing', CLOSED, { name: 'x', a: undefined }],
  ['any part, where none is described', { type: 'object', properties: {} }, { a: 1 }],
  ['a part for which there is a pattern', { ...CLOSED, patternProperties: { '^x-': {} } }, { name: 'x', 'x-trace': 'abc' }],
  ['a kind that nobody knows', one({ type: 'uuid' }), { part: 7 }],
  ['a form of a text', one({ type: 'string', format: 'email', pattern: '@' }), { part: 'no mail' }],
  ...['$ref', 'anyOf', 'oneOf', 'allOf'].map((word): [string, object, unknown] => [`what stands beside ${word}`, { ...NAMED, [word]: [] }, { other: 7 }]),
])('lets %s through', async (_what, input, payload) => {
  const { ask, got } = shop(input);
  expect(await ask(payload)).toMatchObject({ ended: 'done' });
  expect(got).toEqual([payload]);
});
