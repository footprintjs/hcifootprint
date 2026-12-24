/** Layer test: one key, several owners. The rule every claim in the library is kept by. */
import { describe, expect, it } from 'vitest';
import { OwnerStacks } from '../src/registry/owner-stacks.js';

describe('one key, several owners', () => {
  it('the newest claim serves, and the one below it serves again', () => {
    const claims = new OwnerStacks<string, number>();
    claims.claim('save', 'page', 1);
    claims.claim('save', 'dialog', 2);
    expect(claims.top('save')).toBe(2);
    expect(claims.of('save', 'page')).toBe(1);
    expect(claims.release('dialog')).toEqual(['save']);
    expect(claims.top('save')).toBe(1);
  });

  it('claiming again replaces the first claim, so one release takes back everything', () => {
    const claims = new OwnerStacks<string, number>();
    claims.claim('save', 'page', 1);
    claims.claim('save', 'dialog', 2);
    claims.claim('save', 'page', 3);
    expect([claims.top('save'), claims.of('save', 'page')]).toEqual([3, 3]);
    claims.release('page');
    expect(claims.top('save')).toBe(2);
    expect(claims.of('save', 'page')).toBeUndefined();
  });

  it('one release takes back every key of its owner, once', () => {
    const claims = new OwnerStacks<string, number>();
    claims.claim('save', 'page', 1);
    claims.claim('open', 'page', 2);
    claims.claim('open', 'dialog', 3);
    expect(claims.release('page')).toEqual(['save', 'open']);
    expect([claims.keys(), claims.top('open')]).toEqual([['open'], 3]);
    expect(claims.release('page')).toEqual([]);
  });

  it('a key nobody claims is not there', () => {
    const claims = new OwnerStacks<string, number>();
    claims.claim('save', 'page', 1);
    expect([claims.has('save'), claims.size, claims.keys()]).toEqual([true, 1, ['save']]);
    expect(claims.release('dialog')).toEqual([]);
    claims.release('page');
    expect([claims.has('save'), claims.size, claims.keys(), claims.top('save')]).toEqual([false, 0, [], undefined]);
  });
});
