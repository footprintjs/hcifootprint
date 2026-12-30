/**
 * principals — who is asking, and what that principal may be offered.
 *
 * The principal belongs to the READER, never to a binding: one control may
 * be offered to a person while withheld from an agent. The verdict is
 * computed here so offer generation and invocation re-checking cannot
 * drift apart.
 * @internal
 */
import type { ActionDefinitionRecord, ReadonlyActionDefinitionContract } from './types.js';
import type { Principal } from '../atom/types.js';
import { answersForItself, checkPrincipalPolicy } from '../traverse/principal-policy.js';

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
  // requiresHumanApproval is a question of its own. Handing it only mayInvoke is
  // the whole question, not a narrowed one.
  const mayInvoke = contract.principal?.mayInvoke;
  const policy =
    mayInvoke === undefined ? undefined : { mayInvoke: [...mayInvoke] };
  return checkPrincipalPolicy({ policy, principal, enforcing: true });
}

/**
 * A connection's declared caller, checked ONCE where the developer is looking.
 * The contract is frozen and the principal fixed, so one verdict at connect is
 * sound; without it `invokedBy` would be a door past `principal.mayInvoke`.
 * `'unknown'` is refused: absence already says it, and one fact gets one way
 * to be said. `'agent'` is refused: an agent has no direct door to a connection.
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
  if (invokedBy === 'agent') {
    throw new TypeError(
      "hcifootprint: connectAction() does not take invokedBy 'agent' — an agent does not press a connection itself. It asks through an action list (joinLiveControls).",
    );
  }
  const verdict = verdictForPrincipal(record.contract, invokedBy);
  if (!verdict.ok) {
    throw new Error(
      `hcifootprint: connectAction() declares invokedBy '${invokedBy}', but action definition '${record.ref.definitionId}' may be invoked only by ${verdict.required.join(', ')}. A connection cannot file its invocations under a principal the definition refuses — connect it for an allowed principal, or offer it through runtime.forPrincipal() to the caller who may.`,
    );
  }
}

/** Whether it needs the yes of a person first. Nobody is asked here: only an action list does that (`joinLiveControls`). */
export const needsYes = (contract: ReadonlyActionDefinitionContract, principal: Principal): boolean =>
  contract.principal?.requiresHumanApproval === true && !answersForItself(principal);

