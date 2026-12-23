/**
 * ONE ATTEMPT, IN THE WORDS THE FACTS BLOCK USES — what a fired row lets anybody
 * say about whether the thing happened. Pure: the row, plus what the app's own
 * verify contract said when the fire came to rest.
 */
import type { FireSettlement, TransitionRecord } from '../atom/types.js';

export interface AttemptVerdict {
  lead: string;
  note: string;
}

export function attemptVerdict(
  t: TransitionRecord,
  /** Its receipt. Missing while the fire is still open, whatever its row says so far. */
  receipt: FireSettlement | undefined,
): AttemptVerdict {
  if (t.materialized === false) {
    return {
      lead: 'did NOT happen',
      note: 'nothing in this app is wired to perform it, so nothing ran',
    };
  }
  if (t.outcomeUnknown) {
    return {
      lead: 'MAY have happened',
      note: 'the app lost contact before it heard back, so nobody knows yet',
    };
  }
  if (t.outcome === 'pending' || (t.outcome === 'committed' && receipt === undefined)) {
    return {
      lead: 'not yet known',
      note: 'the app has not reported back yet',
    };
  }
  // The app's OWN check said no. It reads over the record's outcome because
  // it can disagree with it: a commit backed by a real state report STANDS
  // while the settlement refuses, and without this the facts block would say
  // 'DID happen' about an action the app itself had just denied.
  if (receipt?.verifyHeld === false) {
    return {
      lead: 'did NOT happen',
      note: "the app's own verify contract did not hold afterwards",
    };
  }
  if (t.outcome === 'rejected')
    return { lead: 'did NOT happen', note: 'the app refused it' };
  if (t.outcome === 'rolled-back')
    return { lead: 'did NOT happen', note: 'it was rolled back' };
  if (t.outcome === 'superseded') {
    return {
      lead: 'ran, but the outcome was never observed',
      note: 'tracking of it stopped (superseded)',
    };
  }
  if (t.effectVerified === true)
    return {
      lead: 'DID happen',
      note: 'committed; declared effect observed',
    };
  if (t.effectVerified === false) {
    return {
      lead: 'ran, but the declared effect was NOT observed',
      note: 'committed',
    };
  }
  return {
    lead: 'ran, but the effect was unobservable',
    note: 'committed; nothing reported an effect to check it against',
  };
}
