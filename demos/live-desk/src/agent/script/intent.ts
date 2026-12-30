/** What the person wants. One job: read it out of their words. It knows whole words, and guesses nothing. */
import type { TicketSummary } from '../../app/state.js';

export type Intent = 'reply' | 'tabs' | 'clear-archive' | 'why' | 'look';

export function intentOf(question: string): Intent {
  const words = question.toLowerCase();
  if (/\b(archive tab|switch|tab)\b/.test(words)) return 'tabs';
  if (/\b(clear|empty|delete)\b.*\barchive\b/.test(words)) return 'clear-archive';
  if (/^why\b/.test(words)) return 'why';
  if (/\b(reply|respond|answer)\b/.test(words)) return 'reply';
  return 'look';
}

/** The value that they ask about. */
export function keyOf(question: string): string {
  return /\b(repliedCount|archivedCount|sentCount|lastRepliedTo|inboxTicketIds|openCount)\b/.exec(question)?.[1] ?? 'repliedCount';
}

/** The ticket of the sender whom they name. */
export function ticketFor(question: string, tickets: readonly TicketSummary[]): TicketSummary | undefined {
  const asked = new Set(wordsOf(question));
  return tickets.find(({ from }) => wordsOf(from).some((word) => asked.has(word)));
}

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);
