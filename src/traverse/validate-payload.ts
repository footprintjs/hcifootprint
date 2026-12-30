/**
 * WHAT DOES THE APP'S OWN CHECKER SAY OF THIS INPUT? Anything with a
 * `safeParse` or a `parse`, such as a Zod schema.
 */
import { describeThrown } from '../action/describe-thrown.js';

/**
 * A plain JSON Schema has no checker, so it lets everything through here: a
 * page often takes more than its description says, and a click of a person that
 * works must not be refused by it. What an agent sends is held against it in
 * the action list, before anybody is asked for a yes (`../action-list/input.ts`).
 */
export function validatePayload(
  schema: unknown,
  payload: unknown,
): { ok: true } | { ok: false; issues: string } {
  const validator = schema as {
    safeParse?: (value: unknown) => { success: boolean; error?: unknown };
    parse?: (value: unknown) => unknown;
  };
  if (typeof validator.safeParse === "function") {
    try {
      const result = validator.safeParse(payload);
      return result.success
        ? { ok: true }
        : { ok: false, issues: String(result.error) };
    } catch (error) {
      return { ok: false, issues: describeThrown(error) };
    }
  }
  if (typeof validator.parse === "function") {
    try {
      validator.parse(payload);
      return { ok: true };
    } catch (error) {
      return { ok: false, issues: describeThrown(error) };
    }
  }
  return { ok: true };
}

/**
 * An input as its function would get it: a checker can write into what it checks. It can also keep that and change it
 * later, so this is a copy of what it has left. `undefined`: it does not fit, or it cannot be copied.
 */
export function tidied(schema: unknown, given: unknown): { readonly payload: unknown } | undefined {
  const checked = copyOf(given);
  if (checked === undefined) return undefined;
  if (schema !== undefined && !validatePayload(schema, checked.payload).ok) return undefined;
  return copyOf(checked.payload);
}

/** A copy that nobody else holds. With a function, a proxy or something of the page in it there is none, and what a person
 * says yes to must not be something that somebody else can still change. */
function copyOf(payload: unknown): { readonly payload: unknown } | undefined {
  try {
    return { payload: structuredClone(payload) };
  } catch {
    return undefined;
  }
}
