/** The session's own log, read on from where this stopped. One job: say what is new, once and in order. */
import type { CommitBundle } from 'foottrace';
import type { TransitionRecord } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';

type Row = Readonly<TransitionRecord>;

/** A part of the page came or went. Nobody did that, and it changed no state. */
const isQuiet = ({ cause }: Row): boolean => cause.stimulus === 'structure-swap';

export function createLog(inside: Pick<Inside, 'rows' | 'commits' | 'commitCount'>) {
  let rowsRead = 0;
  let commitsRead = 0;
  return {
    newRows(): readonly Row[] {
      const fresh = inside.rows().slice(rowsRead);
      rowsRead += fresh.length;
      return fresh.filter((row) => !isQuiet(row));
    },
    newCommits(): readonly CommitBundle[] {
      if (inside.commitCount() === commitsRead) return []; // all of them are copied to be read
      const fresh = inside.commits().slice(commitsRead);
      commitsRead += fresh.length;
      return fresh;
    },
  };
}
