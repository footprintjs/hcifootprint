import type { OneList } from '../src/app/one-list.js';

/** An agent at the one list, without a model. It looks before each press, and a person says yes to all that needs one. */
export function agentAt(list: OneList['list']) {
  const agent = list.agent();
  return async (action: string, payload?: object) => {
    agent.look();
    const heard = await agent.ask(action, payload && { payload });
    return heard.yes ? heard.yes() : heard;
  };
}
