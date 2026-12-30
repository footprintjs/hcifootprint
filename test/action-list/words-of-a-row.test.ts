/**
 * EACH ROW CAN BRING THE WHOLE ACTION, WITH WORDS OF ITS OWN. Then a person who is asked reads the words of the very row that
 * is meant. The function was always the one of that row, so other words would be a yes to something else.
 */
import { createActions, createTrail } from 'foottrailjs';
import { expect, it, vi } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import { buildNavigationGraph } from '../../src/index.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A list of people. Each row says itself what its button does. */
async function office() {
  const map = buildNavigationGraph('office', { pages: { office: { areas: { person: { does: 'One person', repeats: true } } } } });
  const onWarn = vi.fn();
  const session = map.createSession({ node: 'office', state: {}, onWarn });
  const fired: string[] = [];
  const row = (instance: string, name: string) => {
    const fire = { does: `Fire ${name}`, input: 'none', reads: [], writes: [], confirm: true, handler: () => void fired.push(name) };
    return session.registerActions('office.person', { instance, actions: { fire } } as never);
  };
  const rows = { ada: row('A', 'Alice'), bob: row('B', 'Bob') };
  await later();
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  return { session, agent, fired, rows, row, warned: () => onWarn.mock.calls.flat().join('\n') };
}

it('a person reads the words of the row that is meant, and that one runs', async () => {
  const { agent, fired, session } = await office();
  for (const [instance, name] of [['A', 'Alice'], ['B', 'Bob']]) {
    const answer = await agent.ask('office.person.fire', { instance });
    expect(answer).toMatchObject({ refused: 'needs a yes', why: [`Fire ${name} "${instance}"`] });
    expect(await answer.yes?.()).toMatchObject({ ended: 'done' });
  }
  expect(fired).toEqual(['Alice', 'Bob']);
  expect(session.transitions().filter(({ instance }) => instance).map(({ cause, instance }) => [instance, cause.does])).toEqual([['A', 'Fire Alice'], ['B', 'Fire Bob']]);
});

it('a row that was put there twice speaks with its newest words, for itself alone and only while they are there', async () => {
  const { session, row } = await office();
  const said = (instance: string) => {
    const pressed = session.fire('office.person.fire', { source: 'user', instance });
    return pressed.ok && pressed.transition.cause.does;
  };
  const again = row('A', 'Alicia');
  expect([said('A'), said('B')]).toEqual(['Fire Alicia', 'Fire Bob']);
  again.unregister();
  expect([said('A'), said('B')]).toEqual(['Fire Alice', 'Fire Bob']);
});

/** Row A brings the whole action, and row B only its function. `shared`: a part that stands for all rows brings it too. */
async function halfDone({ shared }: { readonly shared: boolean }) {
  const map = buildNavigationGraph('office', { pages: { office: { areas: { person: { does: 'One person', repeats: true } } } } });
  const onWarn = vi.fn();
  const session = map.createSession({ node: 'office', state: {}, onWarn });
  const fired: string[] = [];
  const whole = (does: string, name: string) => ({ actions: { fire: { does, input: 'none', reads: [], writes: [], confirm: true, handler: () => void fired.push(name) } } });
  if (shared) session.registerActions('office.person', whole('Fire this person', 'whoever') as never);
  session.registerActions('office.person', { instance: 'A', ...whole('Fire Alice', 'Alice') } as never);
  session.registerActions('office.person', { instance: 'B', handlers: { fire: () => void fired.push('Bob') } } as never);
  await later();
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  return { session, agent, fired, warned: () => onWarn.mock.calls.flat().join('\n') };
}

it('a row that brings only its function never speaks with the words of another row', async () => {
  const { agent, fired, session, warned } = await halfDone({ shared: false });
  const answer = await agent.ask('office.person.fire', { instance: 'B' });
  expect(answer).toMatchObject({ refused: 'needs a yes', why: ['office.person.fire "B"'] }); // nobody has said what it does there
  await answer.yes?.();
  expect(fired).toEqual(['Bob']);
  expect(session.transitions().at(-1)).toMatchObject({ instance: 'B', cause: { affordanceId: 'office.person.fire' } });
  expect(session.transitions().at(-1)?.cause).not.toHaveProperty('does');
  expect(warned()).toContain("Row 'B' brings a function for 'office.person.fire'");
  expect(warned()).toContain('Declare it in the map');
});

it('what is said for all rows holds for a row that says nothing of its own', async () => {
  const { agent, fired, warned } = await halfDone({ shared: true });
  const answer = await agent.ask('office.person.fire', { instance: 'B' });
  expect(answer).toMatchObject({ refused: 'needs a yes', why: ['Fire this person "B"'] });
  await answer.yes?.();
  expect(fired).toEqual(['Bob']);
  expect(warned()).not.toContain("Row 'B'");
});

it('the app is told that an agent reads only the newest words, and how to do it better', async () => {
  const { warned, row } = await office();
  expect(warned()).toContain("'office.person.fire' is declared by more than one row");
  expect(warned()).toContain('Declare it in the map');
  expect(warned()).not.toContain('is declared more than once');
  row('A', 'Alicia'); // the same row once more: that is a part which was put there twice
  expect(warned()).toContain("'office.person.fire' is declared more than once");
  expect(warned().match(/is declared by more than one row/g)).toHaveLength(1);
});
