/**
 * The one way from the other folders of this library into a session. An app has no way in: both names are symbols, and
 * no door of the package hands them out. So nothing that an app calls its own can get in the way either.
 *
 * `INSIDE` only looks. `VIA_LIST` marks a press that an action list brings, and says what the list knows of it.
 */
import type { CommitBundle } from 'foottrace';
import type { FireOptions, FireSettlement, NavigationGraphSpec, Principal, TransitionRecord } from '../atom/types.js';
import type { Renewals } from '../registry/renewals.js';

export const INSIDE: unique symbol = Symbol('hcifootprint: inside');
export const VIA_LIST: unique symbol = Symbol('hcifootprint: through an action list');

export interface Inside {
  /** The merged map: what was authored, and what a mounted part has declared. It is another object after each change. */
  spec(): NavigationGraphSpec;
  /** When something was last put on the page anew. A button that was is another one, though the map says the same of it. */
  readonly renewals: Pick<Renewals, 'count' | 'lastOf'>;
  /** As they stand now, and not copied. */
  rows(): readonly Readonly<TransitionRecord>[];
  /** How a press came to rest. `undefined`: it has not, as far as the session knows. */
  atRest(rowId: string): FireSettlement | undefined;
  /** Whether its function is still at work. It can report then, also when the session has closed the press by a guess. */
  isRunning(rowId: string): boolean;
  commitCount(): number;
  commits(): readonly CommitBundle[];
  /** The state as the log would write it: what is hidden there stands covered. */
  state(): Record<string, unknown>;
  /** An input as a row writes it. */
  covered(payload: unknown): unknown;
  /** Tells the app that something broke, and words the error, whatever was thrown. */
  broke(what: string, error: unknown): void;
  /** An input as its function would get it: the app's checker can write into it. It is a copy. `undefined`: it does not fit. */
  tidied(actionId: string, payload: unknown): { readonly payload: unknown } | undefined;
  /** Whether it is on a node with rows, so that a press has to name one. */
  hasRows(actionId: string): boolean;
  /** What the tree says against it, in the words of `fire()`: what is in front of it, or that it is not to be seen. */
  heldByTree(actionId: string): object | undefined;
  /** The same for a button that is off, with the condition that does not hold where the app has named one. */
  isOff(actionId: string, by: Principal): object | undefined;
  /** Whether the session enforces that somebody else has to do it. */
  isClosedTo(actionId: string, by: Principal): boolean;
  /** Whether something of the app would run for an agent by now, in one row at least. */
  couldRun(actionId: string): boolean;
  /** Whether the app wants the yes of a person before an agent does it. */
  wantsYes(actionId: string): boolean;
}

/** What only a list can say of a press. */
export interface ViaList {
  /** A person has said yes to it there, and its input is what `tidied` has given. So it is not checked again. */
  readonly isApproved: boolean;
  /** Is called with the row as soon as it is written, before anybody hears of it. */
  wrote(row: Readonly<TransitionRecord>): void;
}
export type FireViaList = FireOptions & { readonly [VIA_LIST]: ViaList };
export const viaList = (options: FireOptions): ViaList | undefined => (options as Partial<FireViaList>)[VIA_LIST];

export const insideOf = (session: { [INSIDE](): Inside }): Inside => session[INSIDE]();
