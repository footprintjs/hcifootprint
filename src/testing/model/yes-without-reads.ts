/**
 * A yes that does not last. One job: name the actions that want one, and do not say what it is about.
 *
 * An action list takes a yes back when something has changed that the action reads or writes. Where the map does not say what
 * that is, every change counts, and a letter in a search field is one.
 */
import type { Affordance } from '../../atom/types.js';
import { wantsYes } from '../../traverse/principal-policy.js';
import type { LintFinding } from './lint.js';

const REMEDY =
  "Say it in the map: `reads` with the names in the state that a person's yes is about, such as the cart, and `writes` with " +
  'those that it changes. An empty list says that there is none.';

export function yesWithoutReads(actions: readonly Affordance[]): LintFinding[] {
  return actions.filter(wantsYes).flatMap(({ id, effect }) => {
    const missing = [!effect?.reads && 'reads', !effect?.writes && 'writes'].filter((each) => each !== false);
    if (missing.length === 0) return [];
    const message =
      `Action “${id}” needs a person's yes and does not say what it ${missing.join(' and ')}, so any change of the state takes ` +
      'that yes away, such as a letter in a search field. The agent then hears `gone on`, and the person is asked again.';
    return [{ code: 'yes-without-reads', severity: 'warning', affordance: id, message, remedy: REMEDY }];
  });
}
