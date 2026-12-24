/**
 * session-seat — a connection's place in the session its runtime is joined to.
 *
 * The binding side of `createActionRuntime({ session })`, and only that: it
 * describes one live control to the session, reports a run the control saw, and
 * says why an agent has no door here. What a press means, and which copy a call
 * gets, are the session's to decide (traverse/joined-actions.ts).
 * @internal
 */
import type { Principal } from '../atom/types.js';
import type { ActionHandler } from '../registry/registry.js';
import type {
  ActionSession,
  AdmittedAct,
  JoinedCopy,
  JoinedSeat,
  OwnInput,
  ReportedAct,
} from '../traverse/joined-actions.js';
import { readBusy, readEnabled } from './binding-facts.js';
import { isThenable } from './input-validation.js';
import { verdictForPrincipal } from './principals.js';
import { COVERAGE_RANK } from './stored.js';
import type { AttachedFacts, MutableBindingFacts } from './stored.js';
import type { ActionBindingRef, ActionDefinitionRecord, DefinedAction } from './types.js';

/** The `session` option, checked where it is given. */
export function readSession(session: unknown): ActionSession | undefined {
  if (session === undefined) return undefined;
  if (typeof (session as Partial<ActionSession> | null)?.joinAction !== 'function') {
    throw new TypeError(
      'hcifootprint: createActionRuntime() session must be a session made by buildNavigationGraph(...).createSession().',
    );
  }
  return session as ActionSession;
}

/** An agent acts through the session, where repeats, guards and approvals are checked. */
export function assertNotAgent(
  session: ActionSession | undefined,
  principal: Principal | undefined,
  door: string,
): void {
  if (session === undefined || principal !== 'agent') return;
  throw new Error(
    `hcifootprint: ${door} 'agent' is closed on a runtime joined to a session. An agent acts through the ` +
      `session — session.fire(), or do_action from serveToAgent(session) — and the session runs this live control.`,
  );
}

/** What the connection knows about its own control, read when asked and never kept. */
export interface SeatedControl {
  readonly binding: ActionBindingRef;
  readonly definition: DefinedAction;
  readonly record: ActionDefinitionRecord;
  readonly base: MutableBindingFacts<unknown>;
  readonly attached: () => AttachedFacts | undefined;
  readonly report: (error: unknown) => void;
  readonly perform: (act: AdmittedAct) => Promise<unknown>;
}

export function joinedCopy(control: SeatedControl): JoinedCopy {
  const { binding, definition, record, base, attached, report, perform } = control;
  const { invocation } = record.contract;
  /** App code answers; a reader that throws is reported and answers `fallback`. */
  const ask = <Answer>(read: () => Answer, fallback: Answer): Answer => {
    try {
      return read();
    } catch (error) {
      report(error);
      return fallback;
    }
  };
  return {
    actionId: binding.definition.definitionId,
    node: binding.node,
    ...(binding.instance === undefined ? {} : { instance: binding.instance }),
    definition: definition as ActionHandler,
    takesNothing: invocation === 'inputless',
    performable: () =>
      invocation !== 'host' &&
      COVERAGE_RANK[attached()?.coverage ?? base.coverage] >= COVERAGE_RANK.executable,
    // A control that cannot say whether it is on is not offered as on.
    enabled: () => ask<boolean | undefined>(() => readEnabled({ binding, readEnabled: base.enabled }), false),
    busy: () => ask<string | undefined>(() => readBusy({ binding, readBusy: base.busy }), undefined),
    ownInput: () => {
      if (base.input === undefined) return { kind: 'caller' };
      const read = base.input;
      return ask<OwnInput>(() => ({ kind: 'own', value: read() }), { kind: 'unreadable' });
    },
    allows: (principal) => verdictForPrincipal(record.contract, principal),
    perform,
  };
}

/** The same function, run as an act the session files. `filed` hears the row's id before it runs. */
export function reportedRun(
  seat: JoinedSeat,
  handler: ActionHandler,
  act: Pick<ReportedAct, 'principal' | 'input' | 'filed'>,
): ActionHandler {
  return ((...args: unknown[]) =>
    seat.report({
      ...act,
      run: () => {
        const returned: unknown = Reflect.apply(handler, undefined, args);
        // Two records will wait on this result. A lazy one starts its work each
        // time it is awaited, so both are handed the same started promise.
        return isThenable(returned) && !(returned instanceof Promise) ? Promise.resolve(returned) : returned;
      },
    })) as ActionHandler;
}
