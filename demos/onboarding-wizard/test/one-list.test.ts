/** What an agent hears of the wizard, and what is kept of it. No model is needed for that. */
import { describe, expect, it } from 'vitest';

import { JOURNEYS } from '../src/app/journeys.js';
import { JOURNEYS_LOOKUP } from '../src/app/one-list.js';
import { createWizardApp } from '../src/app/wizard.js';
import { agentAt } from './agent.js';

describe('each press of an agent comes to its end', () => {
  it.each([
    ['/', 'welcome.verify-email', undefined, { emailVerified: true }],
    ['/profile', 'profile.save-profile', { name: 'Ada', role: 'engineer' }, { profileComplete: true }],
    ['/plan', 'plan.choose-plan', { plan: 'pro' }, { plan: 'pro' }],
  ])('on %s, also when %s is pressed twice and changes nothing the second time', async (initialPath, action, payload, changes) => {
    const app = createWizardApp({ initialPath });
    const ask = agentAt(app.list);
    expect(await ask(action, payload)).toMatchObject({ ended: 'done', changes });
    expect(await ask(action, payload)).toMatchObject({ ended: 'done', changes: {} });
    app.destroy();
  });

  it('and says why, when the app itself has said no', async () => {
    const app = createWizardApp({ initialPath: '/profile' });
    const heard = await agentAt(app.list)('profile.save-profile', { name: ' ', role: 'engineer' });
    expect(heard).toMatchObject({ ended: 'failed', why: 'A profile needs both a name and a role.' });
    app.destroy();
  });
});

describe('the journeys of the app', () => {
  it('can be looked up, as the app has written them down', async () => {
    const app = createWizardApp();
    const { ended, say } = await agentAt(app.list)(JOURNEYS_LOOKUP);
    expect(ended).toBe('done');
    expect(say).toEqual([
      {
        journey: 'signup',
        does: JOURNEYS.signup?.does,
        before: ['emailVerified eq true'],
        steps: ['profile.save-profile', 'plan.choose-plan', 'review.confirm-signup'],
      },
      {
        journey: 'import-signup',
        does: JOURNEYS['import-signup']?.does,
        before: [],
        steps: ['welcome.import-from-google', 'plan.choose-plan', 'review.confirm-signup'],
      },
    ]);
    app.destroy();
  });

  it('and looking them up does nothing: no step, and no journey begins', async () => {
    const app = createWizardApp();
    const before = app.trail.steps().length;
    await agentAt(app.list)(JOURNEYS_LOOKUP);
    expect(app.trail.steps()).toHaveLength(before);
    expect(app.session.frames()).toEqual([]);
    app.destroy();
  });
});

describe('what an agent has asked for in vain', () => {
  it('is kept, with the gesture that the page has declared for it', async () => {
    const app = createWizardApp();
    const ask = agentAt(app.list);
    await ask('welcome.import-from-google');
    await ask('welcome.fly');
    expect(app.refusals).toEqual([
      { action: 'welcome.import-from-google', refused: 'not now', why: [{ reason: 'NOT_MATERIALIZED' }], gesture: 'element' },
      { action: 'welcome.fly', refused: 'no such action', why: [expect.any(String)] },
    ]);
    app.destroy();
  });

  it('is not what a person was asked about', async () => {
    const app = createWizardApp({ initialPath: '/profile' });
    const ask = agentAt(app.list);
    await ask('profile.save-profile', { name: 'Ada', role: 'engineer' });
    await ask('profile.to-plan');
    await ask('plan.choose-plan', { plan: 'pro' });
    await ask('plan.to-review');
    expect(await ask('review.confirm-signup')).toMatchObject({ ended: 'done', changes: { signedUp: true } });
    expect(app.refusals).toEqual([]);
    app.destroy();
  });
});

describe('a yes of the person', () => {
  /** On the review page, with an agent that waits for a yes. */
  async function atTheQuestion() {
    const app = createWizardApp({ initialPath: '/review' });
    app.store.saveProfile({ name: 'Ada', role: 'engineer' });
    app.store.choosePlan('pro');
    const agent = app.list.agent();
    agent.look();
    const heard = await agent.ask('review.confirm-signup');
    expect(heard).toMatchObject({ refused: 'needs a yes', why: ['Create the account with the details on screen.'] });
    return { app, yes: heard.yes! };
  }

  it('still counts when something else has changed in the meantime', async () => {
    const { app, yes } = await atTheQuestion();
    app.store.verifyEmail();
    expect(await yes()).toMatchObject({ ended: 'done' });
    expect(app.store.snapshot().signedUp).toBe(true);
    app.destroy();
  });

  it('does not count when the person has chosen another plan since', async () => {
    const { app, yes } = await atTheQuestion();
    app.store.choosePlan('team');
    expect(await yes()).toMatchObject({ refused: 'gone on' });
    expect(app.store.snapshot().signedUp).toBe(false);
    app.destroy();
  });
});
