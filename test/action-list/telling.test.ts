import type { Step } from 'foottrailjs';
import { expect, it } from 'vitest';
import { Telling } from '../../src/action-list/telling.js';
import type { FireSettlement, TransitionRecord } from '../../src/index.js';

const performed = { effectStatus: 'performed' } as const;

function press(writes: readonly string[] = ['paid'], kind: 'fired' | 'stimulus' = 'fired') {
  const said: unknown[][] = [];
  const word = (name: string) => (...given: unknown[]) => void said.push([name, ...given]);
  const step = { by: { kind: 'user' }, landed: word('landed'), done: word('done'), failed: word('failed'), noAnswer: word('noAnswer') } as Step;
  const row = { id: 'pay#4', cause: { kind }, outcome: 'pending', effectVerified: writes.length === 0 ? 'unobservable' : true } as TransitionRecord;
  let rest: FireSettlement | undefined;
  let begun = 0;
  const door = { atRest: () => rest, begin: () => (begun++, step) };
  return {
    row,
    step,
    said,
    door,
    telling: new Telling(row, writes, door),
    begun: () => begun,
    /** It comes to rest, or its row moves later. */
    rests(outcome: TransitionRecord['outcome'], how: Partial<FireSettlement> = performed) {
      row.outcome = outcome;
      return (rest ??= { outcome, transition: { ...row }, ...performed, ...how } as FireSettlement);
    },
  };
}

it('says what it has changed, and how it ended, on one step', () => {
  const { telling, said, rests, begun } = press();
  telling.begins();
  telling.tell();
  expect(said).toEqual([]);
  telling.tell({ paid: 5 });
  rests('committed');
  telling.tell();
  expect([said, begun()]).toEqual([[['landed', { paid: 5 }], ['done', {}]], 1]);
});

it('says both at once when it finds both at once, and makes a step when there is none', () => {
  const { telling, said, rests, begun } = press();
  rests('committed');
  telling.tell({ paid: 5 });
  expect([said, begun()]).toEqual([[['done', { paid: 5 }]], 1]);
});

it('says the same end once, and another one again', () => {
  const { telling, said, rests } = press();
  rests('committed');
  telling.tell();
  telling.tell();
  rests('rolled-back');
  telling.tell();
  telling.tell();
  expect(said.map(([word]) => word)).toEqual(['done', 'failed']);
});

it('says that nothing more has changed only when it can know that', () => {
  const lastOf = ({ telling, said, rests }: ReturnType<typeof press>) => (rests('committed'), telling.tell(), said.at(-1));
  expect(lastOf(press(['paid']))).toEqual(['done', {}]);
  expect(lastOf(press([]))).toEqual(['done', {}]);
  const silent = press();
  expect(lastOf({ ...silent, telling: new Telling(silent.row, undefined, silent.door) })).toEqual(['done', undefined]);
  const doubtful = press();
  doubtful.telling.leavesOut();
  expect(lastOf(doubtful)).toEqual(['done', undefined]);
});

it('what nobody has pressed is a change and nothing else, so there is nothing more to it', () => {
  const { row, door, said, rests } = press([], 'stimulus');
  rests('committed');
  new Telling(row, undefined, door).tell({ paid: 5 });
  expect(said).toEqual([['done', { paid: 5 }]]);
});

it.each(['unobservable', false] as const)('says what was seen, and not that this is all, where the session has not seen all that it writes (%s)', (effectVerified) => {
  const { row, telling, said, rests } = press();
  row.effectVerified = effectVerified;
  rests('committed');
  telling.tell({ total: 5 });
  expect(said).toEqual([['landed', { total: 5 }], ['done', undefined]]);
  expect(new Telling(row, ['paid'], { atRest: () => undefined, begin: () => press().step }, press().step).endOf(rests('committed'))).toEqual({});
});

it('what went wrong says nothing of what has changed: a function can have done more than the session saw', () => {
  const { telling, said, rests } = press();
  rests('rejected', { effectStatus: 'refused', error: 'no money' });
  telling.tell();
  expect(said).toEqual([['failed', 'no money']]);
});

it('one that has failed says what the session has seen of it all the same, and never that this is all', () => {
  const { telling, said, rests } = press();
  rests('rejected', { effectStatus: 'refused', error: 'no money' });
  telling.tell({ paid: 5 });
  expect(said).toEqual([['landed', { paid: 5 }], ['failed', 'no money']]);
});

it('how it stood before counts as told', () => {
  const { telling, said, rests, begun } = press();
  rests('committed');
  telling.passOver();
  telling.tell();
  expect([said, begun()]).toEqual([[], 0]);
  rests('rolled-back');
  telling.tell();
  expect([said.map(([word]) => word), begun()]).toEqual([['failed'], 1]);
});

it('one that was at work before says how it ends', () => {
  const { telling, said, rests } = press();
  telling.passOver();
  rests('committed');
  telling.tell();
  expect(said).toEqual([['done', {}]]);
});

it('for a press of the list, the list says the end itself, and all that comes later is said here', () => {
  const { row, step, door, said, rests, begun } = press();
  const telling = new Telling(row, ['paid'], door, step);
  telling.tell({ paid: 5 });
  const settled = rests('committed');
  row.produced = 'A-17'; // the function was through only after that
  telling.tell();
  expect(said).toEqual([['landed', { paid: 5 }]]);
  expect(telling.endOf(settled)).toEqual({ changes: {}, say: 'A-17' });
  telling.tell();
  rests('rolled-back');
  telling.tell();
  expect([said.map(([word]) => word), begun()]).toEqual([['landed', 'failed'], 0]);
});

it('one that ends badly for the list says why, and not what it has changed', () => {
  const { row, step, door, rests } = press();
  const settled = rests('rejected', { effectStatus: 'refused', error: 'no money' });
  expect(new Telling(row, ['paid'], door, step).endOf(settled)).toEqual({ failed: 'no money' });
});

it('when the session leaves, only what is at work ends, and once', () => {
  const [open, closed, never] = [press(), press(), press()];
  open.telling.begins();
  closed.rests('committed');
  closed.telling.tell();
  for (const { telling } of [open, closed, never]) {
    telling.leaves();
    telling.leaves();
  }
  expect(open.said).toEqual([['noAnswer', expect.stringContaining('has left')]]);
  expect([closed.said.length, never.said, never.begun()]).toEqual([1, [], 0]);
});

it('one that has come to rest just before the session leaves still says how', () => {
  const { telling, said, rests } = press();
  telling.begins();
  rests('committed');
  telling.leaves();
  expect(said).toEqual([['done', {}]]);
});

it('a press that the list waits for goes on when the session leaves, and does not say what it changes after that', () => {
  const { row, step, door, said, rests } = press();
  const telling = new Telling(row, ['paid'], door, step);
  telling.leaves();
  expect(said).toEqual([]);
  expect(telling.endOf(rests('committed'))).toEqual({});
});

it('behind a pop-up the list waits no more: however the press ends, that is still said', () => {
  const behind = () => {
    const made = press();
    const telling = new Telling(made.row, ['paid'], made.door, made.step);
    expect(telling.goesOn()).toEqual({ noAnswer: expect.stringContaining('pop-up') });
    telling.tell();
    expect(made.said).toEqual([]);
    return { ...made, telling };
  };
  const [ended, lost, left] = [behind(), behind(), behind()];
  ended.rests('committed');
  ended.telling.tell({ paid: 5 });
  expect(ended.said).toEqual([['done', { paid: 5 }]]);
  lost.row.outcomeUnknown = true;
  lost.rests('rejected');
  lost.telling.tell();
  expect(lost.said).toEqual([['noAnswer', expect.stringContaining('lost contact')]]);
  left.telling.leaves();
  expect(left.said).toEqual([['noAnswer', expect.stringContaining('has left')]]);
});
