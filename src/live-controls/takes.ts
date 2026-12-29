/** What an agent hands over to a control. One job: its form, and what is wrong with it, before anybody is asked for a yes. */
import type { RuntimeInside } from '../action/inside.js';
import { ActionInputValidationError } from '../action/input-validation.js';
import type { ActionOffer } from '../action/types.js';
import { expectsOf } from '../traverse/expects.js';
import type { Control } from './types.js';

const TAKES_NOTHING = 'It takes nothing from you.';
const DOES_NOT_FIT = 'It does not fit, and nobody has said why.';

/** As JSON Schema. What the app has not said as a shape is said in a sentence. */
export function shapeOf(schema: unknown): unknown {
  const expects = expectsOf({ schema });
  return typeof expects === 'string' ? { description: expects } : expects;
}

/** A model often sends an empty something where nothing is taken. */
const isNothing = (input: unknown): boolean =>
  input === undefined || input === null || input === '' || (typeof input === 'object' && Object.keys(input).length === 0);

const areTexts = (issues: unknown): issues is string[] => Array.isArray(issues) && issues.every((issue) => typeof issue === 'string');

/** What the app's checker says of an input is worth more than that it does not fit. */
function saysOf(error: unknown): string {
  if (!(error instanceof ActionInputValidationError)) throw error; // the list says then that nobody can tell, and the app hears why
  const issues = areTexts(error.issues) ? error.issues.join(' ') : error.issues;
  const { message = issues } = (issues ?? {}) as { readonly message?: unknown };
  return (typeof message === 'string' ? message : JSON.stringify(message)) || DOES_NOT_FIT;
}

/**
 * What the function would get of it. The app's checker can write into what it checks: fill in what is missing, make a number
 * of a text. The runtime checks the input itself once more when it runs. So here the checker gets a copy.
 */
export function asItRuns(inside: Pick<RuntimeInside, 'validate'>, { binding }: Pick<Control, 'binding'>, input: unknown): unknown {
  const copy = structuredClone(input);
  inside.validate(binding, copy);
  return copy;
}

/** @returns `false` when it fits. */
export function flawOf(inside: Pick<RuntimeInside, 'validate'>, control: Control, offer: ActionOffer | undefined, input: unknown): string | false {
  if (offer?.inputMode !== 'open') return !isNothing(input) && TAKES_NOTHING;
  try {
    asItRuns(inside, control, input);
    return false;
  } catch (error) {
    return saysOf(error);
  }
}
