/**
 * The one way from the other folders of this library into a runtime. An app has no way in, as no door of the package hands
 * it out. One job: say what a part of this library can ask a runtime, and how it hears of a press.
 */
import type { Principal } from '../atom/types.js';
import type { ActionBindingRef, ActionInvocation, ActionOffer, ActionOfferRef, ActionRuntime, ReadonlyActionDefinitionContract } from './types.js';

/** A control that is connected now. */
export interface LiveControl {
  readonly binding: ActionBindingRef;
  readonly contract: ReadonlyActionDefinitionContract;
  /** What stands in it, where it brings its own input. It is a function of the app, so it can break. */
  readonly input: (() => unknown) | undefined;
}

/** Why somebody cannot have a control now. */
export type NotOffered =
  /** The app keeps it for others. */
  | 'for others'
  /** Its `enabled` says no. */
  | 'off'
  /** Its coverage is too low, so the runtime cannot run it. */
  | 'not executable'
  /** Only its own listener can run it. */
  | 'host only'
  /** It takes something, and the app has not said what. */
  | 'not described'
  /** It has gone, or became another one while the app was asked about it. */
  | 'gone on';

export interface Press {
  readonly control: LiveControl;
  readonly by: Principal;
  /** The offer that was taken. When the control itself was pressed, there is none. */
  readonly offer: ActionOfferRef | undefined;
  /** What its function gets: one thing, or nothing. */
  readonly input: readonly unknown[];
}
/** What a press gives back, whatever it was. */
export type Made = ActionInvocation<unknown, string, any>;
/** Stands around a press. It calls `go` once, and hands on what that gives. */
export type Follower = <Answer extends Made>(press: Press, go: () => Answer) => Answer;

export interface RuntimeInside {
  /** The oldest first. The app is not asked for it. */
  controls(): readonly LiveControl[];
  /**
   * What somebody of this kind may invoke of it now, or why there is nothing. It breaks when the app does.
   *
   * It stands apart from what the app is offered, so the app's own offers count as if nobody had looked. What stands in the
   * control is not read for it, nor checked. The press does both, once, as a press of the control itself does.
   */
  offerFor(principal: Principal, binding: ActionBindingRef): ActionOffer | NotOffered;
  /** Breaks as a press with this input would, when it does not fit. */
  validate(binding: ActionBindingRef, input: unknown): void;
  /** From now on it stands around each press, whoever makes it. @returns The way out. */
  follow(follower: Follower): () => void;
}

/** Not a part of the runtime itself: a method with a symbol for its name keeps bundlers from leaving the class out. */
const doors = new WeakMap<ActionRuntime, RuntimeInside>();
export const openInside = (runtime: ActionRuntime, inside: RuntimeInside): void => void doors.set(runtime, inside);

export function insideOf(runtime: ActionRuntime): RuntimeInside {
  const inside = doors.get(runtime);
  if (!inside) throw new TypeError('hcifootprint: this needs the very runtime that createActionRuntime() has given.');
  return inside;
}

/** The last one that came stands outermost. */
export const goThrough = <Answer extends Made>(followers: Iterable<Follower>, press: Press, go: () => Answer): Answer =>
  [...followers].reduce((inner, follower) => () => follower(press, inner), go)();
