import { expect, it } from 'vitest';
import { z } from 'zod';
import { misfitsIn, pressInputOf, shapeOf } from '../../src/action-list/input.js';
import type { Affordance } from '../../src/index.js';

const action = (more: Partial<Affordance> = {}) => ({ id: 'pay', description: 'Pay', ...more }) as Affordance;

it('only the known parts go on', () => {
  expect(pressInputOf({ payload: 5, instance: 'A', source: 'user', invoke: false, askId: 'x' })).toEqual({ payload: 5, instance: 'A' });
  for (const none of [undefined, null, 'text', 5]) expect(pressInputOf(none)).toEqual({});
});

it('goes on with nothing that it has not looked at: what an input has only inherited, nobody has handed over', () => {
  const copied = Object.assign({}, JSON.parse('{ "payload": 5, "__proto__": { "instance": "A" } }')) as object;
  expect([misfitsIn(copied, action(), false), pressInputOf(copied)]).toEqual([[], { payload: 5 }]);
});

it('says what is wrong with the form', () => {
  for (const right of [undefined, null, {}, { payload: 5 }, { payload: 5, instance: 'A' }]) expect(misfitsIn(right, action(), true)).toEqual([]);
  for (const wrong of ['text', 5, [1]]) expect(misfitsIn(wrong, action(), true)).toEqual(['`input` has to be object.']);
  expect(misfitsIn({ euros: 5 }, action(), true)).toEqual(['`input` does not take `euros`. It takes `payload`, `instance`.']);
  expect(misfitsIn({ payload: 5, source: 'user' }, action(), true)).toEqual(['`input` does not take `source`. It takes `payload`, `instance`.']);
  expect(misfitsIn({ payload: 5, instance: 'A' }, action(), false)).toEqual(['`input` does not take `instance`. It takes `payload`.']);
  expect(misfitsIn({ payload: 5, instance: undefined }, action(), false)).toEqual([]); // an app hands both on, whatever a model has given
  for (const euros of [0, '', false, null]) expect(misfitsIn({ euros }, action(), false)).toHaveLength(1); // empty is not the same as not there
});

it('holds what the action itself takes against its JSON Schema, by the names that the agent has sent', () => {
  const refund = action({ schema: { type: 'object', properties: { euros: { type: 'number' } }, required: ['euros'] } });
  expect(misfitsIn({ payload: { euros: 5 } }, refund, false)).toEqual([]);
  expect(misfitsIn({ payload: { euros: 'ten' } }, refund, false)).toEqual(['`input.payload.euros` has to be number.']);
  expect(misfitsIn({ euros: 5 }, refund, false)).toEqual(['`input` does not take `euros`. It takes `payload`.', '`input.payload.euros` is missing, and has to be number.']);
});

it('takes a payload that is not there for an empty one, so only what the action itself requires can be missing', () => {
  const [search, open] = [{}, { required: ['id'] }].map((more) => action({ schema: { type: 'object', properties: { id: { type: 'string' } }, ...more } }));
  for (const none of [undefined, null, {}, { payload: undefined }, { instance: 'A' }]) {
    expect(misfitsIn(none, search, true)).toEqual([]);
    expect(misfitsIn(none, open, true)).toEqual(['`input.payload.id` is missing, and has to be string.']);
  }
  expect(misfitsIn(undefined, action({ schema: { type: 'string' } }), false)).toEqual(['`input.payload` has to be string.']);
});

it('leaves to the session what only the session can say: which rows there are, that an action takes nothing, and what the checker of the app says', () => {
  expect(misfitsIn({ payload: 5 }, action(), true)).toEqual([]); // no row is named
  expect(misfitsIn({ instance: 17 }, action(), true)).toEqual([]); // the session says which names there are
  expect(misfitsIn({ payload: 5 }, action({ noInput: true }), false)).toEqual([]);
  const itsOwn = { type: 'object', properties: { euros: { type: 'number' } }, parse: (given: unknown) => given };
  for (const schema of [z.object({ euros: z.coerce.number() }), itsOwn]) expect(misfitsIn({ payload: { euros: '5' } }, action({ schema }), false)).toEqual([]);
});

it('tells a model the form', () => {
  expect(shapeOf(action(), false)).toEqual({ type: 'object', additionalProperties: false, properties: { payload: {} } });
  expect(shapeOf(action({ schema: z.object({ id: z.string() }) }), true)).toMatchObject({
    properties: { payload: { type: 'object', properties: { id: { type: 'string' } } }, instance: { type: 'string' } },
    required: ['payload', 'instance'],
  });
});

it('says it in a sentence where the app has not said a shape, and nothing where an action takes none', () => {
  const inWords = shapeOf(action({ schema: { parse: (given: unknown) => given } }), false);
  expect(inWords).toMatchObject({ properties: { payload: { description: expect.stringContaining('validated') } }, required: ['payload'] });
  expect(shapeOf(action({ noInput: true }), false)).toEqual({ type: 'object', additionalProperties: false, properties: {} });
  expect(shapeOf(action({ noInput: true }), true)).toMatchObject({ properties: { instance: { type: 'string' } }, required: ['instance'] });
});

it('an input that can be left out is not asked for', () => {
  const older = (typeName: string) => ({ parse: (given: unknown) => given, _def: { typeName } }); // as Zod 3 has it
  for (const schema of [z.object({ id: z.string() }).optional(), z.string().default('A'), older('ZodOptional'), older('ZodDefault')])
    expect(shapeOf(action({ schema }), false)).not.toHaveProperty('required');
  expect(shapeOf(action({ schema: older('ZodString') }), false)).toHaveProperty('required', ['payload']);
});
