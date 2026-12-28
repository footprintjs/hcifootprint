/** A person and an agent press at the same time. What led to a value is what stood there when its button was pressed. */
import { describe, expect, it } from 'vitest';
import { contextful, defineJourneyMap } from '../src/index.js';

const later = () => new Promise((resolve) => setImmediate(resolve));
/** A desk: a person opens orders, and an agent sends a voucher for the open one. The server answers when told to. */
function desk(send: object = {}) {
  const session = defineJourneyMap('shop', {
    pages: { desk: { actions: {
      open: { does: 'Opens an order', writes: ['order'] },
      send: { does: 'Sends a voucher', when: { order: { ne: '' } }, writes: ['voucher'], ...send },
    } } },
  }).createSession({ node: 'desk', state: { order: '', voucher: '' }, onWarn: () => {} });
  let answer = (_with?: unknown): void => {};
  const server = () => new Promise((resolve) => { answer = resolve; });
  session.registerActions('desk', { handlers: { open: (order) => void session.updateState({ order }) } });
  const open = async (order: string) => {
    const pressed = session.fire('desk.open', { source: 'user', payload: order });
    if (pressed.ok) await pressed.whenSettled;
  };
  return { session, server, open, answers: async (what?: unknown) => { answer(what); await later(); } };
}
/** The step that the way back names as the source of the voucher's order. */
const sourceOf = (why: string) => /(desk\.open#\d+|stimulus:\w+#\d+)\) ← via order/.exec(why)?.[1];

describe('two presses at once', () => {
  it.each([
    ['names itself in its report', {}, (id: string) => ({ transitionId: id })],
    ['leaves its report without a name', {}, () => undefined],
    ['had its result already', { verify: { voucher: { ne: 'none' } } }, (id: string) => ({ transitionId: id })],
  ])('a slow one that %s goes back to the order it was made for', async (_what, declared, name) => {
    const { session, server, open, answers } = desk(declared);
    let id = '';
    const voucher = async () => {
      const { order } = session.state();
      await server();
      session.updateState({ voucher: `for ${order}` }, name(id));
    };
    session.registerActions('desk', { handlers: { send: voucher } });
    await open('A');
    const pressed = session.fire('desk.send', { source: 'agent' });
    if (pressed.ok) id = pressed.transition.id;
    await open('B');
    await answers();
    expect(session.state()).toEqual({ order: 'B', voucher: 'for A' });
    expect(sourceOf(session.why('voucher'))).toBe('desk.open#0');
  });

  it.each(['is lost, and answered later', 'is taken over by another one, and answered later'])('so does one that %s', async (what) => {
    const { session, server, open, answers } = desk();
    session.registerActions('desk', { handlers: { send: () => server() } });
    await open('A');
    const pressed = session.fire('desk.send', { source: 'agent' });
    const id = pressed.ok ? pressed.transition.id : '';
    await open('B');
    if (what.startsWith('is taken')) session.reject(id, { outcome: 'superseded' });
    await answers({ ok: 'unknown' });
    session.updateState({ voucher: 'for A' }, { transitionId: id });
    expect(sourceOf(session.why('voucher'))).toBe('desk.open#0');
  });

  it('so does a click that the app handles by itself', async () => {
    const { session, server, open, answers } = desk();
    const click = contextful(async () => {
      await server();
      session.updateState({ voucher: 'for A' });
    });
    session.registerActions('desk', { handlers: { send: click } });
    await open('A');
    void click();
    await open('B');
    await answers();
    expect(sourceOf(session.why('voucher'))).toBe('desk.open#0');
  });

  it('is not misled by a listener that reports something the moment it hears of the press', async () => {
    const { session, open } = desk();
    session.registerActions('desk', { handlers: { send: () => void session.updateState({ voucher: 'for A' }) } });
    await open('A');
    let isFirst = true;
    session.on('transition', ({ cause }) => {
      if (!isFirst || cause.kind !== 'fired' || cause.affordanceId !== 'desk.send') return;
      isFirst = false;
      session.updateState({ order: 'B' }, { stimulus: 'push' });
    });
    session.fire('desk.send', { source: 'agent' });
    await later();
    expect(sourceOf(session.why('voucher'))).toBe('desk.open#0');
  });

  it('is not misled by the app\'s own check of the input that reports something', async () => {
    let checking = (): void => {};
    const parse = (data: unknown) => data;
    const { session, open } = desk({ input: { parse, safeParse: (data: unknown) => (checking(), { success: true, data }) } });
    session.registerActions('desk', { handlers: { send: () => void session.updateState({ voucher: 'for A' }) } });
    await open('A');
    checking = () => void session.updateState({ order: 'B' }, { stimulus: 'push' });
    session.fire('desk.send', { source: 'agent', payload: {} });
    await later();
    expect(sourceOf(session.why('voucher'))).toBe('desk.open#0');
  });

  it.each([
    ['has no rule, so that it read nothing', { when: undefined }, false],
    ['says nothing of what it writes, so that its entry is empty', { writes: undefined }, true],
  ])('is dated only for what it read, as with one that %s', async (_what, declared, isDated) => {
    const { session, open } = desk(declared);
    session.registerActions('desk', { handlers: { send: () => {} } });
    await open('A');
    const before = session.commitLog().length;
    session.on('transition', ({ cause, outcome }) => {
      if (cause.kind === 'fired' && cause.affordanceId === 'desk.send' && outcome === 'pending') session.updateState({ order: 'B' }, { stimulus: 'push' });
    });
    session.fire('desk.send', { source: 'agent' });
    session.updateState({ voucher: 'for A' });
    const sent = session.commitLog().find(({ stage }) => stage === 'desk.send');
    expect(sent).toBeDefined();
    expect(sent?.beganAt).toBe(isDated ? before : undefined);
  });

  it.each([
    ['a plain one closes the press, and the result is a guess', undefined, true],
    ['one that says `push` leaves it open', { stimulus: 'push' }, false],
  ] as const)('and a loading flag: %s', async (_what, flag, isGuess) => {
    const { session, server, open, answers } = desk();
    const send = async () => {
      session.updateState({ isBusy: true }, flag);
      await server();
      session.updateState({ voucher: 'for A' });
    };
    session.registerActions('desk', { handlers: { send } });
    await open('A');
    session.fire('desk.send', { source: 'agent' });
    await open('B');
    await answers();
    const guesses = session.transitions().filter(({ cause }) => 'inferred' in cause && cause.inferred);
    expect(guesses).toHaveLength(isGuess ? 1 : 0);
    expect(sourceOf(session.why('voucher'))).toBe(isGuess ? 'desk.open#3' : 'desk.open#0');
  });

  it('says in the record when its rule was read, and only where something came in between', async () => {
    const { session, server, open, answers } = desk();
    session.registerActions('desk', { handlers: { send: async () => void session.updateState({ voucher: String(await server()) }) } });
    await open('A');
    session.fire('desk.send', { source: 'agent' });
    await later();
    await answers('alone');
    session.fire('desk.send', { source: 'agent' });
    await open('B');
    await answers('for A');
    const sent = session.commitLog().filter(({ stage }) => stage === 'desk.send');
    expect(sent.map(({ beganAt }) => beganAt)).toEqual([undefined, sent[1]!.idx! - 1]);
  });

  it('leaves the state as it is: nothing lost, nothing twice, and a value put back stays back', async () => {
    const actions = { quick: { does: 'Quick', writes: ['list', 'x'] }, slow: { does: 'Slow', when: { x: { ne: 9 } }, writes: ['list', 'x'] } };
    const session = defineJourneyMap('m', { pages: { p: { actions } } }).createSession({ node: 'p', state: { list: ['a'], x: 0 } });
    const add = (what: string, x: number) => void session.updateState({ list: [...(session.state().list as string[]), what], x });
    session.registerActions('p', { handlers: { quick: () => add('b', 1), slow: async () => { await later(); add('c', 0); } } });
    const slow = session.fire('p.slow', { source: 'agent' });
    const id = slow.ok ? slow.transition.id : '';
    session.fire('p.quick', { source: 'user' });
    session.updateState({ list: ['a', 'b'], x: 1 }, { stimulus: 'push' });
    session.updateState({ list: ['a', 'b', 'c'], x: 0 }, { transitionId: id });
    expect(session.state()).toEqual({ list: ['a', 'b', 'c'], x: 0 });
    expect(session.commitLog().at(-1)).toMatchObject({ overwrite: { x: 0 } });
  });
});
