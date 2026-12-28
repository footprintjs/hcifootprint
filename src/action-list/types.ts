/**
 * What this folder needs of an action list, by shape. FootTrail's list fits it, and nothing of FootTrail is imported:
 * whoever wants only HCIFootprint installs nothing more. Its functions are called on their own, without `this`.
 */
import type { FireResult, FireSettlement, Principal } from '../atom/types.js';

/** The names that changed, with their new values. */
export type Changes = Readonly<Record<string, unknown>>;

/** Names of the state. They are texts. It says `any` so that a list whose own state has a type fits too. */
type Names = readonly any[];

export interface ListActor {
  readonly kind: Principal;
}

/** What somebody does, as it stands in the list. It can say another end later, and the last one counts. */
export interface ListStep {
  readonly by: ListActor;
  /** Who said yes to it, by the word of the page and never of a model. */
  readonly approved?: ListActor;
  landed(changes: Changes): void;
  /** Without `changes`, nobody said what changed. `{}` says: nothing more. */
  done(changes?: Changes): void;
  failed(error: unknown, changes?: Changes): void;
  noAnswer(why: string, changes?: Changes): void;
}

/** What a press gives back: the session's refusal, or how the press came to rest. */
export type PressAnswer = Extract<FireResult, { ok: false }> | FireSettlement;

/** What a press has come to, in the words of the list. No reason in it is ever empty: that could count as nothing said. */
export interface ListEnding {
  readonly changes?: Changes;
  readonly failed?: unknown;
  readonly noAnswer?: string;
  readonly refused?: unknown;
  readonly say?: unknown;
}

export interface ListAction {
  readonly does: string;
  readonly takes: unknown;
  readonly reads?: Names;
  readonly writes?: Names;
  readonly needs: (question: { readonly by: ListActor }) => readonly object[];
  readonly check: (question: { readonly input: unknown }) => string | false;
  readonly confirm: (question: { readonly input: unknown }) => string | false;
  readonly noted: (input: unknown) => unknown;
  readonly run: (input: unknown, step: ListStep) => PressAnswer | Promise<PressAnswer>;
  readonly tells: (answer: PressAnswer) => ListEnding;
}

/** Something that was not done through the list. */
export interface ListBeginning {
  readonly by: Principal;
  /** What the action said of itself then. */
  readonly does?: string;
  readonly input?: unknown;
  readonly reads?: Names;
  readonly writes?: Names;
  readonly about?: object;
}

export interface ActionListPort {
  add(name: string, action: ListAction): { remove(): void };
  begin(name: string, options: ListBeginning): ListStep;
  /** `look` is called before the list goes on. `heard` makes it look now. */
  listen(look: () => void): { heard(): void; stop(): void };
}
