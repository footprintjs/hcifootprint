/**
 * connection-builder — the ~700-line heart of connect(), as its own unit.
 *
 * This is where one live connection is assembled: options captured exactly
 * once, the binding registered, and the closure web built — attach, update,
 * disconnect, the invocation doors — all sharing per-connection state BY
 * DESIGN. The closures cannot be split further without turning shared
 * locals into a context object, which would be a rewrite wearing a
 * refactor's clothes; what CAN be separated is this whole unit from the
 * runtime, which now hands it a narrow core of capabilities instead of
 * hosting it inside a 2,600-line class.
 *
 * `ConnectionCore` is that seam: everything the builder may do to the
 * runtime, spelled out. A capability not listed here is a capability the
 * builder provably does not use.
 * @internal
 */
import type { Binding, Principal } from '../atom/types.js';
import type {
  ActionBindingRef,
  ActionConnection,
  ActionContractActivation,
  ActionDefinitionRecord,
  ActionEffectSettlement,
  ActionEffectSettlementInput,
  ActionInputRef,
  ActionInputSchemaAdapter,
  ActionInputSource,
  ActionInvocation,
  ActionInvocationInput,
  ActionInvocationMode,
  ActionObservedInvocation,
  ActionBindingUpdate,
  BindingProjection,
  ActionOfferRef,
  ActionTransitionRef,
  BindingCoverage,
  ConnectActionOptions,
  DefinedAction,
  ReadonlyActionDefinitionContract,
} from './types.js';
import type { ActionHandler, ActionRegistry, BindingRegistration } from '../registry/registry.js';
import { COVERAGE_RANK, NO_BINDINGS } from './stored.js';
import type { AttachedFacts, CachedOffer, MutableBindingFacts, RuntimeBindingInvoker, TransitionEffectContract } from './stored.js';
import { assertContractActivation, assertHumanReporting, assertOptionalReader, hasEvidenceBearingSettlement } from './authoring.js';
import { assertInvokedBy, declared } from './principals.js';
import { assertNotAgent, joinedCopy, reportedRun } from './session-seat.js';
import type { ActionSession, AdmittedAct } from '../traverse/joined-actions.js';
import { assertBindingCoverage } from './coverage.js';
import { readEnabled } from './binding-facts.js';
import { captureInputValidationSchema, evidenceContractFor, resolveEvidenceValidation, resolveInputValidation, validateActionInput } from './input-validation.js';
import { freezeBindings } from './declarations.js';
import { captureObserver, reportObserverError } from './observer-capture.js';
import { takesNoInput } from '../traverse/expects.js';

type FirstParameter<F extends (...args: any[]) => any> =
  Parameters<F> extends [] ? undefined : Parameters<F>[0];

/** Everything the builder may do to the runtime — the whole seam, spelled out. */
export interface ConnectionCore {
  /** The session every connection here is joined to, if the runtime was given one. */
  readonly session: ActionSession | undefined;
  /** Name the session row that recorded the same act. */
  link(transition: ActionTransitionRef, sessionTransitionId: string): void;
  readonly registry: ActionRegistry;
  readonly definitions: Map<string, DefinedAction>;
  readonly definitionRecords: Map<string, ActionDefinitionRecord>;
  readonly invokers: Map<string, RuntimeBindingInvoker>;
  readonly inputSchemaAdapter: ActionInputSchemaAdapter | undefined;
  readonly contractActivation: ActionContractActivation;
  /** The mounted catalog's schema for a kind, or undefined. */
  kindSchema(kind: string): unknown;
  /** The live declared context holding this id for ANOTHER callable. */
  contextClaimOn(definitionId: string, definition: unknown): string | undefined;
  nextBindingSequence(): number;
  newInputRef<Source extends ActionInputSource>(
    source: Source,
  ): ActionInputRef<Source>;
  settle<Id extends string>(
    transition: ActionTransitionRef<Id>,
    input: ActionEffectSettlementInput,
  ): ActionEffectSettlement<Id>;
  requireCurrent(
    binding: ActionBindingRef,
    expected: BindingRegistration,
    phase: string,
  ): BindingRegistration;
  invalidateOffers(binding: ActionBindingRef): void;
  validateOffer<Id extends string>(
    binding: ActionBindingRef<Id>,
    offer: ActionOfferRef<Id> | undefined,
    registration: BindingRegistration,
    enabled: boolean | undefined,
  ): CachedOffer | undefined;
  invoke<
    Output,
    Id extends string,
    Behavior extends 'mutation' | 'host-continuation',
  >(
    binding: ActionBindingRef<Id>,
    handler: ActionHandler,
    hasInput: boolean,
    input: unknown,
    offer: ActionOfferRef<Id> | undefined,
    behavior: Behavior,
    invocationInput: Behavior extends 'host-continuation'
      ? Extract<ActionInvocationInput, { readonly source: 'host' }>
      : Exclude<ActionInvocationInput, { readonly source: 'host' }>,
    coverage: BindingCoverage,
    phase: 'handler' | 'preflight',
    verificationDeclared: boolean,
    progressDeclaration:
      | NonNullable<ReadonlyActionDefinitionContract['settle']>['progress']
      | undefined,
    reportInstrumentationError: (error: unknown) => void,
    invokedBy?: Principal,
    effect?: TransitionEffectContract,
  ): ActionInvocation<Output, Id, Behavior>;
}

export function buildConnection<
  F extends (...args: any[]) => any,
  Id extends string,
  Mode extends ActionInvocationMode,
>(
  core: ConnectionCore,
  definition: DefinedAction<F, Id, Mode>,
  options: ConnectActionOptions<
    FirstParameter<F>,
    Awaited<ReturnType<F>>,
    Id
  >,
  record: ActionDefinitionRecord<Id, Mode>,
):
  | ActionConnection<F, Id, true, Mode>
  | ActionConnection<F, Id, false, Mode> {
    if (
      options === null ||
      typeof options !== 'object' ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        'hcifootprint: connectAction() needs a binding options record.',
      );
    }
    // Application options may be supplied through accessors or proxies. Read
    // every field exactly once, then validate and retain only these captured
    // values so one connection can never combine different answers.
    const node = options.node;
    const instance = options.instance;
    const input = options.input;
    const enabled = options.enabled;
    const busy = options.busy;
    const coverage = options.coverage;
    const locators = options.locators;
    const humanReporting = options.humanReporting;
    const onInvocation = options.onInvocation;
    const onInvocationError = options.onInvocationError;
    const invokedBy = options.invokedBy as Principal | undefined;

    if (typeof node !== 'string' || node.trim().length === 0) {
      throw new TypeError(
        'hcifootprint: connectAction() needs a non-empty node path.',
      );
    }
    if (instance !== undefined && typeof instance !== 'string') {
      throw new TypeError(
        'hcifootprint: connectAction() instance must be an opaque string when supplied.',
      );
    }
    assertOptionalReader(input, 'input', 'connectAction()');
    assertOptionalReader(enabled, 'enabled', 'connectAction()');
    assertOptionalReader(busy, 'busy', 'connectAction()');
    assertOptionalReader(onInvocation, 'onInvocation', 'connectAction()');
    assertOptionalReader(
      onInvocationError,
      'onInvocationError',
      'connectAction()',
    );
    assertHumanReporting(humanReporting, 'connectAction()');
    assertInvokedBy(record, invokedBy);
    assertNotAgent(core.session, invokedBy, 'connectAction() invokedBy');
    const initialCoverage = coverage ?? 'executable';
    assertBindingCoverage(initialCoverage, 'connectAction()');
    const validationSchema = captureInputValidationSchema(
      record.contract.inputSchema,
    );
    const inputValidation = resolveInputValidation(
      validationSchema,
      core.inputSchemaAdapter,
    );
    const evidenceDeclaration = record.contract.settle?.evidence;
    const evidenceSchema =
      evidenceDeclaration === undefined
        ? undefined
        : core.kindSchema(evidenceDeclaration.kind);
    const evidenceValidation = resolveEvidenceValidation(
      evidenceSchema,
      core.inputSchemaAdapter,
    );
    assertContractActivation(
      record.ref.definitionId,
      record.contract,
      core.contractActivation,
      inputValidation,
      evidenceValidation === 'disclosure'
        ? evidenceDeclaration?.kind
        : undefined,
    );
    const verificationDeclared = hasEvidenceBearingSettlement(
      record.contract.settle,
    );
    const canonical = core.definitions.get(record.ref.definitionId);
    if (canonical !== undefined && canonical !== definition) {
      throw new TypeError(
        `hcifootprint: definition '${record.ref.definitionId}' already belongs to another callable in this runtime. Reuse the original defineAction() result or create a new runtime generation.`,
      );
    }
    // A live declared context holding this id for ANOTHER callable would
    // become certain never to fold it the moment this one took the id —
    // refused here, before anything is registered (declared-context.ts ·
    // DeclaredContexts.claimOn).
    const claimant = core.contextClaimOn(record.ref.definitionId, definition);
    if (claimant !== undefined) {
      throw new TypeError(
        `hcifootprint: definition '${record.ref.definitionId}' is declared into live context '${claimant}' by another callable. A runtime connects one callable per id, so connecting this one would leave '${claimant}' certain never to fold it. Connect the exact defineAction() result the context was declared with, or retire '${claimant}' first.`,
      );
    }

    const binding = Object.freeze({
      kind: 'action-binding' as const,
      bindingId: `binding#${core.nextBindingSequence()}`,
      definition: record.ref,
      node,
      ...(instance !== undefined ? { instance } : {}),
    });
    const onReturn = record.contract.settle?.onReturn;
    const effectContract: TransitionEffectContract = Object.freeze({
      ...(evidenceDeclaration !== undefined
        ? {
            evidence: evidenceContractFor(
              binding,
              evidenceDeclaration.kind,
              evidenceSchema,
              core.inputSchemaAdapter,
              evidenceValidation,
            ),
          }
        : {}),
      ...(onReturn !== undefined ? { onReturn } : {}),
    });
    const base: MutableBindingFacts<FirstParameter<F>> = {
      coverage: initialCoverage,
      locators: locators === undefined ? NO_BINDINGS : freezeBindings(locators),
      ...(input !== undefined ? { input } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
      ...(busy !== undefined ? { busy } : {}),
      ...(humanReporting !== undefined ? { humanReporting } : {}),
    };
    const inputReaderPresent = base.input !== undefined;
    const invocationMode = record.contract.invocation;
    if (inputReaderPresent && invocationMode !== 'scalar') {
      throw new TypeError(
        `hcifootprint: action definition '${record.ref.definitionId}' declares invocation: '${invocationMode}' and cannot connect a scalar input reader.`,
      );
    }
    const definitionTakesNoInput = invocationMode === 'inputless';

    let connected = true;
    let attachmentSequence = 0;
    let attachment: AttachedFacts | undefined;
    const runtime = core;
    // Before anything is registered: a control the session refuses leaves no trace.
    const seat = core.session?.joinAction(
      joinedCopy({
        binding,
        definition: definition as unknown as DefinedAction,
        record,
        base: base as MutableBindingFacts<unknown>,
        attached: () => attachment,
        report: (error) => reportObserverError(onInvocationError, error),
        perform: (act) => performAdmitted(act),
      }),
    );

    core.registry.registerBinding(
      binding.bindingId,
      binding,
      definition as unknown as ActionHandler,
      true,
      undefined,
      {
        coverage: base.coverage,
        attached: false,
        locators: base.locators,
        ...(base.input !== undefined ? { input: base.input } : {}),
        ...(base.enabled !== undefined ? { readEnabled: base.enabled } : {}),
        ...(base.busy !== undefined ? { readBusy: base.busy } : {}),
        ...(base.humanReporting !== undefined
          ? { humanReporting: base.humanReporting }
          : {}),
      },
    );
    // Definition identity is canonical for this runtime generation, including
    // after every live binding disconnects and while transitions remain.
    core.definitions.set(record.ref.definitionId, definition);
    core.definitionRecords.set(record.ref.definitionId, record);

    // The registry is private to this runtime, and the ONLY removal of this
    // binding's row is `disconnect`, which clears `connected` first — so a
    // connected binding always has its row, and one refusal covers both.
    const assertConnected = (): BindingRegistration => {
      const registration = connected
        ? core.registry.registrationFor(binding)
        : undefined;
      if (registration === undefined) {
        throw new Error(
          `hcifootprint: binding '${binding.bindingId}' is disconnected.`,
        );
      }
      return registration;
    };

    // Every caller has just proven the binding connected: attach/update/touch
    // through assertConnected + requireCurrent, and a detach only reaches this
    // while its own attachment is current — `disconnect` clears that first.
    const sync = (forceRevision = false): void => {
      const effective = attachment;
      const changed = core.registry.updateBinding(binding, {
        coverage: effective?.coverage ?? base.coverage,
        attached: effective !== undefined,
        locators: effective?.locators ?? base.locators,
        humanReporting: effective?.humanReporting ?? base.humanReporting,
        input: base.input,
        readEnabled: base.enabled,
        readBusy: base.busy,
      });
      if (forceRevision && !changed) core.registry.touchBinding(binding);
      if (changed || forceRevision) runtime.invalidateOffers(binding);
      seat?.refresh();
    };

    const publishInvocation = <
      Output,
      Behavior extends 'mutation' | 'host-continuation',
    >(
      invocation: ActionInvocation<Output, Id, Behavior>,
      observer: typeof onInvocation,
      reportInstrumentationError: (error: unknown) => void,
    ): ActionInvocation<Output, Id, Behavior> => {
      if (observer === undefined) return invocation;
      const settlement = Object.freeze({
        binding,
        settle: (effect: ActionEffectSettlementInput) =>
          runtime.settle(invocation.transition, effect),
      });
      try {
        void Promise.resolve(
          observer(
            invocation as ActionObservedInvocation<
              Awaited<ReturnType<F>>,
              unknown,
              Id
            >,
            settlement,
          ),
        ).catch(reportInstrumentationError);
      } catch (error) {
        reportInstrumentationError(error);
      }
      return invocation;
    };

    const openInvocation = <
      Behavior extends 'mutation' | 'host-continuation',
      Output = Awaited<ReturnType<F>>,
    >(
      handler: ActionHandler,
      hasInput: boolean,
      input: unknown,
      offer: ActionOfferRef<Id> | undefined,
      behavior: Behavior,
      invocationInput: Behavior extends 'host-continuation'
        ? Extract<ActionInvocationInput, { readonly source: 'host' }>
        : Exclude<ActionInvocationInput, { readonly source: 'host' }>,
      coverage: BindingCoverage,
      phase: 'handler' | 'preflight' = 'handler',
      admitted?: AdmittedAct,
    ): ActionInvocation<Output, Id, Behavior> => {
      let sessionRow = admitted?.transitionId;
      const actor = admitted?.principal ?? seat?.actor();
      // A call refused before the function started is not an act.
      const run =
        seat === undefined || phase === 'preflight'
          ? handler
          : reportedRun(seat, handler, {
              principal: actor ?? offer?.principal ?? invokedBy ?? 'unknown',
              // A host listener is using whatever its event carries, which the
              // control's own reader may not have caught up with.
              input: behavior === 'mutation' || definitionTakesNoInput ? { known: true, value: input } : { known: false },
              filed: (transitionId) => (sessionRow = transitionId),
            });
      const errorSink = captureObserver(onInvocationError);
      const reportInstrumentationError = (error: unknown): void =>
        reportObserverError(errorSink, error);
      const observer = captureObserver(
        onInvocation,
        reportInstrumentationError,
      );
      const invocation = runtime.invoke<Output, Id, Behavior>(
        binding,
        run,
        hasInput,
        input,
        offer,
        behavior,
        invocationInput,
        coverage,
        phase,
        verificationDeclared,
        record.contract.settle?.progress,
        reportInstrumentationError,
        actor === undefined ? invokedBy : declared(actor),
        effectContract,
      );
      if (sessionRow !== undefined) runtime.link(invocation.transition, sessionRow);
      return publishInvocation(
        invocation,
        observer,
        reportInstrumentationError,
      );
    };

    /** A call that throws the schema's refusal of this input, or nothing when it is accepted. */
    const inputRefusal = (
      input: unknown,
      source: 'bound' | 'caller',
    ): ActionHandler | undefined => {
      try {
        validateActionInput(
          binding,
          validationSchema,
          input,
          source,
          runtime.inputSchemaAdapter,
          inputValidation,
        );
        return undefined;
      } catch (error) {
        return () => {
          throw error;
        };
      }
    };

    /**
     * Run a fire the session admitted, on exactly the input it was admitted
     * with: nothing is read again here, because the gates judged that value.
     */
    const performAdmitted = async (act: AdmittedAct): Promise<unknown> => {
      const registration = assertConnected();
      const source = registration.input === undefined ? 'caller' : 'bound';
      const refusal = inputRefusal(act.payload, source);
      const outcome = await openInvocation(
        refusal ?? registration.handler,
        refusal === undefined && !definitionTakesNoInput,
        act.payload,
        undefined,
        'mutation',
        definitionTakesNoInput
          ? Object.freeze({ source: 'none', provided: false })
          : (Object.freeze({
              source,
              provided: true,
              ref: runtime.newInputRef(source),
            }) as Exclude<ActionInvocationInput, { readonly source: 'host' }>),
        registration.coverage,
        refusal === undefined ? 'handler' : 'preflight',
        act,
      ).whenInvoked;
      if (outcome.status === 'performed') return outcome.produced;
      throw outcome.error;
    };

    const invokeSelected = (
      hasExplicitInput: boolean,
      input: FirstParameter<F> | undefined,
      offered: ActionOfferRef<Id> | undefined,
    ): ActionInvocation<Awaited<ReturnType<F>>, Id, 'mutation'> => {
      let registration = assertConnected();
      let enabled: boolean | undefined;
      try {
        enabled = readEnabled(registration);
        registration = runtime.requireCurrent(
          binding,
          registration,
          'reading enabledness',
        );
      } catch (error) {
        runtime.invalidateOffers(binding);
        throw error;
      }
      if (enabled === false) {
        runtime.invalidateOffers(binding);
        throw new Error(
          `hcifootprint: binding '${binding.bindingId}' is disabled.`,
        );
      }
      if (COVERAGE_RANK[registration.coverage] < COVERAGE_RANK.executable) {
        throw new Error(
          `hcifootprint: binding '${binding.bindingId}' is not executable (coverage: ${registration.coverage}).`,
        );
      }
      const selectedOffer = runtime.validateOffer(
        binding,
        offered,
        registration,
        enabled,
      );

      let capturedInput = input;
      let hasInput = hasExplicitInput;
      let inputRef:
        | ActionInputRef<'bound'>
        | ActionInputRef<'caller'>
        | undefined;
      // A 'bound' or 'none' offer never arrives here with a payload: the
      // principal port refuses that before the invoker is asked
      // (connection.ts · #invokeOffer), and the direct door selects no offer.
      // So a 'none' offer matches no arm below and captures nothing.
      if (selectedOffer?.offer.inputMode === 'bound') {
        capturedInput = selectedOffer.capturedInput as FirstParameter<F>;
        hasInput = true;
        inputRef = selectedOffer.offer.input;
      } else if (offered === undefined && registration.input !== undefined) {
        if (hasExplicitInput) {
          throw new TypeError(
            `hcifootprint: binding '${binding.bindingId}' owns a bound input reader; invoke it without a replacement payload.`,
          );
        }
        try {
          capturedInput = registration.input() as FirstParameter<F>;
        } catch (error) {
          registration = runtime.requireCurrent(
            binding,
            registration,
            'reading input',
          );
          return openInvocation(
            () => {
              throw error;
            },
            false,
            undefined,
            undefined,
            'mutation',
            Object.freeze({ source: 'bound', provided: false }),
            registration.coverage,
            'preflight',
          );
        }
        hasInput = true;
        inputRef = runtime.newInputRef('bound');
        registration = runtime.requireCurrent(
          binding,
          registration,
          'reading input',
        );
      } else if (hasExplicitInput) {
        inputRef = runtime.newInputRef('caller');
      }
      if (
        invocationMode === 'scalar' &&
        selectedOffer?.offer.inputMode !== 'bound' &&
        registration.input === undefined &&
        !hasExplicitInput
      ) {
        throw new TypeError(
          `hcifootprint: scalar action '${record.ref.definitionId}' requires exactly one deliberate input payload slot. Pass undefined explicitly when undefined is the intended value.`,
        );
      }
      const invocationInput: ActionInvocationInput =
        inputRef?.source === 'bound'
          ? Object.freeze({ source: 'bound', provided: true, ref: inputRef })
          : inputRef?.source === 'caller'
            ? Object.freeze({ source: 'caller', provided: true, ref: inputRef })
            : // No input ref is left only for an input-free call: an open
              // offer and a scalar direct call always carry a payload by now
              // (the port and the scalar check above refuse one without).
              Object.freeze({ source: 'none', provided: false });
      // A bound offer already validated this exact retained value when it was
      // minted. Do not execute an application-owned validator a second time at
      // invocation; open and direct doors still validate at their ingress.
      if (selectedOffer?.offer.inputMode !== 'bound') {
        const refusal = inputRefusal(
          capturedInput,
          inputRef?.source === 'bound' ? 'bound' : 'caller',
        );
        try {
          registration = runtime.requireCurrent(
            binding,
            registration,
            'validating input',
          );
        } catch (error) {
          runtime.invalidateOffers(binding);
          throw error;
        }
        if (refusal !== undefined) {
          return openInvocation(
            refusal,
            false,
            undefined,
            selectedOffer?.offer.ref as ActionOfferRef<Id> | undefined,
            'mutation',
            invocationInput,
            registration.coverage,
            'preflight',
          );
        }
      }
      return openInvocation(
        registration.handler,
        hasInput,
        capturedInput,
        selectedOffer?.offer.ref as ActionOfferRef<Id> | undefined,
        'mutation',
        invocationInput,
        registration.coverage,
      );
    };

    const assertDirectScalarDoor = (payloadSlots: number): void => {
      if (payloadSlots > 1) {
        throw new TypeError(
          'hcifootprint: direct action invocation accepts at most one payload slot; use invokeContinuation() for a host listener with several arguments.',
        );
      }
      if (invocationMode === 'host') {
        throw new TypeError(
          `hcifootprint: action definition '${record.ref.definitionId}' is host-only and cannot use the direct invocation door; use invokeContinuation().`,
        );
      }
      if (invocationMode === 'inputless' && payloadSlots > 0) {
        throw new TypeError(
          `hcifootprint: inputless action definition '${record.ref.definitionId}' cannot receive a payload slot.`,
        );
      }
    };

    const connection: ActionConnection<F, Id, true, Mode> = {
      definition: record.ref,
      binding,
      attach: (projection: BindingProjection) => {
        const beforeProjection = assertConnected();
        if (projection === null || typeof projection !== 'object') {
          throw new TypeError(
            'hcifootprint: attach() needs an already-resolved interactive host.',
          );
        }
        const interactive = projection.interactive;
        const valueElement = projection.valueElement;
        const projectedCoverage = projection.coverage;
        const projectedLocators = projection.locators;
        const projectedHumanReporting = projection.humanReporting;
        if (
          interactive === null ||
          (typeof interactive !== 'object' && typeof interactive !== 'function')
        ) {
          throw new TypeError(
            'hcifootprint: attach() needs an already-resolved interactive host.',
          );
        }
        if (
          valueElement !== undefined &&
          (valueElement === null ||
            (typeof valueElement !== 'object' &&
              typeof valueElement !== 'function'))
        ) {
          throw new TypeError(
            'hcifootprint: attach() valueElement must be an object when supplied.',
          );
        }
        assertBindingCoverage(projectedCoverage, 'attach()');
        assertHumanReporting(projectedHumanReporting, 'attach()');
        const frozenLocators =
          projectedLocators === undefined
            ? undefined
            : freezeBindings(projectedLocators);
        runtime.requireCurrent(
          binding,
          beforeProjection,
          'reading the attachment projection',
        );
        const token = (attachmentSequence += 1);
        attachment = {
          token,
          coverage: projectedCoverage,
          ...(frozenLocators !== undefined ? { locators: frozenLocators } : {}),
          ...(projectedHumanReporting !== undefined
            ? { humanReporting: projectedHumanReporting }
            : {}),
        };
        sync(true);
        let detached = false;
        return Object.freeze({
          detach: (): void => {
            if (detached) return;
            detached = true;
            if (attachment?.token !== token) return;
            attachment = undefined;
            sync(true);
          },
        });
      },
      update: (update: ActionBindingUpdate<FirstParameter<F>>) => {
        const beforeUpdate = assertConnected();
        if (
          update === null ||
          typeof update !== 'object' ||
          Array.isArray(update)
        ) {
          throw new TypeError(
            'hcifootprint: update() needs a binding-facts record.',
          );
        }
        const hasInputUpdate = 'input' in update;
        const hasEnabledUpdate = 'enabled' in update;
        const hasBusyUpdate = 'busy' in update;
        const hasLocatorsUpdate = 'locators' in update;
        const hasHumanReportingUpdate = 'humanReporting' in update;
        const nextInput = hasInputUpdate ? update.input : undefined;
        const nextEnabled = hasEnabledUpdate ? update.enabled : undefined;
        const nextBusy = hasBusyUpdate ? update.busy : undefined;
        const nextCoverage = update.coverage;
        const nextLocators = hasLocatorsUpdate ? update.locators : undefined;
        const nextHumanReporting = hasHumanReportingUpdate
          ? update.humanReporting
          : undefined;

        if (hasInputUpdate) {
          if (nextInput === undefined) {
            throw new TypeError(
              `hcifootprint: binding '${binding.bindingId}' cannot remove its input reader through update(); reconnect to change that capability.`,
            );
          }
          assertOptionalReader(nextInput, 'input', 'update()');
        }
        if (hasEnabledUpdate) {
          assertOptionalReader(nextEnabled, 'enabled', 'update()');
        }
        if (hasBusyUpdate) {
          assertOptionalReader(nextBusy, 'busy', 'update()');
        }
        if (hasHumanReportingUpdate) {
          assertHumanReporting(nextHumanReporting, 'update()');
        }
        if (nextCoverage !== undefined) {
          assertBindingCoverage(nextCoverage, 'update()');
        }
        const frozenLocators = hasLocatorsUpdate
          ? nextLocators === undefined
            ? NO_BINDINGS
            : freezeBindings(nextLocators)
          : undefined;
        runtime.requireCurrent(
          binding,
          beforeUpdate,
          'reading updated binding facts',
        );

        // Reader presence is stable for this connection's type-state. Replace
        // a reader in place; reconnect to add or remove the input capability.
        if (hasInputUpdate && nextInput !== undefined) {
          if (!inputReaderPresent) {
            throw new Error(
              `hcifootprint: binding '${binding.bindingId}' was connected without an input reader; reconnect to add that capability.`,
            );
          }
          base.input = nextInput;
        }
        if (hasEnabledUpdate) base.enabled = nextEnabled;
        if (hasBusyUpdate) base.busy = nextBusy;
        if (nextCoverage !== undefined) base.coverage = nextCoverage;
        if (hasLocatorsUpdate) {
          base.locators = frozenLocators as readonly Binding[];
        }
        if (hasHumanReportingUpdate) {
          base.humanReporting = nextHumanReporting;
        }
        sync();
      },
      touch: () => {
        assertConnected();
        // Explicitly publish that stable reader identities may now answer from
        // a different committed application generation. No reader is run.
        sync(true);
      },
      invoke: function (input?: FirstParameter<F>) {
        assertDirectScalarDoor(arguments.length);
        return invokeSelected(arguments.length > 0, input, undefined);
      } as ActionConnection<F, Id, true, Mode>['invoke'],
      invokeContinuation: <HostResult>(continuation: () => HostResult) => {
        const registration = assertConnected();
        if (typeof continuation !== 'function') {
          throw new TypeError(
            'hcifootprint: invokeContinuation() needs the exact application continuation.',
          );
        }
        if (COVERAGE_RANK[registration.coverage] < COVERAGE_RANK.executable) {
          throw new Error(
            `hcifootprint: binding '${binding.bindingId}' is not executable (coverage: ${registration.coverage}).`,
          );
        }
        // A host continuation reports an application occurrence that is
        // already happening. Enabledness gates offers/direct protocol invokes;
        // instrumentation must not suppress an existing custom-component
        // listener merely because its app-owned disabled reader says false.
        return openInvocation<'host-continuation', Awaited<HostResult>>(
          continuation as ActionHandler,
          false,
          undefined,
          undefined,
          'host-continuation',
          Object.freeze({ source: 'host', provided: false }),
          registration.coverage,
        );
      },
      settle: (
        transition: ActionTransitionRef<Id>,
        settlement: ActionEffectSettlementInput,
      ) => {
        if (
          transition.binding.bindingId !== binding.bindingId ||
          transition.binding.definition.definitionId !==
            binding.definition.definitionId
        ) {
          throw new Error(
            `hcifootprint: transition '${transition.transitionId}' belongs to another binding.`,
          );
        }
        return runtime.settle(transition, settlement);
      },
      disconnect: () => {
        if (!connected) return;
        connected = false;
        attachment = undefined;
        runtime.invalidateOffers(binding);
        runtime.invokers.delete(binding.bindingId);
        core.registry.unregisterBinding(binding);
        seat?.leave();
        // A disconnected connection remains a settlement capability for its
        // immutable transitions, but it must not retain framework props through
        // committed reader closures.
        base.input = undefined;
        base.enabled = undefined;
        base.busy = undefined;
        base.locators = NO_BINDINGS;
        base.humanReporting = undefined;
      },
    };

    core.invokers.set(binding.bindingId, {
      directScalar: invocationMode !== 'host',
      takesNoInput: definitionTakesNoInput,
      inputSchema: validationSchema,
      inputValidation,
      invoke: (offer, hasExplicitInput, input) => {
        assertDirectScalarDoor(hasExplicitInput ? 1 : 0);
        return invokeSelected(
          hasExplicitInput,
          input as FirstParameter<F> | undefined,
          offer as ActionOfferRef<Id>,
        );
      },
    });

    return Object.freeze(connection);
}
