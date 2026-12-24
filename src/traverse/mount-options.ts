/**
 * MOUNT OPTIONS — what a component may say as it registers, and the handle it
 * gets back. Types only; `InteractionSession.registerActions` reads them.
 */
import type { ActionGroup } from "../atom/types.js";
import type { ActionHandler } from "../registry/registry.js";
import type { ActionDef } from "../tree/types.js";

/** An action declared at mount time. `does` is a registration-site source-code literal — still authored. */
export interface RegisteredActionDef extends ActionDef {
  handler?: ActionHandler;
}

export interface RegisterActionGroupOptions {
  /** Bind the app's EXISTING handlers (by reference) to actions declared on this node. */
  handlers?: Record<string, ActionHandler>;
  /** Declare new leaf actions here-and-now (the register-with-just-a-description path). */
  actions?: Record<string, RegisteredActionDef>;
  /** Instance key when registering one card of a repeats container ('o-123'). */
  instance?: string;
  /** Initial visibility signal (same wire as setVisible). */
  visible?: boolean;
  /** Initial disabled state per action (leaf name → enabled). Flip later via handle.setEnabled. */
  enabled?: Record<string, boolean>;
  /**
   * Which controls are ALREADY WORKING as this mounts, in your own words (leaf
   * name — or qualified id — → the label). The registration-time half of
   * {@link AvailableEdge.busy}, for a component that re-renders mid-flight and
   * knows it; flip it later through `handle.setBusy`.
   *
   * A label, never a flag: there is no boolean form, and a non-string is refused
   * with one warning rather than turned into a state this library made up. An action
   * absent from this map says NOTHING about that control — not "idle".
   */
  busy?: Record<string, string>;
  /**
   * What each control HOLDS right now (leaf name — or qualified id — → a reader
   * the served row calls at serve time). The registration-time half of
   * {@link AvailableEdge.holds}: the component already holds the draft in a
   * variable, so it hands over the way to read it and never a copy.
   *
   * Released with the group's handlers on `unregister()` — a reader that
   * outlived its component would answer with the last render's state, which is
   * exactly the stale value this surface exists to avoid.
   *
   * KEEP IT A READ. It runs once per served row, and rows are assembled on a hot
   * path (every refused fire builds one for its gap context), so return the
   * variable you already hold — never compute, fetch, or write in it. A reader
   * that throws costs the row its value and nothing else.
   */
  holds?: Record<string, () => unknown>;
}

/**
 * The handle returned by registerActions — the group's IDENTITY (see
 * ActionGroup). Hold it and call `unregister()` on unmount; `setEnabled(id, …)`
 * greys one action out.
 */
export interface ActionGroupHandle extends ActionGroup {
  /** Instance key, when this group registered one card of a repeats container. */
  readonly instance?: string;
}
