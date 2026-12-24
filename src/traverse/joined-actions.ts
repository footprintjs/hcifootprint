/**
 * JOINED ACTIONS — the live copies of a control this session can run, and the one
 * place that chooses between them.
 *
 * A binding is one live copy of an action: a toolbar button, the same button in
 * a menu. A session's own registration door keeps ONE handler per action, so it
 * can only ever know the newest copy. This list keeps them all, which is what
 * lets one close without taking the others with it.
 *
 * NEVER GUESS BETWEEN COPIES. Copies of one action share one function (the
 * session refuses a second definition), so the work they do can differ only by
 * the input each brings. `choose` reads that input and compares it with the
 * approval gate's own renderer: provably the same means interchangeable, and
 * anything else is refused in words the caller can act on.
 *
 * No graph, no ledger and no clock here: the session hands in what a choice needs.
 */
import type { FireOptions, FireResult, Principal } from '../atom/types.js';
import type { ActionHandler } from '../registry/registry.js';
import type { MapNode } from '../tree/types.js';
import type { PrincipalVerdict } from './principal-policy.js';
import { instanceKey } from './instances.js';
import { sameInput } from './same-input.js';

/** What a copy brings to the call itself, read at the moment it is asked. */
export type OwnInput =
  | { readonly kind: 'caller' }
  | { readonly kind: 'own'; readonly value: unknown }
  | { readonly kind: 'unreadable' };

/** One live copy of a control, as its binding describes it. */
export interface JoinedCopy {
  readonly actionId: string;
  readonly node: string;
  readonly instance?: string;
  /** The app's one function for this action. Every copy of it carries the same one. */
  readonly definition: ActionHandler;
  /** The card its definition was made from. The map has to list this very one. */
  readonly card: object;
  /** False for a control only its own listener can run: recorded, never called. */
  performable(): boolean;
  enabled(): boolean | undefined;
  busy(): string | undefined;
  ownInput(): OwnInput;
  /** The definition's own word on who may invoke it. */
  allows(principal: Principal): PrincipalVerdict;
  /** Run this exact copy for a fire the session has already admitted. */
  perform(act: AdmittedAct): Promise<unknown>;
}

/** A fire the session admitted, on its way to the copy that will run it. */
export interface AdmittedAct {
  readonly principal: Principal;
  readonly payload: unknown;
  /** The session row this act is filed under. */
  readonly transitionId: string;
}

/** What an act runs with. `known: false` where a control cannot say what its listener is using. */
export type ActInput = { readonly known: true; readonly value: unknown } | { readonly known: false };

/** An act that is happening now, reported by the control that saw it. */
export interface ReportedAct {
  readonly principal: Principal;
  readonly input: ActInput;
  /** The app's own function. It runs whether or not the session files the act. */
  run(): unknown;
  /** Told the session row, once there is one. */
  filed(transitionId: string): void;
}

/** One copy's place in a session, held for as long as it is on screen. */
export interface JoinedSeat {
  /**
   * Who is acting while this session runs an act: whoever asked for that act. A
   * control its function presses was pressed by them, not by the person the
   * control's own listener speaks for. Nothing outside a run.
   */
  actor(): Principal | undefined;
  /** File an act around `run`, and hand back exactly what `run` returned. */
  report(act: ReportedAct): unknown;
  /** The copy's enabled, busy or coverage facts may have changed. */
  refresh(): void;
  leave(): void;
}

/** What a runtime needs from the session it is joined to. */
export interface ActionSession {
  joinAction(copy: JoinedCopy): JoinedSeat;
  /** Which limits this session really enforces, where that depends on how it was made or on the schema. */
  enforces(): EnforcedLimits;
}

export interface EnforcedLimits {
  /** An action that declares `requiresHumanApproval` waits for a recorded one. */
  readonly declaredApproval: boolean;
  /** What a plain JSON Schema limits and this session would let past, in words for a developer. */
  uncheckedInput(schema: unknown): readonly string[];
}

/** How one row of live copies shows up in the session's registry. */
export interface JoinedRowPort {
  /** Is this copy the one the person's page offers? An action on several pages has copies on each. */
  here(copy: JoinedCopy): boolean;
  bind(key: string, definition: ActionHandler): () => void;
  publish(key: string, enabled: boolean, busy: string | undefined): void;
  warn(message: string): void;
}

/** What a fire carries once a copy has been chosen for it. */
export interface ChosenCopy {
  readonly copy: JoinedCopy;
  /** The input came from the control, so the record must not repeat it. */
  readonly ownInput: boolean;
}

const CHOSEN = Symbol('hcifootprint.chosen-copy');
type ChosenFire = FireOptions & { readonly [CHOSEN]?: ChosenCopy };

/** The copy a fire was admitted for. It rides the options, so it cannot outlive the call. */
export function chosenCopy(opts: FireOptions): ChosenCopy | undefined {
  return (opts as ChosenFire)[CHOSEN];
}

/** A refusal the chooser can make, in words the fire doors already use. */
export type JoinedRefusal = Extract<
  FireResult,
  { reason: 'PAYLOAD_INVALID' | 'TOOL_DISABLED' | 'PRINCIPAL_NOT_ALLOWED' | 'INSTANCE_UNKNOWN' }
>;

/** Told apart from a name that once was: only what is on screen now is known here. */
const NOBODY_BY_THAT_NAME: JoinedRefusal = Object.freeze({
  ok: false,
  reason: 'INSTANCE_UNKNOWN',
  instances: [],
  instancesTotal: 0,
  verdict: 'unsupported',
});

/** One copy that can take this call, and the input it would run with. */
interface Taker {
  readonly copy: JoinedCopy;
  readonly payload: unknown;
  readonly own: boolean;
}

interface Row {
  readonly actionId: string;
  readonly copies: Set<JoinedCopy>;
  unbind: (() => void) | undefined;
}

export class JoinedActions {
  readonly #rows = new Map<string, Row>();
  readonly #port: JoinedRowPort;

  constructor(port: JoinedRowPort) {
    this.#port = port;
  }

  /** The definition already serving this action here, if any copy of it is live. */
  definitionOf(actionId: string): ActionHandler | undefined {
    return this.#anyCopyOf(actionId)?.definition;
  }

  /** The names an action's runnable copies answer to, in the order they arrived. */
  namesOf(actionId: string): string[] {
    const names = this.#runnable(actionId).map(nameOf);
    return [...new Set(names.filter((name) => name !== undefined))];
  }

  /** Is this registry key served by live copies rather than by a registered handler? */
  holds(key: string): boolean {
    return this.#rows.has(key);
  }

  /** Seat a copy in its row. The seat keeps the row current for as long as the copy is on screen. */
  add(key: string, copy: JoinedCopy): Pick<JoinedSeat, 'refresh' | 'leave'> {
    const { actionId } = copy;
    const row = this.#rows.get(key) ?? { actionId, copies: new Set<JoinedCopy>(), unbind: undefined };
    this.#rows.set(key, row);
    row.copies.add(copy);
    this.#publish(key, row);
    const names = [...row.copies].map(nameOf);
    if (names.includes(undefined) && names.some((name) => name !== undefined)) {
      this.#port.warn(
        `hcifootprint: '${actionId}' has a live control with no instance beside ` +
          `named ones. A caller picks one by name, so nobody can call the one without. Give each an instance.`,
      );
    }
    return {
      refresh: () => this.#publish(key, row),
      leave: () => {
        row.copies.delete(copy);
        this.#publish(key, row);
        if (row.copies.size === 0) this.#rows.delete(key);
      },
    };
  }

  /** The page changed, and with it which copies an action offered on several pages means. */
  moved(): void {
    for (const [key, row] of this.#rows) this.#publish(key, row);
  }

  /** What the live copies say now: on the row while one can be run, off it when none can. */
  #publish(key: string, row: Row): void {
    const live = this.#runnableIn(row);
    if (live.length === 0) {
      row.unbind?.();
      row.unbind = undefined;
      return;
    }
    row.unbind ??= this.#port.bind(key, live[0].definition);
    this.#port.publish(
      key,
      live.some((copy) => copy.enabled() !== false),
      live.map((copy) => copy.busy()).find((label) => label !== undefined),
    );
  }

  /**
   * The options this fire should go on with, or why it cannot. `undefined` when
   * no copy joined here answers to it, which leaves the question to the
   * session's other doors.
   */
  choose(actionId: string, opts: FireOptions, principal: Principal): FireOptions | JoinedRefusal | undefined {
    // The row says what was last published; a call is judged on what is true now.
    for (const [key, row] of this.#rowsOf(actionId)) this.#publish(key, row);
    // The session has already refused a missing or unknown name where copies
    // have names. Where none has, a name points at nothing.
    const anyNamed = this.namesOf(actionId).length > 0;
    const named = this.#runnable(actionId).filter((copy) => !anyNamed || nameOf(copy) === opts.instance);
    if (named.length === 0) return undefined;
    if (!anyNamed && opts.instance !== undefined) return NOBODY_BY_THAT_NAME;
    // One definition per action here, so its first copy speaks for all of them.
    const verdict = named[0].allows(principal);
    if (!verdict.ok) return { ...verdict, affordanceId: actionId };
    const on = named.filter((copy) => copy.enabled() !== false);
    if (on.length === 0) return { ok: false, reason: 'TOOL_DISABLED', affordanceId: actionId };

    const takers: Taker[] = [];
    let issues = '';
    for (const copy of on) {
      const taken = take(copy, opts.payload);
      if (typeof taken === 'string') issues ||= taken;
      else takers.push(taken);
    }
    // A caller who sent nothing has pointed at no copy, so one that cannot say
    // what it would do leaves the question open even beside one that can.
    if (takers.length === 0 || (opts.payload === undefined && issues !== '')) return invalid(issues);
    const newest = takers[takers.length - 1];
    if (takers.some((other) => !provablySame(other.payload, newest.payload))) {
      return invalid(
        `${String(takers.length)} live controls answer to '${actionId}', and they are not known to send the ` +
          `same input, so this session cannot tell which one you mean. Send the input of the one you mean. ` +
          `(For the app: connect each with its own instance, and a caller can name it.)`,
      );
    }
    const chosen: ChosenCopy = { copy: newest.copy, ownInput: newest.own };
    return { ...opts, payload: newest.payload, [CHOSEN]: chosen } as ChosenFire;
  }

  /** The rows of one action: one, or one per list row. */
  #rowsOf(actionId: string): Array<[string, Row]> {
    return [...this.#rows].filter(([, row]) => row.actionId === actionId);
  }

  /** Copies of one action share one definition, so any of them speaks for it. Asked at every connect. */
  #anyCopyOf(actionId: string): JoinedCopy | undefined {
    for (const row of this.#rows.values()) {
      if (row.actionId === actionId) for (const copy of row.copies) return copy;
    }
    return undefined;
  }

  #runnable(actionId: string): JoinedCopy[] {
    return this.#rowsOf(actionId).flatMap(([, row]) => this.#runnableIn(row));
  }

  #runnableIn(row: Row): JoinedCopy[] {
    return [...row.copies].filter((copy) => copy.performable() && this.#port.here(copy));
  }
}

/** What the session's map says about the action a copy wants to join. */
export interface JoinSite {
  readonly nodes: Readonly<Record<string, Pick<MapNode, 'repeats'>>>;
  readonly actions: Readonly<Record<string, unknown>>;
  /** The cards the map lists, by action. */
  readonly cards: Readonly<Record<string, object>>;
  /** Every node that offers this action. */
  readonly places: readonly string[];
  /** The definition already serving it here. */
  readonly serving: ActionHandler | undefined;
  /** A handler registered another way already runs it. */
  readonly handled: boolean;
}

/**
 * Why this copy cannot join, in words that fix it — or nothing. Asked at connect,
 * where the developer is looking: a control that joined under a name the map does
 * not have would work for a person and be missing from the agent's record.
 */
export function joinFault(copy: JoinedCopy, site: JoinSite): string | undefined {
  const { node, instance, actionId } = copy;
  if (site.nodes[node] === undefined) {
    return `connectAction() names unknown node '${node}'. The session's map has: ${Object.keys(site.nodes).join(', ')}.`;
  }
  if (!Object.hasOwn(site.actions, actionId)) {
    return (
      `the session's map has no action '${actionId}'. List its card on the map, under cards: of the place that ` +
      `offers it. The map has: ${Object.keys(site.actions).join(', ')}. ` +
      `A control that is not on the map belongs on a runtime made without a session.`
    );
  }
  if (site.cards[actionId] === undefined) {
    return (
      `the map describes '${actionId}' in place, under actions:, and this button brings a card for it. That is two ` +
      `descriptions of one action. List the card on the map instead, under cards:, and remove the other.`
    );
  }
  if (site.cards[actionId] !== copy.card) {
    return (
      `the map lists another card named '${actionId}'. Two cards under one name could say different things. ` +
      `Make the card once with actionCard(), and use that one on the map and in defineAction().`
    );
  }
  if (!site.places.includes(node)) {
    return `'${node}' does not offer '${actionId}'. Connect it where the map offers it: ${site.places.join(', ')}.`;
  }
  if (site.nodes[node].repeats === true && instance === undefined) {
    return `'${node}' is a list row, so a connection there needs an instance: which row this '${actionId}' belongs to.`;
  }
  if (site.handled) return handledTwice(actionId);
  if (site.serving !== undefined && site.serving !== copy.definition) {
    return (
      `'${actionId}' is already connected here through another definition, and two functions under one name ` +
      `could do different work. Share one defineAction() result.`
    );
  }
  return undefined;
}

/** The name a copy is served and called by — cleaned the one way a list row's key is. */
function nameOf(copy: JoinedCopy): string | undefined {
  return copy.instance === undefined ? undefined : instanceKey(copy.instance);
}

/** What this copy would run with, or why it cannot take the call. No value is ever quoted back. */
function take(copy: JoinedCopy, sent: unknown): Taker | string {
  const own = copy.ownInput();
  switch (own.kind) {
    case 'caller':
      return { copy, payload: sent, own: false };
    case 'unreadable':
      return 'This control brings its own input, and it could not be read just now.';
    case 'own':
      if (sent === undefined) return { copy, payload: own.value, own: true };
      return provablySame(own.value, sent)
        ? { copy, payload: own.value, own: false }
        : 'This control brings its own input, and the input you sent is not known to match it. Send none to use it as it is.';
  }
}

/** One value is itself, however large; two values are compared the way an approval compares them. */
function provablySame(a: unknown, b: unknown): boolean {
  return Object.is(a, b) || sameInput(a, b) === 'same';
}

/** Could a control pressed by its own run be that same act? Not once the inputs are known to differ. */
export function sameAct(running: ActInput, pressed: ActInput): boolean {
  return !running.known || !pressed.known || provablySame(running.value, pressed.value);
}

/**
 * A schema's complaint may quote the value it refused. When that value came from
 * the control and not from the caller, the caller is told whose input it was and
 * nothing about what was in it.
 */
export function withoutOwnInput(opts: FireOptions, result: FireResult): FireResult {
  if (result.ok || result.reason !== 'PAYLOAD_INVALID' || chosenCopy(opts)?.ownInput !== true) return result;
  return invalid("This control brings its own input, and the action's declared input does not accept it as it is now.");
}

/** Two owners for one action, in words that say which to keep. */
export function handledTwice(key: string): string {
  return (
    `'${key}' has both a registered handler and a connected control on this session's runtime. ` +
    `One action has one function here: keep the connection and remove the handler, or connect it on a ` +
    `runtime made without a session.`
  );
}

function invalid(issues: string): JoinedRefusal {
  return { ok: false, reason: 'PAYLOAD_INVALID', issues };
}
