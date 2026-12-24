/**
 * laws — what every description of an action must obey, wherever it is written.
 *
 * One owner for two doors: an action described in place on the map, and one
 * described on a card. What only the map can judge (does this page exist, can
 * these guards ever meet) stays with the map.
 * @internal
 */
import { detectSchema } from 'footprintjs';
import {
  GraphValidationError,
  validateBlockedBecause,
  validateGuardShape,
  validateHumanDecides,
  validateObservability,
  validatePrincipalPolicy,
} from '../graph/guards.js';
import { takesNoInput } from '../traverse/expects.js';
// The policy modules own their own vocabulary, so a new axis or scope cannot be
// added in one place and left unjudged in another.
import { validateFreshness } from '../traverse/freshness.js';
import { validateConcurrency } from '../traverse/single-flight.js';
import type { ActionCardFacts } from './types.js';

/** What both doors hand over: the facts, with whatever the author wrote as the input. */
type WrittenFacts = Omit<ActionCardFacts, 'input' | 'needs' | 'produces'> & { input?: unknown };

/** What an empty filter would COST, per field — the half of the sentence that teaches. */
const EMPTY_FILTER_COST = {
  when: 'nothing it guards could ever be offered',
  enabledWhen: 'the control could only ever be disabled',
  verify: 'the action could only ever refuse',
} as const;

/**
 * An empty filter, refused at the compiler door.
 *
 * `field` is a PARAMETER rather than the baked-in word 'when' because the
 * correction has to name the author's own declaration: one shared sentence
 * ending "Omit 'when' entirely instead" was raised for `enabledWhen` and
 * `verify` too, sending a reader to delete a field that was not there. The
 * other authoring door (mount-declared actions) already names its own; this
 * makes both teach the same correction.
 */
export function rejectEmptyFilter(
  owner: string,
  field: keyof typeof EMPTY_FILTER_COST,
  filter: object,
): void {
  if (Object.keys(filter).length === 0) {
    throw new GraphValidationError(
      `${owner} has an empty ${field} {} — footprint's evaluator deliberately NEVER matches an empty ` +
        `filter (anti-vacuous-truth), so ${EMPTY_FILTER_COST[field]}. Omit '${field}' entirely instead.`,
    );
  }
}

/**
 * The facts themselves. `owner` is how the author named the thing ("action 'x'",
 * "card 'x'"), so the correction points at what they are looking at.
 */
export function validateActionFacts(owner: string, action: WrittenFacts): void {
  if (!action.does || !action.does.trim()) {
    throw new GraphValidationError(
      `${owner} needs a 'does' — it is the one authored string both the consumer and the LLM read.`,
    );
  }
  if (action.when) {
    rejectEmptyFilter(owner, 'when', action.when);
    validateGuardShape(`${owner} when`, action.when as Record<string, unknown>);
  }
  // The sentinel is read BEFORE detectSchema, which would otherwise judge the
  // author's explicit "no input" an unrecognized schema and refuse it.
  if (action.input !== undefined && !takesNoInput(action.input) && detectSchema(action.input) === 'none') {
    throw new GraphValidationError(
      `${owner} has an unrecognized input schema — pass a Zod schema, a JSON Schema object, ` +
        `a validator with .safeParse/.parse, or the string 'none' for an action that takes no input.`,
    );
  }
  if (action.enabledWhen) {
    rejectEmptyFilter(owner, 'enabledWhen', action.enabledWhen);
    validateGuardShape(`${owner} enabledWhen`, action.enabledWhen as Record<string, unknown>);
  }
  if (action.verify && typeof action.verify !== 'function') {
    rejectEmptyFilter(owner, 'verify', action.verify);
    validateGuardShape(`${owner} verify`, action.verify as Record<string, unknown>);
  }
  // The app's own reason, judged HERE for the object form only — a reader is
  // code, and what it answers does not exist until a row is assembled (read
  // time refuses it there, by the same rule, and warns once).
  if (action.blockedBecause !== undefined && typeof action.blockedBecause !== 'function') {
    validateBlockedBecause(owner, action.blockedBecause);
  }
  // A decision that belongs to a person, judged in the shared words both
  // authoring doors throw — same law, same sentence, one owner apiece.
  if (action.humanDecides !== undefined) {
    validateHumanDecides(owner, action.humanDecides);
  }
  // Who may act, whose choice it is — the same law in the same words at both
  // doors, and the 'user'/'human' correction lives inside it.
  if (action.principalPolicy !== undefined) {
    validatePrincipalPolicy(owner, action.principalPolicy);
  }
  // How the effect can be SEEN — judged for COHERENCE here (a postcondition
  // needs a verify, a navigation needs a destination), never for policy: no
  // session's effectPolicy is knowable at build.
  if (action.observability !== undefined) {
    validateObservability(owner, action.observability, {
      verify: action.verify !== undefined,
      destination: action.goTo !== undefined,
    });
  }
  // Freshness and concurrency are ENFORCING declarations, so a typo in one is
  // the worst kind of silence: the app believes a control is protected and it
  // is not. Both are refused here, at authoring, whether or not any session
  // ever turns enforcement on — the same door `enabledWhen` and `verify` are
  // judged at, and for the same reason.
  if (action.freshness !== undefined) validateFreshness(owner, action.freshness);
  if (action.concurrency !== undefined) {
    validateConcurrency(owner, action.concurrency);
  }
}
