/**
 * declared-here — which declared action a name means to code registering on a node.
 *
 * An action described on a node has that node in its id. A root-level action has a
 * one-word id and the list of pages that offer it, so on those pages the word is
 * its id. On any other page nothing says whether the word means that action or one
 * of the page's own, so the function is not connected, and the app is told: it
 * must not run as an action offered elsewhere, nor appear where the map left it
 * out. A whole dotted id is taken at its word.
 * @internal
 */
import type { Affordance } from '../atom/types.js';
import type { MapNode } from '../tree/types.js';

type Actions = Readonly<Record<string, Affordance>>;
type Place = Pick<MapNode, 'path' | 'page'>;

/** The declared id this name means here: none where nothing declares it, `null` where only other pages offer it. */
export function declaredHere(actions: Actions, { path, page }: Place, name: string): string | null | undefined {
  const completed = `${path}.${name}`;
  if (Object.hasOwn(actions, completed)) return completed;
  if (!Object.hasOwn(actions, name)) return undefined;
  return name.includes('.') || actions[name].on.includes(page) ? name : null;
}

/** What the app is told when only other pages offer the action it brought a function for. */
export function offeredElsewhere(actions: Actions, { path, page }: Place, name: string): string {
  return (
    `hcifootprint: mount('${path}') brings '${name}', which the map offers on ${actions[name].on.join(', ')} ` +
    `and not on '${page}'. Nothing was connected. If '${page}' should offer it, add '${page}' to its \`on\`. ` +
    `If this is an action of its own, declare it with registerActions({ actions }) or give it another name.`
  );
}
