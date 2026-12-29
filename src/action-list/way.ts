/**
 * The way to an action that stands on another page. One job: name the button to press now.
 *
 * One step is enough: with the next page comes a new look, and that one says the next step.
 */
import type { Affordance } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';

/** For each page that can be reached, the first button on the way there. The nearest page comes first. */
export function firstSteps(ways: readonly Affordance[], from: string): ReadonlyMap<string, string> {
  const first = new Map<string, string>();
  const reached = [from];
  for (const page of reached) {
    for (const { id, on, effect } of ways) {
      const to = effect!.navigatesTo!;
      if (!on.includes(page) || to === from || first.has(to)) continue;
      first.set(to, first.get(page) ?? id);
      reached.push(to);
    }
  }
  return first;
}

type Doors = Pick<Inside, 'spec' | 'node' | 'renewals' | 'wantsYes'>;

/** @returns For the name of an action, the button to press now. `undefined`: no way is known that only leads there. */
export function createWays(doors: Doors) {
  let known: { readonly of: readonly unknown[]; readonly first: ReadonlyMap<string, string> } | undefined;
  /** Nobody should send an order, or delete somebody, only to get to another page. */
  const onlyLeads = ({ id, effect }: Affordance) => effect?.navigatesTo !== undefined && !effect.writes?.length && !doors.wantsYes(id);
  function firstByPage() {
    const { affordances } = doors.spec();
    const of = [affordances, doors.node(), doors.renewals.count];
    if (!known?.of.every((each, at) => each === of[at])) known = { of, first: firstSteps(Object.values(affordances).filter(onlyLeads), doors.node()) };
    return known!.first;
  }
  return (id: string): string | undefined => {
    const { on = [] } = doors.spec().affordances[id] ?? {};
    for (const [page, button] of firstByPage()) if (on.includes(page)) return button;
    return undefined;
  };
}
export type WayTo = ReturnType<typeof createWays>;
