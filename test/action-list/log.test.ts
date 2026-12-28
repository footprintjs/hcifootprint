import { expect, it } from 'vitest';
import { createLog } from '../../src/action-list/log.js';
import { insideOf } from '../../src/traverse/inside.js';
import { createSession } from './shop.js';

it('says what is new, once and in order', () => {
  const session = createSession();
  const log = createLog(insideOf(session));
  session.updateState({ order: 'A' }, { stimulus: 'push' });
  session.updateState({ order: 'B' }, { stimulus: 'timeout' });
  expect(log.newRows().map(({ cause }) => cause.stimulus)).toEqual(['push', 'timeout']);
  expect(log.newCommits().map(({ overwrite }) => overwrite)).toEqual([{ order: 'A' }, { order: 'B' }]);
  expect([log.newRows(), log.newCommits()]).toEqual([[], []]);
  session.updateState({ order: 'C' }, { stimulus: 'push' });
  expect(log.newRows()).toHaveLength(1);
});

it('leaves out that a part of the page came or went', async () => {
  const session = createSession();
  const log = createLog(insideOf(session));
  session.registerActions('desk', { handlers: { ping: () => 'hello' } });
  await new Promise((resolve) => setImmediate(resolve));
  expect(session.transitions().some(({ cause }) => cause.stimulus === 'structure-swap')).toBe(true);
  expect(log.newRows()).toEqual([]);
});
