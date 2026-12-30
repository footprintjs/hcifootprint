import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { insideOf } from '../../src/action/inside.js';
import { connectAction, createActionRuntime, defineAction } from '../../src/index.js';
import { actionFor } from '../../src/live-controls/action.js';
import { controlFor } from '../../src/live-controls/control.js';
import { createPresses } from '../../src/live-controls/presses.js';
import type { LiveControlsOptions } from '../../src/live-controls/types.js';
import { createValues } from '../../src/live-controls/values.js';

const never = () => expect.unreachable('a fault');
function actionOf(parts: object, at: object = {}, noted?: LiveControlsOptions['noted'], redact: string[] = []) {
  const runtime = createActionRuntime({ contractActivation: 'disclosure' });
  const definition = defineAction('go', { does: 'Go', invocation: 'inputless', mutate: () => 1, ...parts } as never);
  const { binding } = connectAction(runtime, definition as never, { node: 'n', ...at } as never);
  const inside = insideOf(runtime);
  const list = createActions(createTrail({ redact }));
  const presses = createPresses({ list, runtime, values: createValues(undefined, never), find: never, noted, onFault: never });
  const answer = inside.offerFor('agent', binding);
  const offer = typeof answer === 'string' ? undefined : answer;
  const control = controlFor(inside.controls()[0]!, {}, never);
  const invoke = runtime.forPrincipal('agent').invoke as never;
  const action = actionFor(control, offer, () => (offer ? { offer } : { why: answer as never }), { runtime, inside, presses, noted, invoke });
  const entry = list.add('go', action);
  const agent = list.agent();
  agent.look();
  return { action, agent, entry };
}
const order = { invocation: 'scalar', inputSchema: z.object({ euros: z.number() }) };

it('says only what the app has said', () => {
  const { action } = actionOf({});
  expect(Object.keys(action).sort()).toEqual(['check', 'does', 'needs', 'noted', 'run', 'tells']);
  expect(action.does).toBe('Go');
  expect(actionOf({ settle: { reads: ['a'], writes: ['b'] } }).action).toMatchObject({ reads: ['n.a'], writes: ['n.b'] });
});

it('what an agent sends goes to the function, and where nothing is taken only an empty something passes', async () => {
  const got: unknown[][] = [];
  const mutate = (...all: unknown[]) => void got.push(all);
  const open = actionOf({ ...order, mutate });
  expect(open.action).toMatchObject({ takes: { type: 'object' } });
  expect((await open.agent.ask('go', { euros: 'five' })).refused).toBe('does not fit');
  await open.agent.ask('go', { euros: 5 });
  const none = actionOf({ mutate });
  expect((await none.agent.ask('go', { euros: 5 })).refused).toBe('does not fit');
  expect((await none.agent.ask('go', {})).ended).toBe('done');
  expect(got).toEqual([[{ euros: 5 }], []]);
});

it('a control that brings its own input says so, with what the app is doing', () => {
  const { action } = actionOf(order, { input: () => ({ euros: 5 }), busy: () => 'Saving' });
  expect(action.does).toBe('Go (sends what stands in the control; now: Saving)');
  expect(action).not.toHaveProperty('takes');
});

it('one that is switched off says why, and not what the app is doing with it', () => {
  const { action } = actionOf({}, { enabled: () => false, busy: () => 'Saving' });
  expect([action.does, action.needs()]).toEqual(['Go', 'It is switched off just now.']);
});

it('a yes that the runtime cannot ask for is asked for by the list, and whoever says it reads what would be sent', async () => {
  let ran = 0;
  const yes = { principal: { requiresHumanApproval: true }, mutate: () => ran++ };
  const { agent } = actionOf({ ...yes, ...order }, { instance: 'A-17' });
  expect((await agent.ask('go', { euros: 'five' })).refused).toBe('does not fit'); // nobody is asked in vain
  const answer = await agent.ask('go', { euros: 5 });
  expect([answer.refused, answer.why, ran]).toEqual(['needs a yes', ['Go "A-17": {"euros":5}'], 0]);
  await (answer as { yes: () => Promise<unknown> }).yes();
  expect(ran).toBe(1);
  const hides = actionOf({ ...yes, ...order }, {}, undefined, ['euros']);
  expect((await hides.agent.ask('go', { euros: 5 })).why).toEqual(['Go: {"euros":"REDACTED"}']);
  const bare = actionOf({ ...yes, invocation: 'scalar', inputSchema: z.string() }, {}, undefined, ['euros']);
  expect((await bare.agent.ask('go', 'five')).why).toEqual(['Go: "REDACTED"']); // it has no name, and could be the very thing

  const bound = actionOf({ ...yes, ...order }, { input: () => ({ euros: 5 }) });
  expect((await bound.agent.ask('go')).why).toEqual(['Go (sends what stands in the control)']);
  const plain = actionOf(yes);
  expect((await plain.agent.ask('go')).why).toEqual(['Go']);
  expect((await plain.agent.ask('go', {})).why).toEqual(['Go']); // it takes nothing, so there is nothing to read
});

it('a yes is asked for only where the app wants one, not for each rule on who may do it', () => {
  expect(actionOf({ principal: { mayInvoke: ['agent'] } }).action).not.toHaveProperty('confirm');
});

it('only what the app allows is written down of an input', () => {
  expect(actionOf(order).action.noted({ euros: 5 })).toBeUndefined();
  expect(actionOf(order, {}, (input) => Object.keys(input as object)).action.noted({ euros: 5 })).toEqual(['euros']);
});

it('where nothing is handed over, or a form sends its own, the app is not asked what of it may be written down', () => {
  const noted = () => expect.unreachable('asked');
  expect(actionOf({}, {}, noted).action.noted({})).toBeUndefined();
  expect(actionOf({ ...order, inputSchema: order.inputSchema.optional() }, {}, noted).action.noted(undefined)).toBeUndefined();
  expect(actionOf(order, { input: () => ({ euros: 5 }) }, noted).action.noted(undefined)).toBeUndefined();
});

it('a checker that changes what it gets has changed it once when the function hears it, as with a click', async () => {
  const got: unknown[] = [];
  const inCents = { parse: (input: unknown) => void ((input as { euros: number }).euros *= 100) };
  const { agent } = actionOf({ invocation: 'scalar', inputSchema: inCents, mutate: (input: unknown) => void got.push(input) });
  expect((await agent.ask('go', { euros: 5 })).ended).toBe('done');
  expect(got).toEqual([{ euros: 500 }]);
});

it.each(['system', 'unknown', { kind: 'system', id: 'policy' }] as const)('only the yes of a person counts, and not the one of %j', async (who) => {
  let ran = 0;
  const { agent } = actionOf({ principal: { requiresHumanApproval: true }, mutate: () => ran++ });
  const [answer] = await agent.turn([{ ask: 'go' }], () => who);
  expect([answer, ran]).toMatchObject([{ refused: 'by the app', why: ['Only the yes of a person counts here.'] }, 0]);
  expect([await agent.turn([{ ask: 'go' }], () => ({ kind: 'user', id: 'ann' })), ran]).toMatchObject([[{ ended: 'done' }], 1]);
});

it.each(['user', 'system', { kind: 'user', id: 'ann' }] as const)('who answers for themselves needs no yes: a press by %j, such as from a search box of the page', async (by) => {
  let ran = 0;
  const { entry } = actionOf({ principal: { requiresHumanApproval: true }, mutate: () => ran++ });
  await entry.press(undefined, by);
  expect(ran).toBe(1);
});

it('and one that says of nobody who it is needs one', async () => {
  let ran = 0;
  const { entry } = actionOf({ principal: { requiresHumanApproval: true }, mutate: () => ran++ });
  await entry.press(undefined, 'unknown');
  expect(ran).toBe(0);
});

it('where nobody has to say yes, nobody is asked for one', async () => {
  let ran = 0;
  const { agent } = actionOf({ mutate: () => ran++ });
  expect(await agent.ask('go')).toMatchObject({ ended: 'done' });
  expect(ran).toBe(1);
});
