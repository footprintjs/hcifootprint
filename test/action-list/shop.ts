/** A desk where a person and an agent work. Each part of it is there for a test. */
import { vi } from 'vitest';
import { defineJourneyMap } from '../../src/index.js';

type Options = NonNullable<Parameters<ReturnType<typeof defineJourneyMap>['createSession']>[0]>;

export function createSession(options: Partial<Options> = {}) {
  const map = defineJourneyMap('desk', {
    pages: {
      desk: {
        actions: {
          open: { does: 'Open an order', input: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, writes: ['order'] },
          send: { does: 'Send a voucher', when: { order: { ne: '' } }, reads: ['order'], writes: ['voucher'], confirm: true },
          note: { does: 'Add a note', reads: ['notes'], writes: ['notes'] },
          pay: { does: 'Pay', writes: ['paid'] },
          ping: { does: 'Say hello' },
          help: { does: 'Open the help', writes: [] },
          check: { does: 'Check the order', writes: ['checked'], verify: { checked: { eq: true } } },
        },
      },
      other: { actions: { back: { does: 'Go back', goTo: 'desk' } } },
    },
  });
  return map.createSession({ node: 'desk', state: { order: '', notes: ['first'] }, onWarn: vi.fn(), ...options } as Options);
}
