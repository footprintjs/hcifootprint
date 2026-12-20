import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { project, verifyRegistry } from './agent-candidate.mjs';

const read = name => JSON.parse(readFileSync(new URL('../../' + name, import.meta.url)));
const lock = read('package-lock.json');
const demos = Object.fromEntries(read('package.json').workspaces.map(path => [path, read(path + '/package.json')]));
const packages = ['agentfootprint', 'foottrace'];
const profile = read('scripts/cohort/agent-candidate.json');
const rows = Object.fromEntries(packages.map(name => [name, {
  ...lock.packages['node_modules/' + name], ...profile[name],
  resolved: 'https://registry.npmjs.org/' + name + '/-/' + name + '-' + profile[name].version + '.tgz',
}]));

test('only the isolated demo pins and two hoisted package rows change', () => {
  const input = {lock, demos};
  const before = structuredClone(input);
  const staged = project(input, rows);
  assert.deepEqual(input, before);
  const expected = structuredClone(input);
  for (const name of packages) expected.lock.packages['node_modules/' + name] = rows[name];
  for (const path of Object.keys(demos)) {
    expected.demos[path].dependencies.agentfootprint = profile.agentfootprint.version;
    expected.lock.packages[path].dependencies.agentfootprint = profile.agentfootprint.version;
  }
  assert.deepEqual(staged, expected);
});

test('refuse an unreviewed package, a stale workspace, a public demo and a second reader', () => {
  for (const mutate of [
    x => { x.rows.agentfootprint.version = '22.0.0-rc.0'; },
    x => { x.rows.foottrace.integrity = 'wrong'; },
    x => { x.lock.packages['demos/live-desk'].dependencies.agentfootprint = '*'; },
    x => { x.demos['demos/onboarding-wizard'].private = false; },
    x => { x.lock.packages['node_modules/agentfootprint/node_modules/foottrace'] = x.rows.foottrace; },
  ]) {
    const item = structuredClone({lock, demos, rows});
    mutate(item);
    assert.throws(() => project(item, item.rows), assert.AssertionError);
  }
});

test('registry package, URL, registry integrity and actual bytes must match the independent pin', () => {
  const bytes = Buffer.from('fixture archive');
  const name = 'agentfootprint';
  const version = profile[name].version;
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  const pin = {version,integrity};
  const metadata = {name,version,dist:{integrity,tarball:rows[name].resolved}};
  verifyRegistry(name,pin,metadata,bytes);
  for (const mutate of [
    x => { x.name = 'foottrace'; }, x => { x.version = '22.0.0'; },
    x => { x.dist.tarball += '.other'; }, x => { x.dist.integrity = 'wrong'; },
  ]) {
    const changed = structuredClone(metadata); mutate(changed);
    assert.throws(() => verifyRegistry(name,pin,changed,bytes), assert.AssertionError);
  }
  assert.throws(() => verifyRegistry(name,pin,metadata,Buffer.from('different archive')), assert.AssertionError);
});
