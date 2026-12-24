/**
 * card.ts — the laws an action's description is held to, at BOTH doors:
 * `actionCard()`, where authored facts are copied, frozen and judged, and
 * `isActionCard()`, which recognises a card made by ANOTHER installed copy of
 * this package. There the marker says "this passed the laws when it was made",
 * and the law is that a marker never blesses malformed facts.
 *
 * Each lookalike below differs from a recognised control by one thing, so the
 * refusal is that law's.
 */
import { describe, expect, it } from 'vitest';
import { GraphValidationError, actionCard, isActionCard } from '../src/index.js';

const CARD = Symbol.for('hcifootprint.action-card.v1');
const CONTROL = { id: 'foreign.action', does: 'Run the foreign action' };

/** What another copy of the package would have made. */
function lookalike(facts: object, { mark = true, freeze = true } = {}): object {
  if (mark) Object.defineProperty(facts, CARD, { value: true, enumerable: false });
  return freeze ? Object.freeze(facts) : facts;
}
const refusal = (facts: object, id = 'card.under-test'): string => {
  try {
    Reflect.apply(actionCard, undefined, [id, { does: 'Run it', ...facts }]);
  } catch (error) {
    expect(error).toBeInstanceOf(GraphValidationError);
    return (error as Error).message;
  }
  throw new Error('Expected the card to be refused');
};

describe('isActionCard — a card from another copy is judged again', () => {
  it('control: one that obeys every law IS a card', () => {
    for (const facts of [{}, { input: 'none' }, { input: { type: 'object' } }, { role: 'next' }, { needs: { doc: { kind: 'doc' } } }]) {
      expect(isActionCard(lookalike({ ...CONTROL, ...facts })), JSON.stringify(facts)).toBe(true);
    }
    expect(isActionCard(lookalike(Object.assign(Object.create(null), CONTROL)))).toBe(true);
  });

  it('answers false for anything that is not an object', () => {
    for (const value of [null, undefined, 'team.invite', 7, () => undefined]) expect(isActionCard(value)).toBe(false);
  });

  it('needs the marker, the freeze and a name', () => {
    expect(isActionCard(lookalike({ ...CONTROL }, { mark: false }))).toBe(false);
    expect(isActionCard(lookalike({ ...CONTROL }, { freeze: false }))).toBe(false);
    expect(isActionCard(lookalike({ does: CONTROL.does }))).toBe(false);
  });

  it.each([
    ['no sentence', { does: ' ' }],
    ['a list where names belong', { needs: [{ kind: 'doc' }] }],
    ['an output that is only a word', { produces: 'receipt' }],
    ['where the control is on screen', { binding: { kind: 'url', href: '/x' } }],
    ['a function to run', { mutate: () => undefined }],
    ['a filter nothing can match', { when: {} }],
    ['a policy that names nobody known', { principalPolicy: { mayInvoke: ['user'] } }],
  ])('refuses one with %s', (_name, facts) => {
    expect(isActionCard(lookalike({ ...CONTROL, ...facts }))).toBe(false);
  });

  it('refuses one that is a class instance', () => {
    class Card {
      readonly id = CONTROL.id;
      readonly does = CONTROL.does;
    }
    expect(isActionCard(lookalike(new Card()))).toBe(false);
  });

  it('refuses a fact that is worked out on every read, without reading it', () => {
    let reads = 0;
    const moving = Object.defineProperty({ ...CONTROL }, 'role', { enumerable: true, get: () => ((reads += 1), 'next') });
    expect(isActionCard(lookalike(moving))).toBe(false);
    expect(reads).toBe(0);
    const hidden = Object.defineProperty({ ...CONTROL }, 'role', { enumerable: false, value: 'next' });
    expect(isActionCard(lookalike(hidden))).toBe(false);
    const answering = new Proxy(lookalike({ id: CONTROL.id }), {
      get: (card, key, receiver) => (key === 'does' ? 'Say one thing now and another later' : Reflect.get(card, key, receiver)),
    });
    expect(isActionCard(answering)).toBe(false);
  });

  it('leaves the app’s own validator alone: it was judged when the card was made', () => {
    const input: { parse?: unknown } = { parse: (value: unknown) => value };
    const card = actionCard('card.validator', { does: 'Save', input });
    delete input.parse;
    expect(isActionCard(card)).toBe(true);
  });
});

describe('actionCard — each fact is refused where it is written', () => {
  it('a missing, blank or non-string sentence', () => {
    for (const does of ['   ', undefined, 7]) expect(refusal({ does })).toMatch(/card 'card\.under-test' needs a 'does'/);
  });

  it('a filter that is not an object over projected state', () => {
    for (const field of ['when', 'enabledWhen', 'verify']) {
      for (const value of ['open', [{ open: true }], null]) {
        expect(refusal({ [field]: value })).toContain(`${field} must be a filter object over projected state`);
      }
    }
  });

  it('a page to go to that has no name, and a confirm that is not yes or no', () => {
    for (const goTo of ['   ', 7]) expect(refusal({ goTo })).toContain('goTo must be a non-empty page id string');
    expect(refusal({ confirm: 'yes' })).toContain('confirm must be true or false');
  });

  it('a reason with no words, or that nobody can clear', () => {
    const because = (blockedBecause: object) => refusal({ enabledWhen: { ready: { eq: true } }, blockedBecause });
    expect(because({ says: ' ', clearedBy: 'app' })).toMatch(/blockedBecause\.says is empty/);
    expect(because({ says: 'Waiting' })).toMatch(/blockedBecause\.clearedBy must be one of 'app', 'user', 'invalid'/);
    expect(because({ says: 'Waiting', clearedBy: 'nobody' })).toMatch(/blockedBecause\.clearedBy must be one of/);
  });

  it('a need with no name, no kind, or a blank source; an output with a source', () => {
    expect(refusal({ needs: { '  ': { kind: 'doc' } } })).toContain('needs keys must be non-empty names');
    expect(refusal({ needs: { doc: { kind: ' ' } } })).toContain('needs.doc.kind must be a non-empty string');
    expect(refusal({ needs: { doc: { kind: 'doc', from: ' ' } } })).toContain('needs.doc.from must be a non-empty string');
    expect(refusal({ needs: [{ kind: 'doc' }] })).toContain('needs must be a plain authored object');
    expect(refusal({ produces: 'receipt' })).toContain('produces must be a plain authored object');
    expect(refusal({ produces: { kind: 'receipt', from: 'somewhere' } })).toContain("produces declares unknown field 'from'");
  });
});

describe('actionCard — what it keeps is its own', () => {
  it('accepts plain data with no prototype', () => {
    const facts = Object.assign(Object.create(null), { does: 'Run it', when: Object.assign(Object.create(null), { open: { eq: true } }) });
    expect(actionCard('card.null-proto', facts).when).toEqual({ open: { eq: true } });
  });

  it('keeps an authored reason as a frozen copy', () => {
    const blockedBecause = { says: 'Waiting for the upload', clearedBy: 'app' as const };
    const kept = actionCard('card.reason', { does: 'Run it', enabledWhen: { ready: { eq: true } }, blockedBecause }).blockedBecause;
    blockedBecause.says = 'changed later';
    expect(kept).toEqual({ says: 'Waiting for the upload', clearedBy: 'app' });
    expect(Object.isFrozen(kept)).toBe(true);
  });

  it('refuses a list with a hole, an element worked out on read, or a field of its own', () => {
    expect(refusal({ writes: ['orders.a', , 'orders.b'] })).toContain('writes[1] must be a data element');
    const accessor = Object.defineProperty(['orders'], '1', { get: () => 'lines', enumerable: true });
    expect(refusal({ writes: accessor })).toContain('writes[1] must be a data element');
    expect(refusal({ writes: Object.assign(['orders.a'], { note: 'hidden' }) })).toContain("writes array declares unknown field 'note'");
  });

  it('keeps a schema part used twice as ONE frozen copy, and anything not plain data as it is', () => {
    class Hint {
      constructor(readonly text: string) {}
    }
    const hint = new Hint('o-57');
    const shared = { type: 'string', examples: [hint] };
    const schema = { type: 'object', properties: { first: shared, second: shared } };
    const kept = actionCard('card.shared', { does: 'Take two names', input: schema }).input as typeof schema;
    expect(kept).not.toBe(schema);
    expect(kept.properties.first).toBe(kept.properties.second);
    expect(kept.properties.first).not.toBe(shared);
    expect(Object.isFrozen(kept.properties.first)).toBe(true);
    expect(kept.properties.first.examples[0]).toBe(hint);
    expect(Object.isFrozen(hint)).toBe(false);
  });
});
