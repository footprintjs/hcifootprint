/**
 * Recognising a handler that FAILED BY RETURNING rather than by throwing.
 *
 * `{ ok: false, … }` is the failure vocabulary this library itself speaks —
 * FireResult's own rejection arms, commitJourney's typed UNKNOWN_JOURNEY — so an
 * app author mirroring that convention in their handler is speaking to us on
 * purpose. If only a `throw` reached the failure path, a returned failure would
 * be recorded as a SUCCESSFUL transition carrying the failure object as
 * `produced` data. That is the lie this module exists to stop.
 *
 * The test is deliberately narrow, because a false positive is worse than a
 * miss: it would flip a legitimate committed transition to rejected.
 * - `ok === false` strictly (not falsy): `{ ok: 0 }` is a count, not a verdict.
 * - OWN property (not inherited): a `fetch` Response carries `ok` as a
 *   PROTOTYPE getter, and a handler returning one is returning data — a failed
 *   HTTP response is the app's business to interpret, not ours to re-verdict.
 * Everything else stays produced data: `{ ok: true, … }`, an object with only
 * an `error` key, arrays, primitives. Broader duck-typing would misclassify
 * ordinary domain payloads.
 */

import type { FireSettlement } from '../atom/types.js';

/** A handler return that declares its own failure in the library's vocabulary. */
export interface ReturnedFailure {
  ok: false;
  error?: unknown;
}

export function isReturnedFailure(value: unknown): value is ReturnedFailure {
  return says(value, false) || isAnothersFailure(value);
}

/** The function hands on how another press has failed. So it has run itself, whatever it has done. */
export const isAnothersFailure = (value: unknown): boolean => endOfAnother(value)?.effectStatus === 'refused';

const says = (value: unknown, ok: unknown): boolean =>
  typeof value === 'object' && value !== null && Object.hasOwn(value, 'ok') && (value as { ok: unknown }).ok === ok;

/** What a session has answered itself, and the names that stood in it when it went out. */
const answers = new WeakMap<object, readonly string[]>();

/** A function can hand on how another press has ended. Then its own has ended in the same way. */
const endOfAnother = (value: unknown) => (answers.has(value as object) ? (value as Partial<FireSettlement>) : undefined);

/** Marks an answer of the session, so that {@link saidByApp} knows it again. */
export function ownAnswer<T extends object>(answer: T): T {
  answers.set(answer, Object.keys(answer));
  return answer;
}

/**
 * What the app says by what its function has given back. A function can hand on what the session answered, as
 * `() => session.updateState({ … })` does. That says nothing of the app, so only what the app has put into it is left.
 * Known by the object itself: one of the app that looks the same is data.
 */
export function saidByApp(returned: unknown): unknown {
  const own = answers.get(returned as object);
  if (own === undefined) return returned;
  const more = Object.entries(returned as object).filter(([name]) => !own.includes(name));
  return more.length > 0 ? Object.fromEntries(more) : undefined;
}

/**
 * What to report as the refusal's reason: the returned `error` when the
 * handler named one, else the returned object itself — a bare `{ ok: false }`
 * still has to say something, and the object IS the whole story it told.
 */
export function failureReason(failure: ReturnedFailure): unknown {
  return ('error' in failure ? failure.error : undefined) ?? failure;
}

/**
 * A handler return that says NEITHER: the app sent the work and lost contact
 * before it heard back, so it may or may not have happened.
 *
 * The third word exists because the other two are both false here. `{ ok: false }`
 * and a throw settle the fire as refused, which is the one settlement that proves
 * nothing ran, so it reopens `mode: 'once'` and invites a second run.
 *
 * ONLY THE APP CAN SAY IT. Nothing here reads an error to guess: a `TypeError`
 * from `fetch` can mean the request never left or that only the reply was lost.
 */
export interface UnknownOutcomeReturn {
  ok: 'unknown';
  error?: unknown;
}

/** As narrow as {@link isReturnedFailure}: an own `ok`, strictly `'unknown'`, or another press that has ended so. */
export function isUnknownOutcome(value: unknown): value is UnknownOutcomeReturn {
  return says(value, 'unknown') || endOfAnother(value)?.transition?.outcomeUnknown === true;
}
