import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { timings } from './ci-shards.mjs';
import { runStatic } from './check-lua-static.mjs';
import { sha256 } from './evidence-files.mjs';
import { reuseEngineeringComplexity } from './lua-coverage-engineering.mjs';
import { coverageShardPlan, readCoverageShards } from './lua-coverage-shards.mjs';
import { discoverLuaFixtures } from './lua-fixtures.mjs';
import { discoverSources, measureSources } from './lua-quality-metrics.mjs';
import { runLuaWorkers } from './lua-workers.mjs';

const require = createRequire(import.meta.url);
const { lua, lauxlib, to_luastring } = require('fengari');
const { OpCodesI } = require('fengari/src/lopcodes.js');
const hook = fileURLToPath(new URL('./lua-coverage-hook.cjs', import.meta.url));
const sourceHash = file => sha256(readFileSync(file));
const textHash = file => sha256(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
const reportFile = 'build/lua-coverage.json';
const collectorHash = () => sha256(['check-lua-coverage.mjs', 'lua-coverage-hook.cjs',
  'lua-coverage-shards.mjs', 'lua-coverage-engineering.mjs', 'engineering-quality-evidence.mjs',
  'lua-fixtures.mjs', 'lua-quality-metrics.mjs', 'check-lua-static.mjs']
  .map(file => textHash(new URL(file, import.meta.url))).join(':'));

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

const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], { encoding: 'utf8', timeout: 10000 }).trim();
export function checkoutIdentity() {
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'src', 'tests', 'scripts',
    'config', 'data', 'package.json', 'package-lock.json', '.luacheckrc')) {
    throw new Error('Commit source, tests and runtime inputs before measuring coverage');
  }
  return {
    revision: git('rev-parse', 'HEAD'),
    testTree: git('rev-parse', 'HEAD:tests'),
    runtimeTree: git('rev-parse', 'HEAD:scripts'),
    runner: textHash('scripts/test-lua.mjs'),
    lock: textHash('package-lock.json'),
    lintConfig: textHash('.luacheckrc')
  };
}

function buildIdentity(directory) {
  return Object.fromEntries(readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory()).map(entry => {
      const file = join(entry.parentPath, entry.name);
      return [file.replaceAll('\\', '/'), sourceHash(file)];
    }).sort(([a],[b]) => a.localeCompare(b, 'en')));
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sha256Digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const gitObjectId = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const hashManifest = value => record(value) && Object.values(value).every(sha256Digest);
const nonempty = value => typeof value === 'string' && value.length > 0;

function hasTrendInputs(report) {
  const { identity, tools, suite, shards, distribution } = report;
  if (!record(identity) || !['revision', 'testTree', 'runtimeTree'].every(field => gitObjectId(identity[field]))
    || !['runner', 'lock', 'lintConfig'].every(field => sha256Digest(identity[field]))
    || !record(tools) || !['node', 'fengari', 'cli', 'luaparse', 'luacheck'].every(field => nonempty(tools[field]))
    || !sha256Digest(tools.collector) || !sha256Digest(tools.luacheckSha256)
    || !record(suite) || suite.kind !== 'raw-lua-fixtures' || !hashManifest(suite.files) || !Object.keys(suite.files).length
    || !hashManifest(suite.generatedLua) || !record(distribution)
    || !Array.isArray(report.errors) || report.errors.length || !Array.isArray(report.missing) || report.missing.length
    || !['unknown', 'above30', 'atMost30'].every(field => Number.isSafeInteger(distribution[field]) && distribution[field] >= 0)) {
    return false;
  }
  if (shards === undefined) return true;
  const producer = shards?.producer;
  return Number.isSafeInteger(shards?.count) && shards.count > 0 && [1, 2].includes(shards.workers)
    && sha256Digest(shards.plan) && nonempty(producer?.platform) && nonempty(producer?.arch)
    && sha256Digest(producer.mapLayout) && isDeepStrictEqual(producer.generatedLua, suite.generatedLua);
}

function trendRanks(report) {
  if (!Array.isArray(report.modules) || !report.modules.length) return null;
  const ranks = new Map(), files = new Set();
  const counts = { unknown: 0, above30: 0, atMost30: 0 };
  for (const module of report.modules) {
    if (!nonempty(module?.file) || files.has(module.file) || !Array.isArray(module.functions)) return null;
    files.add(module.file);
    for (const fn of module.functions) {
      if (!nonempty(fn?.id) || typeof fn.name !== 'string'
        || (fn.crap !== null && (!Number.isFinite(fn.crap) || fn.crap < 1))) return null;
      const key = JSON.stringify([module.file, fn.id]);
      if (ranks.has(key)) return null;
      ranks.set(key, { file: module.file, id: fn.id, name: fn.name, crap: fn.crap });
      const band = fn.crap === null ? 'unknown' : fn.crap > 30 ? 'above30' : 'atMost30';
      counts[band]++;
    }
  }
  return Object.entries(counts).every(([band, count]) => report.distribution[band] === count) ? ranks : null;
}

export function compareCoverage(current, before) {
  const snapshots = { revision: before?.identity?.revision ?? null,
    before: before?.distribution ?? null, after: current?.distribution ?? null };
  if (![current, before].every(report => record(report) && report.mode === 'report-only'
    && ['measured', 'unknown'].includes(report.status))) {
    return { ...snapshots, status: 'unknown', reason: 'Coverage report is missing valid comparison inputs' };
  }
  if (current?.status !== 'measured' || before?.status !== 'measured') {
    return { ...snapshots, status: 'unknown', reason: 'Both coverage runs must finish with complete fixture traces' };
  }
  if (!hasTrendInputs(current) || !hasTrendInputs(before)) {
    return { ...snapshots, status: 'unknown', reason: 'Coverage report is missing valid comparison inputs' };
  }
  const currentFiles = current.suite.files, previousFiles = before.suite.files;
  const paths = [...new Set([...Object.keys(currentFiles), ...Object.keys(previousFiles)])].sort();
  const changedFixturePaths = paths.filter(file => Object.hasOwn(currentFiles, file) !== Object.hasOwn(previousFiles, file));
  const changedFixtureBytes = paths.filter(file => Object.hasOwn(currentFiles, file) && Object.hasOwn(previousFiles, file)
    && currentFiles[file] !== previousFiles[file]);
  // A variant and source inventory identify a particular run and revision.
  const shardInputs = shards => shards && { count: shards.count, workers: shards.workers, plan: shards.plan, producer: shards.producer };
  const changes = {
    changedTools: !isDeepStrictEqual(current.tools, before.tools),
    changedTestTree: current.identity.testTree !== before.identity.testTree,
    changedRuntimeTree: current.identity.runtimeTree !== before.identity.runtimeTree,
    changedRunner: current.identity.runner !== before.identity.runner,
    changedLintConfig: current.identity.lintConfig !== before.identity.lintConfig,
    changedLock: current.identity.lock !== before.identity.lock,
    changedGeneratedLua: !isDeepStrictEqual(current.suite.generatedLua, before.suite.generatedLua),
    changedShards: !isDeepStrictEqual(shardInputs(current.shards), shardInputs(before.shards)),
  };
  const detail = { ...snapshots, changedFixturePaths, changedFixtureBytes, ...changes };
  if (changedFixturePaths.length || changedFixtureBytes.length || Object.values(changes).some(Boolean)) {
    return { ...detail, status: 'unknown', reason: 'Coverage fixture, tool, test or runtime inputs differ' };
  }
  const old = trendRanks(before), next = trendRanks(current);
  if (!old || !next) return { ...detail, status: 'unknown', reason: 'Coverage report contains invalid function rows or inconsistent totals' };
  const changed = [];
  for (const [key, fn] of next) {
    const previous = old.get(key);
    if (previous && previous.crap !== null && fn.crap !== null) {
      changed.push({ ...fn, before: previous.crap, delta: fn.crap - previous.crap });
    }
  }
  return { ...detail, status: 'comparable', matchedFunctions: changed.length,
    enteredAbove30: changed.filter(fn => fn.before <= 30 && fn.crap > 30),
    leftAbove30: changed.filter(fn => fn.before > 30 && fn.crap <= 30),
    largestIncreases: changed.filter(fn => fn.delta > 0).sort((a,b) => b.delta - a.delta).slice(0, 10) };
}

export function compareCoverageAgainst(current, baselineFile) {
  let baseline;
  try { baseline = JSON.parse(readFileSync(baselineFile, 'utf8')); }
  catch (error) {
    return { status: 'unknown', reason: `Cannot read baseline coverage report: ${error.message}`, after: current.distribution };
  }
  return compareCoverage(current, baseline);
}

function coverageContext(sources) {
  const normalizedSources = Object.keys(sources).sort().map(file =>
    [file, sha256(sources[file].replaceAll('\r\n', '\n'))]);
  return { identity: checkoutIdentity(), sources: sha256(JSON.stringify(normalizedSources)), tools: {
    fengari: require('fengari/package.json').version, cli: require('fengari-node-cli/package.json').version,
    luaparse: require('luaparse/package.json').version, node: process.version,
    collector: collectorHash()
  } };
}

function coverageProducer(sharded) {
  return { platform: process.platform, arch: process.arch, generatedLua: buildIdentity('build/lua'),
    ...(sharded ? { mapLayout: sourceHash('build/map-ui.json') } : {}) };
}

export function coverageDiagnostics(stderr) {
  return stderr.split(/\r?\n/).filter(line => /^Coverage (?:hook|trace) unavailable: /.test(line));
}

async function runFixtureCoverage(fixtures, context, sources, { workers = 2, echo = false } = {}) {
  const traces = [], errors = [], durations = {};
  const environment = {};
  let directory;
  if (context) {
    try {
      directory = mkdtempSync(join(tmpdir(), 'sth-lua-coverage-'));
      writeFileSync(join(directory, 'plan.json'), JSON.stringify({ fengari: context.tools.fengari,
        sources: Object.fromEntries(Object.entries(sources).map(([file, text]) => [file, sha256(text)])) }));
      Object.assign(environment, { STH_COVERAGE_ROOT: realpathSync(process.cwd()), STH_COVERAGE_DIR: directory,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --require=${JSON.stringify(hook.replaceAll('\\', '/'))}`.trim() });
    } catch (error) { errors.push(error.message); }
  }
  const previous = Object.fromEntries(Object.keys(environment).map(key => [key, process.env[key]]));
  Object.assign(process.env, environment);
  try {
    const testStatus = await runLuaWorkers(fixtures, { cli: resolve('scripts/test-lua.mjs'), workers, weights: timings.lua,
      onOutput(stdout, stderr) {
        const observation = /(?:^|\n)Lua fixture (.+): ([0-9]+) ms\r?\n$/.exec(stdout);
        if (observation) durations[observation[1]] = Number(observation[2]);
        if (echo || stderr) process.stdout.write(stdout);
        if (stderr) {
          errors.push(...coverageDiagnostics(stderr));
          process.stderr.write(stderr);
        }
      }
    });
    if (directory) {
      try {
        for (const file of readdirSync(directory).filter(file => file !== 'plan.json').sort()) {
          traces.push(JSON.parse(readFileSync(join(directory, file), 'utf8')));
        }
      } catch (error) { errors.push(`Cannot read coverage traces: ${error.message}`); }
    }
    return { testStatus, traces, errors, durations };
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    try { if (directory) rmSync(directory, { force: true, recursive: true }); }
    catch (error) { errors.push(error.message); }
  }
}

function verifyContext(context, producer, sharded, errors) {
  try {
    if (JSON.stringify(context) !== JSON.stringify(coverageContext(discoverSources()))
      || (producer && JSON.stringify(producer) !== JSON.stringify(coverageProducer(sharded)))) {
      throw new Error('Coverage inputs changed during execution');
    }
  } catch (error) { errors.push(error.message); }
}

async function captureCoverageShard(plan, index, variant) {
  const fixtures = plan.shards[index - 1];
  const errors = [];
  let context, producer, sources, hashes;
  try {
    sources = discoverSources();
    hashes = Object.fromEntries(fixtures.map(file => [file, textHash(file)]));
    producer = coverageProducer(true);
    context = coverageContext(sources);
  } catch (error) { errors.push(error.message); }
  const capture = await runFixtureCoverage(fixtures, context, sources, { workers: plan.workers, echo: true });
  errors.push(...capture.errors);
  if (context) verifyContext(context, producer, true, errors);
  const directory = 'build/lua-coverage-shards';
  const output = join(directory, `shard-${index}-of-${plan.count}.json`);
  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(output, JSON.stringify({ ...capture, errors, index, count: plan.count,
      workers: plan.workers, variant, plan: plan.digest, fixtures: hashes, context, producer }) + '\n');
    console.log(`Lua coverage shard ${index}/${plan.count}: ${capture.traces.length} VM traces; ${output}`);
  } catch (error) { console.error(`Coverage artifact unavailable: ${error.message}`); }
  process.exitCode = capture.testStatus;
}

function coverageOptions(args) {
  const options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const [option, value] = [args[i], args[i + 1]];
    if (!['--suite', '--against', '--capture-shard', '--merge-shards', '--shards', '--workers', '--variant',
      '--engineering-report', '--engineering-report-sha256'].includes(option)
      || !value || value.startsWith('--') || options.has(option)) {
      throw new Error('See the coverage command options in docs/ENGINEERING_QUALITY.md');
    }
    options.set(option, value);
  }
  const capture = options.get('--capture-shard'), merge = options.get('--merge-shards');
  const variant = options.get('--variant'), workers = options.get('--workers');
  const shards = options.get('--shards');
  const sharded = Boolean(capture || merge);
  const evidence = options.get('--engineering-report');
  const evidenceHash = options.get('--engineering-report-sha256');
  if ((evidence || evidenceHash) && (!merge || !evidence || !/^[a-f0-9]{64}$/.test(evidenceHash ?? ''))) {
    throw new Error('Reducer report reuse needs an engineering report and its verified SHA-256');
  }
  if (sharded ? (capture && merge) || (capture && shards) || (merge && !shards)
    || options.has('--against') || !/^[12]$/.test(workers ?? '') || !variant?.trim() : variant || workers || shards) {
    throw new Error('Sharded coverage needs a variant, worker count and exactly one capture or merge operation');
  }
  const match = capture ? /^([1-9]\d*)\/([1-9]\d*)$/.exec(capture) : null;
  if ((capture && (!match || Number(match[1]) > Number(match[2]))) || (merge && !/^[1-9]\d*$/.test(shards))) {
    throw new Error('Expected --capture-shard i/n or --merge-shards directory --shards n');
  }
  return { options, index: match ? Number(match[1]) : null, count: Number(match?.[2] ?? shards),
    workers: Number(workers), variant, merge, sharded, evidence, evidenceHash };
}

async function main(args) {
  const { options, index, count, workers, variant, merge, sharded, evidence, evidenceHash } = coverageOptions(args);
  const discovered = discoverLuaFixtures();
  const fixtures = options.has('--suite') ? readFileSync(options.get('--suite'), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean).sort() : discovered;
  if (!fixtures.length || new Set(fixtures).size !== fixtures.length || fixtures.some(f => !discovered.includes(f))) {
    throw new Error('The coverage suite must list distinct current raw Lua fixtures');
  }
  const plan = sharded ? await coverageShardPlan(fixtures, count, workers) : null;
  if (index !== null) return captureCoverageShard(plan, index, variant);
  const sources = discoverSources();
  const context = coverageContext(sources);
  const producer = merge ? null : coverageProducer(false);
  const { identity, tools } = context;
  const fixtureHashes = Object.fromEntries(fixtures.map(file => [file, (sharded ? textHash : sourceHash)(file)]));
  const started = Date.now();
  const observed = merge ? readCoverageShards(merge, plan, { context, variant, fixtureHashes })
    : await runFixtureCoverage(fixtures, context, sources);
  const result = mergeCoverage(observed.traces, fixtures, tools.fengari, observed.testStatus);
  result.errors.push(...observed.errors);
  if ([...result.points.keys(), ...result.unknown].some(file => !Object.hasOwn(sources, file))) {
    result.errors.push('Coverage traces contain foreign production source paths');
  }
  const complexityStarted = Date.now();
  let measurements, tool, reportStatus, reportErrorCount;
  if (evidence) {
    ({ measurements, tool, reportStatus, reportErrorCount } = reuseEngineeringComplexity(evidence, evidenceHash,
      { sources, context, producer: observed.producer }));
  } else {
    const staticResult = runStatic(['--max-cyclomatic-complexity', '0', '--only', '561']);
    tool = staticResult.tool;
    measurements = measureSources(sources, staticResult.diagnostics);
  }
  const complexityMs = Date.now() - complexityStarted;
  verifyContext(context, producer, sharded, result.errors);
  if (measurements.errors.length) result.errors.push('Complexity measurements were incomplete');
  const modules = reportCoverage(sources, measurements, result);
  const functions = modules.flatMap(m => m.functions.map(f => ({ file: m.file, ...f })));
  const ranked = functions.filter(f => f.crap !== null).sort((a,b) => b.crap - a.crap);
  const report = { mode: 'report-only', identity, tools: { ...tools,
    luacheck: tool.version, luacheckSha256: tool.sha256 },
    complexityEvidence: evidence ? { origin: 'engineering-report', sha256: evidenceHash, reportStatus,
      reportErrorCount, elapsedMs: complexityMs }
      : { origin: 'local-luacheck', elapsedMs: complexityMs },
    ...(merge ? { shards: { count, workers, variant, plan: plan.digest, sourceInventory: context.sources, producer: observed.producer } } : {}),
    suite: { kind: 'raw-lua-fixtures', selection: options.has('--suite') ? 'explicit' : 'all-raw',
      files: fixtureHashes, generatedLua: (producer ?? observed.producer)?.generatedLua ?? {},
      durationMs: Object.fromEntries(fixtures.map(file => [file, observed.durations[file] ?? null])) },
    status: result.errors.length ? 'unknown' : 'measured', errors: [...result.errors, ...measurements.errors],
    missing: result.missing, processes: observed.traces.length, elapsedMs: Date.now() - started,
    distribution: { unknown: functions.length - ranked.length, above30: ranked.filter(f => f.crap > 30).length,
      atMost30: ranked.filter(f => f.crap <= 30).length },
    unloaded: modules.filter(m => m.state === 'unloaded').map(m => m.file),
    hotspots: ranked.slice(0, 30), modules };
  if (options.has('--against')) report.trend = compareCoverageAgainst(report, options.get('--against'));
  mkdirSync('build', { recursive: true });
  writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
  console.log(`${report.status}: ${fixtures.length - result.missing.length}/${fixtures.length} Lua fixtures, ${report.distribution.above30} functions above CRAP 30, ${report.distribution.unknown} unknown; ${reportFile}`);
  for (const row of report.hotspots.slice(0, 10)) {
    console.log(`${row.file}:${row.line} ${row.name} CC=${row.complexity} coverage=${(100 * row.coverage).toFixed(1)}% CRAP=${row.crap.toFixed(2)}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  try { await main(args); }
  catch (error) {
    let revision = null;
    try { revision = git('rev-parse', 'HEAD'); } catch {}
    mkdirSync('build', { recursive: true });
    writeFileSync(reportFile, JSON.stringify({ mode: 'report-only', status: 'unknown',
      identity: { revision }, errors: [error.message] }, null, 2) + '\n');
    console.error(error.message);
    process.exitCode = args.includes('--merge-shards') ? 0 : 1;
  }
}
