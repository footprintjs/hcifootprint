/**
 * declared-here — which declared action a name means to code registering on a node.
 *
 * An action described in place has its page in its name. A card's name is its
 * own, so a card listed on one page can carry the very name another page would
 * give an action of its own. A function registered there must never run under
 * that card's description. A whole dotted id the caller wrote is taken at its word.
 * @internal
 */
import { GraphValidationError } from '../graph/guards.js';
import type { NavigationGraph } from '../tree/types.js';

export interface DeclaredActions {
  readonly map: Pick<NavigationGraph, 'nodes' | 'cards'>;
  readonly actions: Readonly<Record<string, unknown>>;
  /** Every node that offers an action. */
  pathsOf(actionId: string): readonly string[];
}

/** The declared id, or nothing where the name is still free on this node. */
export function declaredHere({ map, actions, pathsOf }: DeclaredActions, path: string, name: string): string | undefined {
  const completed = `${path}.${name}`;
  if (actions[completed]) {
    const places = pathsOf(completed);
    if (map.cards[completed] && !places.includes(path)) {
      throw new GraphValidationError(
        `'${completed}' is the name of a card listed on ${places.join(', ')}, not on '${path}'. A function registered ` +
          `here would run under that card's description. Give this action another name, or list the card here as well.`,
      );
    }
    return completed;
  }
  if (!actions[name]) return undefined;
  if (!map.cards[name] || name.includes('.')) return name;
  // A one-word card listed on another page leaves the word free here.
  const page = map.nodes[path]?.page;
  return pathsOf(name).some((at) => map.nodes[at].page === page) ? name : undefined;
}
