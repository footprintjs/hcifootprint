/**
 * A value as a person can read it. One job: nothing in it is there without being seen.
 *
 * JSON writes `null` for `Infinity`, so there stands what it is. And some signs nobody sees, or they turn the writing around: a
 * model can send them, and then something else stands on the screen than what would be handed over. So they are spelled, such
 * as `al\u200dice`.
 *
 * Emoji and some scripts need a few of them, and there they can be seen: one stays as it is only right where it belongs.
 */
/** The last two are for a machine that sets old scripts, or notes beside a line. */
const UNSEEN = String.raw`[\p{Cc}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\ufff9-\ufffb\u{13430}-\u{1343f}]+`;

/** One picture out of several signs, with a colour of the skin, and in the form that was meant. */
const PICTURE = String.raw`\p{Extended_Pictographic}\p{Emoji_Modifier}?`;
const EMOJI = String.raw`${PICTURE}(?:\ufe0f?\u200d${PICTURE})*[\ufe0e\ufe0f]?`;
const NUMBER_IN_A_BOX = String.raw`[0-9#*]\ufe0f\u20e3`;

/** Scripts in which a letter has another form beside the next one. A sign that joins or parts the two changes what is read. */
const JOINING = 'Arabic Syriac Mongolian Nko Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam Sinhala Khmer';
/** Some signs of these scripts are not to be seen either, and digits stand each for itself. */
const SEEN = String.raw`(?=[\p{L}\p{M}])(?!\p{Default_Ignorable_Code_Point})`;
const LETTER = `${SEEN}[${JOINING.replace(/\w+/g, String.raw`\p{Script=$&}`).replace(/ /g, '')}]`;
const JOINED = String.raw`${LETTER}[\u200c\u200d](?=${LETTER})`;

const SIGNS = new RegExp(`(${EMOJI}|${NUMBER_IN_A_BOX}|${JOINED})|${UNSEEN}`, 'gu');

const spelled = (signs: string) => signs.replace(/[^]/g, (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** @param value Plain data, and not `undefined`. */
export const legible = (value: unknown): string =>
  JSON.stringify(value).replace(SIGNS, (signs: string, usual?: string) => usual ?? spelled(signs));

/**
 * What stands as `null` in plain data, and is not nothing: a number without an end, what is no number, a date that is none.
 * @param plain What others may see of the value, as plain data. So this comes to an end, and what is hidden stays hidden.
 */
export function withoutFalseNulls(plain: unknown, value: unknown): unknown {
  if (plain === null) return value === null || value === undefined ? null : String(value);
  if (typeof plain !== 'object') return plain;
  const inside = ([key, part]: [string, unknown]) => withoutFalseNulls(part, (Object(value) as Record<string, unknown>)[key]);
  const parts = Object.entries(plain);
  return Array.isArray(plain) ? parts.map(inside) : Object.fromEntries(parts.map((part) => [part[0], inside(part)]));
}
