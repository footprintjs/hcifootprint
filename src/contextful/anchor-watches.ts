/**
 * THE ELEMENT EACH ACTION IS WATCHED AT — one watch per action, at the element
 * its newest component handed over.
 *
 * Two components can hold one control at two elements: a dialog over the page's
 * own button. The newest one is watched, and when it goes the one it covered is
 * watched again, the rule `registry/owner-stacks.ts` keeps for handlers.
 *
 * REFCOUNTED ON THE ELEMENT, because React StrictMode mounts twice before it
 * unmounts once: the second registration of the same control must not double
 * every listener, and the first release must not silence the survivor.
 */
import { OwnerStacks } from '../registry/owner-stacks.js';
import type { AnchorElement } from './anchor-port.js';
import type { AnchorWatch } from './anchor.js';

interface Claim {
  readonly element: AnchorElement;
  readonly start: () => AnchorWatch;
  watch: AnchorWatch;
  refs: number;
}

export class AnchorWatches {
  readonly #claims = new OwnerStacks<Claim, Claim>();

  /** The watch at this action's element, if anything is watched. */
  at(actionId: string): AnchorWatch | undefined {
    return this.#claims.top(actionId)?.watch;
  }

  /** Watch this element for this action, or join the watch already there. Returns the release. */
  hold(actionId: string, element: AnchorElement, start: () => AnchorWatch): () => void {
    let claim = this.#claims.top(actionId);
    if (claim?.element === element) {
      claim.refs += 1;
    } else {
      claim?.watch.stop();
      claim = { element, start, watch: start(), refs: 1 };
      this.#claims.claim(actionId, claim, claim);
    }
    const held = claim;
    return () => this.#release(actionId, held);
  }

  /** One release of one reference; the last one stops the watch and uncovers the one below. */
  #release(actionId: string, claim: Claim): void {
    claim.refs -= 1;
    if (claim.refs > 0) return;
    const served = this.#claims.top(actionId) === claim;
    claim.watch.stop();
    this.#claims.release(claim);
    const uncovered = this.#claims.top(actionId);
    if (served && uncovered !== undefined) uncovered.watch = uncovered.start();
  }
}
