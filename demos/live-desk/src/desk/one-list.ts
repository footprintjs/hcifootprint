/**
 * THE ONE LIST: what can be done on the desk, and what has happened there, for the person and an agent alike.
 *
 * The session puts its actions on it. The trail beside it hears of each step, whoever has done it, and of all that an
 * agent has asked for in vain. An agent gets two tools for it, whatever the desk can do (agent/assistant.ts).
 */
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from 'hcifootprint/action-list';
import type { DeskSession } from './graph.js';

/** With these the agent goes on: a person is asked, or it looks once more. */
const GOES_ON = ['needs a yes', 'gone on'];

/**
 * Something that an agent wanted and did not get. Nobody but an agent asks through the list here. A person presses the
 * buttons of the page, and what they do not get stands in the session's `gaps()`.
 */
export interface Refusal {
  readonly action: string;
  /** The list's own word for it, such as 'not now' or 'does not fit'. */
  readonly refused: string;
  readonly why: readonly unknown[];
  /** The gesture that the desk has declared for this action, when it knows the action at all. */
  readonly gesture?: string;
}

export type OneList = ReturnType<typeof openOneList>;

export function openOneList(session: DeskSession) {
  const trail = createTrail();
  const list = createActions(trail);
  joinActionList(session, list);

  const refusals: Refusal[] = [];
  trail.subscribe((event) => {
    if (event.type !== 'refused' || GOES_ON.includes(event.refused)) return;
    const { action, refused, why } = event;
    const gesture = session.available().edges.find(({ affordanceId }) => affordanceId === action)?.binding?.kind;
    refusals.push({ action, refused, why, ...(gesture && { gesture }) });
  });

  return { trail, list, refusals: refusals as readonly Refusal[] };
}
