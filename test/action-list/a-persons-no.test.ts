/** What a person has said no to on a card, an agent does not get through the list either. */
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { defineJourneyMap } from '../../src/index.js';
import { createSession } from './shop.js';
import { standInList } from './stand-in-list.js';

function joined() {
  const session = createSession({ requireHumanApproval: {} });
  const ran: unknown[] = [];
  function send(input: unknown): void {
    ran.push(input);
    void session.updateState({ voucher: 'V-1' });
  }
  session.registerActions('desk', { handlers: { ping: () => void ran.push('ping'), send,  help: () => void ran.push('help') } });
  const stand = standInList();
  joinActionList(session, stand.list);
  const no = (id: string, input?: unknown) => session.declineAsk((session.confirmAsk(id, { input }) as { askId: string }).askId, { by: 'Dana' });
  return { session, ran, no, ...stand };
}

it('also for an action that asks for no yes', async () => {
  const { ran, no, ask, book } = joined();
  no('desk.ping');
  expect(await ask('desk.ping')).toMatchObject({ refused: { reason: 'APPROVAL_DECLINED' } });
  expect(await ask('desk.help')).not.toHaveProperty('refused');
  expect(ran).toEqual(['help']);
  expect(book().filter(({ action }) => action === 'desk.ping')).toEqual([]);
});

it('but the yes of a person to the very same thing, given in the list later, counts', async () => {
  const { session, ran, no, ask } = joined();
  await session.updateState({ order: 'A-1' });
  no('desk.send', { euros: 5 });
  expect(await ask('desk.send', { payload: { euros: 5 } })).toHaveProperty('question');
  expect(await ask('desk.send', { payload: { euros: 5 } }, 'user')).not.toHaveProperty('refused');
  expect(ran).toEqual([{ euros: 5 }]);
});

it('and so it does where nobody but the list asks for that yes', async () => {
  const close = { does: 'Closes the desk', writes: [], principalPolicy: { requiresHumanApproval: true } };
  const session = defineJourneyMap('desk', { pages: { desk: { actions: { close } } } }).createSession({ node: 'desk', state: {}, onWarn: () => {}, requireHumanApproval: {} });
  let ran = 0;
  session.registerActions('desk', { handlers: { close: () => void (ran += 1) } });
  const { list, ask } = standInList();
  joinActionList(session, list);
  session.declineAsk((session.confirmAsk('desk.close') as { askId: string }).askId, { by: 'Dana' });
  expect(await ask('desk.close')).toHaveProperty('question');
  expect(await ask('desk.close', undefined, 'user')).not.toHaveProperty('refused');
  expect(ran).toBe(1);
});
