/** What is read of an action before anybody has pressed it. One job: the words of the app, with what else it has said of it. */
import type { Affordance, PrincipalPolicy } from '../atom/types.js';

type Said = Pick<Affordance, 'description' | 'effect' | 'humanDecides'>;

/** Where it leads, and that it is for a person to decide or to do. The app says so, and nobody is stopped by it. */
export function doesOf({ description, effect, humanDecides }: Said, { mayInvoke, decisionOwner }: PrincipalPolicy = {}): string {
  const more = [
    effect?.navigatesTo !== undefined && `leads to the page ${JSON.stringify(effect.navigatesTo)}`,
    (humanDecides !== undefined || decisionOwner === 'human') && 'a person decides',
    mayInvoke?.includes('agent') === false && 'not meant for an agent',
  ].filter((each) => each !== false);
  return more.length > 0 ? `${description} (${more.join('; ')})` : description;
}
