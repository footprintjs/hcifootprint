/**
 * A control that brings its own input, such as a form. One job: tell whether something else stands in it than before.
 *
 * A press sends what stands in it then. Somebody can have typed since the agent has looked, or since a person has said yes.
 * Unless the app says so with `touch`, the runtime does not know that. So what stands in it is compared before each press.
 */
import { isPlain } from './plain.js';

const NEVER_THE_SAME = "What a control brings with it has to be the same at each reading, or nobody can tell whether somebody has typed. Make a new object, a number or a time of your own in 'mutate'.";
const CLOSED =
  'Nobody can look into this part of what a control brings with it, so nobody can tell whether somebody has typed. Give what stands in the form, and not the form itself or an object of a class: Object.fromEntries(new FormData(form)).';

export interface Own {
  /** All that can be read, as a text. */
  readonly text: string | undefined;
  /** The other parts, such as a file. Nobody can type into them, so another one is another object. */
  readonly parts: readonly unknown[];
}

/** Whoever goes through one of these sees all that it holds. Of a class of the app nobody knows that. */
const OPEN = ['Set', 'Map', 'FormData', 'FileList', 'URLSearchParams'];
const kindOf = (part: unknown): string => (part as object).constructor.name;
const isMany = (part: unknown): part is Iterable<unknown> => OPEN.includes(kindOf(part)) && Symbol.iterator in (part as object);
/** Nobody can type into a file, nor into what is no object at all. */
const isFixed = (part: unknown): boolean => !['object', 'function'].includes(typeof part) || part instanceof Blob;
/** JSON writes `null` for a number without an end, and for what is no number, as for an empty field. */
const isWrittenAsNull = (part: unknown): boolean => typeof part === 'number' && !Number.isFinite(part);
/** As long as nobody has chosen a file, a form gives another empty one without a name at each reading. */
const isNoFile = (part: unknown): boolean => part instanceof Blob && part.size === 0 && (part as Partial<File>).name === '';

function ownOf(input: unknown): Own {
  const parts: unknown[] = [];
  const text = JSON.stringify(input, (_, part: unknown) => {
    if (isPlain(part) && !isWrittenAsNull(part)) return part;
    if (isMany(part)) return [kindOf(part), ...part];
    if (isFixed(part)) return `part ${parts.push(isNoFile(part) ? 'no file' : part)}`;
    throw new TypeError(CLOSED);
  });
  return { text, parts };
}

export const isSame = (one: Own, other: Own): boolean =>
  one.text === other.text && one.parts.length === other.parts.length && one.parts.every((part, n) => Object.is(part, other.parts[n]));

/** What stands in it now. */
export function standsIn(input: () => unknown): Own {
  const own = ownOf(input());
  if (isSame(own, ownOf(input()))) return own;
  throw new TypeError(NEVER_THE_SAME);
}
