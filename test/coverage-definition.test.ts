/**
 * definition.ts and proof.ts — what may be said beside a card: the function,
 * and how that function proves it worked. The card's own laws are in
 * coverage-action-card.test.ts; recognising a definition made by another copy
 * of the package is in action-definition.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { actionCard, actionDefinitionOf, defineAction, isDefinedAction } from '../src/index.js';

const plain = actionCard('shape.plain', { does: 'Archive the order', input: 'none' });
const payload = actionCard('shape.payload', { does: 'Archive one order' });
const define = (card: unknown, options: unknown) => Reflect.apply(defineAction, undefined, [card, options]);
const settling = (settle: unknown) => () => define(plain, { settle, mutate: () => undefined });

describe('actionDefinitionOf — only a function can carry a definition', () => {
  it('answers undefined for anything else, a card included', () => {
    const branded = { [Symbol.for('hcifootprint.action-definition.v3')]: {} };
    for (const value of [branded, plain, 'orders.archive', null, 7]) {
      expect(actionDefinitionOf(value)).toBeUndefined();
      expect(isDefinedAction(value)).toBe(false);
    }
  });
});

describe('defineAction — the options record', () => {
  it('must be a record', () => {
    for (const options of [null, 'mutate', [() => undefined]]) {
      expect(() => define(plain, options)).toThrow(/action definition 'shape\.plain' needs an options record containing mutate/);
    }
  });

  it('may have no prototype: it is still plain authored data', () => {
    const action = define(plain, Object.assign(Object.create(null), { mutate: () => 'ok' }));
    expect(actionDefinitionOf(action)?.contract.does).toBe('Archive the order');
  });

  it('refuses a field nobody knows', () => {
    expect(() => define(plain, { mutate: () => undefined, retries: 3 })).toThrow(/declares unknown field 'retries'/);
  });

  it('carries the card itself, not a copy', () => {
    expect(actionDefinitionOf(define(plain, { mutate: () => undefined }))?.card).toBe(plain);
  });
});

describe('defineAction — the slots a function shows', () => {
  const progress = { progress: { stages: ['uploading'] } };

  it('a declared progress adds one, and the refusal says so', () => {
    expect(() => define(plain, { settle: progress, mutate: (_a: unknown, _b: unknown) => undefined })).toThrow(
      /exposes 2 positional slot\(s\).*takes no payload plus the optional lifecycle/,
    );
    expect(() => define(payload, { settle: progress, mutate: (_a: unknown, _b: unknown) => undefined })).not.toThrow();
    expect(() => define(payload, { settle: progress, mutate: (_a: unknown, _b: unknown, _c: unknown) => undefined })).toThrow(
      /exposes 3 positional slot\(s\).*takes one payload plus the optional lifecycle/,
    );
  });

  it('a listener may show as many as it likes', () => {
    expect(() => define(payload, { invocation: 'host', mutate: (_a: unknown, _b: unknown, _c: unknown) => undefined })).not.toThrow();
  });
});

describe('settle — how the function proves it worked', () => {
  it('must be a plain record', () => {
    for (const settle of ['verified', [() => undefined], null]) expect(settling(settle)).toThrow(/settle must be a plain authored object/);
  });

  it('sends what the action changes to the card', () => {
    for (const fact of ['writes', 'reads', 'goTo', 'verify', 'observability']) {
      expect(settling({ [fact]: ['orders'] })).toThrow(new RegExp(`settle declares '${fact}'.*written once, on its card`));
    }
  });

  it('progress: a plain record of named, unique stages, and a yes-or-no required', () => {
    expect(settling({ progress: ['queued'] })).toThrow(/settle\.progress must be a plain authored object/);
    expect(settling({ progress: { stages: ['queued'], order: 'strict' } })).toThrow(/settle\.progress declares unknown field 'order'/);
    for (const stages of [[], [' '], ['ok', 3], 'sent']) {
      expect(settling({ progress: { stages } })).toThrow(/stages must be a non-empty array of non-empty stage strings/);
    }
    expect(settling({ progress: { stages: ['a'], required: 'yes' } })).toThrow(/required must be true or false when supplied/);
  });

  it('evidence: a plain { kind }, and nothing beside it', () => {
    class Evidence {
      readonly kind = 'receipt';
    }
    expect(settling({ evidence: { kind: 'receipt' } })).not.toThrow();
    expect(settling({ evidence: new Evidence() })).toThrow(/settle\.evidence must be a plain authored object/);
    expect(settling({ evidence: { kind: 'receipt', schema: {} } })).toThrow(/settle\.evidence declares unknown field 'schema'/);
    expect(settling({ evidence: { kind: ' ' } })).toThrow(/settle\.evidence\.kind must be a non-empty kind string/);
  });

  it('is kept as a frozen copy', () => {
    const stages = ['queued'];
    const kept = actionDefinitionOf(define(plain, { settle: { progress: { stages } }, mutate: () => undefined }))?.contract.settle;
    stages.push('changed later');
    expect(kept?.progress?.stages).toEqual(['queued']);
    expect(Object.isFrozen(kept)).toBe(true);
    expect(Object.isFrozen(kept?.progress?.stages)).toBe(true);
  });
});
