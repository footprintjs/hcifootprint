/** What an agent hears of the desk, and what stays in its record. No model is needed for that. */
import { describe, expect, it } from 'vitest';
import { bootDesk, flush } from './fixture.js';
import type { Desk } from './wiring.js';

const REPLY = 'desk.inbox.tickets.reply-to-ticket';
const CLEAR = 'desk.archive.clear-archive';

/** An agent that has looked. A person says yes to all that it asks for. */
function agentOn(desk: Desk) {
  const agent = desk.list.agent();
  agent.look();
  return async (action: string, input?: object) => {
    const first = await agent.ask(action, input);
    return first.yes ? first.yes() : first;
  };
}

/** Who did what, without the first step, in which the session brings its state along. */
const stepsOn = (desk: Desk) =>
  desk.trail
    .steps()
    .slice(1)
    .map(({ action, by, changed }) => `${action} by ${by.kind}: ${changed.join(', ')}`);

describe('each press is over, and the agent hears just what it has changed', () => {
  it('also when it has changed nothing, or only a part of what it can change', async () => {
    const desk = await bootDesk();
    const ask = agentOn(desk);
    const reply = (instance: string) => ask(REPLY, { instance, payload: { message: 'On it.' } });
    const answers = [await reply('t-51'), await reply('t-51'), await reply('t-2'), await reply('t-51')];
    expect(answers.map((answer) => answer.ended && answer.changes)).toEqual([
      { repliedCount: 1, lastRepliedTo: 't-51' },
      {},
      { repliedCount: 2, lastRepliedTo: 't-2' },
      { lastRepliedTo: 't-51' },
    ]);
  });

  it('and not before the change is there: a control that is wired anew is gone for a moment', async () => {
    const desk = await bootDesk();
    desk.store.commands.goToPage('settings');
    desk.store.mountControl('settings-panel');
    await flush();
    expect(await agentOn(desk)('settings.wire-tab-switch')).toMatchObject({ ended: 'done', changes: { tabSwitcherWired: true } });
    expect(stepsOn(desk).at(-1)).toBe('settings.wire-tab-switch by agent: tabSwitcherWired');
  });
});

describe('what is off for a person is off for an agent too', () => {
  it('with the words of the app for the reason, and nobody is asked about nothing', async () => {
    const desk = await bootDesk();
    desk.store.commands.switchTab('archive');
    desk.store.mountControl('archive-panel');
    await flush();
    const agent = desk.list.agent();
    const isOff = { reason: 'TOOL_DISABLED', blockedBecause: { says: 'The archive is empty.', clearedBy: 'user' } };
    expect(agent.look().notNow).toContainEqual({ why: [expect.objectContaining(isOff)], actions: [CLEAR] });
    expect(await agent.ask(CLEAR)).toMatchObject({ refused: 'not now', why: [isOff] });

    desk.store.commands.archive('t-1');
    await flush();
    const next = desk.list.agent();
    next.look();
    expect(await next.ask(CLEAR)).toMatchObject({ refused: 'needs a yes', why: ['Permanently delete every archived ticket'] });
  });
});

describe('the record has what matters', () => {
  it('a message that a person types is one step, and not one for each letter', async () => {
    const desk = await bootDesk();
    for (const text of ['H', 'He', 'Hel', 'Hell', 'Hello']) desk.store.commands.setDraft(text);
    await flush();
    expect(stepsOn(desk)).toEqual(['unknown by unknown: composeHasDraft']);
  });

  it('a person who goes to another page is one step, and it is theirs', async () => {
    const desk = await bootDesk();
    desk.store.commands.goToPage('settings');
    await flush();
    expect(stepsOn(desk)).toEqual(['navigation by user: youAreOn']);
  });

  it('what a person has typed is in no record, and no agent can send other words in its place', async () => {
    const desk = await bootDesk();
    desk.store.commands.openCompose();
    desk.store.mountControl('compose-modal');
    desk.store.commands.setDraft('my private words');
    await flush();
    const ask = agentOn(desk);
    expect(await ask('desk.compose.send-message', { payload: { message: 'other words' } })).toMatchObject({ refused: 'does not fit' });
    expect(await ask('desk.compose.send-message')).toMatchObject({ ended: 'done', say: { sent: 1 } });
    expect(JSON.stringify([desk.trail.save(), desk.session.transitions()])).not.toMatch(/private words|other words/);
  });
});

describe('what an agent has asked for in vain', () => {
  it('is kept, with the gesture that the desk has declared for it', async () => {
    const desk = await bootDesk();
    const ask = agentOn(desk);
    await ask('desk.switch-to-archive');
    await ask('desk.fly');
    await flush();
    expect(desk.refusals).toEqual([
      { action: 'desk.switch-to-archive', refused: 'not now', why: [{ reason: 'NOT_MATERIALIZED' }], gesture: 'tab' },
      { action: 'desk.fly', refused: 'no such action', why: [expect.any(String)] },
    ]);
  });

  it('is not what a person was asked about, nor what it only had to look at again', async () => {
    const desk = await bootDesk();
    desk.store.commands.switchTab('archive');
    desk.store.mountControl('archive-panel');
    await flush();
    const ask = agentOn(desk);
    desk.store.commands.archive('t-1'); // a person was quicker
    await flush();
    expect(await ask(CLEAR)).toMatchObject({ refused: 'gone on' });
    expect(await agentOn(desk)(CLEAR)).toMatchObject({ ended: 'done', say: { cleared: 1 } });
    await flush();
    expect(desk.refusals).toEqual([]);
  });
});
