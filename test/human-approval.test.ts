/**
 * THE YES OF A PERSON. Where the app wants one, an agent's press runs nothing until an action list has asked a person and
 * the person has said yes. `fire()` holds to that in one place. So each way to it is tried here, and what a caller could
 * write to get past it.
 *
 * What is open on purpose stands here too, so that it can neither grow nor go away unseen: a person and the app itself
 * answer for themselves, and what is only reported is written down.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList, type ActionListPort } from '../src/action-list/index.js';
import { Session, buildNavigationGraph } from '../src/index.js';
import type { FireOptions, SessionOptions } from '../src/index.js';
import { testApp } from '../src/testing/index.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Each way in which an app says that it wants one. */
const WANTED = [
  ['confirm: true', 'checkout.place-order'],
  ['a policy with requiresHumanApproval', 'checkout.close-account'],
  ['a confirm that only a mounted part has brought', 'checkout.send-voucher'],
] as const;

const map = buildNavigationGraph('shop', {
  pages: {
    checkout: {
      actions: {
        'place-order': { does: 'Place the order', confirm: true },
        'close-account': { does: 'Close the account', principalPolicy: { requiresHumanApproval: true } },
        'send-voucher': { does: 'Send a voucher' },
        'add-note': { does: 'Add a gift note' },
      },
    },
  },
});

function open(options: Partial<SessionOptions> = {}) {
  const ran: [string, unknown][] = [];
  const warned: string[] = [];
  const session = map.createSession({ node: 'checkout', state: {}, onWarn: (text: string) => void warned.push(text), ...options });
  const runs = (name: string) => (input: unknown) => void ran.push([`checkout.${name}`, input]);
  const names = ['place-order', 'close-account', 'send-voucher', 'add-note'];
  session.registerActions('checkout', { handlers: Object.fromEntries(names.map((name) => [name, runs(name)])) });
  session.registerActions('checkout', { actions: { 'send-voucher': { does: 'x', confirm: true, handler: runs('send-voucher') } } });
  /** What the app is told about a press that brings no yes. */
  const told = () => warned.filter((text) => text.includes("a person's yes"));
  /** The presses on the record, and who made them. */
  const pressed = () => session.transitions().flatMap(({ cause }) => (cause.kind === 'fired' ? [[cause.affordanceId, cause.principal]] : []));
  return { session, ran, told, pressed };
}

/** With the real FootTrail. `press` is its way for a person, and the page keeps that for itself. */
function joined() {
  const app = open();
  const list = createActions(createTrail());
  const presses = new Map<string, ReturnType<typeof list.add>['press']>();
  const add: ActionListPort['add'] = (name, action) => {
    const added = list.add(name, action);
    presses.set(name, added.press);
    return added;
  };
  joinActionList(app.session, { ...list, add });
  const agent = list.agent();
  agent.look();
  return { ...app, agent, press: (name: string, input: unknown, by: 'user' | 'system') => presses.get(name)!(input, by) };
}

/** What a list brings, as far as somebody outside could know it. */
const LOOKS_LIKE_IT = { isApproved: true, wrote: () => undefined };
const FORGED: Record<string, object> = {
  'confirm: true': { confirm: true },
  'the name of a question': { askId: 'ask#1' },
  'a word that says so': { approved: true, isApproved: true, approvedBy: 'user', yes: true },
  'an object like the one a list brings': {
    via: LOOKS_LIKE_IT,
    viaList: LOOKS_LIKE_IT,
    VIA_LIST: LOOKS_LIKE_IT,
    [Symbol('hcifootprint: through an action list')]: LOOKS_LIKE_IT,
    [Symbol.for('hcifootprint: through an action list')]: LOOKS_LIKE_IT,
  },
};

describe.each(WANTED)('%s', (_how, id) => {
  it('refuses the press of a list that brings no yes, and nothing of the app runs', async () => {
    const { session, ran, pressed } = open();
    const fired = agentPress(session, id, { payload: { total: 10 } });
    expect(fired).toEqual({ ok: false, reason: 'APPROVAL_REQUIRED', affordanceId: id });
    await tick();
    expect([ran, pressed(), session.focusHistory]).toEqual([[], [], []]);
    expect(session.gaps()).toMatchObject([
      { kind: 'fire-rejected', affordanceId: id, rejectionReason: 'APPROVAL_REQUIRED', principal: 'agent' },
    ]);
  });

  it('refuses a press that does not say whose it is, each time, and the app hears once what to do', async () => {
    const { session, ran, told } = open();
    const unsaid = { payload: { total: 10 } } as FireOptions;
    const presses = [unsaid, unsaid, { source: 'unknown' }, undefined] as const;
    for (const press of presses) expect(session.fire(id, press as FireOptions)).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    await tick();
    expect(ran).toEqual([]);
    expect(session.gaps()).toHaveLength(presses.length);
    expect(told()).toEqual([
      `hcifootprint: fire('${id}') was refused, because the app wants a person's yes to it: a press by a person says ` +
        `source: 'user', and an agent asks through an action list (joinActionList), which asks the person first.`,
    ]);
  });

  it.each(['user', 'system'] as const)('lets a press of %s run, with the very object that came', async (source) => {
    const { session, ran, told } = open();
    const payload = { total: 10 };
    expect(session.fire(id, { source, payload }).ok).toBe(true);
    await tick();
    expect(ran).toEqual([[id, payload]]);
    expect(ran[0][1]).toBe(payload);
    expect(told()).toEqual([]);
  });

  it('writes down what is only reported, whoever did it, and refuses none of it', async () => {
    const { session, ran, told, pressed } = open();
    for (const source of ['agent', 'unknown', undefined]) {
      expect(session.fire(id, { source, invoke: false } as FireOptions).ok).toBe(true);
    }
    await tick();
    expect(pressed()).toEqual([[id, 'agent'], [id, 'unknown'], [id, 'unknown']]);
    expect([ran, session.gaps(), told()]).toEqual([[], [], []]);
  });

  it.each(Object.entries(FORGED))('takes no yes from outside: %s', async (_what, forged) => {
    const { session, ran } = open();
    expect(session.fire(id, { source: 'agent', ...forged } as never)).toMatchObject({ ok: false, reason: 'LIST_REQUIRED' });
    expect(session.fire(id, forged as never)).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    await tick();
    expect(ran).toEqual([]);
  });

  it('through the list: a yes lets it run once, and what runs is what was approved', async () => {
    const { agent, ran, session, told } = joined();
    const input = { payload: { total: 10 } };
    const answer = await agent.ask(id, input);
    expect(answer).toMatchObject({ refused: 'needs a yes', why: [expect.stringMatching(/: \{"total":10\}$/)] });
    expect(ran).toEqual([]);
    input.payload.total = 500; // whoever has asked still holds it
    const heard = answer.yes?.();
    input.payload.total = 999_999;
    expect(await heard).toMatchObject({ ended: 'done' });
    await answer.yes?.(); // a second click
    agent.look();
    expect(await agent.ask(id, { payload: { total: 10 } })).toMatchObject({ refused: 'needs a yes' });
    expect(ran).toEqual([[id, { total: 10 }]]);
    expect(told()).toEqual([]);
    // The same press from another list, right after: the yes was for this one's own.
    expect(agentPress(session, id, { payload: { total: 10 } })).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    await tick();
    expect(ran).toHaveLength(1);
  });

  it('through the list: without a yes nothing runs, also when one comes after the no', async () => {
    const { agent, ran } = joined();
    const answer = await agent.ask(id);
    answer.no?.();
    await answer.yes?.();
    await tick();
    expect(ran).toEqual([]);
  });

  it('through the list: a yes runs nothing when the page has gone on since the question', async () => {
    const { agent, ran, session } = joined();
    const answer = await agent.ask(id, { payload: { total: 10 } });
    session.updateState({ total: 500 });
    expect(await answer.yes?.()).toMatchObject({ refused: 'gone on' });
    await tick();
    expect(ran).toEqual([]);
  });

  it('through the list: only the yes of a person counts', async () => {
    const { agent, ran } = joined();
    for (const said of ['system', false, null, undefined] as const) {
      const [answer] = await agent.turn([{ ask: id }], () => said);
      expect(answer).toHaveProperty('refused');
    }
    await tick();
    expect(ran).toEqual([]);
    expect(await agent.turn([{ ask: id }], () => 'user')).toMatchObject([{ ended: 'done' }]);
    expect(ran).toEqual([[id, undefined]]);
  });

  it.each(['user', 'system'] as const)('through the list: a press of %s is not asked for one', async (by) => {
    const { press, pressed, ran } = joined();
    await press(id, { payload: { total: 10 } }, by);
    expect([ran, pressed()]).toEqual([[[id, { total: 10 }]], [[id, by]]]);
  });
});

it('the app is told once for each action', () => {
  const { session, told } = open();
  for (const [, id] of [...WANTED, ...WANTED]) session.fire(id, { source: 'unknown' });
  expect(told()).toHaveLength(WANTED.length);
});

it('an action for which the app wants none runs for an agent as well', async () => {
  const { session, ran, told } = open();
  const payload = { text: 'Happy birthday' };
  expect(agentPress(session, 'checkout.add-note', { payload }).ok).toBe(true);
  await tick();
  expect(ran).toEqual([['checkout.add-note', payload]]);
  expect(told()).toEqual([]);
});

describe('each way to a press comes to the same place', () => {
  it('a session without the tree', () => {
    const session = new Session(map.spec, { node: 'checkout', state: {}, onWarn: () => undefined });
    session.registerHandlers({ group: 'desk', handlers: { 'checkout.place-order': () => undefined } });
    expect(agentPress(session, 'checkout.place-order')).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    expect(session.fire('checkout.place-order', { source: 'user' }).ok).toBe(true);
  });

  it('a port, which goes by the one it was made for', () => {
    const { session } = open();
    expect(session.asHuman().fire('checkout.place-order').ok).toBe(true);
    expect(session.asSystem().fire('checkout.place-order').ok).toBe(true);
  });

  it('the agent of the testing door, which comes through a list', async () => {
    const { session, ran } = open();
    const app = testApp({ session });
    app.agent.look();
    expect(await app.agent.ask('checkout.place-order')).toMatchObject({ refused: 'needs a yes' });
    expect(ran).toEqual([]);
  });

  /** After the arm for a tour, an agent could find each button of this kind by pressing it, and would hear that it went well. */
  it('a tour, which lets a button pass that nothing is bound to', () => {
    const session = map.createSession({ node: 'checkout', allowUnmaterializedFires: true, onWarn: () => undefined });
    expect(agentPress(session, 'checkout.place-order')).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    expect(agentPress(session, 'checkout.add-note')).toMatchObject({ ok: true, executed: false });
    expect(session.gaps().map(({ kind }) => kind)).toEqual(['fire-rejected', 'unmaterialized-fire']);
  });
});

/** A person would be asked for nothing. So all that is about the button comes first, then who may press it. */
describe('nobody is asked for a yes to a press that could not run', () => {
  const NEVER = { ready: { eq: true } };
  const parse = () => {
    throw new Error('there is no total');
  };
  it.each([
    ['the condition of the action does not hold', 'GUARD_FAILED', { when: NEVER }],
    ['the checker of the app says no', 'PAYLOAD_INVALID', { input: { parse } }],
    ['the action takes no input', 'PAYLOAD_INVALID', { input: 'none' }],
    ['the button is off', 'TOOL_DISABLED', { enabledWhen: NEVER }],
    ['nothing is bound to it', 'NOT_MATERIALIZED', { isBound: false }],
    ['it is at work already', 'PRIOR_FIRE_PENDING', { concurrency: { mode: 'single-flight' } }],
    ['no agent may do it', 'PRINCIPAL_NOT_ALLOWED', { principalPolicy: { mayInvoke: ['human'] } }],
    ['nobody could see whether it has worked', 'EFFECT_NOT_VERIFIABLE', { hasEffectPolicy: true }],
  ] as const)('%s: %s', async (_when, reason, { isBound = true, hasEffectPolicy = false, ...declared }: Record<string, unknown>) => {
    const session = buildNavigationGraph('till', {
      pages: { till: { actions: { pay: { does: 'Pay', confirm: true, ...declared } } } },
    }).createSession({
      node: 'till',
      state: { ready: false },
      enforcePrincipalPolicy: true,
      ...(hasEffectPolicy ? { effectPolicy: { highEffectRequiresVerify: true } } : {}),
      onWarn: () => undefined,
    });
    if (isBound) session.registerActions('till', { handlers: { pay: () => new Promise(() => undefined) } });
    if (reason === 'PRIOR_FIRE_PENDING') session.fire('till.pay', { source: 'user' });
    const payload = reason === 'PAYLOAD_INVALID' ? { sum: 5 } : undefined;
    expect(agentPress(session, 'till.pay', { payload })).toMatchObject({ ok: false, reason });

    const list = createActions(createTrail());
    joinActionList(session, list);
    const agent = list.agent();
    agent.look();
    expect(await agent.ask('till.pay', { payload })).not.toHaveProperty('yes');
  });
});
