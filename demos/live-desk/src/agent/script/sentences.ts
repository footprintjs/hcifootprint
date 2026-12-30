/** What the scripted model says. One job: make each sentence of what the desk has answered, and of nothing else. */
import type { Heard } from 'foottrailjs';
import type { DeskCommands, TicketListing } from '../../app/state.js';
import { wordOf } from '../../desk/words.js';

type Ended = Extract<Heard, { ended: string }>;

/** How it went, with what is different now. */
export function outcomeOf(heard: Heard, what: string): string {
  if (heard.ended === undefined) {
    return `I could not ${what}, and nothing has happened.\nThe desk says "${heard.refused}": ${heard.why.map(wordOf).join(' ')}`;
  }
  if (heard.ended !== 'done') return `I tried to ${what}. It ended with "${heard.ended}": ${heard.why ?? 'the desk gives no reason'}.`;
  return `Done: I could ${what}.\n${changesOf(heard)}`;
}

export function repliedTo(heard: Heard): string {
  if (heard.ended !== 'done') return outcomeOf(heard, 'send that reply');
  const { ticketId, to, subject, message } = heard.say as ReturnType<DeskCommands['reply']>;
  return [`Replied to ticket ${ticketId} of ${to}, "${subject}".`, `What went out: "${message}"`, changesOf(heard)].join('\n');
}

export function noTicket({ matched, showing, tickets }: TicketListing): string {
  const senders = [...new Set(tickets.map(({ from }) => from))];
  return `I find no open ticket of the person you name, so I have sent nothing.\nThe desk found ${matched} and showed me ${showing}, from: ${senders.join(', ') || 'nobody'}.`;
}

/** The desk's own account of a value. */
export function accountOf(heard: Heard): string {
  return heard.ended === 'done' ? `This is how it came to be, back to the first step:\n\n${String(heard.say)}` : outcomeOf(heard, 'tell that');
}

function changesOf({ changes }: Ended): string {
  if (changes === 'not known') return 'Nobody can say what it has changed.';
  const told = Object.entries(changes).map(([name, value]) => `${name} is ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  return told.length > 0 ? `This is different now: ${told.join(', ')}.` : 'Nothing is different now.';
}
