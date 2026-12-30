/**
 * WHAT THE SESSION HAS ANSWERED IS NOTHING THAT THE APP SAYS.
 *
 * `() => session.updateState({ … })` is a natural way to write a function, and it hands the session's own answer on. So
 * that answer is no data of the press: it stands in no record, and no agent reads it.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph, type FireResult, type InteractionSession } from '../src/index.js';

const map = buildNavigationGraph('shop', {
  pages: {
    shop: {
      actions: {
        add: { does: 'Put the dress into the cart', input: 'none', writes: ['inCart'] },
        leave: { does: 'Leave the shop', input: 'none', writes: [] },
        'to-cart': { does: 'Open the cart', input: 'none', goTo: 'cart' },
        pay: { does: 'Pay', reads: [], writes: [], input: { type: 'object', properties: { card: { type: 'string' } } } },
      },
    },
    cart: {},
  },
  journeys: { purchase: { does: 'Buy a dress', steps: ['shop.add'] } },
});
type Name = 'add' | 'leave' | 'to-cart';

const settled = (pressed: FireResult) => (pressed.ok ? pressed.whenSettled : undefined);

/** An agent presses it on the list. What does it hear, and what stands in the record? */
async function press(name: Name, make: (session: InteractionSession) => () => unknown) {
  const session = map.createSession({ node: 'shop', state: { inCart: 0 }, onWarn: () => undefined });
  session.registerActions('shop', { handlers: { pay: () => ({ receipt: 5 }), [name]: make(session) } });
  await Promise.resolve();
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  const answer = await agent.ask(`shop.${name}`);
  const row = session.transitions().find(({ cause }) => cause.affordanceId === `shop.${name}`)!;
  return { answer, kept: session.producedFor(row.id) };
}

describe('a function that hands on what the session has answered', () => {
  it.each<[what: string, name: Name, make: (session: InteractionSession) => () => unknown]>([
    ['its report', 'add', (session) => () => session.updateState({ inCart: 1 })],
    ['its report, made later', 'add', (session) => async () => (await Promise.resolve(), session.updateState({ inCart: 1 }))],
    ['a change that is nobody’s press', 'leave', (session) => () => session.updateState({ inCart: 0 }, { stimulus: 'push' })],
    ['a page that it has gone to', 'leave', (session) => () => session.sync('cart')],
    ['the page where its press has led already', 'to-cart', (session) => () => session.sync('cart')],
    ['a press that it has made', 'leave', (session) => () => session.fire('shop.pay', { source: 'user', payload: { card: '4111' } })],
    ['how that press has ended', 'leave', (session) => () => settled(session.fire('shop.pay', { source: 'user', payload: { card: '4111' } }))],
    ['a journey that it has begun', 'leave', (session) => () => session.commitJourney('purchase', { source: 'user' })],
  ])('has said nothing: %s', async (_, name, make) => {
    const { answer, kept } = await press(name, make);
    expect(answer).toMatchObject({ ended: 'done' });
    expect(answer).not.toHaveProperty('say');
    expect(kept).toBeUndefined();
  });

  it.each<[how: string, pay: () => unknown, ended: object]>([
    ['with a no', () => { throw new Error('the bank is closed'); }, { ended: 'failed', why: 'the bank is closed' }],
    ['and nobody knows how', () => ({ ok: 'unknown', error: new Error('the line went dead') }), { ended: 'no answer', why: 'The app lost contact, so nobody knows whether it happened.' }],
  ])('has ended as the other press has: %s', async (_, pay, ended) => {
    const { answer, kept } = await press('leave', (session) => () => {
      session.registerActions('shop', { handlers: { pay } });
      return settled(session.fire('shop.pay', { source: 'user' }));
    });
    expect(answer).toMatchObject(ended);
    expect([answer.say, kept]).toEqual([undefined, undefined]);
  });

  it('has run all the same: what may run only once stays closed, until the app itself says that nothing was done', async () => {
    let isUp = false;
    let sent = 0;
    const session = buildNavigationGraph('post', {
      pages: { post: { actions: {
        mail: { does: 'Send the mail', input: 'none', reads: [], writes: [], concurrency: { mode: 'once' } },
        load: { does: 'Load the list again', input: 'none', reads: [], writes: [] },
      } } },
    }).createSession({ node: 'post', state: {}, onWarn: () => undefined });
    session.registerActions('post', { handlers: {
      mail: () => (sent++, isUp ? { ok: false, error: 'nothing was sent' } : settled(session.fire('post.load', { source: 'system' }))),
      load: () => { throw new Error('the server is down'); },
    } });
    const list = createActions(createTrail());
    joinActionList(session, list);
    const agent = list.agent();
    const mail = () => (agent.look(), agent.ask('post.mail'));
    expect(await mail()).toMatchObject({ ended: 'failed', why: 'the server is down' });
    expect(await mail()).toMatchObject({ refused: 'not now', why: [{ reason: 'DUPLICATE_EXECUTION' }] });
    expect(sent).toBe(1);

    isUp = true;
    session.fire('post.load', { source: 'user' }); // a person acts, so it may be done once more
    expect(await mail()).toMatchObject({ ended: 'failed', why: 'nothing was sent' });
    expect(await mail()).toMatchObject({ ended: 'failed', why: 'nothing was sent' });
    expect(sent).toBe(3);
  });

  it.each<[how: string, says: (session: InteractionSession, id: string) => unknown]>([
    ['has rejected it', (session, id) => session.reject(id)],
    ['has heard so from outside', (session, id) => session.observeEffect(id, { source: 'post office', status: 'refused' })],
  ])('may be done again when the app has said of this very press that nothing was done: it %s', async (_, says) => {
    let sent = 0;
    const session = buildNavigationGraph('post', {
      pages: { post: { actions: {
        mail: { does: 'Send the mail', input: 'none', reads: [], writes: [], concurrency: { mode: 'once' } },
        load: { does: 'Load the list again', input: 'none', reads: [], writes: [] },
      } } },
    }).createSession({ node: 'post', state: {}, onWarn: () => undefined });
    session.registerActions('post', { handlers: {
      mail: async () => {
        sent++;
        const { id } = session.transitions().filter(({ cause }) => cause.affordanceId === 'post.mail').at(-1)!;
        const loaded = await settled(session.fire('post.load', { source: 'system' }));
        says(session, id);
        return loaded;
      },
      load: () => { throw new Error('the server is down'); },
    } });
    for (const time of [1, 2]) {
      expect(await settled(session.fire('post.mail', { source: 'user' }))).toMatchObject({ effectStatus: 'refused' });
      expect(sent).toBe(time);
      await new Promise((resolve) => setTimeout(resolve)); // the function has come back, with the end of the other press
    }
  });

  it('opens "only once" again with a no that the session gave it at once, as with a no of its own (the guide says so)', async () => {
    const nos: ((session: InteractionSession) => unknown)[] = [
      (session) => session.fire('post.closed', { source: 'system' }),
      (session) => session.updateState({ sent: () => 1 }),
    ];
    for (const no of nos) {
      let sent = 0;
      const session = buildNavigationGraph('post', {
        pages: { post: { actions: {
          mail: { does: 'Send the mail', input: 'none', reads: [], writes: [], concurrency: { mode: 'once' } },
          closed: { does: 'Closed', input: 'none', when: { isOpen: { eq: true } }, reads: [], writes: [] },
        } } },
      }).createSession({ node: 'post', state: { isOpen: false }, onWarn: () => undefined });
      session.registerActions('post', { handlers: { mail: () => (sent++, no(session)), closed: () => undefined } });
      for (const time of [1, 2]) {
        expect(await settled(session.fire('post.mail', { source: 'user' }))).toMatchObject({ effectStatus: 'refused' });
        expect(sent).toBe(time);
      }
    }
  });

  it('has failed when the session could not take the report', async () => {
    const { answer } = await press('add', (session) => () => session.updateState({ inCart: () => 1 }));
    expect(answer).toMatchObject({ ended: 'failed' });
    expect(answer).not.toHaveProperty('say');
  });
});

it.each<[string, (session: InteractionSession) => unknown]>([
  ['its report', (session) => session.updateState({ inCart: 1 })],
  ['a page that it has gone to', (session) => session.sync('cart')],
  ['a press that it has made', (session) => session.fire('shop.pay', { source: 'user' })],
])('what the app has put into such an answer is said, and nothing else of it: %s', async (_, answered) => {
  const { answer, kept } = await press('leave', (session) => () => Object.assign(answered(session) as object, { orderId: 7 }));
  expect(answer).toMatchObject({ ended: 'done' });
  expect([answer.say, kept]).toEqual([{ orderId: 7 }, { orderId: 7 }]);
});

it('what the app itself gives back goes on, also when it looks just like such an answer', async () => {
  const own = { changed: false, node: 'cart', version: 2 };
  const { answer, kept } = await press('leave', () => () => own);
  expect(answer).toMatchObject({ ended: 'done', say: own });
  expect(kept).toEqual(own);
});
