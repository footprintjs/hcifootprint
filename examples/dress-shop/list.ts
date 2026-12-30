/** The shop's one list. One job: put there what can be done in the shop, and what an agent has to look up as it has no screen. */
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from '../../src/action-list/index.js';
import { DRESSES } from './data.js';
import type { DressShopApp } from './store.js';

export function shopList({ session, appState }: DressShopApp) {
  const list = createActions(createTrail());
  joinActionList(session, list);
  list.add('dresses', {
    does: 'Says the dresses in the results: id, name, color, size and price',
    looks: () => DRESSES.filter(({ id }) => (appState()['results'] as string[]).includes(id)),
  });
  return list;
}
