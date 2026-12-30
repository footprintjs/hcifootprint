/**
 * ROWS OF A LIVE STORE, WITH AN ACTION THAT THE MAP DOES NOT KNOW. The first row declares it, and the others join. But each
 * has said for itself what its button does. So a person who is asked reads the words of the very row, and no button goes
 * because the row of something else has left.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph, fromLiveStore, type LiveAction } from '../src/index.js';

const REFUND = 'desk.ticket.refund';
const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const map = buildNavigationGraph('desk', { pages: { desk: { areas: { ticket: { does: 'One ticket', repeats: true } } } } });

/** A desk whose tickets come out of a store. Each row says itself what its button does. */
function desk(first: readonly string[], more: (row: string) => Partial<LiveAction> = () => ({})) {
  const paid: string[] = [];
  const warned: string[] = [];
  const row = (instance: string): LiveAction => ({
    node: 'desk.ticket', name: 'refund', instance, does: `Refund ${instance}`, input: 'none', reads: [], writes: [],
    handler: () => void paid.push(instance), ...more(instance),
  });
  let rows = first.map(row);
  let tell = () => {};
  const session = map.createSession({ node: 'desk', state: {}, onWarn: (text) => void warned.push(text) });
  const store = { actions: () => rows, subscribe: (heard: () => void) => ((tell = heard), () => {}) };
  const detach = fromLiveStore(store).attach(session, (text) => void warned.push(text));
  const list = createActions(createTrail());
  joinActionList(session, list);
  const agent = list.agent();
  agent.look();
  return {
    session, agent, paid, warned, detach,
    /** The store says anew which rows there are. A row can be given whole, where it says something else than before. */
    has: (...next: (string | LiveAction)[]) => { rows = next.map((each) => (typeof each === 'string' ? row(each) : each)); tell(); },
    row,
    /** What becomes of the click of a person. */
    click: (instance: string) => { const { ok, ...said } = session.fire(REFUND, { source: 'user', instance }); return ok ? 'ran' : (said as { reason: string }).reason; },
    offered: () => session.available().edges.map(({ affordanceId }) => affordanceId),
  };
}

/** The condition does not hold. The first row declares the action, and the others wait for their turn: that makes no difference. */
it.each<[where: string, row: (instance: string) => object, becomes: string]>([
  ['stands in the row', () => ({ when: { isOpen: { eq: true } } }), 'GUARD_FAILED'],
  ['is worked out by the class of the row', () => new (class { get when() { return { isOpen: { eq: true } }; } })(), 'ran'],
])('a condition that %s counts the same for each row, whoever came first', (_, more, becomes) => {
  const { session, has, click } = desk([]);
  session.updateState({ isOpen: false });
  const [a, b, c] = ['A', 'B', 'C'].map((instance) =>
    Object.assign(more(instance), { node: 'desk.ticket', name: 'refund', instance, does: 'Refund it', handler: () => {} }));
  for (const rows of [[a, b], [b], [b, c], [c, b], [c], [b]]) {
    has(...rows);
    expect(rows.map(({ instance }) => click(instance))).toEqual(rows.map(() => becomes));
  }
});

it('a function that only the class of a row has does not count, so its button has none (the guide says: give plain objects)', () => {
  const ran: string[] = [];
  class Row {
    readonly node = 'desk.ticket';
    readonly name = 'refund';
    readonly does = 'Refund it';
    constructor(readonly instance: string) {}
    handler() { ran.push(this.instance); }
  }
  const { has, click } = desk([]);
  has(new Row('A'), { ...new Row('B'), handler: () => void ran.push('B') });
  expect([click('A'), click('B')]).toEqual(['STILL_MOUNTING', 'ran']);
});

describe('what a person reads', () => {
  it('is what the very row says, and that one runs', async () => {
    const { agent, paid, warned } = desk(['A', 'B', 'C'], () => ({ confirm: true }));
    for (const instance of ['C', 'A', 'B']) {
      const answer = await agent.ask(REFUND, { instance });
      expect(answer).toMatchObject({ refused: 'needs a yes', why: [`Refund ${instance} "${instance}"`] });
      expect(await answer.yes?.()).toMatchObject({ ended: 'done' });
    }
    expect(paid).toEqual(['C', 'A', 'B']);
    expect(warned).toEqual([]);
  });

  it('stays with the function: both are those of the first moment, until the row is put there anew', async () => {
    const { agent, has, row, paid } = desk(['A', 'B'], () => ({ confirm: true }));
    const other = { ...row('B'), does: 'Refund B twice', handler: () => void paid.push('B', 'B') };
    has('A', other);
    const before = await agent.ask(REFUND, { instance: 'B' });
    expect(before).toMatchObject({ why: ['Refund B "B"'] });
    await before.yes?.();
    expect(paid.splice(0)).toEqual(['B']);
    has('A');
    has('A', other);
    agent.look();
    const now = await agent.ask(REFUND, { instance: 'B' });
    expect(now).toMatchObject({ why: ['Refund B twice "B"'] });
    await now.yes?.();
    expect(paid).toEqual(['B', 'B']);
  });

  it.each([
    ['has left and come back', {}],
    ['gives another reason why it is off', { blockedBecause: { says: 'It is being paid', clearedBy: 'app' as const } }],
  ])('is what they say yes to: where the row %s with other words, they are asked again', async (_how, more) => {
    const { agent, has, row, paid } = desk(['A', 'B'], () => ({ confirm: true }));
    const other = { ...row('B'), does: 'Refund B twice', handler: () => void paid.push('B', 'B'), ...more };
    const answer = await agent.ask(REFUND, { instance: 'B' });
    if (Object.keys(more).length === 0) has('A');
    has('A', other);
    const again = await answer.yes?.();
    expect(again).toMatchObject({ refused: 'needs a yes', why: ['Refund B twice "B"'] });
    expect(paid).toEqual([]);
  });

  it('stands in the record too', () => {
    const { session, click } = desk(['A', 'B']);
    expect([click('B'), session.transitions().at(-1)?.cause.does]).toEqual(['ran', 'Refund B']);
  });
});

describe('a row leaves', () => {
  it.each([[['A', 'B', 'C']], [['C', 'B', 'A']], [['B', 'A', 'C']], [['A', 'C', 'B']]])('one after the other, %j: every other button stays', async (order) => {
    const { has, click, offered, paid, warned, agent } = desk(['A', 'B', 'C']);
    let left = ['A', 'B', 'C'];
    for (const gone of order) {
      left = left.filter((each) => each !== gone);
      has(...left);
      paid.length = 0;
      expect(left.map(click)).toEqual(left.map(() => 'ran'));
      await later();
      expect(paid).toEqual(left);
      for (const instance of left) {
        agent.look();
        expect(await agent.ask(REFUND, { instance })).toMatchObject({ ended: 'done' });
      }
    }
    expect(offered()).not.toContain(REFUND); // and with the last row the action goes
    expect(click('A')).toBe('UNKNOWN_AFFORDANCE');
    expect(warned).toEqual([]);
  });

  it('what else the store says in the same moment still counts', () => {
    const { has, row, click, warned } = desk(['A', 'B', 'C'], () => ({ blockedBecause: { says: 'It is paid already', clearedBy: 'invalid' } }));
    has({ ...row('B'), enabled: false }, { ...row('C'), busy: 'Paying…' }, 'D');
    expect(['B', 'C', 'D'].map(click)).toEqual(['TOOL_DISABLED', 'ran', 'ran']);
    expect(warned).toEqual([]);
  });

  it('all of them at once, and the store comes back', () => {
    const { has, click, detach, offered } = desk(['A', 'B', 'C']);
    has();
    expect(offered()).not.toContain(REFUND);
    has('B', 'C');
    expect(['B', 'C'].map(click)).toEqual(['ran', 'ran']);
    detach();
    expect(offered()).not.toContain(REFUND);
  });

  it('and what a row says to hold back an agent goes on with that row', async () => {
    const { has, agent, click } = desk(['A', 'B', 'C'], (row) => (row === 'B' ? { confirm: true } : {}));
    has('B', 'C');
    agent.look();
    expect(await agent.ask(REFUND, { instance: 'B' })).toMatchObject({ refused: 'needs a yes', why: ['Refund B "B"'] });
    expect(click('B')).toBe('ran');
  });
});

describe('who speaks for all rows', () => {
  const read = (session: ReturnType<typeof desk>['session']) => session.available().edges.find(({ affordanceId }) => affordanceId === REFUND)?.description;

  it('the first one, and a row that comes or goes beside it changes nothing of what an agent has read', async () => {
    const { has, agent, session } = desk(['A', 'B']);
    has('A', 'B', 'C', 'D');
    has('A', 'B', 'C');
    expect(read(session)).toBe('Refund A');
    expect(await agent.ask(REFUND, { instance: 'B' })).toMatchObject({ ended: 'done' });
  });

  it('when that one has left, the newest of the others', () => {
    const { has, session } = desk(['A', 'B', 'C']);
    has('B', 'C');
    expect(read(session)).toBe('Refund C');
    has('B', 'C', 'D');
    expect(read(session)).toBe('Refund C'); // whoever comes still changes nothing
  });

  it('with all that it has said beside its words', () => {
    const { has, session, click } = desk(['A', 'B'], (row) => (row === 'B' ? { enabledWhen: { open: { eq: true } } } : {}));
    session.updateState({ open: false });
    expect(click('B')).toBe('ran'); // as long as A speaks for both
    has('B');
    expect(click('B')).toBe('TOOL_DISABLED');
    session.updateState({ open: true });
    expect(click('B')).toBe('ran');
  });

  it('nobody whose words are no declaration: the next one does, and every button stays', () => {
    const { has, warned, click, session } = desk(['A', 'B', 'C'], (row) => (row === 'C' ? { enabledWhen: {} } : {}));
    expect(warned).toEqual([]); // while another one speaks, nobody has to know
    has('B', 'C');
    expect(read(session)).toBe('Refund B');
    expect(['B', 'C'].map(click)).toEqual(['ran', 'ran']);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain(`'${REFUND}'`);
    expect(warned[0]).toContain('empty enabledWhen');
  });

  it('and where nobody is left who can, the action goes, and the app is told why, once', () => {
    const { has, warned, click, offered } = desk(['A', 'B', 'C', 'D'], (row) => (row === 'A' ? {} : { enabledWhen: {} }));
    has('B', 'C', 'D');
    expect(offered()).not.toContain(REFUND);
    expect(click('B')).toBe('UNKNOWN_AFFORDANCE');
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain('empty enabledWhen');
  });
});

describe('a row whose own words cannot be had', () => {
  it.each([
    ['none', { does: undefined }],
    ['only blanks', { does: '  ' }],
    ['no text', { does: 7 }],
  ])('%s: its button works, a person reads the name, and the app is told', async (_what, said) => {
    const { row, has, agent, click, warned } = desk(['A'], () => ({ confirm: true }));
    const { does: _does, ...rest } = row('B');
    has('A', Object.defineProperties(rest, Object.getOwnPropertyDescriptors(said)) as LiveAction);
    expect(click('B')).toBe('ran');
    agent.look();
    expect(await agent.ask(REFUND, { instance: 'B' })).toMatchObject({ refused: 'needs a yes', why: [`${REFUND} "B"`] });
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain(`Row 'B' brings a function for '${REFUND}'`);
  });
});

describe('parts that a component mounts', () => {
  const shop = () => {
    const ran: string[] = [];
    const warned: string[] = [];
    const session = buildNavigationGraph('shop', { pages: { shop: { areas: { ticket: { does: 'One ticket', repeats: true } } } } }).createSession({ node: 'shop', state: {}, onWarn: (text) => void warned.push(text) });
    const click = (id: string, instance?: string) => { const result = session.fire(id, { source: 'user', ...(instance ? { instance } : {}) }); return result.ok ? 'ran' : result.reason; };
    return { session, ran, warned, click };
  };

  it('two of them say what one button does: it stays when the first one goes', async () => {
    const { session, ran, click } = shop();
    const first = session.registerAction('shop', 'save', { does: 'Save it', handler: () => void ran.push('first') });
    const second = session.registerAction('shop', 'save', { does: 'Save it here', handler: () => void ran.push('second') });
    first.unregister();
    expect([click('shop.save'), session.transitions().at(-1)?.cause.does]).toEqual(['ran', 'Save it here']);
    await later();
    expect(ran).toEqual(['second']);
    second.unregister();
    expect(click('shop.save')).toBe('UNKNOWN_AFFORDANCE');
  });

  it('one that is made of a class brings its own conditions along when its turn comes', () => {
    const { session, ran, click } = shop();
    class Save {
      readonly #name: string;
      constructor(name: string) { this.#name = name; }
      get does() { return `Save ${this.#name}`; }
      get when() { return { isOpen: { eq: this.#name !== '' } }; }
      get enabledWhen() { return { isFull: { eq: false } }; }
      get writes() { return ['saved']; }
      handler = () => void ran.push(this.#name);
    }
    const first = session.registerAction('shop', 'save', new Save('it'));
    session.registerAction('shop', 'save', new Save('it here'));
    session.updateState({ isOpen: false, isFull: false });
    first.unregister();
    expect(click('shop.save')).toBe('GUARD_FAILED');
    session.updateState({ isOpen: true, isFull: true });
    expect(click('shop.save')).toBe('TOOL_DISABLED');
    session.updateState({ isFull: false });
    expect([click('shop.save'), session.transitions().at(-1)?.cause.does]).toEqual(['ran', 'Save it here']);
    expect(session.available().edges.find(({ affordanceId }) => affordanceId === 'shop.save')?.writes).toEqual(['saved']);
  });

  it('one whose words fail at being read keeps its button, and says nothing of what it does', () => {
    const { session, click } = shop();
    const first = session.registerAction('shop', 'save', { does: 'Save it', handler: () => {} });
    session.registerAction('shop', 'save', new (class { handler = () => {}; get does(): string { throw new Error('gone'); } })());
    expect([click('shop.save'), session.transitions().at(-1)?.cause.does]).toEqual(['ran', 'Save it']);
    first.unregister();
    expect(click('shop.save')).toBe('UNKNOWN_AFFORDANCE');
  });

  it('one that waits speaks later in the words that it came with, as the question to the person does', () => {
    const { session } = shop();
    const first = session.registerAction('shop', 'save', { does: 'Save it', handler: () => {} });
    const second = { does: 'Save it here', handler: () => {} };
    session.registerAction('shop', 'save', second);
    second.does = 'Save it there';
    first.unregister();
    expect(session.available().edges.find(({ affordanceId }) => affordanceId === 'shop.save')?.description).toBe('Save it here');
  });

  it('a row that brings only its function goes with the last one that has said what it does, and the app hears so beforehand', () => {
    const { session, click, warned } = shop();
    const whole = session.registerActions('shop.ticket' as never, { instance: 'A', actions: { drop: { does: 'Drop A', handler: () => {} } } } as never);
    session.registerActions('shop.ticket' as never, { instance: 'B', handlers: { drop: () => {} } } as never);
    expect(click('shop.ticket.drop', 'B')).toBe('ran');
    expect(warned.join('\n')).toContain('and its button goes when that row leaves');
    whole.unregister();
    expect(click('shop.ticket.drop', 'B')).toBe('UNKNOWN_AFFORDANCE');
  });
});
