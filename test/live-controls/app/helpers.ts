/** For the tests: a server that answers when it is told to, and the trail in short lines. */
import { createActions, type Trail } from 'foottrailjs';
import type { Reply, Server } from './actions.js';

export type Agent = ReturnType<ReturnType<typeof createActions>['agent']>;
export type Heard = Awaited<ReturnType<Agent['ask']>>;

/** All that is only a promise away has happened. */
export const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

export function createServer() {
  const waiting: { readonly answer: (reply: Reply) => void; readonly breaks: (error: Error) => void }[] = [];
  const server: Server = () => new Promise((answer, breaks) => void waiting.push({ answer, breaks }));
  return {
    server,
    asked: () => waiting.length,
    /** Answers the oldest one that waits. */
    async replies(reply: Reply | Error): Promise<void> {
      const { answer, breaks } = waiting.shift()!;
      if (reply instanceof Error) breaks(reply);
      else answer(reply);
      await settled();
    },
  };
}
export const YES: Reply = { ok: true, receipt: 'R-1' };
export const NO: Reply = { ok: false, reason: 'Too much for one order.' };

/** One line for each step: who, what, how it ended, what it changed. `?` behind it: nobody has said all of that. */
export const linesOf = (trail: Pick<Trail, 'steps'>): string[] =>
  trail
    .steps()
    .filter(({ action }) => action !== 'joined')
    .map(({ action, by, ended, why, changed, incomplete }) =>
      `${by.kind} ${action}: ${ended}${why ? ` (${why})` : ''} [${changed.join(', ')}]${incomplete?.includes('changed') ? '?' : ''}`,
    );
/** What an agent gets to hear, in short. */
export function shortOf(heard: Heard): unknown[] {
  if (heard.refused) return [heard.refused, ...heard.why];
  return [heard.ended, heard.changes, ...(heard.why ? [heard.why] : [])];
}
