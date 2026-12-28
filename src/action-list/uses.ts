/** Which names of the state an action uses. One job: what the app has said of it, with the names in its conditions. */
import type { Affordance } from '../atom/types.js';

export interface Uses {
  readonly reads?: readonly string[];
  readonly writes?: readonly string[];
}

/**
 * A condition reads the state too, so an agent has to know of a change there. An action that does not say what it
 * reads is left so: then every change counts for it.
 */
export function usesOf(action: Pick<Affordance, 'effect' | 'guard' | 'enabledWhen'> | undefined): Uses {
  const { reads, writes } = action?.effect ?? {};
  const judged = Object.keys({ ...action?.guard, ...action?.enabledWhen });
  return { reads: reads && [...new Set([...reads, ...judged])], writes: writes && [...writes] };
}
