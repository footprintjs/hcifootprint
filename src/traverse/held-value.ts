/**
 * HELD VALUES — naming what a control's value reader answered, and recognising
 * the answers this library cannot show honestly.
 */

/**
 * The id a value reader is filed under, and the id a served row looks it up by.
 *
 * CANONICAL IS SELF TODAY — an action has exactly one name, so this is identity.
 * It exists as one function anyway because a future alias feature has to resolve
 * THROUGH it: an alias that filed its own key would give one control two readers
 * and serve whichever was written last, which is the guessed-value class this
 * whole surface refuses. One place to change, and both sides change together.
 */
export function canonicalHoldsKey(affordanceId: string): string {
  return affordanceId;
}

/**
 * Did bounding this value produce an EMPTY BOX — `{}` for something that was not
 * empty? True for a Map, a Set, a Date, a RegExp: containers whose contents live
 * nowhere `Object.entries` can see, so the bounded copy comes out with no keys at
 * all. An app's genuinely empty `{}` is not one of these and still serves, because
 * there the empty box is the truth.
 */
export function emptyBoxFor(raw: unknown, bounded: unknown): boolean {
  if (typeof bounded !== "object" || bounded === null) return false;
  if (Array.isArray(bounded) || Object.keys(bounded).length > 0) return false;
  const proto: unknown = Object.getPrototypeOf(raw as object);
  return proto !== Object.prototype && proto !== null;
}

/** What kind of thing the app handed back, for the warning only — never served. */
export function describeKind(raw: unknown): string {
  const name: unknown = (raw as { constructor?: { name?: unknown } })
    ?.constructor?.name;
  return typeof name === "string" && name.length > 0 ? name : "value";
}
