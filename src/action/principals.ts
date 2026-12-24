/**
 * principals — who is asking, and what that principal may be offered.
 *
 * The principal belongs to the READER, never to a binding: one control may
 * be offered to a person while withheld from an agent. The verdict is
 * computed here so offer generation and invocation re-checking cannot
 * drift apart.
 * @internal
 */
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
import { checkPrincipalPolicy } from '../traverse/principal-policy.js';
import type { HumanReporting, ReadonlyActionDefinitionContract, ActionInputValidationDisposition, ActionDefinitionRef, ActionLifecycle, ActionInputSource } from './types.js';
import type { BindingRegistration } from '../registry/registry.js';

export function assertPrincipal(
  value: unknown,
  context: string,
): asserts value is Principal {
  if (
    value !== 'user' &&
    value !== 'agent' &&
    value !== 'system' &&
    value !== 'unknown'
  ) {
    throw new TypeError(
      `hcifootprint: ${context} principal must be user, agent, system, or unknown.`,
    );
  }
}

export function verdictForPrincipal(
  contract: ReadonlyActionDefinitionContract,
  principal: Principal,
): ReturnType<typeof checkPrincipalPolicy> {
  // The verdict reads ONE field (principal-policy.ts · checkPrincipalPolicy):
  // decisionOwner is disclosure that enforcement never reads, and
  // requiresHumanApproval is its own gate (needsRecordedApproval). Handing it
  // only mayInvoke is the whole question, not a narrowed one.
  const mayInvoke = contract.principal?.mayInvoke;
  const policy =
    mayInvoke === undefined ? undefined : { mayInvoke: [...mayInvoke] };
  return checkPrincipalPolicy({ policy, principal, enforcing: true });
}

/**
 * A connection's declared caller, checked ONCE where the developer is looking.
 * The contract is frozen and the principal fixed, so one verdict at connect is
 * sound; without it `invokedBy` would be a door past `principalPolicy.mayInvoke`.
 * `'unknown'` is refused: absence already says it, and one fact gets one way
 * to be said.
 */
export function assertInvokedBy(
  record: ActionDefinitionRecord,
  invokedBy: Principal | undefined,
): void {
  if (invokedBy === undefined) return;
  assertPrincipal(invokedBy, 'connectAction() invokedBy');
  if (invokedBy === 'unknown') {
    throw new TypeError(
      "hcifootprint: connectAction() invokedBy 'unknown' says nothing — omit invokedBy, and direct invocations are filed under 'unknown' already.",
    );
  }
  const verdict = verdictForPrincipal(record.contract, invokedBy);
  if (!verdict.ok) {
    throw new Error(
      `hcifootprint: connectAction() declares invokedBy '${invokedBy}', but action definition '${record.ref.definitionId}' may be invoked only by ${verdict.required.join(', ')}. A connection cannot file its invocations under a principal the definition refuses — connect it for an allowed principal, or offer it through runtime.forPrincipal() to the caller who may.`,
    );
  }
}

/** A connection says nothing rather than 'unknown'; absence is how that is said. */
export function declared(principal: Principal): Principal | undefined {
  return principal === 'unknown' ? undefined : principal;
}
