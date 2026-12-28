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

/** Policies for people only that an app can hand over and that do not copy, or not as they look. */
const ODD: Record<string, () => Any> = {
  'in a proxy, as reactive stores give them': () => new Proxy({ mayInvoke: new Proxy(['human'], {}) }, {}),
  'with a function beside it': () => ({ mayInvoke: ['human'], note: () => {} }),
  'with a link back to itself': () => { const policy: Any = { mayInvoke: ['human'] }; policy.self = policy; return policy; },
  'of a class with getters': () => new (class { get mayInvoke() { return ['human']; } })(),
};

/** Together as one object, and what a rule works out stays worked out: a spread would run it, or leave it out. */
const beside = (rules: Rules, rest: object): Any => Object.defineProperties(rest, Object.getOwnPropertyDescriptors(rules));

/** Every way in which a function joins an action that the map declares. */
const JOINS: [string, (session: Any, rules: Rules, handler: () => void) => { unregister(): void }][] = [
  ['registerAction', (session, rules, handler) => session.registerAction('cart', 'wipe', beside(rules, { does: 'x', handler }))],
  ['registerActions({ actions })', (session, rules, handler) =>
    session.registerActions('cart', { actions: { wipe: beside(rules, { does: 'x', handler }) } })],
  ['a live store', (session, rules, handler) => {
    const actions = () => [beside(rules, { node: 'cart', name: 'wipe', does: 'x', handler })];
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

  it('the approval that the map wants stays, whatever policy a part brings', () => {
    const { session, run } = open({ principalPolicy: { requiresHumanApproval: true, decisionOwner: 'agent' } });
    join(session, { principalPolicy: { mayInvoke: ['human', 'agent'], decisionOwner: 'human' } }, run('wipe'));
    expect(press(session, 'agent')).toBe('APPROVAL_REQUIRED');
    expect(edge(session).decisionOwner).toBe('agent');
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

  it('a policy that cannot be read lets no agent in, says so once, and takes nothing from a person', async () => {
    const { session, ran, warned, run } = open();
    join(session, { principalPolicy: { mayInvoke: ['user'] } }, run('wipe'));
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(press(session, 'user')).toBe('ran');
    await tick();
    expect(ran).toEqual(['wipe']);
    expect(warned.filter((text) => /'cart.wipe' came with .* that cannot be read.*write 'human'/.test(text))).toHaveLength(1);
  });

  it('a word that a policy does not have lets no agent in either: ignored, it would hold nobody back', () => {
    const { session, warned, run } = open();
    join(session, { principalPolicy: { needsHumanApproval: true } }, run('wipe'));
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(press(session, 'user')).toBe('ran');
    expect(warned.join()).toMatch(/cannot be read.*has no 'needsHumanApproval'/);
  });

  it.each(Object.entries(ODD))('a policy that can be read counts, whatever object it comes in: %s', (_what, make) => {
    const { session, run } = open();
    join(session, { principalPolicy: make() }, run('wipe'));
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
  });

  it.each(['yes', 1])('a confirm of %j counts as true does', (confirm) => {
    const { session, run } = open();
    join(session, { confirm } as Any, run('wipe'));
    expect(press(session, 'agent')).toBe('APPROVAL_REQUIRED');
  });

  it('a confirm that throws when it is read lets no agent in, and takes nothing from a person', () => {
    const { session, warned, run } = open();
    join(session, Object.defineProperty({}, 'confirm', { enumerable: false, get: () => { throw new Error('the store is gone'); } }), run('wipe'));
    expect(press(session, 'user')).toBe('ran');
    expect(press(session, 'agent')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(edge(session).highEffect).toBe(true);
    expect(warned.join()).toMatch(/cannot be read.*the store is gone/);
  });

  it('a port that speaks for a person or for the app asks by the declaration, a port for an agent by the row', () => {
    const { session, run } = open({}, {});
    join(session, { confirm: true }, run('wipe'));
    const said = (source: string) => serveToAgent(session as Any, { source } as Any).call('shop.do_action', { action: 'wipe' });
    expect(said('user').ok).toBe(true);
    expect(said('system').ok).toBe(true);
    expect(said('agent')).toMatchObject({ ok: false, judgment: 'needs-confirm' });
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

  it('the rule of a row with an address and no function goes with the row', () => {
    const { session } = open({}, { ...GATES, navigate: () => {} });
    const link = session.registerActions('cart.row' as Any, { instance: 'A', actions: { open: { does: 'Open', binding: { kind: 'url', href: '/open' }, confirm: true } } } as Any);
    session.registerActions('cart.row' as Any, { instance: 'B', actions: { open: { does: 'Open', binding: { kind: 'url', href: '/open' } } } } as Any);
    link.unregister();
    expect(edge(session, 'cart.row.open').highEffect).toBe(false);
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

  it.each([0, 1])('a rule that row %i says later counts from the next read, stays with the row, and moves nothing else', (at) => {
    const { session } = open();
    const { source, says } = store([row('A'), row('B')]);
    source.attach(session);
    const list = (rules: Rules) => [row('A', at === 0 ? rules : {}), row('B', at === 1 ? rules : {})];
    const { structureVersion } = session;
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('ran');
    says(list({ confirm: true }));
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
    says(list({ principalPolicy: { mayInvoke: ['agent'] } }));
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('ran');
    says(list(HUMAN));
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('PRINCIPAL_NOT_ALLOWED');
    says(list({}));
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(edge(session, 'cart.row.drop').highEffect).toBe(true);
    expect(session.structureVersion).toBe(structureVersion);
  });

  it('a read that ends half-way has still taken in every rule', () => {
    const { session, warned } = open();
    const { source, says } = store([row('A'), row('B'), row('C')]);
    source.attach(session, (text) => void warned.push(text));
    // The row that declared the action leaves, so greying out B throws, and the read never gets to C.
    says([row('B', { enabled: false }), row('C', { confirm: true })]);
    expect(warned.join()).toMatch(/could not be reconciled/);
    session.registerActions('cart.row', { instance: 'D', actions: { drop: { does: 'x', handler: () => {} } } });
    expect(press(session, 'agent', 'cart.row.drop', 'C')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'user', 'cart.row.drop', 'C')).toBe('ran');
  });

  it('a rule that a row works out counts from the first read, whether the row joins an action or declares one', () => {
    class Row {
      node = 'cart.row';
      does = 'x';
      handler = () => {};
      constructor(readonly name: string, readonly instance: string, readonly amount: number) {}
      get confirm() { return this.amount > 100; }
      get principalPolicy() { return this.amount > 1000 ? HUMAN.principalPolicy : undefined; }
    }
    const { session } = open();
    session.registerActions('cart.row', { instance: 'Z', actions: { joined: { does: 'x', handler: () => {} } } });
    for (const name of ['joined', 'fresh', 'people']) store([new Row(name, 'A', name === 'people' ? 5000 : 500) as Any]).source.attach(session);
    expect(press(session, 'agent', 'cart.row.joined', 'A')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'agent', 'cart.row.fresh', 'A')).toBe('APPROVAL_REQUIRED');
    expect(press(session, 'agent', 'cart.row.people', 'A')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(press(session, 'user', 'cart.row.people', 'A')).toBe('ran');
  });

  it('a row whose rule throws does not stop the rows after it', () => {
    const { session } = open();
    const { source, says } = store([row('A'), row('B')]);
    source.attach(session);
    says([Object.create(row('A'), { confirm: { get: () => { throw new Error('gone'); } } }), row('B', { enabled: false })]);
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('TOOL_DISABLED');
    expect(press(session, 'user', 'cart.row.drop', 'A')).toBe('ran');
  });

  it('one wrong policy in a long list is told once', () => {
    const { session, warned } = open();
    const { source, says } = store([row('Z')]);
    source.attach(session, (text) => void warned.push(text));
    for (const at of ['A', 'B', 'C']) says([row('Z'), row(at, { principalPolicy: { mayInvoke: [] } })]);
    expect(press(session, 'agent', 'cart.row.drop', 'C')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(warned.filter((text) => text.includes('cannot be read'))).toHaveLength(1);
  });

  it('a live store works with a session of another version, whose handle takes no rule', () => {
    const { session } = open();
    const { registerActions } = session as Any;
    (session as Any).registerActions = (...args: Any[]) => {
      const { unregister, setEnabled, setBusy } = registerActions.apply(session, args);
      return { unregister, setEnabled, setBusy };
    };
    const { source, says } = store([row('A'), row('B')]);
    const warned: string[] = [];
    source.attach(session, (text: string) => void warned.push(text));
    says([row('A', { confirm: true }), row('B', { enabled: false })]);
    expect(warned).toEqual([]);
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('TOOL_DISABLED');
  });

  it('a row that is taken out and comes back has only the rules it says then', () => {
    const { session } = open();
    const { source, says } = store([row('A'), row('B', { confirm: true, ...HUMAN })]);
    source.attach(session);
    says([row('A')]);
    says([row('A'), row('B')]);
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('ran');
  });

  it('a row that changes its function and drops the rule in one read: the function from before stays, and so does its rule', async () => {
    const { session, ran, run } = open();
    const { source, says } = store([row('A'), row('B', { confirm: true }, run('delete'))]);
    source.attach(session);
    says([row('A'), row('B', {}, run('undo'))]);
    expect(press(session, 'agent', 'cart.row.drop', 'B')).toBe('APPROVAL_REQUIRED');
    press(session, 'user', 'cart.row.drop', 'B');
    await tick();
    expect(ran).toEqual(['delete']);
  });

  it('a rule said later about a root-level action counts for that action', () => {
    const session: Any = defineJourneyMap('m', { pages: { p: {} }, actions: { invite: { does: 'Invite', on: ['p'] } } }).createSession({ node: 'p', state: {}, onWarn: () => {}, ...GATES });
    const { source, says } = store([{ node: 'p', name: 'invite', does: 'x', handler: () => {} }]);
    source.attach(session);
    expect(press(session, 'agent', 'invite')).toBe('ran');
    says([{ node: 'p', name: 'invite', does: 'x', handler: () => {}, confirm: true }]);
    expect(press(session, 'agent', 'invite')).toBe('APPROVAL_REQUIRED');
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

  it('a row whose policy cannot be read stops nobody else: the rows after it are read, and a person keeps every button', () => {
    const { session, warned } = open();
    const { source, says } = store([row('A'), row('B')]);
    source.attach(session, (text) => void warned.push(text));
    const next = () => [row('A', { principalPolicy: { mayInvoke: [] } }), row('B', { enabled: false }), row('C')];
    says(next());
    says(next());
    expect(press(session, 'user', 'cart.row.drop', 'A')).toBe('ran');
    expect(press(session, 'user', 'cart.row.drop', 'B')).toBe('TOOL_DISABLED');
    expect(press(session, 'user', 'cart.row.drop', 'C')).toBe('ran');
    expect(press(session, 'agent', 'cart.row.drop', 'A')).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(warned.filter((text) => /cannot be read.*mayInvoke is empty/.test(text))).toHaveLength(1);
    expect(warned.join()).not.toMatch(/could not be reconciled/);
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

it('a registration with two actions takes both rules with it, and leaves nothing behind', () => {
  const rules = new AgentRules(() => {});
  const one: Any = { id: 'one', highEffect: false };
  const two: Any = { id: 'two', highEffect: false };
  rules.add('one', 'part', { confirm: true });
  rules.add('two', 'part', HUMAN);
  rules.add('two', 'other', { confirm: true });
  expect(rules.strictest(two)).toMatchObject({ highEffect: true, principalPolicy: { mayInvoke: ['human', 'system'] } });
  rules.drop('part');
  expect(rules.strictest(one)).toBe(one);
  expect(rules.strictest(two)).toMatchObject({ highEffect: true, principalPolicy: { mayInvoke: undefined } });
  rules.drop('other');
  expect(rules.strictest(two)).toBe(two);
});

it('what one registration says later is added to what it said, whichever half comes first', () => {
  const warned: string[] = [];
  const rules = new AgentRules((text) => void warned.push(text));
  const one: Any = { id: 'one', highEffect: false };
  rules.add('one', 'part', {});
  expect(rules.strictest(one)).toBe(one);

  rules.add('one', 'part', { principalPolicy: { requiresHumanApproval: true } });
  rules.add('one', 'part', { confirm: true, principalPolicy: { mayInvoke: ['human'], decisionOwner: 'human' } });
  expect(rules.strictest(one)).toEqual({
    highEffect: true,
    principalPolicy: { mayInvoke: ['human', 'system'], decisionOwner: 'human', requiresHumanApproval: true },
  });
  rules.drop('part');

  rules.add('one', 'part', { confirm: true });
  rules.add('one', 'part', { principalPolicy: { mayInvoke: ['agent'] } });
  expect(rules.strictest(one).principalPolicy?.mayInvoke).toEqual(['human', 'agent', 'system']);
  rules.drop('part');

  rules.add('one', 'part', { confirm: true, principalPolicy: { mayInvoke: [] } });
  expect(rules.strictest(one)).toMatchObject({ highEffect: true, principalPolicy: { mayInvoke: ['human', 'system'] } });
  rules.add('one', 'part', {});
  rules.add('one', 'part', { confirm: true });
  rules.add('one', 'part', { principalPolicy: { mayInvoke: [] } });
  expect(warned).toHaveLength(1);
});

it('two actions with a wrong policy are told one by one, also where a good one came first', () => {
  const warned: string[] = [];
  const rules = new AgentRules((text) => void warned.push(text));
  rules.add('one', 'part', HUMAN);
  for (const id of ['one', 'two', 'one', 'two']) rules.add(id, 'part', { principalPolicy: { mayInvoke: [] } });
  expect(warned.map((text) => /'(\w+)' came with/.exec(text)?.[1])).toEqual(['one', 'two']);
});

it('the owner that is shown is the one of the part that named it first', () => {
  const rules = new AgentRules(() => {});
  for (const [group, decisionOwner] of [['first', 'human'], ['second', 'agent']] as const) rules.add('one', group, { principalPolicy: { decisionOwner } });
  expect(rules.strictest({ id: 'one', highEffect: false } as Any).principalPolicy?.decisionOwner).toBe('human');
});

it('an approval that only a later part wants counts too', () => {
  const rules = new AgentRules(() => {});
  rules.add('one', 'part', { confirm: true });
  rules.add('one', 'other', { principalPolicy: { requiresHumanApproval: true } });
  expect(rules.strictest({ id: 'one', highEffect: false } as Any).principalPolicy?.requiresHumanApproval).toBe(true);
});

it('a policy that fails with something that is no text is told all the same', () => {
  const warned: string[] = [];
  const rules = new AgentRules((text) => void warned.push(text));
  rules.add('one', 'part', { get principalPolicy(): Any { throw Object.create(null); } });
  expect(rules.strictest({ id: 'one', highEffect: false } as Any).principalPolicy?.mayInvoke).toEqual(['human', 'system']);
  expect(warned).toHaveLength(1);
});

it.each(['yes', 1])('a confirm of %j in the map asks at every port, as true does', (confirm) => {
  const { session } = open({ confirm } as Any, {});
  session.registerActions('cart', { handlers: { wipe: () => {} } });
  for (const source of ['agent', 'user', 'system', 'unknown'])
    expect(serveToAgent(session, { source } as Any).call('shop.do_action', { action: 'wipe' })).toMatchObject({ ok: false, judgment: 'needs-confirm' });
});

it('a port for a person asks by the row where the session shows no declarations', () => {
  const answer = (confirm: boolean) => {
    const { session } = open({ confirm }, {});
    session.registerActions('cart', { handlers: { wipe: () => {} } });
    const wrapped = new Proxy(session as Any, {
      get: (target, key) => (key === 'spec' ? undefined : typeof target[key] === 'function' ? target[key].bind(target) : target[key]),
    });
    return serveToAgent(wrapped, { source: 'user' } as Any).call('shop.do_action', { action: 'wipe' });
  };
  expect(answer(false).ok).toBe(true);
  expect(answer(true)).toMatchObject({ ok: false, judgment: 'needs-confirm' });
});

it('a port for a person still asks where the declaration itself wants a confirm', () => {
  const { session } = open({ confirm: true }, {});
  session.registerActions('cart', { handlers: { wipe: () => {} } });
  expect(serveToAgent(session, { source: 'user' } as Any).call('shop.do_action', { action: 'wipe' })).toMatchObject({ ok: false, judgment: 'needs-confirm' });
});

it('a journey step asks the same way: a person by the declaration, an agent by every part', () => {
  const session: Any = defineJourneyMap('m', {
    pages: { p: { actions: { wipe: { does: 'Wipe' } } } }, journeys: { tidy: { does: 'Tidy up', steps: ['p.wipe'] } },
  } as Any).createSession({ node: 'p', state: {}, onWarn: () => {} });
  session.registerAction('p', 'wipe', { does: 'x', confirm: true, handler: () => {} });
  const step = (source: string) => {
    const door = serveToAgent(session, { source } as Any);
    door.call('m.journey.tidy', {});
    return door.call('m.journey.tidy', { step: 'p.wipe' });
  };
  expect(step('agent')).toMatchObject({ ok: false, judgment: 'needs-confirm' });
  expect(step('user').ok).toBe(true);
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
