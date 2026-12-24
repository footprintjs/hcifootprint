/**
 * card-places — where a map lists each card, and whether it may be there.
 *
 * Gathered while the tree is walked and compiled after it, because one card may
 * be listed on several pages and is still one action.
 * @internal
 */
import type { WhereFilter } from 'footprintjs';
import { isActionCard } from '../card/card.js';
import type { ActionCard } from '../card/types.js';
import { GraphValidationError } from '../graph/guards.js';
import type { MapNode } from './types.js';

interface CardPlace {
  readonly path: string;
  readonly page: string;
  readonly kind: MapNode['kind'];
  /** Every `when` from the page down to this node. */
  readonly chain: WhereFilter[];
}

export interface PlacedCard {
  readonly card: ActionCard;
  readonly paths: string[];
  readonly pages: string[];
  readonly chain: WhereFilter[];
}

export class CardPlaces {
  readonly #places = new Map<ActionCard, CardPlace[]>();

  /** Take a node's `cards:` list, refusing what is not a list of cards. */
  list(cards: unknown, place: CardPlace): void {
    if (cards === undefined) return;
    if (!Array.isArray(cards)) {
      throw new GraphValidationError(`'${place.path}' cards must be a list: cards: [inviteCard, closeCard].`);
    }
    for (const card of cards as unknown[]) {
      if (!isActionCard(card)) {
        throw new GraphValidationError(
          `'${place.path}' lists something that is not a card. Pass what actionCard() returned, exactly; ` +
            `a copy of a card is not the card. An action described in place goes under 'actions:'.`,
        );
      }
      const places = this.#places.get(card) ?? [];
      if (places.some(({ path }) => path === place.path)) {
        throw new GraphValidationError(`'${place.path}' lists the card '${card.id}' twice.`);
      }
      places.push(place);
      this.#places.set(card, places);
    }
  }

  /** One entry per card. A card in several places is judged here, where all of them are known. */
  *placed(): Generator<PlacedCard> {
    const named = new Set<string>();
    for (const [card, places] of this.#places) {
      if (named.has(card.id)) {
        throw new GraphValidationError(
          `two cards are named '${card.id}'. One action has one card: make it once and list that one in each place.`,
        );
      }
      named.add(card.id);
      if (places.length > 1 && places.some(({ kind, chain }) => kind !== 'page' || chain.length > 0)) {
        throw new GraphValidationError(
          `the card '${card.id}' is listed in several places (${places.map(({ path }) => path).join(', ')}). A card ` +
            `on several pages must sit directly on each page, and none of those pages may have a 'when': one action ` +
            `has one answer to whether it is available. Put that condition on the card.`,
        );
      }
      yield {
        card,
        paths: places.map(({ path }) => path),
        pages: places.map(({ page }) => page),
        chain: places[0].chain,
      };
    }
  }
}
