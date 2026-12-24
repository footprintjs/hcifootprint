/**
 * proof — what a definition says about its own function: the stages it reports,
 * the kind of value that proves its effect, and its verdict on its own return.
 *
 * Everything else about the action is on its card.
 * @internal
 */
import { captureAuthoredRecord, defineFrozenField, freezeAuthoredTree, isPlainRecord } from '../card/authored.js';
import { GraphValidationError } from '../graph/guards.js';
import type { ActionInvocationMode } from './types.js';
import type { ActionProgressDeclaration, ActionProof } from './settle-types.js';

const PROOF_FIELDS = new Set(['progress', 'evidence', 'onReturn']);
/** Facts a definition used to repeat. Each now has one home, and the refusal names it. */
const CARD_FACTS = new Set(['writes', 'reads', 'goTo', 'verify', 'observability']);
const PROGRESS_FIELDS = new Set(['stages', 'required']);
const EVIDENCE_FIELDS = new Set(['kind']);

/** The `settle` a definition was given, detached from its author, or why it cannot be one. */
export function captureProof(owner: string, authored: unknown): ActionProof | undefined {
  if (authored === undefined) return undefined;
  refuseCardFacts(`${owner}: settle`, authored, CARD_FACTS);
  const captured = captureAuthoredRecord(`${owner}: settle`, authored, PROOF_FIELDS);
  const proof: Record<string, unknown> = {};
  if (captured.progress !== undefined) {
    const progress = captureAuthoredRecord(`${owner}: settle.progress`, captured.progress, PROGRESS_FIELDS);
    defineFrozenField(proof, 'progress', freezeAuthoredTree(progress, `${owner}: settle.progress`));
  }
  if (captured.evidence !== undefined) {
    defineFrozenField(proof, 'evidence', captureAuthoredRecord(`${owner}: settle.evidence`, captured.evidence, EVIDENCE_FIELDS));
  }
  if (captured.onReturn !== undefined) defineFrozenField(proof, 'onReturn', captured.onReturn);
  if (Object.keys(proof).length === 0) {
    throw new GraphValidationError(`${owner}: settle must declare at least one clause; omit the group when it has none.`);
  }
  return Object.freeze(proof) as ActionProof;
}

/** A fact that belongs on the card, written where it cannot be read. */
export function refuseCardFacts(owner: string, authored: unknown, facts: ReadonlySet<string>): void {
  if (typeof authored !== 'object' || authored === null) return;
  const fact = Object.keys(authored).find((key) => facts.has(key));
  if (fact === undefined) return;
  throw new GraphValidationError(
    `${owner} declares '${fact}'. That is a fact about the action, so it is written once, on its card: ` +
      `actionCard(id, { … }). A definition adds the function and how it proves it worked.`,
  );
}

export function validateProof(owner: string, proof: ActionProof | undefined, invocation: ActionInvocationMode): void {
  validateProgressDeclaration(owner, proof?.progress, invocation);
  validateEvidenceDeclaration(owner, proof?.evidence);
  validateOnReturn(owner, proof?.onReturn, invocation);
}

function validateProgressDeclaration(
  owner: string,
  progress: ActionProgressDeclaration | undefined,
  invocation: ActionInvocationMode,
): void {
  if (progress === undefined) return;
  if (
    typeof progress !== 'object' ||
    progress === null ||
    Array.isArray(progress) ||
    !isPlainRecord(progress)
  ) {
    throw new GraphValidationError(
      `${owner}: settle.progress must be a plain { stages, required? } declaration.`,
    );
  }
  for (const key of Reflect.ownKeys(progress)) {
    if (key !== 'stages' && key !== 'required') {
      throw new GraphValidationError(
        `${owner}: settle.progress declares unknown field '${String(key)}'.`,
      );
    }
  }
  if (
    !Array.isArray(progress.stages) ||
    progress.stages.length === 0 ||
    progress.stages.some(
      (stage) => typeof stage !== 'string' || stage.trim().length === 0,
    )
  ) {
    throw new GraphValidationError(
      `${owner}: settle.progress.stages must be a non-empty array of non-empty stage strings.`,
    );
  }
  if (new Set(progress.stages).size !== progress.stages.length) {
    throw new GraphValidationError(
      `${owner}: settle.progress.stages must be unique; one stage identity may be declared only once.`,
    );
  }
  if (
    progress.required !== undefined &&
    typeof progress.required !== 'boolean'
  ) {
    throw new GraphValidationError(
      `${owner}: settle.progress.required must be true or false when supplied.`,
    );
  }
  if (invocation === 'host') {
    throw new GraphValidationError(
      `${owner}: host invocation cannot declare settle.progress because an exact host continuation has no lifecycle parameter. Use scalar/inputless mutation or report the host occurrence without progress.`,
    );
  }
}

function validateOnReturn(
  owner: string,
  onReturn: unknown,
  invocation: ActionInvocationMode,
): void {
  if (onReturn === undefined) return;
  if (typeof onReturn !== 'function') {
    throw new GraphValidationError(
      `${owner}: settle.onReturn must be a function (outcome) => settlement | undefined.`,
    );
  }
  if (invocation === 'host') {
    throw new GraphValidationError(
      `${owner}: host invocation cannot declare settle.onReturn — a host continuation runs the listener, not mutate, so there is no definition-owned return to judge. Settle it from onInvocation instead.`,
    );
  }
}

function validateEvidenceDeclaration(owner: string, evidence: unknown): void {
  if (evidence === undefined) return;
  if (
    typeof evidence !== 'object' ||
    evidence === null ||
    Array.isArray(evidence) ||
    !isPlainRecord(evidence)
  ) {
    throw new GraphValidationError(
      `${owner}: settle.evidence must be a plain { kind } declaration.`,
    );
  }
  for (const key of Reflect.ownKeys(evidence)) {
    if (!EVIDENCE_FIELDS.has(key as string)) {
      throw new GraphValidationError(
        `${owner}: settle.evidence declares unknown field '${String(key)}'. It names the governed kind only — the schema lives on the kind, in the catalog.`,
      );
    }
  }
  const kind = (evidence as { readonly kind?: unknown }).kind;
  if (typeof kind !== 'string' || kind.trim().length === 0) {
    throw new GraphValidationError(
      `${owner}: settle.evidence.kind must be a non-empty kind string.`,
    );
  }
}

