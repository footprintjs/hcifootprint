/** The program on the first page of the README is this one. It prints what stands there, and its agent reads what stands there. */
import { readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import type { Look } from 'foottrailjs';
import { expect, it, vi } from 'vitest';

const { looks } = vi.hoisted(() => ({ looks: [] as unknown[] }));
vi.mock('foottrailjs/tools', async (load) => {
  const real = await load<typeof import('foottrailjs/tools')>();
  return {
    ...real,
    agentTools: (...asked: Parameters<typeof real.agentTools>) => {
      const made = real.agentTools(...asked);
      const turn: typeof made.turn = (...calls) => made.turn(...calls).then((answers) => (looks.push(answers[0]), answers));
      return { ...made, turn };
    },
  };
});

const read = (from: string) => readFileSync(new URL(from, import.meta.url), 'utf8');
/** The first block of the README in one language. */
const block = (language: string) => read('../../README.md').split(`\`\`\`${language}\n`)[1]!.split('```')[0]!;

it('the README shows this program, what it prints, and what its agent reads', async () => {
  expect(block('ts')).toBe(read('./shop.ts'));

  const lines: string[] = [];
  const log = vi.spyOn(console, 'log').mockImplementation((first: string, second: unknown) => {
    const { now, ...answer } = typeof second === 'string' ? JSON.parse(second) : { now: undefined }; // the README leaves out `now`
    lines.push(`${first} ${typeof second === 'string' ? JSON.stringify(answer) : inspect(second)}`);
  });
  await import('./shop.js').finally(() => log.mockRestore());
  expect(`${lines.join('\n')}\n`).toBe(block('text'));

  const { offers, notNow, state } = looks[0] as Look;
  expect(JSON.parse(block('json'))).toEqual({ offers: offers.filter(({ action }) => action !== 'hci.why'), notNow, state });
});
