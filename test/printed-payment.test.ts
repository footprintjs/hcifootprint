/**
 * The payment that the guide prints for `mode: 'once'`, taken from the page and run as it stands:
 * whatever breaks after it, and whoever is at work beside it, no invoice is paid twice.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildNavigationGraph } from '../src/index.js';
import type { ConcurrencyPolicy } from '../src/index.js';

const PAGE = new URL('../docs-next/content/docs/actions/freshness-and-single-flight.mdx', import.meta.url);
const [, printed] = /```ts\n('pay-invoice': async[\s\S]*?)\n```/.exec(readFileSync(PAGE, 'utf8')) ?? [];
const functionsOf = new Function('bank', 'mail', 'session', 'tellTheOffice', `return { ${printed} }`);

const rest = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const breaks = (): never => {
  throw new Error('It broke.');
};
const mails: [string, () => unknown][] = [
  ['breaks after a while', () => rest(1).then(breaks)],
  ['breaks at once', breaks],
  ['never answers', () => new Promise(() => {})],
];
const reports: [string, boolean][] = [['is taken', true], ['breaks', false]];
const others: [string, number][] = [['faster', 1], ['slower', 9]]; // how long the bank takes for invoice B; for A it is 5

const cases = mails.flatMap(([mail, sendReceipt]) =>
  reports.flatMap(([report, isTaken]) => others.map(([other, slow]) => ({ mail, report, other, sendReceipt, isTaken, slow }))),
);

it.each(cases)('is paid once: the mail $mail, the report $report, another invoice is $other', async ({ sendReceipt, isTaken, slow }) => {
  const paid = { A: 0, B: 0 };
  const concurrency: ConcurrencyPolicy = { mode: 'once', scope: 'instance' };
  const pay = { does: 'Pay it', writes: ['invoice.paid'], concurrency };
  const session = buildNavigationGraph('till', {
    pages: { till: { areas: { invoice: { does: 'One invoice', repeats: true, actions: { 'pay-invoice': pay } } } } },
  }).createSession({ node: 'till', state: {}, onWarn: () => undefined });
  const store = { updateState: isTaken ? (news: Record<string, unknown>) => session.updateState(news) : breaks };
  for (const [instance, ms] of [['A', 5], ['B', slow]] as const) {
    const bank = { pay: () => rest(ms).then(() => void paid[instance]++) };
    session.registerActions('till.invoice', { instance, handlers: functionsOf(bank, { sendReceipt }, store, () => undefined) });
  }
  for (const _round of [1, 2, 3]) {
    for (const instance of ['A', 'B']) session.fire('till.invoice.pay-invoice', { source: 'system', instance });
    await rest(20);
  }
  expect(paid).toEqual({ A: 1, B: 1 });
});
