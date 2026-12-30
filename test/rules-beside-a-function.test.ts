/** A rule that comes with a function, while the action is declared without it, holds nobody back. The app hears of that, once. */
import { beforeEach, expect, it } from 'vitest';
import { buildNavigationGraph, fromLiveStore } from '../src/index.js';
import type { RegisteredActionDef } from '../src/index.js';

const RULES = {
  when: { open: { eq: true } },
  enabledWhen: { valid: { eq: true } },
  concurrency: { mode: 'once', scope: 'action' },
  verify: { paid: { eq: true } },
  input: { type: 'object', required: ['amount'] },
} as const;
type Rules = Partial<Pick<RegisteredActionDef, keyof typeof RULES>>;

let told: string[];
beforeEach(() => void (told = []));
const till = (rules: Rules = {}, around: Pick<Rules, 'when'> = {}) =>
  buildNavigationGraph('shop', {
    pages: { shop: { areas: { till: { ...around, actions: { pay: { does: 'Pay', writes: ['paid'], ...rules } } } } } },
  }).createSession({ node: 'shop', state: {}, onWarn: (text) => void told.push(text) });
const beside = (rules: Rules) => ({ does: 'Pay', handler: () => undefined, ...rules });
const names = (...rules: string[]) => [
  expect.stringContaining(`A function for 'shop.till.pay' came with ${rules.map((rule) => `\`${rule}\``).join(', ')}, but the action is declared without that.`),
];

it.each(Object.entries(RULES))('names a `%s` that the map does not have', (rule, said) => {
  till().registerAction('shop.till', 'pay', beside({ [rule]: said }));
  expect(told).toEqual(names(rule));
});

it('names an `input` rightly, as nobody checks it', () => {
  const session = till();
  session.registerAction('shop.till', 'pay', beside({ input: RULES.input }));
  expect(session.fire('shop.till.pay', { source: 'user', payload: {} })).toMatchObject({ ok: true });
});

it('names all of them in one go, and only once, whoever brings them', () => {
  const session = till();
  for (const _part of [1, 2]) session.registerAction('shop.till', 'pay', beside(RULES)).unregister();
  expect(told).toEqual(names('when', 'enabledWhen', 'concurrency', 'verify', 'input'));
});

it.each<[string, Rules, Rules]>([
  ['when', { when: { open: { eq: false } } }, { when: RULES.when }],
  ['when', { when: RULES.when }, { when: { ...RULES.when, valid: { eq: true } } }],
  ['concurrency', { concurrency: { mode: 'once', scope: 'instance' } }, { concurrency: RULES.concurrency }],
  ['concurrency', { concurrency: { mode: 'once', scope: 'instance' } }, { concurrency: { mode: 'once' } }],
  ['concurrency', { concurrency: { mode: 'single-flight' } }, { concurrency: { mode: 'once' } }],
  ['when', { when: { opens: { lte: new Date(2) } } }, { when: { opens: { lte: new Date(1) } } }],
  ['enabledWhen', { enabledWhen: { size: { in: ['S', 'M'] } } }, { enabledWhen: { size: { in: ['S'] } } }],
  ['enabledWhen', { enabledWhen: { size: { gte: 2n } } }, { enabledWhen: { size: { gte: 1n } } }],
  ['enabledWhen', { enabledWhen: { voucher: { ne: 'V-1' } } }, { enabledWhen: { voucher: { eq: undefined } } }],
  ['verify', { verify: () => true }, { verify: () => true }],
])('names a `%s` that the map has in another way', (rule, declared, said) => {
  till(declared).registerAction('shop.till', 'pay', beside(said));
  expect(told).toEqual(names(rule));
});

const paid = () => true;
it.each<[string, Rules, Rules, Pick<Rules, 'when'>?]>([
  ['that the map has too, in whatever order its words stand', { ...RULES, verify: paid }, { ...RULES, concurrency: { scope: 'action', mode: 'once' }, verify: paid }],
  ['that the map has too, and more', { enabledWhen: { ...RULES.enabledWhen, stock: { gte: 1 } } }, { enabledWhen: RULES.enabledWhen }],
  ['that stands around the action', { when: { stock: { gte: 1 } } }, { when: { ...RULES.when, stock: { lte: 9 } } }, { when: { ...RULES.when, stock: { lte: 9 } } }],
  ['that goes without saying', { concurrency: { mode: 'once' } }, { concurrency: RULES.concurrency }],
  ['with the same day in another object', { when: { opens: { lte: new Date(1) } } }, { when: { opens: { lte: new Date(1) } } }],
  ['where the map checks the input by itself', { input: { type: 'object' } }, { input: RULES.input }],
  ['where the map lets no input in', { input: 'none' }, { input: RULES.input }],
  ['that holds nobody back', {}, { when: {}, enabledWhen: {}, verify: {}, concurrency: { mode: 'parallel' } }],
])('says nothing of a rule %s', (_which, declared, said, around) => {
  till(declared, around).registerAction('shop.till', 'pay', beside(said));
  expect(told).toEqual([]);
});

it('says nothing where the part brings no rule, or declares the action itself', () => {
  till().registerAction('shop.till', 'pay', beside({}));
  till().registerAction('shop.till', 'refund', { ...beside(RULES), writes: ['paid'] });
  expect(told).toEqual([]);
});

it('names one in a row of a live store too', () => {
  const actions = () => [{ node: 'shop.till', name: 'pay', ...beside({ concurrency: RULES.concurrency }) }];
  fromLiveStore({ subscribe: () => () => undefined, actions }).attach(till());
  expect(told).toEqual(names('concurrency'));
});

it('leaves the button there when a rule cannot be read', () => {
  const session = till();
  const broken = Object.defineProperty(beside({}), 'when', { get: () => { throw new Error('It broke.'); } });
  session.registerAction('shop.till', 'pay', broken);
  expect(session.fire('shop.till.pay', { source: 'user' })).toMatchObject({ ok: true });
  expect(told).toEqual([]);
});
