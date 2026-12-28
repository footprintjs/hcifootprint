/** Something that was not done through the list. One job: say who did what, from its row. */
import type { Affordance, TransitionRecord } from '../atom/types.js';
import { cloneSafe } from '../traverse/record-copy.js';
import type { ListBeginning } from './types.js';
import { usesOf } from './uses.js';
import { isMadeUp } from './whose.js';

type Row = Readonly<TransitionRecord>;

/** An app can name an action as it likes, and these signs and words mean something in a record. */
const SIGNS = /[#/~]/g;
const TAKEN = /^(joined|outside)$/;

export const nameFor = (words: string): string => words.replace(SIGNS, '-').replace(TAKEN, '$1-');
/** What the session only takes for a press goes by no name: an agent would read there that somebody has pressed it. */
export const nameOf = (row: Pick<Row, 'cause'>): string =>
  isMadeUp(row) ? 'unknown' : nameFor(row.cause.affordanceId ?? row.cause.stimulus ?? row.cause.kind);

/** All of it is a copy: nobody can change by it what a function gets. `action` is what the app says of it, if anything. */
export function beginningOf(row: Row, action: Affordance | undefined): ListBeginning {
  const { id, cause, payload, instance, attribution, fromNode, toNode } = row;
  const input = { ...(payload === undefined ? {} : { payload: cloneSafe(payload) }), ...(instance === undefined ? {} : { instance }) };
  return {
    by: attribution.principal,
    // The words of its own time: another part can stand under this name by now.
    ...(cause.does === undefined || isMadeUp(row) ? {} : { does: cause.does }),
    ...(Object.keys(input).length > 0 ? { input } : {}),
    ...usesOf(action),
    // `certainty` tells what the session has seen from what it only takes for the likeliest.
    about: { transitionId: id, certainty: attribution.certainty, page: toNode ?? fromNode },
  };
}
