/** Who speaks for an action that the map does not have, and what a very row says of it. The helper alone, without a session. */
import { expect, it, vi } from 'vitest';
import type { Affordance } from '../src/index.js';
import { SaidByParts } from '../src/traverse/said-by-parts.js';

const action = (description: string) => ({ id: 'save', description }) as Affordance;
const part = (name: string, row?: string) => ({ owner: Symbol(name), row });

function open() {
  const broke = vi.fn();
  const parts = new SaidByParts(broke);
  return { parts, broke, speaks: () => parts.served.get('save')?.description };
}

it('the newest declaration speaks, and the one before it when that has left', () => {
  const { parts, speaks } = open();
  const [first, second] = [part('first'), part('second')];
  expect(speaks()).toBeUndefined();
  parts.declare(action('Save it'), first);
  parts.declare(action('Save it here'), second);
  expect(speaks()).toBe('Save it here');
  expect(parts.leave(second.owner, ['save'])).toBe(true);
  expect(speaks()).toBe('Save it');
  expect(parts.leave(first.owner, ['save'])).toBe(true);
  expect(parts.served.size).toBe(0);
});

it('who waits is asked for a declaration only when nobody has one, and the newest of them first', () => {
  const { parts, speaks } = open();
  const [first, second, third] = [part('first', 'A'), part('second', 'B'), part('third', 'C')];
  const [ofSecond, ofThird] = [vi.fn(() => action('B')), vi.fn(() => action('C'))];
  parts.declare(action('A'), first);
  parts.wait('save', second, 'B', ofSecond);
  parts.wait('save', third, 'C', ofThird);
  expect([speaks(), ofSecond.mock.calls.length, ofThird.mock.calls.length]).toEqual(['A', 0, 0]);
  parts.leave(first.owner, ['save']);
  expect([speaks(), ofSecond.mock.calls.length, ofThird.mock.calls.length]).toEqual(['C', 0, 1]);
  parts.leave(third.owner, ['save']);
  expect([speaks(), ofThird.mock.calls.length]).toEqual(['B', 1]);
});

it('it is made once: who has spoken before says just the same when its turn comes again', () => {
  const { parts, speaks } = open();
  const [first, second, third] = [part('first', 'A'), part('second', 'B'), part('third')];
  const ofSecond = vi.fn(() => action('B'));
  parts.declare(action('A'), first);
  parts.wait('save', second, 'B', ofSecond);
  parts.leave(first.owner, ['save']);
  const made = parts.served.get('save');
  parts.declare(action('for all'), third);
  expect(speaks()).toBe('for all');
  parts.leave(third.owner, ['save']);
  expect(parts.served.get('save')).toBe(made);
  expect(ofSecond).toHaveBeenCalledTimes(1);
});

it('nothing has changed when one goes who does not speak, or who has never said anything of it', () => {
  const { parts, speaks } = open();
  const [first, second, third] = [part('first', 'A'), part('second', 'B'), part('third', 'C')];
  parts.declare(action('A'), first);
  parts.wait('save', second, 'B', () => action('B'));
  parts.wait('save', third, 'C', () => action('C'));
  expect(parts.leave(third.owner, ['save'])).toBe(false);
  expect(parts.leave(part('stranger').owner, ['save', 'never-heard-of'])).toBe(false);
  expect(speaks()).toBe('A');
  expect(parts.leave(second.owner, ['save'])).toBe(false);
  parts.leave(first.owner, ['save']);
  expect(speaks()).toBeUndefined(); // who has gone does not speak later
});

it('a part leaves only what it is told to leave', () => {
  const { parts } = open();
  const both = part('both');
  parts.declare(action('Save it'), both);
  parts.declare({ ...action('Send it'), id: 'send' }, both);
  parts.leave(both.owner, ['send']);
  expect([...parts.served.keys()]).toEqual(['save']);
});

it('whose words are no declaration is passed over, and told each time', () => {
  const { parts, speaks, broke } = open();
  const no = new Error('no declaration');
  const [first, second, third] = [part('first', 'A'), part('second', 'B'), part('third', 'C')];
  parts.declare(action('A'), first);
  parts.wait('save', second, 'B', () => action('B'));
  parts.wait('save', third, 'C', () => { throw no; });
  parts.leave(first.owner, ['save']);
  expect(speaks()).toBe('B');
  expect(broke.mock.calls).toEqual([['save', no]]);
  expect(parts.leave(second.owner, ['save'])).toBe(true);
  expect(speaks()).toBeUndefined();
  expect(parts.wordsOf('save', 'C')).toBe('C'); // it is still there, and has still said that
});

it('a row reads as its own newest words, or else as what is said for all rows, and never as another row', () => {
  const { parts } = open();
  const again = part('again', 'A');
  parts.declare(action('Drop A'), part('first', 'A'));
  parts.wait('save', part('second', 'B'), 'Drop B', () => action('Drop B'));
  expect(['A', 'B', 'C', undefined].map((row) => parts.wordsOf('save', row))).toEqual(['Drop A', 'Drop B', undefined, undefined]);
  parts.wait('save', again, 'Drop A for good', () => action('Drop A for good'));
  parts.wait('save', part('all'), 'Drop this row', () => action('Drop this row'));
  expect(['A', 'B', 'C', undefined].map((row) => parts.wordsOf('save', row))).toEqual(['Drop A for good', 'Drop B', 'Drop this row', 'Drop this row']);
  parts.leave(again.owner, ['save']);
  expect(parts.wordsOf('save', 'A')).toBe('Drop A');
  expect(parts.wordsOf('never-heard-of', 'A')).toBeUndefined();
  expect([parts.knows('save', 'A'), parts.knows('save', 'C'), parts.knows('never-heard-of', 'A')]).toEqual([true, false, false]);
});
