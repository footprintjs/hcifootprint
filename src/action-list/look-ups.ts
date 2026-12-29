/** What an agent can ask the session without doing anything. One job: put these questions into the list. */
import type { Action } from 'foottrailjs';
import type { InteractionSession } from '../traverse/nav-session.js';

const KEY = { type: 'string', description: 'Its name in "state".' };
const ANOTHERS = 'It is no value of the session, so nobody here knows why it is as it is.';

/** The names begin with the library, so they cover no action of a page. */
export const lookUps = (session: Pick<InteractionSession, 'why' | 'state'>) =>
  ({
    'hci.why': {
      does: 'Says what has led to a value in "state", back to the first step.',
      takes: { type: 'object', properties: { key: KEY }, required: ['key'] },
      check({ input }) {
        if (typeof input?.key !== 'string') return 'It takes { "key": … }, with a name in "state".';
        return !Object.hasOwn(session.state(), input.key) && ANOTHERS; // such as the page that is open, or what another library shows
      },
      looks: ({ key }) => session.why(key),
    },
  }) satisfies Record<string, Action<{ key: string }>>;
