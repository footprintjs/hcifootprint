/**
 * declared-here — which declared action a name means to code registering on a node.
 *
 * An action described on a node has that node in its id. A root-level action has a
 * one-word id and the list of pages that offer it, so another page can have an
 * action of its own by the same word. The word means the root-level action only
 * on a page that offers it: a function must never run under a description it was
 * not written for. A whole dotted id is taken at its word.
 * @internal
 */
import type { Affordance } from '../atom/types.js';
import type { MapNode } from '../tree/types.js';

type Actions = Readonly<Record<string, Affordance>>;
type Place = Pick<MapNode, 'path' | 'page'>;

/** The declared id, or nothing where the name is still free on this node. */
export function declaredHere(actions: Actions, { path, page }: Place, name: string): string | undefined {
  const completed = `${path}.${name}`;
  if (Object.hasOwn(actions, completed)) return completed;
  if (!Object.hasOwn(actions, name)) return undefined;
  return name.includes('.') || actions[name].on.includes(page) ? name : undefined;
}

/** What to add to a refusal when the map offers this action, only not here. */
export function offeredElsewhere(actions: Actions, { page }: Place, name: string): string {
  if (!Object.hasOwn(actions, name) || actions[name].on.includes(page)) return '';
  return (
    ` The map offers '${name}' on ${actions[name].on.join(', ')}, not on '${page}'. ` +
    `Register there, or add '${page}' to its \`on\`.`
  );
}
