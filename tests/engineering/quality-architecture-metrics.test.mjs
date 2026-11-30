import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { linkSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { analyzeSources } from '../../scripts/check-architecture.mjs';
import { qualitySnapshot } from '../../scripts/check-engineering-quality.mjs';
import { sha256 } from '../../scripts/evidence-files.mjs';
import { architectureSources } from '../../scripts/lua-quality-metrics.mjs';
import { collectArchitectureMetrics, compareTrackedDirectories, summarizeDependencies, summarizeDirectories } from '../../scripts/quality-architecture-metrics.mjs';

function graphInputs(sources, layers, deferredImports = []) {
  const { byModule, sourcePaths } = architectureSources(sources);
  const architecture = analyzeSources(byModule, { layers, deferredImports }, { generated: '' }, sourcePaths);
  const snapshot = qualitySnapshot({ modules: [] }, architecture, []);
  return { architecture, sourcePaths, snapshot, dependencies: snapshot.dependencies, cycles: snapshot.cycles };
}

test('tracked directory widths count unique direct child entries and nested depth', () => {
  const rows = summarizeDirectories([
    'src/lua/main.lua', 'src/lua/nested/x.lua', 'src/lua/nested/y.lua',
    'tests/a.test.mjs', 'tests/lua/support/fixture.lua', 'tests/lua/case.lua', 'scripts/run.mjs',
  ]);
  assert.deepEqual(rows, [
    { path: 'scripts', depth: 1, directFiles: 1, maxDepthBelow: 0, directDirectories: 0, width: 1 },
    { path: 'src/lua', depth: 2, directFiles: 1, maxDepthBelow: 1, directDirectories: 1, width: 2 },
    { path: 'src/lua/nested', depth: 3, directFiles: 2, maxDepthBelow: 0, directDirectories: 0, width: 2 },
    { path: 'tests', depth: 1, directFiles: 1, maxDepthBelow: 2, directDirectories: 1, width: 2 },
    { path: 'tests/lua', depth: 2, directFiles: 1, maxDepthBelow: 1, directDirectories: 1, width: 2 },
    { path: 'tests/lua/support', depth: 3, directFiles: 1, maxDepthBelow: 0, directDirectories: 0, width: 1 },
  ]);
});

test('the same AST graph retains duplicate call sites in SCCs and counts each module pair once', () => {
  const sources = {
    'src/lua/abyss_actor.lua': 'return require("abyss_combat"), require("abyss_combat"), require("generated")',
    'src/lua/abyss_combat.lua': 'return require("abyss_actor"), require("abyss_run")',
    'src/lua/abyss_run.lua': 'return require("other")',
    'src/lua/other.lua': 'return {}',
  };
  const layers = { abyss_actor: 'core', abyss_combat: 'core', abyss_run: 'core', other: 'core', generated: 'core' };
  const inputs = graphInputs(sources, layers);
  const graph = summarizeDependencies(inputs);
  assert.equal(graph.status, 'partial');
  assert.equal(graph.uniqueEdges, 5);
  assert.equal(inputs.snapshot.cycles[0].edges.length, 3);
  assert.deepEqual(graph.cycles[0], { size: 2, members: ['abyss_actor', 'abyss_combat'], knownDomains: ['Combat'], unknownMembers: 0 });
  assert.deepEqual(graph.modules.map(m => [m.module, m.fanIn, m.fanOut]), [
    ['abyss_actor', 1, 2], ['abyss_combat', 1, 2], ['abyss_run', 1, 1], ['other', 1, 0],
  ]);
  assert.deepEqual(graph.domains.find(d => d.domain === 'Combat'), {
    domain: 'Combat', modules: 2, internalEdges: 2, crossDomainEdges: 1, unknownTargetEdges: 1,
    outgoing: 4, knownInternalRatio: 2 / 3, internalRatio: null,
  });
  assert.equal(graph.domains.find(d => d.domain === 'Session').internalRatio, null);
  assert.equal(graph.domains.find(d => d.domain === 'Catalog').knownInternalRatio, null);
});

test('complete domain ratios require a valid graph and an assigned target for every outgoing edge', () => {
  const layers = { abyss_actor: 'core', abyss_combat: 'core', abyss_run: 'core' };
  const sources = {
    'src/lua/abyss_actor.lua': 'return require("abyss_combat"), require("abyss_run")',
    'src/lua/abyss_combat.lua': 'return {}',
    'src/lua/abyss_run.lua': 'return {}',
  };
  const domain = () => summarizeDependencies(graphInputs(sources, layers));
  assert.equal(domain().status, 'measured');
  assert.equal(domain().domains.find(d => d.domain === 'Combat').internalRatio, 0.5);
  sources['src/lua/abyss_run.lua'] = 'local =';
  assert.equal(domain().status, 'partial');
  assert.equal(domain().domains.find(d => d.domain === 'Combat').internalRatio, null);
});

test('directory data comes from the named tree and modified or extra Lua cannot claim its identity', () => {
  const root = mkdtempSync(join(tmpdir(), 'sth-quality-architecture-'));
  const oldCwd = process.cwd();
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const write = (path, data) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  };
  const sources = { 'src/lua/a.lua': 'return {}\n' };
  const architecturePolicy = { layers: { a: 'core' } };
  try {
    git(['init', '-q', '--object-format=sha1']);
    write('src/lua/a.lua', sources['src/lua/a.lua']);
    write('config/architecture.json', JSON.stringify(architecturePolicy));
    write('tests/lua/a.lua', 'print("ok")\n');
    git(['add', '.']);
    git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'test tree']);
    const revision = git(['rev-parse', 'HEAD']).trim();
    write('tests/lua/untracked.lua', 'print("local")\n');
    process.chdir(root);
    const collect = (lua, policy = architecturePolicy) => collectArchitectureMetrics({
      revision, sources: lua, architecturePolicy: policy, ...graphInputs(lua, policy.layers),
    });
    const exact = collect(sources);
    assert.equal(exact.graphSourceRevision, revision);
    assert.equal(exact.directoryRevision, revision);
    assert.equal(exact.directories.find(row => row.path === 'tests/lua').directFiles, 1);
    assert.equal(collect({ 'src/lua/a.lua': 'return {}\r\n' }).graphSourceRevision, revision);
    for (const changed of [
      collect({ 'src/lua/a.lua': 'return 1\n' }),
      collect({ ...sources, 'src/lua/extra.lua': 'return {}' }),
      collect(sources, { layers: { a: 'ui' } }),
    ]) {
      assert.equal(changed.graphSourceRevision, null);
      assert.equal(changed.directoryRevision, revision);
      assert.match(changed.identityIssue, /differ from the Git tree/);
    }

    const nested = 'tests/lua/session/a.lua';
    mkdirSync(dirname(join(root, nested)), { recursive: true });
    git(['mv', 'tests/lua/a.lua', nested]);
    git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'test move']);
    const head = git(['rev-parse', 'HEAD']).trim();
    const delta = compareTrackedDirectories(revision, head);
    assert.equal(delta.status, 'measured');
    assert.deepEqual(delta.changed.map(({ path }) => path), ['tests', 'tests/lua', 'tests/lua/session']);
    const lua = delta.changed.find(row => row.path === 'tests/lua');
    assert.equal(lua.before.directFiles, 1);
    assert.equal(lua.after.directFiles, 0);
    assert.equal(lua.after.width, 1);
    const created = delta.changed.at(-1);
    assert.equal(created.before, null);
    assert.deepEqual(compareTrackedDirectories(head, revision).changed.at(-1), {
      path: created.path, before: created.after, after: null,
    });
    assert.deepEqual(compareTrackedDirectories(head, head).changed, []);

    git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'tag', '-am', 'directory test tag', 'directory-target', head]);
    const tree = git(['rev-parse', 'HEAD^{tree}']).trim();
    const tag = git(['rev-parse', 'directory-target^{tag}']).trim();
    for (const invalid of ['0'.repeat(40), 'HEAD', head.slice(0, 8), tree, tag]) {
      assert.equal(compareTrackedDirectories(invalid, head).status, 'unknown');
      assert.equal(compareTrackedDirectories(head, invalid).status, 'unknown');
    }

    git(['replace', revision, head]);
    assert.deepEqual(compareTrackedDirectories(revision, head).changed, delta.changed);
    const cli = fileURLToPath(new URL('../../scripts/quality-architecture-metrics.mjs', import.meta.url));
    const compare = (base, next) => spawnSync(process.execPath, [cli, '--directories', base, next], { encoding: 'utf8' });
    const measured = compare(revision, head);
    assert.equal(measured.status, 0, measured.stderr);
    assert.deepEqual(JSON.parse(measured.stdout).changed, delta.changed);
    const unknown = compare(tree, head);
    assert.equal(unknown.status, 1, unknown.stderr);
    assert.equal(JSON.parse(unknown.stdout).status, 'unknown');

    if (process.platform === 'linux') {
      for (const file of ['ci-fast.mjs', 'quality-architecture-metrics.mjs', 'evidence-files.mjs']) {
        write(`scripts/${file}`, readFileSync(new URL(`../../scripts/${file}`, import.meta.url)));
      }
      write('scripts/ci-media-lfs.mjs', 'export function prepareMediaAssets() {}');
      write('scripts/ci-reviewed-lfs.mjs', 'export function prepareReviewedAssets() {}\n'
        + 'export function prepareRuntimePreviews() {}\nexport function needsRuntimePreviews() { return false; }');
      for (const script of ['build-lua-data', 'build-ui', 'map-ui-layout', 'test-lua']) {
        write(`scripts/${script}.mjs`, `console.log(${JSON.stringify(script)}, ...process.argv.slice(2));`);
      }
      write('tests/selected.test.mjs', 'console.log("selected JS");');
      write('tests/lua/a.lua', 'return true;');
      const plan = { mode: 'fast', sha: head, base: revision, js: ['tests/selected.test.mjs'], lua: ['tests/lua/a.lua'],
        estimateByPlatformMs: { linux: 1234, win32: 2345 } };
      const runFast = (plan, summary) => {
        write('ci-impact.json', JSON.stringify(plan));
        const env = { ...process.env, GITHUB_SHA: head, GITHUB_STEP_SUMMARY: join(root, summary) };
        delete env.NODE_TEST_CONTEXT;
        return spawnSync(process.execPath, ['scripts/ci-fast.mjs'], {
          cwd: root, encoding: 'utf8', env,
        });
      };
      write('build/quality-ratchet.json', JSON.stringify({ schemaVersion: 1, base: revision, head,
        changedLua: ['src/lua/a.lua'], status: 'pass', errors: [], sccBefore: [3, 2], sccAfter: [2] }));
      const fast = runFast(plan, 'fast-summary.md');
      assert.equal(fast.status, 0, fast.stderr);
      for (const marker of ['selected JS', 'test-lua tests/lua/a.lua']) {
        assert.equal(fast.stdout.split(marker).length, 2, fast.stdout);
      }
      const summary = readFileSync(join(root, 'fast-summary.md'), 'utf8');
      assert.match(summary, /Fast 工程测量/);
      assert.match(summary, /tests\/lua\/session/);
      assert.match(summary, new RegExp(revision));
      assert.match(summary, new RegExp(head));
      assert.match(summary, /1 JS[^\n]*1 Lua[^\n]*1234[^\n]*2345/);
      assert.match(summary, /CC\/LOC\/SCC[^\n]*pass[^\n]*1 Lua/);
      assert.match(summary, /\[3,2\].*\[2\]/);
      assert.match(summary, /CRAP[^\n]*unknown/);

      const unavailable = runFast({ ...plan, base: '0'.repeat(40), js: [], lua: [], estimateByPlatformMs: undefined }, 'fast-unknown.md');
      assert.equal(unavailable.status, 0, unavailable.stderr);
      const missing = readFileSync(join(root, 'fast-unknown.md'), 'utf8');
      assert.match(missing, /目录测量[^\n]*unknown/);
      assert.match(missing, /CC\/LOC\/SCC[^\n]*unknown/);
      assert.match(missing, /0 JS[^\n]*0 Lua[^\n]*unknown/);
      assert.match(missing, /CRAP[^\n]*unknown/);
      assert.doesNotMatch(missing, /目录统计无变化/);
    }
  } finally {
    process.chdir(oldCwd);
    rmSync(root, { recursive: true, force: true });
  }
});

test('the opt-in report keeps native evidence and its observed failure, and rejects stale inputs', t => {
  const root = mkdtempSync(join(tmpdir(), 'sth-quality-report-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = fileURLToPath(new URL('../../scripts/quality-architecture-metrics.mjs', import.meta.url));
  const read = path => readFileSync(join(root, path), 'utf8');
  const write = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git(['init', '-q', '--object-format=sha1']);
  const path = 'src/lua/abyss_actor.lua', combat = 'src/lua/abyss_combat.lua';
  const layers = { abyss_actor: 'core', abyss_combat: 'core' };
  const deferredImports = [{ from: 'abyss_actor', to: 'abyss_combat' }];
  const sources = {
    [path]: 'return function()\n local combat = require("abyss_combat")\n return combat, require("abyss_combat")\nend\n',
    [combat]: 'return require("abyss_actor")\n',
  };
  for (const [file, source] of Object.entries(sources)) write(file, source);
  const inputs = Object.fromEntries(['.luacheckrc', 'config/lua-tools.json', 'config/architecture.json',
    'config/luacheck-baseline.json', 'scripts/check-architecture.mjs', 'scripts/check-lua-static.mjs',
    'scripts/lua-quality-metrics.mjs', 'scripts/check-engineering-quality.mjs', 'scripts/check-engineering.mjs',
    'package.json', 'package-lock.json'].map(file => {
    const bytes = file === 'config/architecture.json' ? JSON.stringify({ layers, deferredImports }) : readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    write(file, bytes);
    return [file, sha256(bytes)];
  }));
  for (const file of ['config/engineering-quality-baseline.json', 'config/engineering-quality-policy.json']) write(file, '{}\n');
  git(['add', '.']);
  git(['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'quality evidence']);
  const { snapshot, architecture } = graphInputs(sources, layers, deferredImports);
  assert.deepEqual(architecture.errors, []);
  snapshot.modules = [
    { file: path, sha256: sha256(sources[path]), functions: [{ complexity: 1 }, { complexity: 1 }] },
    { file: combat, sha256: sha256(sources[combat]), functions: [{ complexity: 1 }] },
  ];
  const [cycle] = snapshot.cycles;
  assert.deepEqual(cycle.members, ['abyss_actor', 'abyss_combat']);
  assert.deepEqual(cycle.edges.filter(edge => edge.from === 'abyss_actor').map(edge => edge.line), [2, 3]);
  const native = { revision: git(['rev-parse', 'HEAD']), schemaVersion: 1, mode: 'report-only', status: 'reported',
    errors: [], snapshot, architecture, inputs, baselineSha256: sha256('{}\n'), activePolicy: { sha256: sha256('{}\n') },
    coverage: { modules: 2, functions: 1, measurements: 3, expectedMeasurements: 3 },
    tools: { parser: 'luaparse@0.3.1', luacheck: { version: '1.2.0', sha256: JSON.parse(read('config/lua-tools.json'))[process.platform].sha256 } } };
  const nativeFile = 'build/engineering-quality.json', reportFile = 'build/quality-architecture.json';
  write(nativeFile, JSON.stringify(native));
  linkSync(join(root, nativeFile), join(root, reportFile));
  const run = code => spawnSync(process.execPath, [script, code], { cwd: root, encoding: 'utf8' });
  const report = () => JSON.parse(read(reportFile));
  const status = run('17');
  assert.equal(status.status, 17, status.stderr);
  assert.equal(read(nativeFile), JSON.stringify(native));
  assert.equal(report().native.sha256, sha256(read(nativeFile)));
  assert.equal(report().status, 'failed');
  assert.equal(report().native.callerExitCode, 17);
  assert.equal(report().structure.graphSourceRevision, native.revision);
  assert.deepEqual(report().structure.graph.cycles,
    [{ size: 2, members: cycle.members, knownDomains: ['Combat'], unknownMembers: 0 }]);
  assert.equal(run('0').status, 0);
  assert.equal(report().status, 'reported');
  assert.equal(run('bad').status, 1);
  for (const [file, changed, reason] of [
    [path, 'return {unexpected=true}\n', /source inventory/],
    ['.luacheckrc', 'return {}\n', /differs from Git/],
    [nativeFile, JSON.stringify({ ...native, revision: 'a'.repeat(40) }), /revision/],
    ...[[], [{ ...cycle, edges: cycle.edges.slice(1) }],
      [{ ...cycle, edges: [{ ...cycle.edges[0], from: 'abyss_combat', to: 'abyss_actor' }, ...cycle.edges.slice(1)] }],
    ].map(cycles => [nativeFile, JSON.stringify({ ...native, snapshot: { ...snapshot, cycles } }), /SCC snapshot differs/]),
  ]) {
    const original = read(file);
    write(file, changed);
    assert.equal(run('0').status, 1);
    assert.equal(report().status, 'unknown');
    assert.match(report().error, reason);
    assert.equal(report().structure, undefined);
    write(file, original);
  }
});
