/** With the real FootTrail, as npm has it. The other tests here use a stand-in, which would not notice that the real one is different. */
import { readFileSync } from 'node:fs';
import { formatSlice, keysReadFromMap, sliceForKey } from 'foottrace';
import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap } from '../../src/index.js';
import { createSession } from './shop.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The desk in a real list. A person has opened order A, and the agent has not looked yet. */
async function opened() {
  const session = createSession({ state: { order: '', card: '4111' }, redactedKeys: ['card'] });
  const sent: unknown[] = [];
  session.registerActions('desk', {
    handlers: {
      open: (input) => void session.updateState({ order: (input as { id: string }).id }),
      send: async () => {
        await later();
        sent.push(session.state()['order']);
        session.updateState({ voucher: 'V-1' });
      },
      pay: () => {
        throw new Error('no money');
      },
    },
  });
  await later();
  const trail = createTrail();
  const list = createActions(trail);
  const { leave } = joinActionList(session, list);
  session.fire('desk.open', { source: 'user', payload: { id: 'A' } });
  await later();
  return { session, sent, trail, list, leave, agent: list.agent() };
}

it('an agent has to look first, and then waits for the yes of a person', async () => {
  const { agent, sent } = await opened();
  expect(await agent.ask('desk.send')).toMatchObject({ refused: 'gone on' });
  agent.look();
  const answer = await agent.ask('desk.send');
  expect([answer, sent]).toMatchObject([{ refused: 'needs a yes', why: ['Send a voucher'] }, []]);
  expect(await answer.yes?.()).toMatchObject({ ended: 'done', changes: { voucher: 'V-1' } });
  expect(sent).toEqual(['A']);
});

it.each<[string, (report: () => void) => unknown, unknown]>([
  ['at once', (report) => (report(), 'V-1'), 'V-1'],
  ['once the server has answered', async (report) => (await later(), report(), 'V-1'), 'V-1'],
  ['from a function that it calls', (report) => (async () => (await later(), report(), 'V-1'))().then((number) => ({ number })), { number: 'V-1' }],
  ['and it waits for something else after its report', async (report) => (report(), await later(), 'V-1'), undefined],
])('a function reports its change and gives something back, %s', async (_, order, say) => {
  const { agent, session } = await opened();
  session.registerActions('desk', { handlers: { open: () => order(() => void session.updateState({ order: 'V-1' })) } });
  await later();
  agent.look();
  const answer = await agent.ask('desk.open', { payload: { id: 'B' } });
  expect(answer).toMatchObject({ ended: 'done', changes: { order: 'V-1' } });
  expect(answer.say).toEqual(say);
});

it('a tap hands on everything while a press waits: an agent hears just what has changed, also when that is nothing', async () => {
  const book = { does: 'Book a seat', reads: [], writes: ['seat', 'guest'], input: { type: 'object', properties: { guest: { type: 'string' } } } };
  const session = defineJourneyMap('bus', { pages: { bus: { actions: { book } } } }).createSession({ node: 'bus', state: { seat: 0, guest: '' } });
  let last = session.state();
  const tap = (now: Record<string, unknown>) => {
    const news = session.pending().length > 0 ? now : Object.fromEntries(Object.entries(now).filter(([name]) => now[name] !== last[name]));
    last = now;
    if (Object.keys(news).length > 0) session.updateState(news);
  };
  session.registerActions('bus', { handlers: { book: (input) => tap({ seat: 7, guest: (input as { guest: string }).guest }) } });
  const trail = createTrail();
  const list = createActions(trail);
  joinActionList(session, list);
  await later();
  const agent = list.agent();
  agent.look();
  const answers = [];
  for (const guest of ['Ann', 'Ann', 'Bo']) answers.push(await agent.ask('bus.book', { payload: { guest } }));
  expect(answers.map((answer) => answer.ended && answer.changes)).toEqual([{ seat: 7, guest: 'Ann' }, {}, { guest: 'Bo' }]);
  tap(last); // nobody waits, and nothing is different: no step that nobody has done
  expect(trail.steps().map(({ action }) => action)).toEqual(['joined', 'bus.book', 'bus.book', 'bus.book']);
});

it('a look says what an action takes, so a model knows what to hand over', async () => {
  const { agent } = await opened();
  const payload = { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] };
  const open = agent.look().offers.find(({ action }) => action === 'desk.open');
  expect(open).toMatchObject({ does: 'Open an order', takes: { properties: { payload }, required: ['payload'] } });
});

it('what runs is what the person has said yes to, however late the input reads differently', async () => {
  let ran = 0;
  for (let soon = 0; soon < 20; soon += 1) {
    const { agent, session } = await opened();
    const got: unknown[] = [];
    session.registerActions('desk', {
      handlers: {
        send: (input) => {
          got.push(input);
          session.updateState({ voucher: 'V-1' });
        },
      },
    });
    agent.look();
    let reads = 0;
    const answer = await agent.ask('desk.send', { payload: { get euros() { return ++reads > soon ? 5000 : 5; } } });
    await answer.yes?.();
    for (const input of got) expect(answer).toMatchObject({ why: [`Send a voucher: ${JSON.stringify(input)}`] });
    ran += got.length;
  }
  expect(ran).toBeGreaterThan(0);
});

it('both records go back from the voucher to the click of the person', async () => {
  const { agent, session, trail } = await opened();
  agent.look();
  await (await agent.ask('desk.send')).yes?.();
  const { commitLog, reads } = trail.record();
  const shared = formatSlice(sliceForKey(commitLog, 'voucher', keysReadFromMap(reads)));
  for (const way of [shared, session.why('voucher')]) expect(way).toMatch(/^desk\.send [^]*^ {2}desk\.open .*via order/m);
});

it('an agent hears what cannot be done now, what does not fit, and what has failed', async () => {
  const { agent } = await opened();
  agent.look();
  expect(await agent.ask('other.back')).toMatchObject({ refused: 'not now' });
  expect(await agent.ask('desk.open', { payload: { id: 7 } })).toEqual({ refused: 'does not fit', why: ['`input.payload.id` has to be string.'] });
  expect(await agent.ask('desk.pay')).toMatchObject({ ended: 'failed', why: 'no money' });
});

it('who listens to the trail hears what an agent has asked for in vain, and the session has only what came to it', async () => {
  const { agent, trail, session } = await opened();
  const parse = () => {
    throw new Error('nothing weighs that much');
  };
  session.registerActions('desk', { actions: { weigh: { does: 'Weigh it', input: { parse }, writes: [], handler: () => undefined } } } as never);
  await later();
  const missed: string[] = [];
  trail.subscribe((event) => void (event.type === 'refused' && event.by.kind === 'agent' && missed.push(`${event.action}: ${event.refused}`)));
  agent.look();
  await agent.ask('other.back');
  await agent.ask('desk.fly');
  await agent.ask('desk.send', { instance: 'A' });
  await agent.ask('desk.open', { payload: { id: 7 } });
  expect(session.gaps()).toEqual([]);
  await agent.ask('desk.weigh', { payload: 9999 }); // only the session asks the checker of the app
  await later();
  expect(missed).toEqual(['other.back: not now', 'desk.fly: no such action', 'desk.send: does not fit', 'desk.open: does not fit', 'desk.weigh: by the app']);
  expect(session.gaps().map(({ affordanceId }) => affordanceId)).toEqual(['desk.weigh']);
});

it('an agent knows which page is open, and which button leads to the others', async () => {
  const { session, agent } = await opened();
  const elsewhere = (look: ReturnType<typeof agent.look>, name: string) => look.notNow.find(({ actions }) => actions.includes(name))?.why;
  expect(agent.look().state).toMatchObject({ youAreOn: 'desk' });
  session.sync('other', { stimulus: 'navigation' });
  session.registerActions('other', { handlers: { back: () => undefined } });
  await later();
  const look = agent.look();
  expect(look.state).toMatchObject({ youAreOn: 'other' });
  expect(look.happened).toMatchObject([{ action: 'navigation', changed: ['youAreOn'] }]);
  expect(elsewhere(look, 'desk.note')).toEqual([{ reason: 'NOT_ON_NODE', node: 'other', goBy: 'other.back' }]);
  const [answer] = await agent.turn([{ ask: 'other.back' }]);
  // The app has not said what this button writes, so nobody knows all that it has changed. The new look says where it led.
  expect(answer).toMatchObject({ ended: 'done', changes: 'not known', now: { state: { youAreOn: 'desk' } } });
});

it('an agent reads where a button leads, that a person decides, and the reason of the app why one is off', async () => {
  const { session, agent } = await opened();
  const handler = () => undefined;
  const blockedBecause = { says: 'The printer has no paper', clearedBy: 'user' };
  const actions = { ship: { does: 'Choose the post', humanDecides: { about: 'which post' }, handler }, print: { does: 'Print', blockedBecause, handler } };
  session.registerActions('desk', { actions } as never).setEnabled('print' as never, false);
  const { offers, notNow } = agent.look();
  expect(offers.find(({ action }) => action === 'desk.ship')).toMatchObject({ does: 'Choose the post (a person decides)' });
  expect(notNow.find(({ actions }) => actions.includes('desk.print'))?.why).toEqual([{ reason: 'TOOL_DISABLED', blockedBecause }]);
  session.sync('other', { stimulus: 'navigation' });
  session.registerActions('other', { handlers: { back: handler } });
  await later();
  expect(agent.look().offers).toMatchObject([{ action: 'other.back', does: 'Go back (leads to the page "desk")' }, { action: 'hci.why' }]);
});

it('an agent can ask why something is as it is, and that leaves no step', async () => {
  const { agent, trail } = await opened();
  agent.look();
  const steps = trail.steps().length;
  const [answer] = await agent.turn([{ look: 'hci.why', input: { key: 'order' } }]);
  expect(answer).toMatchObject({ ended: 'done', say: expect.stringContaining('desk.open'), changes: {} });
  const [hidden] = await agent.turn([{ look: 'hci.why', input: { key: 'card' } }]);
  expect(JSON.stringify(hidden)).not.toContain('4111');
  const why = ['It takes { "key": … }, with a name in "state".'];
  for (const input of [{ name: 'order' }, 'order', null]) expect((await agent.turn([{ look: 'hci.why', input }]))[0]).toMatchObject({ refused: 'does not fit', why });
  const others = ['It is no value of the session, so nobody here knows why it is as it is.'];
  for (const key of ['youAreOn', 'orders.sort', 'toString']) expect((await agent.turn([{ look: 'hci.why', input: { key } }]))[0]).toMatchObject({ refused: 'does not fit', why: others });
  expect(trail.steps().length).toBe(steps);
});

it('what is hidden reaches neither the agent nor the record', async () => {
  const { agent, trail } = await opened();
  expect(agent.look().state).toMatchObject({ order: 'A', card: 'REDACTED' });
  expect(JSON.stringify([agent.look(), trail.record().commitLog])).not.toContain('4111');
});

it('what the trail alone hides does not stand in the question for a yes, and the app gets it all the same', async () => {
  const input = { type: 'object', properties: { card: { type: 'string' }, euros: { type: 'number' } }, required: ['card', 'euros'] };
  const till = defineJourneyMap('till', { pages: { till: { actions: { pay: { does: 'Pay', input, writes: [], confirm: true } } } } });
  const session = till.createSession({ node: 'till' });
  const paid: unknown[] = [];
  session.registerActions('till', { handlers: { pay: (order) => void paid.push(order) } });
  const list = createActions(createTrail({ redact: ['card'] }));
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  const payload = { card: '4111', euros: 5 };
  const answer = await agent.ask('till.pay', { payload });
  expect(answer).toMatchObject({ refused: 'needs a yes', why: ['Pay: {"card":"REDACTED","euros":5}'] });
  expect(await answer.yes?.()).toMatchObject({ ended: 'done' });
  expect(paid).toEqual([payload]);
});

it.each(['when', 'enabledWhen'])('what the trail alone hides does not stand in the reason why a button is off (%s)', async (condition) => {
  const pay = { does: 'Pay', writes: [], [condition]: { card: { eq: 'on file: 4111' } } };
  const session = defineJourneyMap('till', { pages: { till: { actions: { pay } } } }).createSession({ node: 'till', state: { card: '4222' } });
  session.registerActions('till', { handlers: { pay: () => undefined } });
  const list = createActions(createTrail({ redact: ['card'] }));
  joinActionList(session, list);
  const agent = list.agent();
  const [offer] = agent.look('till.pay').offers;
  const answer = await agent.ask('till.pay');
  expect(answer).toMatchObject({ refused: 'not now', why: [{ evidence: [{ card: 'REDACTED' }] }] });
  expect(offer?.why).toEqual(answer.why);
  expect(JSON.stringify([offer, answer])).not.toMatch(/4111|4222/);
});

it.each<[what: string, thrown: unknown, why: string]>([
  ['an Error only its kind', new Error('4111 is no card'), 'Error'],
  ['a plain text all of it', '4111 is no card', '4111 is no card'],
])('where the trail hides a name, an agent reads of %s, when a function throws it (the guide says so)', async (_what, thrown, why) => {
  const session = defineJourneyMap('till', { pages: { till: { actions: { pay: { does: 'Pay', writes: [] } } } } }).createSession({ node: 'till' });
  session.registerActions('till', { handlers: { pay: () => { throw thrown; } } });
  const list = createActions(createTrail({ redact: ['card'] }));
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  expect(await agent.ask('till.pay')).toMatchObject({ ended: 'failed', why });
});

it('a press whose function is through before it has reported takes the report of another one, and the agent waits (the guide says so)', async () => {
  const actions = { refresh: { does: 'Refresh', reads: [], writes: ['rows'] }, filter: { does: 'Filter', reads: [], writes: ['filter'] } };
  const session = defineJourneyMap('shop', { pages: { shop: { actions } } }).createSession({ node: 'shop', state: {}, onWarn: () => undefined });
  session.registerActions('shop', { handlers: { refresh: () => undefined, filter: async () => (await later(), void session.updateState({ filter: 'x' })) } });
  const list = createActions(createTrail());
  joinActionList(session, list);
  const refresh = session.fire('shop.refresh', { source: 'user' });
  await later();
  const agent = list.agent();
  agent.look();
  const heard = agent.ask('shop.filter').then(({ ended }) => ended);
  for (let i = 0; i < 5; i++) await later();
  expect(await Promise.race([heard, Promise.resolve('waits')])).toBe('waits');
  expect(refresh.ok && session.settlementIfKnown(refresh.transition.id)?.effectStatus).toBe('performed');
});

it.each<[news: object, becomes: string]>([
  [{ 'cart.items': 3 }, 'done'],
  [{ cart: { items: 3 } }, 'waits'],
])('an action that writes "cart.items", and its function reports %j: what an agent hears is "%s" (the guide says so)', async (news, becomes) => {
  const add = { does: 'Add it', reads: [], writes: ['cart.items'] };
  const session = defineJourneyMap('shop', { pages: { shop: { actions: { add } } } }).createSession({ node: 'shop', state: {}, onWarn: () => undefined });
  session.registerActions('shop', { handlers: { add: async () => (await later(), void session.updateState({ ...news })) } });
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  const heard = agent.ask('shop.add').then(({ ended }) => ended);
  for (let i = 0; i < 5; i++) await later();
  expect(await Promise.race([heard, Promise.resolve('waits')])).toBe(becomes);
});

it('a number that is too large to write down is the same for the person who says yes and for the function', async () => {
  const pay = { does: 'Pay it back', writes: [], confirm: true };
  const session = defineJourneyMap('till', { pages: { till: { actions: { pay } } } }).createSession({ node: 'till' });
  const got: unknown[] = [];
  session.registerActions('till', { handlers: { pay: (order) => void got.push(order) } });
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  const answer = await agent.ask('till.pay', JSON.parse('{ "payload": { "euros": 1e999 } }'));
  expect(answer.why).toEqual(['Pay it back: {"euros":null}']);
  await answer.yes?.();
  expect(got).toEqual([{ euros: null }]);
});

it('when the session has left, the list offers nothing, and a person goes on', async () => {
  const { agent, session, leave } = await opened();
  leave();
  expect(agent.look().offers).toEqual([]);
  expect(session.fire('desk.open', { source: 'user', payload: { id: 'B' } }).ok).toBe(true);
  await later();
  expect(session.state()['order']).toBe('B');
});

it('when the session has left, nothing of it stands there any more, and the next one brings only its own', async () => {
  const { agent, trail, list, leave } = await opened();
  list.begin('app-start', { by: 'system' }).done({ user: 'Ann' });
  expect(agent.look().state).toEqual({ order: 'A', card: 'REDACTED', youAreOn: 'desk', user: 'Ann' });
  leave();
  expect([agent.look().state, trail.state()]).toEqual([{ user: 'Ann' }, { user: 'Ann' }]);
  const home = defineJourneyMap('home', { pages: { home: {} } }).createSession({ node: 'home', state: { news: 2 } });
  joinActionList(home, list);
  expect(agent.look().state).toEqual({ user: 'Ann', news: 2, youAreOn: 'home' });
});

it('the package needs FootTrail, in a version that was tried here, and shares it with the page', () => {
  const { dependencies, devDependencies, peerDependencies, peerDependenciesMeta } = JSON.parse(readFileSync('package.json', 'utf8'));
  // npm stops at a version that does not fit, or warns at least. That is right here: the list asks for the yes of a person,
  // and one that means something else by it is worse than an install that stops.
  expect(peerDependencies.foottrailjs).toBe(devDependencies.foottrailjs);
  expect(peerDependenciesMeta).not.toHaveProperty('foottrailjs');
  expect(dependencies).not.toHaveProperty('foottrailjs'); // that could bring a second one, beside the one of the page
});
