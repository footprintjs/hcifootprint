/**
 * authored — take a declaration out of its author's hands.
 *
 * Data is copied and frozen, so a later edit to the object somebody passed
 * changes nothing. Code (readers, predicates, validators) keeps its identity.
 * No accessor is ever run.
 * @internal
 */
import { GraphValidationError } from '../graph/guards.js';

export function isPlainRecord(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Zod and anything shaped like it: the app's own object, never copied. */
export function isOpaqueInputValidator(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  const validator = value as { safeParse?: unknown; parse?: unknown };
  return typeof validator.safeParse === 'function' || typeof validator.parse === 'function';
}

export function defineFrozenField(target: Record<string, unknown>, field: string, value: unknown): void {
  Object.defineProperty(target, field, { value, enumerable: true, configurable: false, writable: false });
}

/**
 * What to do with a hidden or symbol member. It is refused by default, because it could be a limit nobody
 * sees. In a JSON Schema it is left out: the schema is what its JSON says, and that is what an agent is shown.
 */
type HiddenMembers = 'refuse' | 'leave out';

/** The fields of one plain record, or why it is not one. `allowed` names the fields it may have. */
export function captureAuthoredRecord(
  owner: string,
  value: unknown,
  allowed?: ReadonlySet<PropertyKey>,
  hidden: HiddenMembers = 'refuse',
): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !isPlainRecord(value)) {
    throw new GraphValidationError(`${owner} must be a plain authored object.`);
  }
  const copy: Record<string, unknown> = {};
  for (const field of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (hidden === 'leave out' && (typeof field !== 'string' || descriptor?.enumerable !== true)) continue;
    if (descriptor === undefined || descriptor.enumerable !== true || !('value' in descriptor)) {
      throw new GraphValidationError(`${owner} field '${String(field)}' must be an enumerable data property.`);
    }
    if (typeof field !== 'string' || (allowed !== undefined && !allowed.has(field))) {
      throw new GraphValidationError(`${owner} declares unknown field '${String(field)}'.`);
    }
    defineFrozenField(copy, field, descriptor.value);
  }
  return Object.freeze(copy);
}

/** A frozen copy of authored data, all the way down. A value that is not plain data is kept as it is. */
export function freezeAuthoredTree<T>(
  value: T,
  owner: string,
  hidden: HiddenMembers = 'refuse',
  seen = new WeakMap<object, unknown>(),
): T {
  if (typeof value !== 'object' || value === null) return value;
  const prior = seen.get(value);
  if (prior !== undefined) return prior as T;
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (descriptor === undefined || !('value' in descriptor)) {
        throw new GraphValidationError(
          `${owner}[${index}] must be a data element; sparse/accessor arrays are not authored declarations.`,
        );
      }
      copy.push(freezeAuthoredTree(descriptor.value, `${owner}[${index}]`, hidden, seen));
    }
    for (const key of Reflect.ownKeys(value)) {
      if (key === 'length' || (typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key))) continue;
      throw new GraphValidationError(`${owner} array declares unknown field '${String(key)}'.`);
    }
    return Object.freeze(copy) as T;
  }
  if (!isPlainRecord(value)) return value;
  const captured = captureAuthoredRecord(owner, value, undefined, hidden);
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const key of Object.keys(captured)) {
    defineFrozenField(copy, key, freezeAuthoredTree(captured[key], `${owner}.${key}`, hidden, seen));
  }
  return Object.freeze(copy) as T;
}
