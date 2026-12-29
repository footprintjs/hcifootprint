import { expect, it } from 'vitest';
import { whyOf } from '../../src/action-list/refusal.js';

const said = (key: string, op: string, threshold: unknown, actualSummary: string, result = false) =>
  ({ key, op, threshold, actualSummary, result, redacted: false }) as const;

it('each condition stands under the name that it is about, and only what does not hold is said', () => {
  const evidence = [said('size', 'ne', null, 'null'), said('stock', 'gt', 0, '7', true), said('stock', 'lt', 5, '7')];
  expect(whyOf({ ok: false, reason: 'TOOL_DISABLED', evidence })).toEqual({
    reason: 'TOOL_DISABLED',
    evidence: [{ size: { ne: null, is: 'null' } }, { stock: { lt: 5, is: '7' } }],
  });
});

it('the rest is in the words of the session', () => {
  const flaw = { reason: 'PAYLOAD_INVALID', issues: 'too many' };
  expect(whyOf({ ok: false, ...flaw } as const)).toEqual(flaw);
});
