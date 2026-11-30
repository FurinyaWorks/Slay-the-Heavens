import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from './evidence-files.mjs';

const digest = value => /^[a-f0-9]{64}$/.test(value ?? '');
function validProducer(producer) {
  const generated = producer?.generatedLua;
  return typeof producer?.platform === 'string' && typeof producer.arch === 'string'
    && digest(producer.mapLayout) && generated && Object.keys(generated).length > 0
    && Object.entries(generated).every(([file, hash]) => file.startsWith('build/lua/') && digest(hash));
}

export async function coverageShardPlan(fixtures, count, workers) {
  if (!Number.isInteger(count) || count < 1 || count > 64 || ![1, 2].includes(workers)) {
    throw new Error('Coverage shard count must be 1–64 and workers must be 1 or 2');
  }
  const { shardLuaScripts } = await import('./test-lua.mjs');
  const shards = Array.from({ length: count }, (_, index) =>
    shardLuaScripts(fixtures, `${index + 1}/${count}`, undefined, workers));
  const members = shards.flat().sort();
  if (shards.some(shard => !shard.length) || !isDeepStrictEqual(members, [...fixtures].sort())) {
    throw new Error('Coverage shards must partition the exact selected fixture inventory');
  }
  return { count, workers, shards, digest: sha256(JSON.stringify(shards)) };
}

export function readCoverageShards(directory, plan, { context, variant, fixtureHashes }) {
  const traces = [], errors = [], seen = new Set(), durations = {};
  let producer = null;
  const entries = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory() && entry.name.endsWith('.json'));
  for (const entry of entries) {
    const path = join(entry.parentPath, entry.name);
    let shard;
    try {
      if (!entry.isFile()) throw new Error('Coverage artifact must be a regular file');
      shard = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      errors.push(`Cannot read coverage artifact ${path}`);
      continue;
    }
    const index = shard?.index;
    const files = Number.isInteger(index) ? plan.shards[index - 1] : undefined;
    if (!files) {
      errors.push(`Coverage artifact has an unexpected shard index: ${path}`);
      continue;
    }
    if (seen.has(index)) {
      errors.push(`Duplicate coverage shard ${index}/${plan.count}`);
      continue;
    }
    seen.add(index);
    const scope = Object.fromEntries(files.map(file => [file, fixtureHashes[file]]));
    if (shard.variant !== variant || shard.plan !== plan.digest || shard.count !== plan.count
      || shard.workers !== plan.workers || !isDeepStrictEqual(shard.context, context)
      || !isDeepStrictEqual(shard.fixtures, scope)) {
      errors.push(`Coverage shard ${index}/${plan.count} has different inputs or fixture scope`);
      continue;
    }
    if (!validProducer(shard.producer)
      || (producer && !isDeepStrictEqual(shard.producer, producer))) {
      errors.push(`Coverage shard ${index}/${plan.count} has different producing host or generated inputs`);
      continue;
    }
    if (shard.testStatus !== 0 || !Array.isArray(shard.errors) || shard.errors.length
      || !Array.isArray(shard.traces) || !shard.durations) {
      errors.push(`Coverage shard ${index}/${plan.count} did not complete tests and collection`);
      continue;
    }
    const expected = new Set(files);
    const observed = new Set(shard.traces.map(record => record?.fixture));
    if (!isDeepStrictEqual(observed, expected)) {
      errors.push(`Coverage shard ${index}/${plan.count} has missing or misplaced fixture traces`);
      continue;
    }
    producer ??= shard.producer;
    for (const file of files) durations[file] = shard.durations[file] ?? null;
    traces.push(...shard.traces);
  }
  for (let index = 1; index <= plan.count; index++) {
    if (!seen.has(index)) errors.push(`Missing coverage shard ${index}/${plan.count}`);
  }
  return { traces, errors, durations, producer, testStatus: 0 };
}
