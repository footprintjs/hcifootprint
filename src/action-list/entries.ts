/** Which actions stand in the list. One job: the same ones as the session has declared by now, each of them once. */
import type { Affordance } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';

type Actions = Readonly<Record<string, Affordance>>;
interface Entry {
  readonly action: Affordance;
  /** When it, or the place that it stands in, was last put on the page anew. */
  readonly since: number;
  readonly takeOut: () => void;
}

/** The name of an action at the root of the map does not say on which pages it stands. */
const lastOf = ({ id, on }: Affordance, renewals: Inside['renewals']) => Math.max(...[id, ...on].map((place) => renewals.lastOf(place)));

/** @param add Puts one in and gives back the way out. */
export function createEntries(add: (action: Affordance) => () => void) {
  let seen: Actions | undefined;
  let count = 0;
  const standing = new Map<string, Entry>();
  return {
    /** An action comes and goes with a part of the page. One that was declared, or put on the page, anew is another one. */
    match(actions: Actions, renewals: Inside['renewals']): void {
      if (actions === seen && renewals.count === count) return; // most of the time nothing has come or gone
      seen = actions;
      count = renewals.count;
      for (const [id, { action, since, takeOut }] of standing) {
        if (actions[id] === action && lastOf(action, renewals) === since) continue;
        standing.delete(id);
        takeOut();
      }
      for (const [id, action] of Object.entries(actions)) {
        if (!standing.has(id)) standing.set(id, { action, since: lastOf(action, renewals), takeOut: add(action) });
      }
    },
  };
}
