/** How a press went. One job: say it as soon as its function is through, and once more when more turns out later. */
import type { Told } from 'foottrailjs';
import type { Made } from '../action/inside.js';
import type { ActionRuntime } from '../action/types.js';
import type { AtWork } from './at-work.js';
import type { OnFault } from './faults.js';
import type { Press } from './press.js';
import { whenSettled, whenThrough } from './rows.js';
import type { Row } from './types.js';
import { wordOf, type Word } from './word.js';

/** It is asked in the very moment in which that is written down, as the values have to be those of that moment. */
export type Says = () => Told;

export function createEnds(runtime: Pick<ActionRuntime, 'transitionFor'>, atWork: Pick<AtWork, 'endsWith' | 'hasLeft'>, onFault: OnFault) {
  function endOf(press: Press, word: Word): Told {
    const changes = atWork.endsWith(press, word);
    return word.ended === 'done' ? { changes, say: word.say } : { [word.ended]: word.why, changes };
  }
  /** The proof of what came of it can come long after its function, and may never come. */
  async function hearLater(press: Press, row: Row, made: Made): Promise<void> {
    const word = wordOf(await whenSettled(row, made));
    if (!atWork.hasLeft()) press.ends(endOf(press, word));
  }
  return {
    endOf,
    follow(press: Press, made: Made): Says | Promise<Says> {
      const over = (row: Row) => () => {
        if (row.effectStatus === 'unverified') hearLater(press, row, made).catch(onFault);
        return endOf(press, wordOf(row));
      };
      const row = whenThrough(runtime, made);
      if (!(row instanceof Promise)) return over(row);
      press.land();
      return row.then(over);
    },
  };
}
