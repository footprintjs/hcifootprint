/**
 * The next step of a signup. One job: find it in what the app has said.
 *
 * Only two things are written down here: that a signup is the journey `signup` of this app, and which button verifies the
 * email that has to come before. The steps, their order, what each one takes and which button leads to its page: all of
 * that the app tells. Change the journey, and this walks the new one.
 */
import type { Answer, Look } from 'foottrailjs';

import { JOURNEYS_LOOKUP, type JourneyToRead } from '../../app/one-list.js';
import { inputFor } from './input.js';
import { ask, look, type Move } from './move.js';
import { allDone, notDone, noWayTo, tellMe } from './sentences.js';
import { lastWordOn, type Talk } from './talk.js';

const JOURNEY = 'signup';
const VERIFY = 'welcome.verify-email';

export function nextOfSignup(talk: Talk): Move {
  const { words, exchanges } = talk;
  const [here, journeys] = exchanges.map(({ answer }) => answer);
  if (!here) return look('Let me look at what can be done here.');
  const { emailVerified, signedUp } = (here as Look).state;
  if (signedUp === true) return { say: 'There is an account already, so I have done nothing.' };
  if (!journeys) return look('The app knows the steps of a signup, so I ask for them.', { about: JOURNEYS_LOOKUP, input: {} });

  const last = exchanges.at(-1);
  if (last && !isDone(last.answer)) return { say: notDone(last) };

  const done = exchanges.filter(({ answer }) => isDone(answer)).map(({ action }) => action);
  const steps = [...(emailVerified === true ? [] : [VERIFY]), ...stepsIn(journeys)];
  const next = steps.find((step) => !done.includes(step));
  if (next === undefined) return { say: allDone(exchanges) };

  const { offer, why } = lastWordOn(next, talk);
  if (!offer) {
    const { goBy } = Object(why?.[0]) as { goBy?: string };
    const leadsOn = goBy !== undefined && !done.includes(goBy);
    return leadsOn ? ask(`${next} stands on another page, and ${goBy} leads there.`, goBy) : { say: noWayTo(next, why) };
  }
  const { input, missing } = inputFor(offer.takes, words);
  return missing.length > 0 ? { say: tellMe(missing) } : ask(offer.does, next, input);
}

const isDone = (answer: Answer): boolean => 'ended' in answer && answer.ended === 'done';

function stepsIn(answer: Answer): readonly string[] {
  const journeys = ('say' in answer ? answer.say : []) as readonly JourneyToRead[];
  return journeys.find(({ journey }) => journey === JOURNEY)?.steps ?? [];
}
