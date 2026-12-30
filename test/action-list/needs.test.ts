import { expect, it } from 'vitest';
import { needsOf } from '../../src/action-list/needs.js';

type Said = Parameters<typeof needsOf>[0];
type Doors = Parameters<typeof needsOf>[1];
const here = { offeredOnThisNode: true, guardPassed: true, node: 'desk', evidence: [] } as unknown as Said;
const open: Doors = {
  hasRows: () => false,
  heldByTree: () => undefined,
  isOff: () => undefined,
  closedTo: () => undefined,
  couldRun: () => true,
  heldByFirst: () => undefined,
};

const nowhere = () => undefined;
/** As the session says it, with more in it than an agent has to read in each look. */
const no = (reason: string) => ({ ok: false, reason, affordanceId: 'pay' }) as const;

it('nothing stands in the way', () => {
  expect(needsOf(here, open, 'pay', 'agent', nowhere)).toEqual([]);
});

it('on another page only that is said, with the button that leads there', () => {
  const doors = { ...open, closedTo: () => no('PRINCIPAL_NOT_ALLOWED') };
  const elsewhere = { ...here, offeredOnThisNode: false };
  expect(needsOf(elsewhere, doors, 'pay', 'agent', nowhere)).toEqual([{ reason: 'NOT_ON_NODE', node: 'desk' }]);
  expect(needsOf(elsewhere, doors, 'pay', 'agent', () => 'desk.to#till')).toEqual([
    { reason: 'NOT_ON_NODE', node: 'desk', goBy: 'desk.to-till' },
  ]);
});

it('all that is known is said, in the words of the session', () => {
  const evidence = [{ key: 'order', op: 'ne', threshold: '', actualSummary: '""', result: false, redacted: false }];
  const doors: Doors = {
    hasRows: () => false,
    heldByTree: () => ({ reason: 'BLOCKED_BY_OVERLAY', overlay: 'dialog' }),
    isOff: () => ({ reason: 'TOOL_DISABLED', evidence, blockedBecause: 'Open an order first.' }),
    closedTo: () => no('PRINCIPAL_NOT_ALLOWED'),
    couldRun: () => false,
    heldByFirst: () => no('PRIOR_FIRE_PENDING'),
  };
  expect(needsOf({ ...here, guardPassed: false, evidence }, doors, 'pay', 'agent', nowhere)).toEqual([
    { reason: 'BLOCKED_BY_OVERLAY', overlay: 'dialog' },
    { reason: 'GUARD_FAILED', evidence: [{ order: { ne: '', is: '""' } }] },
    { reason: 'TOOL_DISABLED', evidence: [{ order: { ne: '', is: '""' } }], blockedBecause: 'Open an order first.' },
    { reason: 'PRINCIPAL_NOT_ALLOWED' },
    { reason: 'NOT_MATERIALIZED' },
    { reason: 'PRIOR_FIRE_PENDING' },
  ]);
});

it('that nothing is connected stops an agent, and one that nobody knows: a person can do it past the session', () => {
  const doors: Doors = { ...open, couldRun: () => false };
  for (const by of ['agent', 'unknown'] as const) {
    expect(needsOf(here, doors, 'pay', by, nowhere)).toEqual([{ reason: 'NOT_MATERIALIZED' }]);
  }
  for (const by of ['user', 'system'] as const) expect(needsOf(here, doors, 'pay', by, nowhere)).toEqual([]);
});

it('one of several rows has a button of its own, so nothing is said of it before it has a name', () => {
  const doors: Doors = { ...open, hasRows: () => true, isOff: () => ({ reason: 'TOOL_DISABLED' }) };
  expect(needsOf(here, doors, 'pay', 'agent', nowhere)).toEqual([]);
});

it('asks for the one who wants to act', () => {
  const doors: Doors = { ...open, closedTo: (_id, by) => (by === 'agent' ? no('PRINCIPAL_NOT_ALLOWED') : undefined) };
  expect(needsOf(here, doors, 'pay', 'user', nowhere)).toEqual([]);
  expect(needsOf(here, doors, 'pay', 'agent', nowhere)).toEqual([{ reason: 'PRINCIPAL_NOT_ALLOWED' }]);
});
