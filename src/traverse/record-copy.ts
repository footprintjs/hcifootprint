/**
 * DETACHED COPIES — what leaves the session is never the session's own object, so
 * no reader can rewrite the record it was handed.
 */
import type { ActionCapture } from '../contextful/types.js';
import type { TransitionRecord } from '../atom/types.js';

/**
 * Copy a live record so a 'transition' listener (or a transitions() caller)
 * can never mutate the log — INCLUDING the object-valued data channels
 * (payload, produced), which are cloned defensively (fall back to the ref if
 * a payload is not structured-cloneable).
 */
export function copyRecord(t: TransitionRecord): TransitionRecord {
  return {
    ...t,
    cause: { ...t.cause },
    // The stamp is three scalars, but it is an OBJECT: shared by reference, a
    // listener could rewrite what filed this row — which is the one field on
    // the record whose whole job is saying how much to trust the rest.
    attribution: { ...t.attribution },
    // Append-only in the log, and a fresh array per copy so a reader that
    // sorts or splices its own list cannot rewrite the trail. The rows inside
    // are plain scalars.
    ...(t.observations
      ? { observations: t.observations.map((row) => ({ ...row })) }
      : {}),
    evidence: t.evidence ? t.evidence.map((c) => ({ ...c })) : undefined,
    ...(t.guardUnevaluated
      ? { guardUnevaluated: [...t.guardUnevaluated] }
      : {}),
    ...(t.askId !== undefined ? { askId: t.askId } : {}),
    ...(t.offerId !== undefined ? { offerId: t.offerId } : {}),
    ...(t.payload !== undefined ? { payload: cloneSafe(t.payload) } : {}),
    ...(t.produced !== undefined ? { produced: cloneSafe(t.produced) } : {}),
    // The capture envelope is plain data by construction (names, types, and
    // whatever the app's own allowlist let through the data-channel bound), so
    // it clones — and it MUST, or a 'transition' listener holds the live
    // record's own event trail and can rewrite the evidence.
    ...(t.captured !== undefined
      ? { captured: cloneSafe(t.captured) as ActionCapture }
      : {}),
  };
}

/** Detach a value defensively — structuredClone, or the ref if it can't be cloned. */
export function cloneSafe<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return value; // non-cloneable payload (function/DOM node): best-effort, keep the ref
  }
}
