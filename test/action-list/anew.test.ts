/**
 * Whatever is put on the page anew is another button, though the map says the same of it. A list goes by the object that
 * it was given, so a yes for the one that was there before does not count for this one.
 */
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap } from '../../src/index.js';
import { standInList } from './stand-in-list.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const runs = () => undefined;
const ALL_OF_THE_PAGE = ['cancel', 'help', 'order.back', 'order.line.drop', 'order.refund', 'order.sure.remove', 'order.tips.close'];

const map = defineJourneyMap('shop', {
  // An action of the root stands on pages too, and its name does not say on which.
  actions: { cancel: { does: 'Cancel the order on this page', on: 'order' }, help: { does: 'Open the help', on: ['order', 'orders'] } },
  pages: {
    order: {
      actions: { refund: { does: 'Pay back the order on this page' }, back: { does: 'Go back', goTo: 'orders' } },
      areas: { line: { repeats: true, actions: { drop: { does: 'Drop a line' } } } },
      modals: { sure: { actions: { remove: { does: 'Remove the order' } } }, tips: { actions: { close: { does: 'Close' } } } },
    },
    orders: { actions: { open: { does: 'Open an order', goTo: 'order' } } },
  },
});

async function shop() {
  const session = map.createSession({ node: 'order', state: { order: 'A-17' }, onWarn: runs });
  session.registerActions('order'); // the frame of the page, which stays
  const part = session.registerActions('order', { handlers: { refund: runs, back: runs } });
  session.registerActions('order.sure', { visible: false, handlers: { remove: runs } });
  await later();
  const { list, actions, look } = standInList();
  joinActionList(session, list);
  /** The buttons that are other ones when this has happened. */
  async function renewed(happens: () => unknown): Promise<string[]> {
    look();
    const before = new Map(actions);
    happens();
    await later();
    look();
    return [...actions].flatMap(([name, action]) => (before.get(name) === action ? [] : [name])).sort();
  }
  return { session, part, renewed };
}

it('another part of the page brings its function, and one goes', async () => {
  const { session, renewed } = await shop();
  let second = { unregister: runs as () => void };
  expect(await renewed(() => (second = session.registerActions('order', { handlers: { refund: runs } })))).toEqual(['order.refund']);
  expect(await renewed(() => second.unregister())).toEqual(['order.refund']);
});

it('a part goes and comes back in the same moment', async () => {
  const { session, part, renewed } = await shop();
  const connect = () => session.registerActions('order', { handlers: { refund: runs, back: runs } });
  expect(await renewed(() => (part.unregister(), connect()))).toEqual(['order.back', 'order.refund']);
});

it('a pop-up opens again, while its part stays connected', async () => {
  const { session, renewed } = await shop();
  expect(await renewed(() => session.setVisible('order.sure', true))).toEqual(['order.sure.remove']);
  expect(await renewed(() => session.setVisible('order.sure', true))).toEqual([]);
  expect(await renewed(() => (session.setVisible('order.sure', false), session.show('order.sure')))).toEqual(['order.sure.remove']);
});

it('a pop-up is there as long as its frame is, and another part has the function', async () => {
  const { session, renewed } = await shop();
  session.registerActions('order', { handlers: { 'order.tips.close': runs } as never });
  const open = () => session.registerActions('order.tips');
  const frame = open();
  expect(await renewed(open)).toEqual([]); // it is there already
  frame.unregister();
  const { session: other, renewed: renewedThere } = await shop();
  const first = other.registerActions('order.tips');
  expect(await renewedThere(() => (first.unregister(), other.registerActions('order.tips')))).toEqual(['order.tips.close']);
});

it('the page was left and entered again, by a report or by a button', async () => {
  const { session, renewed } = await shop();
  expect(await renewed(() => (session.sync('orders'), session.sync('order')))).toEqual([...ALL_OF_THE_PAGE, 'orders.open']);
  expect(await renewed(() => session.fire('order.back', { source: 'user' }))).toEqual(['help', 'orders.open']);
  expect(await renewed(() => session.sync('orders'))).toEqual([]); // the report of what the button has said
  expect(await renewed(() => session.sync('order'))).toEqual(ALL_OF_THE_PAGE);
});

it('all else leaves a button the one that it was', async () => {
  const { session, part, renewed } = await shop();
  expect(await renewed(() => session.registerActions('order.line', { instance: 'A', handlers: { drop: runs } }))).toEqual([]);
  expect(await renewed(() => session.registerActions('order.line', { instance: 'B', handlers: { drop: runs } }).unregister())).toEqual([]);
  expect(await renewed(() => session.registerActions('order').unregister())).toEqual([]);
  expect(await renewed(() => (part.setEnabled('refund', false), part.setBusy('back', 'at work')))).toEqual([]);
  expect(await renewed(() => session.updateState({ order: 'B-20' }))).toEqual([]);
  expect(await renewed(() => session.sync('order'))).toEqual([]);
  expect(await renewed(() => session.fire('order.refund', { source: 'user' }))).toEqual([]);
});
