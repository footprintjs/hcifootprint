/**
 * THE SCRIPTED MODEL: what `npm run dev` and `npm test` run with, with no key and no network.
 *
 * It is no model at all. It can sign somebody up, and it can say what can be done here. But it reads what any model reads
 * here, and makes each sentence of what the app has really answered. It remembers nothing, as all that has been said
 * stands in the request. So the same talk goes the same way every time.
 */
import type { LLMRequest, LLMResponse } from 'agentfootprint';
import type { Look } from 'foottrailjs';

import { look, type Move } from './move.js';
import { offersIn } from './sentences.js';
import { nextOfSignup } from './signup.js';
import { talkOf, type Talk } from './talk.js';

export function wizardRespond(request: LLMRequest): Partial<LLMResponse> {
  const talk = talkOf(request);
  const { say, call } = /\bsign\b.*\bup\b/i.test(talk.words) ? nextOfSignup(talk) : nextOfLook(talk);
  return { content: say, ...(call && { toolCalls: [{ id: `call-${talk.exchanges.length + 1}`, ...call }] }) };
}

function nextOfLook({ exchanges: [first] }: Talk): Move {
  return first ? { say: offersIn(first.answer as Look) } : look('Let me look at what can be done here.');
}
