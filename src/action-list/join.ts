/** The one door of this folder. It only puts the parts together. */
import { insideOf } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import { actionFor } from './action.js';
import { nameFor } from './beginning.js';
import { createEntries } from './entries.js';
import { createRows } from './rows.js';
import type { ActionListPort } from './types.js';

export interface JoinedActionList {
  /** Takes the actions out of the list again and stops listening. The session stays as it is. */
  leave(): void;
}

const joined = new WeakMap<InteractionSession, Set<ActionListPort>>();

/**
 * Puts the session's actions into an action list, and tells the list of whatever happens without it. First it tells what
 * the state of the session is by now, as its own log would write it.
 *
 * The session stays as it is: it checks, refuses, runs and records as before. Only the yes of a person is asked for by
 * the list, and whether an agent knows of the last changes.
 */
export function joinActionList(session: InteractionSession, list: ActionListPort): JoinedActionList {
  const lists = joined.get(session) ?? new Set();
  if (lists.has(list)) throw new Error('hcifootprint: this session is in that action list already. Join it once.');
  const inside = insideOf(session);
  const rows = createRows(session, inside, list, heard);
  const entries = createEntries((action) => {
    try {
      const entry = list.add(nameFor(action.id), actionFor(action, session, inside, rows));
      return () => entry.remove();
    } catch (error) {
      inside.broke(`the action list did not take '${action.id}'`, error);
      return () => {};
    }
  });
  const listening = list.listen(() => {
    entries.match(inside.spec().affordances, inside.renewals);
    rows.read();
  });
  /** It hears this in the middle of a press, or when nobody waits for it. So whatever breaks in it stays here. */
  function heard(rowId: string) {
    rows.moved(rowId);
    try {
      listening.heard();
    } catch (error) {
      inside.broke('the action list broke, so it can miss something', error);
    }
  }
  rows.begin();
  listening.heard();
  const stop = session.on('transition', ({ id }) => heard(id));
  joined.set(session, lists.add(list));
  let hasLeft = false;
  return Object.freeze({
    leave() {
      if (hasLeft) return; // the session can have come back by another door
      hasLeft = true;
      stop();
      listening.stop();
      entries.match({}, inside.renewals);
      rows.leave();
      lists.delete(list);
    },
  });
}
