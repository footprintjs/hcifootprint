/**
 * lost-rules — a rule that comes with a function, while the action is declared without it. Nobody keeps to it, so the
 * app has to hear of that. (`confirm` and `principalPolicy` do count there: agent-rules.ts.)
 * @internal
 */
import type { Affordance, ConcurrencyPolicy } from '../atom/types.js';
import type { RegisteredActionDef } from './action-group.js';
import { scopeOf } from './single-flight.js';

type Said = Partial<RegisteredActionDef>;

/** Whether the declaration lacks what a part says. One line for each rule that holds back whoever presses. */
const LACKS = {
  when: ({ when }: Said, { guard }: Affordance) => isLost(when, guard),
  enabledWhen: (said: Said, { enabledWhen }: Affordance) => isLost(said.enabledWhen, enabledWhen),
  concurrency: (said: Said, { concurrency }: Affordance) => isLost(inFull(said.concurrency), inFull(concurrency)),
  verify: (said: Said, { verify }: Affordance) => isLost(said.verify, verify),
  // Whether two checkers say the same cannot be seen, and each row may bring its own. So it is enough that there is one.
  input: (_: Said, { schema, noInput }: Affordance) => schema === undefined && !noInput,
};
type Rule = keyof typeof LACKS;

/** With what goes without saying. */
const inFull = (policy: ConcurrencyPolicy | undefined) => ({ mode: 'parallel', ...policy, scope: scopeOf(policy) });

/** Only a plain object has parts to be compared. A Date has none, and would look like nothing at all. */
const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** As text, also a number that JSON cannot write. */
const textOf = (value: unknown) => JSON.stringify(value, (_, part: unknown) => (typeof part === 'bigint' ? `${part}n` : part));

/** Does it say anything that the declaration lacks, or has otherwise? The declaration may say more: a guard holds what is asked around the action too. */
function isLost(said: unknown, declared: unknown): boolean {
  if (said === declared) return false;
  if (!isPlain(said)) return typeof said === 'function' || textOf(said) !== textOf(declared);
  return Object.entries(said).some(([word, value]) => !isPlain(declared) || !(word in declared) || isLost(value, declared[word]));
}

/** What the app is told of the rules that are lost. Nothing where none is, or where the part's object fails at being read. */
export function lostRules(given: Said, action: Affordance): string | undefined {
  try {
    const lost = (Object.keys(LACKS) as Rule[]).filter((rule) => given[rule] && LACKS[rule](given, action));
    if (lost.length === 0) return undefined;
    return (
      `hcifootprint: A function for '${action.id}' came with ${lost.map((rule) => `\`${rule}\``).join(', ')}, but the action is ` +
      `declared without that. So that does nothing. Say it where the action is declared, such as in the map.`
    );
  } catch {
    return undefined; // a mount that fails would take the button away from the person too
  }
}
