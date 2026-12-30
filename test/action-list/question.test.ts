import { expect, it } from 'vitest';
import { questionOf } from '../../src/action-list/question.js';

it('a person reads what it does, which one, and all that it would hand over', () => {
  expect(questionOf('Pay back', {})).toBe('Pay back');
  expect(questionOf('Pay back', { instance: 'A-17' })).toBe('Pay back "A-17"');
  expect(questionOf('Pay back', { payload: { euros: 5 } })).toBe('Pay back: {"euros":5}');
  expect(questionOf('Pay back', { instance: 'A-17', payload: null })).toBe('Pay back "A-17": null');
});

it('an empty input says nothing, so nobody has to read it', () => {
  expect(questionOf('Pay back', { payload: {} })).toBe('Pay back');
  expect(questionOf('Pay back', { instance: 'A-17', payload: {} })).toBe('Pay back "A-17"');
});

it.each([{ orders: {} }, { orders: [] }, [], '', 0, false])('what is there stands there, also when it is little: %j', (payload) => {
  expect(questionOf('Pay back', { payload })).toBe(`Pay back: ${JSON.stringify(payload)}`);
});

it('when all of it is hidden, that is said', () => {
  expect(questionOf('Pay back', 'REDACTED')).toBe('Pay back: "REDACTED"');
});

it.each([
  ['turns the writing around', '\u202e', '\\u202e'],
  ['is not to be seen', '\u200b', '\\u200b'],
  ['is not to be seen, and stands far back in the table', '\u{e0041}', '\\udb40\\udc41'],
  ['ends the line', '\u2028', '\\u2028'],
  ['is an old sign for a machine', '\u0085', '\\u0085'],
  ['begins a note beside the line', '\ufff9', '\\ufff9'],
  ['sets Egyptian signs one above the other', '\u{13430}', '\\ud80d\\udc30'],
])('a sign that %s is spelled', (_, sign, spelled) => {
  expect(questionOf('Pay back', { instance: `A${sign}1`, payload: { to: `ada${sign}bob` } })).toBe(`Pay back "A${spelled}1": {"to":"ada${spelled}bob"}`);
});

it.each([
  ['a heart in red, and a flag of two signs', '\u2764\ufe0f and \u{1f3f3}\ufe0f\u200d\u{1f308}'],
  ['a person at a computer, with a colour of the skin', '\u{1f469}\u{1f3fd}\u200d\u{1f4bb}'],
  ['a number in a box', '1\ufe0f\u20e3'],
  ['a heart as plain writing', '\u2764\ufe0e'],
  ['Persian', '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645'],
  ['Hindi', '\u0915\u094d\u200d\u0937'],
])('what emoji and scripts need stays as it is: %s', (_, usual) => {
  expect(questionOf('Send', { payload: usual })).toBe(`Send: "${usual}"`);
});

it.each([
  ['a sign that joins, between letters which nothing joins', 'al\u200dice', 'al\\u200dice'],
  ['a sign that parts, between digits', '12\u200c3', '12\\u200c3'],
  ['one that belongs to an emoji, after a letter', 'a\ufe0fb', 'a\\ufe0fb'],
  ['one of the many others of its kind, after an emoji', '\u2764\ufe01', '\u2764\\ufe01'],
  ['a sign that joins an emoji to nothing', '\u2764\u200d!', '\u2764\\u200d!'],
  ['two of them where one is usual', '\u0645\u200c\u200c\u062e', '\u0645\\u200c\\u200c\u062e'],
  ['many in a row, which can hide a whole text', 'ok\ufe0f\ufe01\ufe02', 'ok\\ufe0f\\ufe01\\ufe02'],
  ['a sign that parts two Arabic digits', '\u0661\u200c\u0662', '\u0661\\u200c\u0662'],
  ['Mongolian signs that nobody sees either', '\u180e\u200c\u180e\u200d\u1820', '\\u180e\\u200c\\u180e\\u200d\u1820'],
])('the same signs are spelled where nobody would see them: %s', (_, sent, read) => {
  expect(questionOf('Send', { payload: sent })).toBe(`Send: "${read}"`);
});

it('no unseen sign holds another one, whichever of them it is', () => {
  const unseen = Array.from({ length: 0x110000 }, (_, code) => code)
    .filter((code) => code < 0xd800 || code > 0xdfff)
    .map((code) => String.fromCodePoint(code))
    .filter((sign) => /\p{Default_Ignorable_Code_Point}/u.test(sign));
  expect(unseen.length).toBeGreaterThan(4000);
  const chains = unseen.map((sign) => `a${sign}\u200c${sign}\u200d${sign}\ufe0f${sign}b`);
  expect(chains.filter((chain) => /\p{Default_Ignorable_Code_Point}/u.test(questionOf('Send', { payload: chain })))).toEqual([]);
});
