import { expect, it } from 'vitest';
import { isSame, standsIn } from '../../src/live-controls/own-input.js';

const same = (one: unknown, other: unknown) =>
  isSame(
    standsIn(() => one),
    standsIn(() => other),
  );
const photo = () => new File(['…'], 'photo.png');

function formData(name: string): FormData {
  const form = new FormData();
  form.set('name', name);
  return form;
}

it('the same stands in it, however often it is read', () => {
  const file = photo();
  const read = () => ({ name: 'Ann', tags: new Set(['a']), sizes: new Map([['s', { file }]]), at: new Date(0), none: undefined, n: 1n, euros: NaN, limit: Infinity, file });
  expect(isSame(standsIn(read), standsIn(read))).toBe(true);
  expect(same(formData('Ann'), formData('Ann'))).toBe(true);
  expect(same(undefined, undefined)).toBe(true);
});

it('another word, another choice or another file is something else', () => {
  const file = photo();
  const others: [unknown, unknown][] = [
    [{ name: 'Ann' }, { name: 'Bob' }],
    [formData('Ann'), formData('Bob')],
    [{ tags: new Set(['a']) }, { tags: new Set(['b']) }],
    [{ tags: new Set() }, { tags: new Map() }],
    [{ tags: new Set(['a']) }, { tags: ['a'] }],
    [{ sizes: new Map([['s', 1]]) }, { sizes: new Map([['s', 2]]) }],
    [{ file }, { file: photo() }],
    [{ file }, { file: 'part 1' }],
    [{ file: 'part 1' }, { file }],
    [undefined, {}],
    [{ limit: null }, { limit: Infinity }],
    [{ limit: NaN }, { limit: Infinity }],
    [{ limit: -Infinity }, { limit: Infinity }],
    [{ limit: null }, { limit: NaN }],
    [{ limits: new Map([['day', NaN]]) }, { limits: new Map([['day', Infinity]]) }],
  ];
  for (const [one, two] of others) expect([one, same(one, two)]).toEqual([one, false]);
});

it('what is another one at each reading is said, or no agent could ever send it, and nobody would know why', () => {
  let n = 0;
  for (const read of [() => ({ id: ++n }), () => ({ photo: photo() })]) expect(() => standsIn(read)).toThrow(/the same at each reading/);
});

it('a file field with nothing in it is the same at each reading, and a file that somebody chooses is something else', () => {
  const empty = () => ({ file: new File([], '', { type: 'application/octet-stream' }) });
  expect(isSame(standsIn(empty), standsIn(empty))).toBe(true);
  for (const other of [photo(), new File([], 'empty.txt'), new File(['row'], ''), new Blob([]), 'no file', 'part 1', undefined]) expect([other, same(empty(), { file: other })]).toEqual([other, false]);
});

/** As a page has it: always the same object, whatever somebody types. To go through it gives its fields. */
class Form {
  field = new (class Field {
    value = '5';
  })();
  *[Symbol.iterator]() {
    yield this.field;
  }
}
class Basket {
  #euros = 5;
  add = (euros: number) => void (this.#euros += euros);
  /** What it holds, but not what it costs. */
  *[Symbol.iterator]() {
    yield 'a pen';
  }
}

/** The browser that a test makes up has classes of its own, with the same names. */
const made = (kind: string, ...parts: unknown[]) => {
  const kinds = { [kind]: class { *[Symbol.iterator]() { yield* parts; } } };
  return new kinds[kind]!();
};

it('what a page holds is known by its name, as a page can have such classes of its own', () => {
  for (const kind of ['Set', 'Map', 'FormData', 'FileList', 'URLSearchParams'])
    expect([kind, same(made(kind, 'Ann'), made(kind, 'Ann')), same(made(kind, 'Ann'), made(kind, 'Bob'))]).toEqual([kind, true, false]);
  expect(same(new URLSearchParams('euros=5'), new URLSearchParams('euros=5000'))).toBe(false);
  expect(() => standsIn(() => made('Basket', 'a pen'))).toThrow(/Nobody can look into/);
  const country = new (class Map {})();
  expect(() => standsIn(() => country)).toThrow(/Nobody can look into/);
});

it('what nobody can look into is said, or 5000 could be paid with a yes for 5', () => {
  const form = new Form();
  for (const closed of [form, form.field, new Basket(), () => 5, new WeakMap(), Promise.resolve(5), new ArrayBuffer(8)])
    for (const read of [() => closed, () => ({ order: closed }), () => [closed], () => new Set([closed])])
      expect(() => standsIn(read)).toThrow(/Nobody can look into/);
});
