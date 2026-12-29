/** What the rest of this library can ask a runtime, and how it hears of each press. Nobody else has this door. */
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as library from '../src/index.js';
import { ActionInputValidationError, connectAction, createActionRuntime, defineAction } from '../src/index.js';
import { insideOf, type Follower } from '../src/action/inside.js';

const NUMBER = z.object({ row: z.number() });
/** One runtime, and a short way to connect something to it. */
function open() {
  const runtime = createActionRuntime();
  const put = (id: string, parts: object = {}, at: object = {}): any =>
    connectAction(
      runtime,
      defineAction(id, { does: id, invocation: 'inputless', mutate: () => id, ...parts } as never) as never,
      { node: 'page', invokedBy: 'user', ...at } as never,
    );
  return { runtime, inside: insideOf(runtime), put };
}

it('what is connected now, the oldest first, and the app is not asked for it', () => {
  const { inside, put } = open();
  const asked = vi.fn(() => true);
  const first = put('first', { settle: { writes: ['a'] } }, { enabled: asked });
  put('second', { invocation: 'scalar', inputSchema: NUMBER }, { input: () => ({ row: 2 }) });
  expect(inside.controls().map(({ binding, contract }) => [binding.definition.definitionId, contract.settle?.writes])).toEqual([['first', ['a']], ['second', undefined]]);
  expect(inside.controls().map(({ input }) => input?.())).toEqual([undefined, { row: 2 }]);
  expect(inside.controls()[0]!.binding).toBe(first.binding);
  first.disconnect();
  expect(inside.controls()).toHaveLength(1);
  expect(asked).not.toHaveBeenCalled();
});

it('for each control an offer, or why there is none', () => {
  const { inside, put } = open();
  const offerOf = (id: string, parts?: object, at?: object) => {
    const offer = inside.offerFor('agent', put(id, parts, at).binding);
    return typeof offer === 'string' ? offer : offer.inputMode;
  };
  const scalar = { invocation: 'scalar', inputSchema: NUMBER };
  expect(offerOf('plain')).toBe('none');
  expect(offerOf('open', scalar)).toBe('open');
  expect(offerOf('form', scalar, { input: () => ({ row: 1 }) })).toBe('bound');
  expect(offerOf('kept', { principal: { mayInvoke: ['human'] } })).toBe('for others');
  expect(offerOf('off', {}, { enabled: () => false })).toBe('off');
  expect(offerOf('seen', {}, { coverage: 'semantic' })).toBe('not executable');
  expect(offerOf('seen and off', {}, { coverage: 'semantic', enabled: () => false })).toBe('off');
  expect(offerOf('listener', { invocation: 'host' })).toBe('host only');
  expect(offerOf('unsaid', { invocation: 'scalar' })).toBe('not described');
});

it('it stays the same as long as the control does, and a control that has gone or moved has none', () => {
  const { inside, put } = open();
  let isOff = false;
  const here = put('here', {}, { enabled: () => !isOff });
  const first = inside.offerFor('agent', here.binding);
  expect(inside.offerFor('agent', here.binding)).toBe(first);
  here.touch();
  const second = inside.offerFor('agent', here.binding);
  expect(second).not.toBe(first);
  isOff = true;
  expect(inside.offerFor('agent', here.binding)).toBe('off');
  isOff = false;
  expect(inside.offerFor('agent', here.binding)).not.toBe(second);
  here.disconnect();
  expect(inside.offerFor('agent', here.binding)).toBe('gone on');
  const moves = (reader: string) => {
    const control = put(reader, {}, { [reader]: () => void control.touch() });
    return inside.offerFor('agent', control.binding);
  };
  expect([moves('enabled'), moves('busy')]).toEqual(['gone on', 'gone on']);
});

it('it stands apart from what the app is offered, and neither uses up the other', () => {
  const { runtime, inside, put } = open();
  let [isOff, ran] = [false, 0];
  const { binding } = put('here', { mutate: () => void (ran += 1) }, { enabled: () => !isOff });
  const [agent, user] = [runtime.forPrincipal('agent'), runtime.forPrincipal('user')];
  const [mine, own, looked] = [user.offers()[0]!, agent.offers()[0]!, inside.offerFor('agent', binding)];
  expect(looked).not.toBe(own);
  isOff = true;
  expect(inside.offerFor('agent', binding)).toBe('off'); // from here on this look counts no more, and no other
  isOff = false;
  const again = inside.offerFor('agent', binding);
  user.invoke(mine as never);
  agent.invoke(own as never);
  isOff = true;
  expect([user.offers(), agent.offers()]).toEqual([[], []]); // and now none of the app
  isOff = false;
  agent.invoke(again as never);
  expect(ran).toBe(3);
  for (const old of [looked, own]) expect(() => agent.invoke(old as never)).toThrow(/is stale/);
  expect(() => user.invoke(again as never)).toThrow(/belongs to principal 'agent'/);
});

it('whatever a look runs into, what the app was offered before still counts', () => {
  const { runtime, inside, put } = open();
  const user = runtime.forPrincipal('user');
  const breaks = () => {
    throw new Error('the reader broke');
  };
  const troubles = [['enabled', () => true, breaks], ['busy', () => undefined, breaks], ['busy', () => undefined, () => 'saving']] as const;
  for (const [n, [reader, before, during]] of troubles.entries()) {
    let read: () => unknown = before;
    const mutate = vi.fn();
    const { binding } = put(`here${n}`, { mutate }, { [reader]: () => read() });
    const look = () => inside.offerFor('agent', binding);
    look();
    const mine = user.offers().find(({ ref }) => ref.binding === binding);
    read = during;
    if (during === breaks) expect(look).toThrow(/the reader broke/);
    else look();
    read = before;
    user.invoke(mine as never);
    expect(mutate).toHaveBeenCalledTimes(1);
  }
});

it('what the app runs into uses up no look, and a look at a control that has gone is refused as each other offer', () => {
  const { runtime, inside, put } = open();
  let row: unknown = 1;
  const mutate = vi.fn();
  const { binding, disconnect } = put('send', { invocation: 'scalar', inputSchema: NUMBER, mutate }, { input: () => ({ row }) });
  const agent = runtime.forPrincipal('agent');
  const look = inside.offerFor('agent', binding);
  row = 'one';
  expect(() => agent.offers()).toThrow(ActionInputValidationError);
  row = 1;
  agent.invoke(look as never);
  disconnect();
  expect(() => agent.invoke(look as never)).toThrow(/is not a live offer/);
  expect(mutate).toHaveBeenCalledTimes(1);
});

it('a press that comes too late uses up nothing of the other either', () => {
  const { runtime, inside, put } = open();
  let [isBusy, ran] = [false, 0];
  let read = (): string | undefined => (isBusy ? 'saving' : undefined);
  const { binding } = put('here', { mutate: () => void (ran += 1) }, { busy: () => read() });
  const [agent, user] = [runtime.forPrincipal('agent'), runtime.forPrincipal('user')];
  const late = inside.offerFor('agent', binding);
  isBusy = true;
  const [mine] = user.offers();
  expect(() => agent.invoke(late as never)).toThrow(/does not select/);
  const broken = inside.offerFor('agent', binding);
  read = () => {
    read = () => 'saving';
    throw new Error('the reader broke');
  };
  expect(() => agent.invoke(broken as never)).toThrow(/the reader broke/);
  user.invoke(mine as never);
  expect(ran).toBe(1);
});

it('who only looks at a form reads nothing of it and asks no checker, so an empty one stands in the way of nobody', () => {
  const { runtime, inside, put } = open();
  const input = vi.fn(() => ({ row: '' }));
  const { binding } = put('send', { invocation: 'scalar', inputSchema: NUMBER, mutate: () => {} }, { input });
  put('other');
  expect(inside.offerFor('agent', binding)).toMatchObject({ inputMode: 'bound' });
  expect(input).not.toHaveBeenCalled();
  expect(() => runtime.forPrincipal('agent').offers()).toThrow(ActionInputValidationError); // as it always was
});

it('the press reads what stands in it then, and has that very thing checked once, at each press', () => {
  const { runtime, inside, put } = open();
  let form = { row: 1 };
  const [checked, got] = [[] as unknown[], [] as unknown[]];
  const inputSchema = { safeParse: (input: typeof form) => (checked.push(input), { success: true }) };
  const { binding } = put('send', { invocation: 'scalar', inputSchema, mutate: (input: unknown) => void got.push(input) }, { input: () => form });
  const [agent, user] = [runtime.forPrincipal('agent'), runtime.forPrincipal('user')];
  const press = () => agent.invoke(inside.offerFor('agent', binding) as never);
  const first = form;
  const [mine] = user.offers(); // the app is offered what stands in it now, checked, as it always was
  expect(checked.splice(0)).toEqual([first]);
  const second = (form = { row: 1 });
  const { transition } = press();
  press();
  user.invoke(mine as never);
  const isEach = (all: unknown[], ...ones: unknown[]) => all.length === ones.length && all.every((one, n) => one === ones[n]);
  expect([isEach(checked, second, second), isEach(got, second, second, first)]).toEqual([true, true]);
  expect(runtime.transitionFor(transition)).toMatchObject({ attribution: { principal: 'agent' }, input: { source: 'bound', provided: true } });
});

it('what does not fit at the press, or cannot be read, never begins, and it stands there by whom', async () => {
  const { runtime, inside, put } = open();
  const mutate = vi.fn();
  const broken = () => {
    throw new Error('no form');
  };
  for (const [id, input] of Object.entries({ wrong: () => ({ row: 'one' }), broken })) {
    const { binding } = put(id, { invocation: 'scalar', inputSchema: NUMBER, mutate }, { input });
    const made = runtime.forPrincipal('agent').invoke(inside.offerFor('agent', binding) as never);
    expect(await made.whenInvoked).toMatchObject({ status: 'refused' });
    expect(runtime.transitionFor(made.transition)).toMatchObject({ attribution: { principal: 'agent' }, invocationStatus: 'refused' });
  }
  expect(mutate).not.toHaveBeenCalled();
});

it('an input is checked as a press would check it, and nothing runs', () => {
  const { inside, put } = open();
  const mutate = vi.fn();
  const { binding } = put('pick', { invocation: 'scalar', inputSchema: NUMBER, mutate });
  expect(() => inside.validate(binding, { row: 'one' })).toThrow(ActionInputValidationError);
  expect(inside.validate(binding, { row: 1 })).toBeUndefined();
  expect(mutate).not.toHaveBeenCalled();
});

/** Writes down each press, and when its function was through. */
const writesTo = (lines: string[], name = ''): Follower => ({ control, by, offer, input }, go) => {
  const what = `${name}${control.binding.definition.definitionId}`;
  lines.push(`${by} ${what} ${JSON.stringify(input)}${offer ? ' by an offer' : ''}`);
  const made = go();
  lines.push(`${what} is through`);
  return made;
};

it('it stands around each press, whoever makes it and whatever comes of it', async () => {
  const { runtime, inside, put } = open();
  const lines: string[] = [];
  const leave = inside.follow(writesTo(lines));
  const pick = put('pick', { invocation: 'scalar', inputSchema: NUMBER, mutate: ({ row }: { row: number }) => void lines.push(`runs with ${row}`) });
  expect((await pick.invoke({ row: 1 }).whenInvoked).status).toBe('performed');
  runtime.forPrincipal('agent').invoke(inside.offerFor('agent', pick.binding) as never, { row: 2 } as never);
  put('listener', { invocation: 'host' }).invokeContinuation(() => 'done');
  put('form', { invocation: 'scalar', inputSchema: NUMBER, mutate: () => {} }, { input: () => ({ row: 3 }), invokedBy: undefined }).invoke();
  const broken = put('broken', { mutate: () => { throw new Error('no'); } }); // prettier-ignore
  expect((await broken.invoke().whenInvoked).status).toBe('failed');
  expect((await pick.invoke({ row: 'one' }).whenInvoked).status).toBe('refused');
  expect(lines).toEqual([
    'user pick [{"row":1}]', 'runs with 1', 'pick is through',
    'agent pick [{"row":2}] by an offer', 'runs with 2', 'pick is through',
    'user listener []', 'listener is through',
    'unknown form [{"row":3}]', 'form is through',
    'user broken []', 'broken is through',
    'user pick []', 'pick is through',
  ]); // prettier-ignore
  leave();
  pick.invoke({ row: 4 });
  expect(lines.at(-1)).toBe('runs with 4');
});

it("the app's own observer is a part of the press, and what it proves there is proven when the press is through", () => {
  const { runtime, inside, put } = open();
  const lines: string[] = [];
  let made!: Parameters<typeof runtime.transitionFor>[0];
  inside.follow((_press, go) => {
    const answer = go();
    lines.push(`through, ${runtime.transitionFor(answer.transition)!.effectStatus}`);
    return answer;
  });
  const onInvocation = (invocation: { transition: typeof made }, { settle }: { settle(effect: object): void }) => {
    made = invocation.transition;
    lines.push('observed');
    settle({ status: 'verified', evidence: 'yes' });
  };
  expect(put('save', { settle: { writes: ['a'] } }, { onInvocation, coverage: 'verifiable' }).invoke().transition).toBe(made);
  expect(lines).toEqual(['observed', 'through, verified']);
});

it('a press in the middle of another one stands inside of it, and the last follower stands outermost', () => {
  const { inside, put } = open();
  const lines: string[] = [];
  inside.follow(writesTo(lines, 'a:'));
  const leave = inside.follow(writesTo(lines, 'b:'));
  const inner = put('inner');
  const outer = put('outer', { mutate: () => inner.invoke() });
  outer.invoke();
  const through = (id: string) => [`a:${id} is through`, `b:${id} is through`];
  const begins = (id: string) => [`user b:${id} []`, `user a:${id} []`];
  expect(lines).toEqual([...begins('outer'), ...begins('inner'), ...through('inner'), ...through('outer')]);
  leave();
  lines.length = 0;
  inner.invoke();
  expect(lines).toEqual(['user a:inner []', 'a:inner is through']);
});

it('what the runtime turns away before it writes anything down is no press', () => {
  const { inside, put } = open();
  const lines: string[] = [];
  inside.follow(writesTo(lines));
  expect(() => put('off', {}, { enabled: () => false }).invoke()).toThrow(/is disabled/);
  expect(lines).toEqual([]);
});

it('only a runtime of this library has the door, and an app does not get it', () => {
  const { runtime } = open();
  expect(() => insideOf({ ...runtime } as never)).toThrow(/the very runtime/);
  expect(Object.keys(library).filter((name) => /inside/i.test(name))).toEqual([]);
});
