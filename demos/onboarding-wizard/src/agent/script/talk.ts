/** What has been said so far. One job: read it out of the request, as a model gets nothing else either. */
import type { LLMRequest } from 'agentfootprint';
import type { Answer, Offer } from 'foottrailjs';

/** One call of the model, and what the app has answered. */
export interface Exchange {
  /** The action that it has asked for, or has looked for by name. */
  readonly action?: string;
  readonly answer: Answer;
}

export interface Talk {
  /** The words of the person. */
  readonly words: string;
  readonly exchanges: readonly Exchange[];
}

export function talkOf({ messages }: LLMRequest): Talk {
  const calls = messages.flatMap((message) => (message.role === 'assistant' ? (message.toolCalls ?? []) : []));
  const answers = messages.filter(({ role }) => role === 'tool');
  return {
    words: messages.find(({ role }) => role === 'user')?.content ?? '',
    exchanges: answers.map(({ content }, at) => {
      const { action, about } = (calls[at]?.args ?? {}) as { readonly action?: string; readonly about?: string };
      return { action: action ?? about, answer: JSON.parse(content) as Answer };
    }),
  };
}

/** What the app has said last of an action: that it can be done now, or what stands in its way. */
export function lastWordOn(action: string, { exchanges }: Talk): { readonly offer?: Offer; readonly why?: readonly unknown[] } {
  for (const { answer } of [...exchanges].reverse()) {
    const look = 'offers' in answer ? answer : answer.now;
    const offer = look?.offers.find((one) => one.action === action);
    if (offer) return { offer };
    const barred = look?.notNow.find(({ actions }) => actions.includes(action));
    if (barred) return { why: barred.why };
  }
  return {};
}
