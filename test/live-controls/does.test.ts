import { expect, it } from 'vitest';
import { doesOf } from '../../src/live-controls/does.js';

const contract = { does: 'Open it', invocation: 'inputless' } as const;

it('the words of the app stand as they are', () => {
  expect(doesOf(contract, {})).toBe('Open it');
  expect(doesOf({ ...contract, principal: { decisionOwner: 'either' } }, { bringsInput: false, busy: undefined })).toBe('Open it');
});

it('an agent hears beforehand what else the app has said', () => {
  const all = { ...contract, settle: { goTo: 'orders' }, principal: { decisionOwner: 'human' } } as const;
  expect(doesOf(all, { bringsInput: true, busy: 'Loading' })).toBe(
    'Open it (leads to the page "orders"; a person decides; sends what stands in the control; now: Loading)',
  );
});
