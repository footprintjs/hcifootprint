/**
 * What the page says to a React app: connect a part in an effect that names what the part is about, and nothing that is
 * new at each redraw. Only React knows when an effect runs again, so this is real React.
 */
import { createElement, StrictMode, useEffect } from 'react';
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap, type InteractionSession } from '../../src/index.js';
import { mountTree } from '../react-fixture.js';
import { standInList } from './stand-in-list.js';

const map = defineJourneyMap('shop', { pages: { orders: { modals: { card: { actions: { pay: { does: 'Pay back' } } } } } } });

function Card({ session, order }: { session: InteractionSession; order: string }): null {
  useEffect(() => {
    const part = session.registerActions('orders.card', { visible: true, handlers: { pay: () => order } });
    return () => part.unregister();
  }, [session, order]);
  return null;
}

it('a part stays the same button while React draws it again, and is another one for another order', async () => {
  const session = map.createSession({ node: 'orders', state: {} });
  const draw = (order: string) => createElement(StrictMode, null, createElement(Card, { session, order }));
  const page = mountTree(draw('A-17'));
  const { list, actions, look } = standInList();
  joinActionList(session, list);
  async function buttonFor(order: string) {
    page.render(draw(order));
    await new Promise<void>((resolve) => setImmediate(resolve));
    look();
    return actions.get('orders.card.pay')!;
  }
  const first = await buttonFor('A-17');
  expect(first.does).toBe('Pay back');
  expect(await buttonFor('A-17')).toBe(first);
  expect(await buttonFor('B-20')).not.toBe(first);
});
