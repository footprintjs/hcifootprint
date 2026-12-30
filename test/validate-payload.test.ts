/**
 * THE COPY A PERSON SAYS YES TO. What stands in the question is what has to run. That is worth nothing when both are THE
 * SAME OBJECT: a caller that keeps its reference can change the input after the yes. So `tidied` gives a copy that nobody
 * else holds, or nothing.
 *
 * MUTATION PROOFS (each one run):
 *  - hand on the value instead of the copy → 2 red.
 *  - copy only the first level → 2 red.
 *  - fall back to the value where it cannot be copied → 1 red.
 */
import { describe, expect, it } from 'vitest';
import { tidied } from '../src/traverse/validate-payload.js';

const copyOf = (value: unknown) => tidied(undefined, value);

describe('the copy', () => {
  it('is equal to what it was made from, and a later change reaches neither it nor what is nested in it', () => {
    const value = { total: 10, items: [{ sku: 'a' }] };
    const copy = copyOf(value);
    value.total = 999_999;
    value.items[0].sku = 'z';
    expect(copy).toEqual({ payload: { total: 10, items: [{ sku: 'a' }] } });
  });

  it('nothing stays nothing — the click-only control, not a failure', () => {
    expect(copyOf(undefined)).toEqual({ payload: undefined });
  });

  it('a cycle is copied, not refused', () => {
    const cyclic: Record<string, unknown> = { total: 10 };
    cyclic['self'] = cyclic;
    const copy = copyOf(cyclic)?.payload as typeof cyclic;
    expect(copy).not.toBe(cyclic);
    expect(copy['self']).toBe(copy);
  });
});

it('there is none of a value that cannot be copied, and it never throws', () => {
  // A proxy over a plain object reads like the object, and is somebody else's to change.
  const live = new Proxy({ total: 10 }, {});
  for (const value of [live, { order: live }, () => 1, Symbol('x'), { fn: () => 1 }]) expect(copyOf(value)).toBeUndefined();
});
