/**
 * What the app is doing with a button just now, in its own words. One job: the same actions once more, each with its label.
 *
 * They stand in the list on top of the others as long as the label is there. So an agent reads it, and who has looked before
 * has to look again. When it has gone, the action below speaks, and that one is still the one that it was.
 */
import type { Affordance } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';

export interface Labelled extends Affordance {
  readonly now?: string;
}
type Actions = Readonly<Record<string, Affordance>>;

export function createLabels({ labels }: Pick<Inside, 'labels'>) {
  const made = new WeakMap<Affordance, Labelled>();
  /** With the same label it is the same object, so nobody has to look at it again. */
  function withLabel(action: Affordance, now: string): Labelled {
    const before = made.get(action);
    if (before?.now === now) return before;
    const labelled = { ...action, now };
    made.set(action, labelled);
    return labelled;
  }
  /** Those that are busy by now. The label of a single row is not among them: it does not hold for the others. */
  return (actions: Actions): Readonly<Record<string, Labelled>> =>
    Object.fromEntries([...labels()].flatMap(([id, now]) => (Object.hasOwn(actions, id) ? [[id, withLabel(actions[id]!, now)]] : [])));
}
