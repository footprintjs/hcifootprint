/**
 * The guarded-journey pattern, proven end to end (Convention 2: examples are
 * mandatory integration tests). Every behaviour the docs page claims is
 * asserted here against the REAL app object the transcript runs on.
 *
 * Mutation proofs, per behaviour:
 * - `when` hiding an out-of-order step: delete it and 'pick-recipe' is offered
 *   (and fires) with no project named — the first two assertions flip.
 * - `enabledWhen`: remove it and the greyed edge carries no `enabled: false`
 *   and the fire is accepted — pre-0.6.0 code has no such field at all.
 * - `verify`: remove it and the silent no-op settles 'performed' with
 *   `verifyHeld` absent, which is exactly the field bug (the agent looped).
 * - `crossLinks`: without it the spine assertions fail on the missing actions,
 *   and the map checker names the pages without a way out.
 * - `input: 'none'`: without it `{ value: '' }` reaches the handler instead of
 *   being refused.
 */
import { createActions, createTrail } from 'foottrailjs';
import type { Refusal } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import type { FireSettlement, GapRecord } from '../../src/index.js';
import { buildNavigationGraph, fromRoutes } from '../../src/index.js';
import { lintGraph } from '../../src/testing/lint.js';
import { PATHS } from './app.js';
import { wireWizard } from './wire.js';

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** An agent of the list, as a model has it. */
function agentOf({ session }: Pick<ReturnType<typeof wireWizard>, 'session'>) {
  const list = createActions(createTrail());
  joinActionList(session, list);
  return list.agent();
}

/** The wizard, and one agent for it. */
function open() {
  const wired = wireWizard();
  return { ...wired, agent: agentOf(wired) };
}

/** The agent looks and asks. The settlement of its press is the only final answer, and the session has it. */
async function askAndSettle(
  { session, agent }: Pick<ReturnType<typeof open>, 'session' | 'agent'>,
  action: string,
  payload?: unknown,
): Promise<FireSettlement> {
  agent.look();
  await agent.ask(action, { payload });
  const pressed = session.transitions().filter(({ cause }) => cause.kind === 'fired').at(-1);
  if (pressed?.cause.affordanceId !== action) throw new Error(`expected ${action} to be pressed`);
  return session.settlementOf(pressed.id);
}

describe('the guard: a step whose precondition has not happened is not offered', () => {
  it('hides pick-recipe until the project has a name, and refuses the press with evidence', async () => {
    const { session, agent } = open();
    const offered = session.available().edges.map((edge) => edge.affordanceId);
    expect(offered).not.toContain('wizard.pick-recipe');

    const payload = { recipe: 'dose-response' };
    expect(agent.look().offers.map(({ action }) => action)).not.toContain('wizard.pick-recipe');
    expect(await agent.ask('wizard.pick-recipe', { payload })).toMatchObject({
      refused: 'not now',
      why: [{ reason: 'GUARD_FAILED', evidence: [{ 'project.name': { ne: '', is: '""' } }] }],
    });

    expect(session.fire('wizard.pick-recipe', { source: 'user', payload })).toMatchObject({ ok: false, reason: 'GUARD_FAILED' });
    // The refusal is a demand row.
    expect(session.gaps().map((row: GapRecord) => row.rejectionReason)).toEqual(['GUARD_FAILED']);
  });
});

describe('enabledWhen: the Next button is there greyed, never hidden', () => {
  it('carries enabled:false while the recipe is unset, and refuses execution as TOOL_DISABLED', async () => {
    const wired = open();
    const { agent } = wired;
    const next = () =>
      wired.session.available().edges.find((edge) => edge.affordanceId === 'wizard.next-to-review');

    expect(next()).toMatchObject({ enabled: false }); // visible to the agent, like a human sees it
    expect(agent.look().notNow.flatMap(({ actions }) => actions)).toContain('wizard.next-to-review');
    expect(await agent.ask('wizard.next-to-review')).toMatchObject({ refused: 'not now', why: [{ reason: 'TOOL_DISABLED' }] });

    await askAndSettle(wired, 'wizard.name-it', { name: 'Ion channel screen' });
    await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'dose-response' });

    // The app's own condition now holds, so the button un-greys: no marker.
    expect(next()?.enabled).toBeUndefined();
    agent.look();
    expect(await agent.ask('wizard.next-to-review')).toMatchObject({ ended: 'done' });
  });
});

describe('verify: a handler that RAN is not an action that HAPPENED', () => {
  it('refuses the silent no-op — while the commit that a real report backed still stands', async () => {
    const wired = open();
    await askAndSettle(wired, 'wizard.name-it', { name: 'Ion channel screen' });

    // An id the app does not have: the radio selects nothing, the handler
    // returns, and the store still notifies — the field's exact failure.
    const settlement = await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'not-a-recipe' });
    expect(settlement.effectStatus).toBe('refused');
    expect(settlement.verifyHeld).toBe(false);
    expect(settlement.error).toMatchObject({ reason: 'VERIFY_FAILED' });

    // THREE axes, none averaged: the declared write key DID appear in the
    // report (the store reported the projection), the app's own condition did
    // not hold, and the commit backed by that real report is not rolled back.
    expect(settlement.transition.effectVerified).toBe(true);
    expect(settlement.transition.outcome).toBe('committed');
    expect(wired.session.state()['project.recipe']).toBe('');

    // A real recipe settles the other way, through the same contract.
    const good = await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'time-course' });
    expect(good.effectStatus).toBe('performed');
    expect(good.verifyHeld).toBe(true);
  });

  it('the PREDICATE form reads the app router the library cannot see', async () => {
    const wired = open();
    await askAndSettle(wired, 'wizard.name-it', { name: 'Ion channel screen' });
    await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'dose-response' });

    const moved = await askAndSettle(wired, 'wizard.next-to-review');
    expect(moved.effectStatus).toBe('performed');
    expect(moved.verifyHeld).toBe(true);
    expect(wired.app.path).toBe(PATHS.review);
    expect(wired.session.node).toBe('review');
  });

  it('a router that silently drops the push is caught by that same predicate', async () => {
    // The app is untouched; only the wiring lies — a `navigate` that returns
    // without moving anything is the disabled-button case in another costume.
    const wired = wireWizard();
    const deaf = wired.graph.createSession({
      node: 'wizard',
      state: { 'project.name': 'x', 'project.recipe': 'dose-response', 'projects.count': 0 },
      navigate: () => {
        /* accepted, and dropped */
      },
    });
    const settlement = await askAndSettle({ session: deaf, agent: agentOf({ session: deaf }) }, 'wizard.next-to-review');
    expect(settlement.effectStatus).toBe('refused');
    expect(settlement.verifyHeld).toBe(false);
    // The claimed navigation is walked back: a claims-only commit rolls back.
    expect(settlement.transition.outcome).toBe('rolled-back');
    expect(deaf.node).toBe('wizard');
  });
});

describe("input: 'none' — the click-only control", () => {
  it("refuses a relay's value:'' with the shape it sent, and never hands it to the handler", async () => {
    const wired = open();
    await askAndSettle(wired, 'wizard.name-it', { name: 'Ion channel screen' });
    await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'dose-response' });

    wired.agent.look();
    expect(await wired.agent.ask('wizard.next-to-review', { payload: { value: '' } })).toMatchObject({
      refused: 'does not fit',
      why: [
        {
          reason: 'PAYLOAD_INVALID',
          issues: 'this action takes no input — omit the payload (received { value: string })',
        },
      ],
    });
    expect(wired.app.path).toBe(PATHS.wizard); // nothing ran

    // A BLANK payload is protocol residue, not intent: accepted and erased.
    const blank = await askAndSettle(wired, 'wizard.next-to-review', '');
    expect(blank.effectStatus).toBe('performed');
  });
});

describe('crossLinks: the spine that keeps every page reachable', () => {
  it('offers the link to the Projects list from inside the wizard', () => {
    const wired = wireWizard();
    const offered = wired.session.available().edges.map((edge) => edge.affordanceId);
    expect(offered).toContain('go-to-projects');
    // Authored words only: the route table's own label, framed by a constant.
    expect(
      wired.session.available().edges.find((edge) => edge.affordanceId === 'go-to-projects')?.description,
    ).toBe('Go to the Projects list');
  });

  /** The pages that nothing leads away from, as the map checker finds them. */
  const deadEnds = ({ graph }: Pick<ReturnType<typeof wireWizard>, 'graph'>) =>
    lintGraph(graph, { startPage: 'wizard' })
      .filter(({ code }) => code === 'dead-end-page')
      .map(({ page }) => page);

  it('a page with no authored actions of its own has a way out — the links can act', () => {
    const wired = open();
    wired.session.sync('projects');
    const offered = wired.agent.look().offers.map(({ action }) => action);
    expect(offered).toEqual(expect.arrayContaining(['go-to-wizard', 'go-to-review']));
    expect(deadEnds(wired)).toEqual([]);
    expect(wired.warnings).toEqual([]);
  });

  it('CONTROL — the same wizard without the spine has pages without a way out, and the map checker names them', () => {
    expect(deadEnds(wireWizard({ crossLinks: false }))).toEqual(['projects', 'review']);
  });
});

describe('the journey is a plan over the actions — it never owns them', () => {
  it('leaves every page action on offer while the frame is open, each with the input it takes', () => {
    const wired = open();
    const { agent } = wired;
    wired.session.commitJourney('new-project', { source: 'agent' });
    expect(wired.session.journeyFrame()?.journeyId).toBe('new-project');

    const { offers } = agent.look();
    // The way out of the room is still offered.
    expect(offers.map(({ action }) => action)).toContain('go-to-projects');
    // And the input contract rides the offer, before the model can guess wrong.
    expect(offers.find(({ action }) => action === 'wizard.name-it')?.takes).toMatchObject({
      properties: { payload: { required: ['name'] } },
    });
  });
});

describe('the look: what happened, not what was said to have happened', () => {
  it('begins with nothing done, and then says of every attempt how it ended', async () => {
    const wired = open();
    const { agent } = wired;
    expect(agent.look().happened.map(({ action }) => action)).toEqual(['joined']);

    await agent.ask('wizard.name-it', { payload: { name: 'Ion channel screen' } });
    expect(agent.look().happened).toMatchObject([{ action: 'wizard.name-it', by: 'agent', ended: 'done' }]);
    await agent.ask('wizard.pick-recipe', { payload: { recipe: 'not-a-recipe' } });
    wired.session.fire('wizard.pick-recipe', { source: 'user', payload: { recipe: 'dose-response' } });
    await flush();

    expect(agent.look().happened).toMatchObject([
      { action: 'wizard.pick-recipe', by: 'agent', ended: 'failed', why: expect.stringContaining('It did not hold') },
      { action: 'wizard.pick-recipe', by: 'user', ended: 'done' },
    ]);
  });
});

describe('the high-effect gate still stands at the end of the journey', () => {
  it('stops for the yes of a person, then creates on it', async () => {
    const wired = open();
    const { agent } = wired;
    await askAndSettle(wired, 'wizard.name-it', { name: 'Ion channel screen' });
    await askAndSettle(wired, 'wizard.pick-recipe', { recipe: 'dose-response' });
    await askAndSettle(wired, 'wizard.next-to-review');

    agent.look();
    const asked = (await agent.ask('review.create-project')) as Refusal;
    expect(asked).toMatchObject({ refused: 'needs a yes', why: ['Create the project'] });
    expect(wired.session.state()['projects.count']).toBe(0); // nothing crossed the gate

    expect(await asked.yes!()).toMatchObject({ ended: 'done' });
    const created = wired.session.transitions().find(({ cause }) => cause.affordanceId === 'review.create-project')!;
    const settlement = await wired.session.settlementOf(created.id);
    expect(settlement.effectStatus).toBe('performed');
    expect(settlement.verifyHeld).toBe(true);
    expect(wired.session.state()['projects.count']).toBe(1);
  });
});

describe('the literal-address law the spine rests on', () => {
  it('refuses a NAMED crossLinks page whose route has a :param — at the factory, where the author is looking', () => {
    expect(() => fromRoutes({ project: '/projects/:id' }, { crossLinks: ['project'] })).toThrow(
      /never guesses params/,
    );
  });

  it('…while a blanket `true` FILTERS that same page: a blanket ask gets whatever is linkable', () => {
    const graph = buildNavigationGraph('two', {
      sources: [fromRoutes({ projects: '/projects', project: '/projects/:id' }, { crossLinks: true })],
    });
    expect(Object.keys(graph.spec.affordances)).toEqual(['go-to-projects']);
  });
});
