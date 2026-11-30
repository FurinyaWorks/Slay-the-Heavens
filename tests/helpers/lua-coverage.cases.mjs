import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkoutIdentity, compareCoverage, compareCoverageAgainst, coverageDiagnostics, mergeCoverage, reportCoverage } from '../../scripts/check-lua-coverage.mjs';
import { sha256 } from '../../scripts/evidence-files.mjs';
import { qualityContract } from '../../scripts/check-engineering-quality.mjs';
import { reuseEngineeringComplexity } from '../../scripts/lua-coverage-engineering.mjs';
import { readCoverageShards } from '../../scripts/lua-coverage-shards.mjs';
import { measureSources } from '../../scripts/lua-quality-metrics.mjs';

const require = createRequire(import.meta.url);
const version = require('fengari/package.json').version;
const cli = require.resolve('fengari-node-cli/src/lua-cli.js');
const hook = fileURLToPath(new URL('../../scripts/lua-coverage-hook.cjs', import.meta.url));
// Advisory Quick defers the runner diagnostics; hosted Fast can select them.
const hookControlOptions = { skip: process.env.GITHUB_JOB === 'fast' };
const main = 'src/lua/example.lua';
const unloaded = 'src/lua/unloaded.lua';
const ambiguous = 'src/lua/ambiguous.lua';
const source = [
  'local M = {}',
  'function M.outer(flag)',
  '  local function inner(value)',
  '    if value == 0 then',
  '      return 10',
  '    end',
  '    return 20',
  '  end',
  '  if flag then',
  '    return inner(flag == true and 0 or 1)',
  '  end',
  '  return 20',
  'end',
  'return M',
  ''
].join('\n');
const sources = {
  [main]: source,
  [unloaded]: 'return function() return 0 end\n',
  [ambiguous]: 'local a = function() return 1 end; local b = function() return 2 end\nreturn a,b\n'
};
const chunk = file => diagnostic(file, 1, 1, 'main chunk', 1);
function diagnostic(file, line, column, name, complexity) {
  return { file, line, column, code: 'W561', message: `cyclomatic complexity of ${name} is too high (${complexity} > 0)` };
}
const metrics = measureSources(sources, [
  ...Object.keys(sources).map(chunk),
  diagnostic(main, 2, 1, "function 'M.outer'", 4),
  diagnostic(main, 3, 9, "function 'inner'", 2),
  diagnostic(unloaded, 1, 8, 'function', 1),
  diagnostic(ambiguous, 1, 11, 'function', 1),
  diagnostic(ambiguous, 1, 46, 'function', 1)
]);

function visit(context, fixtures, { mutate, changeHook, impersonate, unsupportedVm, diagnostics } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sth-coverage-test-'));
  context.after(() => rmSync(root, { force: true, recursive: true }));
  const directory = join(root, 'output');
  mkdirSync(directory);
  mkdirSync(join(root, 'src/lua'), { recursive: true });
  symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'junction');
  for (const [file, text] of Object.entries(sources)) {
    writeFileSync(join(root, file), mutate && file === main ? text.replace('return 10', 'return 11') : text);
  }
  writeFileSync(join(directory, 'plan.json'), JSON.stringify({ fengari: unsupportedVm ? 'unknown' : version,
    sources: Object.fromEntries(Object.entries(sources).map(([file, text]) => [file, sha256(text)])) }));
  for (const [fixture, argument] of Object.entries(fixtures)) {
    const load = impersonate ? `assert(load("return 10", "@${main}"))()`
      : `dofile("${main}").outer(${argument})`;
    const program = `${changeHook ? 'debug.sethook(function() end, "l");' : ''}
      local ok, value = coroutine.resume(coroutine.create(function() return ${load} end))
      assert(ok); print(value)`;
    const result = spawnSync(process.execPath, ['--require', hook, cli, '-e', program], { cwd: root,
      env: { ...process.env, STH_COVERAGE_ROOT: root, STH_COVERAGE_DIR: directory, STH_COVERAGE_FIXTURE: fixture },
      encoding: 'utf8', timeout: 10000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    if (diagnostics) diagnostics.push(...coverageDiagnostics(result.stderr));
    assert.match(result.stdout, /^(10|11|20)\r?\n$/);
  }
  return readdirSync(directory).filter(file => file !== 'plan.json')
    .map(file => JSON.parse(readFileSync(join(directory, file), 'utf8')));
}

test('merges real Fengari coroutine hits from two processes and attributes nested functions', hookControlOptions, context => {
  assert.deepEqual(metrics.errors, []);
  const traces = visit(context, { first: 'true', second: '1' });
  const first = reportCoverage(sources, metrics, mergeCoverage(traces.filter(t => t.fixture === 'first'), ['first'], version, 0));
  const merged = mergeCoverage(traces, ['first', 'second'], version, 0);
  assert.deepEqual(merged.errors, []);
  const [loaded, idle, sameLine] = reportCoverage(sources, metrics, merged);
  const [outer, inner] = loaded.functions;
  assert.equal(loaded.state, 'loaded');
  assert.ok(outer.hitLines.includes(10));
  assert.ok(!outer.hitLines.includes(5) && !outer.hitLines.includes(7));
  assert.deepEqual(inner.hitLines, [4, 5, 7]);
  assert.ok(inner.coverage > first[0].functions[1].coverage);
  assert.equal(inner.crap, 2);
  assert.equal(idle.state, 'unloaded');
  assert.equal(idle.functions[0].coverage, 0);
  assert.equal(idle.functions[0].crap, 2);
  assert.ok(sameLine.functions.every(fn => fn.state === 'unknown' && fn.crap === null));
});

test('missing fixture trace or failing suite invalidates coverage and unloaded conclusions', hookControlOptions, context => {
  const traces = visit(context, { first: 'true' });
  for (const [fixtures, status] of [[['first', 'missing'], 0], [['first'], 1]]) {
    const merged = mergeCoverage(traces, fixtures, version, status);
    assert.ok(merged.errors.length);
    for (const row of reportCoverage(sources, metrics, merged)) {
      assert.equal(row.state, 'unknown');
      assert.ok(row.functions.every(fn => fn.coverage === null && fn.crap === null));
    }
  }
});

test('changed source, spoofed chunk names and hook replacement fail closed', hookControlOptions, context => {
  for (const control of [{ mutate: true }, { impersonate: true }, { changeHook: true }]) {
    const traces = visit(context, { first: 'true' }, control);
    const [row] = reportCoverage(sources, metrics, mergeCoverage(traces, ['first'], version, 0));
    assert.equal(row.state, 'unknown');
    assert.ok(row.functions.every(fn => fn.coverage === null));
  }
});

test('CRAP trends pair only complete reports with identical measurement inputs', t => {
  const baseline = { mode: 'report-only', status: 'measured',
    errors: [], missing: [],
    tools: { collector: sha256('collector'), node: 'v24', fengari: '0.1.5', cli: '0.1.0', luaparse: '0.3.1',
      luacheck: '1.2.0', luacheckSha256: sha256('luacheck') },
    suite: { kind: 'raw-lua-fixtures', files: { first: sha256('first'), second: sha256('second') }, generatedLua: {} },
    identity: { revision: 'a'.repeat(40), testTree: 'b'.repeat(40), runtimeTree: 'c'.repeat(40),
      runner: sha256('runner'), lock: sha256('lock'), lintConfig: sha256('lint') },
    distribution: { above30: 1, atMost30: 0, unknown: 0 }, modules: [
      { file: main, functions: [{ id: 'outer', name: 'outer', crap: 45 }] }
    ] };
  const current = structuredClone(baseline);
  current.identity.revision = 'd'.repeat(40);
  current.suite.files = { second: baseline.suite.files.second, first: baseline.suite.files.first };
  current.distribution = { above30: 0, atMost30: 1, unknown: 0 };
  current.modules[0].functions[0].crap = 20;
  const trend = compareCoverage(current, baseline);
  assert.equal(trend.status, 'comparable');
  assert.equal(trend.leftAbove30[0].delta, -25);
  for (const [change, key, expected = true] of [
    [r => { r.suite.files.first = sha256('new fixture'); }, 'changedFixtureBytes', ['first']],
    [r => { delete r.suite.files.first; }, 'changedFixturePaths', ['first']],
    [r => { r.suite.generatedLua.lua = sha256('new output'); }, 'changedGeneratedLua'],
    [r => { r.tools.collector = sha256('new collector'); }, 'changedTools'],
    [r => { r.identity.testTree = 'e'.repeat(40); }, 'changedTestTree'],
    [r => { r.identity.runtimeTree = 'e'.repeat(40); }, 'changedRuntimeTree'],
    [r => { r.identity.lock = sha256('new lock'); }, 'changedLock'],
    [r => { r.identity.runner = sha256('new runner'); }, 'changedRunner'],
    [r => { r.identity.lintConfig = sha256('new rules'); }, 'changedLintConfig'],
  ]) {
    const drifted = structuredClone(current);
    change(drifted);
    const blocked = compareCoverage(drifted, baseline);
    assert.equal(blocked.status, 'unknown');
    assert.deepEqual(blocked[key], expected);
    assert.equal(blocked.leftAbove30, undefined);
    assert.equal(blocked.matchedFunctions, undefined);
    assert.deepEqual([blocked.before, blocked.after], [baseline.distribution, current.distribution]);
  }

  const shards = { count: 1, workers: 1, plan: sha256('shard plan'), variant: 'before',
    sourceInventory: sha256('original sources'), producer: {
      platform: 'linux', arch: 'x64', mapLayout: sha256('map'), generatedLua: {},
    } };
  const shardedBaseline = { ...baseline, shards };
  const shardedCurrent = { ...current, shards: { ...shards, variant: 'after', sourceInventory: sha256('current sources') } };
  assert.equal(compareCoverage(shardedCurrent, shardedBaseline).status, 'comparable');
  assert.equal(compareCoverage(current, shardedBaseline).changedShards, true);
  for (const change of [
    r => { r.shards.producer.mapLayout = sha256('new map'); },
    r => { r.shards.producer.platform = 'win32'; },
    r => { r.shards.workers = 2; },
  ]) {
    const drifted = structuredClone(shardedCurrent);
    change(drifted);
    const blocked = compareCoverage(drifted, shardedBaseline);
    assert.equal(blocked.status, 'unknown');
    assert.equal(blocked.changedShards, true);
    assert.equal(blocked.leftAbove30, undefined);
  }

  for (const malformed of [null, { ...baseline, status: 'unknown' }, { ...baseline, identity: null },
    { ...baseline, suite: null }, { ...baseline, modules: null }, { ...baseline, distribution: null },
    { ...baseline, errors: ['failed capture'] }, { ...baseline, missing: ['first'] },
    { ...baseline, errors: undefined }, { ...baseline, missing: undefined },
    { ...baseline, modules: [{ file: main, functions: [] }] },
    { ...baseline, distribution: { unknown: 1, above30: 0, atMost30: 0 } }]) {
    assert.equal(compareCoverage(current, malformed).status, 'unknown');
  }
  const additionalModule = structuredClone(baseline);
  additionalModule.modules.push({ file: unloaded, functions: [{ id: 'idle', name: 'idle', crap: 1 }] });
  additionalModule.distribution.atMost30++;
  assert.equal(compareCoverage(current, additionalModule).status, 'comparable');
  additionalModule.modules.pop();
  assert.equal(compareCoverage(current, additionalModule).status, 'unknown');
  for (const crap of [undefined, '45', Infinity, NaN, -1]) {
    const malformed = structuredClone(baseline);
    malformed.modules[0].functions[0].crap = crap;
    const blocked = compareCoverage(current, malformed);
    assert.equal(blocked.status, 'unknown');
    assert.equal(blocked.leftAbove30, undefined);
  }

  const directory = mkdtempSync(join(tmpdir(), 'sth-coverage-baseline-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  const file = join(directory, 'baseline.json');
  const snapshot = structuredClone(current);
  assert.equal(compareCoverageAgainst(current, file).status, 'unknown');
  for (const bytes of ['{', 'null', JSON.stringify(baseline).replace('"crap":45', '"crap":1e999')]) {
    writeFileSync(file, bytes);
    assert.equal(compareCoverageAgainst(current, file).status, 'unknown');
  }
  writeFileSync(file, JSON.stringify(baseline));
  assert.equal(compareCoverageAgainst(current, file).status, 'comparable');
  assert.deepEqual(current, snapshot);
});

test('coverage checkout identity ignores Git replacement objects', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sth-coverage-git-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
    { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '--object-format=sha1');
  for (const folder of ['scripts', 'tests']) mkdirSync(join(directory, folder));
  for (const path of ['scripts/test-lua.mjs', 'tests/fixture.lua', 'package-lock.json', '.luacheckrc']) {
    writeFileSync(join(directory, path), 'original\n');
  }
  git('add', '.');
  git('commit', '-qm', 'original');
  const original = git('rev-parse', 'HEAD'), testTree = git('rev-parse', 'HEAD:tests'), runtimeTree = git('rev-parse', 'HEAD:scripts');
  writeFileSync(join(directory, 'tests/fixture.lua'), 'replacement\n');
  writeFileSync(join(directory, 'scripts/test-lua.mjs'), 'replacement\n');
  git('commit', '-qam', 'replacement');
  const replacement = git('rev-parse', 'HEAD');
  git('checkout', '--detach', original);
  git('replace', original, replacement);

  const cwd = process.cwd();
  try {
    process.chdir(directory);
    const identity = checkoutIdentity();
    assert.deepEqual([identity.revision, identity.testTree, identity.runtimeTree], [original, testTree, runtimeTree]);
    git('read-tree', '--reset', '-u', replacement);
    assert.equal(git('status', '--porcelain'), '');
    assert.throws(checkoutIdentity, /Commit source, tests and runtime inputs/);
  } finally {
    process.chdir(cwd);
  }
});

test('a missing second VM trace stays unknown and preserves both real test exits', hookControlOptions, context => {
  const diagnostics = [];
  const traces = visit(context, { first: 'true' }, { diagnostics });
  const missing = visit(context, { first: '1' }, { unsupportedVm: true, diagnostics });
  assert.deepEqual(missing, []);
  assert.match(diagnostics.join(), /Coverage hook unavailable: Fengari coverage version mismatch/);
  const merged = mergeCoverage(traces, ['first'], version, 0);
  assert.deepEqual(merged.missing, []);
  merged.errors.push(...diagnostics);
  assert.ok(reportCoverage(sources, metrics, merged).every(module => module.state === 'unknown'));
});

test('shard artifacts require exact fixture partition, producer, checkout and variant', hookControlOptions, context => {
  const traces = visit(context, { first: 'true', second: '1' });
  const directory = mkdtempSync(join(tmpdir(), 'sth-shard-artifacts-'));
  context.after(() => rmSync(directory, { force: true, recursive: true }));
  const fixtureHashes = { first: sha256('a'), second: sha256('b') };
  const plan = { count: 2, workers: 2, shards: [['first'], ['second']], digest: sha256('exact plan') };
  const checkout = { identity: { revision: 'revision' }, sources: sha256('exact source inventory'),
    tools: { fengari: version, collector: 'tool' } };
  const variant = 'windows-run-attempt';
  const producer = { platform: 'win32', arch: 'x64', mapLayout: sha256('map'),
    generatedLua: { 'build/lua/runtime.lua': sha256('generated') } };
  const shard = (index, file) => ({
    index, count: 2, workers: 2, variant, plan: plan.digest, context: checkout, producer,
    fixtures: { [file]: fixtureHashes[file] }, testStatus: 0, errors: [],
    traces: traces.filter(trace => trace.fixture === file), durations: { [file]: 10 }
  });
  const save = (name, value) => writeFileSync(join(directory, name), JSON.stringify(value));
  const merge = () => readCoverageShards(directory, plan, { context: checkout, variant, fixtureHashes });
  const first = shard(1, 'first'), second = shard(2, 'second');
  save('first.json', first);
  assert.match(merge().errors.join(), /Missing coverage shard 2/);
  save('second.json', second);
  const result = merge();
  assert.deepEqual(result.errors, []);
  assert.equal(result.traces.length, 2);
  assert.deepEqual(result.producer, producer);
  save('duplicate.json', second);
  assert.match(merge().errors.join(), /Duplicate coverage shard 2/);
  rmSync(join(directory, 'duplicate.json'));
  for (const [changed, reason] of [
    [{ variant: 'other-attempt' }, /different inputs/],
    [{ plan: 'foreign' }, /different inputs/],
    [{ workers: 1 }, /different inputs/],
    [{ context: { identity: { revision: 'foreign' } } }, /different inputs/],
    [{ context: { ...checkout, sources: sha256('different source inventory') } }, /different inputs/],
    [{ fixtures: { second: sha256('different fixture') } }, /different inputs/],
    [{ producer: { ...producer, mapLayout: sha256('different map') } }, /different producing host/],
    [{ producer: { ...producer, platform: 'linux' } }, /different producing host/],
    [{ testStatus: 1 }, /did not complete tests/],
    [{ errors: ['failed hook'] }, /did not complete tests/],
    [{ traces: first.traces }, /missing or misplaced fixture traces/]
  ]) {
    save('second.json', { ...second, ...changed });
    assert.match(merge().errors.join(), reason);
  }
});

test('authenticated engineering rows must match the exact producer, inputs and live Lua AST', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sth-engineering-coverage-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  const file = join(directory, 'engineering-quality.json');
  const revision = 'a'.repeat(40);
  const context = { identity: { revision }, tools: { luaparse: '0.3.1' } };
  const producer = { platform: 'win32', arch: 'x64' };
  const pins = JSON.parse(readFileSync('config/lua-tools.json', 'utf8'));
  const detectorInputs = ['.luacheckrc', 'config/lua-tools.json', 'scripts/check-lua-static.mjs',
    'scripts/lua-quality-metrics.mjs', 'scripts/check-engineering-quality.mjs',
    'scripts/check-engineering.mjs', 'package.json', 'package-lock.json'];
  const rows = metrics.modules.reduce((sum, module) => sum + module.functions.length, 0);
  const clean = {
    revision, schemaVersion: 1, mode: 'report-only', status: 'reported', errors: [],
    tools: { parser: 'luaparse@0.3.1', luacheck: { asset: pins.win32.asset, sha256: pins.win32.sha256, version: pins.version } },
    inputs: Object.fromEntries(detectorInputs.map(path => [path, sha256(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))])),
    snapshot: { schemaVersion: 1, mode: 'report-only', contract: qualityContract, modules: metrics.modules },
    coverage: { modules: metrics.modules.length, measurements: rows, expectedMeasurements: rows,
      functions: rows - metrics.modules.length }
  };
  function save(report) {
    const bytes = JSON.stringify(report);
    writeFileSync(file, bytes);
    return sha256(bytes);
  }
  const exact = save(clean);
  const run = digest => reuseEngineeringComplexity(file, digest, { sources, context, producer });
  const reported = run(exact);
  assert.deepEqual(reported.measurements, metrics);
  assert.equal(reported.reportStatus, 'reported');
  assert.equal(reported.reportErrorCount, 0);
  assert.throws(() => run('0'.repeat(64)), /report SHA-256/);
  const changedComplexity = structuredClone(clean);
  changedComplexity.snapshot.modules[0].functions[1].complexity++;
  save(changedComplexity);
  assert.throws(() => run(exact), /report SHA-256/);
  for (const [tamper, problem] of [
    [report => { report.revision = 'b'.repeat(40); }, /report checkout/],
    [report => { report.status = 'failed'; }, /report checkout/],
    [report => { report.tools.luacheck.sha256 = pins.linux.sha256; }, /pinned Luacheck/],
    [report => { report.inputs['.luacheckrc'] = 'foreign'; }, /detector input/],
    [report => { report.snapshot.modules.pop(); }, /module inventory/],
    [report => { report.snapshot.modules[0].sha256 = 'foreign'; }, /source or module membership/],
    [report => { report.snapshot.modules[0].functions[1].endLine++; }, /live|AST inventory/],
    [report => { report.snapshot.modules[0].functions[1].id += 'foreign'; }, /AST inventory/],
    [report => { report.coverage.functions++; }, /coverage counts/]
  ]) {
    const report = structuredClone(clean);
    tamper(report);
    assert.throws(() => run(save(report)), problem);
  }

  const policyText = readFileSync('config/engineering-quality-policy.json', 'utf8').replaceAll('\r\n', '\n');
  const policy = JSON.parse(policyText);
  const failed = structuredClone(clean);
  failed.status = 'failed';
  failed.architecture = { errors: [] };
  failed.activePolicy = { sourceRevision: policy.sourceRevision, sha256: sha256(policyText), inputs: policy.inputs };
  for (const input of ['config/luacheck-baseline.json', 'config/architecture.json', 'scripts/check-architecture.mjs']) {
    failed.inputs[input] = sha256(readFileSync(input, 'utf8').replaceAll('\r\n', '\n'));
  }
  const warning = { file: main, line: 2, column: 1, code: 'W431', message: 'shadowing upvalue' };
  const another = { ...warning, line: 3, code: 'W432' };
  failed.snapshot.diagnostics = [warning, warning, another];
  failed.errors = failed.snapshot.diagnostics.map(row => ({ ...row, message: `Existing static gate: ${row.message}` }));
  const reused = run(save(failed));
  assert.deepEqual(reused.measurements, metrics);
  assert.equal(reused.reportStatus, 'failed');
  assert.equal(reused.reportErrorCount, failed.errors.length);

  for (const [tamper, problem] of [
    [report => { report.inputs['config/luacheck-baseline.json'] = 'foreign'; }, /detector input.*luacheck-baseline/],
    [report => { report.activePolicy.sha256 = 'foreign'; }, /active detection policy/],
    [report => { report.architecture.errors.push({ message: 'Architecture invalid' }); }, /architecture errors/],
    ...['W113', 'E011', 'W561', 'W999'].map(code => [report => {
      const invalid = { ...warning, code };
      report.snapshot.diagnostics.push(invalid);
      report.errors.push({ ...invalid, message: `Existing static gate: ${invalid.message}` });
    }, /non-ordinary/]),
    [report => { report.errors.shift(); }, /do not exactly match/],
    [report => { report.errors.reverse(); }, /do not exactly match/],
    [report => { report.errors.push({ message: 'Extra tool or AST error' }); }, /do not exactly match/],
    [report => { report.snapshot.modules[0].functions[1].endLine++; }, /AST inventory/]
  ]) {
    const report = structuredClone(failed);
    tamper(report);
    assert.throws(() => run(save(report)), problem);
  }
});

test('Full collects the original Lua regression once and reuses the native engineering artifact', () => {
  const workflow = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\r\n', '\n');
  const job = name => workflow.match(new RegExp('^  ' + name + ':\\n([\\s\\S]*?)(?=^  [\\w-]+:|$(?![\\s\\S]))', 'm'))?.[1] ?? '';
  const rules = job('rules'), merge = job('presentation');
  assert.match(rules, /STH_FULL_COVERAGE_VARIANT: github-.*github.run_id.*github.run_attempt/);
  assert.equal(rules.match(/node scripts\/test-lua.mjs --shard/g)?.length, 1);
  assert.equal(rules.match(/npm run check:engineering/g)?.length, 1);
  assert.match(rules, /node scripts\/test-lua.mjs --shard[^\n]+\n          if \(\$LASTEXITCODE -ne 0\) \{ exit \$LASTEXITCODE \}/);
  assert.match(rules, /name: lua-coverage-windows-.*github.run_attempt.*matrix.shard/);
  assert.match(merge, /needs: \[impact, rules\][\s\S]+needs.impact.outputs.mode == 'full'/);
  assert.match(merge, /pattern: lua-coverage-windows-.*github.run_attempt/);
  assert.match(merge, /pattern: engineering-quality-windows-.*github.run_attempt/);
  assert.match(merge, /first="\$RUNNER_TEMP\/lua-coverage\/lua-coverage-windows-\$GITHUB_RUN_ID-\$GITHUB_RUN_ATTEMPT-1"/);
  assert.match(merge, /\$first\/engineering-quality-\$GITHUB_RUN_ID-\$GITHUB_RUN_ATTEMPT\.sha256/);
  assert.match(merge, /--merge-shards [^\n]+--shards [^\n]+--workers [^\n]+--variant/);
  assert.match(merge, /--engineering-report [^\n]+--engineering-report-sha256/);
  assert.doesNotMatch(merge, /statuses: write|merge-multiple: true|npm run check:engineering|--capture-shard/);
  assert.doesNotMatch(job('fast'), /STH_FULL_COVERAGE_VARIANT|check-lua-coverage/);
});

test('Full report keeps the requested attempt and scope when producer evidence is missing', async () => {
  const { attachFullCoverageRun } = await import('../../scripts/full-lua-coverage-run.mjs');
  const request = { revision: 'a'.repeat(40), run: '12', attempt: '2', pool: 'windows-2025' };
  const missing = attachFullCoverageRun({ status: 'unknown', identity: { revision: request.revision }, errors: ['missing digest'] }, request);
  assert.equal(missing.status, 'unknown');
  assert.deepEqual(missing.run, { ...request, fixtureScope: 'all-raw', platform: 'win32' });
  assert.equal(missing.trend.status, 'unknown');
  const report = { status: 'measured', identity: { revision: request.revision },
    suite: { selection: 'all-raw' }, shards: { variant: 'github-12-2-windows-2025', producer: { platform: 'win32' } } };
  assert.equal(attachFullCoverageRun(report, request).status, 'measured');
  for (const changes of [{ revision: 'b'.repeat(40) }, { attempt: '1' }, { pool: 'local-special' }]) {
    assert.equal(attachFullCoverageRun(report, { ...request, ...changes }).status, 'unknown');
  }
  assert.equal(attachFullCoverageRun({ ...report, suite: { selection: 'explicit' } }, request).status, 'unknown');
  assert.equal(attachFullCoverageRun({ ...report, shards: { ...report.shards, producer: { platform: 'linux' } } }, request).status, 'unknown');
});
