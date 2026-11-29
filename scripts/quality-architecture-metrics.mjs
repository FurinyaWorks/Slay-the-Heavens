import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const auditRoots = ['src/lua', 'tests', 'tests/lua', 'tests/helpers', 'tests/fixtures', 'scripts'];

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

const git = args => execFileSync('git', args, {
  encoding: 'utf8', windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
});
const blobId = source => createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');

function trackedFiles(revision) {
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('Exact Git commit unavailable');
  return git(['ls-tree', '-r', '-z', '--full-tree', revision, '--', ...auditRoots])
    .split('\0').filter(Boolean).map(row => {
      const match = /^(\d{6}) (?:blob|commit) ([a-f0-9]{40})\t([\s\S]+)$/.exec(row);
      if (!match) throw new Error('Unsupported Git tree entry');
      return { mode: match[1], oid: match[2], file: match[3] };
    });
}

export function compareTrackedDirectories(base, head) {
  const started = performance.now();
  try {
    const inventory = revision => new Map(summarizeDirectories(trackedFiles(revision).map(row => row.file))
      .map(row => [row.path, row]));
    const previous = inventory(base);
    const current = inventory(head);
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

export function collectArchitectureMetrics({ revision, sources, architecturePolicy, architecture, sourcePaths, snapshot }) {
  const graph = summarizeDependencies({ architecture, sourcePaths,
    dependencies: snapshot.dependencies, cycles: snapshot.cycles });
  const report = { graph, directories: null, auditRoots, directoryRevision: null, graphSourceRevision: null };
  try {
    const entries = trackedFiles(revision);
    report.directories = summarizeDirectories(entries.map(row => row.file));
    report.directoryRevision = revision;
    const lua = entries.filter(row => row.file.startsWith('src/lua/') && row.file.endsWith('.lua'));
    const sourcesMatch = lua.length === Object.keys(sources).length && lua.every(({ mode, oid, file }) => {
      const source = sources[file];
      return /^100(?:644|755)$/.test(mode) && typeof source === 'string'
        && (blobId(source) === oid || blobId(source.replaceAll('\r\n', '\n')) === oid);
    });
    const committedPolicy = JSON.parse(git(['show', `${revision}:config/architecture.json`]));
    if (sourcesMatch && isDeepStrictEqual(architecturePolicy, committedPolicy)) report.graphSourceRevision = revision;
    else report.identityIssue = 'Lua source paths, bytes or architecture policy differ from the Git tree';
  } catch (error) {
    report.identityIssue = error.message;
  }
  return report;
}
