/**
 * THE SCRIPTED MODEL: what `npm run dev` and `npm test` run with, with no key and no network.
 *
 * It is no model at all. For each thing that it can be asked it knows a few steps, always the same ones. But it reads what
 * any model reads here, and makes each sentence of what the desk has really answered. Change the desk, and what it says
 * changes too. It remembers nothing, as all that has been said stands in the request.
 */
import type { LLMRequest, LLMResponse } from 'agentfootprint';
import type { Heard, Look } from 'foottrailjs';
import type { TicketListing } from '../../app/state.js';
import { offersIn } from '../../desk/words.js';
import { intentOf, keyOf, ticketFor, type Intent } from './intent.js';
import { accountOf, noTicket, outcomeOf, repliedTo } from './sentences.js';
import { talkOf, type Talk } from './talk.js';

interface Step {
  readonly say: string;
  readonly call?: { readonly name: 'look' | 'ask'; readonly args: Readonly<Record<string, unknown>> };
}

const look = (say: string, args = {}): Step => ({ say, call: { name: 'look', args } });
const ask = (say: string, action: string, input = {}): Step => ({ say, call: { name: 'ask', args: { action, input } } });
const lookFirst = () => look('Let me look at what can be done here.');

/** The steps, one after the other. Each one but the first has the answers to those before it. */
const STEPS: Readonly<Record<Intent, readonly ((talk: Talk) => Step)[]>> = {
  look: [lookFirst, ({ answers: [here] }) => ({ say: offersIn(here as Look) })],
  why: [
    lookFirst,
    ({ question }) => look('Now I ask the desk how that came to be.', { about: 'hci.why', input: { key: keyOf(question) } }),
    ({ answers: [, account] }) => ({ say: accountOf(account as Heard) }),
  ],
  tabs: [
    lookFirst,
    () => ask('Trying the tab switch.', 'desk.switch-to-archive'),
    ({ answers: [, tried] }) => ({ say: outcomeOf(tried as Heard, 'switch to the Archive tab') }),
  ],
  'clear-archive': [
    lookFirst,
    () => ask('This cannot be taken back, so the desk will ask you first.', 'desk.archive.clear-archive'),
    ({ answers: [, cleared] }) => ({ say: outcomeOf(cleared as Heard, 'clear the archive') }),
  ],
  reply: [
    lookFirst,
    ({ question }) => ask('The desk knows who has written what, so I ask it for the ticket.', 'desk.inbox.list-tickets', { payload: { search: question } }),
    ({ question, answers: [, listing] }) => replyTo(question, listing as Heard),
    ({ answers: [, , replied] }) => ({ say: repliedTo(replied as Heard) }),
  ],
};

function replyTo(question: string, heard: Heard): Step {
  if (heard.ended !== 'done') return { say: outcomeOf(heard, 'look through the tickets') };
  const listing = heard.say as TicketListing;
  const ticket = ticketFor(question, listing.tickets);
  if (!ticket) return { say: noTicket(listing) };
  return ask(`That is ticket ${ticket.id}, from ${ticket.from}. Replying to it.`, 'desk.inbox.tickets.reply-to-ticket', {
    instance: ticket.id,
    payload: { message: `Thanks for writing in about "${ticket.subject}". We are on it.` },
  });
}

export function deskRespond(request: LLMRequest): Partial<LLMResponse> {
  const talk = talkOf(request);
  const steps = STEPS[intentOf(talk.question)];
  const next = steps[talk.answers.length];
  if (!next) throw new Error(`The script for "${talk.question}" has only ${steps.length} steps.`);
  const { say, call } = next(talk);
  return { content: say, ...(call && { toolCalls: [{ id: `call-${talk.answers.length + 1}`, ...call }] }) };
}
