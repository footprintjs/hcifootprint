/** What this folder needs of the list, and what a press gives back. All other shapes are FootTrail's own: `Action`, `Step`, `Told`. */
import type { Action, Actions } from 'foottrailjs';
import type { FireResult, FireSettlement } from '../atom/types.js';
import type { GoesOn } from './pop-up.js';

/** A part of FootTrail's list, so a page can put rules of its own in front: `{ ...list, add }`. */
export type ActionListPort = Pick<Actions, 'begin' | 'listen'> & {
  add(name: string, action: Action): { remove(): void };
};

/** The session's refusal, how the press came to rest, or that it goes on behind a pop-up. */
export type PressAnswer = Extract<FireResult, { ok: false }> | FireSettlement | GoesOn;
