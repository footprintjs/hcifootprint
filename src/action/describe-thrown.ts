/**
 * describe-thrown — words for whatever app code threw, and never a second
 * throw. The one owner: whoever records a thrown value as text sits where a
 * throw of its own would escape — the declared-context fold (a reader's skip
 * reason) into `settle()` after the settlement was already recorded.
 *
 * `String()` itself throws on a null-prototype object, a hostile `toString`
 * / `Symbol.toPrimitive`, or a revoked Proxy.
 * @internal
 */

/** `String(error)`, falling back to the tag, then to a fixed phrase. */
export function describeThrown(error: unknown): string {
  try {
    return String(error);
  } catch {
    try {
      return Object.prototype.toString.call(error);
    } catch {
      return 'an unprintable value';
    }
  }
}
