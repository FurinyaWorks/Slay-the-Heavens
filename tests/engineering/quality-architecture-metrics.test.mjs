import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { analyzeSources } from '../../scripts/check-architecture.mjs';
import { qualitySnapshot } from '../../scripts/check-engineering-quality.mjs';
import { architectureSources } from '../../scripts/lua-quality-metrics.mjs';
import { collectArchitectureMetrics, compareTrackedDirectories, summarizeDependencies, summarizeDirectories } from '../../scripts/quality-architecture-metrics.mjs';

function graphInputs(sources, layers) {
  const { byModule, sourcePaths } = architectureSources(sources);
  const architecture = analyzeSources(byModule, { layers }, { generated: '' }, sourcePaths);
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
    assert.equal(delta.changed.at(-1).before, null);
    assert.deepEqual(compareTrackedDirectories(head, head).changed, []);
    assert.equal(compareTrackedDirectories('0'.repeat(40), head).status, 'unknown');
    if (process.platform === 'linux') {
      for (const file of ['ci-fast.mjs', 'quality-architecture-metrics.mjs']) {
        write(`scripts/${file}`, readFileSync(new URL(`../../scripts/${file}`, import.meta.url)));
      }
      write('scripts/ci-media-lfs.mjs', 'export function prepareMediaAssets() {}');
      write('scripts/ci-reviewed-lfs.mjs', 'export function prepareReviewedAssets() {}\n'
        + 'export function prepareRuntimePreviews() {}\nexport function needsRuntimePreviews() { return false; }');
      write('ci-impact.json', JSON.stringify({ mode: 'fast', sha: head, base: revision, js: [], lua: [] }));
      execFileSync(process.execPath, ['scripts/ci-fast.mjs'], {
        cwd: root, env: { ...process.env, GITHUB_SHA: head, GITHUB_STEP_SUMMARY: join(root, 'summary.md') },
      });
      const summary = readFileSync(join(root, 'summary.md'), 'utf8');
      assert.match(summary, /Fast 工程测量/);
      assert.match(summary, /tests\/lua\/session/);
      assert.match(summary, new RegExp(revision));
      assert.match(summary, new RegExp(head));
    }
  } finally {
    process.chdir(oldCwd);
    rmSync(root, { recursive: true, force: true });
  }
});
