/**
 * One action that a part declares when it is mounted. One job: judge what the part says, by the laws of the compiler and in
 * its words, and make the action of it. Authoring is authoring, in the map or on the page.
 */
import { detectSchema } from "footprintjs";
import type { WhereFilter } from "footprintjs";
import type { Affordance, NavigationGraphSpec } from "../atom/types.js";
import {
  GraphValidationError,
  checkLiteralHref,
  composeGuards,
  validateBlockedBecause,
  validateGuardShape,
  validateHumanDecides,
  validateObservability,
  validatePrincipalPolicy,
} from "../graph/guards.js";
import type { RegisteredActionDef } from "./action-group.js";
import { noInputFlag, schemaOf, takesNoInput } from "./expects.js";
// Judged by the module that owns the words, so this door and the compiler's door cannot come to accept different ones.
import { validateConcurrency } from "./single-flight.js";

/** Where on the map it stands. */
export interface Around {
  readonly page: string;
  readonly pages: NavigationGraphSpec["pages"];
  /** The conditions of the places that it stands in, from the outermost one on. */
  readonly guards: Record<string, unknown>[];
}

/**
 * Throws a {@link GraphValidationError} where the part says something that the map could not say either.
 * @param does What it does, in the words that the part has said when it came.
 * @param actionDef The part's own object and never a copy, as an object of a class would lose there what its class works out.
 */
export function mountedAction(qualifiedId: string, does: string | undefined, actionDef: Partial<RegisteredActionDef>, around: Around): Affordance {
  if (!does || !does.trim()) {
    throw new GraphValidationError(
      `mount-declared action '${qualifiedId}' needs a 'does'.`,
    );
  }
  if (actionDef.when) {
    if (Object.keys(actionDef.when).length === 0) {
      throw new GraphValidationError(
        `mount-declared action '${qualifiedId}' has an empty when {} — omit it.`,
      );
    }
    validateGuardShape(
      `mount-declared action '${qualifiedId}' when`,
      actionDef.when as Record<string, unknown>,
    );
  }
  if (actionDef.goTo && !around.pages[actionDef.goTo]) {
    throw new GraphValidationError(
      `mount-declared action '${qualifiedId}' goTo unknown page '${actionDef.goTo}'.`,
    );
  }
  // The sentinel is read BEFORE detectSchema, which would otherwise judge the
  // author's explicit "no input" an unrecognized schema and refuse it.
  if (
    actionDef.input !== undefined &&
    !takesNoInput(actionDef.input) &&
    detectSchema(actionDef.input) === "none"
  ) {
    throw new GraphValidationError(
      `mount-declared action '${qualifiedId}' has an unrecognized input schema — pass a Zod schema, a ` +
        `JSON Schema object, a validator with .safeParse/.parse, or the string 'none' for an action that ` +
        `takes no input.`,
    );
  }
  if (actionDef.enabledWhen) {
    if (Object.keys(actionDef.enabledWhen).length === 0) {
      throw new GraphValidationError(
        `mount-declared action '${qualifiedId}' has an empty enabledWhen {} — omit it.`,
      );
    }
    validateGuardShape(
      `mount-declared action '${qualifiedId}' enabledWhen`,
      actionDef.enabledWhen as Record<string, unknown>,
    );
  }
  if (actionDef.verify && typeof actionDef.verify !== "function") {
    if (Object.keys(actionDef.verify).length === 0) {
      throw new GraphValidationError(
        `mount-declared action '${qualifiedId}' has an empty verify {} — it could only ever refuse. Omit it.`,
      );
    }
    validateGuardShape(
      `mount-declared action '${qualifiedId}' verify`,
      actionDef.verify as Record<string, unknown>,
    );
  }
  // Authoring is authoring, at either door: the object form is judged here in
  // the compiler's own words (one shared sentence, one owner apiece), and the
  // function form is a reader, refused at READ time instead.
  if (
    actionDef.blockedBecause !== undefined &&
    typeof actionDef.blockedBecause !== "function"
  ) {
    validateBlockedBecause(
      `mount-declared action '${qualifiedId}'`,
      actionDef.blockedBecause,
    );
  }
  // The same law in the same words at this door too — a decision that belongs
  // to a person is a declaration, and authoring is authoring wherever it
  // happens.
  if (actionDef.humanDecides !== undefined) {
    validateHumanDecides(
      `mount-declared action '${qualifiedId}'`,
      actionDef.humanDecides,
    );
  }
  // And the two enforceable declarations, in the compiler's own words: a
  // policy about who may act, and the app's answer to how the effect is seen.
  if (actionDef.principalPolicy !== undefined) {
    validatePrincipalPolicy(
      `mount-declared action '${qualifiedId}'`,
      actionDef.principalPolicy,
    );
  }
  if (actionDef.observability !== undefined) {
    validateObservability(
      `mount-declared action '${qualifiedId}'`,
      actionDef.observability,
      {
        verify: actionDef.verify !== undefined,
        destination: actionDef.goTo !== undefined,
      },
    );
  }
  // And the concurrency vocabulary, judged by the module that owns it — so a
  // misspelled mode cannot be refused at one authoring door and quietly
  // accepted at the other.
  if (actionDef.concurrency !== undefined) {
    validateConcurrency(
      `mount-declared action '${qualifiedId}'`,
      actionDef.concurrency,
    );
  }
  // Never-trap BUILD gate at the mount door too: authoring is authoring
  // whether it happens in the def or at registration — same law, same words.
  if (actionDef.binding?.kind === "url") {
    checkLiteralHref(
      `mount-declared action '${qualifiedId}'`,
      actionDef.binding.href,
    );
  }
  const guard = composeGuards(qualifiedId, [
    ...around.guards,
    ...(actionDef.when ? [actionDef.when as Record<string, unknown>] : []),
  ]) as WhereFilter | undefined;
  return Object.freeze({
    id: qualifiedId,
    on: [around.page],
    description: does,
    binding: actionDef.binding
      ? structuredClone(actionDef.binding)
      : undefined,
    guard,
    effect:
      actionDef.writes || actionDef.reads || actionDef.goTo
        ? {
            ...(actionDef.writes ? { writes: [...actionDef.writes] } : {}),
            ...(actionDef.reads ? { reads: [...actionDef.reads] } : {}),
            ...(actionDef.goTo ? { navigatesTo: actionDef.goTo } : {}),
          }
        : undefined,
    schema: schemaOf(actionDef.input),
    ...noInputFlag(actionDef.input),
    ...(actionDef.enabledWhen
      ? { enabledWhen: structuredClone(actionDef.enabledWhen) }
      : {}),
    // Same split the compile door takes: a reader by reference, a written
    // sentence cloned so the overlay owns its bytes.
    ...(actionDef.blockedBecause !== undefined
      ? {
          blockedBecause:
            typeof actionDef.blockedBecause === "function"
              ? actionDef.blockedBecause
              : structuredClone(actionDef.blockedBecause),
        }
      : {}),
    // A predicate stays by reference (it is code, like a validator); a
    // declarative contract is cloned, so the overlay owns its bytes.
    ...(actionDef.verify
      ? {
          verify:
            typeof actionDef.verify === "function"
              ? actionDef.verify
              : structuredClone(actionDef.verify),
        }
      : {}),
    // Carried verbatim onto the overlay affordance, cloned so it owns its
    // bytes — the compile door's own line, one door over.
    ...(actionDef.humanDecides !== undefined
      ? { humanDecides: structuredClone(actionDef.humanDecides) }
      : {}),
    // The compile door's own two lines, one door over: a policy is bytes the
    // overlay owns, a word is a word.
    ...(actionDef.principalPolicy !== undefined
      ? { principalPolicy: structuredClone(actionDef.principalPolicy) }
      : {}),
    ...(actionDef.observability !== undefined
      ? { observability: actionDef.observability }
      : {}),
    // Cloned onto the overlay, the compile door's own line one door over: an
    // enforcement rule the overlay owns cannot be widened by an app editing
    // the declaration object it registered with.
    ...(actionDef.concurrency !== undefined
      ? { concurrency: structuredClone(actionDef.concurrency) }
      : {}),
    highEffect: actionDef.confirm ?? false,
    role: actionDef.role ?? (actionDef.goTo ? "next" : "action"),
    descriptionSource: "registration",
  }) as Affordance;
}
