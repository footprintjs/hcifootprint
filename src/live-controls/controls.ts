/** The live controls. One job: each of them stands in the list, as the runtime offers it to an agent just now. */
import type { LiveControl, RuntimeInside } from '../action/inside.js';
import type { ActionBindingRef, ActionOffer } from '../action/types.js';
import type { Standing } from './needs.js';
import { isSame, standsIn, type Own } from './own-input.js';
import type { Control } from './types.js';

interface Entry {
  readonly control: Control;
  live: LiveControl;
  standing?: Standing;
  /** What stands in the list: the offer, what stood in the control then, and the way out. */
  listed?: { readonly offer?: ActionOffer; readonly own?: Own; readonly takeOut: () => void };
}
export interface Desk {
  comes(live: LiveControl): Control;
  goes(control: Control): void;
  /** Puts it in the list, and gives back the way out. */
  put(control: Control, offer: ActionOffer | undefined, standing: () => Standing): () => void;
}

export function createControls(inside: Pick<RuntimeInside, 'controls' | 'offerFor'>, { comes, goes, put }: Desk) {
  const all = new Map<ActionBindingRef, Entry>();

  function takeOut({ live, listed, control }: Entry): void {
    all.delete(live.binding);
    listed?.takeOut();
    goes(control);
  }
  function comeAndGo(): void {
    const now = new Map(inside.controls().map((live) => [live.binding, live]));
    for (const entry of all.values()) if (!now.has(entry.live.binding)) takeOut(entry);
    for (const [binding, live] of now) {
      const known = all.get(binding);
      if (known) known.live = live;
      else all.set(binding, { control: comes(live), live });
    }
  }
  /** One control that breaks stands in the way of nobody else. */
  function standingOf({ live: { binding, input } }: Entry): Standing {
    try {
      const offer = inside.offerFor('agent', binding);
      if (typeof offer === 'string') return { why: offer };
      return offer.inputMode === 'bound' ? { offer, own: standsIn(input!) } : { offer };
    } catch (fault) {
      return { fault };
    }
  }
  return {
    /** Which are there now. Nobody says when one comes or goes, so it is seen before anything else is. */
    comeAndGo,
    /** One that is connected. A press can be the first sign of it. */
    find: (binding: ActionBindingRef): Control => (all.has(binding) || comeAndGo(), all.get(binding)!.control),
    /** An agent may do only what it was offered. So a new offer takes the place of the old one, and it has to look again. */
    refresh(): void {
      comeAndGo();
      for (const entry of all.values()) {
        const standing = (entry.standing = standingOf(entry));
        const { offer, own } = 'offer' in standing ? standing : {};
        const { listed, control } = entry;
        // The runtime keeps an offer as long as the control is as it was. Of a form that is not enough: the same has to stand in it.
        if (listed && (!offer || (offer === listed.offer && (!own || isSame(own, listed.own!))))) continue;
        entry.listed = { offer, own, takeOut: put(control, offer, () => entry.standing!) };
        listed?.takeOut(); // after that, so that it keeps its place in the list
      }
    },
    takeAllOut: (): void => [...all.values()].forEach(takeOut),
  };
}
