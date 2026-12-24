/**
 * card-contract — a card and a definition's proof, read as the one contract the
 * runtime works from. The only place either is turned into it.
 * @internal
 */
import type { ActionCard } from '../card/types.js';
import { GraphValidationError } from '../graph/guards.js';
import type { ActionInvocationMode, ReadonlyActionDefinitionContract } from './types.js';
import type { ActionProof } from './settle-types.js';

/** How the function is called: as a listener if it says so, otherwise as the card's `input` says. */
export function invocationOf(owner: string, card: ActionCard, asked: unknown): ActionInvocationMode {
  if (asked === undefined) return card.input === 'none' ? 'inputless' : 'scalar';
  if (asked !== 'host') {
    throw new GraphValidationError(
      `${owner}: invocation may only be 'host', for a function that takes the listener's own arguments. ` +
        `Otherwise the card's input decides: 'none' takes nothing, anything else takes one payload.`,
    );
  }
  if (card.input !== undefined && card.input !== 'none') {
    throw new GraphValidationError(
      `${owner} declares host invocation for a card with an input schema. A listener receives its own ` +
        `arguments, not the card's input, so the schema would never be checked.`,
    );
  }
  return 'host';
}

export function contractOf(
  card: ActionCard,
  proof: ActionProof | undefined,
  invocation: ActionInvocationMode,
): ReadonlyActionDefinitionContract {
  const settle = group({
    writes: card.writes,
    reads: card.reads,
    goTo: card.goTo,
    verify: card.verify,
    observability: card.observability,
    ...proof,
  });
  return Object.freeze({
    does: card.does,
    invocation,
    ...present({
      inputSchema: invocation === 'host' ? undefined : card.input,
      guard: group({ when: card.when, enabledWhen: card.enabledWhen, blockedBecause: card.blockedBecause }),
      settle,
      principal: card.principalPolicy,
      needs: card.needs,
      produces: card.produces,
      role: card.role,
    }),
  }) as unknown as ReadonlyActionDefinitionContract;
}

/** Only what was said. */
function present(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

/** A group with nothing in it was not declared. */
function group(fields: Record<string, unknown>): object | undefined {
  const said = present(fields);
  return Object.keys(said).length === 0 ? undefined : Object.freeze(said);
}
