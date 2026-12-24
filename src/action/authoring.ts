/**
 * authoring — refusals at the declaration door.
 *
 * Teaching sentences for authoring mistakes: a reader that is not a
 * function, a human-reporting record with the wrong shape, a contract
 * activation this runtime cannot honour. Caught where the developer is
 * looking, not three layers later.
 * @internal
 */
import type { ActionCard } from '../card/types.js';
import type { EnforcedLimits } from '../traverse/joined-actions.js';
import type {
  ActionAbandonmentAuthority,
  ActionBindingRef,
  ActionBindingSnapshot,
  ActionContractActivation,
  ActionDefinitionRecord,
  ActionEffectSettlement,
  ActionInvocation,
  ActionInvocationInput,
  ActionLateSettlement,
  ActionOffer,
  ActionOfferRef,
  ActionProgress,
  ActionProgressSnapshot,
  ActionTransitionRef,
  ActionTransitionSnapshot,
  BindingCoverage,
  DefinedAction,
} from './types.js';
import type { Binding, Principal } from '../atom/types.js';
import type { HumanReporting, ReadonlyActionDefinitionContract, ActionInputValidationDisposition, ActionDefinitionRef, ActionLifecycle, ActionInputSource } from './types.js';
import type { BindingRegistration } from '../registry/registry.js';

export function assertOptionalReader(
  value: unknown,
  field: string,
  context: string,
): void {
  if (value !== undefined && typeof value !== 'function') {
    throw new TypeError(
      `hcifootprint: ${context} ${field} must be a function when supplied.`,
    );
  }
}

export function assertHumanReporting(
  value: unknown,
  context: string,
): asserts value is HumanReporting | undefined {
  if (value !== undefined && value !== 'connection' && value !== 'sensor') {
    throw new TypeError(
      `hcifootprint: ${context} humanReporting must be connection or sensor.`,
    );
  }
}

/**
 * A `verified` verdict is meaningful only when the definition named what
 * authoritative evidence could prove the effect. Reads describe dependencies
 * and progress describes execution; neither proves that the effect settled.
 */
export function hasEvidenceBearingSettlement(
  settle: ReadonlyActionDefinitionContract['settle'],
): boolean {
  if (settle === undefined) return false;
  if (settle.writes !== undefined && settle.writes.length > 0) return true;
  if (settle.goTo !== undefined) return true;
  if (settle.verify !== undefined) return true;
  // A governed value of a declared kind proves the effect (2.6.0) — the
  // clause for an effect whose proof is a NEW thing, not a state key.
  if (settle.evidence !== undefined) return true;
  return (
    settle.observability !== undefined &&
    settle.observability !== 'unobservable'
  );
}

/**
 * A card may ask for things only a session does: judge state, wait for an
 * approval, refuse a repeat. On its own, a runtime says what it cannot do. A
 * joined runtime leaves them to its session, except a limit that session does
 * not enforce: a button nobody holds back is refused, never connected.
 */
export function assertContractActivation(
  card: ActionCard,
  activation: ActionContractActivation,
  enforced: EnforcedLimits | undefined,
  inputValidation: ActionInputValidationDisposition,
  /** The `settle.evidence` kind whose catalog schema this runtime can only
   *  carry for disclosure — undefined when it is enforced or absent. */
  evidenceDisclosureKind?: string,
): void {
  if (activation === 'disclosure') return;
  const needsApproval = card.principalPolicy?.requiresHumanApproval === true;
  const unchecked = inputValidation === 'disclosure';
  if (enforced !== undefined) {
    const past = unchecked ? enforced.uncheckedInput(card.input) : [];
    const loose = [
      ...(needsApproval && !enforced.declaredApproval ? ['principalPolicy.requiresHumanApproval'] : []),
      ...(past.length > 0 ? [`input (${past.join(', ')})`] : []),
    ];
    if (loose.length > 0) throw new Error(notEnforced(card.id, loose));
  }
  const facts = enforced === undefined ? sessionFacts(card, needsApproval, unchecked) : [];
  if (evidenceDisclosureKind !== undefined) {
    facts.push(`settle.evidence (the catalog schema of kind '${evidenceDisclosureKind}')`);
  }
  if (facts.length === 0) return;
  throw new Error(
    `hcifootprint: action '${card.id}' asks for ${facts.join(', ')}, which this framework-neutral runtime cannot activate. ` +
      `Join it to a session, createActionRuntime({ session }), and the session holds to the card. For an input or evidence ` +
      `schema without its own validator, provide inputSchemaAdapter. Or createActionRuntime({ contractActivation: 'disclosure' }) ` +
      `to opt in visibly to metadata-only behavior.`,
  );
}

function notEnforced(actionId: string, limits: readonly string[]): string {
  return (
    `hcifootprint: action '${actionId}' asks for ${limits.join(', ')}, which its session does not enforce. ` +
    `An agent could act past it. For requiresHumanApproval, create the session with { enforcePrincipalPolicy: true, ` +
    `requireHumanApproval: true }. For input, a session checks only the keys and simple types of a plain JSON Schema: ` +
    `give the card a validator of its own, or the runtime an inputSchemaAdapter. Or createActionRuntime({ session, ` +
    `contractActivation: 'disclosure' }) to say that the limit is only information.`
  );
}

function sessionFacts(card: ActionCard, needsApproval: boolean, unchecked: boolean): string[] {
  const facts: string[] = (['when', 'enabledWhen', 'verify', 'concurrency', 'freshness'] as const).filter(
    (fact) => card[fact] !== undefined,
  );
  if (card.confirm === true) facts.push('confirm');
  if (needsApproval) facts.push('principalPolicy.requiresHumanApproval');
  if (unchecked) facts.push('input');
  return facts;
}

/** Capture the validator method once for this binding generation. */
