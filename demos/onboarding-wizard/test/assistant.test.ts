/** The whole demo, end to end, with no key and no network: the scripted model at work on the real app. */
import type { LLMProvider } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import type { Look } from 'foottrailjs';
import { describe, expect, it } from 'vitest';

import { answerTo } from '../src/agent/assistant.js';
import { buildProvider } from '../src/agent/providers.js';
import { wizardRespond } from '../src/agent/script/index.js';
import { STARTERS } from '../src/agent/starters.js';
import { createWizardApp } from '../src/app/wizard.js';
import { readReceipts } from '../src/panels/receipts.js';
import { settle } from './settle.js';

const [ADA, GRACE, LOOK] = STARTERS;

function atTheWizard({ initialPath = '/', says = true, provider = buildProvider({ kind: 'mock' }).provider as LLMProvider } = {}) {
  const app = createWizardApp({ initialPath });
  /** Each question to the person, with what stood on the screen then. */
  const asked: object[] = [];
  const askPerson = async (question: string) => {
    asked.push({ question, page: app.session.node, signedUp: app.store.snapshot().signedUp });
    return says;
  };
  const say = async (words: string) => {
    const reply = await answerTo(words, app, { provider, model: 'mock', askPerson });
    await settle();
    return reply;
  };
  return { app, asked, say };
}

const QUESTION = { question: 'Create the account with the details on screen.', page: 'review', signedUp: false };

describe('the assistant signs somebody up', () => {
  it('walks the wizard page by page, and creates the account only with a yes of the person', async () => {
    const { app, asked, say } = atTheWizard();
    const { text, calls } = await say(ADA);

    expect(asked).toEqual([QUESTION]);
    expect(app.store.snapshot()).toEqual({
      emailVerified: true,
      profileName: 'Ada Lovelace',
      profileRole: 'engineer',
      profileComplete: true,
      plan: 'pro',
      signedUp: true,
    });
    expect([app.session.node, app.router.path(), app.mounts.mountedPage()]).toEqual(['done', '/done', 'done']);

    // It looked, asked for the journey, and then took each step on the page where it stands.
    expect(calls.map(({ input }) => input)).toEqual([
      {},
      { about: 'app.journeys', input: {} },
      { action: 'welcome.verify-email', input: {} },
      { action: 'welcome.to-profile', input: {} },
      { action: 'profile.save-profile', input: { payload: { name: 'Ada Lovelace', role: 'engineer' } } },
      { action: 'profile.to-plan', input: {} },
      { action: 'plan.choose-plan', input: { payload: { plan: 'pro' } } },
      { action: 'plan.to-review', input: {} },
      { action: 'review.confirm-signup', input: {} },
    ]);
    expect(text).toBe(
      [
        'Done, in this order:',
        '  • welcome.verify-email: emailVerified is true',
        '  • welcome.to-profile',
        '  • profile.save-profile: profileComplete is true',
        '  • profile.to-plan',
        '  • plan.choose-plan: plan is pro',
        '  • plan.to-review',
        '  • review.confirm-signup: signedUp is true, youAreOn is done',
      ].join('\n'),
    );
    expect(app.warnings()).toEqual([]);
    app.destroy();
  });

  it('and the record has who did it, whose yes it was, and that each declared change was really seen', async () => {
    const { app, say } = atTheWizard();
    await say(ADA);
    expect(app.trail.steps().find(({ action }) => action === 'review.confirm-signup')).toMatchObject({
      by: { kind: 'agent' },
      approved: { kind: 'user' },
      ended: 'done',
    });

    const steps = ['profile.save-profile', 'plan.choose-plan', 'review.confirm-signup'];
    const fired = app.session.transitions().filter(({ cause }) => cause.kind === 'fired' && steps.includes(cause.affordanceId ?? ''));
    expect(fired.map(({ outcome, effectVerified }) => ({ outcome, effectVerified }))).toEqual(
      steps.map(() => ({ outcome: 'committed', effectVerified: true })),
    );

    // The trace and the commit log agree: one bundle per committed transition, no orphans on either side.
    const receipts = readReceipts(app.session.transitions(), app.session.commitLog());
    expect(receipts.committed).toBe(receipts.bundles);
    expect(receipts.logJoinsCleanly).toBe(true);
    app.destroy();
  });

  it('takes the values from the words of the person', async () => {
    const { app, say } = atTheWizard();
    await say(GRACE);
    expect(app.store.snapshot()).toMatchObject({ profileName: 'Grace Hopper', profileRole: 'Rear Admiral', plan: 'team', signedUp: true });
    app.destroy();
  });

  it('creates nothing when the person says no', async () => {
    const { app, asked, say } = atTheWizard({ says: false });
    const { text } = await say(ADA);
    expect(asked).toEqual([QUESTION]);
    expect(text).toContain('I could not do review.confirm-signup, and it has changed nothing.');
    expect(text).toContain('A person has said no');
    expect([app.store.snapshot().signedUp, app.session.node]).toEqual([false, 'review']);
    app.destroy();
  });

  it('goes on from where the person stands, also when that is a later page', async () => {
    const { app, say } = atTheWizard({ initialPath: '/plan' });
    app.store.verifyEmail();
    const { calls } = await say(ADA);
    expect(calls.slice(2, 5).map(({ input }) => input)).toMatchObject([
      { action: 'plan.back-to-profile' },
      { action: 'profile.save-profile' },
      { action: 'profile.to-plan' },
    ]);
    expect(app.store.snapshot().signedUp).toBe(true);
    app.destroy();
  });

  it('asks for what the person has not said, and makes nothing up', async () => {
    const { app, asked, say } = atTheWizard();
    expect((await say('Sign me up please.')).text).toContain('The app wants to know this first: name and role.');
    expect(app.store.snapshot()).toMatchObject({ profileName: '', profileRole: '', profileComplete: false });

    expect((await say('Sign me up as Ada Lovelace, an engineer.')).text).toContain('The app wants to know this first: plan (free, pro, team).');
    expect(app.store.snapshot()).toMatchObject({ profileName: 'Ada Lovelace', plan: '' });
    expect(asked).toEqual([]);

    await say(ADA); // it goes on from there
    expect(app.store.snapshot()).toMatchObject({ plan: 'pro', signedUp: true });
    app.destroy();
  });

  it('signs nobody up twice', async () => {
    const { app, asked, say } = atTheWizard();
    await say(ADA);
    expect((await say(GRACE)).text).toBe('There is an account already, so I have done nothing.');
    expect(app.store.snapshot().profileName).toBe('Ada Lovelace');
    expect(asked).toHaveLength(1);
    app.destroy();
  });
});

describe('around a signup', () => {
  it('says what can be done here, and what not', async () => {
    const { app, say } = atTheWizard();
    const { text } = await say(LOOK);
    expect(text).toContain('You are on the page "welcome".');
    expect(text).toContain('• welcome.verify-email: Mark the signup email address as verified.');
    expect(text).toContain('Not now (NOT_MATERIALIZED): welcome.import-from-google');
    app.destroy();
  });

  it('a model that does not answer has done nothing, and the same words work afterwards', async () => {
    let isDown = true;
    const provider = mock({
      thinkingMs: 0,
      chunkDelayMs: 0,
      respond(request) {
        if (isDown) throw new Error('nobody there');
        return wizardRespond(request);
      },
    });
    const { app, say } = atTheWizard({ provider });
    await expect(say(ADA)).rejects.toThrow('nobody there');
    expect(app.store.snapshot()).toMatchObject({ emailVerified: false, signedUp: false });
    isDown = false;
    await say(ADA);
    expect(app.store.snapshot().signedUp).toBe(true);
    app.destroy();
  });

  it('it knows from its first look what a person has done before', async () => {
    const { app, say } = atTheWizard();
    app.session.fire('welcome.verify-email', { source: 'user' });
    await settle();
    const { calls } = await say(LOOK);
    const { happened, state } = calls[0]?.answer as Look;
    expect(happened.at(-1)).toMatchObject({ action: 'welcome.verify-email', by: 'user', changed: ['emailVerified'] });
    expect(state).toMatchObject({ emailVerified: true, youAreOn: 'welcome' });
    app.destroy();
  });
});
