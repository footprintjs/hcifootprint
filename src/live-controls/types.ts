/** What an app may say to this folder, and what the folder knows of one control. */
import type { LiveControl } from '../action/inside.js';
import type { ActionBindingRef, ActionTransitionSnapshot } from '../action/types.js';

export interface LiveControlsOptions {
  /**
   * What stands under a key now, for this control: `undefined` when there is nothing. Give plain data, so a `Set` as a list.
   * The runtime holds no state. So without this, the list knows only that a press has changed something, and not what stands
   * there now. What the app changes by itself, it does not notice then.
   */
  readonly valueFor?: (key: string, binding: ActionBindingRef) => unknown;
  /** The name in the state for such a key. Without it, or for `undefined`, it begins with the instance, or with the node where
   * there is none: `orders.table.sort`. What several places share, such as a theme, needs one name for all of them. */
  readonly stateName?: (key: string, binding: ActionBindingRef) => string | undefined;
  /** The name of the action for this control. Without it, or for `undefined`: `table.sort[orders]`, with the same place. */
  readonly actionName?: (binding: ActionBindingRef) => string | undefined;
  /** What of an input may be written down. Without it: nothing, as the runtime does not write it down either. It must not
   * change the input, as a person's press sends that very object: to leave something out, give back a new one. */
  readonly noted?: (input: unknown, binding: ActionBindingRef) => unknown;
  /** Hears of what goes wrong beside the work of the app, such as a `valueFor` that breaks. Without it: the console. */
  readonly onFault?: (fault: unknown) => void;
}

/** One control, as the list knows it. */
export interface Control extends Pick<LiveControl, 'binding' | 'contract'> {
  readonly name: string;
  /** The names in the state that it uses, and those that it changes. Missing: the app has not said it. */
  readonly reads?: readonly string[];
  readonly writes?: readonly string[];
  /** For each of these names, the key that the app knows it by. */
  readonly keys: ReadonlyMap<string, string>;
}

/** How a press stands, in the runtime's own words. */
export type Row = Pick<ActionTransitionSnapshot, 'invocationStatus' | 'effectStatus' | 'error' | 'evidence' | 'reason' | 'authority'>;
