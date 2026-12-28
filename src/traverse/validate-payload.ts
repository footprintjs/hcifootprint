/**
 * DOES THIS INPUT FIT WHAT THE ACTION DECLARED? Duck-typed validators first,
 * then the structural subset of plain JSON Schema.
 */
import { describeThrown } from '../action/describe-thrown.js';
import { detectSchema } from "footprintjs";
import { UNCOPYABLE_INPUT, boundInput } from "./bound-input.js";
import { checkJsonShape } from "./payload-shape.js";

/**
 * The one gate a declared input schema gets. `checkShape` is passed in: the
 * decision belongs to the session that owns the option.
 */
export function validatePayload(
  schema: unknown,
  payload: unknown,
  checkShape: boolean,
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
  // Plain JSON Schema carries no validator of its own, so until now it only
  // DESCRIBED the payload to the model and nothing checked the answer — a
  // guessed key reached the handler as undefined. checkJsonShape judges the
  // structural subset a planner actually gets wrong and passes the rest;
  // detectSchema gates the branch so the duck-typing above stays the only path
  // a zod/parseable validator ever takes.
  if (checkShape && detectSchema(schema) === "json-schema") {
    return checkJsonShape(schema, payload);
  }
  return { ok: true };
}

/**
 * An input as its function would get it: a checker can write into what it checks. It can also keep that and change it
 * later, so this is a copy of what it has left. `undefined`: it does not fit, or it cannot be copied.
 */
export function tidied(schema: unknown, given: unknown, checkShape: boolean): { readonly payload: unknown } | undefined {
  const checked = boundInput(given);
  if (checked === UNCOPYABLE_INPUT) return undefined;
  if (schema !== undefined && !validatePayload(schema, checked, checkShape).ok) return undefined;
  const payload = boundInput(checked);
  return payload === UNCOPYABLE_INPUT ? undefined : { payload };
}
