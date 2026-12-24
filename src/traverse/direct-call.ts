/**
 * direct-call — what travels with a fire when the app runs its own function: a
 * wrapped function called by the app, or a live control reporting a press. Types
 * only; the running is the session's (`#directRun`).
 */
import type { Principal } from '../atom/types.js';
import type { ContextfulOptions } from '../contextful/types.js';

/** What the session's one-shot channel carries into one fire. */
export interface ContextAssist {
  /** The app is invoking its own handler around this fire — hold the settlement open. */
  direct?: true;
  /** A listener attributed this row rather than an observation (law 3). */
  inferred?: true;
  /** What the RECORD may carry as payload — the allowlist projection, never the raw input. */
  recordPayload?: unknown;
  /** The declaration owned by the exact direct-call wrapper, not a registry successor. */
  captureOptions?: ContextfulOptions;
  /** The act happened and nobody can say with what input — so nothing judges or compares it. */
  inputUnknown?: true;
}

/** The app running its own function, and what the row about it may say. */
export interface DirectCall {
  actionId: string;
  instance: string | undefined;
  principal: Principal;
  payload: unknown;
  assist: ContextAssist;
  run: () => unknown;
  /** Told the row's id before the function runs. */
  filed?: (transitionId: string) => void;
}
