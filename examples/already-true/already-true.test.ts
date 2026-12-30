/**
 * The example is a TEST, so the transcript in the docs cannot rot: it drives
 * the same wiring through the same list and asserts what came back.
 */
import { describe, expect, it, vi } from 'vitest';
import { main, pressed } from './run.js';

describe('the already-true example', () => {
  it('answers at once, with the conditions that held before the press in the record', async () => {
    const { heard, record } = await pressed('billing', 'workspace.open-billing');
    expect(heard).toMatchObject({ ended: 'done' });
    expect(record).toMatchObject({ effectStatus: 'performed', verifyHeld: true, stillWaiting: [] });
    expect(record.alreadyTrue).toHaveLength(1);
  });

  it('leaves the ordinary press exactly as it was', async () => {
    const { heard, record } = await pressed('claims', 'workspace.open-billing');
    expect(heard).toMatchObject({ ended: 'done', changes: { 'view.domain': 'billing' } });
    expect(record).toMatchObject({ effectStatus: 'performed', effectVerified: true, stillWaiting: [] });
    expect(record.alreadyTrue).toBeUndefined();
  });

  it('and says nothing at all about an action that declares no verify — the honest limit', async () => {
    const { heard, record } = await pressed('claims', 'workspace.open-claims');
    // Still waiting, because the app's store published nothing and this action
    // gave the library no value to compare. Printed in the transcript on
    // purpose: it is what the one line of `verify` buys.
    expect(heard).toBe('nothing yet');
    expect(record.stillWaiting).toHaveLength(1);
    expect(record.alreadyTrue).toBeUndefined();
  });

  it('the transcript runs clean', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await main();
    const printed = log.mock.calls.map((call) => call.join(' ')).join('\n');
    log.mockRestore();
    expect(printed).toContain('ALREADY TRUE');
    expect(printed).toContain('"alreadyTrue"');
    expect(printed).toContain('THE HONEST LIMIT');
  });
});
