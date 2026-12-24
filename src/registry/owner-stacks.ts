/**
 * ONE KEY, SEVERAL OWNERS — the newest claim serves, and when its owner leaves,
 * the one below it serves again.
 *
 * Two components can hold the same control: a list twin, a remount that overlaps,
 * a dialog over the same button. A single slot would let the newer one take the
 * older one's claim away with it when it unmounts, while the older one is still on
 * screen. So nothing here is overwritten, and owners may leave in any order.
 */
export class OwnerStacks<Owner, Value> {
  readonly #stacks = new Map<string, Array<{ owner: Owner; value: Value }>>();
  /** What each owner claimed, so that one of many cards can leave without a look at the others. */
  readonly #keysOf = new Map<Owner, Set<string>>();

  /** An owner has one claim per key: claiming again replaces it, and puts it on top. */
  claim(key: string, owner: Owner, value: Value): void {
    this.#stacks.set(key, [...this.#without(key, owner), { owner, value }]);
    this.#keysOf.set(owner, (this.#keysOf.get(owner) ?? new Set()).add(key));
  }

  /** The claim that serves. */
  top(key: string): Value | undefined {
    return this.#stacks.get(key)?.at(-1)?.value;
  }

  /** What this owner claimed, whether it serves or is covered. */
  of(key: string, owner: Owner): Value | undefined {
    return this.#stacks.get(key)?.find((claim) => claim.owner === owner)?.value;
  }

  /** Drop everything this owner claimed. Returns the keys it had. */
  release(owner: Owner): string[] {
    const released = [...(this.#keysOf.get(owner) ?? [])];
    this.#keysOf.delete(owner);
    for (const key of released) {
      const rest = this.#without(key, owner);
      if (rest.length === 0) this.#stacks.delete(key);
      else this.#stacks.set(key, rest);
    }
    return released;
  }

  has(key: string): boolean {
    return this.#stacks.has(key);
  }

  get size(): number {
    return this.#stacks.size;
  }

  keys(): string[] {
    return [...this.#stacks.keys()];
  }

  #without(key: string, owner: Owner): Array<{ owner: Owner; value: Value }> {
    return (this.#stacks.get(key) ?? []).filter((claim) => claim.owner !== owner);
  }
}
