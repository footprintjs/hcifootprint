/**
 * What was put on the page anew: the function of an action, a pop-up, a page. One job: a number that gets higher each
 * time. So whoever has seen a button can tell whether it is still the one that it was.
 */
export class Renewals {
  readonly #last = new Map<string, number>();
  #count = 0;

  /** All of them together. While it stays the same, nothing was put there anew. */
  get count(): number {
    return this.#count;
  }
  renew(name: string): void {
    this.#last.set(name, (this.#count += 1));
  }
  /** Of this name, or of a place around it: 'desk.sure.remove' stands in 'desk.sure', and that one in 'desk'. */
  lastOf(name: string): number {
    const around = name.slice(0, Math.max(name.lastIndexOf('.'), 0));
    return Math.max(this.#last.get(name) ?? 0, around === '' ? 0 : this.lastOf(around));
  }
}
