/**
 * The loop that the guide prints for a plan of the app itself, taken from the page and run as it stands:
 * it goes on only after a step that worked, presses nothing that is off or not for the app, and signs as the app.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { connectAction, createActionRuntime, defineAction } from '../src/index.js';

const PAGE = new URL('../docs-next/content/docs/actions/live-bindings.mdx', import.meta.url);
const [, printed] = /```ts\n(const port = runtime\.forPrincipal[\s\S]*?)\n```/.exec(readFileSync(PAGE, 'utf8')) ?? [];
const AsyncFunction = (async () => undefined).constructor as FunctionConstructor;
const runThePlan = new AsyncFunction('runtime', 'search', 'refund', String(printed));

interface Hurdle {
  searchFails?: boolean;
  mayInvoke?: ['human'];
  isOff?: boolean;
  /** How often the second one stands on the page. */
  stands?: number;
}
const CASES: [string, Hurdle, string[]][] = [
  ['both, when nothing stands in the way', {}, ['search', 'refund']],
  ['not the second, when the first has failed', { searchFails: true }, ['search']],
  ['not the second, when only a person may press it', { mayInvoke: ['human'] }, ['search']],
  ['not the second, when it is switched off', { isOff: true }, ['search']],
  ['not the second, when it is gone', { stands: 0 }, ['search']],
  ['not the second, when it stands there twice and nobody has said which', { stands: 2 }, ['search']],
];

it.each(CASES)('presses %s', async (_what, { searchFails, mayInvoke, isOff, stands = 1 }, expected) => {
  const pressed: string[] = [];
  const step = (name: string, run: () => void, principal?: { mayInvoke: ['human'] }) =>
    defineAction(name, { does: name, invocation: 'inputless', settle: { writes: [name], reads: ['form'] }, principal, mutate: () => (pressed.push(name), run()) });
  const search = step('search', () => {
    if (searchFails) throw new Error('No.');
  });
  const refund = step('refund', () => undefined, mayInvoke && { mayInvoke });
  const runtime = createActionRuntime();
  connectAction(runtime, search, { node: 'desk', invokedBy: 'user' });
  for (let row = 0; row < stands; row++) connectAction(runtime, refund, { node: 'desk', instance: `${row}`, invokedBy: 'user', enabled: () => !isOff });

  await runThePlan(runtime, search, refund);

  expect(pressed).toEqual(expected);
  expect([...new Set(runtime.transitions().map(({ attribution }) => attribution.principal))]).toEqual(['system']);
});
