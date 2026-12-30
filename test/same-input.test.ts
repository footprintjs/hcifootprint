/**
 * IS IT THE SAME INPUT AGAIN? A text for each input, which single flight and
 * `once` compare. Two directions matter and they pull against each other:
 *
 *  - ONE TAKEN FOR TWO is the second payment. So what this module cannot write
 *    down faithfully has no text at all, and whoever compares takes that for the
 *    same input.
 *  - TWO TAKEN FOR ONE is the cost: a press that waits, or is refused as a
 *    repeat, for nothing.
 *
 * MUTATION PROOFS (each one run):
 *  - Render what cannot be judged as `{}` → 4 red.
 *  - Drop the key sorting → 2 red.
 *  - Drop the undefined-key skip → 1 red.
 */
import { describe, expect, it } from 'vitest';
import { renderInput } from '../src/traverse/same-input.js';

const same = (a: unknown, b: unknown): void => {
  expect(renderInput(a)).toBeDefined();
  expect(renderInput(b)).toBe(renderInput(a));
};
const different = (a: unknown, b: unknown): void => {
  expect(renderInput(a)).toBeDefined();
  expect(renderInput(b)).toBeDefined();
  expect(renderInput(b)).not.toBe(renderInput(a));
};
const cannotJudge = (...inputs: unknown[]): void => {
  for (const input of inputs) expect(renderInput(input)).toBeUndefined();
};

describe('the same input, whatever shape it arrives in', () => {
  it('key order is not a difference — the input is the input', () => {
    same({ a: 1, b: 2 }, { b: 2, a: 1 });
    same({ x: { p: 1, q: 2 } }, { x: { q: 2, p: 1 } });
  });

  it('compares nested structures by value', () => {
    same({ items: [{ id: 'a' }, { id: 'b' }] }, { items: [{ id: 'a' }, { id: 'b' }] });
    different({ items: [{ id: 'a' }] }, { items: [{ id: 'b' }] });
  });

  it('array ORDER is a difference (a list is not a set)', () => {
    different([1, 2], [2, 1]);
  });

  it('primitives compare by value and never across types', () => {
    different('1', 1);
    different(null, undefined);
    different(false, 0);
    same(undefined, undefined);
  });

  it('an undefined-valued key is dropped, as everywhere in this library', () => {
    // Else the same payment passes as another one, by naming a key and leaving it empty.
    same({ productId: 'd-1', note: undefined }, { productId: 'd-1' });
  });

  it('a repeated reference in two sibling slots is sharing, not a cycle', () => {
    const shared = { id: 'x' };
    same({ a: shared, b: shared }, { a: { id: 'x' }, b: { id: 'x' } });
  });
});

describe('what it refuses to judge — every class, and each one has no text rather than a guess', () => {
  it('a Map and a Set: JSON renders both as {}, so two different ones would look equal', () => {
    cannotJudge({ m: new Map([['a', 1]]) }, { s: new Set([1]) });
  });

  it('a Date', () => {
    cannotJudge({ when: new Date(0) });
  });

  it('a class instance — a non-plain prototype is not plain data', () => {
    class Money {
      constructor(readonly cents: number) {}
    }
    cannotJudge({ total: new Money(100) });
  });

  it('a BigInt, a symbol and a function', () => {
    cannotJudge({ n: 1n }, { s: Symbol('x') }, { f: () => 1 });
  });

  it('NaN and Infinity — JSON writes both as null, which would make NaN equal null', () => {
    cannotJudge({ n: Number.NaN }, { n: Number.POSITIVE_INFINITY });
  });

  it('a circular reference is DETECTED, not followed — no hang inside fire()', () => {
    const loop: Record<string, unknown> = { name: 'a' };
    loop['self'] = loop;
    cannotJudge(loop);
  });

  it('past the caps: a text that is cut would say nothing of what came after the cut', () => {
    cannotJudge({ a: { b: { c: { d: { e: 1 } } } } }); // deeper than four levels
    cannotJudge(Array.from({ length: 31 }, (_, i) => i));
    cannotJudge(Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, i])));
    // Two different strings with the same first 200 characters.
    const prefix = 'x'.repeat(200);
    cannotJudge(`${prefix}pay Bob`, `${prefix}pay Eve`);
  });

  it('and stays inside the caps for values that fit', () => {
    same({ a: { b: { c: { d: 1 } } } }, { a: { b: { c: { d: 1 } } } });
    same('x'.repeat(200), 'x'.repeat(200));
    same(Array.from({ length: 30 }, (_, i) => i), Array.from({ length: 30 }, (_, i) => i));
    const wide = () => Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i]));
    same(wide(), wide());
  });
});

describe('every ordinary value has a text, and the comparison is total', () => {
  // A value it silently declined to render would turn away a press as a repeat
  // for no reason that anybody could see. These are the ordinary arms.
  it('both booleans are real values, and they are not each other', () => {
    same(true, true);
    same(false, false);
    different(true, false);
    // …and not confused with the strings that spell them.
    different(true, 'true');
  });

  it('key order inside a nested object is not a difference either', () => {
    same({ b: 1, a: 2 }, { a: 2, b: 1 });
    same({ z: { b: 1, a: 2 } }, { z: { a: 2, b: 1 } });
    different({ z: { a: 1, b: 2 } }, { z: { a: 2, b: 1 } });
  });

  it('a field that throws when it is read cannot be judged, and throws no further', () => {
    const gone = Proxy.revocable({}, {});
    gone.revoke();
    cannotJudge({ get text() { throw new Error('gone'); } }, gone.proxy, [gone.proxy]);
  });

  it('CANNOT-JUDGE IS INFECTIOUS: one item without a text leaves the whole input without one', () => {
    cannotJudge([1, () => 1], [1, 2n], { items: [1, new Map()] });
  });
});
