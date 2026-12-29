import assert from 'node:assert/strict';
import { test } from 'vitest';
import { onlyOneFor } from '../../src/live-controls/whose.js';

const press = (...writes: string[]) => ({ control: { writes } });
const unsaid = { control: {} };

test('it belongs to the only one that says it changes this', () => {
  const sort = press('sort');
  assert.equal(onlyOneFor('sort', [sort, press('rows')]), sort);
});

test('nobody is named when two could have done it, or none', () => {
  assert.equal(onlyOneFor('sort', [press('sort'), press('sort', 'rows')]), undefined);
  assert.equal(onlyOneFor('sort', [press('rows')]), undefined);
  assert.equal(onlyOneFor('sort', []), undefined);
});

test('one that has not said what it changes can have done anything', () => {
  assert.equal(onlyOneFor('sort', [press('sort'), unsaid]), undefined);
  assert.equal(onlyOneFor('sort', [unsaid]), undefined);
});
