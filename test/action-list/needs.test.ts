import { expect, it } from 'vitest';
import { needsOf } from '../../src/action-list/needs.js';

type Said = Parameters<typeof needsOf>[0];
type Doors = Parameters<typeof needsOf>[1];
const here = { offeredOnThisNode: true, guardPassed: true, node: 'desk', evidence: [] } as unknown as Said;
const open: Doors = {
  hasRows: () => false,
  heldByTree: () => undefined,
  isOff: () => undefined,
  isClosedTo: () => false,
  couldRun: () => true,
};

it('nothing stands in the way', () => {
  expect(needsOf(here, open, 'pay', 'agent')).toEqual([]);
});

it('on another page only that is said', () => {
  const doors = { ...open, isClosedTo: () => true };
  expect(needsOf({ ...here, offeredOnThisNode: false }, doors, 'pay', 'agent')).toEqual([{ reason: 'NOT_ON_NODE', node: 'desk' }]);
});

it('all that is known is said, in the words of the session', () => {
  const evidence = [{ key: 'order' }] as unknown as Said['evidence'];
  const doors: Doors = {
    hasRows: () => false,
    heldByTree: () => ({ reason: 'BLOCKED_BY_OVERLAY', overlay: 'dialog' }),
    isOff: () => ({ reason: 'TOOL_DISABLED', evidence: ['wait'] }),
    isClosedTo: () => true,
    couldRun: () => false,
  };
  expect(needsOf({ ...here, guardPassed: false, evidence }, doors, 'pay', 'agent')).toEqual([
    { reason: 'BLOCKED_BY_OVERLAY', overlay: 'dialog' },
    { reason: 'GUARD_FAILED', evidence },
    { reason: 'TOOL_DISABLED', evidence: ['wait'] },
    { reason: 'PRINCIPAL_NOT_ALLOWED' },
    { reason: 'NOT_MATERIALIZED' },
  ]);
});

it('that nothing is connected stops an agent only: a person can do it past the session', () => {
  const doors: Doors = { ...open, couldRun: () => false };
  expect(needsOf(here, doors, 'pay', 'agent')).toEqual([{ reason: 'NOT_MATERIALIZED' }]);
  expect(needsOf(here, doors, 'pay', 'user')).toEqual([]);
});

it('one of several rows has a button of its own, so nothing is said of it before it has a name', () => {
  const doors: Doors = { ...open, hasRows: () => true, isOff: () => ({ reason: 'TOOL_DISABLED' }) };
  expect(needsOf(here, doors, 'pay', 'agent')).toEqual([]);
});

it('asks for the one who wants to act', () => {
  const doors: Doors = { ...open, isClosedTo: (_id, by) => by === 'agent' };
  expect(needsOf(here, doors, 'pay', 'user')).toEqual([]);
  expect(needsOf(here, doors, 'pay', 'agent')).toEqual([{ reason: 'PRINCIPAL_NOT_ALLOWED' }]);
});
