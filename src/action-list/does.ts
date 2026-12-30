/** What is read of an action before anybody has pressed it. One job: the words of the app, with what else it has said of it. */
import type { PrincipalPolicy } from '../atom/types.js';
import type { Labelled } from './labels.js';

type Said = Pick<Labelled, 'description' | 'effect' | 'humanDecides' | 'now'>;

/**
 * Where it leads, that it is for a person to decide or to do, and what the app is doing with it just now. The app says so, and
 * nobody is stopped by it.
 */
export function doesOf({ description, effect, humanDecides, now }: Said, { mayInvoke, decisionOwner }: PrincipalPolicy = {}): string {
  const more = [
    effect?.navigatesTo !== undefined && `leads to the page ${JSON.stringify(effect.navigatesTo)}`,
    (humanDecides !== undefined || decisionOwner === 'human') && 'a person decides',
    mayInvoke?.includes('agent') === false && 'not meant for an agent',
    now !== undefined && `now: ${now}`,
  ].filter((each) => each !== false);
  return more.length > 0 ? `${description} (${more.join('; ')})` : description;
}
