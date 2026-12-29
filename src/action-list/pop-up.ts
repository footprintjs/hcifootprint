/**
 * A pop-up can open in the middle of a press and wait for somebody. One job: the agent that pressed hears of it then. It
 * would wait for ever otherwise, as the press can only go on with its next one.
 */
import type { FireResult, FireSettlement, TransitionRecord } from '../atom/types.js';
import type { Inside } from '../traverse/inside.js';
import type { InteractionSession } from '../traverse/nav-session.js';

/** The press goes on. How it ends is said later, on the same step. */
export interface GoesOn {
  readonly goesOn: Readonly<TransitionRecord>;
}

export async function endOrPopUp(
  session: Pick<InteractionSession, 'on'>,
  inside: Pick<Inside, 'popUps' | 'atRest'>,
  { transition, whenSettled }: Extract<FireResult, { ok: true }>,
): Promise<FireSettlement | GoesOn> {
  let shown = inside.popUps();
  let stop!: () => void;
  const opens = new Promise<void>((resolve) => {
    stop = session.on('structure', () => {
      const now = inside.popUps();
      if (now.some((each) => !shown.includes(each))) resolve();
      shown = now; // one that closes and comes back asks something new
    });
  });
  const end = await Promise.race([whenSettled, opens]).finally(stop);
  // A button that only opens something is through in the same moment. Then that is the answer.
  return end ?? inside.atRest(transition.id) ?? { goesOn: transition };
}
