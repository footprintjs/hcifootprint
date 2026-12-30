/**
 * `journeyStanding()` — one settled word for a whole chain, and the facts
 * behind it.
 *
 * The question a reader has between turns is not "what may I fire next" — the
 * plan answers that — but "whose turn is it, and is this thing moving". Deriving
 * that from plan rows means re-implementing library law outside the library:
 * when a refusal is a failure and when it is nothing of the kind, and when a step
 * is a person's to make. Two surfaces that
 * re-derive it can disagree about one chain, and a disagreement of that shape
 * reads to a model as "the human already answered".
 *
 * THE WORD THIS SUITE DEFENDS HARDEST IS `'failed'`. A refusal is not an
 * execution: nothing ran, so nothing failed. Every pause this library can
 * produce is driven through the fold below and asserted NOT to mint it — and the
 * one thing that does mint it, a fire that came to rest badly, carries a pointer
 * to the fire rather than the receipt.
 *
 * MUTATION PROOFS (each one run, and the counts are what it actually did):
 * - Mint `'failed'` from a refusal that wants a person's yes → 1 red.
 * - Answer `'done'` off a cancelled or demoted frame → 2 red.
 * - Treat an unevaluable-only guard as blocked → 1 red (the asymmetry).
 * - Cache the fold, or let it write anything → 1 red (the purity test).
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import {
  ADDRESS,
  CHOOSE,
  PLACE,
  SHIPPING_ABOUT,
  checkout,
  checkoutSession,
  performed,
  seeded,
} from './human-decisions-fixture.js';
import { agentPress } from './agent-press.js';

/** Address done, shipping decided — the two steps before the last one. */
function throughShipping(session: ReturnType<typeof checkoutSession>): void {
  session.commitJourney('buy', { source: 'agent' });
  performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
  performed(session, CHOOSE, { 'checkout.shipping': 'express' });
}

describe('the fold is pure — it reads, and that is all it does', () => {
  it('two calls in a row change nothing and agree with each other', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    const version = session.version;
    const transitions = session.transitions().length;

    const first = session.journeyStanding('buy');
    const second = session.journeyStanding('buy');

    expect(first).toEqual(second);
    expect(session.version).toBe(version);
    expect(session.transitions().length).toBe(transitions);
  });
});

describe('the governing step — the first one not done, in chain order', () => {
  it('counts steps done and total, with inferred-done counted as done', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    expect(session.journeyStanding('buy').evidence).toMatchObject({
      step: ADDRESS,
      stepsDone: 0,
      stepsTotal: 3,
    });

    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    expect(session.journeyStanding('buy').evidence).toMatchObject({ step: CHOOSE, stepsDone: 1 });

    // An unattributed delta the library MATCHED to the chooser: a guess, and the
    // plan says so with 'inferred-done'. It still counts as done.
    session.updateState({ 'checkout.shipping': 'express' });
    expect(session.journeyPlan('buy').steps[1].status).toBe('inferred-done');
    expect(session.journeyStanding('buy').evidence).toMatchObject({ step: PLACE, stepsDone: 2 });
  });

  it('a journey nobody has started is in progress, and the counts say so', () => {
    const session = checkoutSession();
    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'in-progress',
      evidence: { step: ADDRESS, stepsDone: 0, stepsTotal: 3 },
    });
  });

  it('every step done → done', () => {
    const session = checkoutSession();
    throughShipping(session);
    performed(session, PLACE, { orderId: 'o-1' });
    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'done',
      evidence: { stepsDone: 3, stepsTotal: 3 },
    });
  });
});

describe('with-the-human — the decision is theirs, and made: true is a cue not a move', () => {
  it('the governing step’s ownership names the standing, with its data', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });

    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'with-the-human',
      evidence: {
        step: CHOOSE,
        about: SHIPPING_ABOUT,
        made: false,
        stepsDone: 1,
        stepsTotal: 3,
      },
    });
  });

  it('made: true stays with-the-human, and carries the maker when one is known', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    // The person answered through the app's own control, and nothing fired the
    // step: the decision is made and the step is still theirs.
    session.updateState({ 'checkout.shipping': 'express' }, { principal: 'user' });

    expect(session.journeyStanding('buy')).toMatchObject({
      standing: 'with-the-human',
      evidence: { step: CHOOSE, made: true, madeBy: 'user' },
    });
  });

  it('a declaration with no about carries none — absence, not an empty string', () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        checkout: {
          actions: {
            'choose-plan': { does: 'Choose a plan', humanDecides: { doneWhen: { plan: { ne: '' } } } },
          },
        },
      },
      journeys: { pick: { does: 'Pick a plan', steps: ['choose-plan'] } },
    });
    const session = graph.createSession({ node: 'checkout', state: { plan: '' }, onWarn: () => undefined });
    session.registerActions('checkout', { handlers: { 'choose-plan': () => undefined } });

    const { evidence } = session.journeyStanding('pick');
    expect(evidence.made).toBe(false);
    expect(Object.hasOwn(evidence, 'about')).toBe(false);
  });

  it('an unattributed flip leaves the maker off the evidence', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    session.updateState({ 'checkout.shipping': 'express' }, { stimulus: 'push' });

    const { evidence } = session.journeyStanding('buy');
    expect(evidence.made).toBe(true);
    expect(Object.hasOwn(evidence, 'madeBy')).toBe(false);
  });

  it('a decision that is blocked or off-page is not with the human YET', () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        cart: { actions: { review: { does: 'Review the cart' } } },
        checkout: {
          actions: {
            'choose-plan': {
              does: 'Choose a plan',
              when: { 'checkout.address': { ne: '' } },
              humanDecides: { doneWhen: { plan: { ne: '' } } },
            },
          },
        },
      },
      journeys: { pick: { does: 'Pick a plan', steps: ['choose-plan'] } },
    });
    const session = graph.createSession({
      node: 'checkout',
      state: { 'checkout.address': '', plan: '' },
      onWarn: () => undefined,
    });
    // Guard fails → blocked, and blocked outranks nothing: it is simply not the
    // person's turn yet.
    expect(session.journeyStanding('pick').standing).toBe('blocked');

    session.updateState({ 'checkout.address': '12 Elm Row' }, { principal: 'user' });
    session.sync('cart');
    expect(session.journeyStanding('pick').standing).toBe('in-progress'); // off-node
  });
});

describe('frames: what closes a journey and what only contributes history', () => {
  it('a completed frame answers done from history', () => {
    const session = checkoutSession();
    throughShipping(session);
    performed(session, PLACE, { orderId: 'o-1' });
    const closed = session.leaveJourney();
    expect(closed?.status).toBe('completed');

    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'done',
      evidence: { stepsDone: 3, stepsTotal: 3 },
    });
  });

  it('a completed frame counts its GUESSED steps too — done is done, however it was learned', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    // Nobody said who: the library matched the delta to the chooser's signature
    // and the plan says 'inferred-done'.
    session.updateState({ 'checkout.shipping': 'express' });
    performed(session, PLACE, { orderId: 'o-1' });
    const closed = session.leaveJourney();
    expect(closed?.inferredSteps).toEqual([CHOOSE]);

    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'done',
      evidence: { stepsDone: 3, stepsTotal: 3 },
    });
  });

  it('a CANCELLED frame contributes history and never a verdict', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    session.leaveJourney({ reason: 'cancelled' });

    // Abandonment is not completion and not failure. The live walk answers, and
    // done-ness lived in the frame that was abandoned — so the chain reads as
    // open with nothing behind it, which is exactly what a cancelled pass is.
    expect(session.journeyStanding('buy')).toMatchObject({
      standing: 'in-progress',
      evidence: { step: ADDRESS, stepsDone: 0 },
    });
    expect(session.frames().at(-1)?.status).toBe('cancelled');
  });

  it('a DEMOTED frame falls through to the live walk too', () => {
    const graph = buildNavigationGraph('shop', {
      pages: { checkout: { actions: { pay: { does: 'Pay' } } } },
      journeys: { buy: { does: 'Buy', steps: ['pay'], when: { signedIn: { eq: true } } } },
    });
    const session = graph.createSession({
      node: 'checkout',
      state: { signedIn: true },
      onWarn: () => undefined,
    });
    session.registerActions('checkout', { handlers: { pay: () => undefined } });
    session.commitJourney('buy', { source: 'agent' });
    session.updateState({ signedIn: false }, { principal: 'system' });
    expect(session.frames().at(-1)?.status).toBe('demoted');

    expect(session.journeyStanding('buy').standing).toBe('in-progress');
  });
});

describe('blocked, and the asymmetry that keeps taken-on-faith out of it', () => {
  it('an EVALUATED failing guard is blocked, and the failing conditions ride', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    performed(session, CHOOSE, { 'checkout.shipping': 'express' });
    // …and now break it again, from the outside.
    session.updateState({ 'checkout.shipping': '' }, { principal: 'system' });

    const standing = session.journeyStanding('buy');
    expect(standing.standing).toBe('blocked');
    expect(standing.evidence.blockedOn).toEqual([
      expect.objectContaining({ key: 'checkout.shipping', result: false }),
    ]);
  });

  it('a guard nobody could evaluate is IN PROGRESS, carrying the marker', () => {
    const session = checkoutSession({ state: { 'checkout.address': '' } }); // no shipping key at all
    session.commitJourney('buy', { source: 'agent' });
    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    performed(session, CHOOSE, { 'checkout.shipping': 'express' });

    const standing = session.journeyStanding('buy');
    expect(standing.standing).toBe('in-progress');
    expect(standing.evidence.guardUnevaluated).toBeUndefined();
  });

  it('…and the marker is carried where the plan has one', () => {
    const graph = buildNavigationGraph('shop', {
      pages: {
        checkout: {
          actions: { pay: { does: 'Pay', when: { balanceCleared: { eq: true } } } },
        },
      },
      journeys: { buy: { does: 'Buy', steps: ['pay'] } },
    });
    const session = graph.createSession({ node: 'checkout', state: {}, onWarn: () => undefined });
    expect(session.journeyStanding('buy')).toMatchObject({
      standing: 'in-progress',
      evidence: { guardUnevaluated: ['balanceCleared'] },
    });
  });
});

describe('T-A6 no-failed-from-any-pause', () => {
  it('a press that wants the yes of a person is a refusal, not a failure', () => {
    const session = checkoutSession({ graph: checkout({ confirmPlaceOrder: true }) });
    throughShipping(session);
    expect(agentPress(session, PLACE)).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    expect(session.journeyStanding('buy')).toEqual({
      journeyId: 'buy',
      standing: 'in-progress',
      evidence: { step: PLACE, stepsDone: 2, stepsTotal: 3 },
    });
  });

  it('GUARD_FAILED, TOOL_DISABLED and NOT_MATERIALIZED are refusals, not failures', () => {
    const guarded = checkoutSession();
    guarded.commitJourney('buy', { source: 'agent' });
    expect((agentPress(guarded, PLACE) as { reason?: string }).reason).toBe('GUARD_FAILED');
    expect(guarded.journeyStanding('buy').standing).not.toBe('failed');

    const disabled = checkoutSession();
    const handle = disabled.registerActions('checkout', { handlers: {} });
    handle.setEnabled('enter-address', false);
    disabled.commitJourney('buy', { source: 'agent' });
    expect((agentPress(disabled, ADDRESS) as { reason?: string }).reason).toBe(
      'TOOL_DISABLED',
    );
    expect(disabled.journeyStanding('buy').standing).not.toBe('failed');

    // Nothing registered at all: an agent fire executes NOTHING and says so.
    const unwired = checkout().createSession({
      node: 'checkout',
      state: { ...seeded },
      onWarn: () => undefined,
    });
    expect((agentPress(unwired, ADDRESS) as { reason?: string }).reason).toBe(
      'NOT_MATERIALIZED',
    );
    expect(unwired.journeyStanding('buy').standing).not.toBe('failed');
  });

  it('what DOES mint it: a fire that came to rest badly, and a pointer to it', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    const fired = agentPress(session, ADDRESS);
    if (!fired.ok) throw new Error('the address step should have been fireable');
    session.reject(fired.transition.id);

    expect(session.journeyStanding('buy')).toMatchObject({
      standing: 'failed',
      evidence: { step: ADDRESS, transitionId: fired.transition.id },
    });
  });

  it('…and a later success on the same step clears it', () => {
    const session = checkoutSession();
    session.commitJourney('buy', { source: 'agent' });
    const fired = agentPress(session, ADDRESS);
    if (!fired.ok) throw new Error('the address step should have been fireable');
    session.reject(fired.transition.id);
    expect(session.journeyStanding('buy').standing).toBe('failed');

    performed(session, ADDRESS, { 'checkout.address': '12 Elm Row' });
    expect(session.journeyStanding('buy').standing).toBe('with-the-human');
  });
});

describe('an id this graph does not have', () => {
  it('throws, exactly as journeyPlan does — one refusal, not two', () => {
    const session = checkoutSession();
    let planError: unknown;
    let standingError: unknown;
    try {
      session.journeyPlan('nope');
    } catch (error) {
      planError = error;
    }
    try {
      session.journeyStanding('nope');
    } catch (error) {
      standingError = error;
    }
    expect(String(planError)).toContain("unknown journey 'nope'");
    expect(String(standingError)).toBe(String(planError));
  });
});
