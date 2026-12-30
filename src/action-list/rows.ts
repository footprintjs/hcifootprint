/**
 * Goes through the session's log, and has each row told. One job: which row says something now, and whose a change is.
 *
 * Nothing is taken from an event. A listener of the app can act while a row is announced, and then the later one is
 * announced first. What counts is how the log stands when somebody looks.
 */
import type { CommitBundle } from 'foottrace';
import type { Changes, Step, Told } from 'foottrailjs';
import type { FireSettlement, TransitionRecord } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';
import { beginningOf, nameOf } from './beginning.js';
import { changesOf } from './changes.js';
import { createLog } from './log.js';
import { Telling, type Door } from './telling.js';
import type { ActionListPort } from './types.js';
import { isSurelyOf } from './whose.js';

type Row = Readonly<TransitionRecord>;

/** The name under which the open page stands among what the app shows. An app that has it for something of its own keeps it. */
const OPEN = 'youAreOn';

export function createRows(
  session: Pick<InteractionSession, 'settlementOf'>,
  inside: Inside,
  list: Pick<ActionListPort, 'begin'>,
  heard: (rowId: string) => void,
) {
  const log = createLog(inside);
  const tellings = new Map<string, Telling>();
  /** Those of which there can be something new to say. */
  const moved = new Set<Telling>();
  /** Each of them can be the source of a change. One that is over by now is taken out before anybody goes by it. */
  const atWork = new Set<Telling>();
  let state: Changes = inside.state();
  let page = inside.node();

  const isFired = ({ cause }: Row) => cause.kind === 'fired';
  /** Something can still come of it. Of a superseded one the app only says that it does not follow it any more. */
  const isOpen = (row: Row) =>
    inside.isRunning(row.id) || door.atRest(row) === undefined || row.outcome === 'pending' || row.outcome === 'superseded';
  const actionOf = ({ cause }: Row) => inside.spec().affordances[cause.affordanceId ?? ''];
  const door: Door = {
    // A row that nobody has fired is at rest when it is written.
    atRest: (row) => (isFired(row) ? inside.atRest(row.id) : { transition: row, effectStatus: 'performed' }),
    begin: (row) => list.begin(nameOf(row), beginningOf(row, actionOf(row))),
  };
  /** The session tells nobody when a press comes to rest, so whoever wants to know has to wait for it. */
  function follow({ id }: Row) {
    // A press is announced first, and in the same moment the session begins to follow it. So this asks a moment later.
    void Promise.resolve()
      .then(() => session.settlementOf(id))
      .then(() => heard(id));
  }
  function open(row: Row, step?: Step) {
    const telling = new Telling(row, actionOf(row)?.effect?.writes, door, step);
    tellings.set(row.id, telling);
    return telling;
  }
  function take(row: Row): Telling {
    const telling = tellings.get(row.id) ?? open(row);
    atWork.add(telling);
    if (door.atRest(row) === undefined) follow(row);
    return telling;
  }
  /** Which page is open. The app does not say it in its state, and an agent has to know. */
  const openPage = (): Changes | undefined => (OPEN in state ? undefined : { [OPEN]: page });
  /** The row that led to another page is sure. */
  function turned({ fromNode, toNode }: Row): Changes | undefined {
    if (toNode === fromNode || toNode === page || toNode !== inside.node()) return undefined;
    page = toNode;
    return openPage();
  }
  function land(commit: CommitBundle) {
    const changes = changesOf(commit, state);
    const names = Object.keys(changes);
    state = { ...state, ...changes };
    const telling = tellings.get(commit.runtimeStageId);
    if (telling) {
      const led = turned(telling.row);
      for (const each of atWork) if (!isOpen(each.row)) atWork.delete(each);
      if (isSurelyOf(telling, names, [...atWork].filter((other) => other !== telling))) return telling.tell({ ...changes, ...led });
      telling.leavesOut();
      if (led) telling.tell(led);
    }
    if (names.length > 0) list.begin('unknown', { by: 'unknown' }).done(changes);
  }

  // What was there before the session comes to the list counts as told.
  log.newCommits();
  for (const row of log.newRows()) take(row).passOver();

  return {
    /** What stands there when the session comes to the list. Nobody knows here who did it. */
    begin(): void {
      list.begin('joined', { by: 'unknown' }).done({ ...state, ...openPage() });
    },
    /** Says all that is new, in the order of the log. */
    read(): void {
      for (const row of log.newRows()) {
        const telling = take(row);
        telling.begins();
        moved.add(telling);
      }
      log.newCommits().forEach(land);
      for (const telling of moved) {
        moved.delete(telling); // before it is told: it can move again while somebody hears of it, and then it comes once more
        telling.tell();
      }
    },
    moved(rowId: string): void {
      const telling = tellings.get(rowId);
      if (telling) moved.add(telling);
    },
    /** This row is the one of a press that the list has made. */
    own: (row: Row, step: Step): void => void open(row, step),
    /** How such a press has ended. The list asks in the very moment when it writes that down. */
    endOf: (atRest: FireSettlement): Told => tellings.get(atRest.transition.id)!.endOf(atRest),
    /** Nobody waits for the end of such a press any more, and it is told when it comes. */
    goesOn: ({ id }: Row): Told => tellings.get(id)!.goesOn(),
    /** Nobody tells of the session any more. So nothing of it may stand there as if it were true. */
    leave(): void {
      for (const telling of tellings.values()) telling.leaves();
      const told = Object.entries({ ...state, ...openPage() }).filter(([, value]) => value !== undefined);
      list.begin('left', { by: 'unknown' }).done(Object.fromEntries(told.map(([name]) => [name, undefined])));
    },
  };
}
export type Rows = ReturnType<typeof createRows>;
