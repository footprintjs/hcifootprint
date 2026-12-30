/**
 * IS IT THE SAME INPUT AGAIN? A text for each input, so the comparison is one
 * `===`, and nobody has to keep the caller's object alive. Single flight and
 * `once` go by it (single-flight.ts).
 *
 * THE ASYMMETRY, and it is the most important comment in this file. Whoever
 * holds an input against its description (`../action-list/input.ts`) declines
 * toward ALLOW — what cannot be judged passes, because a wrong REJECTION blocks
 * an action the app would have accepted and the caller has no appeal. Here no
 * text means "cannot be judged", and whoever compares takes that for the same
 * input, so it declines toward REFUSE. Same stance — never report as certain
 * what you cannot judge — opposite default, and the reason is which mistake is
 * unrecoverable. A false refusal costs one wait; a false pass is the second
 * payment.
 *
 * WHY THE CAPS REFUSE INSTEAD OF TRUNCATING. A text is held for as long as its
 * press counts, so it stays as small as everything else that this library keeps
 * of an app's value (data-channel.ts has the same numbers). But two texts that
 * are the same up to a cut say nothing of what came after it. So a larger input
 * has no text at all.
 */
const MAX_DEPTH = 4;
const MAX_ARRAY_ITEMS = 30;
const MAX_OBJECT_KEYS = 40;
const MAX_STRING_LENGTH = 200;

/**
 * A deterministic text for an input, or `undefined` meaning "this library cannot
 * render this faithfully": a Map, a Set, a Date, a RegExp, a class instance, a
 * BigInt, a symbol, a function, NaN/Infinity, a cycle, anything past the caps, a
 * field that throws when it is read. The order of the keys does not count:
 * `{a:1,b:2}` and `{b:2,a:1}` are the same input.
 *
 * An absent input is `undefined` too, which would be an ambiguity — so absence is
 * rendered as the literal 'nothing' token and the return type keeps `undefined`
 * for one job.
 */
export function renderInput(payload: unknown): string | undefined {
  try {
    return render(payload, 0, new Set<object>());
  } catch {
    return undefined; // a field that throws when it is read: nobody can say what stands there
  }
}

function render(value: unknown, depth: number, seen: Set<object>): string | undefined {
  if (value === undefined) return 'nothing';
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      // JSON renders NaN and ±Infinity as `null`, which would make NaN equal to
      // null and to each other. The honest answer is that we cannot compare it.
      return Number.isFinite(value) ? `n:${value}` : undefined;
    case 'string':
      return value.length > MAX_STRING_LENGTH ? undefined : `s:${JSON.stringify(value)}`;
    case 'bigint':
    case 'symbol':
    case 'function':
      // A BigInt does not survive JSON, a symbol has no faithful text, and a
      // function is not data.
      return undefined;
    default:
      break;
  }
  const object = value as object;
  // A cycle is detected rather than followed: the alternative is a hang, and a
  // hang inside fire() is worse than any refusal.
  if (seen.has(object)) return undefined;
  if (depth >= MAX_DEPTH) return undefined;
  seen.add(object);
  try {
    if (Array.isArray(object)) {
      if (object.length > MAX_ARRAY_ITEMS) return undefined;
      const parts: string[] = [];
      for (const item of object) {
        const part = render(item, depth + 1, seen);
        if (part === undefined) return undefined;
        parts.push(part);
      }
      return `[${parts.join(',')}]`;
    }
    // PLAIN objects only. A Map, a Set, a RegExp or a class instance would render
    // as `{}`, and a text like that says nothing of what is in it.
    const proto = Object.getPrototypeOf(object) as unknown;
    if (proto !== Object.prototype && proto !== null) return undefined;
    const entries = Object.entries(object as Record<string, unknown>);
    if (entries.length > MAX_OBJECT_KEYS) return undefined;
    const parts: string[] = [];
    // Key-sorted, so the comparison is about the input and not about the order a
    // JSON parser happened to hand the keys over in.
    // Hoisted so the exemption lands on THIS statement only: a `v8 ignore`
    // before a `for` exempts the whole loop, and the body below carries the
    // undefined-drop rule the comment two lines down calls load-bearing.
    /* v8 ignore next -- the comparator's equal arm is unreachable: these are one object's own keys, so no two are the same string and the sort never asks whether they tie. */
    const sorted = entries.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
    for (const [key, child] of sorted) {
      // An undefined-valued key is DROPPED: this library reads undefined as
      // absent everywhere. Without this, the same payment would pass as another
      // one by naming a key and leaving it empty.
      if (child === undefined) continue;
      const part = render(child, depth + 1, seen);
      if (part === undefined) return undefined;
      parts.push(`${JSON.stringify(key)}:${part}`);
    }
    return `{${parts.join(',')}}`;
  } finally {
    // Popped on the way out so a value repeated in two SIBLING positions is not
    // mistaken for a cycle — that is a shared reference, not a loop.
    seen.delete(object);
  }
}
