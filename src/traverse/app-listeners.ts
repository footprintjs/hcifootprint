/**
 * The app's own listeners, and its log. Both run in the middle of a press, and neither may stop it: a broken log is no
 * reason for a button to do nothing.
 */
import { describeThrown } from '../action/describe-thrown.js';

type Warn = (message: string) => void;

/** Tells every listener. What one throws is a warning, and the others still hear. `payload` is made anew for each. */
export function tellListeners<T>(listeners: Iterable<(payload: T) => void> | undefined, payload: () => T, name: string, warn: Warn): void {
  for (const listener of listeners ?? []) {
    try {
      listener(payload());
    } catch (error) {
      warn(`hcifootprint: ${name} listener threw: ${describeThrown(error)}`);
    }
  }
}

/** The app's log (`onWarn`). What it throws reaches the app as an error of its own, an unhandled rejection. */
export function safeSink(sink: Warn): Warn {
  return (message) => {
    try {
      sink(message);
    } catch (thrown) {
      void Promise.reject(thrown);
    }
  };
}
