import { createActions, createTrail, type Step } from 'foottrailjs';
import { expect, it } from 'vitest';
import type { Made } from '../../src/action/inside.js';
import type { ActionOffer } from '../../src/index.js';
import { createPresses } from '../../src/live-controls/presses.js';
import type { Control, LiveControlsOptions, Row } from '../../src/live-controls/types.js';
import { createValues } from '../../src/live-controls/values.js';

const controlOf = (name: string, writes?: string[]) =>
  ({
    name,
    writes,
    reads: [],
    binding: { bindingId: 'binding#1', node: 'n', instance: 'orders' },
    contract: { does: name },
    keys: new Map(['sort', 'rows'].map((key) => [key, key])),
  }) as unknown as Control;
const later = () => new Promise(setImmediate);

/** Presses with a state of their own, and a runtime of which only the rows are there. */
function desk(options: Pick<LiveControlsOptions, 'noted'> = {}) {
  const state: Record<string, unknown> = { sort: 'price', rows: [] };
  const faults: unknown[] = [];
  const onFault = (fault: unknown) => void faults.push(fault);
  const trail = createTrail();
  const list = createActions(trail);
  const rows = new Map<unknown, Row>();
  const values = createValues((key) => state[key], onFault);
  /** Those that somebody has pressed. */
  const controls = new Map<unknown, Control>();
  const find = (binding: unknown) => controls.get(binding)!;
  const presses = createPresses({ list, runtime: { transitionFor: (ref) => rows.get(ref) as never }, values, find, noted: options.noted, onFault });
  values.follow(controlOf('any'));
  list.listen(presses.tell);
  values.firsts();
  /** What a press gives back that is over at once, or with this promise. */
  function made(row: Partial<Row> = {}, invoked?: Promise<object>): Made {
    const transition = {};
    const whole = { invocationStatus: 'performed', effectStatus: 'verified', ...row } as Row;
    if (!invoked) rows.set(transition, whole);
    return { transition, whenInvoked: invoked ?? Promise.resolve(whole), whenEffectSettled: new Promise(() => {}) } as unknown as Made;
  }
  function press(control: Control, go: () => Made, by: 'user' | 'agent' = 'user', input: unknown[] = [], offer?: object): Made {
    controls.set(control.binding, control);
    return presses.pressed({ control: control as never, by, offer: offer as never, input }, go);
  }
  const told = () => trail.steps().map(({ action, by, ended, changed }) => `${action} by ${by.kind}: ${ended} ${changed}`);
  return { ...presses, press, state, trail, list, faults, made, told };
}

it('all that changes while a function runs is its work, also what it has not announced', () => {
  const { press, state, made, told, trail } = desk();
  press(controlOf('sort', ['sort']), () => (Object.assign(state, { sort: 'name', rows: ['a'] }), made()));
  expect(told()).toEqual(['sort by user: done sort,rows']);
  expect(trail.steps()[0]!.entries).toHaveLength(1); // in one word with its end
});

it('a press inside of a press is a step of its own, by the same one, and each keeps what it has done', () => {
  const { press, state, made, told } = desk();
  const inner = (...rows: string[]) => press(controlOf('inner', ['rows']), () => ((state.rows = rows), made()));
  press(controlOf('outer', ['sort']), () => ((state.sort = 'before'), inner('a'), inner('b'), made()), 'agent');
  inner('c');
  const inAgent = 'inner by agent: done rows';
  expect(told()).toEqual(['outer by agent: done sort', inAgent, inAgent, 'inner by user: done rows']);
});

it('whoever presses gets the very answer, and the step tells where it was, and only what may be written down', () => {
  const { press, made, trail, faults } = desk({ noted: (input) => (input as { name: string }).name });
  const answer = made();
  expect(press(controlOf('send'), () => answer, 'user', [{ name: 'Ann', card: '4111' }])).toBe(answer);
  press(controlOf('send'), () => made({ invocationStatus: 'refused', effectStatus: 'refused', error: new Error('It does not fit') }));
  press(controlOf('send'), () => made(), 'user', [undefined]);
  const [first, second, third] = trail.steps();
  expect([first!.input, first!.about]).toEqual(['Ann', { bindingId: 'binding#1', node: 'n', instance: 'orders' }]);
  expect([second!.input, second!.ended, second!.why, second!.incomplete]).toEqual([undefined, 'failed', 'What stands in the control could not be read.', undefined]);
  expect([third!.input, faults]).toEqual([undefined, []]); // where nothing was handed over, the app is not asked about it
});

it('later on, a change goes to the only one that says it writes this, else to nobody', async () => {
  const { press, tell, state, made, told } = desk();
  let end!: (row: object) => void;
  const slow = made({}, new Promise((resolve) => (end = resolve)));
  press(controlOf('send', ['sort']), () => slow);
  Object.assign(state, { sort: 'sent', rows: ['a'] });
  tell();
  expect(told()).toEqual(['send by user: at work sort', 'unknown by unknown: done rows']);
  end({ status: 'performed' });
  await later();
  expect(told()).toEqual(['send by user: done sort', 'unknown by unknown: done rows']);
});

it('what a slow one has changed by now is told at once, also when nobody asks', () => {
  const { press, state, made, told } = desk();
  press(controlOf('send', ['sort']), () => ((state.sort = 'sending'), made({}, new Promise(() => {}))));
  expect(told()).toEqual(['send by user: at work sort']);
});

it('what either of two at work can have done is said of neither, also when one of them ends', async () => {
  const { press, state, made, told } = desk();
  let end!: (row: object) => void;
  press(controlOf('first', ['sort']), () => made({}, new Promise((resolve) => (end = resolve))));
  press(controlOf('second', ['sort']), () => made({}, new Promise(() => {})));
  state.sort = 'name';
  end({ status: 'performed' });
  await later();
  expect(told()).toEqual(['first by user: done ', 'second by user: at work ', 'unknown by unknown: done sort']);
});

it('what goes wrong in here never stops a press', async () => {
  const broken = () => {
    throw new Error('no');
  };
  const one = desk({ noted: broken });
  one.press(controlOf('sort', []), () => one.made(), 'user', ['secret']);
  expect([one.told(), one.trail.steps()[0]!.input, one.faults.length]).toEqual([['sort by user: done '], undefined, 1]);

  const other = desk();
  const answer = other.made();
  expect(other.press(controlOf('no / name'), () => answer)).toBe(answer);
  expect([other.told(), other.faults.length]).toEqual([[], 1]);

  const odd = desk();
  const lost = { transition: {}, whenInvoked: Promise.reject(new Error('never')) } as unknown as Made;
  expect(odd.press(controlOf('sort'), () => lost)).toBe(lost);
  await later();
  expect([odd.told(), odd.faults.length]).toEqual([['sort by user: at work '], 1]);
});

/** Has an agent of the list press it, as the list would. */
function asked(room: ReturnType<typeof desk>, invoke: (offer: ActionOffer) => Made) {
  const control = controlOf('send', ['sort']);
  const offer = { ref: {} } as ActionOffer;
  const step = room.list.begin('send', { by: 'agent' }) as Step;
  return { control, offer, says: room.asked(control, offer, step, () => invoke(offer)) };
}

it('what an agent asks for has its step already, and the runtime hears the very press', () => {
  const room = desk();
  const { says } = asked(room, ({ ref }) => {
    const go = () => ((room.state.sort = 'sent'), room.press(controlOf('inner'), room.made, 'user', [], ref), room.made({ evidence: 'R-1' }));
    return room.press(controlOf('send'), go, 'agent', [], ref);
  });
  expect((says as () => unknown)()).toEqual({ changes: {}, say: 'R-1' });
  // What it had changed by then was told before the one inside began. That one took the same offer, and is a press of its own.
  expect(room.told()).toEqual(['send by agent: at work sort', 'inner by agent: done ']);
});

it('while an agent takes an offer, each other press is a step of its own', () => {
  const room = desk();
  asked(room, ({ ref }) => {
    room.press(controlOf('first'), room.made); // a rule of the app that presses something, say
    return room.press(controlOf('send'), room.made, 'agent', [], ref);
  });
  expect(room.told()).toEqual(['send by agent: at work ', 'first by agent: done ']);
});

it('an offer that was turned away is nobody\'s any more: who takes it later has a step of its own', () => {
  const room = desk();
  const { control, offer } = asked(room, () => {
    throw new Error('Not now');
  });
  room.press(control, room.made, 'agent', [], offer.ref);
  expect(room.told()).toEqual(['send by agent: at work ', 'send by agent: done sort']);
});

it('one that the runtime has turned away is over at once, and only the app hears its words', () => {
  const room = desk();
  const { says } = asked(room, () => {
    throw new Error('It is gone');
  });
  room.state.sort = 'by somebody else';
  room.tell();
  expect((says as () => unknown)()).toEqual({ refused: 'It cannot be pressed any more as it was offered.', changes: {} });
  expect(room.faults).toEqual([new Error('It is gone')]);
  expect(room.told()).toEqual(['send by agent: at work ', 'unknown by unknown: done sort']);
});

it('once it has left, nothing is told any more, and only who waits for it hears how it ends', async () => {
  const room = desk();
  let end!: (row: object) => void;
  const slow = () => room.made({}, new Promise((resolve) => (end = resolve)));
  room.press(controlOf('send', ['sort']), slow);
  const byPerson = end;
  const { says } = asked(room, slow);
  room.leave();
  expect(room.trail.steps().map(({ ended, why }) => [ended, why])).toEqual([['no answer', expect.stringContaining('have left the list')], ['at work', undefined]]);
  room.state.sort = 'sent';
  for (const over of [byPerson, end]) over({ status: 'performed' });
  expect((await says)()).toEqual({ changes: undefined, say: undefined });
  expect(room.told()).toEqual(['send by user: no answer ', 'send by agent: at work ']);
});
