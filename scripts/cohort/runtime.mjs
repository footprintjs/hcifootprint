import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildNavigationGraph, connectAction, createActionRuntime, defineAction } from 'hcifootprint';
import { joinActionList, joinLiveControls } from 'hcifootprint/action-list';
import { ControlSurfaceProvider, useControlSurface } from 'hcifootprint/react';
import { watchPage } from 'hcifootprint/sensor';
import { testApp } from 'hcifootprint/testing';
import { lintGraph } from 'hcifootprint/testing/lint';
import { createElement, isValidElement } from 'react';
import { commitValueAt } from 'foottrace';
import { createActions, createTrail } from 'foottrailjs';
import { verifyIdentity } from './identity.mjs';

const imports = ['hcifootprint', 'hcifootprint/action-list', 'hcifootprint/react', 'hcifootprint/sensor',
  'hcifootprint/testing', 'hcifootprint/testing/lint'].sort();
assert.deepEqual(imports, JSON.parse(readFileSync(new URL('./public-imports.json', import.meta.url), 'utf8')));
const identity = verifyIdentity(fileURLToPath(new URL('.', import.meta.url)));

const graph = buildNavigationGraph('cohort', {
  pages: { home: {} },
  actions: { save: { on: 'home', does: 'Save the supplied count',
    when: { enabled: { eq: true } }, writes: ['count'],
    input: { type: 'object', properties: { value: { type: 'number' } }, required: ['value'] },
  } },
});
const session = graph.createSession({ node: 'home', state: { enabled: false, count: 0 } });
let release;
const completion = new Promise((resolve) => { release = resolve; });
let invocations = 0;
session.registerHandlers({ group: 'cohort-app', handlers: { save: async (payload) => {
  invocations += 1;
  await completion;
  session.updateState({ count: payload.value });
  return { saved: payload.value };
} } });
assert.equal(session.available().edges.length, 0);
session.updateState({ enabled: true }, { stimulus: 'push' });
assert.equal(session.available().edges.length, 1);
assert.deepEqual(session.available().edges[0].schema.properties.value, { type: 'number' });

const fired = session.fire('save', { source: 'user', payload: { value: 3 } });
assert.equal(fired.ok, true);
assert.equal(fired.settlement, 'awaiting-state');
await Promise.resolve(); // the handler is called a moment after the fire
assert.equal(invocations, 1);
release();
await fired.whenSettled;
const { effectStatus, outcome } = session.settlementIfKnown(fired.transition.id);
assert.deepEqual({ effectStatus, outcome }, { effectStatus: 'performed', outcome: 'committed' });
assert.equal(session.transitions().find(({ id }) => id === fired.transition.id).effectVerified, true);
assert.equal(session.state().count, 3);
assert.match(session.why('count'), /save/);
const log = session.commitLog();
assert.equal(commitValueAt(log, log.at(-1).idx, 'count'), 3);
assert.equal(log.filter((row) => row.runtimeStageId === fired.transition.id).length, 1);
const harness = testApp({ session });
harness.expectState({ count: 3 });
harness.expectClean();
assert.ok(Array.isArray(lintGraph(graph)));

// The list that the page shares with other libraries, from the one FootTrail that is installed.
const list = createActions(createTrail());
const joined = joinActionList(session, list);
const agent = list.agent();
assert.deepEqual(agent.look().offers.map(({ action }) => action), ['hci.why', 'save']);
await session.fire('save', { source: 'user', payload: { value: 4 } }).whenSettled;
await new Promise((resolve) => setImmediate(resolve)); // the list hears of it a moment later
const [stopped, seen] = await agent.turn([{ ask: 'save', input: { payload: { value: 5 } } }, { look: 'save' }]);
assert.equal(stopped.refused, 'gone on');
assert.deepEqual(stopped.now.happened.at(-1), { step: 'save#1', action: 'save', by: 'user', input: { payload: { value: 4 } }, ended: 'done', changed: ['count'] });
assert.equal(seen.refused, 'not done');
const { ended, changes } = await agent.ask('save', { payload: { value: 5 } });
assert.deepEqual({ ended, changes }, { ended: 'done', changes: { count: 5 } });
assert.equal(session.state().count, 5);
joined.leave();
assert.deepEqual(agent.look().offers, []);

const runtime = createActionRuntime();
const action = defineAction('cohort.capture', {
  does: 'Capture a receipt', invocation: 'scalar',
  settle: { evidence: { kind: 'cohort.receipt' },
    onReturn: (outcome) => outcome.status === 'failed'
      ? { status: 'refused', reason: String(outcome.error) }
      : { status: 'verified', evidence: outcome.produced },
  },
  mutate: async (value) => ({ value }),
});
const connection = connectAction(runtime, action, { node: 'home', coverage: 'verifiable' });
const invocation = connection.invoke('receipt-1');
assert.equal((await invocation.whenInvoked).status, 'performed');
assert.equal((await invocation.whenEffectSettled).status, 'verified');
assert.deepEqual(runtime.transitionFor(invocation.transition).evidence, { value: 'receipt-1' });

// The same runtime in the list: a press of the page is a step there.
const live = joinLiveControls(runtime, list);
await connection.invoke('receipt-2').whenEffectSettled;
await new Promise((resolve) => setImmediate(resolve));
assert.deepEqual(agent.look().happened.map(({ action, ended }) => [action, ended]).at(-1), ['cohort.capture[home]', 'done']);
live.leave();
connection.disconnect();

// These optional doors are also imported/typechecked in the installed consumer.
// Actual React scheduling and sensor DOM behavior stay in their original CI tests.
assert.equal(typeof watchPage, 'function');
assert.equal(typeof useControlSurface, 'function');
assert.ok(isValidElement(createElement(ControlSurfaceProvider, { watch: null })));

console.log(JSON.stringify({ kind: 'actual-packed-runtime-contract', imports, identity,
  checks: ['guard-and-schema', 'event-owned-asynchronous-settlement', 'one-native-record-and-replay', 'testing-harness',
    'one-action-list-with-foottrail', 'callable-action-receipt', 'optional-public-imports'], browserProof: false, modelCalls: 0 }, null, 2));
