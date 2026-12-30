/** What the scripted model says. One job: make each sentence of what the app has answered, and of nothing else. */
import type { Look } from 'foottrailjs';

import { STARTERS } from '../starters.js';
import type { Exchange } from './talk.js';

/** Everything went well: each action, in its order, with what is different since. */
export function allDone(exchanges: readonly Exchange[]): string {
  const steps = exchanges.filter(({ answer }) => 'step' in answer); // what only looks something up leaves none
  return ['Done, in this order:', ...steps.map(lineOf)].join('\n');
}

/** An action that the app did not do. */
export function notDone({ action, answer }: Exchange): string {
  if ('offers' in answer) return `The app told me nothing of ${action}, so I have stopped.`;
  if (answer.ended === undefined) return `I could not do ${action}, and it has changed nothing. ${blocked(answer.refused, answer.why)}`;
  return `I tried ${action}. It ended with "${answer.ended}": ${answer.why ?? 'the app gives no reason'}`;
}

/** An action that cannot be done now, and no button leads to it. */
export const noWayTo = (action: string, why: readonly unknown[] = ['it has not told me of it']): string =>
  `I cannot do ${action} now, so I have stopped. ${blocked('not now', why)}`;

/** What the person has to say first. */
export const tellMe = (missing: readonly string[]): string =>
  `The app wants to know this first: ${missing.join(' and ')}. Say it all in one sentence, such as:\n"${STARTERS[0]}"`;

/** What can be done now, and what stands in the way of the rest. */
export function offersIn({ offers, notNow, state }: Look): string {
  return [
    `You are on the page "${String(state.youAreOn)}". This can be done here now:`,
    ...offers.map(({ action, does }) => `  • ${action}: ${does}`),
    ...notNow.map(({ why, actions }) => `Not now (${why.map(wordOf).join(', ')}): ${actions.join(', ')}`),
  ].join('\n');
}

const blocked = (refused: string, why: readonly unknown[]) => `The app says "${refused}": ${why.map(wordOf).join(' ')}`;

/** A reason: a sentence as it is, and else the name of the rule. */
function wordOf(reason: unknown): string {
  if (typeof reason === 'string') return reason;
  const { reason: rule } = Object(reason) as { reason?: unknown };
  return typeof rule === 'string' ? rule : JSON.stringify(reason);
}

function lineOf({ action, answer }: Exchange): string {
  const changes = 'changes' in answer ? answer.changes : {};
  const news = changes === 'not known' ? [] : Object.entries(changes).map(([name, value]) => `${name} is ${String(value)}`);
  return `  • ${action}${news.length > 0 ? `: ${news.join(', ')}` : ''}`;
}
