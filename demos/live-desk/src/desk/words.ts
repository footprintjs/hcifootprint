/** What the one list says, as a person reads it. One job: the words. Nothing is added to them, and nothing is explained. */
import type { Look } from 'foottrailjs';

/** The name of the session's rule that a reason comes from. A sentence of the app has none. */
export function ruleOf(reason: unknown): string | undefined {
  const { reason: rule } = Object(reason) as { reason?: unknown };
  return typeof rule === 'string' ? rule : undefined;
}

/** A reason: in the words of the app when it has some, and else by the name of the session's rule. */
export function wordOf(reason: unknown): string {
  if (typeof reason === 'string') return reason;
  const { blockedBecause } = Object(reason) as { blockedBecause?: { says: string } };
  return blockedBecause?.says ?? ruleOf(reason) ?? JSON.stringify(reason);
}

/** What can be done now, and what stands in the way of the rest. */
export function offersIn({ offers, notNow, state }: Look): string {
  return [
    `You are on the page "${String(state.youAreOn)}". This can be done here now:`,
    ...offers.map(({ action, does }) => `  • ${action}: ${does}`),
    ...notNow.map(({ why, actions }) => `Not now (${why.map(wordOf).join(', ')}): ${actions.join(', ')}`),
  ].join('\n');
}
