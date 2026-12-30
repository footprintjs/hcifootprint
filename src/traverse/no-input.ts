/**
 * The gate for `input: 'none'`: an action that takes nothing.
 *
 * VALUES NEVER APPEAR IN A MESSAGE. Every string built here is made of KEY
 * NAMES and TYPE NAMES only. `issues` rides FireResult to the caller, who may
 * hand it to a model — the gap ledger stores the rejection REASON alone, never
 * this string (session.ts recordRejection). Payload values are runtime data,
 * some of them under keys the session redacts: a shape teaches the correction;
 * the value would only leak.
 */

/** One cap for the key list a message can carry — a rejection teaches, it does not dump. */
const MAX_LISTED_KEYS = 10;

/**
 * The longest a key name may render. The count cap above is not enough on its
 * own: a RECEIVED shape names keys the caller chose, so one 100,000-character
 * key would make a 100,000-character message and ride it to the model. Long
 * enough that a real key is never touched.
 */
const MAX_KEY_CHARS = 40;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A value's runtime type in JSON Schema's vocabulary — the word a message uses. */
function typeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function showKey(key: string): string {
  return key.length > MAX_KEY_CHARS ? `${key.slice(0, MAX_KEY_CHARS)}…` : key;
}

/**
 * The payload as one line: `{ name: string }` — or a bare type name when it is
 * not an object at all (`received string`). Keys and types only, never values.
 * Undefined-valued keys DO show here: "you sent the key but left it empty" is
 * the most useful thing a caller can be told about that payload.
 */
export function describeReceivedShape(payload: unknown): string {
  if (!isPlainObject(payload)) return typeName(payload);
  const keys = Object.keys(payload);
  if (keys.length === 0) return '{}';
  const shown = keys.slice(0, MAX_LISTED_KEYS).map((key) => `${showKey(key)}: ${typeName(payload[key])}`);
  if (keys.length > MAX_LISTED_KEYS) shown.push('…');
  return `{ ${shown.join(', ')} }`;
}

/**
 * "Nothing was really sent."
 *
 * Blank is `undefined`, the empty string, and an object with no defined entries
 * — `{}` and `{value: undefined}` alike, because undefined is ABSENT everywhere
 * in this library. An explicit `null` is NOT blank: it is a value the caller
 * chose, and it still has to answer for its shape.
 *
 * The empty string is here for one concrete reason: a relay's uniform
 * `{ value: string, required }` contract forces a model to send SOMETHING to a
 * click-only control, and `''` is what it sends. That is protocol residue, not
 * intent — but `{ value: '' }` is not blank, because there the caller named a
 * key and the shape is the thing to teach.
 */
function isBlankPayload(payload: unknown): boolean {
  if (payload === undefined || payload === '') return true;
  return isPlainObject(payload) && Object.values(payload).every((value) => value === undefined);
}

/**
 * Blank passes (and normalizes to nothing at all); anything else is refused
 * with the shape it sent, so one string teaches the correction — the payload
 * never reaches the handler, where it would override the app's own authored
 * defaults.
 */
export function checkNoInput(payload: unknown): { ok: true } | { ok: false; issues: string } {
  if (isBlankPayload(payload)) return { ok: true };
  return {
    ok: false,
    issues: `this action takes no input — omit the payload (received ${describeReceivedShape(payload)})`,
  };
}
