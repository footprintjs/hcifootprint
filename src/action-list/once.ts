/** Who stands in which list. One job: each of them once, as every press would be two steps there. */
import type { ActionListPort } from './types.js';

const inLists = new WeakMap<object, Set<ActionListPort>>();

/** Its place in a list. It breaks when that is taken. One that could not join in the end can try again, so say when it has. */
export function placeIn(list: ActionListPort, one: object, name: string): { take(): void; leave(): void } {
  const lists = inLists.get(one) ?? new Set();
  if (lists.has(list)) throw new Error(`hcifootprint: this ${name} is in that action list already. Join it once.`);
  return { take: () => void inLists.set(one, lists.add(list)), leave: () => void lists.delete(list) };
}
