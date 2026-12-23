/**
 * The work ledger: work the app SAID it started and has not closed.
 *
 * Re-exported from ./types.js, which is where everything else imports it from.
 */
import type { Principal } from "./types.js";

/**
 * A handle on one piece of work the app said it started — what
 * {@link Session.beginWork} hands back, and the only way to close the row it
 * opened.
 *
 * PAIR IT LIKE A LOCK: open in the `try`, close in the `finally`, so a throw on
 * the way through cannot leave the row open.
 *
 * ```ts
 * const work = session.beginWork('Saving your draft');
 * try {
 *   await saveToServer();
 * } finally {
 *   work.done();
 * }
 * ```
 *
 * A handle nobody closes is never cleaned up. No timer expires it, because a
 * clock is not evidence (`docs/design/answer-grammar.md`, rule 2) and there is
 * no state it could honestly decay into — *it has been a while* is not evidence
 * of done and not evidence of failed. So a leaked handle keeps answering "still
 * working" and stays visible in {@link Session.openWork} for the session's life,
 * by design: the row says what the app last told it, and nothing here invents an
 * ending it was never given.
 */
export interface WorkHandle {
  /** This row's id — the same string {@link WorkRow.workId} carries. */
  readonly workId: string;
  /**
   * Close the row. FIRST CLOSE WINS; a second call does nothing.
   *
   * `error` is the app's own object for work that ended badly, and it is
   * recorded on the WORK ROW ONLY. It settles nothing, rejects nothing and
   * rewords no transition: closing a row is bookkeeping about WORK, never a
   * verdict about a FIRE. The doors that settle one are exactly the doors that
   * always did — throw from the handler, return `{ ok: false }`
   * ({@link FireResult}), or call {@link Session.reject}. A `done()` that
   * resolved a settlement latch would fork first-settlement-wins and launder an
   * app's claim about its own bookkeeping into the receipt for an action.
   */
  done(error?: unknown): void;
}

/**
 * Where a {@link Session.beginWork} call made OUTSIDE a handler belongs.
 *
 * The mirror of {@link UpdateOptions.transitionId}, for the same reason:
 * identity has to travel with the report. Correlation is by CALL PATH, never by
 * recency — "the newest fire" is right exactly when nothing is racing and
 * silently wrong whenever the timing is interesting
 * (`docs/design/answer-grammar.md`, "How completion is correlated"). So a call
 * with nothing to bind to lands UNBOUND rather than guessing.
 */
export interface BeginWorkOptions {
  /**
   * The fire this work belongs to — a `transitionId` from a {@link FireResult}.
   *
   * EXPLICIT WINS, exactly as it does in {@link Session.updateState}: pass this
   * from inside a handler and the row binds to the id you named, not to the
   * handler you happen to be in. An id this session does not know AS A FIRE
   * binds to nothing — the row lands unbound with one dev warning naming what is
   * live, because a row pointing at a fire that does not exist would claim a
   * relationship nothing can check.
   */
  transitionId?: string;
}

/**
 * One piece of work the app has open RIGHT NOW ({@link Session.openWork}) — the
 * sibling of {@link PendingInfo} (fires awaiting the app's state report) and
 * {@link AskStatus} (cards awaiting a person).
 *
 * THE HOLE IT FILLS. A fire can come to rest while the app is still working: an
 * upload that reports its delta and keeps uploading, a handler that hands off to
 * a background job, a save whose spinner outlives its receipt. Every list this
 * library had answered "nothing is live" about that — `pending()` had settled it,
 * `awaitingSettlement()` had dropped the latch — and a confident emptiness is
 * the one answer this library keeps closing. This row is the app saying so, in
 * the imperative voice it already has around its own async work.
 *
 * IT IS THE APP'S CLAIM, and it is served as one. Nothing here verifies that
 * work is really running, nothing measures it, and nothing ends it: the row is
 * open until the app closes it.
 */
export interface WorkRow {
  workId: string;
  /**
   * The app's own words for this work, when it gave any — DATA, and only data.
   * It is never rendered into an authored sentence, into `groundTruth()`, or
   * into the facts block: a runtime string in the one block a model is told to
   * trust above its own account is an instruction carrying the app's authority.
   * Capped like every other app string that crosses (200 characters).
   */
  label?: string;
  /**
   * The fire this work is bound to. ABSENT MEANS UNBOUND — nothing said which
   * fire it belongs to, and nothing guessed one.
   */
  transitionId?: string;
  /** The action that fire was about, when the row is bound. */
  affordanceId?: string;
  /**
   * What the app said that action does — carried off the bound fire's own row
   * ({@link Cause.does}), never looked up afresh. An UNBOUND row has none,
   * because it names no action to have captured one for.
   */
  does?: string;
  /**
   * When the app opened the row, on the session's clock — DATA, for a caller
   * that wants to sort or render it. NOTHING IN THIS LIBRARY RENDERS A DURATION
   * FROM IT, and nothing expires a row because of it: a clock is never evidence,
   * and how long something has taken is neither done nor failed.
   */
  startedAt: number;
  /**
   * Who the bound fire was charged to. `'system'` on an UNBOUND row — not a
   * guess about who is working, but the honest floor: nobody said, and work
   * never runs silently.
   */
  principal: Principal;
}
