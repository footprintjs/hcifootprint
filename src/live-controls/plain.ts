/** Whether a value is still the same. One job: a text for it that only equal values share. */

const isWrittenSo = (value: object): boolean => {
  const kind: unknown = Object.getPrototypeOf(value);
  return Array.isArray(value) || kind === null || Object.getPrototypeOf(kind) === null;
};
/** Whether JSON holds all of this part. Any two sets are `{}` there, so nobody would notice that the selected rows are others. */
export const isPlain = (part: unknown): boolean =>
  typeof part === 'object' ? part === null || isWrittenSo(part) : !['function', 'symbol', 'bigint'].includes(typeof part);

/** As JSON has it. `undefined`: there is nothing. It throws for all that JSON would only seem to hold. */
export const textOf = (value: unknown): string | undefined =>
  JSON.stringify(value, (_, part: unknown) => {
    if (!isPlain(part)) throw new TypeError('This is no plain data, so nobody can tell whether it has changed. Give a list in the place of a Set.');
    return part;
  });
