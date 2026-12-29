/** With the real FootTrail, as npm has it. The other tests here use a stand-in, which would not notice that the real one is different. */
import { readFileSync } from 'node:fs';
import { formatSlice, keysReadFromMap, sliceForKey } from 'foottrace';
import { createActions, createTrail } from 'foottrailjs';
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { createSession } from './shop.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The desk in a real list. A person has opened order A, and the agent has not looked yet. */
async function opened() {
  const session = createSession({ state: { order: '', card: '4111' }, redactedKeys: ['card'] });
  const sent: unknown[] = [];
  session.registerActions('desk', {
    handlers: {
      open: (input) => void session.updateState({ order: (input as { id: string }).id }),
      send: async () => {
        await later();
        sent.push(session.state()['order']);
        session.updateState({ voucher: 'V-1' });
      },
      pay: () => {
        throw new Error('no money');
      },
    },
  });
  await later();
  const trail = createTrail();
  const list = createActions(trail);
  const { leave } = joinActionList(session, list);
  session.fire('desk.open', { source: 'user', payload: { id: 'A' } });
  await later();
  return { session, sent, trail, leave, agent: list.agent() };
}

it('an agent has to look first, and then waits for the yes of a person', async () => {
  const { agent, sent } = await opened();
  expect(await agent.ask('desk.send')).toMatchObject({ refused: 'gone on' });
  agent.look();
  const answer = await agent.ask('desk.send');
  expect([answer, sent]).toMatchObject([{ refused: 'needs a yes', why: ['Send a voucher'] }, []]);
  expect(await answer.yes?.()).toMatchObject({ ended: 'done', changes: { voucher: 'V-1' } });
  expect(sent).toEqual(['A']);
});

it('a look says what an action takes, so a model knows what to hand over', async () => {
  const { agent } = await opened();
  const payload = { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] };
  const open = agent.look().offers.find(({ action }) => action === 'desk.open');
  expect(open).toMatchObject({ does: 'Open an order', takes: { properties: { payload }, required: ['payload'] } });
});

it('what runs is what the person has said yes to, however late the input reads differently', async () => {
  let ran = 0;
  for (let soon = 0; soon < 20; soon += 1) {
    const { agent, session } = await opened();
    const got: unknown[] = [];
    session.registerActions('desk', {
      handlers: {
        send: (input) => {
          got.push(input);
          session.updateState({ voucher: 'V-1' });
        },
      },
    });
    agent.look();
    let reads = 0;
    const answer = await agent.ask('desk.send', { payload: { get euros() { return ++reads > soon ? 5000 : 5; } } });
    await answer.yes?.();
    for (const input of got) expect(answer).toMatchObject({ why: [`Send a voucher: ${JSON.stringify(input)}`] });
    ran += got.length;
  }
  expect(ran).toBeGreaterThan(0);
});

it('both records go back from the voucher to the click of the person', async () => {
  const { agent, session, trail } = await opened();
  agent.look();
  await (await agent.ask('desk.send')).yes?.();
  const { commitLog, reads } = trail.record();
  const shared = formatSlice(sliceForKey(commitLog, 'voucher', keysReadFromMap(reads)));
  for (const way of [shared, session.why('voucher')]) expect(way).toMatch(/^desk\.send [^]*^ {2}desk\.open .*via order/m);
});

it('an agent hears what cannot be done now, what the session refuses, and what has failed', async () => {
  const { agent } = await opened();
  agent.look();
  expect(await agent.ask('other.back')).toMatchObject({ refused: 'not now' });
  expect(await agent.ask('desk.open', { payload: { id: 7 } })).toMatchObject({ refused: 'by the app', why: [{ reason: 'PAYLOAD_INVALID' }] });
  expect(await agent.ask('desk.pay')).toMatchObject({ ended: 'failed', why: 'no money' });
});

it('what is hidden reaches neither the agent nor the record', async () => {
  const { agent, trail } = await opened();
  expect(agent.look().state).toMatchObject({ order: 'A', card: 'REDACTED' });
  expect(JSON.stringify([agent.look(), trail.record().commitLog])).not.toContain('4111');
});

it('when the session has left, the list offers nothing, and a person goes on', async () => {
  const { agent, session, leave } = await opened();
  leave();
  expect(agent.look().offers).toEqual([]);
  expect(session.fire('desk.open', { source: 'user', payload: { id: 'B' } }).ok).toBe(true);
  await later();
  expect(session.state()['order']).toBe('B');
});

it('the package needs FootTrail, in a version that was tried here, and shares it with the page', () => {
  const { dependencies, devDependencies, peerDependencies, peerDependenciesMeta } = JSON.parse(readFileSync('package.json', 'utf8'));
  // npm stops at a version that does not fit, or warns at least. That is right here: the list asks for the yes of a person,
  // and one that means something else by it is worse than an install that stops.
  expect(peerDependencies.foottrailjs).toBe(devDependencies.foottrailjs);
  expect(peerDependenciesMeta).not.toHaveProperty('foottrailjs');
  expect(dependencies).not.toHaveProperty('foottrailjs'); // that could bring a second one, beside the one of the page
});
