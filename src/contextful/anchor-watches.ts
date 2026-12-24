/**
 * THE ELEMENTS EACH ACTION IS WATCHED AT. Two components can hold one control at
 * two elements: a dialog over the page's own button. Each is watched for as long
 * as its component holds it, because a person can press any button on screen.
 *
 * ONE WATCH PER ELEMENT, however many components hold it. React StrictMode mounts
 * twice before it unmounts once, and a second watch would count every press twice.
 */
import type { AnchorElement, AnchorEvent } from './anchor-port.js';
import { watchAnchor } from './anchor.js';
import type { AnchorWatch, AnchorWatchOptions } from './anchor.js';

interface Hold {
  readonly element: AnchorElement;
  readonly watch: AnchorWatch;
}

/** One action: who holds it, the newest last, and the element each event counts at. */
interface Watched {
  holds: Hold[];
  readonly countsAt: WeakMap<AnchorEvent, AnchorElement>;
}

export class AnchorWatches {
  readonly #actions = new Map<string, Watched>();

  /** Where a recording that starts now belongs: the element just acted on, or else the newest. */
  current(actionId: string): AnchorWatch | undefined {
    const holds = this.#actions.get(actionId)?.holds ?? [];
    return (holds.find(({ watch }) => watch.touched()) ?? holds.at(-1))?.watch;
  }

  /** Watch this element for this action, or join the watch already there. Returns the release. */
  hold(actionId: string, element: AnchorElement, options: AnchorWatchOptions): () => void {
    const action = this.#actions.get(actionId) ?? { holds: [], countsAt: new WeakMap() };
    const watch =
      action.holds.find((other) => other.element === element)?.watch ??
      watchAnchor(element, { ...options, counts: (event) => counts(action, element, event) });
    const mine = { element, watch };
    action.holds.push(mine);
    this.#actions.set(actionId, action);
    return () => {
      action.holds = action.holds.filter((other) => other !== mine);
      if (!action.holds.some((other) => other.watch === watch)) watch.stop();
    };
  }
}

/**
 * Two watched elements can lie inside each other, and both hear one press. It
 * counts once, at the newer one. The outer one hears it first and settles that, so
 * a component that leaves because of the press does not make it count again.
 */
function counts({ holds, countsAt }: Watched, element: AnchorElement, event: AnchorEvent): boolean {
  if (!countsAt.has(event)) {
    const path = event.composedPath?.() ?? [];
    let newest = element;
    for (const { element: other } of holds) {
      if (path.includes(other)) newest = other;
    }
    countsAt.set(event, newest);
  }
  return countsAt.get(event) === element;
}
