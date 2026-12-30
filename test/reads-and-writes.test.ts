/**
 * WHAT A CONTROL READS AND WHAT IT WRITES, as the app has said it.
 *
 * `writes` says what a control CHANGES. `reads` says what its outcome is
 * COMPUTED FROM. An action list knows by both which changes an agent has to have
 * seen before it presses.
 *
 * THE LAW IT IS BUILT UNDER, pinned below:
 * - DECLARED, NEVER INFERRED. Not scanned out of a handler, not promoted from a
 *   guard, not guessed from a write. Which keys matter is MEANING, and meaning
 *   stays on the app's side of the seam.
 * - PRESENCE-ONLY, SILENT BY DEFAULT. No declaration ⇒ no key on the edge.
 * - NAMES ONLY, NO VALUES.
 *
 * MUTATION PROOF: drop the copy in `available()` and share the frozen spec array
 * → red: a consumer sorting the list in place reaches the graph.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { buildNavigationGraph } from '../src/index.js';

/**
 * The claims desk from the campaign, reduced to what the question needs: a
 * control that computes its outcome from a key it does not guard on, beside two
 * that declare no reads at all.
 */
function claimsDesk(opts?: { declareReads?: boolean; declareWrites?: boolean }) {
  const map = buildNavigationGraph('desk', {
    pages: {
      ledger: {
        actions: {
          'settle-claim': {
            does: 'Settle the claim for the amount on it',
            ...(opts?.declareWrites === false ? {} : { writes: ['purse.left'] }),
            // The guard reads `claim.stage`; the OUTCOME reads `claim.total`,
            // and only the app knows that.
            ...(opts?.declareReads === false ? {} : { reads: ['claim.total'] }),
            when: { 'claim.stage': { in: ['open', 'reopened'] } },
          },
          'send-back': { does: 'Send the claim back', writes: ['claim.stage'] },
          'top-up': { does: 'Top the purse up', writes: ['purse.left'] },
        },
      },
    },
  });
  const session = map.createSession({
    node: 'ledger',
    state: { 'claim.stage': 'open', 'claim.total': 200, 'purse.left': 1000 },
    onWarn: () => undefined,
  });
  session.registerActions('ledger', {
    handlers: {
      'settle-claim': () => void session.updateState({ 'purse.left': 800 }),
      'send-back': () => undefined,
      'top-up': () => undefined,
    },
  });
  return { map, session };
}

describe('the declaration threads from the app to every reader', () => {
  it('reaches the compiled affordance', () => {
    const { map } = claimsDesk();
    expect(map.spec.affordances['ledger.settle-claim'].effect).toEqual({
      writes: ['purse.left'],
      reads: ['claim.total'],
    });
  });

  it('reaches the in-process edge, as a COPY a consumer may sort in place', () => {
    const { map, session } = claimsDesk();
    const edge = session.available().edges.find((e) => e.affordanceId === 'ledger.settle-claim')!;
    expect(edge.reads).toEqual(['claim.total']);
    edge.reads!.push('mine');
    expect(map.spec.affordances['ledger.settle-claim'].effect!.reads).toEqual(['claim.total']);
  });

  it('the declared writes reach the edge too, as a COPY a consumer may sort in place', () => {
    const { map, session } = claimsDesk();
    const edge = session.available().edges.find((e) => e.affordanceId === 'ledger.settle-claim')!;
    expect(edge.writes).toEqual(['purse.left']);
    edge.writes!.push('mine');
    expect(map.spec.affordances['ledger.settle-claim'].effect!.writes).toEqual(['purse.left']);
  });

  it('an app that declares no reads carries no key anywhere', () => {
    const { map, session } = claimsDesk({ declareReads: false });
    expect(map.spec.affordances['ledger.settle-claim'].effect).toEqual({ writes: ['purse.left'] });
    const edge = session.available().edges.find((e) => e.affordanceId === 'ledger.settle-claim')!;
    expect(edge.reads).toBeUndefined();
  });

  it('an app that declares no writes carries no key anywhere', () => {
    const { session } = claimsDesk({ declareWrites: false });
    const edge = session.available().edges.find((e) => e.affordanceId === 'ledger.settle-claim')!;
    expect(edge.writes).toBeUndefined();
  });
});

describe('an agent on the list has to have seen what the press depends on', () => {
  /** An agent that has looked, and then something changes. */
  function afterALook(opts?: { declareReads?: boolean; declareWrites?: boolean }) {
    const { session } = claimsDesk(opts);
    const list = createActions(createTrail());
    joinActionList(session, list);
    const agent = list.agent();
    agent.look();
    return { agent, session };
  }

  it.each([
    ['what it reads', { 'claim.total': 900 }],
    ['what it writes', { 'purse.left': 5 }],
    ['what stands in its condition, though that still holds', { 'claim.stage': 'reopened' }],
  ])('a change of %s: it has to look again', async (_what, change) => {
    const { agent, session } = afterALook();
    session.updateState(change, { principal: 'user' });
    expect(await agent.ask('ledger.settle-claim')).toMatchObject({ refused: 'gone on' });
    agent.look();
    expect(await agent.ask('ledger.settle-claim')).not.toHaveProperty('refused');
  });

  it('a change of anything else does not matter', async () => {
    const { agent, session } = afterALook();
    session.updateState({ search: 'tax' }, { principal: 'user' });
    expect(await agent.ask('ledger.settle-claim')).not.toHaveProperty('refused');
  });

  it.each([{ declareReads: false }, { declareWrites: false }])('an action that does not say all of it is stopped by every change: %o', async (opts) => {
    const { agent, session } = afterALook(opts);
    session.updateState({ search: 'tax' }, { principal: 'user' });
    expect(await agent.ask('ledger.settle-claim')).toMatchObject({ refused: 'gone on' });
  });
});

describe('the declarative doors both carry it', () => {
  it('a live action store threads reads through the mount-time door', () => {
    const map = buildNavigationGraph('desk', { pages: { ledger: { does: 'The ledger', actions: {} } } });
    const session = map.createSession({
      node: 'ledger',
      state: { 'claim.total': 1 },
      onWarn: () => undefined,
    });
    session.registerActions('ledger', {
      actions: { settle: { does: 'Settle the claim', reads: ['claim.total'], writes: ['purse.left'] } },
      handlers: { settle: () => undefined },
    });
    const edge = session.available().edges.find((e) => e.affordanceId === 'ledger.settle')!;
    expect(edge.reads).toEqual(['claim.total']);
  });
});
