/**
 * What the app has under each name. One job: say what is not any more as it was told last.
 *
 * The runtime holds no state, so the app is asked. What it cannot say stands there as unknown, and is never guessed.
 */
import type { Changes } from 'foottrailjs';
import type { OnFault } from './faults.js';
import { textOf } from './plain.js';
import type { Control, LiveControlsOptions } from './types.js';

/** The trail writes what is no plain data as: it has changed, and nobody can say what it is now. */
const UNSAID = Symbol('Nobody can say it');
/** Nobody has told of it yet. */
const UNTOLD = Symbol('Not told yet');
type Text = string | undefined | typeof UNSAID | typeof UNTOLD;
/** Nothing was told of it that anybody could still take for true. */
const isNothing = (text: Text): boolean => text === undefined || text === UNTOLD;

interface Known {
  /** What stood there when it was told last. */
  text: Text;
  /** How many name it: controls, and presses at work. Without one, it stays only as long as the app says a value for it. */
  users: number;
  /** One of them, to ask the app with. For the same name, the others would get the same answer. */
  readonly asker: Control;
}

export function createValues(valueFor: LiveControlsOptions['valueFor'], onFault: OnFault) {
  const all = new Map<string, Known>();

  function read(name: string, { asker, text, users }: Known): { readonly value: unknown; readonly text: Text } {
    try {
      const value = valueFor ? valueFor(asker.keys.get(name)!, asker.binding) : UNSAID;
      if (value !== UNSAID) return { value, text: textOf(value) };
    } catch (fault) {
      if (text !== UNSAID) onFault(fault); // it is asked again and again, and once is enough
    }
    return users > 0 ? { value: UNSAID, text: UNSAID } : { value: undefined, text: undefined };
  }
  /** These, as they stand now, or only those of them that have changed. From here on they count as told. */
  function take(names: Iterable<string>, isOnlyNews = false): Changes {
    const taken: [string, unknown][] = [];
    for (const name of names) {
      const known = all.get(name)!;
      const { value, text } = read(name, known);
      if (isOnlyNews && text === known.text) continue;
      taken.push([name, value]);
      known.text = text;
      if (known.users === 0 && typeof text !== 'string') all.delete(name);
    }
    return Object.fromEntries(taken);
  }
  const namesThat = (isTold: boolean) => [...all].filter(([, { text }]) => (text !== UNTOLD) === isTold).map(([name]) => name);
  return {
    follow(control: Control): void {
      for (const name of control.keys.keys()) {
        // Without a reader nobody could say what stands there first, and nobody has said that anything has changed.
        const known = all.get(name) ?? { text: valueFor ? UNTOLD : UNSAID, users: 0, asker: control };
        known.users += 1;
        all.set(name, known);
      }
    },
    letGo(control: Control): void {
      for (const name of control.keys.keys()) {
        const known = all.get(name);
        if (known && --known.users === 0 && isNothing(known.text)) all.delete(name);
      }
    },
    /** What stands under the names that nobody has told of yet. */
    firsts(): Changes {
      const found = Object.entries(take(namesThat(false)));
      return Object.fromEntries(found.filter(([, value]) => value !== undefined));
    },
    /** What has changed since it was told. */
    news: (): Changes => take(namesThat(true), true),
    /** What stands under these names of a control now, whether it has changed or not. */
    now(names: readonly string[], control: Control): Changes {
      for (const name of names) if (!all.has(name)) all.set(name, { text: undefined, users: 0, asker: control });
      return take(names);
    },
    /** Nobody asks any more. So nothing of it may stand there as if it were true. */
    close(): Changes {
      const told = [...all].filter(([, { text }]) => !isNothing(text));
      all.clear();
      return Object.fromEntries(told.map(([name]) => [name, undefined]));
    },
  };
}
export type Values = ReturnType<typeof createValues>;
