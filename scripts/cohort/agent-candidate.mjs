// The compatibility job owns a disposable Git export. Stable admission and
// every normal source check continue to consume the committed workspace lock.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = path => JSON.parse(readFileSync(path));
const profile = read(new URL('./agent-candidate.json', import.meta.url));
const registry = 'https://registry.npmjs.org/';
const archive = (name, version) => registry + name + '/-/' + name + '-' + version + '.tgz';
const hosts = ['demos/live-desk', 'demos/onboarding-wizard'];
const names = ['agentfootprint', 'foottrace'];

export function verifyRegistry(name, pin, metadata, bytes) {
  assert.equal(metadata.name, name);
  assert.equal(metadata.version, pin.version);
  assert.equal(metadata.dist.tarball, archive(name, pin.version));
  assert.equal(metadata.dist.integrity, pin.integrity, name + ' registry integrity changed');
  assert.equal('sha512-' + createHash('sha512').update(bytes).digest('base64'), pin.integrity,
    name + ' archive differs from the approved digest');
}

export function packageRow(name, metadata, bytes) {
  const pin = profile[name];
  verifyRegistry(name, pin, metadata, bytes);
  const pkg = JSON.parse(execFileSync('tar', ['-xzOf', '-', 'package/package.json'], { input: bytes }));
  assert.equal(pkg.name, name);
  assert.equal(pkg.version, pin.version);
  const row = { version: pkg.version, resolved: metadata.dist.tarball, integrity: pin.integrity };
  for (const field of ['license', 'dependencies', 'bin', 'engines', 'peerDependencies', 'peerDependenciesMeta']) {
    if (Object.hasOwn(pkg, field)) row[field] = pkg[field];
  }
  return row;
}

export function project(source, rows) {
  const { lock, demos } = structuredClone(source);
  assert.equal(lock.lockfileVersion, 3);
  assert.deepEqual(lock.packages[''].workspaces, hosts);
  for (const name of [...names, 'footprintjs']) {
    const key = 'node_modules/' + name;
    assert.deepEqual(Object.keys(lock.packages).filter(path =>
      path === key || path.endsWith('/' + key) || lock.packages[path].name === name), [key]);
  }
  for (const name of names) {
    const row = rows[name];
    assert.equal(row.version, profile[name].version);
    assert.equal(row.integrity, profile[name].integrity);
    assert.equal(row.resolved, archive(name, row.version));
    lock.packages['node_modules/' + name] = row;
  }
  for (const path of hosts) {
    assert.equal(demos[path].private, true);
    const deps = lock.packages[path].dependencies;
    assert.deepEqual(deps, demos[path].dependencies);
    deps.agentfootprint = demos[path].dependencies.agentfootprint = profile.agentfootprint.version;
  }
  return { lock, demos };
}

async function download(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
  assert.equal(response.status, 200, url);
  return response;
}

async function run() {
  const temp = mkdtempSync(join(tmpdir(), 'hci-agent-'));
  try {
    const source = execFileSync('git', ['archive', 'HEAD'], { maxBuffer: 64 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-', '-C', temp], { input: source });
    const rows = {};
    for (const name of names) {
      const { version } = profile[name];
      const metadata = await (await download(registry + name + '/' + version)).json();
      const bytes = Buffer.from(await (await download(archive(name, version))).arrayBuffer());
      rows[name] = packageRow(name, metadata, bytes);
      console.log(JSON.stringify({ name, version, bytes: bytes.length, integrity: rows[name].integrity }));
    }
    const demos = Object.fromEntries(hosts.map(path => [path, read(join(temp, path, 'package.json'))]));
    const next = project({ demos, lock: read(join(temp, 'package-lock.json')) }, rows);
    const edited = { 'package-lock.json': next.lock };
    for (const path of hosts) edited[path + '/package.json'] = next.demos[path];
    for (const [file, data] of Object.entries(edited)) writeFileSync(join(temp, file), JSON.stringify(data, null, 2) + '\n');

    const exec = (program, ...args) => execFileSync(program, args, { cwd: temp, stdio: 'inherit' });
    exec('npm', 'ci', '--ignore-scripts', '--strict-peer-deps', '--no-audit', '--no-fund');
    exec('npm', 'run', 'build');
    exec(process.execPath, 'scripts/cohort/identity.mjs', '--workspaces', '.');
    exec('npm', 'ls', ...names, 'footprintjs', '--all');
    for (const path of hosts) exec('npm', 'run', 'verify', '--workspace', path);
    for (const [file, data] of Object.entries(edited)) assert.deepEqual(read(join(temp, file)), data);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();
