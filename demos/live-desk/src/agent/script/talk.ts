/** What has been said so far. One job: read it out of the request, as a model gets nothing else either. */
import type { LLMRequest } from 'agentfootprint';
import type { Answer } from 'foottrailjs';

export interface Talk {
  readonly question: string;
  /** What the desk has answered so far, the oldest first. */
  readonly answers: readonly Answer[];
}

export function talkOf({ messages }: LLMRequest): Talk {
  return {
    question: messages.find(({ role }) => role === 'user')?.content ?? '',
    answers: messages.filter(({ role }) => role === 'tool').map(({ content }) => JSON.parse(content) as Answer),
  };
}
