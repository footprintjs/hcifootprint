/**
 * What holds back an agent: `confirm` and `principalPolicy`, as the mounted parts say them beside their functions.
 *
 * One job: a part can bring its function to an action that is declared already, in the map or by another part. The
 * declaration stays the one that is served. But a rule that came with a function must not be lost on the way, so all of
 * them count together, for as long as their parts are there. A part can add a rule and never take one away: not one of
 * others, and not its own either, because the function it came with stays as well.
 *
 * Only an agent is held to them. A person, and the app itself, go by the declaration alone (`answersForItself`). So
 * nothing here ever throws: a mount that fails would take the button away from the person too.
 */
import type { ActorKind, Affordance, Principal, PrincipalPolicy } from '../atom/types.js';
import { validatePrincipalPolicy } from '../graph/guards.js';
import { errorText } from '../serve/error-text.js';

/** The two things that a part can say to hold back an agent. */
export interface SaidRules {
  readonly confirm?: boolean;
  readonly principalPolicy?: PrincipalPolicy;
}

/** The same two, as the gates and the served row read them. */
export type HeldTo = Pick<Affordance, 'highEffect' | 'principalPolicy'>;

/** What it comes to for an agent. Plain facts and no copy of the app's object, which can be a proxy or hold anything. */
interface Rule {
  /** It asks before it acts (`confirm`). */
  readonly asks: boolean;
  /** It needs a yes on record (`requiresHumanApproval`). */
  readonly approval: boolean;
  /** Whether its list lets an agent in. None where it gave no list. */
  readonly letsIn?: boolean;
  readonly owner?: PrincipalPolicy['decisionOwner'];
  /** Why it could not be read. */
  readonly unreadable?: string;
}

/** A person, or the app itself. Everybody else is held to the rules, known or not. */
export const answersForItself = (source: Principal): boolean => source === 'user' || source === 'system';

export class AgentRules {
  /** By action, and there by the registration that said it. */
  readonly #said = new Map<string, Map<string, Rule>>();
  /** The actions that came with something that cannot be read. A list can bring it with every row, and once is enough. */
  readonly #told = new Set<string>();
  readonly #warn: (message: string) => void;

  constructor(warn: (message: string) => void) {
    this.#warn = warn;
  }

  /** Adds what a registration says to what it said before. What cannot be read lets no agent in, and is told. */
  add(actionId: string, group: string, said: SaidRules): void {
    const rule = read(actionId, said);
    if (rule === undefined) return;
    const rules = this.#said.get(actionId) ?? new Map<string, Rule>();
    const before = rules.get(group);
    this.#said.set(actionId, rules.set(group, before === undefined ? rule : both(before, rule)));
    if (rule.unreadable === undefined || this.#told.has(actionId)) return;
    this.#told.add(actionId);
    this.#warn(
      `hcifootprint: '${actionId}' came with a confirm or a principalPolicy that cannot be read. Its function is ` +
        `connected, but it counts as closed to agents (a mayInvoke without 'agent') as long as the part that brought ` +
        `it is mounted. With enforcePrincipalPolicy: true the press of an agent is refused. ${rule.unreadable}`,
    );
  }

  /** Takes back all that a registration said, and leaves what others said. */
  drop(group: string): void {
    for (const [actionId, rules] of this.#said)
      if (rules.delete(group) && rules.size === 0) this.#said.delete(actionId);
  }

  /** The declaration's own two, and on top of them those of every part. */
  strictest(declared: Affordance): HeldTo {
    const rules = this.#said.get(declared.id);
    if (rules === undefined) return declared;
    const { asks, approval, letsIn, owner } = [...rules.values()].reduce(both);
    const { mayInvoke, decisionOwner = owner, requiresHumanApproval = false } = declared.principalPolicy ?? {};
    return {
      highEffect: declared.highEffect || asks,
      principalPolicy: {
        // The others stay on the list as the declaration has them, because that is what they are held to.
        mayInvoke: letsIn === undefined ? mayInvoke : (mayInvoke ?? EVERYBODY).filter((kind) => kind !== 'agent' || letsIn),
        decisionOwner,
        requiresHumanApproval: requiresHumanApproval || approval,
      },
    };
  }
}

const EVERYBODY: ActorKind[] = ['human', 'agent', 'system'];

const both = (one: Rule, other: Rule): Rule => ({
  asks: one.asks || other.asks,
  approval: one.approval || other.approval,
  letsIn: one.letsIn === false || other.letsIn === false ? false : (one.letsIn ?? other.letsIn),
  owner: one.owner ?? other.owner,
});

/** Nothing, where a part says nothing. The app's object can fail at every read, so all of them are in the `try`. */
function read(actionId: string, said: SaidRules): Rule | undefined {
  let asks = true;
  try {
    asks = Boolean(said.confirm);
    const { principalPolicy } = said;
    if (principalPolicy === undefined) return asks ? { asks, approval: false } : undefined;
    validatePrincipalPolicy(`mounted action '${actionId}'`, principalPolicy);
    const { mayInvoke, decisionOwner: owner, requiresHumanApproval } = principalPolicy;
    return { asks, approval: requiresHumanApproval === true, letsIn: mayInvoke?.includes('agent'), owner };
  } catch (error) {
    return { asks, approval: true, letsIn: false, unreadable: errorText(error) };
  }
}
