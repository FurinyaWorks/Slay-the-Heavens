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
  const prior = restoreExactFixtureHunks(proof, path, lf);
  if (prior === lf) return source;
  return source === lf ? prior : prior.replaceAll('\n', '\r\n');
}
