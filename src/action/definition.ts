/**
 * Callable action definitions: one card, one function.
 *
 * The card says everything true of the action. A definition gives it the app's
 * own function and says how that function proves it worked.
 *
 * The wrapper is deliberately a normal, non-async function. `Reflect.apply`
 * preserves the caller's `this`, arguments, exact return value, thenable
 * identity, and thrown value. The declaration lives under `Symbol.for`, so a
 * second installed copy of HCIFootprint recognises the same function without a
 * mutable side table or a package-local `instanceof` check.
 */
import { captureAuthoredRecord } from '../card/authored.js';
import { isActionCard } from '../card/card.js';
import type { ActionCard, ActionCardInput } from '../card/types.js';
import { GraphValidationError } from '../graph/guards.js';
import { contractOf, invocationOf } from './card-contract.js';
import { captureProof, refuseCardFacts, validateProof } from './proof.js';
import type {
  ActionDefinitionRecord,
  ActionInvocationMode,
  ActionLifecycle,
  DefinedAction,
} from './types.js';
import type { ActionProgressDeclaration, ActionProof } from './settle-types.js';

// v3 records carry their card. Cross-copy readers may share v3 records; they
// never reinterpret an earlier record, whose facts were its own, as one.
const ACTION_DEFINITION = Symbol.for('hcifootprint.action-definition.v3');
// Cross-copy recognition must not re-run application-owned validators. This
// frozen attestation says the record passed this brand version's authoring laws
// when it was created; like the public brand, it is a capability marker rather
// than a security boundary.
const ACTION_DEFINITION_VALIDATED = Symbol.for('hcifootprint.action-definition.validated.v3');

const OPTION_FIELDS = new Set(['mutate', 'invocation', 'settle']);
/** What earlier versions wrote here. Each is on the card now. */
const CARD_FACTS = new Set([
  'does',
  'inputSchema',
  'input',
  'guard',
  'when',
  'enabledWhen',
  'blockedBecause',
  'writes',
  'principal',
  'principalPolicy',
  'needs',
  'produces',
  'role',
  'confirm',
  'concurrency',
  'freshness',
  'humanDecides',
]);

function isRecord(value: unknown): value is ActionDefinitionRecord {
  if (typeof value !== 'object' || value === null) return false;
  try {
    const { ref, card, contract } = value as Partial<ActionDefinitionRecord>;
    if (
      !Object.isFrozen(value) ||
      (value as Record<symbol, unknown>)[ACTION_DEFINITION_VALIDATED] !== true ||
      !isActionCard(card) ||
      !Object.isFrozen(ref) ||
      ref?.kind !== 'action-definition' ||
      ref.definitionId !== card.id ||
      !Object.isFrozen(contract) ||
      contract?.does !== card.does
    ) {
      return false;
    }
    // Recheck what the record itself authored, so an attestation cannot bless
    // malformed bytes. The card has just been rechecked by its own laws.
    const { invocation, settle } = contract;
    if (invocation !== 'inputless' && invocation !== 'scalar' && invocation !== 'host') return false;
    validateProof(ownerOf(card), settle as ActionProof | undefined, invocation);
    return true;
  } catch {
    // Symbol.for is a cross-copy capability marker, not a security boundary.
    // Frozen but malformed lookalikes remain ordinary functions.
    return false;
  }
}

const ownerOf = (card: ActionCard): string => `action definition '${card.id}'`;

/** Read the definition carried by a callable, including one branded by another package copy. */
export function actionDefinitionOf<
  F extends (...args: any[]) => any,
  Id extends string,
  Mode extends ActionInvocationMode,
>(value: DefinedAction<F, Id, Mode>): ActionDefinitionRecord<Id, Mode>;
export function actionDefinitionOf(
  value: unknown,
): ActionDefinitionRecord | undefined;
export function actionDefinitionOf(
  value: unknown,
): ActionDefinitionRecord | undefined {
  if (typeof value !== 'function') return undefined;
  try {
    const branded = (value as unknown as Record<symbol, unknown>)[
      ACTION_DEFINITION
    ];
    return isRecord(branded) ? branded : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a value is a callable action definition. */
export function isDefinedAction(
  value: unknown,
): value is DefinedAction<(...args: any[]) => any> {
  return actionDefinitionOf(value) !== undefined;
}

/** @inline */
type ProofWithoutProgress<Output = any> = ActionProof<readonly string[], Output> & {
  readonly progress?: never;
};
/** @inline */
type ProofWithProgress<Stages extends readonly string[], Output = any> = Omit<
  ActionProof<readonly string[], Output>,
  'progress'
> & {
  readonly progress: ActionProgressDeclaration<Stages>;
};
/** @inline */
type NoReceiver<F extends (...args: any[]) => any> =
  unknown extends ThisParameterType<F> ? F : never;
/** @inline */
type InputlessMutation<F extends (...args: any[]) => any> =
  Parameters<F> extends [] ? NoReceiver<F> : never;
/** @inline */
type ScalarMutation<F extends (...args: any[]) => any> =
  Parameters<F> extends []
    ? never
    : Parameters<F> extends [unknown]
      ? NoReceiver<F>
      : never;
/** @inline */
type ScalarProgressMutation<
  F extends (...args: any[]) => any,
  Input,
  Output,
  Id extends string,
  Stage extends string,
> = F &
  NoReceiver<F> &
  ((input: Input, lifecycle?: ActionLifecycle<Id, Stage>) => Output) &
  (Parameters<F> extends [unknown] | [unknown, unknown?] ? unknown : never);

/** The card of an action that takes one payload, described or not. */
type PayloadInput = Exclude<ActionCardInput, 'none'>;

/**
 * What `defineAction()` takes beside the card. `Mode` is how the function is
 * called and `HasProgress` whether it receives the lifecycle capability.
 */
export type DefineActionOptions<
  Mode extends ActionInvocationMode,
  HasProgress extends boolean,
  F extends (...args: any[]) => any,
  Id extends string = string,
  Stages extends readonly string[] = readonly string[],
  Input = unknown,
  Output = ReturnType<F>,
> = Mode extends 'inputless'
  ? HasProgress extends true
    ? {
        readonly invocation?: never;
        readonly settle: ProofWithProgress<Stages, Awaited<Output>>;
        readonly mutate: (lifecycle?: ActionLifecycle<Id, Stages[number]>) => Output;
      }
    : {
        readonly invocation?: never;
        readonly settle?: ProofWithoutProgress<Awaited<ReturnType<F>>>;
        readonly mutate: F & InputlessMutation<F>;
      }
  : Mode extends 'scalar'
    ? HasProgress extends true
      ? {
          readonly invocation?: never;
          readonly settle: ProofWithProgress<Stages, Awaited<Output>>;
          readonly mutate: ScalarProgressMutation<F, Input, Output, Id, Stages[number]>;
        }
      : {
          readonly invocation?: never;
          readonly settle?: ProofWithoutProgress<Awaited<ReturnType<F>>>;
          readonly mutate: F & ScalarMutation<F>;
        }
    : Mode extends 'host'
      ? HasProgress extends true
        ? never
        : {
            /** The function takes the listener's own arguments, as the page passes them. */
            readonly invocation: 'host';
            readonly settle?: ProofWithoutProgress & { readonly onReturn?: never };
            readonly mutate: F;
          }
      : never;

/**
 * Give an action's card the application function that performs it, keeping that
 * function an ordinary callable. Where it is on screen, whether it is switched
 * on, and which row it belongs to stay with each live button (`connectAction`).
 *
 * @param card What `actionCard()` returned. It says everything about the action.
 * @param options The exact application `mutate`, and how it proves it worked.
 */
export function defineAction<
  const Id extends string,
  const Stages extends readonly string[],
  Output,
>(
  card: ActionCard<Id, 'none'>,
  options: DefineActionOptions<'inputless', true, () => Output, Id, Stages>,
): DefinedAction<() => Output, Id, 'inputless'>;
export function defineAction<
  const Id extends string,
  const Stages extends readonly string[],
  Input,
  Output,
  F extends (
    input: Input,
    lifecycle?: ActionLifecycle<Id, Stages[number]>,
  ) => Output,
>(
  card: ActionCard<Id, PayloadInput>,
  options: DefineActionOptions<'scalar', true, F, Id, Stages, Input, Output>,
): DefinedAction<(input: Parameters<F>[0]) => ReturnType<F>, Id, 'scalar'>;
export function defineAction<
  const Id extends string,
  F extends (...args: any[]) => any,
>(
  card: ActionCard<Id, 'none'>,
  options: DefineActionOptions<'inputless', false, F, Id>,
): DefinedAction<F, Id, 'inputless'>;
export function defineAction<
  const Id extends string,
  F extends (...args: any[]) => any,
>(
  card: ActionCard<Id, PayloadInput>,
  options: DefineActionOptions<'scalar', false, F, Id>,
): DefinedAction<F, Id, 'scalar'>;
export function defineAction<
  const Id extends string,
  F extends (...args: any[]) => any,
>(
  card: ActionCard<Id, 'none' | undefined>,
  options: DefineActionOptions<'host', false, F, Id>,
): DefinedAction<F, Id, 'host'>;
export function defineAction(
  card: ActionCard,
  options: { readonly mutate: (...args: any[]) => any },
): DefinedAction<(...args: any[]) => any, string, ActionInvocationMode> {
  if (!isActionCard(card)) {
    throw new TypeError(
      `hcifootprint: defineAction() needs a card first: defineAction(actionCard('team.invite', { does: '…' }), { mutate }). ` +
        `Pass what actionCard() returned, exactly; a copy of a card is not the card.`,
    );
  }
  const owner = ownerOf(card);
  if (arguments.length !== 2) {
    throw new TypeError(
      `hcifootprint: ${owner} takes exactly two arguments: the card and an options record containing mutate.`,
    );
  }
  const { mutate, invocation, proof } = readOptions(owner, card, options);
  validateProof(owner, proof, invocation);
  const slots = { inputless: 0, scalar: 1, host: Infinity }[invocation] + (proof?.progress === undefined ? 0 : 1);
  if (mutate.length > slots) throw new GraphValidationError(tooManySlots(owner, mutate.length, invocation, proof));

  const record = {
    ref: Object.freeze({ kind: 'action-definition' as const, definitionId: card.id }),
    card,
    contract: contractOf(card, proof, invocation),
  };
  Object.defineProperty(record, ACTION_DEFINITION_VALIDATED, {
    value: true,
    enumerable: false,
    configurable: false,
    writable: false,
  });

  const callable = function (this: unknown, ...args: unknown[]): unknown {
    return Reflect.apply(mutate, this, args);
  };
  // Function `name` and `length` are configurable on ordinary functions. Keep
  // the debugger/stack and arity signals the implementation already carried.
  Object.defineProperty(callable, 'name', { value: mutate.name, configurable: true });
  Object.defineProperty(callable, 'length', { value: mutate.length, configurable: true });
  Object.defineProperty(callable, ACTION_DEFINITION, {
    value: Object.freeze(record),
    enumerable: false,
    configurable: false,
    writable: false,
  });
  return callable as DefinedAction<(...args: any[]) => any, string, ActionInvocationMode>;
}

/** The author's options, read once. No accessor of theirs is run. */
function readOptions(
  owner: string,
  card: ActionCard,
  options: unknown,
): {
  readonly mutate: (...args: any[]) => any;
  readonly invocation: ActionInvocationMode;
  readonly proof: ActionProof | undefined;
} {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`hcifootprint: ${owner} needs an options record containing mutate.`);
  }
  refuseCardFacts(`${owner} options`, options, CARD_FACTS);
  const captured = captureAuthoredRecord(`${owner} options`, options, OPTION_FIELDS);
  const { mutate } = captured;
  if (typeof mutate !== 'function') {
    throw new TypeError(`hcifootprint: ${owner} needs options.mutate to be a function.`);
  }
  if (isDefinedAction(mutate)) {
    throw new TypeError(
      `hcifootprint: ${owner} received a function that is already an action definition — reuse it instead of creating two identities.`,
    );
  }
  return {
    mutate: mutate as (...args: any[]) => any,
    invocation: invocationOf(owner, card, captured.invocation),
    proof: captureProof(owner, captured.settle),
  };
}

function tooManySlots(
  owner: string,
  length: number,
  invocation: ActionInvocationMode,
  proof: ActionProof | undefined,
): string {
  const seen = `${owner}: mutate exposes ${length} positional slot(s), but`;
  const lifecycle = proof?.progress === undefined ? '' : ' plus the optional lifecycle';
  return invocation === 'inputless'
    ? `${seen} its card says input: 'none', which takes no payload${lifecycle}. If it takes one, say so on the card; ` +
        `if it reports stages, declare settle.progress; if it takes a listener's arguments, declare invocation: 'host'.`
    : `${seen} an action takes one payload${lifecycle}. If this function takes a listener's arguments, declare invocation: 'host'.`;
}
