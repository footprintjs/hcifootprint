/**
 * What is said beside a function that joins an action which is declared already. The declaration stays the one that is
 * served. Two things count beside it: the rules for an agent (agent-rules.ts), and, where no map but another part has
 * declared it, what this part says that it does (said-by-parts.ts).
 *
 * It travels under a key that is no public option: with the function into `registerActions`, and into the handle that
 * comes back, for a rule said later. The key is a shared symbol, and the live source spells it for itself
 * (graph/sources/from-live-store.ts): that file imports no values, and it can come from another bundle than the session.
 */
import type { RegisteredActionDef } from './action-group.js';
import type { SaidRules } from './agent-rules.js';

const GIVEN = Symbol.for('hcifootprint.given-with');

/** The part's own object, never a copy: a rule can be worked out by it. */
type Given = Partial<RegisteredActionDef>;

/** The options that connect one function to a declared action, and keep what it came with. */
export const joining = (name: string, def: Given & Required<Pick<Given, 'handler'>>) => ({
  handlers: { [name]: def.handler },
  [GIVEN]: { [name]: def },
});

/** What came with the function of this name, if anything did. */
export const givenWith = (options: object | undefined, name: string): Given | undefined =>
  (options as { [GIVEN]?: Record<string, Given> } | undefined)?.[GIVEN]?.[name];

/** What the part itself says that its function does. Nothing, where it says none, or where its object fails at being read. */
export function ownWords(given: Given): string | undefined {
  try {
    const does: unknown = given.does;
    return typeof does === 'string' && does.trim() !== '' ? does : undefined;
  } catch {
    return undefined; // a mount that fails would take the button away from the person too
  }
}

/** The part of a handle that takes a rule said later. */
export const takesGiven = (take: (name: string, said: SaidRules) => void) => ({ [GIVEN]: take });
