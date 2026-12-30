/**
 * WHAT A RELEASED CONSUMER ALREADY WROTE — still meaning what it meant.
 *
 * `GapRecord.kind` GROWS. What must never grow with it is the meaning of a word
 * already shipped — a consumer's filter for the kinds it knows has to keep
 * returning exactly its own rows.
 *
 * Mutation proof: if a new kind ever reused an old word — or an 'off-graph' row
 * started carrying `rejectionReason` — the ledger assertions would change what an
 * old filter returns.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { GapRecord } from '../src/index.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('a gap-ledger consumer that knows only the kinds of its own release', () => {
  /** A press of something that is not there, and a page that is not there: a fire-rejected row AND an off-graph row. */
  async function bothKinds(): Promise<GapRecord[]> {
    const session = buildNavigationGraph('app', {
      pages: {
        home: { actions: { greet: { does: 'Say hello' } } },
      },
    }).createSession({ node: 'home', onWarn: () => undefined });
    session.registerActions('home', { handlers: { greet: () => undefined } });
    await tick(); // the coalesced structure flush, before the hop

    agentPress(session, 'home.nonesuch'); // → 'fire-rejected'
    session.sync('/settings'); // a page that the map does not know → 'off-graph'
    return session.gaps();
  }

  it('sees exactly its own rows — a new kind adds facts, it does not relabel old ones', async () => {
    const gaps = await bothKinds();
    expect(gaps.map((gap) => gap.kind)).toEqual(['fire-rejected', 'off-graph']);

    // The old filter, unchanged.
    const refusals = gaps.filter((gap) => gap.kind === 'fire-rejected');
    expect(refusals).toHaveLength(1);
    expect(refusals[0]).toMatchObject({
      kind: 'fire-rejected',
      affordanceId: 'home.nonesuch',
      rejectionReason: 'UNKNOWN_AFFORDANCE',
      principal: 'agent',
    });
  });

  it('the new kind cannot be picked up by a triage query written for the old ones', async () => {
    const gaps = await bothKinds();
    const offGraph = gaps.find((gap) => gap.kind === 'off-graph')!;

    // The fields a refusal-shaped query keys on are absent, so a consumer
    // filtering by rejectionReason (or by affordanceId) never sees this row.
    expect(offGraph.rejectionReason).toBeUndefined();
    expect(offGraph.affordanceId).toBeUndefined();
    expect(gaps.filter((gap) => gap.rejectionReason !== undefined)).toHaveLength(1);
  });
});

/**
 * AN APP THAT DECLARES NOTHING SEES WHAT IT SAW BEFORE.
 *
 * The boundary law: declarations are additive and severable, and this is the pin
 * for it. Everything the human-decisions release added is driven by an authored
 * `humanDecides` — absent it, every new key is absent, and the reader answers with
 * an empty list.
 *
 * MUTATION PROOF: stamp `humanDecides: false` on undeclared rows → red.
 */
describe('a graph that declares no human decisions', () => {
  /** The pre-feature graph, wired: one journey, two ordinary steps. */
  function plain(): ReturnType<typeof buildNavigationGraph> {
    return buildNavigationGraph('shop', {
      pages: {
        checkout: {
          actions: {
            'enter-address': { does: 'Enter the delivery address', writes: ['address'] },
            'place-order': { does: 'Place the order', when: { address: { ne: '' } }, writes: ['orderId'] },
          },
        },
      },
      journeys: { buy: { does: 'Buy what is in the cart', steps: ['enter-address', 'place-order'] } },
    });
  }

  function session(): ReturnType<ReturnType<typeof plain>['createSession']> {
    const live = plain().createSession({
      node: 'checkout',
      state: { address: '', orderId: '' },
      onWarn: () => undefined,
    });
    live.registerActions('checkout', {
      handlers: { 'enter-address': () => undefined, 'place-order': () => undefined },
    });
    return live;
  }

  it('the reader answers with an empty list, and nothing is stamped anywhere', () => {
    const live = session();
    expect(live.decisions()).toEqual([]);
    for (const edge of live.available().edges) {
      expect(Object.hasOwn(edge, 'humanDecides')).toBe(false);
    }
    for (const step of live.journeyPlan('buy').steps) {
      expect(Object.hasOwn(step, 'humanDecides')).toBe(false);
    }
  });
});
