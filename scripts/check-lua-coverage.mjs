import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { timings } from './ci-shards.mjs';
import { runStatic } from './check-lua-static.mjs';
import { sha256 } from './evidence-files.mjs';
import { discoverLuaFixtures } from './lua-fixtures.mjs';
import { discoverSources, measureSources } from './lua-quality-metrics.mjs';
import { runLuaWorkers } from './lua-workers.mjs';

const require = createRequire(import.meta.url);
const { lua, lauxlib, to_luastring } = require('fengari');
const { OpCodesI } = require('fengari/src/lopcodes.js');
const hook = fileURLToPath(new URL('./lua-coverage-hook.cjs', import.meta.url));
const sourceHash = file => sha256(readFileSync(file));
const reportFile = 'build/lua-coverage.json';
const collectorHash = () => sha256(['check-lua-coverage.mjs', 'lua-coverage-hook.cjs',
  'lua-fixtures.mjs', 'lua-quality-metrics.mjs', 'check-lua-static.mjs']
  .map(file => sourceHash(new URL(file, import.meta.url))).join(':'));

function executablePrototypes(file, source) {
  const state = lauxlib.luaL_newstate();
  const bytes = Buffer.from(source);
  if (lauxlib.luaL_loadbuffer(state, bytes, bytes.length, to_luastring('@' + file)) !== lua.LUA_OK) {
    throw new Error(lua.lua_tojsstring(state, -1));
  }
  const rows = [];
  function visit(proto, key, parent) {
    const debug = new Set(proto.lineinfo);
    // An implicit RETURN after the last source instruction has no source
    // statement. EXTRAARG belongs to the preceding VM instruction.
    const executable = new Set(proto.lineinfo.filter((line, pc) =>
      line > 0 && pc < proto.code.length - 1 && proto.code[pc].opcode !== OpCodesI.OP_EXTRAARG));
    rows.push({ key, parent, line: proto.linedefined, endLine: proto.lastlinedefined, executable, debug });
    proto.p.forEach((child, index) => visit(child, `${key}.${index}`, key));
  }
  visit(lua.lua_topointer(state, -1).p, '0', null);
  return rows;
}

function attributeFunctions(functions, prototypes) {
  const keys = new Map([['$', '0']]);
  const counts = new Map();
  for (const fn of functions) {
    const position = fn.id.slice(0, fn.id.lastIndexOf('/')) + `:${fn.line}:${fn.endLine}`;
    counts.set(position, (counts.get(position) ?? 0) + 1);
  }
  for (const fn of functions.filter(fn => fn.kind === 'function')) {
    const owner = fn.id.slice(0, fn.id.lastIndexOf('/'));
    const parent = keys.get(owner);
    const matching = prototypes.filter(p => p.parent === parent && p.line === fn.line && p.endLine === fn.endLine);
    if (counts.get(`${owner}:${fn.line}:${fn.endLine}`) === 1 && parent !== undefined && matching.length === 1) {
      keys.set(fn.id, matching[0].key);
    }
  }
  return keys;
}

export function mergeCoverage(traces, fixtures, expectedVersion, testStatus) {
  const expected = new Set(fixtures);
  const seen = new Set();
  const points = new Map();
  const unknown = new Set();
  const errors = new Set();
  if (testStatus !== 0) errors.add('The requested fixture suite did not pass');
  for (const record of traces) {
    if (!expected.has(record?.fixture) || record.version !== expectedVersion || !record.hits
      || !Array.isArray(record.unknown) || !Array.isArray(record.errors)) {
      errors.add('Coverage trace fixture or Fengari version did not match the plan');
      continue;
    }
    seen.add(record.fixture);
    record.errors.forEach(error => errors.add(error));
    record.unknown.forEach(file => unknown.add(file));
    for (const [file, functions] of Object.entries(record.hits)) {
      if (!points.has(file)) points.set(file, new Map());
      const destination = points.get(file);
      for (const [key, lines] of Object.entries(functions)) {
        if (!destination.has(key)) destination.set(key, new Set());
        for (const line of lines) destination.get(key).add(line);
      }
    }
  }
  const missing = fixtures.filter(file => !seen.has(file));
  if (missing.length) errors.add('The requested fixture suite did not produce all coverage traces');
  return { points, unknown, errors: [...errors], missing };
}

const union = sets => new Set(sets.flatMap(set => [...set]));
function lineCounts(executable, lines, state, reason = null) {
  const hits = [...executable].filter(line => lines?.has(line)).sort((a,b) => a-b);
  return { state, reason, executableLines: executable.size, hitLines: hits,
    coverage: state === 'unknown' ? null : hits.length / executable.size };
}

export function reportCoverage(sources, measurements, { points, unknown, errors }) {
  const byFile = new Map(measurements.modules.map(row => [row.file, row]));
  return Object.entries(sources).map(([file, source]) => {
    const functions = byFile.get(file)?.functions ?? [];
    const trace = points.get(file);
    const fileState = errors.length || unknown.has(file) ? 'unknown' : trace ? 'loaded' : 'unloaded';
    const reason = errors.length ? 'incomplete-fixture-suite' : unknown.has(file) ? 'unverified-source' : null;
    try {
      const prototypes = executablePrototypes(file, source);
      const keys = attributeFunctions(functions, prototypes);
      const byKey = new Map(prototypes.map(row => [row.key, row]));
      if (trace && [...trace].some(([key, hits]) => !byKey.has(key)
        || [...hits].some(line => !byKey.get(key).debug.has(line)))) throw Error('Coverage trace did not match compiled Lua');
      const rows = functions.filter(fn => fn.kind === 'function').map(fn => {
        const prototype = byKey.get(keys.get(fn.id));
        const executable = prototype?.executable ?? new Set();
        const coverage = lineCounts(executable, trace?.get(prototype?.key),
          !executable.size ? 'unknown' : fileState,
          !prototype ? 'ambiguous-ast-location' : !executable.size ? 'no-executable-lines' : reason);
        return { ...fn, ...coverage, crap: coverage.coverage === null ? null
          : fn.complexity ** 2 * (1 - coverage.coverage) ** 3 + fn.complexity };
      });
      const executable = union(prototypes.map(p => p.executable));
      const hits = union(prototypes.map(p => new Set([...p.executable].filter(line => trace?.get(p.key)?.has(line)))));
      return { file, sha256: sha256(source), ...lineCounts(executable, hits,
        executable.size ? fileState : 'unknown', executable.size ? reason : 'no-executable-lines'), functions: rows };
    } catch (error) {
      const failure = lineCounts(new Set(), null, 'unknown', error.message);
      return { file, sha256: sha256(source), ...failure, functions: functions.filter(fn => fn.kind === 'function')
        .map(fn => ({ ...fn, ...failure, crap: null })) };
    }
  });
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', timeout: 10000 }).trim();
function checkoutIdentity() {
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'src', 'tests', 'scripts',
    'config', 'data', 'package.json', 'package-lock.json', '.luacheckrc')) {
    throw new Error('Commit source, tests and runtime inputs before measuring coverage');
  }
  return {
    revision: git('rev-parse', 'HEAD'),
    testTree: git('rev-parse', 'HEAD:tests'),
    runtimeTree: git('rev-parse', 'HEAD:scripts'),
    runner: sourceHash('scripts/test-lua.mjs'),
    lock: sourceHash('package-lock.json'),
    lintConfig: sourceHash('.luacheckrc')
  };
}

function buildIdentity(directory) {
  return Object.fromEntries(readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory()).map(entry => {
      const file = join(entry.parentPath, entry.name);
      return [file.replaceAll('\\', '/'), sourceHash(file)];
    }).sort(([a],[b]) => a.localeCompare(b, 'en')));
}

export function compareCoverage(current, before) {
  if (current.status !== 'measured' || before.status !== 'measured') {
    return { status: 'unknown', reason: 'Both coverage runs must finish with complete fixture traces' };
  }
  const paths = Object.keys(current.suite.files);
  if (JSON.stringify(Object.keys(before.suite.files)) !== JSON.stringify(paths)
    || JSON.stringify(current.tools) !== JSON.stringify(before.tools)
    || current.identity.lintConfig !== before.identity.lintConfig || current.identity.runner !== before.identity.runner) {
    return { status: 'unknown', reason: 'Fixture paths, runner or measurement tools differ' };
  }
  const ranks = report => report.modules.flatMap(m => m.functions.map(fn => ({
    file: m.file, id: fn.id, name: fn.name, crap: fn.crap
  })));
  const key = fn => JSON.stringify([fn.file, fn.id]);
  const old = new Map(ranks(before).map(fn => [key(fn), fn.crap]));
  const changed = ranks(current).filter(fn => fn.crap !== null && old.has(key(fn)) && old.get(key(fn)) !== null)
    .map(fn => ({ ...fn, before: old.get(key(fn)), delta: fn.crap - old.get(key(fn)) }));
  return { status: 'comparable', revision: before.identity.revision,
    changedFixtureBytes: paths.filter(file => current.suite.files[file] !== before.suite.files[file]),
    changedTestTree: current.identity.testTree !== before.identity.testTree,
    changedRuntimeTree: current.identity.runtimeTree !== before.identity.runtimeTree,
    changedLock: current.identity.lock !== before.identity.lock,
    changedGeneratedLua: JSON.stringify(current.suite.generatedLua) !== JSON.stringify(before.suite.generatedLua),
    before: before.distribution, after: current.distribution, matchedFunctions: changed.length,
    enteredAbove30: changed.filter(fn => fn.before <= 30 && fn.crap > 30),
    leftAbove30: changed.filter(fn => fn.before > 30 && fn.crap <= 30),
    largestIncreases: changed.filter(fn => fn.delta > 0).sort((a,b) => b.delta - a.delta).slice(0, 10) };
}

async function main(args) {
  const options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const [option, value] = [args[i], args[i + 1]];
    if (!['--suite', '--against'].includes(option) || !value || options.has(option)) {
      throw new Error('Usage: node scripts/check-lua-coverage.mjs [--suite fixture-list.txt] [--against previous-report.json]');
    }
    options.set(option, value);
  }
  const identity = checkoutIdentity();
  const sources = discoverSources();
  const discovered = discoverLuaFixtures();
  const fixtures = options.has('--suite') ? readFileSync(options.get('--suite'), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean).sort() : discovered;
  if (!fixtures.length || new Set(fixtures).size !== fixtures.length || fixtures.some(f => !discovered.includes(f))) {
    throw new Error('The coverage suite must list distinct current raw Lua fixtures');
  }
  const build = buildIdentity('build/lua');
  const staticResult = runStatic(['--max-cyclomatic-complexity', '0', '--only', '561']);
  const measurements = measureSources(sources, staticResult.diagnostics);
  const version = require('fengari/package.json').version;
  const tools = { fengari: version, cli: require('fengari-node-cli/package.json').version,
    luacheck: staticResult.tool.version, luacheckSha256: staticResult.tool.sha256,
    luaparse: require('luaparse/package.json').version, node: process.version,
    collector: collectorHash() };
  const before = options.has('--against') ? JSON.parse(readFileSync(options.get('--against'), 'utf8')) : null;
  const directory = mkdtempSync(join(tmpdir(), 'sth-lua-coverage-'));
  const started = Date.now();
  const durations = new Map();
  try {
    writeFileSync(join(directory, 'plan.json'), JSON.stringify({ fengari: version,
      sources: Object.fromEntries(Object.entries(sources).map(([file, text]) => [file, sha256(text)])) }));
    process.env.STH_COVERAGE_ROOT = realpathSync(process.cwd());
    process.env.STH_COVERAGE_DIR = directory;
    process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --require=${JSON.stringify(hook.replaceAll('\\', '/'))}`.trim();
    const testStatus = await runLuaWorkers(fixtures, { cli: resolve('scripts/test-lua.mjs'), weights: timings.lua,
      onOutput(stdout, stderr) {
        const observation = /(?:^|\n)Lua fixture (.+): ([0-9]+) ms\r?\n$/.exec(stdout);
        if (observation) durations.set(observation[1], Number(observation[2]));
        if (stderr) process.stderr.write(stdout + stderr);
      }
    });
    const traceFiles = readdirSync(directory).filter(file => file !== 'plan.json').sort();
    const traces = [], traceErrors = [];
    for (const file of traceFiles) {
      try { traces.push(JSON.parse(readFileSync(join(directory, file), 'utf8'))); }
      catch { traceErrors.push(`Cannot read coverage trace ${file}`); }
    }
    const result = mergeCoverage(traces, fixtures, version, testStatus);
    result.errors.push(...traceErrors);
    try {
      if (JSON.stringify(identity) !== JSON.stringify(checkoutIdentity())
        || JSON.stringify(build) !== JSON.stringify(buildIdentity('build/lua')) || tools.collector !== collectorHash()) {
        throw new Error('Coverage inputs changed during execution');
      }
    } catch (error) { result.errors.push(error.message); }
    if (measurements.errors.length) result.errors.push('Complexity measurements were incomplete');
    const modules = reportCoverage(sources, measurements, result);
    const functions = modules.flatMap(m => m.functions.map(f => ({ file: m.file, ...f })));
    const ranked = functions.filter(f => f.crap !== null).sort((a,b) => b.crap - a.crap);
    const report = { mode: 'report-only', identity, tools, suite: { kind: 'raw-lua-fixtures',
      selection: options.has('--suite') ? 'explicit' : 'all-raw',
      files: Object.fromEntries(fixtures.map(file => [file, sourceHash(file)])), generatedLua: build,
      durationMs: Object.fromEntries(fixtures.map(file => [file, durations.get(file) ?? null])) },
    status: result.errors.length ? 'unknown' : 'measured', errors: [...result.errors, ...measurements.errors],
    missing: result.missing, processes: traceFiles.length, elapsedMs: Date.now() - started,
    distribution: { unknown: functions.length - ranked.length, above30: ranked.filter(f => f.crap > 30).length,
      atMost30: ranked.filter(f => f.crap <= 30).length },
    unloaded: modules.filter(m => m.state === 'unloaded').map(m => m.file),
    hotspots: ranked.slice(0, 30), modules };
    if (before) report.trend = compareCoverage(report, before);
    mkdirSync('build', { recursive: true });
    writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
    console.log(`${report.status}: ${fixtures.length - result.missing.length}/${fixtures.length} Lua fixtures, ${report.distribution.above30} functions above CRAP 30, ${report.distribution.unknown} unknown; ${reportFile}`);
    for (const row of report.hotspots.slice(0, 10)) {
      console.log(`${row.file}:${row.line} ${row.name} CC=${row.complexity} coverage=${(100 * row.coverage).toFixed(1)}% CRAP=${row.crap.toFixed(2)}`);
    }
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await main(process.argv.slice(2)); }
  catch (error) {
    let revision = null;
    try { revision = git('rev-parse', 'HEAD'); } catch {}
    mkdirSync('build', { recursive: true });
    writeFileSync(reportFile, JSON.stringify({ mode: 'report-only', status: 'unknown',
      identity: { revision }, errors: [error.message] }, null, 2) + '\n');
    console.error(error.message);
    process.exitCode = 1;
  }
}
