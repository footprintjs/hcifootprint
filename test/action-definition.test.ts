import { describe, expect, it } from 'vitest';
import {
  actionDefinitionOf,
  actionCard,
  defineAction,
  isDefinedAction,
} from '../src/index.js';

describe('defineAction — one card, one function, exact callable behavior', () => {
  const plain = actionCard('unchecked.action', { does: 'Archive the order', input: 'none' });
  const payload = actionCard('unchecked.payload', { does: 'Archive one order' });
  const defineUnchecked = (card: unknown, options: unknown) => Reflect.apply(defineAction, undefined, [card, options]);
  const describe_ = (facts: object) => () =>
    Reflect.apply(actionCard, undefined, ['unchecked.action', { does: 'Archive the order', input: 'none', ...facts }]);

  it('preserves this, arguments, return identity, name, and arity', () => {
    const result = { exact: true };
    function archive(
      this: { prefix: string },
      orderId: string,
      reason: string,
    ) {
      expect(this.prefix).toBe('orders');
      expect(orderId).toBe('o-57');
      expect(reason).toBe('duplicate');
      return result;
    }

    const action = defineAction(actionCard('orders.archive', { does: 'Archive this order' }), { invocation: 'host', mutate: archive });

    expect(action.call({ prefix: 'orders' }, 'o-57', 'duplicate')).toBe(result);
    expect(action.apply({ prefix: 'orders' }, ['o-57', 'duplicate'])).toBe(
      result,
    );
    expect(action.bind({ prefix: 'orders' })('o-57', 'duplicate')).toBe(result);
    expect(action.name).toBe(archive.name);
    expect(action.length).toBe(archive.length);
    expect(Object.getPrototypeOf(action)).toBe(Object.getPrototypeOf(archive));
    expect(Object.hasOwn(action, 'call')).toBe(false);
  });

  it('returns exact promises and thenables, and rethrows the exact error', () => {
    const promise = Promise.resolve('done');
    const promised = defineAction(actionCard('jobs.promise', { does: 'Return the promise', input: 'none' }), { mutate: () => promise });
    expect(promised()).toBe(promise);

    const thenable = { then: () => undefined };
    const thenabled = defineAction(actionCard('jobs.thenable', { does: 'Return the thenable', input: 'none' }), { mutate: () => thenable });
    expect(thenabled()).toBe(thenable);

    const error = new Error('exact failure');
    const throwing = defineAction(actionCard('jobs.throw', { does: 'Throw the error', input: 'none' }), {
      mutate: () => {
        throw error;
      },
    });
    expect(() => throwing()).toThrow(error);
  });

  it('brands a frozen contract that excludes mutate and all live binding facts', () => {
    const writes = ['orders.openIds'];
    const mutate = (input: { orderId: string }) => input.orderId;
    const action = defineAction(actionCard('orders.archive', { does: 'Archive this order', writes }), { mutate });
    writes.push('attacker.added');

    const definition = actionDefinitionOf(action)!;
    expect(definition).toMatchObject({
      ref: { kind: 'action-definition', definitionId: 'orders.archive' },
      contract: {
        does: 'Archive this order',
        invocation: 'scalar',
        settle: { writes: ['orders.openIds'] },
      },
    });
    expect('mutate' in definition.contract).toBe(false);
    expect('currentBinding' in action).toBe(false);
    expect(Object.isFrozen(definition)).toBe(true);
    expect(Object.isFrozen(definition.ref)).toBe(true);
    expect(Object.isFrozen(definition.contract)).toBe(true);
    expect(Object.isFrozen(definition.contract.settle)).toBe(true);
    expect(Object.isFrozen(definition.contract.settle?.writes)).toBe(true);
    expect(Object.keys(action)).toEqual([]);
    expect(isDefinedAction(action)).toBe(true);
    expect(isDefinedAction(mutate)).toBe(false);
  });

  it('owns grouped declarations while retaining reader, predicate, and schema identities', () => {
    const when = { page: { eq: 'orders' } };
    const blockedBecause = () => ({
      says: 'Wait for the archive job',
      clearedBy: 'app' as const,
    });
    const verify = () => true;
    const inputSchema = { safeParse: () => ({ success: true as const }) };
    const channelSchema = { type: 'string' };
    const mayInvoke: Array<'human' | 'agent'> = ['human'];

    const action = defineAction(actionCard('orders.archive-owned', {
      does: 'Archive this order',
      input: inputSchema,
      when,
      blockedBecause,
      verify,
      principalPolicy: { mayInvoke },
      needs: { subject: { kind: 'order', schema: channelSchema } },
      produces: { kind: 'archive-receipt', schema: channelSchema },
    }), {
      settle: { progress: { stages: ['queued', 'stored'], required: true } },
      mutate: (input: string) => input,
    });

    when.page.eq = 'attacker';
    mayInvoke.push('agent');
    const contract = actionDefinitionOf(action)!.contract;
    expect(contract.guard?.when).toEqual({ page: { eq: 'orders' } });
    expect(contract.principal?.mayInvoke).toEqual(['human']);
    expect(contract.inputSchema).toBe(inputSchema);
    expect(contract.guard?.blockedBecause).toBe(blockedBecause);
    expect(contract.settle?.verify).toBe(verify);
    expect(contract.needs?.subject.schema).toBe(channelSchema);
    expect(contract.produces?.schema).toBe(channelSchema);
    expect(Object.isFrozen(contract.guard)).toBe(true);
    expect(Object.isFrozen(contract.guard?.when)).toBe(true);
    expect(Object.isFrozen(contract.principal)).toBe(true);
    expect(Object.isFrozen(contract.settle?.progress)).toBe(true);
    expect(Object.isFrozen(contract.settle?.progress?.stages)).toBe(true);
    expect(Object.isFrozen(inputSchema)).toBe(false);
    expect(Object.isFrozen(channelSchema)).toBe(false);
  });

  it('owns a plain JSON Schema and preserves an own __proto__ key safely', () => {
    const inputSchema = JSON.parse(
      '{"type":"object","properties":{"__proto__":{"type":"string","polluted":true}}}',
    ) as Record<string, unknown>;
    const action = defineAction(actionCard('schemas.prototype-key', { does: 'Accept a prototype-named field', input: inputSchema }), { mutate: (_input: unknown) => undefined });

    const retained = actionDefinitionOf(action)!.contract.inputSchema as {
      properties: Record<string, unknown>;
    };
    expect(retained).not.toBe(inputSchema);
    expect(Object.hasOwn(retained.properties, '__proto__')).toBe(true);
    expect(retained.properties.polluted).toBeUndefined();
    expect(Object.isFrozen(retained)).toBe(true);
    expect(Object.isFrozen(retained.properties)).toBe(true);
  });

  it('recognises a frozen Symbol.for brand from a second installed copy', () => {
    const original = defineAction(actionCard('shared.action', { does: 'Run the shared action', input: 'none' }), { mutate: () => 'ok' });
    const foreignCopy = () => 'ok';
    Object.defineProperty(
      foreignCopy,
      Symbol.for('hcifootprint.action-definition.v3'),
      { value: actionDefinitionOf(original), enumerable: false },
    );

    expect(isDefinedAction(foreignCopy)).toBe(true);
    expect(actionDefinitionOf(foreignCopy)?.ref.definitionId).toBe(
      'shared.action',
    );
  });

  it('rejects mutable or malformed branded lookalikes and hostile brand readers', () => {
    const BRAND = Symbol.for('hcifootprint.action-definition.v3');
    const real = actionDefinitionOf(defineAction(plain, { mutate: () => undefined }))!;
    const carrying = (record: object, { attested = true, frozen = true } = {}) => {
      const copy = { ...real, ...record };
      if (attested) {
        Object.defineProperty(copy, Symbol.for('hcifootprint.action-definition.validated.v3'), { value: true, enumerable: false });
      }
      const callable = () => 'not-defined';
      Object.defineProperty(callable, BRAND, { value: frozen ? Object.freeze(copy) : copy });
      return callable;
    };
    expect(isDefinedAction(carrying({}))).toBe(true);
    expect(isDefinedAction(carrying({}, { attested: false }))).toBe(false);
    expect(isDefinedAction(carrying({}, { frozen: false }))).toBe(false);
    expect(isDefinedAction(carrying({ card: Object.freeze({ ...plain }) }))).toBe(false);
    expect(isDefinedAction(carrying({ card: payload }))).toBe(false);
    expect(isDefinedAction(carrying({ ref: Object.freeze({ kind: 'action-definition', definitionId: 'another' }) }))).toBe(false);
    expect(isDefinedAction(carrying({ ref: Object.freeze({ kind: 'binding', definitionId: plain.id }) }))).toBe(false);
    for (const contract of [
      { ...real.contract, does: 'Something the card does not say' },
      { ...real.contract, invocation: 'sometimes' },
      { ...real.contract, settle: { progress: { stages: [] } } },
      { ...real.contract, settle: { progress: ['queued'] } },
      { ...real.contract, settle: { progress: { stages: ['queued'], order: 'strict' } } },
      { ...real.contract, settle: { evidence: ['receipt'] } },
      { ...real.contract, settle: { evidence: { kind: 'receipt', schema: {} } } },
      { ...real.contract, settle: { evidence: { kind: '' } } },
    ]) {
      expect(isDefinedAction(carrying({ contract: Object.freeze(contract) })), JSON.stringify(contract)).toBe(false);
    }
    expect(isDefinedAction(carrying({ contract: { ...real.contract } }))).toBe(false);

    const hostile = new Proxy(() => undefined, {
      get(target, property, receiver) {
        if (property === BRAND) throw new Error('hostile brand getter');
        return Reflect.get(target, property, receiver);
      },
    });
    expect(isDefinedAction(hostile)).toBe(false);
    expect(actionDefinitionOf(hostile)).toBeUndefined();
  });

  it('requires one card plus one options record with mutate, and refuses double wrapping', () => {
    expect(() => defineUnchecked('unchecked.action', { mutate: () => undefined })).toThrow(/needs a card first/);
    expect(() => defineUnchecked({ ...plain }, { mutate: () => undefined })).toThrow(/a copy of a card is not the card/);
    expect(() => defineUnchecked(plain, {})).toThrow(/options\.mutate to be a function/);
    expect(() => Reflect.apply(defineAction, undefined, [plain, { mutate: () => undefined }, 'extra'])).toThrow(
      /takes exactly two arguments/,
    );
    const action = defineAction(plain, { mutate: () => undefined });
    expect(() => defineAction(plain, { mutate: action })).toThrow(/already an action definition/);
  });

  it.each(['does', 'inputSchema', 'input', 'guard', 'when', 'enabledWhen', 'blockedBecause', 'writes', 'principal',
    'principalPolicy', 'needs', 'produces', 'role', 'confirm', 'concurrency', 'freshness', 'humanDecides'])(
    'sends %s to the card instead of accepting it on a definition',
    (field) => {
      expect(() => defineUnchecked(plain, { mutate: () => undefined, [field]: 'again' })).toThrow(
        new RegExp(`declares '${field}'\\. That is a fact about the action, so it is written once, on its card`),
      );
    },
  );

  it('rejects unknown and accessor fields at every authored record boundary', () => {
    let reads = 0;
    const when = Object.defineProperty({}, 'ready', {
      enumerable: true,
      get() {
        reads += 1;
        return { eq: true };
      },
    });
    expect(describe_({ when })).toThrow(/when field 'ready' must be an enumerable data property/);
    const settle = Object.defineProperty({}, 'onReturn', { enumerable: true, get: () => void (reads += 1) });
    expect(() => defineUnchecked(plain, { settle, mutate: () => undefined })).toThrow(
      /settle field 'onReturn' must be an enumerable data property/,
    );
    expect(reads).toBe(0);

    expect(() => defineUnchecked(plain, { settle: { guessed: true }, mutate: () => undefined })).toThrow(
      /settle declares unknown field 'guessed'/,
    );
    expect(describe_({ blockedBecause: { says: 'Wait', clearedBy: 'app', extra: true } })).toThrow(
      /blockedBecause declares unknown field 'extra'/,
    );
    const site = Symbol('private-site-handle');
    expect(() => defineUnchecked(plain, { mutate: () => undefined, [site]: {} })).toThrow(
      /unknown field 'Symbol\(private-site-handle\)'/,
    );
    expect(describe_({ [site]: {} })).toThrow(/unknown field 'Symbol\(private-site-handle\)'/);
  });

  it.each([
    ['settle', { settle: {} }],
    ['settle with only undefined', { settle: { onReturn: undefined } }],
  ])('rejects an empty %s group', (_name, extra) => {
    expect(() => defineUnchecked(plain, { mutate: () => undefined, ...extra })).toThrow(
      /must declare at least one clause; omit the group/,
    );
  });

  it.each([{ principalPolicy: {} }, { principalPolicy: { decisionOwner: undefined } }])(
    'rejects a policy that says nothing: %o',
    (facts) => {
      expect(describe_(facts)).toThrow(/principalPolicy must declare at least one clause/);
    },
  );

  it('accepts non-empty unique write and read key declarations', () => {
    expect(describe_({ writes: ['orders.archived'], reads: ['orders.selection'] })).not.toThrow();
  });

  it.each([
    ['empty writes', { writes: [] }],
    ['empty reads', { reads: [] }],
    ['blank writes', { writes: [' '] }],
    ['blank reads', { reads: ['orders.selection', '\t'] }],
    ['duplicate writes', { writes: ['orders.archived', 'orders.archived'] }],
    ['duplicate reads', { reads: ['orders.selection', 'orders.selection'] }],
    ['non-string writes', { writes: ['orders.archived', 42] }],
    ['non-array reads', { reads: 'orders.selection' }],
  ])('rejects %s', (_name, facts) => {
    expect(describe_(facts)).toThrow(/non-empty array of unique, non-blank state-key strings/);
  });

  it.each([
    ['guard operator', { when: { ready: { equals: true } } }, /unknown operator 'equals'/],
    ['empty enabledWhen', { enabledWhen: {} }, /empty enabledWhen/],
    ['input schema', { input: { notAValidator: true } }, /unrecognized input schema/],
    ['principal policy', { principalPolicy: { mayInvoke: ['user'] } }, /write 'human'/],
    ['observability coherence', { observability: 'postcondition' }, /does not declare.*verify/],
    ['canonical role', { role: 'primary' }, /role must be one of/],
    ['empty needs', { needs: {} }, /needs must name at least one input/],
    ['need vocabulary', { needs: { subject: { kind: 'order', source: 'selection' } } }, /needs\.subject declares unknown field 'source'/],
    ['produces kind', { produces: { kind: '' } }, /produces\.kind must be a non-empty string/],
  ])('rejects a malformed JS-shaped %s on a card', (_name, facts, error) => {
    expect(describe_(facts)).toThrow(error);
  });

  it('enforces invocation, schema, and lifecycle laws at the JavaScript door', () => {
    const progress = { progress: { stages: ['sent'] } };
    const checked = actionCard('unchecked.checked', { does: 'Archive', input: { safeParse: () => ({ success: true }) } });
    expect(() => defineUnchecked(plain, { mutate: (_value: unknown) => undefined })).toThrow(
      /mutate exposes 1 positional slot.*input: 'none'.*declare settle\.progress/s,
    );
    expect(() => defineUnchecked(payload, { mutate: (_left: unknown, _right: unknown) => undefined })).toThrow(
      /mutate exposes 2 positional slot.*takes one payload.*declare invocation: 'host'/s,
    );
    expect(() => defineUnchecked(plain, { settle: progress, mutate: (_lifecycle: unknown) => undefined })).not.toThrow();
    expect(() => defineUnchecked(plain, { settle: { progress: { stages: ['sent', 'sent'] } }, mutate: () => undefined })).toThrow(
      /stages must be unique/,
    );
    for (const invocation of ['inputless', 'scalar', 'sometimes']) {
      expect(() => defineUnchecked(plain, { invocation, mutate: () => undefined })).toThrow(/invocation may only be 'host'/);
    }
    expect(() => defineUnchecked(checked, { invocation: 'host', mutate: (_value: unknown) => undefined })).toThrow(
      /host invocation for a card with an input schema/,
    );
    expect(() => defineUnchecked(payload, { invocation: 'host', settle: progress, mutate: (_value: unknown) => undefined })).toThrow(
      /host invocation cannot declare settle\.progress/,
    );
  });
});
