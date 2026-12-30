/** What an agent hands over with a press: `payload`, and `instance` for one of several rows. One job: its form. */
import { detectSchema } from 'footprintjs';
import { misfitsOf } from 'foottrailjs/takes';
import type { Affordance } from '../atom/types.js';
import { NO_INPUT, expectsOf } from '../traverse/expects.js';

const PARTS = ['payload', 'instance'];

export interface PressInput {
  readonly payload?: unknown;
  readonly instance?: string;
}

/** Its own parts that say something. What it has only inherited, nobody has handed over. */
const partsOf = (given: unknown) => Object.entries(Object(given) as object).filter(([, value]) => value !== undefined);

/** Only the known parts go on, so nobody can hand over who acts, or that somebody has said yes. */
export const pressInputOf = (given: unknown): PressInput => Object.fromEntries(partsOf(given).filter(([part]) => PARTS.includes(part)));

/**
 * What does not fit, by the names that the agent has sent. Dropped in silence, a part that nobody knows, or a row where there
 * are none, would look as if it counted. What only the session can say is left to it: which rows there are, and that an
 * action takes nothing. A checker of the app's own is asked there too, and its JSON Schema can say less than it lets through.
 */
export function misfitsIn(given: unknown, action: Affordance, hasRows: boolean): string[] {
  const payload = detectSchema(action.schema) === 'json-schema' ? expectsOf(action) : {};
  const form = { type: 'object', additionalProperties: false, properties: { payload, ...(hasRows ? { instance: {} } : {}) } };
  const isNoObject = typeof (given ?? {}) !== 'object' || Array.isArray(given);
  // Without a payload it is as if there were an empty one, so only what the action itself requires can be missing.
  return misfitsOf(form, isNoObject ? given : { payload: {}, ...Object.fromEntries(partsOf(given)) });
}

const LEFT_OUT: readonly unknown[] = ['optional', 'default', 'ZodOptional', 'ZodDefault'];
/** Whether a Zod schema (4 or 3) is content without any input. It is read and not asked: asking can run code of the app. */
function canBeLeftOut(schema: unknown): boolean {
  const { _def: said } = Object(schema) as { _def?: { type?: unknown; typeName?: unknown } };
  return LEFT_OUT.includes(said?.type) || LEFT_OUT.includes(said?.typeName);
}

/** The form for a model, as JSON Schema. What the app has not said as a shape is said in a sentence. */
export function shapeOf(action: Affordance, hasRows: boolean): object {
  const expects = expectsOf(action);
  const takesNone = expects === NO_INPUT;
  const isNeeded = expects !== undefined && !takesNone && !canBeLeftOut(action.schema);
  const payload = typeof expects === 'string' ? { description: expects } : (expects ?? {});
  const properties = { ...(takesNone ? {} : { payload }), ...(hasRows ? { instance: { type: 'string' } } : {}) };
  const required = [...(isNeeded ? ['payload'] : []), ...(hasRows ? ['instance'] : [])];
  return { type: 'object', additionalProperties: false, properties, ...(required.length > 0 ? { required } : {}) };
}
