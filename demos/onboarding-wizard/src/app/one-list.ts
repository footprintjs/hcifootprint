/**
 * THE ONE LIST: what can be done in the wizard, and what has happened there, for the person and an agent alike.
 *
 * The session puts its actions on it. The app puts its journeys beside them, as something to look up: a page says what
 * can be done, and a journey says in which order. An agent gets two tools for all of that (agent/assistant.ts).
 */
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from 'hcifootprint/action-list';

import type { OnboardingSession } from './graph.js';

/** Its name on the list. */
export const JOURNEYS_LOOKUP = 'app.journeys';

/** A journey, as an agent reads it. */
export interface JourneyToRead {
  readonly journey: string;
  readonly does: string;
  /** What has to be true before it can begin. */
  readonly before: readonly string[];
  /** Its actions, in their order. */
  readonly steps: readonly string[];
}

/** Something that an agent wanted and did not get. What a person does not get stands in the session's `gaps()`. */
export interface Refusal {
  readonly action: string;
  /** The list's own word for it, such as 'not now' or 'does not fit'. */
  readonly refused: string;
  readonly why: readonly unknown[];
  /** The gesture that the page has declared for this action, when there is one. */
  readonly gesture?: string;
}

/** With these the agent goes on: a person is asked, or it looks once more. */
const GOES_ON = ['needs a yes', 'gone on'];

export type OneList = ReturnType<typeof openOneList>;

export function openOneList(session: OnboardingSession) {
  const trail = createTrail();
  const list = createActions(trail);
  joinActionList(session, list);

  list.add(JOURNEYS_LOOKUP, {
    does: 'Says which journeys this app knows, with the steps of each in their order, and what has to be true before.',
    looks: (): JourneyToRead[] =>
      session.availableJourneys().journeys.map(({ id, description, evidence, steps }) => ({
        journey: id,
        does: description,
        before: evidence.map(({ key, op, threshold }) => `${key} ${op} ${String(threshold)}`),
        steps,
      })),
  });

  const refusals: Refusal[] = [];
  trail.subscribe((event) => {
    if (event.type !== 'refused' || GOES_ON.includes(event.refused)) return;
    const { action, refused, why } = event;
    const gesture = session.available().edges.find(({ affordanceId }) => affordanceId === action)?.binding?.kind;
    refusals.push({ action, refused, why, ...(gesture && { gesture }) });
  });

  return { trail, list, refusals: refusals as readonly Refusal[] };
}
