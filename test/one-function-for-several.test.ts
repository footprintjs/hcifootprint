/** One function that notes its own calls (`contextful`), and several parts of the page that bring it. */
import { describe, expect, it } from 'vitest';
import { contextful, defineJourneyMap } from '../src/index.js';

const later = () => new Promise((resolve) => setImmediate(resolve));

function page() {
  const row = { repeats: true, instances: () => ['A', 'B'], actions: { open: { does: 'Opens a row' } } };
  const warned: string[] = [];
  const session = defineJourneyMap('shop', {
    pages: { desk: { actions: { save: { does: 'Saves' }, send: { does: 'Sends' } }, areas: { row } } },
  }).createSession({ node: 'desk', state: {}, onWarn: (warning) => warned.push(warning) });
  let ran = 0;
  const shared = contextful((): number => {
    ran += 1;
    return 42;
  });
  return {
    session,
    shared,
    /** A part comes: with the shared function, or one of its own, for a button or for a row. Gives back how it leaves. */
    comes: (action: string, instance?: string, run = shared) =>
      session.registerActions(instance === undefined ? 'desk' : 'desk.row', { instance, handlers: { [action]: run } } as never).unregister,
    /** The app calls the function itself, as for a click of a person. What is noted, and whether somebody is warned? */
    async click(run: () => unknown = shared) {
      const [rows, words, before] = [session.transitions().length, warned.length, ran];
      run();
      await later();
      const noted = session.transitions().slice(rows).flatMap(({ cause, instance }) => (cause.affordanceId === undefined ? [] : [`${cause.inferred ? 'perhaps ' : ''}${[cause.affordanceId, instance].filter(Boolean).join(' of ')}`]));
      return { noted, warned: warned.slice(words).filter((word) => word.includes('contextful')).length, ran: ran - before };
    },
  };
}

describe('a function that several parts bring', () => {
  it('is noted as long as one of them is there, for one and the same button', async () => {
    const { comes, click } = page();
    const leaves = [comes('save'), comes('save'), comes('save')];
    for (const next of [1, 2]) {
      expect(await click()).toEqual({ noted: ['desk.save'], warned: 0, ran: 1 });
      leaves[next]();
      await later();
    }
    expect(await click()).toEqual({ noted: ['desk.save'], warned: 0, ran: 1 });
    leaves[0]();
    await later();
    expect(await click()).toEqual({ noted: [], warned: 0, ran: 1 });
  });

  it.each([['A', 'B', 0], ['B', 'A', 1]] as const)('is noted for row %s when row %s has left', async (stays, _left, at) => {
    const { comes, click } = page();
    const leaves = [comes('open', 'A'), comes('open', 'B')];
    leaves[1 - at]();
    await later();
    expect(await click()).toEqual({ noted: [`desk.row.open of ${stays}`], warned: 0, ran: 1 });
  });

  it.each([
    ['two rows', 'without a row', ['open A', 'open B'], 'desk.row.open'],
    ['two buttons', 'for the newest, as a guess', ['save', 'send'], 'perhaps desk.send'],
    ['a button and a row', 'for the newest, as a guess', ['save', 'open A'], 'perhaps desk.row.open'],
    ['a button and two rows', 'for the newest, as a guess', ['save', 'open A', 'open B'], 'perhaps desk.row.open'],
    ['a row, a button and a row', 'for the newest, as a guess', ['open A', 'save', 'open B'], 'perhaps desk.row.open'],
  ] as const)('for %s is noted %s, as nobody can say which one it was, and a warning says so once', async (_what, _how, parts, noted) => {
    const { comes, click } = page();
    for (const part of parts) comes(...(part.split(' ') as [string, string?]));
    expect(await click()).toEqual({ noted: [noted], warned: 1, ran: 1 });
    expect(await click()).toEqual({ noted: [noted], warned: 0, ran: 1 });
  });

  it.each([['save', 'save', 'direct-call', 'observed'], ['save', 'send', 'sensed-click', 'inferred']])('for %s and %s says how sure it is of that', async (one, other, basis, certainty) => {
    const { session, comes, click } = page();
    for (const button of [one, other]) comes(button);
    await click();
    expect(session.transitions().filter(({ cause }) => cause.kind === 'fired').map(({ attribution }) => attribution)).toEqual([{ principal: 'user', basis, certainty }]);
  });

  it('is noted for the newest, also when that one was there before', async () => {
    const { comes, click } = page();
    for (const button of ['save', 'send', 'save']) comes(button);
    expect(await click()).toEqual({ noted: ['perhaps desk.save'], warned: 1, ran: 1 });
  });

  it('gives the app its value, also when nobody can say which one it was', () => {
    const { comes, shared } = page();
    for (const row of ['A', 'B']) {
      comes('open', row);
      expect(shared()).toBe(42);
    }
  });

  it('warns once for a list, whatever rows it shows', async () => {
    const { comes, click } = page();
    const leaves = [comes('open', 'A'), comes('open', 'B')];
    expect(await click()).toEqual({ noted: ['desk.row.open'], warned: 1, ran: 1 });
    leaves[1]();
    comes('open', 'B');
    leaves[0]();
    comes('open', 'A');
    expect(await click()).toEqual({ noted: ['desk.row.open'], warned: 0, ran: 1 });
  });

  it('is one of two such functions, and each has its warning', async () => {
    const { comes, click } = page();
    const forRows = contextful(() => 0);
    for (const button of ['save', 'send']) comes(button);
    for (const row of ['A', 'B']) comes('open', row, forRows);
    for (const warned of [1, 0]) {
      expect(await click()).toMatchObject({ warned });
      expect(await click(forRows)).toMatchObject({ warned });
    }
  });

  it('is noted again when its part comes back', async () => {
    const { comes, click } = page();
    comes('save')();
    comes('save');
    expect(await click()).toEqual({ noted: ['desk.save'], warned: 0, ran: 1 });
  });

  it('stands for a button also while a dialog has a function of its own for it', async () => {
    const { comes, click } = page();
    for (const button of ['save', 'send']) comes(button);
    comes('save', undefined, contextful(() => 0));
    expect(await click()).toEqual({ noted: ['perhaps desk.send'], warned: 1, ran: 1 });
  });

  it('is followed to the next page, where nobody is stopped', async () => {
    const row = { repeats: true, instances: () => ['A', 'B'], actions: { open: { does: 'Opens a row', goTo: 'one' } } };
    const session = defineJourneyMap('shop', {
      pages: { all: { areas: { row } }, one: { actions: { refund: { does: 'Refunds' } } } },
    }).createSession({ node: 'all', state: {}, onWarn: () => {} });
    const open = contextful(() => {});
    for (const instance of ['A', 'B']) session.registerActions('all.row', { instance, handlers: { open } });
    open();
    await later();
    expect(session.node).toBe('one');
    session.registerActions('one', { handlers: { refund: () => {} } });
    expect(session.fire('one.refund', { source: 'user' }).ok).toBe(true);
  });

  it('says of a guess nowhere that a person has decided', async () => {
    const pay = { does: 'Pays', writes: ['paid'], humanDecides: { why: 'It is money', doneWhen: { paid: { eq: true } } } };
    for (const [others, by] of [[[], 'user'], [['look'], undefined]] as const) {
      const session = defineJourneyMap('shop', { pages: { desk: { actions: { look: { does: 'Looks' }, pay } } } })
        .createSession({ node: 'desk', state: { paid: false }, onWarn: () => {} });
      const shared = contextful(() => session.updateState({ paid: true }));
      for (const action of [...others, 'pay']) session.registerActions('desk', { handlers: { [action]: shared } } as never);
      shared();
      await later();
      expect(session.decisions().map(({ affordanceId, made, madeBy }) => ({ affordanceId, made, madeBy }))).toEqual([{ affordanceId: 'desk.pay', made: true, madeBy: by }]);
    }
  });

  it('for two rows still does for an agent what it asks for, in the row that it names', async () => {
    const { session, comes } = page();
    for (const row of ['A', 'B']) comes('open', row);
    expect(session.fire('desk.row.open', { instance: 'A', source: 'agent' }).ok).toBe(true);
    await later();
    expect(session.transitions().map(({ instance }) => instance)).toEqual(['A']);
  });

  describe.each([['once', 'instance'], ['once', 'payload'], ['single-flight', 'instance'], ['single-flight', 'payload']] as const)('with %s for each %s', (mode, scope) => {
    /** A list of two rows, with two buttons in each. A person has clicked in one row: may an agent press there, and in the other one? */
    async function afterAClick(functionFor: (row: string) => () => void, clicked: 'A' | 'B') {
      const pay = { does: 'Pays a row', writes: ['paid'], concurrency: { mode, scope } };
      const session = defineJourneyMap('shop', { pages: { desk: { areas: { row: { repeats: true, actions: { pay, quick: pay } } } } } })
        .createSession({ node: 'desk', state: {}, onWarn: () => {} });
      for (const instance of ['A', 'B']) session.registerActions('desk.row', { instance, handlers: { pay: functionFor(instance), quick: functionFor(instance) } });
      functionFor(clicked)();
      await later();
      const [noted] = session.transitions().filter(({ cause }) => cause.kind === 'fired');
      const may = (instance: string) => session.fire('desk.row.quick', { instance, source: 'agent' }).ok;
      return { noted: noted.instance, may: { [clicked]: may(clicked), other: may(clicked === 'A' ? 'B' : 'A') } };
    }

    it.each(['A', 'B'] as const)('holds an agent in the very row %s, when two buttons of a row share one', async (clicked) => {
      const own = { A: contextful(() => {}), B: contextful(() => {}) };
      expect(await afterAClick((row) => own[row as 'A'], clicked)).toEqual({ noted: clicked, may: { [clicked]: false, other: true } });
    });

    it('holds an agent in the newest row, when all rows share one and nobody can say which was clicked', async () => {
      const shared = contextful(() => {});
      expect(await afterAClick(() => shared, 'B')).toEqual({ noted: undefined, may: { B: false, other: true } });
    });
  });

  it.each([['save', undefined, 'desk.save'], ['open', 'A', 'desk.row.open']])('that calls itself again is one press, by whoever made it (%s %s)', async (action, instance, id) => {
    const { session, comes } = page();
    let left = 1;
    const again: () => number = contextful(() => (left-- > 0 ? again() : 0));
    comes(action, instance, again);
    session.fire(id as 'desk.save', { source: 'agent', instance } as never);
    await later();
    expect(left).toBe(-1);
    expect(session.transitions().filter(({ cause }) => 'affordanceId' in cause).map(({ cause }) => 'principal' in cause && cause.principal)).toEqual(['agent']);
  });

  describe('when a group puts another function in its place, and an old button still calls this one', () => {
    const other = () => contextful(() => 0);

    it('is noted as before, until the group leaves', async () => {
      const { session, shared, click } = page();
      session.registerHandlers({ group: 'bar', handlers: { 'desk.save': shared } });
      session.registerHandlers({ group: 'bar', handlers: { 'desk.save': other() } });
      expect(await click()).toEqual({ noted: ['desk.save'], warned: 0, ran: 1 });
      session.unregisterGroup('bar');
      expect(await click()).toEqual({ noted: [], warned: 0, ran: 1 });
    });

    it.each([['desk.save', 'desk.send'], ['desk.send', 'desk.save']])('is noted for what the group brings it for now (%s first)', async (...order) => {
      const { session, shared, click } = page();
      const bring = (handlers: Record<string, () => unknown>) => session.registerHandlers({ group: 'bar', handlers: Object.fromEntries(order.map((id) => [id, handlers[id]!])) });
      bring({ 'desk.save': shared, 'desk.send': other() });
      bring({ 'desk.save': other(), 'desk.send': shared });
      expect(await click()).toEqual({ noted: ['desk.send'], warned: 0, ran: 1 });
      // Now it is the old function of both, and the old button can be either of them.
      bring({ 'desk.save': other(), 'desk.send': other() });
      expect(await click()).toEqual({ noted: ['perhaps desk.send'], warned: 1, ran: 1 });
    });
  });

  it('is not noted when its own part has left and one with another function is there', async () => {
    const { comes, click } = page();
    comes('save', undefined, contextful(() => 0));
    comes('save')();
    await later();
    expect(await click()).toEqual({ noted: [], warned: 0, ran: 1 });
  });

  it('stays with the newer session when the part of an older one leaves', async () => {
    const [old, now] = [page(), page()];
    const leave = old.comes('save', undefined, now.shared);
    now.comes('save');
    leave();
    expect(await now.click()).toEqual({ noted: ['desk.save'], warned: 0, ran: 1 });
    expect(await old.click(now.shared)).toMatchObject({ noted: [] });
  });
});
