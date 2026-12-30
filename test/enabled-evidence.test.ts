/**
 * A SWITCHED-OFF CONTROL IS REFUSED WITH ITS PROOF.
 *
 * `enabledWhen` is machine-evaluated to decide the refusal, so the refusal names
 * the conjuncts that did not hold, in the shape `GUARD_FAILED` uses, and only
 * where the app DECLARED the condition: the imperative wires say "off" and
 * nothing else, so nothing else is said for them.
 *
 * What a hole costs is on the record. A production integration's relay fired a
 * disabled control, got back `TOOL_DISABLED` and nothing else, and told its
 * human *"a required field is probably empty"* — a sentence no part of the app
 * had said. Then it tried again. A hole in an answer is where a guess goes.
 *
 * MUTATION PROOFS (each one run):
 * - Drop `evidence` from the refusal (leaving the ledger row) and every reader
 *   of the proof goes red.
 * - Serve ALL the conjuncts instead of the failing ones → red: a condition
 *   that HELD, served as evidence, reads as part of the fix.
 * - Give an imperative `setEnabled(false)` an empty proof (`evidence: []`)
 *   instead of none → red: the polite form of inventing one.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import { agentPress } from './agent-press.js';

describe('off, and on again, from the side of the registration', () => {
  it('a control that arrives switched off says so, until its handle switches it on', () => {
    const map = buildNavigationGraph('shop', {
      pages: { catalog: { actions: { 'add-to-cart': { does: 'Add the dress to the cart' } } } },
    });
    const session = map.createSession({ node: 'catalog', state: {}, onWarn: () => undefined });
    const group = session.registerActions('catalog', {
      handlers: { 'add-to-cart': () => undefined },
      enabled: { 'add-to-cart': false },
    });
    const row = () => session.available().edges[0];

    expect(row()).toHaveProperty('enabled', false);
    group.setEnabled('add-to-cart', true);
    expect(row()).not.toHaveProperty('enabled');
  });

  it('a row without a function of its own is off while the one for all rows is', () => {
    const map = buildNavigationGraph('shop', {
      pages: {
        orders: { areas: { row: { repeats: true, instances: () => ['A-1'], actions: { cancel: { does: 'Cancel the order' } } } } },
      },
    });
    const session = map.createSession({ node: 'orders', state: {}, onWarn: () => undefined });
    const group = session.registerActions('orders.row', { handlers: { cancel: () => undefined }, enabled: { cancel: false } });
    const press = () => agentPress(session, 'orders.row.cancel', { instance: 'A-1' });

    expect(press()).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
    group.setEnabled('cancel', true);
    expect(press().ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// The proof the refusal already had
// ---------------------------------------------------------------------------

function wizardWithTwoConditions(state: Record<string, unknown>) {
  const map = buildNavigationGraph('wizard', {
    pages: {
      setup: {
        actions: {
          // Two conjuncts on purpose: one is why it is off, one is not.
          next: { does: 'Go on to the review step', enabledWhen: { recipe: { ne: '' }, agreed: { eq: true } } },
          restart: { does: 'Start over' },
        },
      },
    },
  });
  const session = map.createSession({ node: 'setup', state, onWarn: () => undefined });
  const group = session.registerActions('setup', {
    handlers: { next: () => undefined, restart: () => undefined },
  });
  return { session, group };
}

describe('a machine-proven refusal carries its proof', () => {
  it('serves the failing conjuncts on the fire result, in the GUARD_FAILED shape', () => {
    const { session } = wizardWithTwoConditions({ recipe: '', agreed: true });

    const refused = agentPress(session, 'setup.next');

    expect(refused).toMatchObject({ ok: false, reason: 'TOOL_DISABLED', affordanceId: 'setup.next' });
    expect((refused as { evidence?: unknown }).evidence).toMatchObject([
      { key: 'recipe', op: 'ne', result: false },
    ]);
  });

  it('ONLY the conjuncts that failed — the ones that held are not why it is off', () => {
    // `agreed` holds. Serving it beside the one that did not would tell a reader
    // that satisfying it is part of the fix, which is a claim nobody made.
    const { session } = wizardWithTwoConditions({ recipe: '', agreed: true });

    const refused = agentPress(session, 'setup.next') as { evidence?: { key: string }[] };

    expect(refused.evidence?.map((condition) => condition.key)).toEqual(['recipe']);
  });

  it('both failing conjuncts ride when both failed', () => {
    const { session } = wizardWithTwoConditions({ recipe: '', agreed: false });

    const refused = agentPress(session, 'setup.next') as { evidence?: { key: string }[] };

    expect(refused.evidence?.map((condition) => condition.key).sort()).toEqual(['agreed', 'recipe']);
  });

  it('the triage ledger sees what the agent saw', () => {
    const { session } = wizardWithTwoConditions({ recipe: '', agreed: true });

    agentPress(session, 'setup.next');

    const row = session.gaps().find((gap) => gap.rejectionReason === 'TOOL_DISABLED')!;
    expect(row.evidence).toMatchObject([{ key: 'recipe', result: false }]);
  });

  it('a redacted state key travels as the marker, never as its value', () => {
    // The proof is a NEW place a state value can ride out, so the rule that
    // governs every other one governs it: `redactedKeys` masks the reading and
    // the key name still travels, because a reader has to know WHICH condition
    // failed. Same marker as guard evidence — one word, everywhere.
    const map = buildNavigationGraph('vault', {
      pages: { home: { actions: { open: { does: 'Open the vault', enabledWhen: { pin: { eq: '1234' } } } } } },
    });
    const session = map.createSession({
      node: 'home',
      state: { pin: '9999' },
      redactedKeys: ['pin'],
      onWarn: () => undefined,
    });
    session.registerActions('home', { handlers: { open: () => undefined } });

    const refused = agentPress(session, 'home.open') as {
      evidence?: { key: string; actualSummary: string; redacted: boolean }[];
    };

    expect(refused.evidence?.[0]).toMatchObject({ key: 'pin', redacted: true, actualSummary: '[REDACTED]' });
    expect(JSON.stringify(refused)).not.toContain('9999');
  });
});

describe('an imperative switch-off invents nothing', () => {
  it('setEnabled(false) carries NO evidence — the app named no condition', () => {
    // THE ATTACK: filling the hole with conjuncts. A registration, a group
    // handle and a live store row each say "off" and say nothing else. Reaching
    // for a reason here is exactly the invented diagnosis this surface exists to
    // end, and an empty array would be its polite form — so the key is absent.
    const map = buildNavigationGraph('shop', {
      pages: { catalog: { actions: { 'add-to-cart': { does: 'Add the dress to the cart' } } } },
    });
    const session = map.createSession({ node: 'catalog', state: {}, onWarn: () => undefined });
    session.registerActions('catalog', {
      handlers: { 'add-to-cart': () => undefined },
      enabled: { 'add-to-cart': false },
    });

    const refused = agentPress(session, 'catalog.add-to-cart');

    expect(refused).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
    expect(refused).not.toHaveProperty('evidence');
    expect(session.gaps().find((gap) => gap.rejectionReason === 'TOOL_DISABLED')).not.toHaveProperty('evidence');
  });

  it('a DECLARATION that holds while the handle says off is still no evidence', () => {
    // The sharpest form: the condition is met, so nothing about it failed. The
    // control is off because the app switched it off, and that is the whole
    // record — a conjunct served here would be a true-looking lie about the
    // cause.
    const { session, group } = wizardWithTwoConditions({ recipe: 'sourdough', agreed: true });
    group.setEnabled('next', false);

    const refused = agentPress(session, 'setup.next');

    expect(refused).toMatchObject({ ok: false, reason: 'TOOL_DISABLED' });
    expect(refused).not.toHaveProperty('evidence');
  });

  it('an unevaluable key never becomes a named conjunct', () => {
    // The state view has never held `recipe`, so nothing about it was read. A
    // key the library could not look at may not be reported as a key that
    // failed — the same asymmetry that keeps it from greying the control at all.
    const { session } = wizardWithTwoConditions({ agreed: false });

    const refused = agentPress(session, 'setup.next') as { evidence?: { key: string }[] };

    expect(refused.evidence?.map((condition) => condition.key)).toEqual(['agreed']);
  });

  it('no published union grew for any of it', () => {
    // `FireResult.reason` and `GapRecord.rejectionReason` grow in lockstep, so a
    // new word here would land in every triage export as a refusal class no app
    // asked for. This is a FIELD on the arm that already existed.
    const { session } = wizardWithTwoConditions({ recipe: '', agreed: true });
    const refused = agentPress(session, 'setup.next');

    expect((refused as { reason: string }).reason).toBe('TOOL_DISABLED');
    expect(session.gaps().at(-1)!.rejectionReason).toBe('TOOL_DISABLED');
  });
});
