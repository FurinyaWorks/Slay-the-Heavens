import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareCoverage, mergeCoverage, reportCoverage } from '../../scripts/check-lua-coverage.mjs';
import { sha256 } from '../../scripts/evidence-files.mjs';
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

function visit(context, fixtures, { mutate, changeHook, impersonate } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sth-coverage-test-'));
  context.after(() => rmSync(root, { force: true, recursive: true }));
  const directory = join(root, 'output');
  mkdirSync(directory);
  mkdirSync(join(root, 'src/lua'), { recursive: true });
  symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'junction');
  for (const [file, text] of Object.entries(sources)) {
    writeFileSync(join(root, file), mutate && file === main ? text.replace('return 10', 'return 11') : text);
  }
  writeFileSync(join(directory, 'plan.json'), JSON.stringify({ fengari: version,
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

test('CRAP trends require the same tools and complete test paths', () => {
  const baseline = { status: 'measured', tools: { collector: 'v1' }, suite: { files: { first: 'old' } },
    identity: { testTree: 'legacy', revision: 'base', lintConfig: 'pin', runner: 'same' }, modules: [
      { file: main, functions: [{ id: 'outer', name: 'outer', crap: 45 }] }
    ] };
  const current = { ...baseline, suite: { files: { first: 'new' }, generatedLua: { lua: 'new bytes' } }, modules: [
    { file: main, functions: [{ id: 'outer', name: 'outer', crap: 20 }] }
  ] };
  const trend = compareCoverage(current, baseline);
  assert.equal(trend.status, 'comparable');
  assert.deepEqual(trend.changedFixtureBytes, ['first']);
  assert.equal(trend.leftAbove30[0].delta, -25);
  assert.equal(trend.changedGeneratedLua, true);
  assert.equal(compareCoverage({ ...current, identity: { ...current.identity, runner: 'other' } }, baseline).status, 'unknown');
  assert.equal(compareCoverage({ ...current, status: 'unknown' }, baseline).status, 'unknown');
  assert.equal(compareCoverage({ ...current, tools: { collector: 'v2' } }, baseline).status, 'unknown');
  assert.equal(compareCoverage({ ...current, suite: { files: { second: 'new' } } }, baseline).status, 'unknown');
});
