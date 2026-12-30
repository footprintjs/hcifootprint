import type { Principal } from '../atom/types.js';
import {
  ActionRegistry,
  type ActionHandler,
  type BindingRegistration,
} from '../registry/registry.js';
import { attributionOf } from '../traverse/attribution.js';
import { actionDefinitionOf } from './definition.js';
import { COVERAGE_RANK } from './stored.js';
import type {
  CachedOffer,
  RuntimeBindingInvoker,
  StoredTransition,
  TransitionEffectContract,
} from './stored.js';
import { createTransitionProgress } from './progress-ledger.js';
import { readBusy, readEnabled, snapshotBindingFacts } from './binding-facts.js';
import { snapshotDeclaration } from './declarations.js';
import { assertPrincipal, needsYes, verdictForPrincipal } from './principals.js';
import { isForAPromise, isThenable, silenceRejectedThenable, validateActionInput } from './input-validation.js';
import { goThrough, openInside, type Follower, type LiveControl, type NotOffered } from './inside.js';

// The barrel and the tests take these names from here; the implementations
// live with their concerns.
export { withObserverCapture } from './observer-capture.js';
export { ActionInputValidationError } from './input-validation.js';

import type {
  KindCatalog,
  KindGovernanceReport,
} from './kinds.js';
import type {
  ChannelGap,
  SurfaceDeclaration,
  SurfaceHandle,
  SurfaceQuery,
} from './channels.js';
import { KindGovernor } from './kind-governor.js';
import { TransitionLedger, type LedgerQuery } from './transition-ledger.js';
import {
  DeclaredContexts,
  type DeclaredContextDeclaration,
  type DeclaredContextHandle,
} from './declared-context.js';
import { buildConnection, type ConnectionCore } from './connection-builder.js';
import { SurfaceBoard } from './surface-board.js';
import { RequestDesk } from './request.js';
import type { InputRequestHandle, InputRequestSnapshot, RequestChoice } from './request.js';
import { assertBindingCoverage } from './coverage.js';
import { ActionOfferRefusal } from './offer-refusal.js';
import type {
  ActionDefinitionRef,
  ActionDefinitionRecord,
  ActionBindingRef,
  ActionRuntime,
  ActionRuntimeOptions,
  ActionBindingSnapshot,
  ActionConnection,
  ActionContractActivation,
  ActionEffectSettlement,
  ActionEffectSettlementInput,
  ActionInvocation,
  ActionInvocationInput,
  ActionInvocationSettlement,
  ActionInvocationMode,
  ActionInputRef,
  ActionInputSchemaAdapter,
  ActionInputSource,
  ActionOffer,
  ActionOfferRef,
  ActionHistoryPolicy,
  ActionReturnOutcome,
  ActionTransitionQuery,
  ActionTransitionRef,
  ActionTransitionSnapshot,
  BindingCoverage,
  ConnectActionOptions,
  DefinedAction,
  PrincipalActionPort,
  ReadonlyActionDefinitionContract,
} from './types.js';

type FirstParameter<F extends (...args: any[]) => any> =
  Parameters<F> extends [] ? undefined : Parameters<F>[0];

/** Create an isolated framework-neutral action-binding runtime. */
export function createActionRuntime(
  options: ActionRuntimeOptions = {},
): ActionRuntime {
  return new DefaultActionRuntime(options);
}

/**
 * Connect one stable live binding of an already-declared callable action.
 *
 * @param runtime Isolated owner of bindings, offers, and transitions.
 * @param definition Exact callable returned by `defineAction()`.
 * @param options Always requires `node`. The overload returning an
 * input-reader connection is scalar-only and requires `input: () => payload`;
 * inputless and host definitions forbid that reader.
 */
export function connectAction<
  F extends (...args: any[]) => any,
  Id extends string,
  Mode extends ActionInvocationMode,
>(
  runtime: ActionRuntime,
  definition: DefinedAction<F, Id, Mode>,
  options: Mode extends 'scalar'
    ? ConnectActionOptions<Parameters<F>[0], Awaited<ReturnType<F>>, Id> & {
        readonly input: () => Parameters<F>[0];
      }
    : never,
): ActionConnection<F, Id, true, Mode>;
export function connectAction<
  F extends (...args: any[]) => any,
  Id extends string,
  Mode extends ActionInvocationMode,
>(
  runtime: ActionRuntime,
  definition: DefinedAction<F, Id, Mode>,
  options: Omit<
    ConnectActionOptions<
      Mode extends 'scalar' ? Parameters<F>[0] : undefined,
      Awaited<ReturnType<F>>,
      Id
    >,
    'input'
  > & {
    readonly input?: never;
  },
): ActionConnection<F, Id, false, Mode>;
export function connectAction<
  F extends (...args: any[]) => any,
  Id extends string,
  Mode extends ActionInvocationMode,
>(
  runtime: ActionRuntime,
  definition: DefinedAction<F, Id, Mode>,
  options: ConnectActionOptions<
    Mode extends 'scalar' ? Parameters<F>[0] : undefined,
    Awaited<ReturnType<F>>,
    Id
  >,
): ActionConnection<F, Id, true, Mode> | ActionConnection<F, Id, false, Mode> {
  const connect = runtime.connect as (
    this: ActionRuntime,
    selected: DefinedAction<F, Id, Mode>,
    selectedOptions: ConnectActionOptions<
      Mode extends 'scalar' ? Parameters<F>[0] : undefined,
      Awaited<ReturnType<F>>,
      Id
    >,
  ) =>
    | ActionConnection<F, Id, true, Mode>
    | ActionConnection<F, Id, false, Mode>;
  return connect.call(runtime, definition, options);
}

const TRANSITION_QUERY_FIELDS: ReadonlySet<string> = new Set([
  'definition',
  'binding',
  'instance',
  'invocationStatus',
  'effectStatus',
]);
const INVOCATION_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'performed',
  'refused',
  'failed',
]);
const EFFECT_STATUSES: ReadonlySet<string> = new Set([
  'unverified',
  'verified',
  'refused',
  'abandoned',
]);

/** One status or a list of them, each checked — a typo filters to nothing
 *  silently otherwise, and an empty answer would read as "none happened". */
function statusFilter(
  value: unknown,
  allowed: ReadonlySet<string>,
  field: string,
): ReadonlySet<string> | undefined {
  if (value === undefined) return undefined;
  const list: readonly unknown[] = Array.isArray(value) ? value : [value];
  for (const status of list) {
    if (typeof status !== 'string' || !allowed.has(status)) {
      throw new TypeError(
        `hcifootprint: transitions() ${field} '${String(status)}' is not a status; expected ${[...allowed].join(', ')}.`,
      );
    }
  }
  return new Set(list as readonly string[]);
}

function readHistoryKeep(history: ActionHistoryPolicy | undefined): number | undefined {
  if (history === undefined) return undefined;
  const keep = (history as { readonly keep?: unknown } | null)?.keep;
  if (typeof keep !== 'number' || !Number.isSafeInteger(keep) || keep < 0) {
    throw new TypeError(
      'hcifootprint: history needs { keep } — a non-negative whole number of fully settled transitions to retain. Omit history to keep every transition until forgetTransition releases it.',
    );
  }
  return keep;
}

/** WHO: the offer's principal on a port invoke, the connection's declared `invokedBy` on a direct door, else 'unknown'. */
const whoInvokes = (offer: ActionOfferRef | undefined, invokedBy: Principal | undefined): Principal =>
  offer?.principal ?? invokedBy ?? 'unknown';

/** Of each control, the last offer to each kind of somebody. */
type Shelf = Map<string, Map<Principal, CachedOffer>>;

class DefaultActionRuntime implements ActionRuntime {
  readonly #contractActivation: ActionContractActivation;
  readonly #inputSchemaAdapter: ActionInputSchemaAdapter | undefined;
  readonly #kinds: KindCatalog | undefined;
  readonly #governor: KindGovernor;
  readonly #core: ConnectionCore;
  readonly #requests: RequestDesk;
  readonly #board: SurfaceBoard;
  readonly #registry = new ActionRegistry();
  readonly #offers = new Map<string, ActionOffer>();
  readonly #offerByBinding: Shelf = new Map();
  /** What a list looks at stands apart: a look uses up nothing that the app was offered. */
  readonly #looks: Shelf = new Map();
  readonly #invokers = new Map<string, RuntimeBindingInvoker>();
  readonly #ledger: TransitionLedger;
  readonly #contexts: DeclaredContexts;
  readonly #definitions = new Map<string, DefinedAction>();
  readonly #definitionRecords = new Map<string, ActionDefinitionRecord>();
  readonly #followers = new Set<Follower>();
  #bindingSequence = 0;
  #offerSequence = 0;
  #inputSequence = 0;

  constructor(options: ActionRuntimeOptions) {
    const activation = options.contractActivation ?? 'require-active';
    if (activation !== 'require-active' && activation !== 'disclosure') {
      throw new TypeError(
        `hcifootprint: invalid contractActivation '${String(activation)}'; expected require-active or disclosure.`,
      );
    }
    const inputSchemaAdapter = options.inputSchemaAdapter;
    const adapterSupports = inputSchemaAdapter?.supports;
    const adapterValidate = inputSchemaAdapter?.validate;
    if (
      inputSchemaAdapter !== undefined &&
      (inputSchemaAdapter === null ||
        typeof inputSchemaAdapter !== 'object' ||
        typeof adapterSupports !== 'function' ||
        typeof adapterValidate !== 'function')
    ) {
      throw new TypeError(
        'hcifootprint: inputSchemaAdapter needs synchronous supports() and validate() methods.',
      );
    }
    const kinds = options.kinds;
    if (
      kinds !== undefined &&
      (kinds === null ||
        typeof kinds !== 'object' ||
        typeof kinds.has !== 'function' ||
        typeof kinds.describe !== 'function')
    ) {
      throw new TypeError(
        'hcifootprint: kinds must be a KindCatalog with synchronous has() and describe() — declareKinds() builds the default.',
      );
    }
    this.#ledger = new TransitionLedger(readHistoryKeep(options.history));
    this.#contexts = new DeclaredContexts(this.#ledger, (definitionId) =>
      this.#definitions.get(definitionId),
    );
    this.#kinds = kinds;
    this.#governor = new KindGovernor(kinds);
    this.#board = new SurfaceBoard(this.#governor);
    this.#requests = new RequestDesk(this.#governor, this.#board);

    this.#contractActivation = activation;
    this.#inputSchemaAdapter =
      inputSchemaAdapter === undefined
        ? undefined
        : Object.freeze({
            supports: adapterSupports!.bind(inputSchemaAdapter),
            validate: adapterValidate!.bind(inputSchemaAdapter),
          });
    Object.defineProperty(this, 'contractActivation', {
      configurable: false,
      enumerable: false,
      value: activation,
      writable: false,
    });

    // The builder's whole seam, spelled out — a capability not on this
    // object is one buildConnection provably does not use.
    this.#core = Object.freeze({
      registry: this.#registry,
      definitions: this.#definitions,
      definitionRecords: this.#definitionRecords,
      invokers: this.#invokers,
      inputSchemaAdapter: this.#inputSchemaAdapter,
      contractActivation: this.#contractActivation,
      // The mounted catalog is immutable, so one read per connect is the fact.
      kindSchema: (kind) => this.#kinds?.describe(kind)?.schema,
      contextClaimOn: (definitionId, definition) =>
        this.#contexts.claimOn(definitionId, definition),
      nextBindingSequence: () => (this.#bindingSequence += 1),
      newInputRef: (source) => this.#newInputRef(source),
      settle: (transition, input) => this.#settle(transition, input),
      requireCurrent: (binding, expected, phase) =>
        this.#requireCurrent(binding, expected, phase),
      invalidateOffers: (binding) => this.#invalidateOffers(binding),
      validateOffer: (binding, offer, registration, enabled) =>
        this.#validateOffer(binding, offer, registration, enabled),
      invoke: (...args) => (this.#invoke as (...a: unknown[]) => never)(...args),
      around: (binding, input, offer, invokedBy, go) =>
        goThrough(this.#followers, { control: this.#liveControl(binding), by: whoInvokes(offer, invokedBy), offer, input }, go),
    } satisfies ConnectionCore as ConnectionCore);
    openInside(this, {
      controls: () => this.#registry.bindingRegistrations().map(({ binding }) => this.#liveControl(binding)),
      offerFor: (principal, binding) => {
        const row = this.#registry.registrationFor(binding);
        return row === undefined ? 'gone on' : this.#offerFor(principal, row, this.#looks);
      },
      validate: (binding, input) => {
        const { inputSchema, inputValidation } = this.#invokers.get(binding.bindingId)!;
        validateActionInput(binding, inputSchema, input, 'caller', this.#inputSchemaAdapter, inputValidation);
      },
      follow: (follower) => {
        this.#followers.add(follower);
        return () => void this.#followers.delete(follower);
      },
    });
  }

  // An own, non-writable data property defined in the constructor — a
  // prototype getter here would be shadowed on every instance and never run.
  declare readonly contractActivation: ActionContractActivation;

  kindGovernance(): KindGovernanceReport {
    return this.#governor.report();
  }

  #checkDeclaredKinds(record: ActionDefinitionRecord): void {
    const contract = record.contract as {
      readonly needs?: Readonly<Record<string, { readonly kind: string }>>;
      readonly produces?: { readonly kind: string };
      readonly settle?: { readonly evidence?: { readonly kind: string } };
    };
    const declared: string[] = [];
    if (contract.needs !== undefined) {
      for (const need of Object.values(contract.needs)) declared.push(need.kind);
    }
    if (contract.produces !== undefined) declared.push(contract.produces.kind);
    // settle.evidence joins needs/produces: one law, one more declaration site.
    if (contract.settle?.evidence !== undefined) {
      declared.push(contract.settle.evidence.kind);
    }
    for (const kind of declared) {
      this.#governKind(kind, `'${record.ref.definitionId}' declares`);
    }
  }

  /** One kind through governance: seen always; refused when a mounted
   *  catalog does not hold it; recorded ungoverned when nothing is mounted.
   *  Memoized because a mounted catalog is immutable — consulted once per
   *  kind, ever. */
  #governKind(kind: string, owner: string): void {
    this.#governor.govern(kind, owner);
  }

  declareSurface(declaration: SurfaceDeclaration): SurfaceHandle {
    return this.#board.declare(declaration);
  }

  surfacesFor(query: SurfaceQuery): readonly SurfaceDeclaration[] {
    return this.#board.surfacesFor(query);
  }

  channelGaps(): readonly ChannelGap[] {
    return this.#board.gaps();
  }

  requestInput(input: {
    readonly question: string;
    readonly of: string;
    readonly from: Principal;
    readonly offered: readonly (RequestChoice | string)[];
  }): InputRequestHandle {
    return this.#requests.open(input);
  }

  openRequests(): readonly InputRequestSnapshot[] {
    return this.#requests.openRequests();
  }

  forPrincipal<P extends Principal>(principal: P): PrincipalActionPort<P> {
    assertPrincipal(principal, 'forPrincipal()');
    const invoke = ((offer: ActionOffer, ...input: unknown[]) =>
      this.#invokeOffer(
        principal,
        offer,
        input,
      )) as PrincipalActionPort<P>['invoke'];
    const offers = ((definition?: ActionDefinitionRef | DefinedAction) =>
      this.#availableFor(
        principal,
        definition,
      )) as PrincipalActionPort<P>['offers'];
    return Object.freeze({ principal, invoke, offers });
  }

  connect<
    F extends (...args: any[]) => any,
    Id extends string,
    Mode extends ActionInvocationMode,
  >(
    definition: DefinedAction<F, Id, Mode>,
    options: ConnectActionOptions<
      FirstParameter<F>,
      Awaited<ReturnType<F>>,
      Id
    > & {
      readonly input: () => FirstParameter<F>;
    },
  ): ActionConnection<F, Id, true, Mode>;
  connect<
    F extends (...args: any[]) => any,
    Id extends string,
    Mode extends ActionInvocationMode,
  >(
    definition: DefinedAction<F, Id, Mode>,
    options: ConnectActionOptions<
      FirstParameter<F>,
      Awaited<ReturnType<F>>,
      Id
    >,
  ): ActionConnection<F, Id, false, Mode>;
  connect<
    F extends (...args: any[]) => any,
    Id extends string,
    Mode extends ActionInvocationMode,
  >(
    definition: DefinedAction<F, Id, Mode>,
    options: ConnectActionOptions<
      FirstParameter<F>,
      Awaited<ReturnType<F>>,
      Id
    >,
  ):
    | ActionConnection<F, Id, true, Mode>
    | ActionConnection<F, Id, false, Mode> {
    const record = actionDefinitionOf(definition);
    if (record === undefined) {
      throw new TypeError(
        'hcifootprint: connectAction() needs a callable created by defineAction().',
      );
    }
    this.#checkDeclaredKinds(record);
    return buildConnection(this.#core, definition, options, record) as
      | ActionConnection<F, Id, true, Mode>
      | ActionConnection<F, Id, false, Mode>;
  }

  bindings(definition?: ActionDefinitionRef): ActionBindingSnapshot[] {
    if (definition !== undefined) {
      const canonical = this.#definitionRecords.get(definition.definitionId);
      if (canonical?.ref !== definition) {
        throw new Error(
          `hcifootprint: definition ref '${definition.definitionId}' is unknown or forged.`,
        );
      }
    }
    const rows =
      definition === undefined
        ? this.#registry.bindingRegistrations()
        : this.#registry.bindingsFor(definition);
    const snapshots: ActionBindingSnapshot[] = [];
    for (const row of rows) {
      const snapshot = this.#snapshotCurrentBinding(row);
      if (snapshot !== undefined) snapshots.push(snapshot);
    }
    return snapshots;
  }

  bindingFor(binding: ActionBindingRef): ActionBindingSnapshot | undefined {
    const row = this.#registry.registrationFor(binding);
    return row === undefined ? undefined : this.#snapshotCurrentBinding(row);
  }

  #liveControl(binding: ActionBindingRef): LiveControl {
    const { contract } = this.#definitionRecords.get(binding.definition.definitionId)!;
    return { binding, contract, input: this.#registry.registrationFor(binding)?.input };
  }

  #invokeOffer(
    principal: Principal,
    offer: ActionOffer,
    input: readonly unknown[],
  ): ActionInvocation<unknown, string, 'mutation'> {
    if (offer === null || typeof offer !== 'object') {
      throw new TypeError(
        'hcifootprint: invoke() needs an exact offer returned for this principal authority.',
      );
    }
    const ref = (offer as Partial<ActionOffer>).ref;
    if (ref === undefined) {
      throw new Error(
        `hcifootprint: invoke() received something that is not an offer this runtime returned — offers are invoked exactly as handed out, never rebuilt.`,
      );
    }
    // REFUSAL AS RE-ORIENTATION, NOT A DEAD END — and never a false
    // accusation. Invalidation DELETES a retired offer from every map, so
    // "not in #offers" cannot distinguish a slow caller replaying a
    // yesterday-valid offer from a forgery; the old single message accused
    // both of the same crime. What the runtime CAN still establish, it says:
    //   • the binding serves a CURRENT offer → stale, and the refusal names
    //     the current offer's id — the next move, not a dead end. (Naming it
    //     leaks nothing: invoking needs the exact offer OBJECT this runtime
    //     returned, an id alone opens no door.)
    //   • the binding is registered but offerless → the surface moved on.
    //   • the binding is unknown → never ours, or its control has since
    //     detached — and the refusal admits it cannot tell which, because
    //     absence must be established, never assumed.
    // The valid branch requires BOTH maps to agree on the exact object —
    // byte-for-byte the same authority the old check enforced.
    const current = this.#shelfOf(ref)
      .get(ref.binding.bindingId)
      ?.get(ref.principal)?.offer;
    if (current !== offer || this.#offers.get(ref.offerId) !== offer) {
      if (current !== undefined && current.ref.binding === ref.binding) {
        throw new ActionOfferRefusal('ACTION_OFFER_STALE',
          `hcifootprint: offer '${ref.offerId}' is stale — the facts it was exposed under have changed, and binding '${ref.binding.bindingId}' now serves offer '${current.ref.offerId}' to principal '${ref.principal}'. Re-read offers and invoke the current one; never retry a stale offer, its moment is gone.`,
        );
      }
      if (this.#registry.registrationFor(ref.binding) !== undefined) {
        throw new ActionOfferRefusal('ACTION_OFFER_STALE',
          `hcifootprint: offer '${ref.offerId}' is stale and binding '${ref.binding.bindingId}' no longer serves offers to principal '${ref.principal}' — its facts changed and nobody has re-read since. Re-read offers to see what is available now.`,
        );
      }
      throw new ActionOfferRefusal('ACTION_OFFER_UNAVAILABLE',
        `hcifootprint: offer '${ref.offerId}' is not a live offer of this runtime — either it was never returned here, or its control has since detached. Re-read offers; this refusal cannot tell those two apart and will not guess.`,
      );
    }
    if (ref.principal !== principal) {
      throw new ActionOfferRefusal('ACTION_OFFER_WRONG_PRINCIPAL',
        `hcifootprint: offer '${ref.offerId}' belongs to principal '${ref.principal}', not '${principal}'. Invoke it through authority for the principal that received it.`,
      );
    }
    // No principal re-check here: an offer is minted for a principal only
    // after verdictForPrincipal said yes (#offerFor), and that verdict is
    // a pure function of the definition's FROZEN contract and the principal.
    if (input.length > 1) {
      throw new TypeError(
        'hcifootprint: principal invoke() accepts at most one payload slot.',
      );
    }
    if (offer.inputMode !== 'open' && input.length > 0) {
      throw new TypeError(
        offer.inputMode === 'bound'
          ? `hcifootprint: offer '${ref.offerId}' already binds its exact input; invoke it without a replacement payload.`
          : `hcifootprint: offer '${ref.offerId}' takes no input.`,
      );
    }
    if (offer.inputMode === 'open' && input.length !== 1) {
      throw new TypeError(
        `hcifootprint: open offer '${ref.offerId}' requires exactly one deliberate input payload slot. Pass undefined explicitly when undefined is the intended value.`,
      );
    }
    // A live offer implies a live invoker: `disconnect` retires every offer
    // of the binding (invalidateOffers) before it deletes the invoker, and
    // no offer is minted before the invoker is set at connect.
    const invoker = this.#invokers.get(ref.binding.bindingId)!;
    return invoker.invoke(ref, input.length === 1, input[0]);
  }

  #availableFor<P extends Principal, Id extends string = string>(
    principal: P,
    definition?: ActionDefinitionRef<Id> | DefinedAction,
  ): readonly ActionOffer<Id, (...args: any[]) => any, P>[] {
    if (typeof definition === 'function') {
      const record = actionDefinitionOf(definition);
      if (record === undefined) {
        throw new TypeError(
          'hcifootprint: offers() received a function that was not created by defineAction().',
        );
      }
      const canonical = this.#definitions.get(record.ref.definitionId);
      if (canonical !== undefined && canonical !== definition) {
        throw new TypeError(
          `hcifootprint: definition '${record.ref.definitionId}' belongs to another callable in this runtime. Pass the exact defineAction() result that was connected.`,
        );
      }
    } else if (definition !== undefined) {
      const canonical = this.#definitionRecords.get(definition.definitionId);
      if (canonical?.ref !== definition) {
        throw new Error(
          `hcifootprint: definition ref '${definition.definitionId}' is unknown or forged.`,
        );
      }
    }
    const definitionRef =
      typeof definition === 'function'
        ? actionDefinitionOf(definition)?.ref
        : definition;
    const rows =
      definitionRef === undefined
        ? this.#registry.bindingRegistrations()
        : this.#registry.bindingsFor(definitionRef);
    // What an agent cannot have is not offered to it. A list has its own way in (`openInside`), and asks the person.
    const isOpen = ({ binding }: BindingRegistration) => !needsYes(this.#definitionRecords.get(binding.definition.definitionId)!.contract, principal);
    return Object.freeze(rows.filter(isOpen).map((row) => this.#offerFor<P, Id>(principal, row)).filter((offer) => typeof offer !== 'string'));
  }

  /** What this principal may invoke of one control now, or why there is nothing. */
  #offerFor<P extends Principal, Id extends string = string>(
    principal: P,
    snapshot: BindingRegistration,
    shelf = this.#offerByBinding,
  ): ActionOffer<Id, (...args: any[]) => any, P> | NotOffered {
    assertBindingCoverage(
      snapshot.coverage,
      `binding '${snapshot.binding.bindingId}'`,
    );
    // Connect records the definition before any caller can read its row,
    // and a runtime never forgets a definition — so the record is there.
    const definitionRecord = this.#definitionRecords.get(
      snapshot.binding.definition.definitionId,
    )!;
    // A refused principal was never minted an offer for this binding (the
    // verdict is fixed by the frozen contract), so there is none to retire.
    if (!verdictForPrincipal(definitionRecord.contract, principal).ok) {
      return 'for others';
    }
    let enabled: boolean | undefined;
    try {
      enabled = readEnabled(snapshot);
    } catch (error) {
      this.#invalidateOffers(snapshot.binding, [shelf]);
      throw error;
    }
    let row = this.#currentIfUnchanged(snapshot.binding, snapshot);
    if (row === undefined) {
      this.#invalidateOffers(snapshot.binding, [shelf]);
      return 'gone on';
    }
    if (
      COVERAGE_RANK[row.coverage] < COVERAGE_RANK.executable ||
      enabled === false
    ) {
      this.#invalidateOffers(row.binding, [shelf]);
      return enabled === false ? 'off' : 'not executable';
    }
    let busy: string | undefined;
    try {
      busy = readBusy(row);
    } catch (error) {
      this.#invalidateOffers(row.binding, [shelf]);
      throw error;
    }
    const afterBusy = this.#currentIfUnchanged(row.binding, row);
    if (afterBusy === undefined) {
      this.#invalidateOffers(row.binding, [shelf]);
      return 'gone on';
    }
    row = afterBusy;
    const invoker = this.#invokers.get(row.binding.bindingId);
    if (invoker?.directScalar !== true) {
      this.#invalidateOffers(row.binding, [shelf]);
      return 'host only';
    }
    let byPrincipal = shelf.get(row.binding.bindingId);
    const offerRevision = row.revision;
    const offerCoverage = row.coverage;
    const offerLocators = row.locators;
    const matchesGeneration = (candidate: CachedOffer): boolean =>
      candidate.revision === offerRevision &&
      candidate.enabled === enabled &&
      candidate.busy === busy &&
      candidate.coverage === offerCoverage &&
      candidate.locators === offerLocators;
    const cached = byPrincipal?.get(principal);
    if (cached !== undefined && matchesGeneration(cached)) {
      return cached.offer as ActionOffer<Id, (...args: any[]) => any, P>;
    }
    if (
      byPrincipal !== undefined &&
      [...byPrincipal.values()].some(
        (candidate) => !matchesGeneration(candidate),
      )
    ) {
      this.#invalidateOffers(row.binding, [shelf]);
      byPrincipal = undefined;
    }

    let inputMode: ActionOffer['inputMode'];
    let capturedInput: unknown;
    let inputRef: ActionInputRef | undefined;
    if (row.input !== undefined && shelf === this.#looks) {
      // Nothing is read or checked to look at it. The press does both, as the direct door does.
      inputMode = 'bound';
    } else if (row.input !== undefined) {
      const shared = [...(byPrincipal?.values() ?? [])].find(
        (candidate) =>
          candidate.offer.inputMode === 'bound' &&
          matchesGeneration(candidate),
      );
      if (shared?.offer.inputMode === 'bound') {
        capturedInput = shared.capturedInput;
        inputRef = shared.offer.input;
      } else {
        try {
          capturedInput = row.input();
          row = this.#requireCurrent(
            row.binding,
            row,
            'capturing offered input',
          );
          validateActionInput(
            row.binding,
            invoker.inputSchema,
            capturedInput,
            'bound',
            this.#inputSchemaAdapter,
            invoker.inputValidation,
          );
          row = this.#requireCurrent(
            row.binding,
            row,
            'validating offered input',
          );
        } catch (error) {
          this.#invalidateOffers(row.binding, [shelf]);
          throw error;
        }
        inputRef = this.#newInputRef('bound');
      }
      inputMode = 'bound';
    } else if (
      this.#invokers.get(row.binding.bindingId)?.takesNoInput === true
    ) {
      inputMode = 'none';
    } else if (definitionRecord.contract.inputSchema === undefined) {
      // The direct connection still accepts its application-owned scalar
      // input, but a broker cannot ask a user/agent to construct an
      // undeclared payload honestly. A bound reader remains offerable above.
      return 'not described';
    } else {
      inputMode = 'open';
    }
    const ref = Object.freeze({
      kind: 'action-offer' as const,
      offerId: `offer#${(this.#offerSequence += 1)}`,
      binding: row.binding,
      principal,
      revision: row.revision,
      ...(inputRef !== undefined ? { input: inputRef } : {}),
    });
    const offer = Object.freeze({
      ref,
      definition: definitionRecord,
      locators: row.locators,
      coverage: row.coverage,
      contractActivation: this.#contractActivation,
      inputValidation: invoker.inputValidation,
      inputMode,
      ...(inputMode === 'open' ? { inputRequired: true } : {}),
      ...(inputRef !== undefined ? { input: inputRef } : {}),
    }) as ActionOffer<Id, (...args: any[]) => any, P>;
    this.#offers.set(ref.offerId, offer);
    byPrincipal =
      shelf.get(row.binding.bindingId) ??
      new Map<Principal, CachedOffer>();
    byPrincipal.set(principal, {
      revision: row.revision,
      enabled,
      busy,
      coverage: row.coverage,
      locators: row.locators,
      offer,
      ...(inputMode === 'bound' ? { capturedInput } : {}),
    });
    shelf.set(row.binding.bindingId, byPrincipal);
    return offer;
  }

  transitionFor(
    transition: ActionTransitionRef,
  ): ActionTransitionSnapshot | undefined {
    return this.#ledger.snapshotFor(transition);
  }

  forgetTransition(transition: ActionTransitionRef): boolean {
    return this.#ledger.forget(transition);
  }

  declareContext(
    declaration: DeclaredContextDeclaration,
  ): DeclaredContextHandle {
    return this.#contexts.declare(declaration);
  }

  transitions(
    query?: ActionTransitionQuery,
  ): readonly ActionTransitionSnapshot[] {
    return this.#ledger.list(this.#resolveTransitionQuery(query));
  }

  #resolveTransitionQuery(query: ActionTransitionQuery | undefined): LedgerQuery {
    if (query === undefined) return {};
    if (query === null || typeof query !== 'object' || Array.isArray(query)) {
      throw new TypeError(
        'hcifootprint: transitions() takes an optional query record.',
      );
    }
    for (const key of Object.keys(query)) {
      if (!TRANSITION_QUERY_FIELDS.has(key)) {
        throw new TypeError(
          `hcifootprint: transitions() query declares unknown field '${key}'; filter by ${[...TRANSITION_QUERY_FIELDS].join(', ')}.`,
        );
      }
    }
    const { definition, binding, instance } = query;
    let definitionRef: ActionDefinitionRef | undefined;
    if (typeof definition === 'function') {
      const record = actionDefinitionOf(definition);
      if (record === undefined) {
        throw new TypeError(
          'hcifootprint: transitions() received a definition that was not created by defineAction().',
        );
      }
      const canonical = this.#definitions.get(record.ref.definitionId);
      if (canonical !== undefined && canonical !== definition) {
        throw new TypeError(
          `hcifootprint: definition '${record.ref.definitionId}' belongs to another callable in this runtime. Pass the exact defineAction() result that was connected.`,
        );
      }
      definitionRef = record.ref;
    } else if (definition !== undefined) {
      if (this.#definitionRecords.get(definition.definitionId)?.ref !== definition) {
        throw new Error(
          `hcifootprint: definition ref '${String(definition.definitionId)}' is unknown or forged.`,
        );
      }
      definitionRef = definition;
    }
    if (
      binding !== undefined &&
      (binding === null || typeof binding !== 'object' || binding.kind !== 'action-binding')
    ) {
      throw new TypeError(
        'hcifootprint: transitions() binding must be an ActionBindingRef this runtime returned.',
      );
    }
    if (instance !== undefined && typeof instance !== 'string') {
      throw new TypeError(
        'hcifootprint: transitions() instance must be the opaque string the binding was connected with.',
      );
    }
    const invocationStatus = statusFilter(
      query.invocationStatus,
      INVOCATION_STATUSES,
      'invocationStatus',
    );
    const effectStatus = statusFilter(
      query.effectStatus,
      EFFECT_STATUSES,
      'effectStatus',
    );
    return {
      ...(definitionRef !== undefined ? { definition: definitionRef } : {}),
      ...(binding !== undefined ? { binding } : {}),
      ...(instance !== undefined ? { instance } : {}),
      ...(invocationStatus !== undefined ? { invocationStatus } : {}),
      ...(effectStatus !== undefined ? { effectStatus } : {}),
    };
  }

  #validateOffer<Id extends string>(
    binding: ActionBindingRef<Id>,
    offer: ActionOfferRef<Id> | undefined,
    registration: BindingRegistration,
    enabled: boolean | undefined,
  ): CachedOffer | undefined {
    if (offer === undefined) return undefined;
    const stored = this.#offers.get(offer.offerId);
    const shelf = this.#shelfOf(offer);
    const cached = shelf.get(binding.bindingId)?.get(offer.principal);
    let busy: string | undefined;
    try {
      busy = readBusy(registration);
      this.#requireCurrent(binding, registration, 'reading busy state');
    } catch (error) {
      this.#invalidateOffers(binding, [shelf]);
      throw error;
    }
    if (
      stored?.ref !== offer ||
      offer.binding !== binding ||
      offer.binding.bindingId !== binding.bindingId ||
      offer.revision !== registration.revision ||
      cached?.offer.ref !== offer ||
      cached.revision !== registration.revision ||
      cached.enabled !== enabled ||
      cached.busy !== busy ||
      cached.coverage !== registration.coverage ||
      cached.locators !== registration.locators
    ) {
      this.#invalidateOffers(binding, [shelf]);
      throw new Error(
        `hcifootprint: offer '${offer.offerId}' does not select binding '${binding.bindingId}'.`,
      );
    }
    return cached;
  }

  /** Where this offer stands, or where one of the app would stand. */
  #shelfOf(offer: ActionOfferRef): Shelf {
    const looked = this.#looks.get(offer.binding.bindingId)?.get(offer.principal);
    return looked?.offer.ref === offer ? this.#looks : this.#offerByBinding;
  }

  #invalidateOffers(binding: ActionBindingRef, shelves = [this.#offerByBinding, this.#looks]): void {
    for (const shelf of shelves) {
      for (const cached of shelf.get(binding.bindingId)?.values() ?? []) {
        this.#offers.delete(cached.offer.ref.offerId);
      }
      shelf.delete(binding.bindingId);
    }
  }

  #newInputRef<Source extends ActionInputSource>(
    source: Source,
  ): ActionInputRef<Source> {
    return Object.freeze({
      kind: 'action-input' as const,
      inputId: `input#${(this.#inputSequence += 1)}`,
      source,
    });
  }

  #requireCurrent(
    binding: ActionBindingRef,
    expected: BindingRegistration,
    phase: string,
  ): BindingRegistration {
    const current = this.#registry.registrationFor(binding);
    if (current === undefined) {
      throw new Error(
        `hcifootprint: binding '${binding.bindingId}' disconnected while ${phase}.`,
      );
    }
    if (current.revision !== expected.revision) {
      throw new Error(
        `hcifootprint: binding '${binding.bindingId}' changed while ${phase}; retry against its current facts.`,
      );
    }
    return current;
  }

  #currentIfUnchanged(
    binding: ActionBindingRef,
    expected: BindingRegistration,
  ): BindingRegistration | undefined {
    const current = this.#registry.registrationFor(binding);
    return current !== undefined && current.revision === expected.revision
      ? current
      : undefined;
  }

  /**
   * Snapshot application-owned readers only when every other field still
   * belongs to the same committed revision. A reader may synchronously update
   * or disconnect its own binding; bounded retries can observe a stable
   * successor without ever mixing facts from two generations.
   */
  #snapshotCurrentBinding(
    initial: BindingRegistration,
  ): ActionBindingSnapshot | undefined {
    let expected = initial;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const enabled = readEnabled(expected);
      let current = this.#registry.registrationFor(expected.binding);
      if (current === undefined) return undefined;
      if (current.revision !== expected.revision) {
        expected = current;
        continue;
      }

      const busy = readBusy(current);
      const afterBusy = this.#registry.registrationFor(current.binding);
      if (afterBusy === undefined) return undefined;
      if (afterBusy.revision !== current.revision) {
        expected = afterBusy;
        continue;
      }
      return snapshotBindingFacts(afterBusy, enabled, busy);
    }
    return undefined;
  }

  #invoke<
    Output,
    Id extends string,
    Behavior extends 'mutation' | 'host-continuation',
  >(
    binding: ActionBindingRef<Id>,
    handler: ActionHandler,
    hasInput: boolean,
    input: unknown,
    offer: ActionOfferRef<Id> | undefined,
    invokedBy: Principal | undefined,
    behavior: Behavior,
    invocationInput: Behavior extends 'host-continuation'
      ? Extract<ActionInvocationInput, { readonly source: 'host' }>
      : Exclude<ActionInvocationInput, { readonly source: 'host' }>,
    coverage: BindingCoverage,
    phase: 'handler' | 'preflight' = 'handler',
    verificationDeclared = false,
    progressDeclaration:
      | NonNullable<ReadonlyActionDefinitionContract['settle']>['progress']
      | undefined,
    // Always the connection's sink (connection-builder.ts · openInvocation).
    reportInstrumentationError: (error: unknown) => void,
    effect?: TransitionEffectContract,
  ): ActionInvocation<Output, Id, Behavior> {
    // Both named arms of whoInvokes are the caller's word through the
    // library's own door — 'caller-asserted'.
    const principal = whoInvokes(offer, invokedBy);
    const attribution = Object.freeze(
      offer !== undefined || invokedBy !== undefined
        ? attributionOf('caller-asserted', principal)
        : attributionOf('unknown', 'unknown'),
    );
    const minted = this.#ledger.mint();
    const transition = Object.freeze({
      kind: 'action-transition' as const,
      transitionId: minted.transitionId,
      binding,
      principal,
      ...(offer !== undefined ? { offer } : {}),
      ...('ref' in invocationInput && invocationInput.ref !== undefined
        ? { input: invocationInput.ref }
        : {}),
    });
    let resolveEffect!: (settlement: ActionEffectSettlement<Id>) => void;
    const whenEffectSettled = new Promise<ActionEffectSettlement<Id>>(
      (resolve) => {
        resolveEffect = resolve;
      },
    );
    const progress =
      behavior === 'host-continuation' || progressDeclaration === undefined
        ? undefined
        : createTransitionProgress(
            transition,
            progressDeclaration,
            phase === 'handler',
            reportInstrumentationError,
          );
    const stored: StoredTransition = {
      ref: transition,
      input: invocationInput,
      coverage,
      verificationDeclared,
      attribution,
      sequence: minted.sequence,
      ...(effect?.evidence !== undefined
        ? { evidenceContract: effect.evidence }
        : {}),
      invocationStatus: 'pending',
      effectStatus: 'unverified',
      ...(progress !== undefined ? { progress } : {}),
      resolveEffect: resolveEffect as (
        settlement: ActionEffectSettlement<any>,
      ) => void,
    };
    this.#ledger.store(transition.transitionId, stored);

    const onReturn = behavior === 'mutation' ? effect?.onReturn : undefined;
    const judge = (outcome: ActionReturnOutcome<Output, Id>): void => {
      if (onReturn !== undefined) {
        this.#judgeReturn(transition, onReturn, outcome, reportInstrumentationError);
      }
    };

    // History captures plain records/arrays at completion. Execution keeps the
    // original return/error: opaque capabilities keep their existing identity,
    // and neither a getter failure nor this instrumentation may change the app's
    // outcome. An unreadable field is explicitly unavailable, never a live alias.
    type Quotation =
      | { readonly captured: true; readonly value: unknown }
      | { readonly captured: false; readonly error: unknown };
    const quote = (value: unknown): Quotation => {
      try {
        return { captured: true, value: snapshotDeclaration(value) };
      } catch (error) {
        return { captured: false, error };
      }
    };
    const captureCompletion = (
      status: 'performed' | 'refused' | 'failed',
      field: 'produced' | 'error',
      value: unknown,
      prepared?: Quotation,
    ): void => {
      const quotation = prepared ?? quote(value);
      stored.invocationStatus = status;
      if (quotation.captured) {
        stored[field] = quotation.value;
      } else {
        stored.captureFailure = field;
        reportInstrumentationError(quotation.error);
      }
    };

    let produced: unknown;
    try {
      if (progress?.lifecycle !== undefined) {
        produced = hasInput
          ? Reflect.apply(handler, undefined, [input, progress.lifecycle])
          : Reflect.apply(handler, undefined, [progress.lifecycle]);
      } else {
        produced = hasInput ? handler(input) : handler();
      }
    } catch (error) {
      const status = phase === 'preflight' ? 'refused' : 'failed';
      captureCompletion(status, 'error', error);
      progress?.close();
      this.#ledger.railClosed(stored);
      const outcome = Object.freeze({
        status,
        transition,
        error,
      }) as ActionInvocationSettlement<Output, Id>;
      const invocation = Object.freeze({
        transition,
        behavior,
        input: invocationInput,
        whenInvoked: Promise.resolve(outcome),
        whenEffectSettled,
        ...(progress !== undefined ? { progress: progress.channel } : {}),
      }) as ActionInvocation<Output, Id, Behavior>;
      if (phase === 'preflight') {
        this.#settle(transition, {
          status: 'refused',
          reason: Object.freeze({
            code: 'ACTION_NOT_ATTEMPTED',
            phase: 'preflight',
          }),
        });
      } else {
        judge(outcome as ActionReturnOutcome<Output, Id>);
      }
      return invocation;
    }

    const performed = (value: Output, prepared?: Quotation): ActionReturnOutcome<Output, Id> => {
      captureCompletion('performed', 'produced', value, prepared);
      progress?.close();
      this.#ledger.railClosed(stored);
      return Object.freeze({
        status: 'performed' as const,
        transition,
        produced: value,
      });
    };
    const failed = (error: unknown): ActionReturnOutcome<Output, Id> => {
      captureCompletion('failed', 'error', error);
      progress?.close();
      this.#ledger.railClosed(stored);
      return Object.freeze({
        status: 'failed' as const,
        transition,
        error,
      });
    };
    // SYNCHRONOUS MEANS SYNCHRONOUS — for a definition that authored its own
    // verdict. A non-thenable return closes the invocation rail and settles
    // before invoke() returns, so transitionFor(ref) reads the verdict on the
    // next line. Every other definition keeps the microtask close it had.
    if (onReturn !== undefined && !isForAPromise(produced)) {
      const outcome = performed(produced as Output);
      judge(outcome);
      return Object.freeze({
        transition,
        behavior,
        input: invocationInput,
        whenInvoked: Promise.resolve(outcome),
        whenEffectSettled,
        ...(progress !== undefined ? { progress: progress.channel } : {}),
      }) as ActionInvocation<Output, Id, Behavior>;
    }

    // Native promise resolution reads `then` first. Quote ordinary synchronous
    // data before returning to its caller, but publish it only at the microtask
    // close. A possible thenable/accessor stays on the native resolution path;
    // reflection failure cannot change execution.
    const resolved = Promise.resolve(produced as Output);
    let prepared: Quotation | undefined;
    try {
      if (produced !== null && typeof produced === 'object') {
        const array = Array.isArray(produced);
        const prototype = array ? undefined : Object.getPrototypeOf(produced);
        if ((array || prototype === Object.prototype || prototype === null) &&
          !('then' in produced)) {
          prepared = quote(produced);
        }
      }
    } catch {
      // Classification is instrumentation, not an alternate promise executor.
    }
    const whenInvoked: Promise<ActionInvocationSettlement<Output, Id>> =
      resolved.then(
        (value) => {
          const outcome = performed(value, value === produced ? prepared : undefined);
          judge(outcome);
          return outcome;
        },
        (error: unknown) => {
          const outcome = failed(error);
          judge(outcome);
          return outcome;
        },
      );
    return Object.freeze({
      transition,
      behavior,
      input: invocationInput,
      whenInvoked,
      whenEffectSettled,
      ...(progress !== undefined ? { progress: progress.channel } : {}),
    }) as ActionInvocation<Output, Id, Behavior>;
  }

  #settle<Id extends string>(
    transition: ActionTransitionRef<Id>,
    input: ActionEffectSettlementInput,
  ): ActionEffectSettlement<Id> {
    return this.#ledger.settle(transition, input);
  }

  /**
   * Run a definition's authored `settle.onReturn` verdict through the ONE
   * settle funnel — every gate a hand-wired observer's verdict meets. The
   * reader is app code and instrumentation by law: a throw, a thenable, or a
   * verdict a gate refuses goes to `onInvocationError`, and the effect stays
   * unverified. The application's return value and invocation status are
   * already recorded and never touched here.
   */
  #judgeReturn<Output, Id extends string>(
    transition: ActionTransitionRef<Id>,
    onReturn: NonNullable<TransitionEffectContract['onReturn']>,
    outcome: ActionReturnOutcome<Output, Id>,
    report: (error: unknown) => void,
  ): void {
    try {
      const verdict: unknown = Reflect.apply(onReturn, undefined, [outcome]);
      if (verdict === undefined) return;
      if (isThenable(verdict)) {
        silenceRejectedThenable(verdict);
        throw new TypeError(
          `hcifootprint: settle.onReturn for transition '${transition.transitionId}' must return its verdict synchronously, not a Promise/thenable. Return undefined and settle from onInvocation when the proof arrives later.`,
        );
      }
      this.#settle(transition, verdict as ActionEffectSettlementInput);
    } catch (error) {
      report(error);
    }
  }
}
