import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {readFileSync} from 'node:fs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

// Only these complete CI sources can recover their exact predecessors.
const proofs = new Map(JSON.parse(readFileSync(new URL('./integration-pr-targets-source.json', import.meta.url), 'utf8'))
  .map(proof => [proof.path, proof]));

export function beforeIntegrationPrTargets(path, source) {
  const proof = proofs.get(path);
  if (!proof || typeof source !== 'string') return source;
  const lf = source.replaceAll('\r\n', '\n');
  if (lf.includes('\r') || source !== lf && source !== lf.replaceAll('\n', '\r\n')) return source;
  let current = lf;
  for (const next of [proof.continuation?.continuation, proof.continuation]) {
    if (!next || !exactSourceMatches(current, {sha256: next.afterSha256, gitBlob: next.afterBlob})) continue;
    current = restoreExactFixtureHunks(next, path, current);
    assert(exactSourceMatches(current, {sha256: next.beforeSha256, gitBlob: next.beforeBlob}),
      'exact PR target continuation predecessor: ' + path);
  }
  const prior = restoreExactFixtureHunks(proof, path, current);
  if (prior === lf) return source;
  return source === lf ? prior : prior.replaceAll('\n', '\r\n');
}
