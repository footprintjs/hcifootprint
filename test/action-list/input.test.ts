import { expect, it } from 'vitest';
import { z } from 'zod';
import { flawOf, pressInputOf, shapeOf } from '../../src/action-list/input.js';
import type { Affordance } from '../../src/index.js';

const action = (more: Partial<Affordance> = {}) => ({ id: 'pay', description: 'Pay', ...more }) as Affordance;

it('only the known parts go on', () => {
  expect(pressInputOf({ payload: 5, instance: 'A', source: 'user', invoke: false, askId: 'x' })).toEqual({ payload: 5, instance: 'A' });
  for (const none of [undefined, null, 'text', 5]) expect(pressInputOf(none)).toEqual({});
});

it('goes on with nothing that it has not looked at: what an input has only inherited, nobody has handed over', () => {
  const copied = Object.assign({}, JSON.parse('{ "payload": 5, "__proto__": { "instance": "A" } }')) as object;
  expect([flawOf(copied, false), pressInputOf(copied)]).toEqual([false, { payload: 5 }]);
});

it('says what is wrong with the form', () => {
  for (const right of [undefined, null, {}, { payload: 5 }, { payload: 5, instance: 'A' }]) expect(flawOf(right, true)).toBe(false);
  for (const wrong of ['text', 5, [1], { euros: 5 }, { payload: 5, source: 'user' }]) expect(flawOf(wrong, true)).toMatch(/payload and instance/);
  expect([flawOf({ payload: 5 }, false), flawOf({ payload: 5, instance: 'A' }, false)]).toEqual([false, expect.stringContaining('nothing but payload.')]);
  expect(flawOf({ payload: 5, instance: undefined }, false)).toBe(false); // an app hands both on, whatever a model has given
  for (const euros of [0, '', false, null]) expect(flawOf({ euros }, false)).toMatch(/payload/); // empty is not the same as not there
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
