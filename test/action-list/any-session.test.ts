/** Made-up sessions. Whatever happens: the session does the same with a list as without one, and the list hears all of it. */
import { expect, it } from 'vitest';
import { joinActionList } from '../../src/action-list/index.js';
import type { ActionListPort } from '../../src/action-list/types.js';
import type { TransitionRecord } from '../../src/index.js';
import { createSession } from './shop.js';
import { standInList } from './stand-in-list.js';

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const withoutTime = (value: unknown) => JSON.parse(JSON.stringify(value, (name, each) => (name === 'timestamp' ? undefined : each)));
/** The same throws for the same seed. */
function dice(seed: number) {
  let at = seed * 7919 + 1;
  return (sides: number) => ((at = Math.imul(at ^ (at >>> 15), 2246822519) ^ (at >>> 13)) >>> 4) % sides;
}

async function play(seed: number, list?: ActionListPort) {
  const roll = dice(seed);
  const jobs: (() => void)[] = [];
  const session = createSession({ state: { order: 'A', notes: ['first'], card: '4111' }, redactedKeys: ['card'] });
  let n = 0;
  const handlers = {
    open: () => session.updateState({ order: `order ${n++}` }),
    note: () => session.updateState({ notes: [...(session.state()['notes'] as string[]), `note ${n++}`] }),
    pay: () => Promise.reject(new Error('no money')),
    send: () => new Promise<void>((resolve) => jobs.push(() => resolve(void session.updateState({ voucher: n++ })))),
    help: () => void jobs.push(() => session.updateState({ order: `late ${n++}`, voucher: n })),
    check: () => session.updateState({ checked: n++ % 2 === 0 }),
    ping: () => (n % 2 ? { ok: 'unknown' } : 'hello'),
  };
  const ids = Object.keys(handlers).map((name) => `desk.${name}`);
  session.registerActions('desk', { handlers } as never);
  await later();
  const joinsAt = roll(4);
  for (let turn = 0; turn < 24; turn++) {
    if (list && turn === joinsAt) joinActionList(session, list);
    const fired = session.transitions().filter(({ cause }) => cause.kind === 'fired');
    const some = fired[roll(fired.length || 1)];
    const move = roll(12);
    if (move < 6) session.fire(ids[roll(ids.length)], { source: move < 4 ? 'user' : 'system', payload: { id: 'B' } });
    if (move === 6) session.updateState([{ order: 'app' }, { notes: [`app ${turn}`] }, { card: `${turn}` }, { paid: turn }][roll(4)]);
    if (move === 7 && some) session.updateState({ sent: turn }, { transitionId: some.id });
    if (move === 8 && some?.outcome !== 'rolled-back' && some?.outcome !== 'rejected') try_(() => session.reject(some.id));
    if (move > 8) jobs.shift()?.();
    if (roll(3) === 0) await later();
  }
  while (jobs.length > 0) jobs.shift()!();
  await later();
  return session;
}
/** The session itself says no to some of it, such as taking back what has failed already. */
function try_(work: () => void) {
  try {
    work();
  } catch {
    // Nothing has happened then.
  }
}
/** The end that the session's own words say. */
function endOf(row: TransitionRecord, effect: string | undefined): string | undefined {
  if (row.outcomeUnknown) return 'noAnswer';
  if (row.outcome === 'rejected' || row.outcome === 'rolled-back') return 'failed';
  if (row.cause.kind === 'fired' && effect === undefined) return undefined;
  return effect === 'refused' ? 'failed' : 'done';
}

it('60 of them', async () => {
  let rows = 0;
  for (let seed = 0; seed < 60; seed++) {
    const alone = await play(seed);
    const { list, lines } = standInList();
    const session = await play(seed, list);
    const at = `seed ${seed}`;
    expect(withoutTime([session.transitions(), session.commitLog(), session.state(), session.gaps()]), at).toEqual(
      withoutTime([alone.transitions(), alone.commitLog(), alone.state(), alone.gaps()]),
    );
    const log = session.commitLog();
    const lineOf = new Map(lines.map((line) => [(line.about as { transitionId?: string } | undefined)?.transitionId, line]));
    expect(lines.filter(({ about }) => about), at).toHaveLength(lineOf.size - 1); // one for each row, and one for all without a row
    for (const row of session.transitions()) {
      const line = lineOf.get(row.id);
      if (!line) continue; // it stood there before the list came
      rows++;
      const effect = row.cause.kind === 'fired' ? session.settlementIfKnown(row.id)?.effectStatus : 'performed';
      expect(line.said.filter(([word]) => word !== 'landed').at(-1)?.[0], `${at} ${row.id}`).toBe(endOf(row, effect));
      const own = new Set(log.filter(({ runtimeStageId }) => runtimeStageId === row.id).flatMap(({ trace }) => trace.map(({ path }) => path)));
      const told = line.said.flatMap((given) => Object.keys(Object(given.find((each, place) => place > 0 && typeof each === 'object' && !(each instanceof Error)))));
      expect(told.filter((name) => !own.has(name)), `${at} ${row.id}`).toEqual([]);
    }
    expect(JSON.stringify(lines), at).not.toContain('4111');
  }
  expect(rows).toBeGreaterThan(400);
}, 60_000); // a busy computer is no fault of these sessions
