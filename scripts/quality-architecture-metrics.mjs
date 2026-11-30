import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from './evidence-files.mjs';

const auditRoots = ['src/lua', 'tests', 'tests/lua', 'tests/helpers', 'tests/fixtures', 'scripts'];
const nativeReportPath = 'build/engineering-quality.json';
const reportPath = 'build/quality-architecture.json';
const baselinePath = 'config/engineering-quality-baseline.json';
const policyPath = 'config/engineering-quality-policy.json';
const detectorPaths = ['.luacheckrc', 'config/lua-tools.json', 'config/architecture.json', 'config/luacheck-baseline.json',
  'scripts/check-architecture.mjs', 'scripts/check-lua-static.mjs', 'scripts/lua-quality-metrics.mjs',
  'scripts/check-engineering-quality.mjs', 'scripts/check-engineering.mjs', 'package.json', 'package-lock.json'];

// Roles verified in docs/plans/2026-11-03-domain-architecture-design.md.
// Keep mixed or unreviewed owners unknown, even if their names share a prefix.
const reviewedDomains = {
  Session: [
    'abyss_run', 'abyss_run_rooms', 'abyss_run_settlement', 'abyss_nodes', 'abyss_nodes_common',
  ],
  Combat: [
    'abyss_combat', 'abyss_card_actions', 'abyss_effects', 'abyss_actor', 'abyss_combat_reactions',
    'abyss_action_queue', 'abyss_events', 'abyss_battle_ui', 'abyss_card_capability', 'abyss_relic_combat_hooks',
  ],
  Exploration: ['abyss_map', 'abyss_map_topology', 'abyss_map_rooms'],
  Catalog: ['abyss_relic_queries'],
  Foundation: ['abyss_copy', 'abyss_numbers', 'abyss_randomxs128'],
};
const domainsByModule = new Map(Object.entries(reviewedDomains)
  .flatMap(([domain, names]) => names.map(name => [name, domain])));

export function summarizeDirectories(files) {
  const directories = new Map();
  for (const file of files) {
    const parts = file.split('/');
    const rootDepth = parts[0] === 'src' ? 2 : 1;
    const parentDepth = parts.length - 1;
    for (let depth = rootDepth; depth <= parentDepth; depth++) {
      const path = parts.slice(0, depth).join('/');
      if (!directories.has(path)) {
        directories.set(path, { path, depth, directFiles: 0, children: new Set(), maxDepthBelow: 0 });
      }
      const row = directories.get(path);
      row.maxDepthBelow = Math.max(row.maxDepthBelow, parentDepth - depth);
      if (depth === parentDepth) row.directFiles++;
      else row.children.add(parts[depth]);
    }
  }
  return [...directories.values()].map(({ children, ...row }) => ({
    ...row, directDirectories: children.size, width: row.directFiles + children.size,
  })).sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

export function summarizeDependencies({ architecture, sourcePaths, dependencies, cycles }) {
  const modules = new Map(architecture.nodes.map(module => [module, {
    module, file: sourcePaths[module], domain: domainsByModule.get(module) ?? null, fanIn: 0, fanOut: 0,
  }]));
  const domains = new Map(Object.keys(reviewedDomains).map(domain => [domain, {
    domain, modules: 0, internalEdges: 0, crossDomainEdges: 0, unknownTargetEdges: 0,
  }]));
  const status = architecture.errors.length ? 'partial' : 'measured';
  let unknownSourceEdges = 0;
  for (const module of modules.values()) {
    if (module.domain) domains.get(module.domain).modules++;
  }
  for (const [from, to] of dependencies) {
    const source = modules.get(from);
    const target = modules.get(to);
    source.fanOut++;
    if (target) target.fanIn++;
    const sourceDomain = domains.get(source.domain);
    if (!sourceDomain) unknownSourceEdges++;
    else if (!target?.domain) sourceDomain.unknownTargetEdges++;
    else if (source.domain === target.domain) sourceDomain.internalEdges++;
    else sourceDomain.crossDomainEdges++;
  }
  return {
    status, uniqueEdges: dependencies.length, unknownSourceEdges,
    modules: [...modules.values()],
    domains: [...domains.values()].map(row => {
      const known = row.internalEdges + row.crossDomainEdges;
      const outgoing = known + row.unknownTargetEdges;
      const knownInternalRatio = known ? row.internalEdges / known : null;
      return { ...row, outgoing, knownInternalRatio,
        internalRatio: status === 'measured' && known === outgoing ? knownInternalRatio : null };
    }),
    cycles: cycles.map(({ members }) => {
      const memberDomains = members.map(module => modules.get(module).domain);
      const knownDomains = [...new Set(memberDomains.filter(Boolean))].sort();
      return { size: members.length, members, knownDomains, unknownMembers: memberDomains.filter(d => !d).length };
    }),
  };
}

const git = args => execFileSync('git', ['--no-replace-objects', ...args], {
  encoding: 'utf8', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
});
const blobId = source => createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const normalize = text => text.replaceAll('\r\n', '\n');
function trackedEntries(revision, paths) {
  return git(['ls-tree', '-r', '-z', '--full-tree', revision, '--', ...paths])
    .split('\0').filter(Boolean).map(row => {
      const match = /^(\d{6}) (?:blob|commit) ([a-f0-9]{40})\t([\s\S]+)$/.exec(row);
      if (!match) throw new Error('Unsupported Git tree entry');
      return { mode: match[1], oid: match[2], file: match[3] };
    });
}

export function compareTrackedDirectories(base, head) {
  const started = performance.now();
  const inventory = (revision, side) => {
    if (!/^[a-f0-9]{40}$/.test(revision ?? '') || git(['cat-file', '-t', revision]).trim() !== 'commit') {
      throw new Error(`Exact ${side} Git commit unavailable`);
    }
    const files = trackedEntries(revision, auditRoots).map(row => row.file);
    return new Map(summarizeDirectories(files).map(row => [row.path, row]));
  };
  try {
    const previous = inventory(base, 'BASE');
    const current = base === head ? previous : inventory(head, 'HEAD');
    const paths = [...new Set([...previous.keys(), ...current.keys()])].sort();
    const changed = paths.flatMap(path => {
      const before = previous.get(path) ?? null;
      const after = current.get(path) ?? null;
      return isDeepStrictEqual(before, after) ? [] : [{ path, before, after }];
    });
    return { status: 'measured', base, head, changed, durationMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { status: 'unknown', base, head, error: error.message, durationMs: Math.round(performance.now() - started) };
  }
}

const matchesBlob = ({ mode, oid }, source) => /^100(?:644|755)$/.test(mode) && typeof source === 'string'
  && (blobId(source) === oid || blobId(normalize(source)) === oid);

export function collectArchitectureMetrics({ revision, sources, architecturePolicy, architecture, sourcePaths, snapshot }) {
  const graph = summarizeDependencies({ architecture, sourcePaths,
    dependencies: snapshot.dependencies, cycles: snapshot.cycles });
  const report = { graph, directories: null, auditRoots, directoryRevision: null, graphSourceRevision: null };
  try {
    if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('Exact Git commit unavailable');
    const entries = trackedEntries(revision, auditRoots);
    report.directories = summarizeDirectories(entries.map(row => row.file));
    report.directoryRevision = revision;
    const lua = entries.filter(row => row.file.startsWith('src/lua/') && row.file.endsWith('.lua'));
    const sourcesMatch = lua.length === Object.keys(sources).length && lua.every(row => matchesBlob(row, sources[row.file]));
    const committedPolicy = JSON.parse(git(['show', `${revision}:config/architecture.json`]));
    if (sourcesMatch && isDeepStrictEqual(architecturePolicy, committedPolicy)) report.graphSourceRevision = revision;
    else report.identityIssue = 'Lua source paths, bytes or architecture policy differ from the Git tree';
  } catch (error) {
    report.identityIssue = error.message;
  }
  return report;
}

async function reportStructure(native, revision, nativeExitCode) {
  const { qualityContract } = await import('./check-engineering-quality.mjs');
  const { matchesEngineeringReport, ordinaryWarningEvidenceIssue } = await import('./engineering-quality-evidence.mjs');
  const { architectureSources, dependencyCycles, discoverSources } = await import('./lua-quality-metrics.mjs');
  const { architecture, snapshot } = native ?? {};
  if (!matchesEngineeringReport(native, revision)
    || (native.status === 'failed' && nativeExitCode === 0) || architecture?.schemaVersion !== 1
    || architecture.parser !== qualityContract.parser || !Array.isArray(architecture.errors) || architecture.errors.length) {
    throw new Error('Native quality report revision, status or measurement contract differs');
  }
  const pinPaths = [...detectorPaths, baselinePath, policyPath];
  const pins = new Map(trackedEntries(revision, pinPaths).map(row => [row.file, row]));
  const inputText = path => {
    if (!pins.has(path) || !lstatSync(path).isFile()) throw new Error(`Native quality input differs from Git: ${path}`);
    const source = readFileSync(path, 'utf8');
    if (!matchesBlob(pins.get(path), source)) {
      throw new Error(`Native quality input differs from Git: ${path}`);
    }
    return normalize(source);
  };
  for (const path of detectorPaths) {
    if (native.inputs?.[path] !== sha256(inputText(path))) throw new Error(`Native quality detector differs: ${path}`);
  }
  const tools = JSON.parse(inputText('config/lua-tools.json'));
  const tool = native.tools?.luacheck;
  if (native.tools?.parser !== qualityContract.parser || tool?.version !== qualityContract.luacheck
    || tool?.sha256 !== tools[process.platform]?.sha256) throw new Error('Native quality tool identities differ');
  const policyText = inputText(policyPath);
  if (native.baselineSha256 !== sha256(inputText(baselinePath)) || native.activePolicy?.sha256 !== sha256(policyText)) {
    throw new Error('Native quality baseline or active policy differs');
  }

  const sources = discoverSources();
  if (native.status === 'failed') {
    const baseline = JSON.parse(inputText('config/luacheck-baseline.json'));
    const issue = ordinaryWarningEvidenceIssue(native, { sources, baseline, policyText });
    if (issue) throw new Error(`Native quality report rejected: ${issue}`);
  }
  const { sourcePaths } = architectureSources(sources);
  const sourceHashes = Object.fromEntries(Object.entries(sourcePaths).map(([name, path]) => [name, sha256(sources[path])]));
  const moduleHashes = Object.fromEntries(Object.entries(sources).map(([path, text]) => [path, sha256(normalize(text))]));
  const nodes = Object.keys(sourcePaths).sort();
  if (!Array.isArray(architecture.nodes) || !isDeepStrictEqual([...architecture.nodes].sort(), nodes)
    || !isDeepStrictEqual(architecture.sourceHashes, sourceHashes) || !Array.isArray(snapshot.modules)
    || snapshot.modules.length !== nodes.length
    || !isDeepStrictEqual(Object.fromEntries(snapshot.modules.map(row => [row.file, row.sha256])), moduleHashes)) {
    throw new Error('Native quality source inventory or contents differ');
  }
  const dependencies = [...new Set(architecture.edges.map(edge => JSON.stringify([edge.from, edge.to])))].sort();
  if (!Array.isArray(snapshot.dependencies)
    || !isDeepStrictEqual(snapshot.dependencies.map(edge => JSON.stringify(edge)).sort(), dependencies)) {
    throw new Error('Native quality dependency snapshot differs');
  }
  if (!isDeepStrictEqual(snapshot.cycles, dependencyCycles(architecture.nodes, architecture.edges))) {
    throw new Error('Native quality SCC snapshot differs from architecture edges');
  }
  const functions = snapshot.modules.reduce((total, row) => total + row.functions.length, 0);
  const { coverage } = native;
  if (coverage?.modules !== nodes.length || coverage.functions !== functions - nodes.length
    || coverage.measurements !== functions || coverage.expectedMeasurements !== functions) {
    throw new Error('Native quality complexity measurements are incomplete');
  }
  const structure = collectArchitectureMetrics({ revision, sources, architecture, sourcePaths, snapshot,
    architecturePolicy: JSON.parse(inputText('config/architecture.json')) });
  if (structure.graphSourceRevision !== revision) throw new Error(structure.identityIssue || 'Git graph identity unavailable');
  return structure;
}

function writeReport(report) {
  mkdirSync('build', { recursive: true });
  const temporary = `${reportPath}.${randomUUID()}`;
  try {
    writeFileSync(temporary, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    renameSync(temporary, reportPath);
  } finally {
    rmSync(temporary, { force: true });
  }
}

async function main(args) {
  if (args[0] === '--directories') {
    if (args.length !== 3) throw new Error('Usage: node scripts/quality-architecture-metrics.mjs --directories <BASE_SHA> <HEAD_SHA>');
    const result = compareTrackedDirectories(args[1], args[2]);
    console.log(JSON.stringify(result));
    return result.status === 'measured' ? 0 : 1;
  }
  if (args.length !== 1 || !/^(?:0|[1-9]\d{0,2})$/.test(args[0]) || Number(args[0]) > 255) {
    throw new Error('Run the native check immediately before reading its report:\n'
      + 'status=0\nnode scripts/check-engineering.mjs || status=$?\n'
      + 'node scripts/quality-architecture-metrics.mjs "$status"');
  }
  const nativeExitCode = Number(args[0]);
  const report = { mode: 'report-only', status: 'unknown', revision: null,
    reporter: { node: process.version, sha256: sha256(readFileSync(new URL(import.meta.url))),
      engineeringEvidenceSha256: sha256(readFileSync(new URL('./engineering-quality-evidence.mjs', import.meta.url))) },
    native: { path: nativeReportPath, callerExitCode: nativeExitCode } };
  try {
    report.revision = git(['rev-parse', 'HEAD']).trim();
    const bytes = readFileSync(nativeReportPath);
    report.native.sha256 = sha256(bytes);
    const native = JSON.parse(bytes);
    Object.assign(report.native, { status: native.status, errors: native.errors, tools: native.tools });
    report.structure = await reportStructure(native, report.revision, nativeExitCode);
    report.complexityMeasurements = native.coverage;
    report.status = nativeExitCode === 0 ? 'reported' : 'failed';
  } catch (error) {
    report.error = error.message;
    console.error(error.message);
  }
  writeReport(report);
  console.log(`Structure ${report.status}, native exit ${nativeExitCode}. See ${reportPath}`);
  return nativeExitCode || (report.status === 'reported' ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
