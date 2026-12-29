/** The session's actions in an action list: the session judges and records as before, and the list hears of all of it. */
import type { Step } from 'foottrailjs';
import { expect, it, vi } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import type { Principal } from '../../src/index.js';
import { createSession } from './shop.js';
import { standInList } from './stand-in-list.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));

async function joined(options: Parameters<typeof createSession>[0] = {}) {
  const session = createSession(options);
  const runs: unknown[] = [];
  const reports = (changes: object) => void session.updateState(changes as Record<string, unknown>);
  session.registerActions('desk', {
    handlers: {
      open: (input) => reports({ order: (input as { id: string }).id }),
      send: async (input) => {
        runs.push(input);
        await later();
        reports({ voucher: 'V-1' });
        return { number: 'V-1' };
      },
      note: () => reports({ notes: [...(session.state()['notes'] as string[]), 'more'] }),
      pay: () => {
        throw new Error('no money');
      },
      ping: () => 'hello',
      help: () => undefined,
    },
  });
  await later();
  const stand = standInList();
  const { leave } = joinActionList(session, stand.list);
  return { session, runs, leave, ...stand };
}
/** The book without its first line. */
const since = (book: () => object[]) => book().slice(1);

it('tells first what is there already, with what is hidden covered', async () => {
  const { book, actions } = await joined({ state: { order: '', card: '4111' }, redactedKeys: ['card'] });
  expect(book()).toEqual([{ action: 'joined', by: 'unknown', said: [['done', { order: '', card: 'REDACTED', youAreOn: 'desk' }]] }]);
  expect([...actions.keys()]).toEqual(['hci.why', 'desk.open', 'desk.send', 'desk.note', 'desk.pay', 'desk.ping', 'desk.help', 'desk.check', 'other.back']);
});

it('says which page is open, also when the state is empty, and its actions stand there at once', async () => {
  const { book, actions } = await joined({ state: {} });
  expect([book(), actions.size]).toEqual([[{ action: 'joined', by: 'unknown', said: [['done', { youAreOn: 'desk' }]] }], 9]);
  expect((await joined({ state: { order: 'A' } })).book()).toMatchObject([{ action: 'joined', said: [['done', { order: 'A' }]] }]);
});

it('an agent does it through the session, and all of it stands on one line', async () => {
  const { ask, book, session } = await joined();
  await ask('desk.open', { payload: { id: 'A' } });
  expect(await ask('desk.send', undefined, 'user')).toEqual({ changes: {} });
  expect(since(book)).toEqual([
    { action: 'desk.open', by: 'agent', input: { payload: { id: 'A' } }, approved: undefined, said: [['landed', { order: 'A' }], ['done', {}]] },
    { action: 'desk.send', by: 'agent', input: {}, approved: 'user', said: [['landed', { voucher: 'V-1' }], ['done', {}]] },
  ]);
  expect(session.transitions().filter(({ cause }) => cause.kind === 'fired').map(({ cause }) => cause.principal)).toEqual(['agent', 'agent']);
});

it('what a person does stands on one line too, from its beginning to its end', async () => {
  const { session, lines } = await joined();
  session.fire('desk.note', { source: 'user' });
  expect(lines.at(-1)).toMatchObject({ action: 'desk.note', by: 'user', reads: ['notes'], writes: ['notes'], said: [] });
  await later();
  expect(lines.at(-1)?.said).toEqual([['landed', { notes: ['first', 'more'] }], ['done', {}]]);
  expect(lines.at(-1)?.about).toMatchObject({ transitionId: expect.stringMatching(/^desk\.note#/), certainty: 'observed', page: 'desk' });
});

it('a function that throws, with the words of the app', async () => {
  const { ask, session, lines } = await joined();
  expect(await ask('desk.pay')).toEqual({ failed: expect.objectContaining({ message: 'no money' }) });
  session.fire('desk.pay', { source: 'user' });
  await later();
  expect(lines.at(-1)?.said).toEqual([['failed', expect.objectContaining({ message: 'no money' })]]);
});

it('says that nothing more has changed only where the app has said what an action writes', async () => {
  const { ask } = await joined();
  expect(await ask('desk.ping')).toEqual({ say: 'hello' });
  expect(await ask('desk.help')).toEqual({ changes: {} });
});

it('does not deny a change where the session cannot see one', async () => {
  const { ask, session } = await joined({ state: undefined });
  session.registerActions('desk', { handlers: { note: () => undefined } }); // the store reports later, or never
  expect(await ask('desk.note')).toEqual({});
  expect(await ask('desk.help')).toEqual({ changes: {} }); // it says itself that it changes nothing
});

it('says what an action waits for, and what is wrong with an input', async () => {
  const { ask, session, book } = await joined();
  expect(await ask('desk.send')).toMatchObject({ needs: [{ reason: 'GUARD_FAILED' }] });
  expect(await ask('other.back')).toEqual({ needs: [{ reason: 'NOT_ON_NODE', node: 'desk' }] });
  expect(await ask('desk.open', { id: 'A' })).toMatchObject({ flaw: expect.stringContaining('payload') });
  expect(await ask('desk.open', { payload: { id: 5 } })).toEqual({ refused: { reason: 'PAYLOAD_INVALID', issues: expect.any(String) } });
  expect(session.gaps().length).toBeGreaterThan(0); // the session writes down what it refuses, as always
  expect(since(book)).toEqual([]);
});

it('asks for the yes of a person, and hands over just what was approved', async () => {
  const { ask, runs, session } = await joined({ state: { order: 'A' } });
  expect(await ask('desk.send', { payload: { euros: 5 } })).toEqual({ question: 'Send a voucher: {"euros":5}' });
  expect(await ask('desk.send')).toEqual({ question: 'Send a voucher' });
  expect(await ask('desk.send', { payload: 0 })).toEqual({ question: 'Send a voucher: 0' });
  expect(runs).toEqual([]);
  const payload = { euros: 5 };
  const answer = ask('desk.send', { payload }, 'user');
  payload.euros = 9999;
  await answer;
  expect(runs).toEqual([{ euros: 5 }]);
  expect(session.confirms()).toEqual([]);
});

/** Like Ajv with `useDefaults` and `removeAdditional`: it writes into what it checks. */
const tidying = {
  parse(form: { euros?: unknown; note?: string; more?: unknown }) {
    if (typeof form.euros !== 'number') throw new Error('euros has to be a number');
    form.note ??= 'none';
    delete form.more;
  },
};
async function withRefund() {
  const own = await joined();
  const got: unknown[] = [];
  const handler = (form: unknown) => void got.push(form);
  own.session.registerActions('desk', { actions: { refund: { does: 'Pay back', confirm: true, input: tidying, writes: [], handler } } } as never);
  await later();
  return { ...own, got };
}

it('a person reads just what will run, also when the checker of the app writes into it', async () => {
  const { ask, got, lines } = await withRefund();
  const payload = { euros: 5, more: true };
  expect(await ask('desk.refund', { payload })).toEqual({ question: 'Pay back: {"euros":5,"note":"none"}' });
  expect(await ask('desk.refund', { payload }, 'user')).toEqual({ changes: {} });
  const ran = { euros: 5, note: 'none' };
  expect([got, lines.at(-1)?.input, payload]).toEqual([[ran], { payload: ran }, { euros: 5, more: true }]);
});

let kept: { euros: number } | undefined;
it.each([
  ['pays twice as much after each check', (form: { euros: number }) => void (form.euros *= 2), 10],
  ['keeps it, and changes it a moment later', (form: { euros: number }) => void Promise.resolve().then(() => (form.euros = 999)), 5],
  ['keeps it, and changes it at the next check', (form: { euros: number }) => { if (kept) kept.euros = 999; kept = form; }, 5], // prettier-ignore
])('what a person has read is what runs, also with a checker that %s', async (_what, parse, euros) => {
  kept = undefined;
  const { ask, session } = await joined();
  const got: unknown[] = [];
  const handler = async (form: object) => { got.push({ ...form }); await later(); got.push({ ...form }); }; // prettier-ignore
  session.registerActions('desk', { actions: { refund: { does: 'Pay back', confirm: true, input: { parse }, writes: [], handler } } } as never);
  await later();
  expect(await ask('desk.refund', { payload: { euros: 5 } })).toEqual({ question: `Pay back: {"euros":${euros}}` });
  await ask('desk.refund', { payload: { euros: 5 } }, 'user');
  expect(got).toEqual([{ euros }, { euros }]);
});

it('the question says that something is hidden, and not what', async () => {
  const { ask, session } = await joined({ redactedFields: { payload: ['card'] } });
  session.registerActions('desk', { actions: { buy: { does: 'Buy it', confirm: true, writes: [], handler: () => undefined } } });
  await later();
  expect(await ask('desk.buy', { payload: { card: '4111', euros: 5 } })).toEqual({ question: 'Buy it: {"card":"[REDACTED]","euros":5}' });
});

it('nobody is asked about an input that the session will refuse, or that cannot be copied', async () => {
  const { ask, got } = await withRefund();
  expect(await ask('desk.refund', { payload: { euros: 'ten' } })).toEqual({ refused: { reason: 'PAYLOAD_INVALID', issues: 'Error: euros has to be a number' } });
  expect(await ask('desk.refund', { payload: { euros: 5, more: () => 9 } })).toMatchObject({ refused: { reason: 'APPROVAL_REQUIRED' } });
  expect(got).toEqual([]);
});

it('nor about one that does not have the shape the app has said, and a yes does not bring it to the function', async () => {
  const { ask, session } = await joined();
  const got: unknown[] = [];
  const input = { type: 'object', properties: { euros: { type: 'number' } }, required: ['euros'] };
  session.registerActions('desk', { actions: { refund: { does: 'Pay back', confirm: true, input, writes: [], handler: (form: unknown) => void got.push(form) } } } as never);
  await later();
  for (const approved of [undefined, 'user'] as const)
    expect(await ask('desk.refund', { payload: { cents: 5 } }, approved)).toMatchObject({ refused: { reason: 'PAYLOAD_INVALID' } });
  expect(got).toEqual([]);
});

it('where the app has told the session not to look at the shape, a person is asked all the same', async () => {
  const { ask, session } = await joined({ checkPayloadShape: false });
  const got: unknown[] = [];
  const input = { type: 'object', properties: { euros: { type: 'number' } }, required: ['euros'] };
  session.registerActions('desk', { actions: { refund: { does: 'Pay back', confirm: true, input, writes: [], handler: (form: unknown) => void got.push(form) } } } as never);
  await later();
  expect(await ask('desk.refund', { payload: { cents: 5 } })).toEqual({ question: 'Pay back: {"cents":5}' });
  await ask('desk.refund', { payload: { cents: 5 } }, 'user');
  expect(got).toEqual([{ cents: 5 }]);
});

it('whoever is no person needs the yes, whatever another list calls it', async () => {
  const { actions, runs } = await joined({ state: { order: 'A' } });
  const nothing = () => undefined;
  for (const kind of ['agent', 'unknown', 'robot'] as Principal[]) {
    const step = { by: { kind }, landed: nothing, done: nothing, failed: nothing, noAnswer: nothing } as unknown as Step;
    expect(await actions.get('desk.send')!.run(undefined, step), kind).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
  }
  expect(runs).toEqual([]);
});

it('nobody but a person can say yes', async () => {
  const { ask, runs, session } = await joined({ state: { order: 'A' } });
  for (const who of ['system', 'unknown', 'agent'] as const)
    expect(await ask('desk.send', undefined, who)).toEqual({ refused: { reason: 'APPROVAL_REQUIRED', affordanceId: 'desk.send' } });
  expect(runs).toEqual([]);
  // The session writes down that it was refused, as it does for a direct press.
  expect(session.gaps().map(({ rejectionReason }) => rejectionReason)).toEqual(['APPROVAL_REQUIRED', 'APPROVAL_REQUIRED', 'APPROVAL_REQUIRED']);
});

it('one yes is enough, also where the session asks for one by itself', async () => {
  const { ask, runs, session } = await joined({ state: { order: 'A' }, requireHumanApproval: true });
  await ask('desk.send', undefined, 'user');
  expect(runs).toHaveLength(1);
  expect(session.fire('desk.send', { source: 'agent' })).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
});

it('the app is warned that nobody has approved it only where nobody was asked', async () => {
  const onWarn = vi.fn();
  const { ask, session } = await joined({ state: { order: 'A' }, onWarn });
  await ask('desk.send', undefined, 'user');
  expect(onWarn).not.toHaveBeenCalled();
  session.fire('desk.send', { source: 'agent' });
  expect(onWarn).toHaveBeenCalledWith(expect.stringContaining('NO human approval'));
});

it('a direct press is judged as ever, and never held up by the list', async () => {
  const { session, runs } = await joined({ state: { order: 'A' } });
  expect(session.fire('desk.send', { source: 'user' }).ok).toBe(true);
  expect(session.fire('desk.send', { source: 'agent' }).ok).toBe(true);
  await later();
  expect(runs).toHaveLength(2);
});

it('the list judges what is stale, also where the session has a rule of its own for that', async () => {
  const { ask, session } = await joined({ freshness: { readChanges: 'refuse', writeChanges: 'refuse' } });
  expect(session.fire('desk.note', { source: 'agent' })).toMatchObject({ ok: false, reason: 'OFFER_REQUIRED' });
  expect(await ask('desk.note')).toEqual({ changes: {} });
});

it('follows the parts of the page as they come and go', async () => {
  const { session, actions, look } = await joined();
  const part = session.registerActions('desk', { actions: { extra: { does: 'Something more' } } } as never);
  look();
  const first = actions.get('desk.extra');
  expect(first?.does).toBe('Something more');
  part.unregister();
  look();
  expect(actions.has('desk.extra')).toBe(false);
});

it('whoever hears of a press finds its action in the list, also when its part has just come', async () => {
  const session = createSession();
  const { list, actions } = standInList();
  const isThere: Record<string, boolean> = {};
  joinActionList(session, { ...list, begin: (name, options) => ((isThere[name] = actions.has(name)), list.begin(name, options)) });
  session.registerActions('desk', { actions: { extra: { does: 'Something more', handler: () => undefined } } });
  session.fire('desk.extra', { source: 'user' });
  expect(isThere).toMatchObject({ 'desk.extra': true });
});

it('a second window with the same button is another action, and all others stay the ones that they were', async () => {
  const { session, actions, look } = await joined();
  const open = (order: string) => session.registerActions('desk', { actions: { remove: { does: `Deletes order ${order}` } } } as never);
  open('A-17');
  look();
  const { 'desk.remove': first, ...others } = Object.fromEntries(actions);
  open('B-20');
  look();
  const { 'desk.remove': second, ...still } = Object.fromEntries(actions);
  expect([first!.does, second!.does]).toEqual(['Deletes order A-17', 'Deletes order B-20']);
  for (const [name, action] of Object.entries(still)) expect(action, name).toBe(others[name]);
  expect(Object.keys(still)).toEqual(Object.keys(others));
});

it('leaves, and tells nothing more', async () => {
  const { session, actions, looks, leave, book, list } = await joined();
  expect(() => joinActionList(session, list)).toThrow('Join it once');
  leave();
  const before = book().length;
  session.fire('desk.note', { source: 'user' });
  await later();
  expect([actions.size, looks.size, book().length]).toEqual([0, 0, before]);
  joinActionList(session, list).leave();
});

it('leaves once: an old way out does nothing to a session that has come back', async () => {
  const { session, leave, list, lines } = await joined();
  leave();
  joinActionList(session, list);
  leave();
  expect(() => joinActionList(session, list)).toThrow('Join it once');
  const before = lines.length;
  session.fire('desk.note', { source: 'user' });
  await later();
  expect(lines.slice(before).map(({ action }) => action)).toEqual(['desk.note']);
});

it('does not listen to the session any more when it has left', async () => {
  const session = createSession();
  const { list } = standInList();
  const heard = vi.fn();
  const { leave } = joinActionList(session, { ...list, listen: (look) => ({ ...list.listen(look), heard }) });
  leave();
  heard.mockClear();
  session.updateState({ order: 'B' });
  expect(heard).not.toHaveBeenCalled();
});

it('a press that is still at work when the session leaves says how it ended, and not what it changed', async () => {
  const { ask, leave } = await joined({ state: { order: 'A' } });
  const answer = ask('desk.send', undefined, 'user');
  leave();
  expect(await answer).toEqual({});
});

it('an action that the list does not take is left out, and the app hears of it', async () => {
  const warn = vi.fn();
  const session = createSession({ onWarn: warn });
  const { list, actions } = standInList();
  const { leave } = joinActionList(session, {
    ...list,
    add: (name, action) => {
      if (name === 'desk.pay') throw new TypeError('Not a name');
      return list.add(name, action);
    },
  });
  expect(actions.has('desk.pay')).toBe(false);
  expect(actions.has('desk.ping')).toBe(true);
  expect(warn).toHaveBeenCalledWith(expect.stringMatching(/desk\.pay.*Not a name/));
  leave();
  expect(actions.size).toBe(0);
});

it.each([['an error', new Error('the list is full')], ['an odd value', Object.create(null) as unknown]])(
  'a list that breaks with %s stops nobody, and the app hears of it',
  async (_what, odd) => {
    const onWarn = vi.fn();
    const session = createSession({ onWarn });
    let isBroken = false;
    const { list } = standInList();
    const heard = (look: () => void) => () => {
      if (isBroken) throw odd;
      look();
    };
    joinActionList(session, { ...list, listen: (look) => ({ heard: heard(look), stop: () => {} }) });
    const ran: string[] = [];
    session.registerActions('desk', { handlers: { note: () => (session.updateState({ notes: [] }), ran.push('note')) } });
    await later();
    isBroken = true;
    expect(session.fire('desk.note', { source: 'user' }).ok).toBe(true);
    await later();
    expect(ran).toEqual(['note']);
    expect(onWarn).toHaveBeenCalledWith(expect.stringContaining('the action list broke'));
  },
);

it('a session that could not come to a list can try again', () => {
  const session = createSession();
  const { list } = standInList();
  let isReady = false;
  const listen: typeof list.listen = (look) => {
    if (!isReady) throw new Error('not yet');
    return list.listen(look);
  };
  const slow = { ...list, listen };
  expect(() => joinActionList(session, slow)).toThrow('not yet');
  isReady = true;
  joinActionList(session, slow).leave();
});

it('an agent that asks in the middle of a change knows of it', async () => {
  const session = createSession();
  const { list, lines, ask } = standInList();
  // It listens before the list does, and acts on what it hears.
  session.on('transition', ({ cause }) => {
    if (cause.stimulus === 'push') void ask('desk.ping').then(() => {});
  });
  joinActionList(session, list);
  session.updateState({ order: 'B' }, { stimulus: 'push' });
  expect(lines.map(({ action }) => action)).toEqual(['joined', 'push']);
});

it('a list that writes into all that it is handed changes neither what a function gets nor the record', async () => {
  const spoil = (value: unknown): void => {
    for (const [name, each] of Object.entries(Object(value)))
      if (typeof each === 'object' && each !== null) spoil(each);
      else if (!Object.isFrozen(value)) (value as Record<string, unknown>)[name] = 'spoiled';
  };
  const session = createSession();
  const got: unknown[] = [];
  session.registerActions('desk', {
    actions: { extra: { does: 'More', reads: ['order'], writes: ['order'], handler: (form: unknown) => (session.updateState({ order: 'A' }), got.push(structuredClone(form))) } },
  } as never);
  // A listener that was there before makes the list look in the middle of the function.
  session.on('state', () => void session.available());
  const { list } = standInList();
  joinActionList(session, {
    ...list,
    add: (name, action) => (spoil(action.reads), spoil(action.writes), spoil(action.takes), list.add(name, action)),
    begin(name, options) {
      spoil(options);
      return { ...list.begin(name, options), landed: spoil, done: spoil, failed: (_error, changes) => spoil(changes), noAnswer: (_why, changes) => spoil(changes) };
    },
  });
  const fired = session.fire('desk.extra', { source: 'user', payload: { card: '4111' } });
  if (!fired.ok) throw new Error(fired.reason);
  const { effectVerified, payload } = (await fired.whenSettled).transition;
  expect([got, effectVerified, payload]).toEqual([[{ card: '4111' }], true, { card: '4111' }]);
  expect(session.state()).toEqual({ order: 'A', notes: ['first'] });
});
