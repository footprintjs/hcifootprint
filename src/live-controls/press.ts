/** One press, as a step of the list. One job: what it has changed is told once, and its end goes with the rest of it. */
import type { Changes, Step, Told } from 'foottrailjs';
import type { Control } from './types.js';

export interface Press {
  readonly control: Control;
  readonly by: Step['by'];
  /** The list waits for it, and says by itself how it ends. */
  readonly isAwaited: boolean;
  /** It has changed this. It tells it with its next word. */
  has(name: string, value: unknown): void;
  hasTold(name: string): boolean;
  /** Tells what it has changed by now. */
  land(): void;
  /** Its end does not say all. So a later one has to name everything again: only then the list counts it as told in full. */
  landAll(): undefined;
  /** What it has changed and not told, to go with its last word. */
  rest(): Changes;
  ends(told: Told): void;
}

/** Not the whole step is kept: it holds the state of its time, and something can come of a press as long as there is a page. */
export function pressOf(control: Control, { by, landed, done, failed, noAnswer }: Step, isAwaited = false): Press {
  const told = new Set<string>();
  let untold: Record<string, unknown> = {};
  function rest(): Changes {
    const changes = untold;
    untold = {};
    for (const name of Object.keys(changes)) told.add(name);
    return changes;
  }
  function land(): void {
    const changes = rest();
    if (Object.keys(changes).length > 0) landed(changes);
  }
  return {
    control,
    by,
    isAwaited,
    has: (name, value) => void (untold = { ...untold, [name]: value }),
    hasTold: (name) => told.has(name),
    land,
    landAll: () => void (land(), told.clear()),
    rest,
    ends(how) {
      if ('noAnswer' in how) return noAnswer(how.noAnswer as string, how.changes);
      // A person has pressed, and that did happen, also when the runtime has refused it before anything ran.
      if ('failed' in how || 'refused' in how) return failed(how.failed ?? how.refused, how.changes);
      done(how.changes);
    },
  };
}
