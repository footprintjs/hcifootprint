/**
 * THE TRANSCRIPT — one real run of the guarded journey, printed.
 *
 * `npm run example:wizard`. Every line the docs page shows comes out of this
 * script: it drives the same wiring the tests drive, through the two tools a
 * remote model actually holds, and prints what came back. Nothing is
 * hand-written into the page — if the library's words change, this output
 * changes with them and the page is rewritten from it.
 *
 * Deterministic by construction: no clock, no network, no model. The only
 * moving part is the app.
 */
import { createActions, createTrail } from 'foottrailjs';
import type { Heard, Look } from 'foottrailjs';
import { agentTools } from 'foottrailjs/tools';
import { joinActionList } from '../../src/action-list/index.js';
import { lintGraph } from '../../src/testing/lint.js';
import { wireWizard } from './wire.js';
import type { WiredWizard } from './wire.js';

function section(title: string): void {
  console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 74 - title.length))}`);
}

/** The input an action takes as one line — the shape a caller TYPES. */
function shapeOf(takes: unknown): string {
  type Shape = { properties?: Record<string, Shape & { type?: string }>; required?: string[] };
  const lineOf = ({ properties, required = [] }: Shape): string => {
    const parts = Object.entries(properties ?? {}).map(
      ([name, part]) => `${name}${required.includes(name) ? '' : '?'}: ${part.properties ? lineOf(part) : (part.type ?? 'any')}`,
    );
    return parts.length > 0 ? `{ ${parts.join(', ')} }` : '{}';
  };
  return lineOf(takes as Shape);
}

/** What a look says of the actions, small enough to read. */
function showActions({ offers, notNow }: Pick<Look, 'offers' | 'notNow'>): void {
  for (const { action, takes } of offers) console.log(`  ${action.padEnd(24)} ${shapeOf(takes)}`);
  for (const { why, actions } of notNow) console.log(`  not now: ${actions.join(', ')} — ${JSON.stringify(why)}`);
}

/** What the map checker says of the pages. */
function showPages({ graph }: Pick<WiredWizard, 'graph'>): void {
  const findings = lintGraph(graph, { startPage: 'wizard' }).filter(({ page }) => page !== undefined);
  if (findings.length === 0) console.log('  each page can be reached and left');
  for (const { code, message } of findings) console.log(`  ${code}: ${message}`);
}

async function main(): Promise<void> {
  const wired = wireWizard();
  const list = createActions(createTrail());
  joinActionList(wired.session, list);
  const { turn } = agentTools(list.agent(), (question) => {
    console.log(`the person is asked: ${question.join(' ')}? — and says yes`);
    return 'user';
  });

  /** One call of the model. Prints the answer, and what can be done now that it did not know of. */
  const ask = async (action: string, payload?: object): Promise<void> => {
    const [answer] = await turn([{ name: 'ask', input: { action, input: { payload } } }]);
    const { now, ...heard } = answer as Heard & { now?: Look };
    console.log(JSON.stringify(heard));
    if (now?.offers.length || now?.notNow.length) {
      console.log('now:');
      showActions(now);
    }
  };
  /** What the session has written down about the press that came last. */
  const showRecord = async (): Promise<void> => {
    const { id, effectVerified } = wired.session.transitions().filter(({ cause }) => cause.kind === 'fired').at(-1)!;
    const { effectStatus, outcome, verifyHeld } = await wired.session.settlementOf(id);
    console.log('the record says:', JSON.stringify({ effectStatus, outcome, effectVerified, verifyHeld }));
  };

  section('turn 1 · the model looks');
  const [seen] = (await turn([{ name: 'look' }])) as Look[];
  console.log('state:', JSON.stringify(seen!.state));
  showActions(seen!);

  section('beside it · how far the journey is, for the app to read');
  for (const { affordanceId, status } of wired.session.journeyPlan('new-project').steps) {
    console.log(`  ${affordanceId.padEnd(24)} ${status}`);
  }

  section('turn 2 · it reaches for Next while the button is greyed');
  await ask('wizard.next-to-review');

  section('turn 3 · it names the project — and the app agrees it happened');
  await ask('wizard.name-it', { name: 'Ion channel screen' });

  section('turn 4 · it picks a recipe the app does not have');
  await ask('wizard.pick-recipe', { recipe: 'not-a-recipe' });
  await showRecord();

  section('turn 5 · it picks a real one, and Next un-greys');
  await ask('wizard.pick-recipe', { recipe: 'dose-response' });

  section('turn 6 · Next, through the app’s own router — no handler anywhere');
  await ask('wizard.next-to-review');
  await showRecord();
  console.log(`the app’s own router is at ${wired.app.path}`);

  section('turn 7 · the last step needs a yes: a person is asked, and then it runs');
  await ask('review.create-project');

  section('what the record says to whoever looks next');
  for (const { by, step, approvedBy, ended } of list.agent().look().happened) {
    console.log(`  ${step.padEnd(26)} by ${by}: ${ended}${approvedBy ? `, with the yes of the ${approvedBy}` : ''}`);
  }

  section('the pages, as the map checker sees them');
  showPages(wired);

  section('CONTROL · the same wizard, built without the crossLinks spine');
  const spineless = wireWizard({ crossLinks: false });
  showPages(spineless);

  wired.detach();
  spineless.detach();
}

void main();
