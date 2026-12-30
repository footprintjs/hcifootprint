/** The scripted model, tested as the plain function it is. */
import type { LLMRequest } from 'agentfootprint';
import { describe, expect, it } from 'vitest';
import { deskRespond } from './index.js';
import { intentOf, keyOf, ticketFor } from './intent.js';

/** What a model gets: the question, and an answer of the desk for each call so far. */
const after = (question: string, ...answers: object[]): LLMRequest => ({
  model: 'mock',
  messages: [
    { role: 'user', content: question },
    ...answers.map((answer) => ({ role: 'tool' as const, content: JSON.stringify(answer) })),
  ],
});
const HERE = { offers: [], notNow: [], happened: [], state: { youAreOn: 'desk' } };

describe('reading the question', () => {
  it.each([
    ['Reply to Priya’s ticket', 'reply'],
    ['Switch to the archive tab', 'tabs'],
    ['Clear the archive', 'clear-archive'],
    ['Why is repliedCount 1?', 'why'],
    ['What can I do here?', 'look'],
  ])('%s: %s', (question, intent) => expect(intentOf(question)).toBe(intent));

  it('finds the value that is asked about, and else takes the replies', () => {
    expect([keyOf('Why is archivedCount 3?'), keyOf('Why is that?')]).toEqual(['archivedCount', 'repliedCount']);
  });

  it('finds a ticket by a whole word of its sender, also with other letters than English ones', () => {
    const tickets = [
      { id: 't-5', from: 'Tom Bergström', subject: 'a', replied: false },
      { id: 't-51', from: 'Priya Raman', subject: 'b', replied: false },
    ];
    expect(ticketFor('Reply to Priya’s ticket', tickets)?.id).toBe('t-51');
    expect(ticketFor('Reply to Bergström', tickets)?.id).toBe('t-5');
    expect(ticketFor('Reply to Pri', tickets)).toBeUndefined();
  });
});

describe('the steps', () => {
  it('looks before it asks for anything', () => {
    expect(deskRespond(after('Reply to Priya')).toolCalls).toEqual([{ id: 'call-1', name: 'look', args: {} }]);
  });

  it('gives the same answer to the same talk, as it remembers nothing', () => {
    const talk = after('Switch to the archive tab', HERE);
    expect(deskRespond(talk)).toEqual(deskRespond(talk));
    expect(deskRespond(talk).toolCalls).toEqual([{ id: 'call-2', name: 'ask', args: { action: 'desk.switch-to-archive', input: {} } }]);
  });

  it('sends nothing when the desk finds no ticket of that person', () => {
    const { content, toolCalls } = deskRespond(after('Reply to Zoe', HERE, { ended: 'done', say: { matched: 0, showing: 0, tickets: [] }, changes: {} }));
    expect(content).toContain('I find no open ticket of the person you name, so I have sent nothing.');
    expect(toolCalls).toBeUndefined();
  });

  it('stops when the desk does not let it look through the tickets', () => {
    const { content, toolCalls } = deskRespond(after('Reply to Priya', HERE, { refused: 'not now', why: [{ reason: 'NODE_NOT_VISIBLE' }] }));
    expect(content).toBe('I could not look through the tickets, and nothing has happened.\nThe desk says "not now": NODE_NOT_VISIBLE');
    expect(toolCalls).toBeUndefined();
  });

  it.each([
    [{ ended: 'failed', why: 'The desk is on fire', changes: 'not known' }, 'I tried to switch to the Archive tab. It ended with "failed": The desk is on fire.'],
    [{ ended: 'no answer', changes: 'not known' }, 'I tried to switch to the Archive tab. It ended with "no answer": the desk gives no reason.'],
    [{ ended: 'done', changes: 'not known' }, 'Done: I could switch to the Archive tab.\nNobody can say what it has changed.'],
  ])('says no more than the desk has told: %j', (answer, content) => {
    expect(deskRespond(after('Switch to the archive tab', HERE, answer)).content).toBe(content);
  });
});
