/**
 * What the list has been told of one row. One job: say how the row stands by now, each thing once. A row has one step, so
 * whatever turns out later goes there too.
 */
import type { Changes, Step, Told } from 'foottrailjs';
import type { FireSettlement, TransitionRecord } from '../atom/types.js';
import { wordOf, type AtRest, type Word } from './word.js';

type Row = Readonly<TransitionRecord>;
type Words = Pick<Step, 'landed' | Word['ended']>;

/** The same for all rows. */
export interface Door {
  /** How it came to rest. `undefined`: it is at work. */
  atRest(row: Row): AtRest | undefined;
  /** Makes a step of it in the list. */
  begin(row: Row): Step;
}

const LEFT = 'The session has left the list, so nobody here follows it any more.';
const POP_UP = 'It has not ended yet. A pop-up has opened in front of it.';

/** Not the whole step: it holds the state of its time, and the words are kept as long as the session. */
const wordsOf = ({ landed, done, failed, noAnswer }: Step): Words => ({ landed, done, failed, noAnswer });

export class Telling {
  /** The session's own, so it always says how things are now. */
  readonly row: Row;
  /** What the app has said that it writes. */
  readonly writes: readonly string[] | undefined;
  readonly #door: Door;
  #words: Words | undefined;
  /** The end that was told last. */
  #told: Word['ended'] | undefined;
  /** The list waits for it, and says by itself how it ends. */
  #isAwaited: boolean;
  /** Something that it has changed may not be told here. */
  #isIncomplete: boolean;

  /** @param step The list has made the press itself, and this is its step. */
  constructor(row: Row, writes: readonly string[] | undefined, door: Door, step?: Step) {
    this.row = row;
    this.writes = writes;
    this.#door = door;
    this.#words = step && wordsOf(step);
    this.#isAwaited = step !== undefined;
    this.#isIncomplete = row.cause.kind === 'fired' && writes === undefined;
  }

  /** How it stands now counts as told. */
  passOver(): void {
    this.#told = this.#word()?.ended;
  }
  begins(): void {
    this.#words ??= wordsOf(this.#door.begin(this.row));
  }
  /** Something has changed, and nobody can be sure that it was this one. */
  leavesOut(): void {
    this.#isIncomplete = true;
  }
  /** Says how it stands by now, when that is news. */
  tell(changes?: Changes): void {
    const word = this.#isAwaited ? undefined : this.#word();
    const news = word?.ended === this.#told ? undefined : word;
    if (!news && !changes) return;
    this.begins();
    if (news) this.#told = news.ended;
    if (news?.ended === 'done' && this.#isAll()) return this.#words!.done(changes ?? {});
    if (changes) this.#words!.landed(changes);
    if (news) this.#words![news.ended](news.why as never); // `done` comes without a `why`, and then nobody says what changed
  }
  /** How a press of the list has ended. All that the session wrote for it is told before that. */
  endOf(atRest: FireSettlement): Told {
    const { ended, why } = wordOf(this.row, atRest);
    this.#isAwaited = false;
    this.#told = ended;
    if (ended !== 'done') return { [ended]: why };
    // Most functions tell their change first, and give something back after that. So the row knows more than `atRest`.
    return { changes: this.#isAll() ? {} : undefined, say: this.row.produced };
  }
  /** A pop-up came in between, and the list waits no more. So the end is said here, like that of any other press. */
  goesOn(): Told {
    this.#isAwaited = false;
    return { noAnswer: POP_UP };
  }
  /** What is at work now goes on without the list. How it stands by then is still said. */
  leaves(): void {
    this.tell();
    this.leavesOut();
    if (this.#told || this.#isAwaited) return;
    this.#told = 'noAnswer';
    this.#words?.noAnswer(LEFT);
  }

  #word(): Word | undefined {
    const atRest = this.#door.atRest(this.row);
    return atRest && wordOf(this.row, atRest);
  }
  /** Whether nothing more has changed than was told. The session has to have seen all that a press says it writes. */
  #isAll(): boolean {
    const isSeen = this.row.cause.kind !== 'fired' || this.writes?.length === 0 || this.row.effectVerified === true;
    return isSeen && !this.#isIncomplete;
  }
}
