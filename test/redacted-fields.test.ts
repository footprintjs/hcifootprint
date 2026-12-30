/**
 * redactedFields — the redaction `redactedKeys` never did.
 *
 * THE HOLE, verified before it was closed. `redactedKeys` was consulted for STATE
 * KEYS and nowhere else. So the DATA channels rode out untouched: a handler's
 * return value reached every reader through `producedFor()` and the settlement;
 * `TransitionRecord.payload` reached every export door; and the input of a press
 * stands in the question that a person is asked before it runs.
 *
 * THE TENSION THIS FILE PINS DOWN. A question that hides the amount is worse than
 * useless. So the fix is aimed, opt-in, and per channel; and what runs is the REAL
 * value, never what is shown of it. Both halves are tested here: the secret is
 * gone from every audience, and the app gets what the person has said yes to.
 *
 * MUTATION PROOFS (each one run, and the counts are what it actually did):
 * - Drop redaction point 1 (the record's `payload`, session.ts fire()) → 5 red:
 *   all three under "a fire's payload", the one list for every home of a value,
 *   and the widen-after-construction test.
 * - Drop point 2 (the record's `produced`, #invokeHandler) → 2 red: the reader's
 *   door and the settlement's own copy.
 * - Drop point 3 (what a list may show, `covered`) → 2 red: both
 *   under "the question a person is asked".
 * - Return `value` unchanged from `redactFields` → 13 red. Most of those that
 *   stay green assert that nothing was supposed to change.
 * - Make the option default to something non-empty and "the default path" goes
 *   red — that block asserts the 0.7.0 exposure verbatim, because reproducing what
 *   a consumer signed up for is the only honest non-breaking proof.
 * - Hand the app what the person was shown (`covered` in `tidied`) → 2 red, the
 *   same two: what is hidden from a reader must never be hidden from the app.
 */
import { createActions, createTrail } from 'foottrailjs';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { joinActionList } from '../src/action-list/index.js';
import { REDACTED, buildNavigationGraph } from '../src/index.js';
import { redactFields } from '../src/traverse/redact-fields.js';
import { docPage, readDocPage } from './docs/doc-page.js';
import type { InteractionSession, NavigationGraph, Session, TransitionRecord } from '../src/index.js';
import { agentPress } from './agent-press.js';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** An obvious fake — this suite never carries a real credential. */
const CARD = '4111-1111-1111-9999';
const TOKEN = 'sk-test-not-a-real-key';

function shopMap(): NavigationGraph {
  return buildNavigationGraph('shop', {
    pages: {
      checkout: {
        actions: {
          'place-order': { does: 'Place the order', confirm: true, writes: ['orders'] },
          lookup: { does: 'Look up the order', writes: ['found'] },
          // No declared writes: this is the fire whose SETTLEMENT carries
          // `produced` (the handler finishing is the only event that can answer
          // it), so the settlement channel gets its own honest test.
          peek: { does: 'Peek at the order' },
        },
      },
    },
  });
}

interface Wired {
  session: InteractionSession;
  /** What the handler was actually handed — redaction may never change this. */
  seen: unknown[];
}

/**
 * A wired session, optionally redacting. The handler records its argument and
 * returns a payload carrying a fake credential.
 */
function wired(opts?: { redactedFields?: { payload?: string[]; produced?: string[] } }): Wired {
  const seen: unknown[] = [];
  const session = shopMap().createSession({
    node: 'checkout',
    state: { orders: [], found: null },
    onWarn: () => undefined,
    ...(opts?.redactedFields ? { redactedFields: opts.redactedFields } : {}),
  });
  session.registerActions('checkout', {
    handlers: {
      'place-order': (input?: unknown) => {
        seen.push(input);
        return undefined;
      },
      lookup: (input?: unknown) => {
        seen.push(input);
        return { orderId: 'o-77', apiToken: TOKEN, nested: { apiToken: TOKEN } };
      },
      peek: (input?: unknown) => {
        seen.push(input);
        return { orderId: 'o-77', apiToken: TOKEN };
      },
    },
  });
  return { session, seen };
}

const recordFor = (session: Session, id: string): TransitionRecord =>
  session.transitions().find((row) => row.id === id)!;

// ---------------------------------------------------------------------------
// The path grammar — one marker, and the honesty rules around it
// ---------------------------------------------------------------------------

describe('the path grammar', () => {
  it('replaces a named field with the marker and leaves its siblings alone', () => {
    expect(redactFields({ total: 42, cardNumber: CARD }, ['cardNumber'])).toEqual({
      total: 42,
      cardNumber: REDACTED,
    });
  });

  it('walks a dot path into nested objects', () => {
    expect(redactFields({ payment: { brand: 'visa', token: TOKEN } }, ['payment.token'])).toEqual({
      payment: { brand: 'visa', token: REDACTED },
    });
  });

  it('AN UNMATCHED PATH CHANGES NOTHING — not even the reference it was handed', () => {
    // Redaction is a read-path transform over values the app still owns. A path
    // that matches nothing must be a no-op all the way down, or every export
    // quietly hands back copies and a caller comparing by identity sees motion
    // that never happened. The array arm is the one that has to opt out of
    // copying deliberately, so it is asserted on identity, not on equality.
    const items = [{ sku: 'a' }, { sku: 'b' }];
    const value = { items, total: 42 };
    const out = redactFields(value, ['items.nothingCalledThis']) as typeof value;
    expect(out).toEqual(value);
    expect(out.items).toBe(items); // the SAME array, not an equal one
    expect(out.items[0]).toBe(items[0]);
  });

  it('descends an array element-wise: one path hides the field in every item', () => {
    const value = { items: [{ sku: 'a', token: TOKEN }, { sku: 'b', token: TOKEN }] };
    expect(redactFields(value, ['items.token'])).toEqual({
      items: [
        { sku: 'a', token: REDACTED },
        { sku: 'b', token: REDACTED },
      ],
    });
  });

  it('a path that matches nothing returns the very same value — no copy, no change', () => {
    const value = { total: 42 };
    // Reference identity, not deep equality: this is what keeps the near-default
    // path byte-identical for a consumer who redacts a field they never send.
    expect(redactFields(value, ['cardNumber', 'payment.token'])).toBe(value);
    expect(redactFields(value, [])).toBe(value);
    expect(redactFields(value, undefined)).toBe(value);
    expect(redactFields(value, ['', '.'])).toBe(value);
  });

  it('ABSENT STAYS ABSENT: an undefined-valued field is not marked', () => {
    // A marker there would announce a secret that was never sent — and this
    // library reads undefined as absent everywhere else (sanitizeProduced and
    // renderInput both drop undefined-valued keys).
    const value = { total: 42, cardNumber: undefined };
    expect(redactFields(value, ['cardNumber'])).toBe(value);
  });

  it('null IS marked: "explicitly nothing" is a value the app chose to send', () => {
    expect(redactFields({ cardNumber: null }, ['cardNumber'])).toEqual({ cardNumber: REDACTED });
  });

  it('a primitive on the path is untouched — a string cannot hold a named field', () => {
    const value = { payment: 'visa' };
    expect(redactFields(value, ['payment.token'])).toBe(value);
  });

  it('FAIL CLOSED: a value we cannot read faithfully is hidden WHOLE, never reached into', () => {
    // A Map's entries live in internal slots and a getter can sit on a prototype,
    // so own-property enumeration cannot prove the secret is gone. Hiding the
    // whole value is visible and safe; reaching inside would be a guess.
    expect(redactFields({ payment: new Map([['token', TOKEN]]) }, ['payment.token'])).toEqual({
      payment: REDACTED,
    });
    class Wallet {
      constructor(readonly token: string) {}
    }
    expect(redactFields({ payment: new Wallet(TOKEN) }, ['payment.token'])).toEqual({
      payment: REDACTED,
    });
  });

  it('never mutates the value handed in — the handler is about to be given it', () => {
    const value = { payment: { token: TOKEN } };
    redactFields(value, ['payment.token']);
    expect(value.payment.token).toBe(TOKEN);
  });

  it('is the SAME marker a redacted state key already shows in guard evidence', () => {
    // One marker across both mechanisms and both sibling libraries, so a reader
    // who has seen it once knows what it means everywhere.
    const graph = buildNavigationGraph('gate', {
      pages: { home: { actions: { act: { does: 'Act', when: { secret: { eq: 'yes' } } } } } },
    });
    const session = graph.createSession({
      node: 'home',
      state: { secret: 'yes' },
      redactedKeys: ['secret'],
    });
    expect(session.available().edges[0]!.evidence[0]!.actualSummary).toBe(REDACTED);
  });
});

// ---------------------------------------------------------------------------
// THE HOLE, closed: a handler's return value
// ---------------------------------------------------------------------------

describe("a handler's return value", () => {
  it('a secret in the return reaches neither the reader nor an export', async () => {
    const { session } = wired({ redactedFields: { produced: ['apiToken', 'nested.apiToken'] } });
    const fired = agentPress(session, 'checkout.lookup');
    expect(fired.ok).toBe(true);
    const id = fired.ok ? fired.transition.id : '';
    session.updateState({ found: true });
    await tick();

    // 1. the reader's door
    const produced = session.producedFor(id) as { orderId: string; apiToken: string; nested: { apiToken: string } };
    expect(produced.apiToken).toBe(REDACTED);
    expect(produced.nested.apiToken).toBe(REDACTED);
    // The data the agent actually needs is untouched — this is the act → get
    // data back channel, and blanking it would break the feature, not secure it.
    expect(produced.orderId).toBe('o-77');

    // 2. any export of the log (an audit sink, a 'transition' listener)
    expect((recordFor(session, id).produced as { apiToken: string }).apiToken).toBe(REDACTED);
  });

  it('the SETTLEMENT’s own copy carries the marker (the no-declared-writes fire)', async () => {
    const { session } = wired({ redactedFields: { produced: ['apiToken'] } });
    const fired = agentPress(session, 'checkout.peek');
    const settled = await session.settlementOf(fired.ok ? fired.transition.id : '');
    expect((settled.produced as { orderId: string; apiToken: string })).toEqual({
      orderId: 'o-77',
      apiToken: REDACTED,
    });
  });

  it("the app's own returned object is untouched — redaction observes, it never rewrites", async () => {
    const returned: { apiToken: string }[] = [];
    const session = shopMap().createSession({
      node: 'checkout',
      state: { found: null },
      onWarn: () => undefined,
      redactedFields: { produced: ['apiToken'] },
    });
    session.registerActions('checkout', {
      handlers: {
        lookup: () => {
          const value = { apiToken: TOKEN };
          returned.push(value);
          return value;
        },
      },
    });
    agentPress(session, 'checkout.lookup');
    session.updateState({ found: true });
    await tick();
    expect(returned[0]!.apiToken).toBe(TOKEN);
  });
});

// ---------------------------------------------------------------------------
// THE HOLE, closed: a fire's payload
// ---------------------------------------------------------------------------

describe("a fire's payload", () => {
  it('a secret in the payload is marked on the record while the HANDLER still gets it', async () => {
    const { session, seen } = wired({ redactedFields: { payload: ['cardNumber'] } });
    const fired = session.fire('checkout.place-order', {
      source: 'user',
      payload: { total: 42, cardNumber: CARD },
    });
    await tick();

    const record = recordFor(session, fired.ok ? fired.transition.id : '');
    expect(record.payload).toEqual({ total: 42, cardNumber: REDACTED });
    // The one thing an observability dial may never do is change what the app
    // does. The handler is handed the caller's own object, unredacted.
    expect(seen[0]).toEqual({ total: 42, cardNumber: CARD });
  });

  it('nothing exported from the session carries the secret', async () => {
    const { session } = wired({ redactedFields: { payload: ['cardNumber'] } });
    const fired = session.fire('checkout.place-order', {
      source: 'user',
      payload: { total: 42, cardNumber: CARD },
    });
    const id = fired.ok ? fired.transition.id : '';
    session.updateState({ orders: [1] });
    await tick();

    const settled = await session.settlementOf(id);
    expect(JSON.stringify(settled.transition)).not.toContain(CARD);
    expect(JSON.stringify(session.transitions())).not.toContain(CARD);
  });

  it('a live transition listener sees the marker too — one capture point, every door', () => {
    const { session } = wired({ redactedFields: { payload: ['cardNumber'] } });
    const seenByListener: unknown[] = [];
    session.on('transition', (record) => seenByListener.push(record.payload));
    session.fire('checkout.place-order', { source: 'user', payload: { total: 42, cardNumber: CARD } });
    expect(seenByListener[0]).toEqual({ total: 42, cardNumber: REDACTED });
  });
});

// ---------------------------------------------------------------------------
// THE HOLE, closed: the question a person is asked — and what runs on their yes
// ---------------------------------------------------------------------------

describe('the question a person is asked', () => {
  /** Asks as an agent does: through an action list, which asks the person first. */
  async function asked(hidden: string, payload: object) {
    const { session, seen } = wired({ redactedFields: { payload: [hidden] } });
    const trail = createTrail();
    const list = createActions(trail);
    joinActionList(session, list);
    const agent = list.agent();
    agent.look();
    const answer = await agent.ask('checkout.place-order', { payload });
    /** The person says yes, and the app reports what has come of it. */
    const agreed = async () => {
      const over = answer.yes?.();
      await tick();
      session.updateState({ orders: ['o-77'] });
      await over;
    };
    return { session, seen, trail, answer, agreed };
  }

  it('ONE list governs each home of the one value: the question and both records', async () => {
    const payload = { total: 42, cardNumber: CARD };
    const { session, seen, trail, answer, agreed } = await asked('cardNumber', payload);
    // The amount that the person has to judge is still in it.
    expect(answer.why).toEqual([`Place the order: {"total":42,"cardNumber":"${REDACTED}"}`]);

    await agreed();
    // A field hidden from the question that still rode a record would not be hidden at all.
    const pressed = session.transitions().find(({ cause }) => cause.kind === 'fired');
    expect(pressed?.payload).toEqual({ total: 42, cardNumber: REDACTED });
    expect(JSON.stringify([trail.steps(), trail.record().commitLog])).not.toContain(CARD);
    // And what the person has said yes to is what runs, not what they were shown of it.
    expect(seen).toEqual([payload]);
  });

  it('hiding the AMOUNT is possible, and the cost is the question that the person reads', async () => {
    // Stated rather than prevented: the library refuses to guess which field a
    // person needs, which is exactly why the option is opt-in and per channel.
    const { seen, answer, agreed } = await asked('total', { total: 42 });
    expect(answer.why).toEqual([`Place the order: {"total":"${REDACTED}"}`]);
    await agreed();
    expect(seen).toEqual([{ total: 42 }]);
  });
});

// ---------------------------------------------------------------------------
// THE NON-BREAKING PROOF — without the option, 0.7.0 byte for byte
// ---------------------------------------------------------------------------

describe('the default path', () => {
  it('with no option the payload and the return carry the raw values', async () => {
    // The reproduction is deliberate: this is what a 0.7.0 consumer signed up for,
    // and it is why the fix is opt-in rather than on.
    const { session } = wired();
    const fired = agentPress(session, 'checkout.lookup', { payload: { cardNumber: CARD } });
    const id = fired.ok ? fired.transition.id : '';
    session.updateState({ found: true });
    await tick();

    expect(recordFor(session, id).payload).toEqual({ cardNumber: CARD });
    expect((session.producedFor(id) as { apiToken: string }).apiToken).toBe(TOKEN);
  });

  it('an EMPTY option changes nothing either, and the payload keeps its identity', () => {
    const { session } = wired({ redactedFields: {} });
    const payload = { total: 42, cardNumber: CARD };
    const fired = session.fire('checkout.place-order', { source: 'user', payload });
    // Reference identity: with nothing to hide, the record holds the caller's own
    // object exactly as it always has (`#copyRecord` still clones at the door).
    expect(fired.ok && fired.transition.payload).toBe(payload);
  });

  it('a redacted PRODUCED path never touches the payload, and the reverse', async () => {
    // Two lists, aimed separately — that separation is the whole point of the
    // shape, so it gets its own proof.
    const { session } = wired({ redactedFields: { produced: ['cardNumber'] } });
    const fired = agentPress(session, 'checkout.lookup', { payload: { cardNumber: CARD } });
    const id = fired.ok ? fired.transition.id : '';
    session.updateState({ found: true });
    await tick();
    expect(recordFor(session, id).payload).toEqual({ cardNumber: CARD });
    expect((session.producedFor(id) as { apiToken: string }).apiToken).toBe(TOKEN);
  });

  it('the option a consumer passed cannot be widened after construction', () => {
    const paths = ['cardNumber'];
    const { session } = wired({ redactedFields: { payload: paths } });
    paths.push('total'); // too late — the policy was read once, at construction
    const fired = session.fire('checkout.place-order', {
      source: 'user',
      payload: { total: 42, cardNumber: CARD },
    });
    expect(fired.ok && fired.transition.payload).toEqual({ total: 42, cardNumber: REDACTED });
  });
});

// ---------------------------------------------------------------------------
// The two homes of one sentence (the repo's content-drift convention)
// ---------------------------------------------------------------------------

describe('the docs say what the library says', () => {
  const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const read = (relative: string): string => readFileSync(path.join(REPO, relative), 'utf8');
  /** Prose compared as PROSE: wrapping and comment markers are formatting, not meaning. */
  const flatten = (text: string): string => text.replace(/[*>"`]/g, ' ').replace(/\s+/g, ' ').trim();

  const homes = ['src/atom/types.ts', docPage('receipts')];

  it('the redactedKeys boundary is one sentence, identical in both homes', () => {
    // The sentence the 0.7.0 hole was DOCUMENTED with. It had to be reworded when
    // the payload half got an answer, and a reword that lands in one home only is
    // how a library starts lying about itself in its own reference.
    const sentence = 'redactedKeys governs state keys and never governed a payload';
    for (const home of homes) {
      expect(flatten(read(home)), `${home} lost the boundary sentence`).toContain(sentence);
    }
  });

  it('the docs quote the marker the code actually emits', () => {
    expect(readDocPage('receipts')).toContain(REDACTED);
  });

  it('the docs name the option and both of its aimed channels', () => {
    const page = readDocPage('receipts');
    for (const name of ['redactedFields', 'payload:', 'produced:']) {
      expect(page).toContain(name);
    }
  });
});
