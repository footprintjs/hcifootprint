/**
 * WHAT THE SHAPE CHECK LETS PAST — `unjudgedLimits()`.
 *
 * `checkJsonShape` judges keys and simple types, on purpose, and says nothing
 * about the rest. A joined button is connected only when "the rest" is empty, so
 * this list has to be complete: a limit missing from it is one an agent can act
 * past with nobody told. A full validator is the referee here.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { checkJsonShape, unjudgedLimits } from '../src/traverse/payload-shape.js';

const properties: object[] = [
  {}, { type: 'string' }, { type: 'integer', description: 'How many', default: 1 }, { type: 'boolean' }, { type: 'array' }, { type: 'null' },
  { type: 'object' }, { type: 'object', additionalProperties: true }, { type: 'object', additionalProperties: false },
  { type: 'string', enum: ['a'] }, { const: 'a' }, { type: 'string', minLength: 2 }, { type: 'string', pattern: '^b' },
  { type: 'number', maximum: 5 }, { type: ['string', 'null'] }, { anyOf: [{ type: 'string' }, { type: 'null' }] },
  { type: 'array', items: { type: 'string' } }, { type: 'array', maxItems: 1 },
  { type: 'object', required: ['deep'] }, { type: 'object', properties: { deep: { type: 'string' } }, required: ['deep'] },
  { type: 'object', properties: { deep: { type: 'string' } }, additionalProperties: false },
  { type: 'object', properties: { deep: { type: 'object', properties: { deeper: { type: 'string' } } } } },
  { type: 'object', additionalProperties: { type: 'string' } }, { type: 'array', items: {} }, { type: 'object', additionalProperties: {} },
];
const around = [{}, { required: ['it'] }, { additionalProperties: false }, { additionalProperties: { type: 'string' } }, { additionalProperties: {} }, { minProperties: 2 }];
const schemas: object[] = [
  ...around.flatMap((more) => properties.map((it) => ({ type: 'object', properties: { it }, ...more }))),
  { type: 'string' }, { type: 'array', items: { type: 'string' } }, { required: ['it'] }, { enum: ['a'] }, { type: 'object', required: ['it'] },
];
const values: unknown[] = [
  'a', 'b', 'long', 1, 1.5, 9, true, null, [], ['a'], [1, 2], {}, { deep: 'a' }, { deep: 1 }, { other: 1 }, { deep: {} }, { deep: { deeper: 1 } },
];
const payloads: unknown[] = [...values, ...values.flatMap((it) => [{ it }, { it, more: 1 }])];

describe('unjudgedLimits', () => {
  it('is empty only where the shape check refuses all that a full validator does', () => {
    let judged = 0;
    let refused = 0;
    for (const schema of schemas) {
      if (unjudgedLimits(schema).length > 0) continue;
      judged += 1;
      const full = z.fromJSONSchema(schema as never);
      for (const payload of payloads) {
        if (full.safeParse(payload).success) continue;
        refused += 1;
        expect(checkJsonShape(schema, payload).ok, `${JSON.stringify(schema)} let ${JSON.stringify(payload)} past`).toBe(false);
      }
    }
    // The referee was really asked: neither count may quietly become nothing.
    expect(judged).toBeGreaterThan(20);
    expect(refused).toBeGreaterThan(500);
  });

  it('names each limit by its place, and nothing that only describes', () => {
    const limits = (schema: unknown): string[] => unjudgedLimits(schema);
    expect(limits({ type: 'object', properties: { role: { enum: ['viewer'] }, n: { type: 'number', maximum: 5 } }, required: ['role'] })).toEqual([
      'role.enum', 'n.maximum',
    ]);
    expect(limits({ $schema: 'x', title: 'Share', type: 'object', properties: { to: { type: 'string', description: 'Who', examples: ['Ana'] }, any: true } })).toEqual([]);
    expect(limits({ type: 'object', properties: { a: { type: 'object', properties: { b: { type: 'object', properties: { c: {} } } } } } })).toEqual(['a.b.properties']);
    expect(limits({ type: 'object', properties: { never: false }, minProperties: undefined })).toEqual(['never']);
    // "Anything at all" is no limit, in either spelling. zod writes both.
    expect(limits({ type: 'object', properties: { a: { type: 'array', items: {} }, b: { type: 'array', items: true } }, additionalProperties: {} })).toEqual([]);
    expect(limits({ type: 'object', additionalProperties: true })).toEqual([]);
    expect(limits(z.toJSONSchema(z.looseObject({ any: z.array(z.any()) })))).toEqual([]);
    expect(limits({ type: 'object', additionalProperties: { type: 'string' }, properties: { a: { type: 'array', items: { description: 'x', type: 'string' } } } }))
      .toEqual(['additionalProperties', 'a.items']);
    expect(limits({ type: 'object', required: ['to', 1] })).toEqual(['required']);
    // A payload that is not an object is not judged at all, and neither is one under a malformed keyword.
    expect(limits({ type: 'string' })).toEqual(['type']);
    expect(limits({ required: ['to'] })).toEqual(['required']);
    expect(limits({ type: 'object', required: 'to', properties: [] })).toEqual(['required', 'properties']);
    // Not a schema in words at all: refused elsewhere, and nothing to name here.
    expect(limits(undefined)).toEqual([]);
  });

  it('sending nothing is not a wrong payload where nothing is required, which the guide says', () => {
    const schema = { type: 'object', properties: { word: { type: 'string' } } };
    expect([unjudgedLimits(schema), checkJsonShape(schema, undefined).ok]).toEqual([[], true]);
    expect(checkJsonShape({ ...schema, required: ['word'] }, undefined).ok).toBe(false);
  });

  it('reports a keyword it has never heard of', () => {
    expect(unjudgedLimits({ type: 'object', 'x-most': 3 })).toEqual(['x-most']);
  });
});
