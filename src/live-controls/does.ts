/** What a control does. One job: the words of the app, with what else it has said and an agent has to know beforehand. */
import type { ReadonlyActionDefinitionContract } from '../action/types.js';

/** Nobody else can say what that is. */
export const OWN_INPUT = 'sends what stands in the control';

export interface Now {
  readonly bringsInput?: boolean;
  /** What the app is doing with it just now, in its own words. It stops nobody. */
  readonly busy?: string | undefined;
}

export function doesOf({ does, settle, principal }: ReadonlyActionDefinitionContract, { bringsInput, busy }: Now): string {
  const more = [
    settle?.goTo !== undefined && `leads to the page ${JSON.stringify(settle.goTo)}`,
    principal?.decisionOwner === 'human' && 'a person decides',
    bringsInput && OWN_INPUT,
    busy && `now: ${busy}`,
  ].filter(Boolean);
  return more.length > 0 ? `${does} (${more.join('; ')})` : does;
}
