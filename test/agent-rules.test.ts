/**
 * `confirm` and `principalPolicy` stay with the function they were said beside, also where the action is declared already.
 * They hold back an agent. A person's press, and everything else the declaration says, stay as they were.
 */
import { describe, expect, it } from 'vitest';
import { defineJourneyMap, fromLiveStore, serveToAgent } from '../src/index.js';
import type { InteractionSession } from '../src/index.js';
import { AgentRules } from '../src/traverse/agent-rules.js';

const BY = { by: 'ada' };
const HUMAN = { principalPolicy: { mayInvoke: ['human' as const] } };
const GATES = { requireHumanApproval: true, enforcePrincipalPolicy: true } as const;
const tick = (): Promise<void> => new Promise((done) => setImmediate(done));

type Rules = Record<string, unknown>;
type Any = any; // the doors are typed by the map; these tests also pass what plain JavaScript can

const map = (inMap: Rules = {}): Any =>
  defineJourneyMap('shop', {
    pages: {
      cart: {
        areas: { row: { repeats: true, instances: () => ['A', 'B', 'C'] } },
        actions: { wipe: { does: 'Empty the cart', ...inMap } },
      },
    },
  });

const open = (inMap: Rules = {}, options: Rules = GATES) => {
  const ran: string[] = [];
  const warned: string[] = [];
  const session: InteractionSession = map(inMap).createSession({
    node: 'cart', state: { ready: false }, onWarn: (text: string) => void warned.push(text), ...options,
  });
  return { ran, warned, session, run: (name: string) => () => void ran.push(name) };
};

const press = (session: InteractionSession, source: string, id = 'cart.wipe', instance?: string): string => {
  const result = session.fire(id, { source, ...(instance === undefined ? {} : { instance }) } as Any);
  return result.ok ? 'ran' : result.reason;
};
const edge = (session: InteractionSession, id = 'cart.wipe'): Any =>
  session.available().edges.find((one) => one.affordanceId === id);

/** Every way in which a function joins an action that the map declares. */
const JOINS: [string, (session: Any, rules: Rules, handler: () => void) => { unregister(): void }][] = [
  ['registerAction', (session, rules, handler) => session.registerAction('cart', 'wipe', { does: 'x', ...rules, handler })],
  ['registerActions({ actions })', (session, rules, handler) =>
    session.registerActions('cart', { actions: { wipe: { does: 'x', ...rules, handler } } })],
  ['a live store', (session, rules, handler) => {
    const actions = () => [{ node: 'cart', name: 'wipe', does: 'x', handler, ...rules }];
    return { unregister: fromLiveStore({ subscribe: () => () => {}, actions } as Any).attach(session) };
  }],
];

describe.each(JOINS)('a function that joins an action of the map: %s', (_name, join) => {
  it('confirm: an agent needs a yes, a person does not', async () => {
    const { session, ran, run } = open();
    join(session, { confirm: true }, run('wipe'));
    expect(edge(session).highEffect).toBe(true);
    expect(press(session, 'agent')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'system')).toBe('ran');
    const { askId } = session.confirmAsk('cart.wipe', { source: 'agent' } as Any);
    session.approveAsk(askId, BY);
    expect(session.fire('cart.wipe', { source: 'agent', askId }).ok).toBe(true);
    await tick();
    expect(ran).toHaveLength(3);
  });

  it('mayInvoke: people only means that no agent runs it', async () => {
    const { session, ran, run } = open();
    join(session, HUMAN, run('wipe'));
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(press(session, 'unknown')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'system')).toBe('ran');
    await tick();
    expect(ran).toHaveLength(2);
  });

  it('requiresHumanApproval counts too', () => {
    const { session, run } = open();
    join(session, { principalPolicy: { requiresHumanApproval: true, decisionOwner: 'human' } }, run('wipe'));
    expect(press(session, 'agent')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user')).toBe('ran');
    expect(edge(session).decisionOwner).toBe('human');
    expect(edge(session)).not.toHaveProperty('mayInvoke');
  });

  it('confirm alone leaves the policy of the map as it is', () => {
    const { session, run } = open(HUMAN);
    join(session, { confirm: true }, run('wipe'));
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(edge(session)).toMatchObject({ highEffect: true, mayInvoke: ['human'] });
  });

  it('a part can add a rule and never take one away', () => {
    const strict = { confirm: true, principalPolicy: { mayInvoke: ['human', 'agent'], decisionOwner: 'human' } };
    const { session, run } = open(strict);
    join(session, { confirm: false, principalPolicy: { mayInvoke: ['agent'], requiresHumanApproval: false } }, run('wipe'));
    expect(press(session, 'agent')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user')).toBe('ran');
    expect(edge(session)).toMatchObject({ highEffect: true, mayInvoke: ['human', 'agent'], decisionOwner: 'human' });
  });

  it('never blocks a person, not even with a list they are not on', () => {
    const { session, run } = open();
    join(session, { principalPolicy: { mayInvoke: ['agent'] } }, run('wipe'));
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'agent')).toBe('ran');
    expect(edge(session).mayInvoke).toEqual(['human', 'agent', 'system']);
  });

  it('the rule goes when its part goes', () => {
    const { session, run } = open();
    session.registerActions('cart' as Any, { handlers: { wipe: run('plain') } });
    const part = join(session, { confirm: true, ...HUMAN }, run('wipe'));
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    part.unregister();
    expect(edge(session)).not.toHaveProperty('mayInvoke');
    expect(edge(session).highEffect).toBe(false);
  });

  it('nothing else of the part is taken over', () => {
    const { session, run } = open();
    join(session, { confirm: true, enabledWhen: { ready: { eq: true } }, input: { type: 'object', required: ['n'] } }, run('wipe'));
    expect(edge(session)).toMatchObject({ description: 'Empty the cart' });
    expect(edge(session).enabled).toBeUndefined();
    expect(edge(session).schema).toBeUndefined();
    expect(press(session, 'user')).toBe('ran');
  });

  it('a part that says nothing changes nothing', () => {
    const { session, run } = open();
    join(session, {}, run('wipe'));
    expect(edge(session).highEffect).toBe(false);
    expect(edge(session)).not.toHaveProperty('mayInvoke');
    expect(press(session, 'agent')).toBe('ran');
  });

  it('a policy that cannot be read is refused, and its function is not connected', async () => {
    const { session, ran, run } = open();
    expect(() => join(session, { principalPolicy: { mayInvoke: ['user'] } }, run('wipe'))).toThrow(/write 'human'/);
    press(session, 'user');
    await tick();
    expect(ran).toEqual([]);
  });
});

describe('rows of a list', () => {
  const rows = (session: Any, said: Record<string, Rules>, run: (name: string) => () => void) =>
    Object.entries(said).map(([instance, rules]) =>
      session.registerActions('cart.row', { instance, actions: { drop: { does: `Drop ${instance}`, ...rules, handler: run(instance) } } }));

  it.each([
    [{ A: { confirm: true }, B: {} }],
    [{ A: {}, B: { confirm: true } }],
    [{ A: { confirm: true }, B: { principalPolicy: { decisionOwner: 'human' } } }],
  ])('%j: one row that asks holds an agent on all rows', async (said) => {
    const { session, ran, run } = open();
    rows(session, said, run);
    expect(press(session, 'agent', 'cart.row.drop', 'A')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user', 'cart.row.drop', 'A')).toBe('ran');
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('ran');
    await tick();
    expect(ran).toEqual(['A', 'B']);
  });

  it('a row that opens an address and has no function counts as well', () => {
    const { session } = open({}, { ...GATES, navigate: () => {} });
    const link = (instance: string, rules: Rules) =>
      session.registerActions('cart.row' as Any, { instance, actions: { open: { does: 'Open', binding: { kind: 'url', href: '/open' }, ...rules } } } as Any);
    link('A', { confirm: true });
    link('B', {});
    expect(edge(session, 'cart.row.open').highEffect).toBe(true);
    expect(press(session, 'agent', 'cart.row.open', 'A')).toBe('APPROVAL_REQUIRED');
  });

  it('the rule stays for as long as one row still says it', () => {
    const { session, run } = open();
    const [a, b] = rows(session, { A: HUMAN, B: HUMAN, C: {} }, run);
    a.unregister();
    expect(press(session, 'agent', 'cart.row.drop', 'C')).toBe('PRINCIPAL_NOT_ALLOWED');
    b.unregister();
    expect(press(session, 'agent', 'cart.row.drop', 'C')).toBe('ran');
  });
});

describe('a live store', () => {
  const store = (first: Rules[]) => {
    let now = first;
    let tell = (): void => {};
    const source = fromLiveStore({ subscribe: (told: () => void) => ((tell = told), () => {}), actions: () => now } as Any);
    return { source, says: (next: Rules[]) => { now = next; tell(); } };
  };
  const row = (instance: string, rules: Rules = {}, handler = () => {}): Rules =>
    ({ node: 'cart.row', name: 'drop', instance, does: 'Drop', handler, ...rules });

  it('a later row keeps its own rule, although the first row declares the action', () => {
    const { session } = open();
    store([row('A'), row('B', { confirm: true })]).source.attach(session);
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('ran');
  });

  it.each([0, 1])('a rule that changes on row %i counts from the next read, both ways, and moves nothing else', (at) => {
    const { session } = open();
    const { source, says } = store([row('A'), row('B')]);
    source.attach(session);
    const list = (rules: Rules) => [row('A', at === 0 ? rules : {}), row('B', at === 1 ? rules : {})];
    const { version } = session;
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('ran');
    says(list({ confirm: true }));
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
    says(list({ principalPolicy: { mayInvoke: ['agent'] } }));
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('ran');
    says(list(HUMAN));
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('PRINCIPAL_NOT_ALLOWED');
    says(list({}));
    expect(session.structureVersion).toBe(version);
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('ran');
  });

  it('the row that declared the action can add a rule and not take back what it declared', () => {
    const { session } = open();
    const { source, says } = store([row('A', { confirm: true })]);
    source.attach(session);
    says([row('A', HUMAN)]);
    expect(edge(session, 'cart.row.drop')).toMatchObject({ highEffect: true, mayInvoke: ['human', 'system'] });
    says([row('A')]);
    expect(press(session, 'agent', 'cart.row.drop', 'A')).toBe('APPROVAL_REQUIRED');
  });

  it('a row says something new after the row that declared the action has left: it is kept, and the list goes on', () => {
    const { session, warned } = open();
    const { source, says } = store([row('A'), row('B')]);
    source.attach(session, (text) => void warned.push(text));
    says([row('B')]);
    says([row('B', { confirm: true }), row('C')]);
    expect(warned.join()).not.toMatch(/could not be reconciled/);
    expect(press(session, 'user', 'cart.row.drop', 'C')).toBe('ran');
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
  });

  it.each([
    ['read', { mayInvoke: [] }, /mayInvoke is empty/],
    ['copied', { mayInvoke: ['human', 'system'], note: () => {} }, /could not be cloned/],
  ])('a changed policy that cannot be %s is disclosed, and the rule from before stays', (_what, principalPolicy, why) => {
    const { session, warned } = open();
    const { source, says } = store([row('A'), row('B', HUMAN)]);
    source.attach(session, (text) => void warned.push(text));
    says([row('A'), row('B', { principalPolicy })]);
    expect(warned.join()).toMatch(/could not be reconciled/);
    expect(warned.join()).toMatch(why);
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('PRINCIPAL_NOT_ALLOWED');
  });

  it('says the same again: nothing is registered anew', () => {
    const { session, warned } = open();
    const { source, says } = store([row('A', { confirm: true, ...HUMAN })]);
    source.attach(session);
    const { version } = session;
    says([row('A', { confirm: true, principalPolicy: { mayInvoke: ['human'] } })]);
    expect(session.version).toBe(version);
    expect(warned).toEqual([]);
  });
});

describe('the doors an agent comes through', () => {
  it('without approvals on record the model is still asked to confirm first', async () => {
    const { session, ran, run } = open({}, {});
    session.registerAction('cart' as Any, 'wipe', { does: 'x', confirm: true, handler: run('wipe') });
    const door = serveToAgent(session as Any);
    expect(door.call('shop.do_action', { action: 'wipe' }).ok).toBe(false);
    expect(door.call('shop.do_action', { action: 'wipe', confirm: true }).ok).toBe(true);
    await tick();
    expect(ran).toEqual(['wipe']);
  });

  it('the developer is told once when an agent runs such an action and no approvals are asked for', () => {
    const { session, warned, run } = open({}, {});
    session.registerAction('cart' as Any, 'wipe', { does: 'x', confirm: true, handler: run('wipe') });
    press(session, 'user');
    expect(warned.filter((text) => text.includes('high-effect'))).toHaveLength(0);
    press(session, 'agent');
    expect(warned.filter((text) => text.includes('high-effect'))).toHaveLength(1);
  });

  it('a rule needs its switch, as in the map: without enforcement mayInvoke is only shown', () => {
    const { session, run } = open({}, { requireHumanApproval: true });
    session.registerAction('cart' as Any, 'wipe', { does: 'x', ...HUMAN, handler: run('wipe') });
    expect(edge(session).mayInvoke).toEqual(['human', 'system']);
    expect(press(session, 'agent')).toBe('ran');
  });

  it('counts the part that arrives while the press is being checked', async () => {
    const { session, ran, run } = open({ input: { safeParse: (value: unknown) => (arrive(), { success: true, data: value }) } });
    let here = false;
    const arrive = (): void => {
      if (here) return;
      here = true;
      session.registerAction('cart' as Any, 'wipe', { does: 'x', confirm: true, handler: run('late') });
    };
    session.registerActions('cart' as Any, { handlers: { wipe: run('early') } });
    const result = session.fire('cart.wipe', { source: 'agent', payload: { n: 1 } });
    expect(here).toBe(true);
    expect(result.ok ? 'ran' : result.reason).toBe('APPROVAL_REQUIRED');
    await tick();
    expect(ran).toEqual([]);
  });

  it('effectPolicy looks at an agent with the rule and at a person without it', () => {
    const { session, run } = open({}, { effectPolicy: { highEffectRequiresVerify: true } });
    session.registerAction('cart' as Any, 'wipe', { does: 'x', confirm: true, handler: run('wipe') });
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'system')).toBe('ran');
    expect(press(session, 'agent')).not.toBe('ran');
  });
});

it('a part that has left cannot say anything more', () => {
  const { session, run } = open();
  const part: Any = session.registerAction('cart' as Any, 'wipe', { does: 'x', handler: run('wipe') });
  const group: Any = session.registerActions('cart' as Any, { handlers: { wipe: run('wipe') } });
  part.unregister();
  group.unregister();
  group[Symbol.for('hcifootprint.given-with')]('wipe', { confirm: true });
  expect(edge(session).highEffect).toBe(false);
});

it('nothing is left behind when the last rule goes: the declaration itself comes back', () => {
  const rules = new AgentRules();
  const declared: Any = { id: 'cart.wipe', highEffect: false };
  rules.set('cart.wipe', 'one', { confirm: true });
  rules.set('cart.wipe', 'two', HUMAN);
  rules.drop('one');
  expect(rules.strictest(declared)).toEqual({ highEffect: false, principalPolicy: { mayInvoke: ['human', 'system'] } });
  rules.set('cart.wipe', 'two', {});
  expect(rules.strictest(declared)).toBe(declared);
});

it('the app cannot change a rule by editing the object it came in', () => {
  const { session, run } = open();
  const principalPolicy: Any = { mayInvoke: ['human'] };
  session.registerAction('cart' as Any, 'wipe', { does: 'x', principalPolicy, handler: run('wipe') });
  principalPolicy.mayInvoke.push('agent');
  expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
});

it('two parts and the map: only who all of them let in, and nobody where they contradict each other', () => {
  const { session, run } = open({ principalPolicy: { mayInvoke: ['agent'] } });
  session.registerAction('cart' as Any, 'wipe', { does: 'x', ...HUMAN, handler: run('wipe') });
  expect(edge(session).mayInvoke).toEqual([]);
  expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
});
