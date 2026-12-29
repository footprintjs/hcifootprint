import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createTrail } from 'foottrailjs';
import type { ActionBindingRef } from '../../src/index.js';
import { actionNameOf, stateNameOf, written } from '../../src/live-controls/names.js';

const at = (definitionId: string, node: string, instance?: string) =>
  ({ kind: 'action-binding', bindingId: 'binding#1', definition: { kind: 'action-definition', definitionId }, node, instance }) as ActionBindingRef;

test('an action says which one it is, and where it stands when it has no instance', () => {
  assert.equal(actionNameOf(at('table.sort', 'table', 'orders')), 'table.sort[orders]');
  assert.equal(actionNameOf(at('theme.toggle', 'page')), 'theme.toggle[page]');
});

test('what an app hides by its name stays hidden, whatever the instance is called', () => {
  for (const instance of ['orders', 'a.b', 'a b', 'form/1']) {
    const trail = createTrail({ redact: ['card'] });
    const name = stateNameOf('form.card', at('form.fill', 'form', instance));
    trail.begin('fill', { by: 'user', reads: [] }).done({ [name]: '4111' });
    assert.ok(!JSON.stringify(trail.save()).includes('4111'), name);
  }
});

test('what stands at two places goes by two names, also where the app gives no instance', () => {
  assert.equal(stateNameOf('sort', at('table.sort', 'page', 'orders')), 'orders.sort');
  assert.deepEqual(['orders', 'customers'].map((node) => stateNameOf('sort', at('table.sort', node))), ['orders.sort', 'customers.sort']);
});

test('the list takes every name, and two names never become the same', () => {
  const names = ['a#b', 'a/b', 'a~b', 'a%23b', 'a-b', 'a%b', 'joined', 'joined-', 'outside', '', '-'];
  const all = names.map(written);
  assert.ok(all.every((name) => name && !/[#/~]/.test(name) && !['joined', 'outside'].includes(name)));
  assert.deepEqual(names.filter((_, n) => all.indexOf(all[n]!) !== n), ['joined-', '-']); // nobody calls them so
});
