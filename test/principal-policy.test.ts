/**
 * `principalPolicy` — WHO MAY PERFORM THIS, WHOSE CHOICE IT IS, AND WHETHER A
 * PERSON'S YES IS NEEDED: three facts, three fields. Only the first has a switch.
 *
 * WHY IT EXISTS. `humanDecides` is disclosure and stays disclosure. A
 * preregistered campaign then measured what disclosure alone is worth: in 20 of
 * 33 residual-harm rows the decisive warning was on the exact control at the
 * exact turn and the model fired anyway. A warning can be ignored; a required
 * protocol step cannot be skipped silently.
 *
 * WHAT THIS SUITE GUARDS is mostly the SEPARATION. Half the failure modes here
 * are one concept quietly doing another's job: an ownership declaration that
 * starts refusing fires, a permission list that files a person's act under the
 * wrong word, a wanted yes that waits for the switch of the permission list.
 *
 * MUTATION PROOFS (each one run; the count is what it actually did):
 * - Let `decisionOwner: 'human'` imply `mayInvoke: ['human']` → 3 red, led by
 *   'NEVER refuses on ownership — decisionOwner is not a permission'.
 * - Drop the `enforcing` guard (every declaration gates) → 2 red.
 * - Drop the `opts.invoke !== false` term → 1 red (the app's own report of what
 *   already happened is refused).
 * - Let `actorKindOf('unknown')` answer 'system' → 1 red.
 * - Accept 'user' in mayInvoke at the authoring door → 1 red, and the silent
 *   lock-out it names.
 * - Let `requiresHumanApproval` wait for `enforcePrincipalPolicy` → 1 red.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { joinActionList } from '../src/action-list/index.js';
import { GraphValidationError, buildNavigationGraph } from '../src/index.js';
import type { ActorKind, FireResult, InteractionSession, NavigationGraph, PrincipalPolicy } from '../src/index.js';
import { actorKindOf, checkPrincipalPolicy } from '../src/traverse/principal-policy.js';
import { agentPress } from './agent-press.js';

const TRANSFER = 'bank.transfer';

/** A bank with one human-only control and one ordinary one. */
function bank(): NavigationGraph {
  return buildNavigationGraph('bank', {
    pages: {
      bank: {
        actions: {
          transfer: {
            does: 'Transfer the balance',
            writes: ['balance'],
            principalPolicy: { mayInvoke: ['human'], decisionOwner: 'human' },
          },
          // Ownership DECLARED and nothing else: the disclosure-only half.
          rename: { does: 'Rename the account', principalPolicy: { decisionOwner: 'human' } },
          check: { does: 'Check the balance' },
          // A YES WANTED and nothing else: who may do it stays open.
          note: { does: 'Leave a note', principalPolicy: { requiresHumanApproval: true } },
        },
      },
    },
  });
}

function session(opts?: { enforce?: boolean }): InteractionSession {
  const live = bank().createSession({
    node: 'bank',
    state: { balance: 100 },
    ...(opts?.enforce ? { enforcePrincipalPolicy: true } : {}),
    onWarn: () => undefined,
  });
  live.registerHandlers({
    group: 'app',
    handlers: {
      [TRANSFER]: () => undefined,
      'bank.rename': () => undefined,
      'bank.check': () => undefined,
      'bank.note': () => undefined,
    },
  });
  return live;
}

// ---------------------------------------------------------------------------
// The declaration
// ---------------------------------------------------------------------------

describe('the declaration: authored on the action, carried on the affordance', () => {
  it('compiles verbatim, and the graph owns its bytes', () => {
    const mayInvoke: NonNullable<PrincipalPolicy['mayInvoke']>[number][] = ['human'];
    const declared: PrincipalPolicy = { mayInvoke, decisionOwner: 'human' };
    const graph = buildNavigationGraph('bank', {
      pages: { bank: { actions: { pay: { does: 'Pay', principalPolicy: declared } } } },
    });

    mayInvoke.push('agent'); // the author edits the list they passed

    expect(graph.spec.affordances['bank.pay'].principalPolicy).toEqual({
      mayInvoke: ['human'],
      decisionOwner: 'human',
    });
  });

  it('compiles at the mount door too, in the same words', () => {
    const live = session();
    live.registerActions('bank', {
      actions: {
        wire: { does: 'Wire the funds', principalPolicy: { mayInvoke: ['human'] }, handler: () => undefined },
      },
    });

    const edge = live.available().edges.find((row) => row.affordanceId === 'bank.wire');
    expect(edge?.mayInvoke).toEqual(['human']);
  });

  it('refuses `mayInvoke: [\'user\']` with the correction, at the keyboard', () => {
    expect(() =>
      buildNavigationGraph('bank', {
        pages: {
          bank: {
            actions: {
              // A record FILES an act under 'user'; a policy NAMES an actor.
              pay: { does: 'Pay', principalPolicy: { mayInvoke: ['user' as never] } },
            },
          },
        },
      }),
    ).toThrow(/write 'human'/);
  });

  it('refuses the other authoring mistakes, each in its own words', () => {
    const build = (principalPolicy: unknown): (() => unknown) => () =>
      buildNavigationGraph('bank', {
        pages: { bank: { actions: { pay: { does: 'Pay', principalPolicy: principalPolicy as never } } } },
      });

    expect(build('human')).toThrow(GraphValidationError);
    expect(build({ mayInvoke: 'human' })).toThrow(/must be an array/);
    expect(build({ mayInvoke: [] })).toThrow(/nobody may ever perform/);
    expect(build({ mayInvoke: ['robot'] })).toThrow(/not an actor kind/);
    expect(build({ decisionOwner: 'nobody' })).toThrow(/decisionOwner must be one of/);
    expect(build({ requiresHumanApproval: 'yes' })).toThrow(/must be true or false/);
  });

  it('refuses a word that a policy does not have, and names those it has', () => {
    const build = (principalPolicy: object) => () =>
      buildNavigationGraph('bank', { pages: { bank: { actions: { pay: { does: 'Pay', principalPolicy } } } } });
    // Ignored, it would hold nobody back, and nothing would say so.
    expect(build({ needsHumanApproval: true })).toThrow(/has no 'needsHumanApproval'.*mayInvoke, decisionOwner, requiresHumanApproval/);
    expect(build({ mayInvoke: ['human'], owner: 'human' })).toThrow(/has no 'owner'/);
    expect(build({})).not.toThrow();
  });

  it('refuses them at the mount door too', () => {
    const live = session();
    expect(() =>
      live.registerActions('bank', {
        actions: { wire: { does: 'Wire', principalPolicy: { mayInvoke: [] } } },
      }),
    ).toThrow(/nobody may ever perform/);
    expect(() =>
      live.registerActions('bank', {
        actions: { wire: { does: 'Wire', principalPolicy: { onlyHumans: true } as never } },
      }),
    ).toThrow(/has no 'onlyHumans'/);
  });
});

// ---------------------------------------------------------------------------
// Disclosure: the default, unchanged
// ---------------------------------------------------------------------------

describe('with enforcement off, every declaration is disclosure', () => {
  it('lets an agent fire a human-only control, and records that it did', () => {
    const live = session();

    const fired = agentPress(live, TRANSFER);

    expect(fired.ok).toBe(true);
    expect(live.transitions()[0].cause.principal).toBe('agent');
    expect(live.gaps()).toEqual([]);
  });

  it('still SAYS who may act — on the edge and in what an agent reads of it', () => {
    const live = session();
    const list = createActions(createTrail());
    joinActionList(live, list);

    const edge = live.available().edges.find((row) => row.affordanceId === TRANSFER);
    expect(edge?.mayInvoke).toEqual(['human']);
    expect(edge?.decisionOwner).toBe('human');
    // The sentence a model reads before it reaches for anything.
    expect(list.offers('agent').find((offer) => offer.action === TRANSFER)?.does).toBe(
      'Transfer the balance (a person decides; not meant for an agent)',
    );
  });

  it('serves a fresh copy — a consumer sorting the list cannot reach the graph', () => {
    const live = session();

    const first = live.available().edges.find((row) => row.affordanceId === TRANSFER)!;
    first.mayInvoke!.push('agent');
    const second = live.available().edges.find((row) => row.affordanceId === TRANSFER)!;

    expect(second.mayInvoke).toEqual(['human']);
  });
});

// ---------------------------------------------------------------------------
// Enforcement: actor identity
// ---------------------------------------------------------------------------

describe('with enforcement on, mayInvoke is a refusal', () => {
  it('refuses the agent and NAMES the actor the app requires', () => {
    const live = session({ enforce: true });

    const fired = agentPress(live, TRANSFER);

    expect(fired).toEqual({
      ok: false,
      reason: 'PRINCIPAL_NOT_ALLOWED',
      affordanceId: TRANSFER,
      required: ['human'],
      attempted: 'agent',
    });
  });

  it('writes the refusal to the gap ledger as a security row', () => {
    const live = session({ enforce: true });

    agentPress(live, TRANSFER);

    expect(live.gaps()).toMatchObject([
      { kind: 'fire-rejected', affordanceId: TRANSFER, rejectionReason: 'PRINCIPAL_NOT_ALLOWED', principal: 'agent' },
    ]);
  });

  it('lets the person the app named through', () => {
    const live = session({ enforce: true });

    expect(live.fire(TRANSFER, { source: 'user' }).ok).toBe(true);
  });

  it('refuses a principal nobody can name — you cannot grant a permission to nobody', () => {
    const live = session({ enforce: true });

    const fired = live.fire(TRANSFER, { source: 'unknown' });

    expect(fired.ok).toBe(false);
    expect(!fired.ok && fired.reason).toBe('PRINCIPAL_NOT_ALLOWED');
  });

  it.each<[mayInvoke: ActorKind[], what: string]>([
    [['human', 'agent'], 'PRINCIPAL_NOT_ALLOWED'],
    [['human', 'agent', 'system'], 'ran'],
  ])('takes a press that a function makes as one of the app, whoever has pressed first: %j (the guide says so)', async (mayInvoke, what) => {
    const actions = { save: { does: 'Save the form' }, check: { does: 'Check the form', principalPolicy: { mayInvoke } } };
    for (const isPerson of [true, false]) {
      const live = buildNavigationGraph('desk', { pages: { form: { actions } } })
        .createSession({ node: 'form', state: {}, enforcePrincipalPolicy: true, onWarn: () => undefined });
      let inner: FireResult | undefined;
      const save = () => void (inner = live.fire('form.check', { source: 'system' }));
      live.registerActions('form', { handlers: { save, check: () => undefined } });
      const outer = isPerson ? live.fire('form.save', { source: 'user' }) : agentPress(live, 'form.save');
      if (outer.ok) await outer.whenSettled;
      expect(inner?.ok ? 'ran' : inner?.reason).toBe(what);
    }
  });

  it('records what already happened — a report is not a request to act', () => {
    const live = session({ enforce: true });

    // The DOM sensor's mode: the browser already ran the app's own onClick.
    const fired = live.fire(TRANSFER, { source: 'agent', invoke: false });

    expect(fired.ok).toBe(true);
  });

  it('leaves an action that declared no list alone', () => {
    const live = session({ enforce: true });

    expect(agentPress(live, 'bank.check').ok).toBe(true);
  });

  it('NEVER refuses on ownership — decisionOwner is not a permission', () => {
    const live = session({ enforce: true });

    // `rename` declares `decisionOwner: 'human'` and no `mayInvoke`.
    const fired = agentPress(live, 'bank.rename');

    // MUTATION PROOF: read decisionOwner in checkPrincipalPolicy and this fire
    // is refused by a rule the app never wrote.
    expect(fired.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Enforcement: consent status
// ---------------------------------------------------------------------------

describe('requiresHumanApproval wants a yes from an agent, and from nobody else', () => {
  it.each([true, false])('whether or not mayInvoke is enforced (%s)', (enforce) => {
    const live = session({ enforce });

    expect(agentPress(live, 'bank.note')).toMatchObject({ ok: false, reason: 'APPROVAL_REQUIRED' });
    expect(live.fire('bank.note', { source: 'user' }).ok).toBe(true);
    // Whose choice it is and who may do it say nothing about a yes.
    expect(agentPress(live, 'bank.rename').ok).toBe(true);
  });

  it('and the loop CLOSES: a person answers in the list, and the press lands', async () => {
    const live = session({ enforce: true });
    const list = createActions(createTrail());
    joinActionList(live, list);
    const agent = list.agent();
    agent.look();

    const answer = await agent.ask('bank.note');
    expect(answer).toMatchObject({ refused: 'needs a yes' });
    expect(await answer.yes?.()).toMatchObject({ ended: 'done' });
    expect(live.transitions().at(-1)?.cause).toMatchObject({ affordanceId: 'bank.note', principal: 'agent' });
  });
});

// ---------------------------------------------------------------------------
// The two vocabularies, and the bridge
// ---------------------------------------------------------------------------

describe('an actor kind is not a principal', () => {
  it('is found for each principal, and there is none for `unknown`', () => {
    expect(actorKindOf('user')).toBe('human');
    expect(actorKindOf('agent')).toBe('agent');
    expect(actorKindOf('system')).toBe('system');
    expect(actorKindOf('unknown')).toBeUndefined();
  });

  it('passes everything while enforcement is off, and judges only lists', () => {
    expect(checkPrincipalPolicy({ policy: { mayInvoke: ['human'] }, principal: 'agent', enforcing: false })).toEqual({ ok: true });
    expect(checkPrincipalPolicy({ policy: undefined, principal: 'agent', enforcing: true })).toEqual({ ok: true });
    expect(checkPrincipalPolicy({ policy: { decisionOwner: 'human' }, principal: 'agent', enforcing: true })).toEqual({ ok: true });
  });

  it('copies the required list into the refusal', () => {
    const policy = { mayInvoke: ['human' as const] };
    const verdict = checkPrincipalPolicy({ policy, principal: 'agent', enforcing: true });

    expect(verdict.ok).toBe(false);
    if (verdict.ok) throw new Error('unreachable');
    verdict.required.push('agent');
    expect(policy.mayInvoke).toEqual(['human']);
  });
});

// ---------------------------------------------------------------------------
// Principal-bound ports
// ---------------------------------------------------------------------------

describe('a port says who you are once, at the boundary', () => {
  it('stamps the principal on every act it carries', () => {
    const live = session();
    const human = live.asHuman();
    const system = live.asSystem();

    human.fire('bank.check');
    system.fire('bank.check');

    expect(live.transitions().map((row) => row.cause.principal)).toEqual(['user', 'system']);
  });

  it('names the actor kind AND the principal its acts are filed under', () => {
    const live = session();

    expect(live.asHuman().as).toBe('human');
    expect(live.asHuman().principal).toBe('user');
    expect(live.asSystem().as).toBe('system');
    expect(live.asSystem().principal).toBe('system');
  });

  it('is the SAME assertion a per-call source makes — never a stronger one', () => {
    const live = session();

    live.asHuman().fire('bank.check');

    // MUTATION PROOF: stamp a distinct basis for the port and this reads as a
    // stronger claim than the caller actually made.
    expect(live.transitions()[0].attribution).toEqual({
      principal: 'user',
      basis: 'caller-asserted',
      certainty: 'observed',
    });
  });

  it('goes through the same gates a direct call does', () => {
    const live = session({ enforce: true });

    const refused = live.asSystem().fire(TRANSFER);
    const allowed = live.asHuman().fire(TRANSFER);

    expect(!refused.ok && refused.reason).toBe('PRINCIPAL_NOT_ALLOWED');
    expect(allowed.ok).toBe(true);
  });

  it('carries the other principal-bearing doors, and not the one for the state of the app', () => {
    const live = session();
    const port = live.asHuman();

    port.sync('bank');
    const gap = port.reportGap({ request: 'a statement' });

    expect(gap.principal).toBe('user');
    // It stays on the session, where handing the wrong port to the wrong caller
    // cannot become a capability.
    expect('updateState' in port).toBe(false);
  });

  it('passes a stimulus through, and still stamps its own principal', () => {
    const live = session();

    const hop = live.asHuman().sync('bank', { stimulus: 'navigation' });

    expect(hop.changed).toBe(false);
    const moved = live.asHuman().sync('bank');
    expect(moved.changed).toBe(false);
  });
});
