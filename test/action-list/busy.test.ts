/**
 * WHAT THE APP IS DOING WITH A BUTTON IS READ BY AN AGENT, IN THE WORDS OF THE APP. It stops nobody: `busy` is what the app
 * has said, and not a door that it has shut. Without it, an agent cannot tell a button at work from one that is free.
 */
import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { buildNavigationGraph } from '../../src/index.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const map = buildNavigationGraph('bank', {
  pages: {
    bank: {
      actions: {
        send: { does: 'Send the money', input: 'none', reads: [], writes: ['sent'] },
        help: { does: 'Open the help', input: 'none', reads: [], writes: [] },
      },
    },
  },
});

async function open(busy?: { send: string }) {
  const session = map.createSession({ node: 'bank', state: { sent: 0 }, onWarn: () => undefined });
  let sent = 0;
  const handlers = { send: (): void | Promise<void> => void session.updateState({ sent: (sent += 1) }), help: () => undefined };
  const buttons = session.registerActions('bank', { handlers, ...(busy && { busy }) });
  await later();
  const list = createActions(createTrail());
  const { leave } = joinActionList(session, list);
  const agent = list.agent();
  const reads = () => agent.look().offers.find(({ action }) => action === 'bank.send')?.does;
  return { session, buttons, handlers, list, leave, agent, reads, sent: () => sent };
}
const SENDING = 'Sending the money…';

it('as long as the app says so, and at once', async () => {
  const { buttons, reads } = await open();
  expect(reads()).toBe('Send the money');
  buttons.setBusy('send', SENDING);
  expect(reads()).toBe('Send the money (now: Sending the money…)');
  buttons.setBusy('send', 'Waiting for the bank…');
  expect(reads()).toBe('Send the money (now: Waiting for the bank…)');
  buttons.setBusy('send', undefined);
  expect(reads()).toBe('Send the money');
});

it('also when it says so while the button is put on the page', async () => {
  const { reads, buttons } = await open({ send: SENDING });
  expect(reads()).toBe('Send the money (now: Sending the money…)');
  buttons.setBusy('send', undefined);
  expect(reads()).toBe('Send the money');
});

it('it is told, and stops nobody', async () => {
  const { buttons, agent, sent } = await open();
  buttons.setBusy('send', SENDING);
  agent.look();
  expect(await agent.ask('bank.send')).toMatchObject({ ended: 'done', changes: { sent: 1 } });
  expect(sent()).toBe(1);
});

it('who has looked before that has to look again, and then reads it. The other buttons stay as they were', async () => {
  const { buttons, agent, sent } = await open();
  agent.look();
  buttons.setBusy('send', SENDING);
  expect(await agent.ask('bank.help')).toMatchObject({ ended: 'done' });
  const [answer] = await agent.turn([{ ask: 'bank.send' }]);
  expect(answer).toMatchObject({ refused: 'gone on', now: { offers: [{ action: 'bank.send', does: 'Send the money (now: Sending the money…)' }] } });
  expect(sent()).toBe(0);
  expect(await agent.turn([{ ask: 'bank.send' }])).toMatchObject([{ ended: 'done' }]);
});

it('a press that says so only while it is at work leaves nothing new to read', async () => {
  const { session, buttons, handlers, agent, reads } = await open();
  handlers.send = async () => undefined;
  const send = async () => {
    buttons.setBusy('send', SENDING);
    await later();
    session.updateState({ sent: 7 });
    buttons.setBusy('send', undefined);
  };
  session.registerActions('bank', { handlers: { send } });
  await later();
  expect(reads()).toBe('Send the money');
  const [answer] = await agent.turn([{ ask: 'bank.send' }]);
  expect(answer).toMatchObject({ ended: 'done', changes: { sent: 7 } });
  expect(answer).not.toHaveProperty('now');
});

it('a part that is put on the page anew says it for itself', async () => {
  const { session, buttons, reads } = await open({ send: SENDING });
  const again = session.registerActions('bank', { handlers: { send: () => undefined }, busy: { send: 'Asking the bank…' } });
  await later();
  expect(reads()).toBe('Send the money (now: Asking the bank…)');
  again.unregister();
  await later();
  expect(reads()).toBe('Send the money (now: Sending the money…)');
  buttons.unregister();
  await later();
  expect(reads()).toBeUndefined();
});

it('nothing of it stays when the session leaves', async () => {
  const { buttons, leave, agent } = await open({ send: SENDING });
  leave();
  buttons.setBusy('send', 'Waiting for the bank…');
  expect(agent.look()).toMatchObject({ offers: [], notNow: [] });
});
