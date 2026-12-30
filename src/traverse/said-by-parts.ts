/**
 * What mounted parts say of the actions that the map does not have. One job: who of them speaks for such an action, and
 * what a very row says of it.
 *
 * A part declares it, and the newest declaration speaks for all rows. Or a part brings its function to an action that
 * another one has declared, and says for itself what it does: so do the rows of a live store. That one waits. When the one
 * who speaks leaves, the newest of the others does. So a button never goes because the part of something else has.
 */
import type { Affordance } from '../atom/types.js';

/** Which part it is, and for which row it stands. No row: for all of them. */
export interface Part {
  readonly owner: symbol;
  readonly row: string | undefined;
}

interface Said extends Part {
  /** What it does, in the words of this part. */
  readonly does: string;
  /** Its declaration. Where the part waits, it is still to be made of all that the part has said, and throws if that is none. */
  declared: Affordance | (() => Affordance);
}

export class SaidByParts {
  /** By action, in the order in which the parts came. */
  readonly #said = new Map<string, Said[]>();
  readonly #served = new Map<string, Affordance>();
  readonly #noDeclaration: (id: string, error: unknown) => void;

  /** @param noDeclaration Hears of one who should have spoken, and could not. */
  constructor(noDeclaration: (id: string, error: unknown) => void) {
    this.#noDeclaration = noDeclaration;
  }

  /** What is served of each action: the words and the conditions of the one who speaks. */
  get served(): ReadonlyMap<string, Affordance> {
    return this.#served;
  }

  /** Whether a part of this very row has said something of it already. */
  knows(id: string, row: string | undefined): boolean {
    return this.#said.get(id)?.some((each) => each.row === row) ?? false;
  }

  declare(declared: Affordance, { owner, row }: Part): void {
    this.#add(declared.id, { owner, row, does: declared.description, declared });
    this.#served.set(declared.id, declared);
  }

  /** Only for an action that another part speaks for. What this one says is made a declaration when its turn comes. */
  wait(id: string, { owner, row }: Part, does: string, declared: () => Affordance): void {
    this.#add(id, { owner, row, does, declared });
  }

  /** The part takes back what it has said of these actions. `true`: something else is served now. */
  leave(owner: symbol, ids: Iterable<string>): boolean {
    let moved = false;
    for (const id of ids) {
      const left = (this.#said.get(id) ?? []).filter((each) => each.owner !== owner);
      if (left.length > 0) this.#said.set(id, left);
      else this.#said.delete(id);
      moved = this.#choose(id, left) || moved;
    }
    return moved;
  }

  /** The newest words for this very row, or else those for all rows. What only another row has said never counts for it. */
  wordsOf(id: string, row: string | undefined): string | undefined {
    const newestOf = (of: string | undefined) => this.#said.get(id)?.filter((each) => each.row === of).at(-1)?.does;
    return newestOf(row) ?? newestOf(undefined);
  }

  #add(id: string, said: Said): void {
    const all = this.#said.get(id);
    if (all) all.push(said);
    else this.#said.set(id, [said]);
  }

  #choose(id: string, left: readonly Said[]): boolean {
    const before = this.#served.get(id);
    if (left.some(({ declared }) => declared === before)) return false;
    const next = this.#newestOf(id, left);
    if (next) this.#served.set(id, next);
    else this.#served.delete(id);
    return next !== before;
  }

  #newestOf(id: string, left: readonly Said[]): Affordance | undefined {
    for (const each of [...left].reverse()) {
      try {
        if (typeof each.declared === 'function') each.declared = each.declared();
        return each.declared;
      } catch (error) {
        this.#noDeclaration(id, error);
      }
    }
    return undefined;
  }
}
