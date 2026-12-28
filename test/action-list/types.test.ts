/** Which lists fit. `npm run typecheck` judges it: a list that does not fit is an error there. */
import { expect, it } from 'vitest';
import type { ActionListPort } from '../../src/action-list/index.js';

interface Desk {
  order?: string;
  paid: string[];
}
type NameIn<State> = keyof State & string;
interface Step<State> {
  by: { kind: 'user' | 'agent' | 'system' | 'unknown' };
  landed(changes: Partial<State>): void;
  done(changes?: Partial<State>): void;
  failed(error: unknown, changes?: Partial<State>): void;
  noAnswer(why: string, changes?: Partial<State>): void;
}
interface Named<State> {
  reads?: readonly NameIn<State>[];
  writes?: readonly NameIn<State>[];
}
/** A list whose state has a type, so its own actions can name nothing else. */
interface TypedList<State> {
  add<Input>(name: string, action: Named<State> & { does: string; run?: (input: Input, step: Step<State>) => unknown }): { remove(): void };
  begin(name: string, options: Named<State> & { by?: string }): Step<State>;
  listen(look: () => void): { heard(): void; stop(): void };
}

it('a list with a typed state fits as well as one without', () => {
  const lists: { typed?: TypedList<Desk>; open?: TypedList<Record<string, unknown>> } = {};
  const fitting: (ActionListPort | undefined)[] = [lists.typed, lists.open];
  expect(fitting).toEqual([undefined, undefined]);
});
