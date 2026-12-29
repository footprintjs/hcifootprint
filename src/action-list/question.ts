/** What a person is asked. One job: what it does, which one, and all that it would hand over. */
import type { PressInput } from './input.js';

/** @param told As others may see it. In a sentence nothing can be hidden any more. A text stands for all of it. */
export function questionOf(does: string, told: PressInput | string): string {
  const { payload, instance } = typeof told === 'string' ? ({ payload: told } as PressInput) : told;
  const what = instance === undefined ? does : `${does} ${JSON.stringify(instance)}`;
  return payload === undefined ? what : `${what}: ${JSON.stringify(payload)}`;
}
