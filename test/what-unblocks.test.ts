/**
 * WHAT WOULD FREE THIS CONTROL — the answer a greyed button could not give.
 *
 * `enabled: false` says a control is off. It does not say what would turn it
 * on, and that hole is where a reader starts guessing. The field incident is on
 * the record: an agent met a greyed control, was told only that it was greyed,
 * re-fired it in a loop to find out what would change, and then reported the
 * app broken. Nothing had failed.
 *
 * The answer was already in the graph, declared twice for other reasons: an
 * action says what it `writes` (that powers verification), and a control says
 * what it waits on (`guard` / `enabledWhen`, which power availability). Overlap
 * those two and the dependency falls out. So this is DERIVED, NEVER AUTHORED —
 * there is no edge to declare, and therefore nothing that can drift from the
 * graph.
 *
 * The rule itself is not new here: `step-deps.ts` has computed exactly this for
 * a journey's steps, deliberately shared with the testing linter so the two can
 * never disagree. This widens the SCOPE (any declared
 * action, not one journey's list) and the CONDITIONS it reads (`enabledWhen` as
 * well as `guard` — a disabled control is usually blocked by the second, so a
 * version reading only the first would stay silent in exactly the case a reader
 * most needs an answer).
 *
 * It also narrows one thing, and that narrowing is load-bearing: the keys are
 * the conjuncts that DID NOT HOLD against live state, never the declared ones.
 * The last describe block below is why.
 *
 * FOUR LIMITS, each pinned below:
 * - ONLY WHAT IS ACTUALLY HOLDING IT BACK. A satisfied condition's writers are
 *   the actions that would destroy it, not free it.
 * - A CLAIM, NOT A PROMISE. `writes` is the app's claim. Firing the other
 *   action is never promised to free this one.
 * - SILENCE OVER GUESSING. Nobody claiming to write the key ⇒ no entry, not an
 *   invented suggestion. Nor does a condition the library could not evaluate
 *   become a named cause.
 * - NEVER A PLAN. The list is unordered and unranked; ordering intent is a
 *   journey, which is declared.
 *
 * MUTATION PROOFS (each one run; the counts are what it actually did):
 * - Read `guard` alone, dropping `enabledWhen` → 5 red: the widened rule is the
 *   whole point, and a greyed control held only by `enabledWhen` goes back to
 *   being answered with silence.
 * - Read the DECLARED condition keys instead of the ones that did not hold →
 *   3 red: the inversion described below.
 */
import { describe, expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import { agentPress } from './agent-press.js';

/**
 * An expense flow: Continue is greyed until the receipt is attached, and the
 * attach control is the thing that claims to write the key it waits on.
 */
function expenses(opts?: { uploaded?: boolean; withWriter?: boolean }) {
  const map = buildNavigationGraph('expenses', {
    pages: {
      categorise: {
        actions: {
          'attach-receipt': {
            does: 'Attach the receipt',
            ...(opts?.withWriter === false ? {} : { writes: ['receipt.uploaded'] }),
          },
          next: {
            does: 'Continue to review',
            enabledWhen: { 'receipt.uploaded': { eq: true } },
          },
          cancel: { does: 'Cancel the report' },
        },
      },
      details: {
        actions: {
          'set-cost-centre': { does: 'Choose a cost centre', writes: ['order.costCentre'] },
        },
      },
    },
  });
  const session = map.createSession({
    node: 'categorise',
    state: { 'receipt.uploaded': opts?.uploaded ?? false },
    onWarn: () => undefined,
  });
  session.registerActions('categorise', {
    handlers: {
      'attach-receipt': () => undefined,
      next: () => undefined,
      cancel: () => undefined,
    },
  });
  return session;
}

describe('session.whatUnblocks — the derived answer', () => {
  it('names the action whose declared writes free this one, with the key', () => {
    const session = expenses();
    expect(session.whatUnblocks('categorise.next')).toEqual([
      { affordanceId: 'categorise.attach-receipt', viaKeys: ['receipt.uploaded'] },
    ]);
  });

  it('reads enabledWhen, not only guard — the condition a greyed control is actually held by', () => {
    // `next` declares NO guard; its block is entirely `enabledWhen`. A rule that
    // read guards alone would answer [] here, which is the one case that matters.
    const session = expenses();
    expect(session.whatUnblocks('categorise.next')).toHaveLength(1);
  });

  it('SILENCE OVER GUESSING: nobody claims the key, so nothing is offered', () => {
    const session = expenses({ withWriter: false });
    expect(session.whatUnblocks('categorise.next')).toEqual([]);
  });

  it('an action waiting on nothing has no dependencies', () => {
    const session = expenses();
    expect(session.whatUnblocks('categorise.cancel')).toEqual([]);
  });

  it('never names itself, even when it writes what it waits on', () => {
    const map = buildNavigationGraph('loop', {
      pages: {
        here: {
          actions: {
            toggle: { does: 'Toggle it', writes: ['flag'], enabledWhen: { flag: { eq: false } } },
          },
        },
      },
    });
    const session = map.createSession({ node: 'here', state: { flag: false }, onWarn: () => undefined });
    expect(session.whatUnblocks('here.toggle')).toEqual([]);
  });

  it('an unknown id is answered honestly, not thrown at', () => {
    const session = expenses();
    expect(session.whatUnblocks('categorise.nope')).toEqual([]);
  });

  it('reaches actions on OTHER pages — hiding a true answer to keep the list short would be the wrong trade', () => {
    const map = buildNavigationGraph('cross', {
      pages: {
        review: {
          actions: { submit: { does: 'Submit', enabledWhen: { 'order.costCentre': { ne: '' } } } },
        },
        details: {
          actions: { 'set-cost-centre': { does: 'Choose a cost centre', writes: ['order.costCentre'] } },
        },
      },
    });
    const session = map.createSession({
      node: 'review',
      state: { 'order.costCentre': '' },
      onWarn: () => undefined,
    });
    expect(session.whatUnblocks('review.submit')).toEqual([
      { affordanceId: 'details.set-cost-centre', viaKeys: ['order.costCentre'] },
    ]);
  });
});

describe('and what the answer is worth', () => {
  it('a clickable control waits on nothing', () => {
    // Same graph, key satisfied — `next` is live, so the question does not arise.
    expect(expenses({ uploaded: true }).whatUnblocks('categorise.next')).toEqual([]);
  });

  it('A CLAIM, NOT A PROMISE: firing the writer is not asserted to free the control', () => {
    // The app declares the write but never reports it. The answer still names the
    // claim; the control stays honestly off. Nothing here promised otherwise.
    const session = expenses();
    agentPress(session, 'categorise.attach-receipt');
    expect(session.available().edges.find((edge) => edge.affordanceId === 'categorise.next')?.enabled).toBe(false);
    expect(session.whatUnblocks('categorise.next')).toEqual([
      { affordanceId: 'categorise.attach-receipt', viaKeys: ['receipt.uploaded'] },
    ]);
  });
});

/**
 * THE INVERSION THIS RULE MUST NOT HAVE.
 *
 * A control is there at all only once its `guard` HOLDS — `available()` drops
 * an edge whose guard failed. So on every edge a reader can actually see, the
 * guard's keys name conditions that are currently TRUE, and the actions that
 * write them are the ones that would DESTROY the condition the control is
 * standing on: fire one and the control does not become clickable, it vanishes
 * from the surface entirely.
 *
 * It is worse than noise, because of WHICH actions write those keys. A guard is
 * how an app says "you may do this because you are logged in / a draft exists",
 * so the writers of its keys are `logout`, `discard`, `wipeAll` — the highest-
 * effect controls in the app. An answer to "what would free this?" that names
 * them, unranked and with no marker to prefer the real one by, is an invitation
 * to log the user out to un-grey a button.
 *
 * The rule therefore reads the conjuncts that DID NOT HOLD, evaluated against
 * live state. What is not holding a control back is not an answer to what would
 * free it.
 */
describe('only what is actually holding it back', () => {
  /** Publish is offered because a draft exists; it is greyed by the app itself. */
  function draft(state: { draftExists: boolean }) {
    const map = buildNavigationGraph('posts', {
      pages: {
        post: {
          actions: {
            publish: { does: 'Publish the post', when: { draftExists: { eq: true } } },
            discard: { does: 'Discard the draft', writes: ['draftExists'] },
          },
        },
      },
    });
    const session = map.createSession({ node: 'post', state, onWarn: () => undefined });
    const group = session.registerActions('post', {
      handlers: { publish: () => undefined, discard: () => undefined },
    });
    group.setEnabled('publish', false);
    return session;
  }

  it('never names the action that would DESTROY the condition the control stands on', () => {
    const session = draft({ draftExists: true });
    // `discard` writes draftExists — the very key publish's guard rests on.
    // Firing it does not free publish; it removes publish from the app.
    expect(session.whatUnblocks('post.publish')).toEqual([]);
  });

  it('the guard half still answers where the guard is what is failing', () => {
    // Same graph, no draft: publish is not offered at all, and now the writer of
    // `draftExists` genuinely is what stands between the reader and the action.
    const session = draft({ draftExists: false });
    expect(session.available().edges.map((edge) => edge.affordanceId)).not.toContain('post.publish');
    expect(session.whatUnblocks('post.publish')).toEqual([
      { affordanceId: 'post.discard', viaKeys: ['draftExists'] },
    ]);
  });

  it('a condition the library could not read is absence, not a block', () => {
    // `receipt.uploaded` is never seeded, so #evalGuard drops it before
    // evaluating: nothing here knows whether it is what holds the control, and
    // an unknown must not be dressed up as a named cause.
    const map = buildNavigationGraph('unseeded', {
      pages: {
        here: {
          actions: {
            go: { does: 'Go on', enabledWhen: { 'receipt.uploaded': { eq: true } } },
            upload: { does: 'Upload it', writes: ['receipt.uploaded'] },
          },
        },
      },
    });
    const session = map.createSession({ node: 'here', state: {}, onWarn: () => undefined });
    expect(session.whatUnblocks('here.go')).toEqual([]);
  });

  it('names only the conjunct that failed, not the whole condition', () => {
    const map = buildNavigationGraph('two', {
      pages: {
        here: {
          actions: {
            submit: {
              does: 'Submit',
              enabledWhen: { agreed: { eq: true }, amount: { gt: 0 } },
            },
            agree: { does: 'Agree to the terms', writes: ['agreed'] },
            setAmount: { does: 'Enter an amount', writes: ['amount'] },
          },
        },
      },
    });
    // `agreed` already holds; only `amount` is wanting.
    const session = map.createSession({
      node: 'here',
      state: { agreed: true, amount: 0 },
      onWarn: () => undefined,
    });
    expect(session.whatUnblocks('here.submit')).toEqual([
      { affordanceId: 'here.setAmount', viaKeys: ['amount'] },
    ]);
  });
});
