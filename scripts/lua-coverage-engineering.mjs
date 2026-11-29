import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { policyErrors, qualityContract } from './check-engineering-quality.mjs';
import { compareDiagnostics } from './check-lua-static.mjs';
import { sha256 } from './evidence-files.mjs';
import { measureSources } from './lua-quality-metrics.mjs';

const normalize = text => text.replaceAll('\r\n', '\n');
const inputs = ['.luacheckrc', 'config/lua-tools.json', 'scripts/check-lua-static.mjs',
  'scripts/lua-quality-metrics.mjs', 'scripts/check-engineering-quality.mjs',
  'scripts/check-engineering.mjs', 'package.json', 'package-lock.json'];
const lintBaseline = 'config/luacheck-baseline.json';

function isOrdinaryWarning(row, sources) {
  return row && Object.keys(row).length === 5 && typeof row.file === 'string'
    && Object.hasOwn(sources, row.file) && Number.isSafeInteger(row.line) && row.line > 0
    && Number.isSafeInteger(row.column) && row.column > 0 && typeof row.message === 'string'
    && typeof row.code === 'string' && /^W[2-6]\d{2}$/.test(row.code) && row.code !== 'W561';
}

export function reuseEngineeringComplexity(file, expectedHash, { sources, context, producer }) {
  const reject = reason => { throw new Error(`Engineering coverage evidence unavailable: ${reason}`); };
  const bytes = readFileSync(file);
  if (!/^[a-f0-9]{64}$/.test(expectedHash ?? '') || sha256(bytes) !== expectedHash) {
    reject('report SHA-256 differs from the verified artifact input');
  }
  const report = JSON.parse(bytes);
  const snapshot = report?.snapshot;
  if (report?.revision !== context.identity.revision || report.schemaVersion !== 1
    || report.mode !== 'report-only' || !['reported', 'failed'].includes(report.status)
    || !Array.isArray(report.errors) || Boolean(report.errors.length) !== (report.status === 'failed')
    || snapshot?.mode !== 'report-only'
    || snapshot.schemaVersion !== 1 || !isDeepStrictEqual(snapshot.contract, qualityContract)) {
    reject('report checkout, status or measurement contract differs');
  }

  const pins = JSON.parse(readFileSync('config/lua-tools.json', 'utf8'));
  const pinned = Object.hasOwn(pins, producer?.platform) && pins[producer.platform];
  const tool = report.tools?.luacheck;
  if (producer?.arch !== 'x64' || !pinned?.asset || !tool || tool.asset !== pinned.asset
    || tool.sha256 !== pinned.sha256 || tool.version !== pins.version
    || tool.version !== qualityContract.luacheck || report.tools.parser !== qualityContract.parser
    || report.tools.parser !== `luaparse@${context.tools.luaparse}`) {
    reject('producer or pinned Luacheck/parser identity differs');
  }
  const verifiedInput = input => {
    const source = normalize(readFileSync(input, 'utf8'));
    if (report.inputs?.[input] !== sha256(source)) {
      reject(`detector input differs: ${input}`);
    }
    return source;
  };
  for (const input of inputs) verifiedInput(input);
  if (report.status === 'failed') {
    verifiedInput('config/architecture.json');
    verifiedInput('scripts/check-architecture.mjs');
    const baseline = JSON.parse(verifiedInput(lintBaseline));
    const policyText = normalize(readFileSync('config/engineering-quality-policy.json', 'utf8'));
    const policy = JSON.parse(policyText);
    if (policyErrors(report.inputs, policy).length || !isDeepStrictEqual(report.activePolicy,
      { sourceRevision: policy.sourceRevision, sha256: sha256(policyText), inputs: policy.inputs })) {
      reject('active detection policy differs');
    }
    if (!Array.isArray(report.architecture?.errors) || report.architecture.errors.length
      || !Array.isArray(snapshot.diagnostics) || !Array.isArray(baseline?.diagnostics)
      || !snapshot.diagnostics.every(row => isOrdinaryWarning(row, sources))) {
      reject('failed report contains invalid or non-ordinary static diagnostics or architecture errors');
    }
    const unexpected = compareDiagnostics(snapshot.diagnostics, baseline.diagnostics)
      .map(row => ({ ...row, message: `Existing static gate: ${row.message}` }));
    if (!isDeepStrictEqual(report.errors, unexpected)) {
      reject('failed report errors do not exactly match unexpected ordinary static warnings');
    }
  }

  const modules = snapshot.modules;
  if (!Array.isArray(modules) || modules.length !== Object.keys(sources).length) {
    reject('production module inventory differs');
  }
  const diagnostics = [];
  const seen = new Set();
  for (const module of modules) {
    const { file, functions } = module ?? {};
    if (seen.has(file) || !Object.hasOwn(sources, file) || !Array.isArray(functions)
      || module.sha256 !== sha256(normalize(sources[file]))) {
      reject(`source or module membership differs: ${file}`);
    }
    seen.add(file);
    for (const fn of functions) {
      if (!fn || !['chunk', 'function'].includes(fn.kind) || !Number.isSafeInteger(fn.complexity) || fn.complexity < 1) {
        reject(`invalid complexity row: ${file}`);
      }
      const subject = fn.kind === 'chunk' ? 'main chunk' : 'function';
      diagnostics.push({ file, line: fn.line, column: fn.column, code: 'W561',
        message: `cyclomatic complexity of ${subject} is too high (${fn.complexity} > 0)` });
    }
  }
  const count = diagnostics.length;
  if (report.coverage?.modules !== modules.length || report.coverage.measurements !== count
    || report.coverage.expectedMeasurements !== count || report.coverage.functions !== count - modules.length) {
    reject('incomplete complexity coverage counts');
  }

  // Luacheck values come from the verified report. The live AST still owns
  // function membership, coordinates and nesting for coverage attribution.
  const measurements = measureSources(sources, diagnostics);
  if (measurements.errors.length || !isDeepStrictEqual(measurements.modules, modules)) {
    reject('current AST inventory or function identity differs');
  }
  return { measurements, tool, reportStatus: report.status, reportErrorCount: report.errors.length };
}
