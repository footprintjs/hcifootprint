/** What turns out later, and whose change it was: the cases in which an earlier version of this folder said something wrong. */
import { expect, it, vi } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { createSession } from './shop.js';
import { standInList } from './stand-in-list.js';
import { agentPress } from '../agent-press.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
type Handlers = Record<string, (input?: unknown) => unknown>;

async function joined(handlers: Handlers, options: Parameters<typeof createSession>[0] = {}) {
  const session = createSession({ state: { order: 'A', notes: ['first'] }, ...options });
  session.registerActions('desk', { handlers });
  await later();
  const stand = standInList();
  joinActionList(session, stand.list);
  return { session, ...stand };
}
const lastWord = (line: { said: unknown[][] } | undefined) => line?.said.at(-1)?.[0];

it('a listener of the app that acts while a row is announced: each change stands with its own row, and the last word is right', async () => {
  const { list, lines } = standInList();
  const session = createSession();
  let isFirst = true;
  // It listens before the list does, so it hears of each row first.
  session.on('transition', () => {
    if (!isFirst) return;
    isFirst = false;
    session.updateState({ notes: ['first', 'second', 'third'] }, { stimulus: 'push' });
    session.reject(session.transitions()[0].id);
  });
  joinActionList(session, list);
  session.updateState({ notes: ['first', 'second'] }, { stimulus: 'timeout' });
  expect(lines.slice(1).map(({ action, said }) => ({ action, said }))).toEqual([
    { action: 'timeout', said: [['done', { notes: ['first', 'second'] }], ['failed', 'It broke, or the app took it back.']] },
    { action: 'push', said: [['done', { notes: ['first', 'second', 'third'] }]] },
  ]);
});

it('an ordinary app, which reports its state later and does not say whose change it was: it is the only press that writes this', async () => {
  const { session, ask, lines } = await joined({ note: () => undefined }, { stateTap: true } as never);
  const answer = ask('desk.note');
  await later();
  session.updateState({ notes: ['first', 'second'], order: 'A' });
  expect(await answer).toEqual({ changes: {} });
  expect(lines.at(-1)).toMatchObject({ action: 'desk.note', by: 'agent', said: [['landed', { notes: ['first', 'second'] }], ['done', {}]] });
  expect(lines.some(({ action }) => action === 'unknown')).toBe(false);
});

it('a step to another page is over at once, and says which one is open', async () => {
  const { session, lines } = await joined({});
  session.sync('other', { stimulus: 'navigation' });
  expect(lines.at(-1)).toMatchObject({ action: 'navigation', by: 'unknown', said: [['done', { youAreOn: 'other' }]], about: { page: 'other' } });
});

it('an app that has the name `youAreOn` for something of its own keeps it', async () => {
  const { session, lines } = await joined({}, { state: { order: 'A', youAreOn: 'step 2' } });
  session.sync('other', { stimulus: 'navigation' });
  expect(lines.map(({ said }) => said)).toEqual([[['done', { order: 'A', youAreOn: 'step 2' }]], [['done', {}]]]);
  expect(lines.at(-1)).toMatchObject({ action: 'navigation', about: { page: 'other' } });
});

it('a press that changes something and leads to another page says both at once, and one to the same page says nothing of it', async () => {
  const { session, lines } = await joined({ note: () => void session.updateState({ notes: ['first', 'second'] }) });
  session.fire('desk.note', { source: 'user' });
  await later();
  expect(JSON.stringify(lines.at(-1))).not.toContain('youAreOn');
  session.sync('other', { stimulus: 'navigation' });
  session.fire('other.back', { source: 'user' });
  await later();
  expect(lines.at(-1)).toMatchObject({ action: 'other.back', by: 'user' });
  expect(lines.at(-1)!.said.flat()).toContainEqual({ youAreOn: 'desk' });
});

it('it is sure who has opened a page, also when nobody is sure who has changed the state', async () => {
  const session = createSession({ state: { order: 'A', notes: ['first'] } });
  let ends = () => {};
  session.registerActions('desk', { handlers: { ping: () => new Promise<void>((resolve) => (ends = resolve)) } }); // it has not said what it writes
  await later();
  const { list, lines } = standInList();
  joinActionList(session, list);
  agentPress(session, 'desk.ping');
  session.sync('other', { stimulus: 'navigation' });
  session.registerActions('other', { handlers: { back: () => undefined } });
  session.fire('other.back', { source: 'user' });
  await later();
  const opened = lines.filter(({ said }) => JSON.stringify(said).includes('youAreOn')).map(({ action, by }) => [action, by]);
  expect(opened).toEqual([['joined', 'unknown'], ['navigation', 'unknown'], ['other.back', 'user']]);
  ends();
});

it('a press leads to another page, and a change comes with it that can be of somebody else: only the page is surely its own', async () => {
  const { session, lines } = await joined({ ping: () => new Promise<void>(() => {}) }); // at work, and it has not said what it writes
  session.sync('other', { stimulus: 'navigation' });
  const save = { does: 'Save and go back', goTo: 'desk', writes: ['order'], handler: () => undefined };
  session.registerActions('other', { actions: { save } });
  session.sync('desk', { stimulus: 'navigation' });
  agentPress(session, 'desk.ping');
  session.sync('other', { stimulus: 'navigation' });
  session.fire('other.save' as never, { source: 'user' });
  await later();
  session.updateState({ order: 'B' });
  await later();
  const said = (name: string) => lines.filter((line) => JSON.stringify(line.said).includes(name)).at(-1);
  expect(said('youAreOn')).toMatchObject({ action: 'other.save', by: 'user' });
  expect(said('"B"')).toMatchObject({ action: 'unknown', said: [['done', { order: 'B' }]] });
});

it('a change that can be of two presses is told as nobody’s, and neither of them says what it changed', async () => {
  const { session, lines } = await joined({ note: () => undefined });
  agentPress(session, 'desk.note');
  session.fire('desk.note', { source: 'user' });
  await later();
  session.updateState({ notes: ['first', 'second'] });
  await later();
  const [, one, two, unknown] = lines;
  expect(unknown).toMatchObject({ action: 'unknown', by: 'unknown', said: [['done', { notes: ['first', 'second'] }]] });
  expect([one.said, two.said]).toEqual([[['done', undefined]], []]);
});

it('a press of the list that is taken back later says so on its own line', async () => {
  const { session, ask, lines } = await joined({ note: () => void session.updateState({ notes: ['first', 'second'] }) });
  await ask('desk.note');
  session.reject(session.transitions().at(-1)!.id);
  expect(lines.at(-1)?.said).toEqual([
    ['landed', { notes: ['first', 'second'] }],
    ['done', {}],
    ['failed', 'It broke, or the app took it back.'],
  ]);
});

it('a check of the app that does not hold is told in its words, and once, also when the app takes the change back', async () => {
  const { session, ask, lines } = await joined({ check: () => void session.updateState({ checked: false }) });
  expect(await ask('desk.check')).toEqual({ failed: expect.stringContaining('It did not hold') });
  const { said } = lines.at(-1)!;
  expect(said.map(([word]) => word)).toEqual(['landed', 'failed']);
  session.reject(session.transitions().at(-1)!.id);
  await later();
  expect(said.map(([word]) => word)).toEqual(['landed', 'failed']);
});

it('a no from outside is told in its words', async () => {
  const { session, ask } = await joined({ note: () => undefined });
  const answer = ask('desk.note');
  await later();
  session.observeEffect(session.transitions().at(-1)!.id, { source: 'webhook', status: 'refused' });
  expect(await answer).toEqual({ failed: expect.stringContaining('did NOT happen') });
});

it('lost contact is no answer, and what the app hears later stands on the same line', async () => {
  const { session, lines } = await joined({ note: () => ({ ok: 'unknown' }) });
  const { transition } = session.fire('desk.note', { source: 'user' }) as { transition: { id: string } };
  await later();
  const line = lines.at(-1);
  expect([lastWord(line), line?.about]).toEqual(['noAnswer', expect.objectContaining({ transitionId: transition.id })]);
  session.updateState({ notes: ['first', 'second'] }, { transitionId: transition.id });
  await later();
  expect(line?.said.at(-1)).toEqual(['done', { notes: ['first', 'second'] }]);
  expect(lines.at(-1)).toBe(line);
});

it('where nothing ran, it did not work', async () => {
  const { ask } = await joined({}, { allowUnmaterializedFires: true } as never);
  expect(await ask('desk.note')).toEqual({ failed: 'No function of the app is connected to it, so nothing ran.' });
});

it('a press that nobody has seen goes by no name, as the session only takes the likeliest one for a change', async () => {
  const { session, lines } = await joined({ pay: () => undefined });
  session.updateState({ paid: 5 });
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', by: 'unknown', about: { certainty: 'inferred' }, said: [['done', { paid: 5 }]] });
});

it('a press that has failed is no source of later changes', async () => {
  let isSoldOut = true;
  const { session, ask, lines } = await joined({ note: () => { if (isSoldOut) throw new Error('sold out'); } }); // prettier-ignore
  expect(await ask('desk.note')).toEqual({ failed: expect.objectContaining({ message: 'sold out' }) });
  isSoldOut = false;
  const answer = ask('desk.note');
  await later();
  session.updateState({ notes: ['first', 'second'] });
  expect(await answer).toEqual({ changes: {} });
  expect(lines.at(-1)).toMatchObject({ action: 'desk.note', said: [['landed', { notes: ['first', 'second'] }], ['done', {}]] });
});

it('a press that the app has stopped to follow can still be the source of a change, also one from before', async () => {
  const session = createSession({ state: { notes: ['first'] } });
  session.registerActions('desk', { handlers: { note: () => undefined } });
  await later();
  session.fire('desk.note', { source: 'user' });
  await later();
  session.reject(session.transitions().at(-1)!.id, { outcome: 'superseded' });
  const { list, ask, lines } = standInList();
  joinActionList(session, list);
  const answer = ask('desk.note');
  await later();
  session.updateState({ notes: ['first', 'second'] });
  expect(await answer).toEqual({}); // nobody can say which of the two it was
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', said: [['done', { notes: ['first', 'second'] }]] });
});

it('a press that has lost contact can still be the source of a change', async () => {
  const { session, ask, lines } = await joined({ ping: () => ({ ok: 'unknown' }), note: () => undefined });
  expect(await ask('desk.ping')).toEqual({ noAnswer: 'The app lost contact, so nobody knows whether it happened.' });
  const answer = ask('desk.note');
  await later();
  session.updateState({ notes: ['first', 'second'] });
  expect(await answer).toEqual({}); // nobody can say which of the two it was
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', said: [['done', { notes: ['first', 'second'] }]] });
});

it('an app that hands over its whole state after each change: a press at work is not credited with what somebody else has changed', async () => {
  let bank = () => {};
  const { session, ask, lines } = await joined({ note: () => new Promise<void>((resolve) => (bank = resolve)) });
  const answer = ask('desk.note');
  await later();
  session.updateState({ ...session.state(), messages: 1 });
  expect(await answer).toEqual({}); // nobody can say what it changed
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', said: [['done', { messages: 1 }]] });
  bank();
});

it('a press from before the session came to the list says how it ended, and an old one that says nothing new does not', async () => {
  const session = createSession();
  session.registerActions('desk', { handlers: { note: () => later().then(() => void session.updateState({ notes: ['late'] })), help: () => undefined } });
  session.fire('desk.help', { source: 'user' });
  await later();
  const old = session.transitions().find(({ cause }) => cause.affordanceId === 'desk.help')!;
  session.fire('desk.note', { source: 'user' });
  const { list, lines } = standInList();
  joinActionList(session, list);
  await later();
  await later();
  expect(lines.slice(1).map(({ action, said }) => ({ action, said }))).toEqual([{ action: 'desk.note', said: expect.arrayContaining([['landed', { notes: ['late'] }]]) }]);
  session.reject(old.id);
  expect(lines.at(-1)).toMatchObject({ action: 'desk.help', said: [['failed', 'It broke, or the app took it back.']] });
});

it('what was over before the session came to the list is not told again when its row is announced once more', async () => {
  const session = createSession();
  session.registerActions('desk', { handlers: { note: () => undefined } });
  await later();
  const { transition } = session.fire('desk.note', { source: 'user' }) as { transition: { id: string } };
  await later();
  session.updateState({ notes: ['first', 'second'] }, { transitionId: transition.id });
  const { list, lines } = standInList();
  joinActionList(session, list);
  const announced = vi.fn();
  session.on('transition', announced);
  session.observeEffect(transition.id, { source: 'webhook', status: 'performed' });
  session.updateState({ order: 'B' }, { stimulus: 'push' });
  expect(lines.map(({ action }) => action)).toEqual(['joined', 'push']);
});

it('a step that is told late has the words of its own time', async () => {
  const session = createSession();
  const open = (order: string) => session.registerActions('desk', { actions: { remove: { does: `Deletes order ${order}`, writes: ['order'], handler: () => void session.updateState({ order }) } } });
  const first = open('A-17');
  await later();
  const { transition } = session.fire('desk.remove', { source: 'user' }) as { transition: { id: string } };
  await later();
  first.unregister();
  open('B-20');
  const { list, lines } = standInList();
  joinActionList(session, list);
  session.reject(transition.id);
  expect(lines.at(-1)).toMatchObject({ action: 'desk.remove', does: 'Deletes order A-17' });
});

it('a report that nothing has changed ends the press, and is no step of its own', async () => {
  const { session, lines } = await joined({ note: () => undefined });
  session.fire('desk.note', { source: 'user' });
  await later();
  session.updateState({});
  await later();
  expect(lines.slice(1)).toMatchObject([{ action: 'desk.note', said: [['done', undefined]] }]);
});

it('a function that reports twice: the second change is not denied by the end that came with the first', async () => {
  const session = createSession();
  const handler = () => { session.updateState({ order: 'B' }); session.updateState({ panel: 'open' }); }; // prettier-ignore
  session.registerActions('desk', { actions: { show: { does: 'Shows an order and its panel', writes: ['order', 'panel'], handler } } });
  await later();
  const { list, lines } = standInList();
  joinActionList(session, list);
  session.fire('desk.show', { source: 'user' });
  await later();
  expect(lines[1]!.said).toEqual([['landed', { order: 'B' }], ['done', undefined]]);
  expect(lines.slice(2).flatMap(({ said }) => said)).toEqual([['done', { panel: 'open' }]]);
});

it.each([['a server that says no with an empty text', () => ({ ok: false, error: '' })], ['an empty text that is thrown', () => { throw ''; }]])(
  'a press that has failed without a reason has failed all the same: %s',
  async (_what, note) => {
    const { ask, session, lines } = await joined({ note });
    const failed = 'It broke, or the app refused it.';
    expect(await ask('desk.note')).toEqual({ failed });
    session.fire('desk.note', { source: 'user' });
    await later();
    expect(lines.slice(1).map(({ said }) => said)).toEqual([[['failed', failed, undefined]], [['failed', failed]]]);
  },
);

it('a press that does not say what it writes can be the source of any change, for as long as it is at work', async () => {
  let loaded = () => {};
  const { session, ask, lines } = await joined({
    note: () => undefined,
    ping: () => (session.updateState({ messages: 1 }), new Promise<void>((resolve) => (loaded = resolve))), // more can come
  });
  session.fire('desk.ping', { source: 'user' });
  await later();
  const first = ask('desk.note');
  await later();
  session.updateState({ notes: ['loaded'] });
  expect(await first).toEqual({}); // it can have been the other one
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', said: [['done', { notes: ['loaded'] }]] });
  loaded();
  await later();
  const second = ask('desk.note');
  await later();
  session.updateState({ notes: ['added'] });
  expect(await second).toEqual({ changes: {} });
});

it.each<[string, (session: Awaited<ReturnType<typeof joined>>['session']) => unknown]>([
  ['somebody presses a button that has not said what it writes', (session) => session.fire('desk.ping', { source: 'user' })],
  ['the store reports all of itself, as somebody types', (session) => session.updateState({ ...session.state(), search: 'x' })],
  ['the function reports a first word, such as "saving"', (session) => session.updateState({ notes: ['saving'] })],
])('the session takes a press for done, and its function is still at work: a later change can be its own. %s', async (_what, meanwhile) => {
  const through: (() => void)[] = [];
  const { session, ask, lines } = await joined({
    note: () => new Promise<void>((resolve) => through.push(resolve)),
    ping: () => session.updateState({ notes: ['sorted'] }),
  });
  session.fire('desk.note', { source: 'user' });
  await later();
  meanwhile(session);
  await later();
  const first = ask('desk.note');
  await later();
  session.updateState({ notes: ['by the person'] });
  expect(await first).toEqual({}); // it can have been either of them
  expect(lines.at(-1)).toMatchObject({ action: 'unknown', said: [['done', { notes: ['by the person'] }]] });
  through.forEach((isThrough) => isThrough());
  const second = ask('desk.note');
  await later();
  session.updateState({ notes: ['by the agent'] });
  expect(await second).toEqual({ changes: {} }); // the only one at work now
});

it('a press that was over before the session came to the list is no source of a change', async () => {
  const session = createSession({ state: { notes: ['first'] } });
  session.registerActions('desk', { handlers: { note: () => void session.updateState({ notes: ['old'] }), ping: () => 'hello' } });
  await later();
  for (const id of ['desk.note', 'desk.ping'] as const) session.fire(id, { source: 'user' });
  await later();
  const { list, ask } = standInList();
  joinActionList(session, list);
  session.registerActions('desk', { handlers: { note: () => undefined } });
  const answer = ask('desk.note');
  await later();
  session.updateState({ notes: ['new'] });
  expect(await answer).toEqual({ changes: {} });
});

it('a change of the state that the app reports as one of the structure is told as nobody’s', async () => {
  const { session, lines } = await joined({});
  session.updateState({ order: 'B' }, { stimulus: 'structure-swap' });
  expect(lines.slice(1)).toMatchObject([{ action: 'unknown', by: 'unknown', said: [['done', { order: 'B' }]] }]);
});

it('what turns out while the list is being told is told too, and once', async () => {
  const session = createSession();
  session.registerActions('desk', { handlers: { note: () => void session.updateState({ notes: [] }) } });
  await later();
  const { list, lines } = standInList();
  const taken: string[] = [];
  /** It hears that a press has worked, and has it taken back at once. */
  const begin: typeof list.begin = (name, options) => {
    const step = list.begin(name, options);
    const { transitionId } = (options.about ?? {}) as { transitionId?: string };
    const done = (changes?: object) => {
      step.done(changes as never);
      if (name !== 'desk.note' || taken.includes(transitionId!)) return;
      taken.push(transitionId!);
      session.reject(transitionId!);
    };
    return { ...step, done };
  };
  joinActionList(session, { ...list, begin });
  session.fire('desk.note', { source: 'user' });
  await later();
  expect(lines.at(-1)!.said.map(([word]) => word)).toEqual(['landed', 'done', 'failed']);
});

it('a press from just before that changes nothing says how it ended too', async () => {
  const session = createSession();
  session.registerActions('desk', { handlers: { ping: () => 'hello' } });
  await later();
  session.fire('desk.ping', { source: 'user' });
  const { list, lines } = standInList();
  joinActionList(session, list);
  await later();
  expect(lines.at(-1)).toMatchObject({ action: 'desk.ping', by: 'user', said: [['done', undefined]] });
});

it('what is at work when the session leaves ends there, and then all that it held is gone, as nobody follows it any more', async () => {
  const session = createSession({ state: { order: 'A', card: undefined } });
  session.registerActions('desk', { handlers: { note: () => new Promise(() => {}), help: () => undefined } });
  const { list, lines } = standInList();
  const { leave } = joinActionList(session, list);
  session.fire('desk.note', { source: 'user' });
  session.fire('desk.help', { source: 'user' });
  await later();
  leave();
  const [note, help, left, ...more] = lines.slice(1);
  expect([note, help].map((line) => line!.said.at(-1))).toEqual([['noAnswer', expect.stringContaining('has left')], ['done', {}]]);
  expect([left!.action, left!.by, more]).toEqual(['left', 'unknown', []]);
  expect(left!.said).toStrictEqual([['done', { order: undefined, youAreOn: undefined }]]);
});

it('an own method `press` of an app’s session stays its own', async () => {
  const session = createSession();
  const own = Object.assign(session, { press: () => 'of the app' });
  session.registerActions('desk', { handlers: { help: () => undefined } });
  await later();
  joinActionList(session, standInList().list);
  expect([own.press(), session.fire('desk.help', { source: 'user' }).ok]).toEqual(['of the app', true]);
});
