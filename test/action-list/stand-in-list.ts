/**
 * As little of an action list as the connector needs, and a book of what it was told: one line for each step. The real one
 * is in `with-foottrail.test.ts`.
 */
import type { Actor, BeginOptions, Step } from 'foottrailjs';
import { expect } from 'vitest';
import type { actionFor } from '../../src/action-list/action.js';
import type { ActionListPort } from '../../src/action-list/index.js';
import type { Principal } from '../../src/index.js';

/** What the connector puts in. */
type Put = ReturnType<typeof actionFor>;
interface Line extends Partial<BeginOptions> {
  readonly action: string;
  readonly approved?: Principal;
  /** Each word that it said, in order. */
  readonly said: unknown[][];
}

const who = (kind: Principal): Actor => ({ kind, saidBy: 'app' });

export function standInList() {
  const actions = new Map<string, Put>();
  const looks = new Set<() => void>();
  const lines: Line[] = [];
  let isLooking = false;

  function before() {
    if (isLooking) return;
    isLooking = true;
    for (const look of looks) look();
    isLooking = false;
  }
  function begin(action: string, options: BeginOptions & { approved?: Principal }): Step {
    before();
    const line: Line = { action, ...options, said: [] };
    lines.push(line);
    const word = (name: string) => (...given: unknown[]) => {
      before();
      line.said.push([name, ...given]);
    };
    const names = { id: `${action}#${lines.length}`, by: who(options.by as Principal), approved: options.approved && who(options.approved) };
    return { ...names, state: {}, landed: word('landed'), done: word('done'), failed: word('failed'), noAnswer: word('noAnswer') };
  }
  const list: ActionListPort = {
    add(name, action) {
      actions.set(name, action as unknown as Put);
      return { press: () => expect.unreachable('nobody presses here'), remove: () => void actions.delete(name) };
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
    const asked = { input, state: {}, by: who('agent'), covered: (value: unknown) => value };
    const needs = action.needs(asked);
    if (needs.length > 0) return { needs };
    const flaw = action.check(asked);
    if (flaw) return { flaw };
    const question = action.confirm(asked);
    if (question && approved === undefined) return { question };
    const step = begin(name, { by: 'agent', input: action.noted(input), approved });
    const ending = action.tells(await action.run(input, step));
    if ('refused' in ending) return lines.splice(lines.findIndex(({ said }) => said.length === 0), 1) && ending;
    // An empty word says nothing here, so what comes with an empty reason counts as done.
    if (ending.failed) step.failed(ending.failed, ending.changes);
    else if (ending.noAnswer) step.noAnswer(String(ending.noAnswer), ending.changes);
    else step.done(ending.changes);
    return ending;
  }
  /** The lines without where they stand in the session's own log. */
  const book = () => lines.map(({ about: _about, reads: _reads, writes: _writes, ...line }) => line);
  return { list, actions, looks, lines, book, ask, look: before };
}
