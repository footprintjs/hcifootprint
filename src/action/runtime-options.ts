/**
 * runtime-options — what an app may hand `createActionRuntime()`, and the ports
 * those options carry. Types only; the runtime reads each option once.
 */
import type { ActionSession } from '../traverse/joined-actions.js';
import type { KindCatalog } from './kinds.js';
import type { ActionBindingRef, ActionDefinitionRef } from './types.js';

/** How the framework-neutral runtime treats enforceable authored clauses. */
export type ActionContractActivation = 'require-active' | 'disclosure';

/** Context handed to an application-owned synchronous schema validator. */
export interface ActionInputSchemaContext<Id extends string = string> {
  readonly definition: ActionDefinitionRef<Id>;
  readonly binding: ActionBindingRef<Id>;
  /** `'evidence'` (2.6.0): the value is a verified settlement's evidence,
   *  checked against its governed kind's catalog schema. */
  readonly source: 'bound' | 'caller' | 'evidence';
}

/** Result returned by an application-owned input-schema adapter. */
export type ActionInputSchemaResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly issues: unknown };

/**
 * Synchronous enforcement port for declaration formats without their own
 * `.safeParse`/`.parse` method, such as JSON Schema plus an Ajv instance.
 */
export interface ActionInputSchemaAdapter {
  supports(schema: unknown): boolean;
  validate(
    schema: unknown,
    input: unknown,
    context: ActionInputSchemaContext,
  ): ActionInputSchemaResult;
}

/**
 * How much settled history the runtime keeps. `keep` counts FULLY settled
 * transitions (both rails terminal); past it the oldest are released, the
 * way `forgetTransition` would. A pending row is never counted and never
 * released.
 */
export interface ActionHistoryPolicy {
  readonly keep: number;
}

export interface ActionRuntimeOptions {
  /**
   * `require-active` (default) rejects clauses this small runtime cannot
   * enforce. Self-validating and adapter-supported input schemas are enforced;
   * unsupported formats are rejected in strict mode or disclosure-only when
   * `disclosure` is selected explicitly.
   */
  readonly contractActivation?: ActionContractActivation;
  /** Optional validator for schema formats that are otherwise disclosure-only. */
  readonly inputSchemaAdapter?: ActionInputSchemaAdapter;
  /**
   * The kind vocabulary this runtime is governed by — `declareKinds()` builds
   * the default; any object with synchronous `has()`/`describe()` serves.
   * Unmounted is a CHOICE the runtime keeps visible: declarations are then
   * accepted and reported ungoverned by `kindGovernance()`, never silently
   * unchecked. A mounted catalog must be immutable — answers are memoized.
   */
  readonly kinds?: KindCatalog;
  /** Bound the settled history. Absent: every transition is kept until
   *  `forgetTransition` releases it (the pre-2.6 behaviour). */
  readonly history?: ActionHistoryPolicy;
  /**
   * Join every connection to this session, so one press is one act in both
   * records. A person's press is filed on the session as it happens, with how it
   * ended; an agent acts through the session, which runs the live control.
   *
   * Pass the session `createSession()` returned. Each definition's id must be the
   * map's own action id and each `node` a place the map offers it — anything else
   * is refused at `connectAction()`. Absent: the runtime keeps its own record and
   * no session hears about it.
   */
  readonly session?: ActionSession;
}
