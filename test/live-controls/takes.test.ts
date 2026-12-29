import { expect, it } from 'vitest';
import { z } from 'zod';
import { ActionInputValidationError } from '../../src/action/input-validation.js';
import type { ActionOffer } from '../../src/index.js';
import { asItRuns, flawOf, shapeOf } from '../../src/live-controls/takes.js';
import type { Control } from '../../src/live-controls/types.js';

it('a model gets the shape of the input', () => {
  expect(shapeOf(z.object({ name: z.string() }))).toMatchObject({ type: 'object', properties: { name: { type: 'string' } }, required: ['name'] });
  const schema = { type: 'object', properties: { a: { type: 'number' } } };
  expect(shapeOf(schema)).toEqual(schema);
});

it('of a check that only the app can read, it hears that there is one', () => {
  expect(shapeOf({ safeParse: () => ({ success: true }) })).toEqual({ description: expect.stringContaining('validated') });
});

const control = { binding: 'the binding' } as unknown as Control;
/** The runtime's own check, with this answer of the app's checker. */
const fails = (issues: unknown) => new ActionInputValidationError({} as never, {} as never, 'caller', issues);
const flaw = (inputMode: string | undefined, input: unknown, error?: Error) => {
  const inside = {
    validate(binding: unknown, got: unknown) {
      if (got !== 'fits') throw error ?? fails(`${String(binding)} does not take ${String(got)}`);
    },
  };
  return flawOf(inside, control, inputMode ? ({ inputMode } as ActionOffer) : undefined, input);
};
const said = (issues: unknown) => flaw('open', 'another', fails(issues));

it('an open input is checked as the runtime checks it', () => {
  expect(flaw('open', 'fits')).toBe(false);
  expect(flaw('open', 'another')).toBe('the binding does not take another');
});

it('an agent hears what the checker of the app says, however that speaks', () => {
  const { error } = z.object({ column: z.enum(['price', 'name']) }).safeParse({ column: 'size' });
  expect(said(error)).toMatch(/column[^]*price/);
  expect(said({ code: 7 })).toBe('{"code":7}');
  expect(said(['`a` is missing.', '`b` has to be a number.'])).toBe('`a` is missing. `b` has to be a number.');
  expect(said(['`a` is missing.', { path: ['b'] }])).toBe('["`a` is missing.",{"path":["b"]}]');
  for (const nothing of [undefined, '', [], { message: '' }]) expect(said(nothing)).toBe('It does not fit, and nobody has said why.');
});

it('when the check itself breaks, nobody can tell', () => {
  expect(() => flaw('open', 'another', new Error('It has gone'))).toThrow('It has gone');
});

it('where nothing is taken, only an empty something passes', () => {
  for (const input of [undefined, null, '', {}, []]) expect([flaw('none', input), flaw('bound', input), flaw(undefined, input)]).toEqual([false, false, false]);
  for (const input of [0, false, 'a', { a: undefined }, [1]]) expect(flaw('none', input)).toBe('It takes nothing from you.');
});

it('a checker that writes into what it gets has a copy, and what it makes of it is what the function would get', () => {
  const input = { euros: 5 };
  const validate = (_: unknown, got: unknown) => void ((got as typeof input).euros *= 100);
  expect(flawOf({ validate }, control, { inputMode: 'open' } as ActionOffer, input)).toBe(false);
  expect([asItRuns({ validate }, control, input), input]).toEqual([{ euros: 500 }, { euros: 5 }]);
});
