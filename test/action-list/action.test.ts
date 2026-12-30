/** One action alone: the session and the other parts of the folder are stand-ins here. */
import type { Question, Step } from 'foottrailjs';
import { expect, it, vi } from 'vitest';
import { actionFor } from '../../src/action-list/action.js';
import type { Affordance, Principal } from '../../src/index.js';
import { viaList, type Inside } from '../../src/traverse/inside.js';

type Form = { card?: string; note?: string };
const refund = { id: 'desk.refund', description: 'Pay back' } as Affordance;

function alone(more: Partial<Inside> = {}) {
  const fired: { payload: unknown; source?: Principal; isApproved?: boolean }[] = [];
  const inside = {
    hasRows: () => true,
    wantsYes: () => true,
    policyOf: () => undefined,
    wordsOf: () => refund.description,
    // The checker of the app fills in a note.
    tidied: (_id: string, payload: unknown) => ({ payload: { ...(payload as Form), note: 'none' } }),
    covered: (payload: unknown) => ({ ...(payload as Form), card: 'hidden' }),
    popUps: () => [],
    refusalOf: () => undefined,
    ...more,
  } as Inside;
  const atRest = { effectStatus: 'performed' };
  const fire = (_id: string, options: { payload?: unknown; source?: Principal }) => {
    fired.push({ payload: options.payload, source: options.source, isApproved: viaList(options as never)?.isApproved });
    return { ok: true, whenSettled: Promise.resolve(atRest) };
  };
  const rows = { own: () => {}, endOf: () => ({ say: 'paid' }), goesOn: () => ({ noAnswer: 'later' }) };
  const on = vi.fn(() => () => {});
  const action = actionFor(refund, { fire, on, explain: () => undefined } as never, inside, rows as never, () => undefined);
  const step = (approved?: Principal, by: Principal = 'agent') => ({ by: { kind: by }, approved: approved && { kind: approved } }) as Step;
  return { action, fired, step, atRest, on };
}
const input = { payload: { card: '4111' } };
/** As a list asks. */
const about = (input?: unknown): Question => ({ input, state: {}, by: { kind: 'agent', saidBy: 'app' }, covered: (value) => value });

it('asks a person about what would run, as the checker leaves it, and shows and writes down nothing that is hidden', () => {
  const { action } = alone();
  expect(action.confirm(about(input))).toBe('Pay back: {"card":"hidden","note":"none"}');
  expect(action.noted(input)).toEqual({ payload: { card: 'hidden', note: 'none' } });
  expect(input).toEqual({ payload: { card: '4111' } });
});

it('names the row in the question and in the record, also beside an input', () => {
  const { action } = alone();
  const inRow = { ...input, instance: 'A-17' };
  expect(action.confirm(about(inRow))).toBe('Pay back "A-17": {"card":"hidden","note":"none"}');
  expect(action.noted(inRow)).toEqual({ payload: { card: 'hidden', note: 'none' }, instance: 'A-17' });
  const bare = alone({ tidied: () => ({ payload: undefined }) }).action;
  expect([bare.confirm(about({ instance: 'A-17' })), bare.confirm(about(undefined))]).toEqual(['Pay back "A-17"', 'Pay back']);
});

it('takes no name of a row where there are no rows, as a person would read it and it would not count', () => {
  const [inRows, alone_] = [alone().action, alone({ hasRows: () => false }).action];
  const named = { instance: 'only a test' };
  expect(inRows.check(about(named))).toBe(false);
  expect(alone_.check(about(named))).toEqual(['`input` does not take `instance`. It takes `payload`.']);
  expect(alone_.check(about(input))).toBe(false);
});

it('says what the session would say to this very press, but first what does not fit', () => {
  const refusalOf = vi.fn(() => ({ ok: false, reason: 'INSTANCE_UNKNOWN', instances: ['A-1'] }) as const);
  const [inRows, alone_] = [alone({ refusalOf }).action, alone({ hasRows: () => false, refusalOf }).action];
  expect(inRows.check(about({ instance: 'B-9' }))).toEqual([{ reason: 'INSTANCE_UNKNOWN', instances: ['A-1'] }]);
  expect(refusalOf).toHaveBeenLastCalledWith('desk.refund', 'agent', { payload: { note: 'none' }, instance: 'B-9' });
  expect(alone_.check(about({ instance: 'B-9' }))).toEqual(['`input` does not take `instance`. It takes `payload`.']);
});

it('asks nobody where no yes is wanted, or where the session will refuse the input', () => {
  for (const more of [{ wantsYes: () => false }, { tidied: () => undefined }]) {
    const { action } = alone(more);
    expect(action.confirm(about(input))).toBe(false);
    expect(action.noted(input)).toEqual({ payload: { card: 'hidden' } });
  }
});

it('hands over what a person has said yes to, and says so', async () => {
  const { action, fired, step, atRest } = alone();
  expect(await action.run(input, step('user'))).toBe(atRest);
  expect(fired).toEqual([{ payload: { card: '4111', note: 'none' }, source: 'agent', isApproved: true }]);
});

it('shows, writes down and hands over one and the same input, however it would read a moment later', async () => {
  let [read, tidied] = [0, 0];
  const live = { payload: { get card() { return `card ${++read}`; } }, get instance() { return `row ${read}`; } };
  const { action, fired, step } = alone({ covered: (payload) => payload, tidied: (_id, payload) => ({ payload: { ...(payload as Form), note: `note ${++tidied}` } }) });
  for (const time of [1, 2]) {
    const question = action.confirm(about(live));
    expect(question).toContain(`note ${time}`);
    const { payload, instance } = action.noted(live) as { payload: Form; instance: string };
    expect(question).toBe(`Pay back "${instance}": ${JSON.stringify(payload)}`);
    await action.run(live, step('user'));
    expect(fired.at(-1)).toMatchObject({ payload, isApproved: true });
  }
});

it('goes by the input that it gets, when a list has asked about another one before', async () => {
  const { action, fired, step } = alone();
  action.confirm(about(input));
  const other = { payload: { card: '5500' } };
  expect(action.noted(other)).toEqual({ payload: { card: 'hidden', note: 'none' } });
  await action.run(other, step('user'));
  expect(fired.at(-1)).toMatchObject({ payload: { card: '5500' }, isApproved: true });
});

it('says that nobody has approved it, whoever else has said yes, or when the input does not fit any more', async () => {
  const raw = { payload: { card: '4111' }, source: 'agent', isApproved: false };
  const { action, fired, step } = alone();
  for (const who of [undefined, 'system', 'agent', 'unknown'] as const) await action.run(input, step(who));
  expect(fired).toEqual([raw, raw, raw, raw]);
  const late = alone({ tidied: () => undefined });
  await late.action.run(input, late.step('user'));
  expect(late.fired).toEqual([raw]);
});

it('says how it has ended in the words of the list', () => {
  const { action } = alone();
  expect(action.tells({ ok: false, reason: 'NOT_ON_NODE', node: 'home' })).toEqual({ refused: { reason: 'NOT_ON_NODE', node: 'home' } });
  expect(action.tells({ effectStatus: 'performed' } as never)).toEqual({ say: 'paid' });
  expect(action.tells({ goesOn: { id: 'desk.refund#1' } } as never)).toEqual({ noAnswer: 'later' });
});

it('only for an agent does it look out for a pop-up: the app waits for the end of what a person has pressed', async () => {
  const { action, step, atRest, on } = alone();
  expect([await action.run(input, step(undefined, 'user')), on.mock.calls.length]).toEqual([atRest, 0]);
  expect([await action.run(input, step()), on.mock.calls.length]).toEqual([atRest, 1]);
});
