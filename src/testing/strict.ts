/**
 * An agent in a strict test. One job: after each press, look whether the map and the function still agree.
 *
 * Without that, a press of the agent would be answered with `done`, and the test would stay green until somebody asks.
 */
import type { Agent, Answer } from 'foottrailjs';

/** @param assertNoDrift Throws when they do not agree. So here a promise of the agent can reject. */
export function strictAgent({ look, ask, turn }: Agent, assertNoDrift: () => void): Agent {
  /** What comes of a yes is looked at as well. */
  function checked<Said extends Answer>(said: Said): Said {
    assertNoDrift();
    const { yes } = said as { yes?: (...who: unknown[]) => Promise<Answer> };
    return yes ? { ...said, yes: async (...who: unknown[]) => checked(await yes(...who)) } : said;
  }
  return {
    look,
    ask: async (...asked) => checked(await ask(...asked)),
    turn: async (...given) => (await turn(...given)).map((said) => checked(said)),
  };
}
