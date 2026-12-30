/**
 * lost-rules — a rule that comes with a function, while the action is declared without it. Nobody keeps to it, so the
 * app has to hear of that. (`confirm` and `principalPolicy` do count there: agent-rules.ts.)
 * @internal
 */
import type { Affordance } from '../atom/types.js';
import type { RegisteredActionDef } from './action-group.js';
import { scopeOf } from './single-flight.js';

/** What holds back whoever presses, and what the declaration has of it, also where that goes without saying. */
const DECLARED = {
  when: ({ guard }: Affordance) => guard,
  enabledWhen: ({ enabledWhen }: Affordance) => enabledWhen,
  concurrency: ({ concurrency }: Affordance) => ({ mode: 'parallel', ...concurrency, scope: scopeOf(concurrency) }),
  verify: ({ verify }: Affordance) => verify,
};
type Rule = keyof typeof DECLARED;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Does it say anything that the declaration lacks, or has otherwise? The declaration may say more: a guard holds what is asked around the action too. */
function isLost(said: unknown, declared: unknown): boolean {
  if (said === undefined || said === declared) return false;
  if (typeof said === 'function') return true;
  if (!isRecord(said)) return JSON.stringify(said) !== JSON.stringify(declared);
  return Object.entries(said).some(([word, value]) => isLost(value, isRecord(declared) ? declared[word] : undefined));
}

/** What the app is told of the rules that are lost. Nothing where none is, or where the part's object fails at being read. */
export function lostRules(given: Partial<RegisteredActionDef>, action: Affordance): string | undefined {
  try {
    const lost = (Object.keys(DECLARED) as Rule[]).filter((rule) => given[rule] && isLost(given[rule], DECLARED[rule](action)));
    if (lost.length === 0) return undefined;
    return (
      `hcifootprint: A function for '${action.id}' came with ${lost.map((rule) => `\`${rule}\``).join(', ')}, but the action is ` +
      `declared without that. So that does nothing. Say it where the action is declared, such as in the map.`
    );
  } catch {
    return undefined; // a mount that fails would take the button away from the person too
  }
}
