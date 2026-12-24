/**
 * ONE ACTION, JUDGED AND COMPILED — the same rules whether it is declared in the
 * graph or by a component when it mounts. Every mistake the runtime would swallow
 * dies here, and what comes out is owned by the graph: cloned from the author's
 * object, and frozen, so no served row can be used to edit it.
 */
import { detectSchema } from 'footprintjs';
import type { WhereFilter } from 'footprintjs';
import type { Affordance, CanonicalRole } from '../atom/types.js';
import { GraphValidationError, checkLiteralHref, composeGuards, validateBlockedBecause, validateGuardShape, validateHumanDecides, validateObservability, validatePrincipalPolicy } from '../graph/guards.js';
import { validateFreshness } from '../traverse/freshness.js';
import { noInputFlag, schemaOf, takesNoInput } from '../traverse/expects.js';
import { validateConcurrency } from '../traverse/single-flight.js';
import type { ActionDef } from './types.js';

export interface ActionContext {
  /** How a refusal names it: `action 'cart.pay'`. */
  subject: string;
  /** Qualified id. */
  id: string;
  /** The pages it is offered on. */
  on: readonly string[];
  /** The `when` of every ancestor, outermost first. */
  guardChain: readonly WhereFilter[];
  /** The pages this graph has, for judging `goTo`. */
  pages: Readonly<Record<string, unknown>>;
  descriptionSource: Affordance['descriptionSource'];
}

export function compileAction(
  action: ActionDef,
  { subject, id, on, guardChain, pages, descriptionSource }: ActionContext,
): Affordance {
  if (id === 'leave-journey' || id.endsWith('.leave-journey')) {
    throw new GraphValidationError(
      `action name 'leave-journey' is reserved — it is the synthetic escape tool served while a journey frame is open.`,
    );
  }
  if (!action.does || !action.does.trim()) {
    throw new GraphValidationError(
      `${subject} needs a 'does' — it is the one authored string both the consumer and the LLM read.`,
    );
  }
  if (action.when) {
    rejectEmptyFilter(subject, 'when', action.when);
    validateGuardShape(`${subject} when`, action.when as Record<string, unknown>);
  }
  if (action.goTo && !Object.hasOwn(pages, action.goTo)) {
    throw new GraphValidationError(
      `${subject} goTo unknown page '${action.goTo}'. Known pages: ${Object.keys(pages).join(', ')}.`,
    );
  }
  // The sentinel is read BEFORE detectSchema, which would otherwise judge the
  // author's explicit "no input" an unrecognized schema and refuse it.
  if (action.input !== undefined && !takesNoInput(action.input) && detectSchema(action.input) === 'none') {
    throw new GraphValidationError(
      `${subject} has an unrecognized input schema — pass a Zod schema, a JSON Schema object, ` +
        `a validator with .safeParse/.parse, or the string 'none' for an action that takes no input.`,
    );
  }
  if (action.enabledWhen) {
    rejectEmptyFilter(subject, 'enabledWhen', action.enabledWhen);
    validateGuardShape(`${subject} enabledWhen`, action.enabledWhen as Record<string, unknown>);
  }
  if (action.verify && typeof action.verify !== 'function') {
    rejectEmptyFilter(subject, 'verify', action.verify);
    validateGuardShape(`${subject} verify`, action.verify as Record<string, unknown>);
  }
  // The app's own reason, judged HERE for the object form only — a reader is
  // code, and what it answers does not exist until a row is assembled (read
  // time refuses it there, by the same rule, and warns once).
  if (action.blockedBecause !== undefined && typeof action.blockedBecause !== 'function') {
    validateBlockedBecause(subject, action.blockedBecause);
  }
  // A decision that belongs to a person, judged in the shared words both
  // authoring doors throw — same law, same sentence, one owner apiece.
  if (action.humanDecides !== undefined) {
    validateHumanDecides(subject, action.humanDecides);
  }
  // Who may act, whose choice it is — the same law in the same words at both
  // doors, and the 'user'/'human' correction lives inside it.
  if (action.principalPolicy !== undefined) {
    validatePrincipalPolicy(subject, action.principalPolicy);
  }
  // How the effect can be SEEN — judged for COHERENCE here (a postcondition
  // needs a verify, a navigation needs a destination), never for policy: no
  // session's effectPolicy is knowable at build.
  if (action.observability !== undefined) {
    validateObservability(subject, action.observability, {
      verify: action.verify !== undefined,
      destination: action.goTo !== undefined,
    });
  }
  // Freshness and concurrency are ENFORCING declarations, so a typo in one is
  // the worst kind of silence: the app believes a control is protected and it
  // is not. Both are refused here, at authoring, whether or not any session
  // ever turns enforcement on — the same door `enabledWhen` and `verify` are
  // judged at, and for the same reason.
  if (action.freshness !== undefined) validateFreshness(subject, action.freshness);
  if (action.concurrency !== undefined) {
    validateConcurrency(subject, action.concurrency);
  }
  // Never-trap BUILD gate, url half: a paramful href can NEVER materialise,
  // so it dies here — which also makes "a journey whose entry step's gesture
  // is such a url" unconstructable, since every static action passes this door.
  if (action.binding?.kind === 'url') checkLiteralHref(subject, action.binding.href);
  const guard = composeGuards(id, [...guardChain, ...(action.when ? [action.when] : [])]) as
    | WhereFilter
    | undefined;
  const effect =
    action.writes || action.reads || action.goTo
      ? {
          ...(action.writes ? { writes: [...action.writes] } : {}),
          ...(action.reads ? { reads: [...action.reads] } : {}),
          ...(action.goTo ? { navigatesTo: action.goTo } : {}),
        }
      : undefined;
  return deepFreeze(
    {
      id,
      on: [...on],
      description: action.does,
      binding: action.binding ? structuredClone(action.binding) : undefined,
      guard,
      effect,
      schema: schemaOf(action.input),
      ...noInputFlag(action.input),
      ...(action.enabledWhen ? { enabledWhen: structuredClone(action.enabledWhen) } : {}),
      // The same by-reference/by-value split `verify` takes one line below,
      // for the same reason: a READER is code, and cloning it would clone
      // nothing that matters; a written sentence is bytes the graph owns.
      ...(action.blockedBecause !== undefined
        ? {
            blockedBecause:
              typeof action.blockedBecause === 'function'
                ? action.blockedBecause
                : structuredClone(action.blockedBecause),
          }
        : {}),
      // A predicate stays by reference (it is code, like a validator); a
      // declarative contract is cloned, so the compiled graph owns its bytes.
      ...(action.verify
        ? { verify: typeof action.verify === 'function' ? action.verify : structuredClone(action.verify) }
        : {}),
      // Compiled VERBATIM and cloned, `enabledWhen`'s exact path: authored on
      // the tree action, carried on the compiled affordance, owned by the
      // graph. A second path would be a second thing to keep true.
      ...(action.humanDecides !== undefined
        ? { humanDecides: structuredClone(action.humanDecides) }
        : {}),
      // Cloned and owned by the graph, `enabledWhen`'s exact path: these are
      // written declarations, not code, so the compiled affordance holds its
      // own bytes and a consumer editing the object they authored cannot widen
      // (or switch off) an enforcement rule after the graph was built.
      ...(action.freshness !== undefined ? { freshness: structuredClone(action.freshness) } : {}),
      ...(action.concurrency !== undefined
        ? { concurrency: structuredClone(action.concurrency) }
        : {}),
      // The same law one line further: a policy about WHO may act is bytes the
      // graph owns, so an author's later edit to the object they passed cannot
      // widen a list this session is enforcing.
      ...(action.principalPolicy !== undefined
        ? { principalPolicy: structuredClone(action.principalPolicy) }
        : {}),
      // A single word — nothing to clone, and nothing to widen.
      ...(action.observability !== undefined ? { observability: action.observability } : {}),
      highEffect: action.confirm ?? false,
      role: deriveRole(action),
      descriptionSource,
    },
    new Set(['schema', 'verify']), // live references stay by reference — ROOT level only
  ) as Affordance;
}

function deriveRole(action: ActionDef): CanonicalRole {
  if (action.role) return action.role;
  if (action.goTo) return 'next';
  return 'action';
}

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
  filter: WhereFilter,
): void {
  if (Object.keys(filter).length === 0) {
    throw new GraphValidationError(
      `${owner} has an empty ${field} {} — footprint's evaluator deliberately NEVER matches an empty ` +
        `filter (anti-vacuous-truth), so ${EMPTY_FILTER_COST[field]}. Omit '${field}' entirely instead.`,
    );
  }
}

/**
 * Freeze an object and every plain nested object/array. `skipKeys` (live
 * references like schema validators / instances selectors) applies at the ROOT
 * level ONLY — a state key that happens to be NAMED 'schema' deep inside a
 * guard still freezes.
 */
export function deepFreeze<T extends object>(value: T, skipKeys?: Set<string>): T {
  for (const [key, child] of Object.entries(value)) {
    if (skipKeys?.has(key)) continue;
    if (child && typeof child === 'object') deepFreeze(child as object);
  }
  return Object.freeze(value);
}
