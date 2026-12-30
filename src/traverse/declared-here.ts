/**
 * declared-here — which declared action a name means to code registering on a node.
 *
 * An action described on a node has that node in its id. A root-level action has a
 * one-word id and the list of pages that offer it, so on those pages the word is
 * its id. On any other page nothing says whether the word means that action or one
 * of the page's own, so the function is not connected, and the app is told: it
 * must not run as an action offered elsewhere, nor appear where the map left it
 * out. A whole dotted id is taken at its word.
 * @internal
 */
import type { Affordance } from '../atom/types.js';
import type { MapNode } from '../tree/types.js';
import { errorText } from './error-text.js';

type Actions = Readonly<Record<string, Affordance>>;
type Place = Pick<MapNode, 'path' | 'page'>;

/** The declared id this name means here: none where nothing declares it, `null` where only other pages offer it. */
export function declaredHere(actions: Actions, { path, page }: Place, name: string): string | null | undefined {
  const completed = `${path}.${name}`;
  if (Object.hasOwn(actions, completed)) return completed;
  if (!Object.hasOwn(actions, name)) return undefined;
  return name.includes('.') || actions[name].on.includes(page) ? name : null;
}

/** What the app is told when an action is declared once more: by the next row, or by a part that was there already. */
export const declaredBefore = (id: string, bySameRow: boolean): string =>
  bySameRow
    ? `hcifootprint: '${id}' is declared more than once, and the newest declaration serves (common cause: a component ` +
      `mounted twice without releasing its handle).`
    : `hcifootprint: '${id}' is declared by more than one row. A person who is asked reads the words of the very row. For the ` +
      `rest the newest one speaks for all rows: what an agent reads of it, what it \`reads\` and \`writes\`, and its ` +
      `conditions. Declare it in the map, and let each row bring only its function.`;

/** What the app is told when a row brings a function for an action, and only another row has said what that does. */
export const saidByAnotherRow = (id: string, row: string | undefined): string =>
  `hcifootprint: Row '${row}' brings a function for '${id}', and only another row has said what that does. So a person who is ` +
  `asked reads just the name of the action, and its button goes when that row leaves. Declare it in the map, and let each ` +
  `row bring only its function.`;

/** What the app is told when the part that declared an action has left, and what another part says of it is no declaration. */
export const noDeclaration = (id: string, error: unknown): string =>
  `hcifootprint: The part that declared '${id}' has left. Another one that brings a function for it cannot take its place, as ` +
  `what it says is no declaration: ${errorText(error)}`;

/** What the app is told when it uses a word that only other pages offer. */
export function offeredElsewhere(actions: Actions, { path, page }: Place, name: string): string {
  const { on, effect } = actions[name];
  const advice =
    effect?.navigatesTo === page
      ? `It leads to '${page}' itself, so there is usually nothing to change. A function of its own belongs on a ` +
        `page that offers it.`
      : `If '${page}' should offer it, add '${page}' to its \`on\`. If it is an action of that page's own, put it on ` +
        `that page in the map, declare it first with registerActions({ actions }), or give it another name.`;
  return (
    `hcifootprint: mount('${path}') uses '${name}', which the map offers on ${on.join(', ')} and not on '${page}'. ` +
    `It is left out there: its function is not connected, and switching it off or marking it busy there does nothing. ` +
    advice
  );
}
