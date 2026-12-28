/**
 * As little of an action list as the connector needs, and a book of what it was told: one line for each step. The real one
 * is in `with-foottrail.test.ts`.
 */
import type { ActionListPort, ListAction, ListBeginning, ListStep } from '../../src/action-list/types.js';
import type { Principal } from '../../src/index.js';

interface Line extends Partial<ListBeginning> {
  readonly action: string;
  readonly approved?: Principal;
  /** Each word that it said, in order. */
  readonly said: unknown[][];
}

export function standInList() {
  const actions = new Map<string, ListAction>();
  const looks = new Set<() => void>();
  const lines: Line[] = [];
  let isLooking = false;

  function before() {
    if (isLooking) return;
    isLooking = true;
    for (const look of looks) look();
    isLooking = false;
  }
  function begin(action: string, options: ListBeginning & { approved?: Principal }): ListStep {
    before();
    const line: Line = { action, ...options, said: [] };
    lines.push(line);
    const word = (name: string) => (...given: unknown[]) => {
      before();
      line.said.push([name, ...given]);
    };
    const approved = options.approved && { kind: options.approved };
    return { by: { kind: options.by }, approved, landed: word('landed'), done: word('done'), failed: word('failed'), noAnswer: word('noAnswer') };
  }
  const list: ActionListPort = {
    add(name, action) {
      actions.set(name, action);
      return { remove: () => void actions.delete(name) };
    },
    begin,
    listen(look) {
      looks.add(look);
      return {
        heard: before,
        stop() {
          before();
          looks.delete(look);
        },
      };
    },
  };

  /** An agent asks, in the order in which a list judges. */
  async function ask(name: string, input?: unknown, approved?: Principal): Promise<unknown> {
    before();
    const action = actions.get(name)!;
    const needs = action.needs({ by: { kind: 'agent' } });
    if (needs.length > 0) return { needs };
    const flaw = action.check({ input });
    if (flaw) return { flaw };
    const question = action.confirm({ input });
    if (question && approved === undefined) return { question };
    const step = begin(name, { by: 'agent', input: action.noted(input), approved });
    const ending = action.tells(await action.run(input, step));
    if ('refused' in ending) return lines.splice(lines.findIndex(({ said }) => said.length === 0), 1) && ending;
    // An empty word says nothing here, so what comes with an empty reason counts as done.
    if (ending.failed) step.failed(ending.failed, ending.changes);
    else if (ending.noAnswer) step.noAnswer(ending.noAnswer, ending.changes);
    else step.done(ending.changes);
    return ending;
  }
  /** The lines without where they stand in the session's own log. */
  const book = () => lines.map(({ about: _about, reads: _reads, writes: _writes, ...line }) => line);
  return { list, actions, looks, lines, book, ask, look: before };
}
