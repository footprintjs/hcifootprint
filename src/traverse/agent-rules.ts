/**
 * What holds back an agent: `confirm` and `principalPolicy`, as the mounted parts say them beside their functions.
 *
 * One job: a part can bring its function to an action that is declared already, in the map or by another part. The
 * declaration stays the one that is served. But a rule that came with a function must not be lost on the way, so all of
 * them count together, for as long as their parts are there. A part can add a rule and never take one away.
 *
 * Only an agent is held to them. A person, and the app itself, go by the declaration alone (`answersForItself`).
 */
import type { ActorKind, Affordance, Principal, PrincipalPolicy } from '../atom/types.js';
import { validatePrincipalPolicy } from '../graph/guards.js';
import type { RegisteredActionDef } from './nav-session.js';

/** The two things that a part can say to hold back an agent. */
export type SaidRules = Pick<RegisteredActionDef, 'confirm' | 'principalPolicy'>;

/** The same two, as the gates and the served row read them. */
export type HeldTo = Pick<Affordance, 'highEffect' | 'principalPolicy'>;

interface Rule {
  readonly confirm: boolean;
  readonly policy: PrincipalPolicy | undefined;
}

/** A person, or the app itself. Everybody else is held to the rules, known or not. */
export const answersForItself = (source: Principal): boolean => source === 'user' || source === 'system';

export class AgentRules {
  /** By action, and there by the registration that said it. */
  readonly #said = new Map<string, Map<string, Rule>>();

  /**
   * Keeps what a registration says now, in place of what it said before. A policy that cannot be read or copied is
   * refused, and then the rule from before stays.
   */
  set(actionId: string, group: string, { confirm, principalPolicy }: SaidRules): void {
    if (principalPolicy !== undefined) validatePrincipalPolicy(`mounted action '${actionId}'`, principalPolicy);
    const rule: Rule = { confirm: Boolean(confirm), policy: structuredClone(principalPolicy) };
    this.#take(actionId, group);
    if (!rule.confirm && rule.policy === undefined) return;
    this.#said.set(actionId, (this.#said.get(actionId) ?? new Map<string, Rule>()).set(group, rule));
  }

  /** Takes back all that a registration said, and leaves what others said. */
  drop(group: string): void {
    for (const actionId of this.#said.keys()) this.#take(actionId, group);
  }

  #take(actionId: string, group: string): void {
    const rules = this.#said.get(actionId);
    if (rules?.delete(group) && rules.size === 0) this.#said.delete(actionId);
  }

  /** The declaration's own two, and on top of them those of every part. */
  strictest(declared: Affordance): HeldTo {
    const rules = this.#said.get(declared.id);
    if (rules === undefined) return declared;
    const said = [...rules.values()];
    const policies = said.flatMap(({ policy }) => (policy === undefined ? [] : [policy]));
    return {
      highEffect: declared.highEffect || said.some(({ confirm }) => confirm),
      principalPolicy: policies.length === 0 ? declared.principalPolicy : together(declared.principalPolicy, policies),
    };
  }
}

const EVERYBODY: readonly ActorKind[] = ['human', 'agent', 'system'];

function together(declared: PrincipalPolicy | undefined, said: readonly PrincipalPolicy[]): PrincipalPolicy {
  const all = declared === undefined ? said : [declared, ...said];
  const decisionOwner = all.find((policy) => policy.decisionOwner !== undefined)?.decisionOwner;
  const lists = all.flatMap(({ mayInvoke }) => (mayInvoke === undefined ? [] : [mayInvoke]));
  const forAgents = lists.every((list) => list.includes('agent'));
  return {
    // The others stay on the list as the declaration has them, because that is what they are held to.
    ...(lists.length === 0
      ? {}
      : { mayInvoke: (declared?.mayInvoke ?? EVERYBODY).filter((kind) => kind !== 'agent' || forAgents) }),
    ...(decisionOwner === undefined ? {} : { decisionOwner }),
    ...(all.some((policy) => policy.requiresHumanApproval) ? { requiresHumanApproval: true } : {}),
  };
}
