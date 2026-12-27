/**
 * What is said beside a function that joins an action which is declared already. The declaration stays the one that is
 * served, and only the rules for an agent are read from it (agent-rules.ts).
 *
 * It travels under a key that is no public option: with the function into `registerActions`, and into the handle that
 * comes back, for a rule that changes later. The key is a shared symbol, and the live source spells it for itself
 * (graph/sources/from-live-store.ts): that file imports no values, and it can come from another bundle than the session.
 */
import type { ActionHandler } from '../registry/registry.js';
import type { SaidRules } from './agent-rules.js';

const GIVEN = Symbol.for('hcifootprint.given-with');

/** The options that connect one function to a declared action, and keep what it came with. */
export const joining = (name: string, def: SaidRules & { handler: ActionHandler }) => ({
  handlers: { [name]: def.handler },
  [GIVEN]: { [name]: def },
});

/** What came with the function of this name, if anything did. */
export const givenWith = (options: object | undefined, name: string): SaidRules | undefined =>
  (options as { [GIVEN]?: Record<string, SaidRules> } | undefined)?.[GIVEN]?.[name];

/** The part of a handle that takes a changed rule. */
export const takesGiven = (take: (name: string, said: SaidRules) => void) => ({ [GIVEN]: take });
