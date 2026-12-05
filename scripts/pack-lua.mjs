#!/usr/bin/env node
// Verified Lua 5.3 Packager & Minifier for Project Reborn.
// Packs all runtime Lua modules (reborn/lua/ + build/reborn/lua/content/,
// excluding platform/mock_host.lua) using whitespace/comment/identifier-safe
// minification and literal-table schema compaction verified with luaparse.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { isUtf8 } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const luaparse = require('luaparse');

const ROOT = resolve(import.meta.dirname, '..');
const PARSE_OPTS = { luaVersion: '5.3', encodingMode: 'pseudo-latin1', comments: false };
const KEYWORDS = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function',
  'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return',
  'then', 'true', 'until', 'while',
]);
const ALIAS_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const toLatin1 = source => Buffer.from(source, 'utf8').toString('latin1');

function lexTokens(bytes) {
  const parser = luaparse.parse(bytes, { ...PARSE_OPTS, wait: true });
  const out = [];
  for (;;) {
    const tok = parser.lex();
    if (tok.type === luaparse.tokenTypes.EOF) return out;
    out.push(tok);
  }
}

function compactDecimal(raw) {
  const match = /^(\d+)\.(\d+)$/.exec(raw);
  if (!match) return raw;
  const [, whole, fraction] = match;
  const integer = whole.replace(/^0+/, '');
  const decimal = fraction.replace(/0+$/, '');
  return `${integer}.${decimal || (!integer ? '0' : '')}`;
}

function needsSpace(prev, next) {
  if (!prev) return false;
  if (/[\w.]$/.test(prev) && /^[\w.]/.test(next)) return true;
  if (prev.endsWith('-') && next.startsWith('-')) return true;
  if (prev.endsWith('[') && next.startsWith('[')) return true;
  // Prevent ambiguous function-call across newline-elided statements like `a = b (c)()`
  if ((prev === ')' || prev === ']' || prev === '}' || /[\w"']$/.test(prev)) && next === '(') return true;
  return false;
}

export function minifyLuaCode(source, { compactDecimals = false } = {}) {
  const bytes = toLatin1(source);
  const original = lexTokens(bytes);
  let out = '';
  let prev = '';

  for (const tok of original) {
    const origRaw = bytes.slice(tok.range[0], tok.range[1]);
    const raw =
      compactDecimals && tok.type === luaparse.tokenTypes.NumericLiteral
        ? compactDecimal(origRaw)
        : origRaw;
    if (needsSpace(prev, raw)) {
      // Use a newline before `(` when needed so Lua never parses `(expr)` as calling previous expr
      out += raw === '(' ? '\n' : ' ';
    }
    out += raw;
    prev = raw;
  }

  const packed = out + '\n';
  // Verify exact token-stream identity (type + value) AND full Lua 5.3 parse!
  const sig = rows => rows.map(({ type, value }) => [type, value]);
  const reparsedTokens = lexTokens(packed);
  if (!isDeepStrictEqual(sig(original), sig(reparsedTokens))) {
    throw new Error('Minified Lua changed token identity');
  }
  luaparse.parse(packed, PARSE_OPTS);
  return Buffer.from(packed, 'latin1').toString('utf8');
}

// ---------------------------------------------------------------------------
// Literal-Table Schema & Recurring-Number Compaction for Pure Data Modules
// ---------------------------------------------------------------------------
function quoteLua(value) {
  const bytes = Buffer.from(value, 'latin1');
  const esc = byte => '\\' + String(byte).padStart(3, '0');
  if (!isUtf8(bytes)) {
    return '"' + [...bytes].map(b => (b >= 32 && b <= 126 && b !== 34 && b !== 92 ? String.fromCharCode(b) : esc(b))).join('') + '"';
  }
  return '"' + [...bytes.toString('utf8')].map(ch =>
    /["\\\x00-\x1f\x7f]/.test(ch) ? [...Buffer.from(ch)].map(esc).join('') : ch,
  ).join('') + '"';
}

function isPureLiteral(node) {
  if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'].includes(node.type)) return true;
  if (node.type === 'UnaryExpression') return node.operator === '-' && node.argument.type === 'NumericLiteral';
  if (node.type !== 'TableConstructorExpression') return false;
  return node.fields.every(field =>
    (field.type === 'TableValue'
      || field.type === 'TableKeyString'
      || (field.type === 'TableKey' && ['StringLiteral', 'NumericLiteral'].includes(field.key.type)))
    && isPureLiteral(field.value),
  );
}

const fieldKeyName = field => (field.key?.type === 'Identifier' ? field.key.name : field.key?.value);
const tableSchema = node => {
  if (node.fields.length === 0 || node.fields.length > 32) return null;
  if (!node.fields.every(f => f.key && (f.key.type === 'StringLiteral' || f.key.type === 'Identifier'))) return null;
  const names = node.fields.map(fieldKeyName);
  if (new Set(names).size !== names.length) return null;
  return JSON.stringify(names);
};
const encodeKey = key =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !KEYWORDS.has(key) ? key : `[${quoteLua(key)}]`;

function compactPureLiteralReturn(root) {
  const schemas = new Map();
  const numbers = new Map();

  function scan(node) {
    if (node.type === 'NumericLiteral') {
      const raw = compactDecimal(node.raw);
      if (raw.length > 1) numbers.set(raw, (numbers.get(raw) ?? 0) + 1);
      return;
    }
    if (node.type === 'UnaryExpression') {
      scan(node.argument);
      return;
    }
    if (node.type !== 'TableConstructorExpression') return;
    const sk = tableSchema(node);
    if (sk) {
      const row = schemas.get(sk) ?? { keys: node.fields.map(fieldKeyName), count: 0 };
      row.count++;
      schemas.set(sk, row);
    }
    for (const f of node.fields) {
      if (f.key?.type === 'NumericLiteral') scan(f.key);
      scan(f.value);
    }
  }
  scan(root);

  const numSavings = ([raw, count]) => (raw.length - 1) * count - raw.length - 3;
  const topNums = [...numbers]
    .filter(row => numSavings(row) > 8)
    .sort((a, b) => numSavings(b) - numSavings(a))
    .slice(0, ALIAS_CHARS.length);
  const aliases = new Map(topNums.map(([raw], i) => [raw, ALIAS_CHARS[i]]));
  const constHeader = aliases.size
    ? `local ${[...aliases.values()].join(',')}=${[...aliases.keys()].join(',')}\n`
    : '';

  const topSchemas = [...schemas.entries()]
    .filter(([, row]) => row.count > 1 && row.keys.join('').length * (row.count - 1) > 60);
  const schemaIds = new Map(topSchemas.map(([key], i) => [key, i + 1]));
  const factories = topSchemas.map(([, row]) => {
    const params = row.keys.map((_, i) => `v${i}`).join(',');
    const body = row.keys.map((k, i) => `${encodeKey(k)}=v${i}`).join(',');
    return `function(${params})return{${body}}end`;
  });

  function emit(node) {
    if (node.type === 'StringLiteral') return quoteLua(node.value);
    if (node.type === 'NilLiteral') return 'nil';
    if (node.type === 'BooleanLiteral') return String(node.value);
    if (node.type === 'NumericLiteral') {
      const raw = compactDecimal(node.raw);
      return aliases.get(raw) ?? raw;
    }
    if (node.type === 'UnaryExpression') return '-' + emit(node.argument);
    const sid = schemaIds.get(tableSchema(node));
    if (sid) return `_n[${sid}](${node.fields.map(f => emit(f.value)).join(',')})`;
    return '{' + node.fields.map(f => {
      if (!f.key) return emit(f.value);
      const k = f.key.type === 'NumericLiteral' ? `[${emit(f.key)}]` : encodeKey(fieldKeyName(f));
      return `${k}=${emit(f.value)}`;
    }).join(',') + '}';
  }

  const factoryHeader = factories.length ? `local _n={${factories.join(',')}}\n` : '';
  return `${constHeader}${factoryHeader}return ${emit(root)}\n`;
}

export function preprocessFeatureBlocks(source, features = {}, label = '<lua>') {
  const lines = source.split(/\r?\n/);
  const out = [];
  const stack = [];
  const START_RE = /^\s*--\s*@FEATURE_START:([A-Za-z0-9_]+)\s*$/;
  const ELSE_RE = /^\s*--\s*@FEATURE_ELSE:([A-Za-z0-9_]+)\s*$/;
  const END_RE = /^\s*--\s*@FEATURE_END:([A-Za-z0-9_]+)\s*$/;

  const isActive = () => stack.every(frame => frame.emit);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const startMatch = START_RE.exec(line);
    if (startMatch) {
      const flag = startMatch[1];
      const enabled = features[flag] === true;
      stack.push({ flag, enabled, inElse: false, emit: enabled, line: i + 1 });
      continue;
    }
    const elseMatch = ELSE_RE.exec(line);
    if (elseMatch) {
      const flag = elseMatch[1];
      const top = stack[stack.length - 1];
      if (!top || top.flag !== flag || top.inElse) {
        throw new Error(`${label}:${i + 1}: mismatched @FEATURE_ELSE:${flag}`);
      }
      top.inElse = true;
      top.emit = !top.enabled;
      continue;
    }
    const endMatch = END_RE.exec(line);
    if (endMatch) {
      const flag = endMatch[1];
      const top = stack.pop();
      if (!top || top.flag !== flag) {
        throw new Error(`${label}:${i + 1}: mismatched @FEATURE_END:${flag}`);
      }
      continue;
    }
    if (isActive()) {
      out.push(line);
    }
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    throw new Error(`${label}:${unclosed.line}: unclosed @FEATURE_START:${unclosed.flag}`);
  }
  return out.join('\n') + (source.endsWith('\n') ? '\n' : '');
}

export function packLuaSource(source, { isDataModule = false, features = null, label = '<lua>' } = {}) {
  const effectiveSource = features ? preprocessFeatureBlocks(source, features, label) : source;
  const latin = toLatin1(effectiveSource);
  const ast = luaparse.parse(latin, PARSE_OPTS);
  let best = minifyLuaCode(effectiveSource, { compactDecimals: isDataModule });

  if (
    isDataModule
    && ast.body.length === 1
    && ast.body[0].type === 'ReturnStatement'
    && ast.body[0].arguments.length === 1
    && isPureLiteral(ast.body[0].arguments[0])
  ) {
    const candidate = compactPureLiteralReturn(ast.body[0].arguments[0]);
    luaparse.parse(toLatin1(candidate), PARSE_OPTS);
    if (Buffer.byteLength(candidate, 'utf8') < Buffer.byteLength(best, 'utf8')) {
      best = candidate;
    }
  }

  if (Buffer.byteLength(best, 'utf8') > Buffer.byteLength(effectiveSource, 'utf8')) {
    return effectiveSource;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Directory Collector & Pack Runner
// ---------------------------------------------------------------------------
function walkLua(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkLua(full, acc);
    else if (entry.isFile() && entry.name.endsWith('.lua')) acc.push(full);
  }
  return acc.sort();
}

function isExcludedRuntimeFile(relPath, { ineffaCharacter = false } = {}) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm === 'platform/mock_host.lua' || norm.endsWith('/mock_host.lua')) return true;
  if (!ineffaCharacter && (norm === 'domain/orbs.lua' || norm.endsWith('/orbs.lua'))) return true;
  if (/(^|\/)(test_.*|.*_test)\.lua$/.test(norm)) return true;
  return false;
}

export function packRebornLua({
  srcDir = resolve(ROOT, 'src/lua'),
  contentDir = resolve(ROOT, 'build/reborn/lua/content'),
  outDir = resolve(ROOT, 'build/reborn/packed'),
  ineffaCharacter = false,
} = {}) {
  const t0 = performance.now();
  mkdirSync(outDir, { recursive: true });

  const features = { ineffaCharacter: ineffaCharacter === true };
  const entries = [];
  for (const file of walkLua(srcDir)) {
    const rel = relative(srcDir, file).replace(/\\/g, '/');
    if (isExcludedRuntimeFile(rel, features)) continue;
    entries.push({ file, outRel: rel, isDataModule: rel.startsWith('content/') });
  }
  for (const file of walkLua(contentDir)) {
    const rel = relative(contentDir, file).replace(/\\/g, '/');
    entries.push({ file, outRel: `content/${rel}`, isDataModule: true });
  }

  let rawBytes = 0;
  let packedBytes = 0;
  const modules = [];

  for (const item of entries) {
    const raw = readFileSync(item.file, 'utf8');
    const packed = packLuaSource(raw, {
      isDataModule: item.isDataModule,
      features: item.isDataModule ? null : features,
      label: item.outRel,
    });
    const rawLen = Buffer.byteLength(raw, 'utf8');
    const packedLen = Buffer.byteLength(packed, 'utf8');
    rawBytes += rawLen;
    packedBytes += packedLen;

    const dest = join(outDir, item.outRel);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, packed, 'utf8');

    modules.push({
      module: item.outRel,
      rawBytes: rawLen,
      packedBytes: packedLen,
      savedBytes: rawLen - packedLen,
      ratioPct: rawLen > 0 ? Math.round((packedLen / rawLen) * 1000) / 10 : 100,
    });
  }

  const wallTimeMs = Math.round((performance.now() - t0) * 100) / 100;
  const excludedPatterns = features.ineffaCharacter
    ? ['platform/mock_host.lua']
    : ['platform/mock_host.lua', 'domain/orbs.lua'];
  const report = {
    schemaVersion: 1,
    ineffaCharacter: features.ineffaCharacter,
    moduleCount: modules.length,
    excludedPattern: excludedPatterns.join(', '),
    excludedPatterns,
    rawBytes,
    packedBytes,
    savedBytes: rawBytes - packedBytes,
    savingsPct: rawBytes > 0 ? Math.round(((rawBytes - packedBytes) / rawBytes) * 1000) / 10 : 0,
    wallTimeMs,
    modules,
  };

  writeFileSync(join(outDir, 'pack-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  return report;
}

function parseBool(value, flag) {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new Error(`Invalid boolean for ${flag}: ${value}`);
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {};
  for (const arg of argv) {
    if (arg.startsWith('--src=')) opts.srcDir = resolve(ROOT, arg.slice('--src='.length));
    else if (arg.startsWith('--content=')) opts.contentDir = resolve(ROOT, arg.slice('--content='.length));
    else if (arg.startsWith('--out=')) opts.outDir = resolve(ROOT, arg.slice('--out='.length));
    else if (arg.startsWith('--feature=ineffa-character=')) opts.ineffaCharacter = parseBool(arg.split('=')[2], arg);
    else if (arg.startsWith('--ineffa-character=')) opts.ineffaCharacter = parseBool(arg.split('=')[1], arg);
    else throw new Error(`Unknown CLI flag: ${arg}`);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const opts = parseCliArgs();
    const report = packRebornLua(opts);
    console.log(
      `[reborn:pack-lua] OK in ${report.wallTimeMs}ms | ` +
      `ineffa=${report.ineffaCharacter} | modules=${report.moduleCount} | ` +
      `raw=${report.rawBytes} B (${(report.rawBytes / 1024).toFixed(1)} KB) -> ` +
      `packed=${report.packedBytes} B (${(report.packedBytes / 1024).toFixed(1)} KB) | ` +
      `saved=${report.savingsPct}%`,
    );
  } catch (err) {
    console.error(`[reborn:pack-lua] FAILED: ${err.message}`);
    process.exitCode = 1;
  }
}
