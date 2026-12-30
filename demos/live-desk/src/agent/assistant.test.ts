/** The whole demo, end to end, with no key and no network: the scripted model at work on a real desk. */
import type { Look } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { NAMED_TICKET_ID } from '../app/tickets.js';
import { bootDesk, flush } from '../desk/fixture.js';
import { answerTo } from './assistant.js';
import { buildProvider } from './providers.js';

const REPLY = 'Reply to Priya’s ticket about the refund.';

async function atTheDesk({ says = true } = {}) {
  const desk = await bootDesk();
  const { provider, modelLabel: model } = buildProvider('mock', '');
  const asked: string[] = [];
  const askPerson = async (question: string) => (asked.push(question), says);
  const say = async (message: string) => {
    const reply = await answerTo(message, desk, { provider, model, askPerson });
    await flush();
    return reply;
  };
  /** What a person does in Settings, and with the tab. */
  const openArchive = async () => {
    desk.store.commands.setTabSwitcherWired(true);
    desk.store.commands.switchTab('archive');
    desk.store.mountControl('archive-panel');
    await flush();
  };
  return { desk, asked, say, openArchive };
}

describe('the assistant works the desk', () => {
  it('replies to a ticket that the screen never showed, and tells what the desk gave back', async () => {
    const { desk, asked, say } = await atTheDesk();
    const { text, calls } = await say(REPLY);
    // It looked, asked which ticket that was, and then acted.
    expect(calls.map(({ name, input }) => [name, input])).toMatchObject([
      ['look', {}],
      ['ask', { action: 'desk.inbox.list-tickets' }],
      ['ask', { action: 'desk.inbox.tickets.reply-to-ticket', input: { instance: NAMED_TICKET_ID } }],
    ]);
    expect(text).toContain(`Replied to ticket ${NAMED_TICKET_ID} of Priya Raman, "Refund for the duplicate annual plan".`);
    expect(text).toContain(`This is different now: repliedCount is 1, lastRepliedTo is ${NAMED_TICKET_ID}.`);
    expect(desk.store.state.tickets.find(({ id }) => id === NAMED_TICKET_ID)?.replied).toBe(true);
    expect(desk.trail.steps().at(-1)).toMatchObject({
      action: 'desk.inbox.tickets.reply-to-ticket',
      by: { kind: 'agent' },
      ended: 'done',
      changed: ['repliedCount', 'lastRepliedTo'],
    });
    expect(asked).toEqual([]);
  });

  it('gets its answer also when the same reply goes out once more, as nothing is different then', async () => {
    const { say } = await atTheDesk();
    await say(REPLY);
    expect((await say(REPLY)).text).toContain('Nothing is different now.');
  });

  it('says so when the desk refuses, and the desk knows which gesture is missing', async () => {
    const { desk, say } = await atTheDesk();
    const { text } = await say('Switch to the archive tab.');
    expect(text).toBe('I could not switch to the Archive tab, and nothing has happened.\nThe desk says "not now": NOT_MATERIALIZED');
    expect(desk.store.state.tab).toBe('inbox');
    expect(desk.refusals).toMatchObject([{ action: 'desk.switch-to-archive', refused: 'not now', gesture: 'tab' }]);
  });

  it('does it once the app has wired that gesture, and the page stays the same', async () => {
    const { desk, say } = await atTheDesk();
    desk.store.commands.setTabSwitcherWired(true);
    await flush();
    const { text } = await say('Switch to the archive tab.');
    expect(text).toBe('Done: I could switch to the Archive tab.\nThis is different now: tab is archive.');
    expect([desk.store.state.tab, desk.session.node]).toEqual(['archive', 'desk']);
  });

  it('clears the archive only with a yes of the person, and the yes stands in the record', async () => {
    const { desk, asked, say, openArchive } = await atTheDesk();
    desk.store.commands.reply('t-1', { message: 'Done.' });
    desk.store.commands.archive('t-1');
    await openArchive();
    const { text } = await say('Clear the archive.');
    expect(asked).toEqual(['Permanently delete every archived ticket']);
    expect(text).toContain('This is different now: archivedCount is 0, repliedCount is 0.');
    expect(desk.trail.steps().at(-1)).toMatchObject({ action: 'desk.archive.clear-archive', approved: { kind: 'user' } });
  });

  it('clears nothing when the person says no', async () => {
    const { desk, asked, say, openArchive } = await atTheDesk({ says: false });
    desk.store.commands.archive('t-1');
    await openArchive();
    const { text } = await say('Clear the archive.');
    expect(asked).toHaveLength(1);
    expect(text).toContain('nothing has happened');
    expect(text).toContain('A person has said no');
    expect(desk.store.state.tickets).toHaveLength(60);
    expect(desk.trail.steps().some(({ action }) => action === 'desk.archive.clear-archive')).toBe(false);
  });

  it('asks nobody about what is not there, or is off, and gives the reason in the words of the app', async () => {
    const { asked, say, openArchive } = await atTheDesk();
    expect((await say('Clear the archive.')).text).toContain('The desk says "no such action"');
    await openArchive();
    expect((await say('Clear the archive.')).text).toContain('The desk says "not now": The archive is empty.');
    expect(asked).toEqual([]);
  });

  it('tells how a value came to be, in the words of the session', async () => {
    const { desk, say } = await atTheDesk();
    await say(REPLY);
    const { text, calls } = await say('Why is repliedCount 1?');
    expect(calls.map(({ name, input }) => [name, input])).toEqual([
      ['look', {}],
      ['look', { about: 'hci.why', input: { key: 'repliedCount' } }],
    ]);
    expect(text).toContain(desk.session.why('repliedCount'));
  });

  it('says what can be done here, and what not', async () => {
    const { text } = await (await atTheDesk()).say('What can I do here?');
    expect(text).toContain('You are on the page "desk".');
    expect(text).toContain('• desk.open-compose: Open the compose window to write a new message');
    expect(text).toContain('Not now (NOT_MATERIALIZED): desk.switch-to-archive, desk.switch-to-inbox');
  });

  it('knows from its first look what was done before it came, by an assistant and by a person', async () => {
    const { desk, say } = await atTheDesk();
    await say(REPLY);
    desk.store.commands.goToPage('settings');
    await flush();
    const { calls } = await say('What can I do here?');
    const { happened, state } = calls[0]?.answer as Look;
    expect(happened.map(({ action, by }) => `${action} by ${by}`)).toEqual([
      'joined by unknown',
      'desk.inbox.list-tickets by agent',
      'desk.inbox.tickets.reply-to-ticket by agent',
      'navigation by user',
    ]);
    expect(state).toMatchObject({ youAreOn: 'settings', repliedCount: 1 });
  });
});
