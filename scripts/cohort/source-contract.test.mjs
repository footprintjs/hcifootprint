import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import semver from 'semver';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

test('the host supplies one engine from any supported stable line and HCI develops against that same contract', () => {
  assert.equal(pkg.dependencies.footprintjs, undefined, 'HCI must not install a private engine');
  assert.equal(pkg.peerDependencies.footprintjs, '^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0');
  assert.notEqual(pkg.peerDependenciesMeta?.footprintjs?.optional, true);
  assert.equal(pkg.devDependencies.footprintjs, pkg.peerDependencies.footprintjs);
  for (const version of ['11.0.0', '12.0.0', '13.0.0', '14.0.0-rc.0', '15.0.0-rc.0', '15.0.0-rc.1', '15.0.1-rc.0', '16.0.0-rc.0', '17.0.0-rc.0', '18.0.0']) {
    assert.equal(semver.satisfies(version, pkg.peerDependencies.footprintjs), false, version);
  }
  for (const version of ['14.0.0', '14.1.0', '14.11.0', '15.0.0', '15.0.1', '16.0.0', '17.0.0']) {
    assert.equal(semver.satisfies(version, pkg.peerDependencies.footprintjs), true, version);
  }
});

test('the record writer supports three stable lines and excludes unqualified releases', () => {
  const range = pkg.dependencies.foottrace;
  assert.equal(range, '^2.1.0 || ^3.3.1 || ^4.0.0');
  for (const version of ['1.11.1', '2.1.0-rc.0', '3.0.0', '3.3.0', '3.3.1-rc.0', '4.0.0-rc.0', '5.0.0']) {
    assert.equal(semver.satisfies(version, range), false, version);
  }
  for (const version of ['2.1.0', '2.3.2', '3.3.1', '3.5.0', '4.0.0', '4.2.0']) {
    assert.equal(semver.satisfies(version, range), true, version);
  }
});
