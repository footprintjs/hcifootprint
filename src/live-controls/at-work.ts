/** The presses at work. One job: what changes goes to the one that has changed it. */
import type { Changes } from 'foottrailjs';
import { attempt, type OnFault } from './faults.js';
import type { Press } from './press.js';
import type { ActionListPort } from '../action-list/types.js';
import type { Values } from './values.js';
import { onlyOneFor } from './whose.js';
import type { Word } from './word.js';

export function createAtWork(list: Pick<ActionListPort, 'begin'>, values: Values, onFault: OnFault) {
  const all = new Set<Press>();
  /** The one whose function runs at this very moment. Nothing else can run then, so all that changes is its work. */
  let running: Press | undefined;
  let hasLeft = false;

  /** Tells all that has changed. Only the part of `own` waits, to go with its next word. */
  function tell(own?: Press): void {
    const byNobody: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(values.news())) {
      const press = running ?? onlyOneFor(name, all);
      if (press) press.has(name, value);
      else byNobody[name] = value;
    }
    for (const press of all) if (press !== own) press.land();
    if (Object.keys(byNobody).length > 0) list.begin('unknown', { by: 'unknown' }).done(byNobody);
  }
  return {
    tell: () => tell(),
    running: () => running,
    hasLeft: () => hasLeft,
    /** Runs it as the work of this press, which is at work from here on. */
    during<Answer>(press: Press, make: () => Answer): Answer {
      const outer = running;
      running = press;
      all.add(press);
      values.follow(press.control); // its control can go in the middle, and what it changes after that still counts
      try {
        return make();
      } finally {
        attempt(() => tell(press), onFault);
        running = outer;
      }
    },
    /** It has ended. All that it has changed by then, or `undefined`: nobody can say all of it. */
    endsWith(press: Press, { ended, changed }: Word): Changes | undefined {
      if (hasLeft) return undefined;
      const { control, hasTold, landAll, rest } = press;
      const written = changed === 'all' ? (control.writes ?? []).filter((name) => !hasTold(name)) : [];
      const now = values.now(written, control);
      tell(press);
      if (all.delete(press)) values.letGo(control);
      return ended === 'refused' || (changed && control.writes) ? { ...rest(), ...now } : landAll();
    },
    /** Nobody follows them any more. These were still at work. */
    leave: (): readonly Press[] => ((hasLeft = true), [...all]),
  };
}
export type AtWork = ReturnType<typeof createAtWork>;
