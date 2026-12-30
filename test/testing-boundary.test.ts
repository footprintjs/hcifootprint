/**
 * Import-boundary guard for the hcifootprint/testing subpath.
 *
 * 1. The LINT module graph (the hcifootprint/testing/lint entry) must import
 *    footprint only as `import type` — no value import — so a plain node/tsx CI
 *    lint loads zero engine code.
 * 2. The main entry must not import the testing subpath.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('hcifootprint/testing/lint is engine-free (footprint imported as type only)', () => {
  // The exact module graph reachable from the /testing/lint entry.
  const lintGraphFiles = [
    'src/testing/lint.ts',
    'src/testing/model/lint.ts',
    'src/testing/model/check.ts',
    'src/testing/model/satisfiable.ts',
    'src/testing/model/yes-without-reads.ts',
    'src/traverse/principal-policy.ts',
    'src/graph/step-deps.ts',
    'src/action/contracts.ts',
    'src/action/coverage.ts',
  ];

  for (const file of lintGraphFiles) {
    it(`${file} imports footprint only via 'import type'`, () => {
      const source = readFileSync(file, 'utf8');
      const lines = source.split('\n');
      for (const line of lines) {
        // A VALUE import (not `import type`) from any footprintjs entry is forbidden.
        if (/^\s*import\s+(?!type\b)/.test(line) && /['"]footprintjs(\/[^'"]*)?['"]/.test(line)) {
          throw new Error(`engine leak in ${file}: value import of footprint — ${line.trim()}`);
        }
      }
      expect(true).toBe(true);
    });
  }
});

describe('main entry does not import the testing subpath', () => {
  it('src/index.ts has no testing import', () => {
    const index = readFileSync('src/index.ts', 'utf8');
    expect(index).not.toMatch(/from ['"][^'"]*testing/);
  });
});
