import { isDeepStrictEqual } from 'node:util';
import { policyErrors, qualityContract } from './check-engineering-quality.mjs';
import { compareDiagnostics } from './check-lua-static.mjs';
import { sha256 } from './evidence-files.mjs';

export function matchesEngineeringReport(report, revision) {
  const snapshot = report?.snapshot;
  return report?.schemaVersion === 1 && report.revision === revision && report.mode === 'report-only'
    && ['reported', 'failed'].includes(report.status) && Array.isArray(report.errors)
    && Boolean(report.errors.length) === (report.status === 'failed')
    && snapshot?.schemaVersion === 1 && snapshot.mode === 'report-only'
    && isDeepStrictEqual(snapshot.contract, qualityContract);
}

function isOrdinaryWarning(row, sources) {
  return row && Object.keys(row).length === 5 && typeof row.file === 'string'
    && Object.hasOwn(sources, row.file) && Number.isSafeInteger(row.line) && row.line > 0
    && Number.isSafeInteger(row.column) && row.column > 0 && typeof row.message === 'string'
    && typeof row.code === 'string' && /^W[2-6]\d{2}$/.test(row.code) && row.code !== 'W561';
}

// Both readers authenticate these inputs before reconstructing the native static gate.
export function ordinaryWarningEvidenceIssue(report, { sources, baseline, policyText }) {
  const policy = JSON.parse(policyText);
  if (policyErrors(report.inputs, policy).length || !isDeepStrictEqual(report.activePolicy,
    { sourceRevision: policy.sourceRevision, sha256: sha256(policyText), inputs: policy.inputs })) {
    return 'active detection policy differs';
  }
  if (!Array.isArray(report.architecture?.errors) || report.architecture.errors.length
    || !Array.isArray(report.snapshot?.diagnostics) || !Array.isArray(baseline?.diagnostics)
    || !report.snapshot.diagnostics.every(row => isOrdinaryWarning(row, sources))) {
    return 'failed report contains invalid or non-ordinary static diagnostics or architecture errors';
  }
  const unexpected = compareDiagnostics(report.snapshot.diagnostics, baseline.diagnostics)
    .map(row => ({ ...row, message: `Existing static gate: ${row.message}` }));
  if (!isDeepStrictEqual(report.errors, unexpected)) {
    return 'failed report errors do not exactly match unexpected ordinary static warnings';
  }
  return null;
}
