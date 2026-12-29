/** Which lists fit. `npm run typecheck` judges it: one that does not fit is an error there. */
import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinActionList, type ActionListPort } from '../../src/action-list/index.js';
import { createSession } from './shop.js';

interface Desk {
  order?: string;
  popUp: boolean;
}

it('a list with a typed state fits as well as one without', () => {
  const [typed, open] = [createActions(createTrail<Desk>()), createActions(createTrail())];
  joinActionList(createSession(), typed);
  joinActionList(createSession(), open);
  expect(typed.offers('user')).toEqual(open.offers('user'));
  expect(open.offers('user')).not.toEqual([]);
});

it('a page can put a rule of its own in front of all that a session brings', () => {
  const list = createActions(createTrail<Desk>({ start: { popUp: true } }));
  const isInFront = ({ state }: { readonly state: Readonly<Partial<Desk>> }) => !!state.popUp && 'A pop-up is open';
  const withRule: ActionListPort = {
    ...list,
    add: (name, action) => list.add(name, { ...action, needs: (asked) => [action.needs ? action.needs(asked) : false, isInFront(asked)].flat() }),
  };
  joinActionList(createSession(), withRule);
  expect(list.offers('agent').length).toBeGreaterThan(0);
  for (const { why } of list.offers('agent')) expect(why).toContain('A pop-up is open');
});
