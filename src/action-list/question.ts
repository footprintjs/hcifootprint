/** What a person is asked. One job: what it does, which one, and all that it would hand over. */
import type { PressInput } from './input.js';
import { legible, withoutFalseNulls } from './legible.js';

/** A model sends `{}` where an action does not say that it takes nothing. A person can read nothing out of that. */
const saysNothing = (payload: unknown) => payload === undefined || JSON.stringify(payload) === '{}';

/** What others may see of it. In a sentence nothing can be hidden any more. @param covered The one that the list hands over. */
export const toldOf = (input: unknown, covered: (input: unknown) => unknown): unknown => withoutFalseNulls(covered(input), input);

/** @param told As others may see it. A text stands for all of it. */
export function questionOf(does: string, told: PressInput | string): string {
  const { payload, instance } = typeof told === 'string' ? ({ payload: told } as PressInput) : told;
  const what = instance === undefined ? does : `${does} ${legible(instance)}`;
  return saysNothing(payload) ? what : `${what}: ${legible(payload)}`;
}
