import type { ActionDef } from '../tree/types.js';

/** One named input or output an action declares, by governed kind. */
export interface ActionChannel {
  readonly kind: string;
  readonly schema?: unknown;
}

/**
 * Everything true of an action wherever it appears: the words an agent reads,
 * what it takes, what it changes, and who may do it.
 *
 * These are the map's own action facts. How to reach the control (`binding`) is
 * absent, because that belongs to each live button: `connectAction()` locators.
 */
export interface ActionCardFacts extends Omit<ActionDef, 'binding' | 'input'> {
  /**
   * What a caller sends: a schema or validator, or `'none'` for an action that
   * takes nothing. Left out, the action takes a payload nobody has described.
   */
  input?: 'none' | object;
  /** Named inputs a plan may fill from an earlier step or ask a person for. */
  needs?: Readonly<Record<string, ActionChannel & { readonly from?: string }>>;
  /** The kind of value the action hands back. */
  produces?: ActionChannel;
}

/** What a card said about its input. `undefined`: it did not say, so a payload is expected and not described. */
export type ActionCardInput = ActionCardFacts['input'];

declare const ACTION_CARD_INPUT: unique symbol;

/**
 * One action, described once. Made by `actionCard()`, listed by a map under
 * `cards:`, and given a function by `defineAction()`. A copy of a card is not a
 * card: both sides hold the same one, which is how they cannot disagree.
 */
export type ActionCard<Id extends string = string, Input extends ActionCardInput = ActionCardInput> = Readonly<ActionCardFacts> & {
  readonly id: Id;
  /** Type-only: what the card's `input` said, so its function can be checked against it. */
  readonly [ACTION_CARD_INPUT]: Input;
};
