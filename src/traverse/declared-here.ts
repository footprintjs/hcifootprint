/**
 * declared-here — which declared action a name means to code registering on a node.
 *
 * An action described in place has its node in its name. A card's name is its
 * own, so a card listed on one node can carry the very name another node would
 * give an action of its own. A short name therefore means a card only where that
 * card is listed: a function must never run under a description it was not
 * written for. A whole dotted id the caller wrote is taken at its word.
 * @internal
 */
import { GraphValidationError } from '../graph/guards.js';
import type { NavigationGraph } from '../tree/types.js';

export interface DeclaredActions {
  readonly cards: NavigationGraph['cards'];
  readonly actions: Readonly<Record<string, unknown>>;
  /** Every node that offers an action. */
  pathsOf(actionId: string): readonly string[];
}

/** The declared id, or nothing where the name is still free on this node. */
export function declaredHere({ cards, actions, pathsOf }: DeclaredActions, path: string, name: string): string | undefined {
  const completed = `${path}.${name}`;
  if (actions[completed]) {
    const places = pathsOf(completed);
    if (cards[completed] && !places.includes(path)) {
      throw new GraphValidationError(
        `'${completed}' is the name of a card listed on ${places.join(', ')}, not on '${path}'. A function registered ` +
          `here would run under that card's description. Give one of them another name.`,
      );
    }
    return completed;
  }
  if (!actions[name]) return undefined;
  // A one-word card listed elsewhere leaves the word free here.
  const elsewhere = cards[name] && !name.includes('.') && !pathsOf(name).includes(path);
  return elsewhere ? undefined : name;
}
