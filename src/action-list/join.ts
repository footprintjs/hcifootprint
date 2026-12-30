/** The one door of this folder. It only puts the parts together. */
import type { Action } from 'foottrailjs';
import type { Affordance } from '../atom/types.js';
import { insideOf } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import { actionFor } from './action.js';
import { nameFor } from './beginning.js';
import { createEntries } from './entries.js';
import { createLabels } from './labels.js';
import { lookUps } from './look-ups.js';
import { placeIn } from './once.js';
import { createRows } from './rows.js';
import type { ActionListPort } from './types.js';
import { createWays } from './way.js';

export interface JoinedActionList {
  /** Takes the actions out of the list again and stops listening. The session stays as it is. */
  leave(): void;
}

/**
 * Puts the session's actions into an action list, and tells the list of whatever happens without it. First it tells what
 * the state of the session is by now, as its own log would write it.
 *
 * The session stays as it is: it checks, refuses, runs and records as before. Only the yes of a person is asked for by
 * the list, and whether an agent knows of the last changes.
 */
export function joinActionList(session: InteractionSession, list: ActionListPort): JoinedActionList {
  const place = placeIn(list, session, 'session');
  const inside = insideOf(session);
  const rows = createRows(session, inside, list, heard);
  const wayTo = createWays(inside);
  /** @returns The way out of the list. */
  function put(name: string, action: Action): () => void {
    try {
      const entry = list.add(nameFor(name), action);
      return () => entry.remove();
    } catch (error) {
      inside.broke(`the action list did not take '${name}'`, error);
      return () => {};
    }
  }
  const add = (action: Affordance) => put(action.id, actionFor(action, session, inside, rows, wayTo));
  const entries = createEntries(add);
  const labelled = createLabels(inside);
  const busy = createEntries(add);
  const asked = Object.entries(lookUps(session)).map(([name, action]) => put(name, action));
  const listening = list.listen(() => {
    const { affordances } = inside.spec();
    entries.match(affordances, inside.renewals);
    busy.match(labelled(affordances), inside.renewals); // after the others, as the last one of a name is the one that speaks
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
  place.take();
  let hasLeft = false;
  return Object.freeze({
    leave() {
      if (hasLeft) return; // the session can have come back by another door
      hasLeft = true;
      stop();
      listening.stop();
      [busy, entries].forEach((each) => each.match({}, inside.renewals));
      asked.forEach((takeOut) => takeOut());
      rows.leave();
      place.leave();
    },
  });
}
