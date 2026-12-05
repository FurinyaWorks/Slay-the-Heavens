#!/usr/bin/env node
// Strict Unidirectional Layer DAG & Deferred-Content Checker for Project Reborn.
// Parses all .lua files under reborn/lua/ (and generated content/) with luaparse.
// Enforces:
//   1. Strict layer hierarchy: platform -> ui -> app -> domain -> content
//   2. Zero dependency cycles (DAG)
//   3. Zero dynamic or deferred require() calls inside functions
//   4. Zero forbidden deferred feature identifiers

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const luaparse = require('luaparse');

const ROOT = resolve(import.meta.dirname, '..');

export const LAYERS = ['platform', 'ui', 'app', 'domain', 'content'];
export const LAYER_RANK = Object.freeze({
  platform: 0,
  ui: 1,
  app: 2,
  domain: 3,
  content: 4,
});

export const FORBIDDEN_DEFERRED = [
  'silent',
  'watcher',
  'original_v4',
  'corrupt_heart',
  'act4',
  'scaramouche',
  'raiden',
];

const FORBIDDEN_PATTERNS = FORBIDDEN_DEFERRED.map(tok => ({
  token: tok,
  regex: new RegExp(`(?<![A-Za-z0-9_])${tok}(?![A-Za-z0-9_])`, 'i'),
}));

function walkLua(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkLua(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.lua')) {
      acc.push(full);
    }
  }
  return acc.sort();
}

function inferLayer(relPath, defaultLayer = null) {
  const parts = relPath.split(/[\\/]/);
  if (parts.length >= 2 && Object.prototype.hasOwnProperty.call(LAYER_RANK, parts[0])) {
    return parts[0];
  }
  if (defaultLayer && Object.prototype.hasOwnProperty.call(LAYER_RANK, defaultLayer)) {
    return defaultLayer;
  }
  // Root-level entrypoints (e.g. reborn/lua/entry.lua or main.lua) act as platform composition root.
  if (parts.length === 1 && /^(entry|main|init|reborn_entry)\.lua$/.test(parts[0])) {
    return 'platform';
  }
  return null;
}

function moduleIdFromRel(relPath, layerPrefix = '') {
  const clean = relPath.replace(/\\/g, '/').replace(/\.lua$/, '');
  if (layerPrefix && !clean.startsWith(`${layerPrefix}/`)) {
    return `${layerPrefix}/${clean}`;
  }
  return clean;
}

function extractStringLiteral(node) {
  if (!node || node.type !== 'StringLiteral') return null;
  if (typeof node.value === 'string') return node.value;
  // luaparse with encodingMode:'pseudo-latin1' may leave value=null on raw strings; decode raw
  if (typeof node.raw === 'string') {
    const raw = node.raw;
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      return raw.slice(1, -1);
    }
    const longMatch = /^\[=*\[([\s\S]*)\]=*\]$/.exec(raw);
    if (longMatch) return longMatch[1];
  }
  return null;
}

function isRequireIdentifier(node) {
  return node?.type === 'Identifier' && node.name === 'require';
}

function analyzeAst(ast, fileLabel) {
  const requires = [];
  const errors = [];

  function walk(node, functionDepth) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, functionDepth);
      return;
    }

    const nextDepth = node.type === 'FunctionDeclaration' ? functionDepth + 1 : functionDepth;

    // Detect require(...) and require '...'
    if (node.type === 'CallExpression' || node.type === 'StringCallExpression') {
      const base = node.base;
      const line = node.loc?.start?.line ?? 0;

      if (isRequireIdentifier(base)) {
        const argNode = node.type === 'StringCallExpression' ? node.argument : node.arguments?.[0];
        const target = extractStringLiteral(argNode);
        if (functionDepth > 0) {
          errors.push(`${fileLabel}:${line}: deferred require() inside function is forbidden${target ? ` ('${target}')` : ''}`);
        }
        if (target === null || (node.type === 'CallExpression' && (node.arguments?.length ?? 0) !== 1)) {
          errors.push(`${fileLabel}:${line}: dynamic require() is forbidden (must use a single static string literal)`);
        } else {
          requires.push({ target, line });
        }
      } else if (
        node.type === 'CallExpression' &&
        base?.type === 'Identifier' &&
        (base.name === 'pcall' || base.name === 'xpcall') &&
        isRequireIdentifier(node.arguments?.[0])
      ) {
        const target = extractStringLiteral(node.arguments?.[1]);
        if (functionDepth > 0) {
          errors.push(`${fileLabel}:${line}: deferred pcall(require, ...) inside function is forbidden`);
        }
        if (target === null) {
          errors.push(`${fileLabel}:${line}: dynamic pcall(require, ...) is forbidden`);
        } else {
          requires.push({ target, line });
        }
      }
    }

    // Check AST identifiers & string literals for forbidden deferred tokens
    if (node.type === 'Identifier' && typeof node.name === 'string') {
      const line = node.loc?.start?.line ?? 0;
      for (const { token, regex } of FORBIDDEN_PATTERNS) {
        if (regex.test(node.name)) {
          errors.push(`${fileLabel}:${line}: forbidden deferred identifier '${node.name}' (matches '${token}')`);
        }
      }
    } else if (node.type === 'StringLiteral') {
      const val = extractStringLiteral(node);
      const line = node.loc?.start?.line ?? 0;
      if (val) {
        for (const { token, regex } of FORBIDDEN_PATTERNS) {
          if (regex.test(val)) {
            errors.push(`${fileLabel}:${line}: forbidden deferred string literal '${val}' (matches '${token}')`);
          }
        }
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range') continue;
      walk(node[key], nextDepth);
    }
  }

  walk(ast, 0);
  return { requires, errors };
}

function buildResolver(modules) {
  const byFullId = new Map();
  const byDotId = new Map();
  const byBaseName = new Map();

  for (const mod of modules) {
    byFullId.set(mod.id, mod);
    byDotId.set(mod.id.replace(/\//g, '.'), mod);
    byDotId.set(`reborn.${mod.id.replace(/\//g, '.')}`, mod);
    byDotId.set(`reborn.lua.${mod.id.replace(/\//g, '.')}`, mod);
    const short = basename(mod.id);
    const existing = byBaseName.get(short) ?? [];
    existing.push(mod);
    byBaseName.set(short, existing);
  }

  return function resolveTarget(rawTarget) {
    const normSlash = rawTarget.replace(/\./g, '/').replace(/^reborn\/(lua\/)?/, '');
    const normDot = rawTarget.replace(/\//g, '.');
    if (byFullId.has(normSlash)) return byFullId.get(normSlash);
    if (byDotId.has(normDot)) return byDotId.get(normDot);
    const matches = byBaseName.get(normSlash) ?? byBaseName.get(basename(normSlash));
    if (matches && matches.length === 1) return matches[0];
    return null;
  };
}

function detectCycles(modules, edges) {
  const adj = new Map();
  for (const mod of modules) adj.set(mod.id, []);
  for (const edge of edges) {
    if (adj.has(edge.from) && adj.has(edge.to)) {
      adj.get(edge.from).push(edge.to);
    }
  }

  // 0 = unvisited, 1 = visiting, 2 = done
  const color = new Map();
  const stack = [];
  const cycles = [];

  function dfs(u) {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const state = color.get(v) ?? 0;
      if (state === 1) {
        const idx = stack.indexOf(v);
        cycles.push([...stack.slice(idx), v]);
      } else if (state === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  }

  for (const mod of modules) {
    if ((color.get(mod.id) ?? 0) === 0) dfs(mod.id);
  }
  return cycles;
}

const LUA_STDLIB = new Set([
  'string', 'table', 'math', 'utf8', 'io', 'os', 'debug', 'coroutine', 'package', 'bit32',
]);

export function checkDag({
  srcDir = resolve(ROOT, 'src/lua'),
  contentDir = resolve(ROOT, 'build/reborn/lua/content'),
} = {}) {
  const modules = [];
  const errors = [];
  const seenFiles = new Set();

  const sources = [
    { dir: srcDir, defaultLayer: null, prefix: '' },
    ...(contentDir ? [{ dir: contentDir, defaultLayer: 'content', prefix: 'content' }] : []),
  ];

  for (const { dir, defaultLayer, prefix } of sources) {
    for (const file of walkLua(dir)) {
      const absFile = resolve(file);
      if (seenFiles.has(absFile)) continue;
      seenFiles.add(absFile);
      const rel = relative(dir, file);
      const layer = inferLayer(rel, defaultLayer);
      const id = moduleIdFromRel(rel, prefix);
      const label = relative(ROOT, file) || file;
      if (!layer) {
        errors.push(`${label}: module does not belong to any valid layer (${LAYERS.join(', ')})`);
        continue;
      }
      const source = readFileSync(file, 'utf8');

      let ast;
      try {
        ast = luaparse.parse(Buffer.from(source, 'utf8').toString('latin1'), {
          luaVersion: '5.3',
          encodingMode: 'pseudo-latin1',
          locations: true,
          comments: false,
        });
      } catch (err) {
        errors.push(`${label}: Lua parse error: ${err.message}`);
        continue;
      }

      const { requires, errors: astErrors } = analyzeAst(ast, label);
      errors.push(...astErrors);
      modules.push({ id, layer, rank: LAYER_RANK[layer], file, label, requires });
    }
  }

  const resolveTarget = buildResolver(modules);
  const edges = [];

  for (const mod of modules) {
    for (const req of mod.requires) {
      const targetMod = resolveTarget(req.target);
      if (!targetMod) {
        if (LUA_STDLIB.has(req.target)) {
          continue;
        }
        // Check if raw target names a higher layer even if unresolved
        const firstSeg = req.target.replace(/^reborn[./](lua[./])?/, '').split(/[./]/)[0];
        if (Object.prototype.hasOwnProperty.call(LAYER_RANK, firstSeg)) {
          const targetRank = LAYER_RANK[firstSeg];
          if (targetRank < mod.rank) {
            errors.push(
              `${mod.label}:${req.line}: upward layer violation '${mod.layer}' (${mod.id}) -> '${firstSeg}' (${req.target})`,
            );
          }
        }
        errors.push(`${mod.label}:${req.line}: unresolved require('${req.target}')`);
        continue;
      }

      edges.push({ from: mod.id, to: targetMod.id, fromLayer: mod.layer, toLayer: targetMod.layer, line: req.line });

      if (targetMod.rank < mod.rank) {
        errors.push(
          `${mod.label}:${req.line}: upward layer violation '${mod.layer}' (${mod.id}) -> '${targetMod.layer}' (${targetMod.id}); allowed direction is platform -> ui -> app -> domain -> content`,
        );
      }
      if (mod.id === targetMod.id) {
        errors.push(`${mod.label}:${req.line}: self-dependency cycle on '${mod.id}'`);
      }
    }
  }

  const cycles = detectCycles(modules, edges);
  for (const cycle of cycles) {
    errors.push(`dependency cycle detected: ${cycle.join(' -> ')}`);
  }

  // Deduplicate identical error lines while preserving order
  const uniqueErrors = [...new Set(errors)];

  return {
    ok: uniqueErrors.length === 0,
    moduleCount: modules.length,
    edgeCount: edges.length,
    byLayer: Object.fromEntries(LAYERS.map(l => [l, modules.filter(m => m.layer === l).length])),
    cycles,
    errors: uniqueErrors,
  };
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {};
  for (const arg of argv) {
    if (arg.startsWith('--src=')) opts.srcDir = resolve(ROOT, arg.slice('--src='.length));
    else if (arg.startsWith('--content=')) opts.contentDir = resolve(ROOT, arg.slice('--content='.length));
    else throw new Error(`Unknown CLI flag: ${arg}`);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = parseCliArgs();
    const report = checkDag(opts);
    if (!report.ok) {
      console.error(`[reborn:check-dag] FAILED (${report.errors.length} violations across ${report.moduleCount} modules):`);
      for (const e of report.errors) console.error(`  - ${e}`);
      process.exitCode = 1;
    } else {
      const layerSummary = LAYERS.map(l => `${l}=${report.byLayer[l]}`).join(' ');
      console.log(
        `[reborn:check-dag] PASS | modules=${report.moduleCount} (${layerSummary}) | edges=${report.edgeCount} | cycles=0 | violations=0`,
      );
    }
  } catch (err) {
    console.error(`[reborn:check-dag] ERROR: ${err.message}`);
    process.exitCode = 1;
  }
}
