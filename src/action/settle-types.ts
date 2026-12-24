/**
 * settle-types — how an action's effect is declared and proven: what it changes
 * (from its card), and what its definition says about its own function.
 */
import type { Observability, VerifyContract } from '../atom/types.js';
import type { ActionEffectSettlementInput, ActionInvocationSettlement } from './types.js';

/** Ordered progress vocabulary for one transition. */
export interface ActionProgressDeclaration<
  Stages extends readonly string[] = readonly string[],
> {
  readonly stages: Stages;
  /** A started invocation that reports no stage closes with unmet integrity. */
  readonly required?: boolean;
}

/**
 * "A verified settlement's evidence is a value of this governed kind." The
 * proof of an effect that makes a NEW thing (a dataset, a receipt, a created
 * record) — distinct from the top-level `produces`, which is what the
 * handler RETURNS (the value a walk carries to the next step).
 */
export interface ActionEvidenceDeclaration {
  readonly kind: string;
}

/**
 * What `settle.onReturn` judges: the two arms of an invocation in which the
 * application handler RAN — it returned (`performed`) or threw/rejected
 * (`failed`). A preflight refusal never reaches it; the runtime settled that
 * effect `refused` itself.
 */
export type ActionReturnOutcome<Output = unknown, Id extends string = string> =
  Extract<
    ActionInvocationSettlement<Output, Id>,
    { readonly status: 'performed' | 'failed' }
  >;

/** @inline */
interface ActionSettleFields<
  Stages extends readonly string[] = readonly string[],
  Output = any,
> {
  readonly writes?: readonly string[];
  readonly reads?: readonly string[];
  readonly goTo?: string;
  readonly verify?: VerifyContract;
  readonly observability?: Observability;
  readonly progress?: ActionProgressDeclaration<Stages>;
  /** The effect is proven by a value of this governed kind — an
   *  evidence-bearing clause, kind-checked at connect, schema-checked at settle. */
  readonly evidence?: ActionEvidenceDeclaration;
  /**
   * The definition's AUTHORED verdict on its own return: what in the handler's
   * outcome counts as proof. Runs when the handler returns or fails; the
   * verdict goes through the one settle funnel (coverage gate, evidence gate,
   * the kind check, first terminal wins). `undefined` = the return proves
   * nothing, and the effect stays open for an observer or external report. A
   * synchronous return settles before `invoke()` returns. Synchronous; a
   * throw is instrumentation, routed to `onInvocationError`. Refused on
   * `'host'` actions — a host continuation runs the listener, not `mutate`.
   */
  onReturn?(
    outcome: ActionReturnOutcome<Output>,
  ): ActionEffectSettlementInput | undefined;
}

/** What a definition says about its own function. The rest of `settle` is on the card. */
export type ActionProof<
  Stages extends readonly string[] = readonly string[],
  Output = any,
> = Pick<ActionSettleFields<Stages, Output>, 'progress' | 'evidence' | 'onReturn'> &
  (
    | { readonly progress: ActionProgressDeclaration<Stages> }
    | { readonly evidence: ActionEvidenceDeclaration }
    | {
        onReturn(
          outcome: ActionReturnOutcome<Output>,
        ): ActionEffectSettlementInput | undefined;
      }
  );

/** Grouped effect, evidence, and progress declarations for one action. */
export type ActionSettleContract<
  Stages extends readonly string[] = readonly string[],
  Output = any,
> = ActionSettleFields<Stages, Output> &
  (
    | { readonly writes: readonly string[] }
    | { readonly reads: readonly string[] }
    | { readonly goTo: string }
    | { readonly verify: VerifyContract }
    | { readonly observability: Observability }
    | { readonly progress: ActionProgressDeclaration<Stages> }
    | { readonly evidence: ActionEvidenceDeclaration }
    | {
        onReturn(
          outcome: ActionReturnOutcome<Output>,
        ): ActionEffectSettlementInput | undefined;
      }
  );

/** @inline */
export type ActionSettleWithoutProgress = ActionSettleContract & {
  readonly progress?: never;
  readonly onReturn?: never;
};
