import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {qualityShardMatrices} from '../scripts/ci-quality-shape.mjs';

const workflow = readFileSync('.github/workflows/quality.yml', 'utf8').replaceAll('\r\n', '\n');
const job = (name,source=workflow) => (source + '\n  end-of-workflow:\n')
  .match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [\\w-]+:)`, 'm'))?.[1];
const shards = job('engineering-posix-shards');
const aggregate = job('engineering-posix');

test('current POSIX matrix consumes sixteen shared shards with serial full regression and the authorized execution guard',()=>{
  assert.deepEqual(qualityShardMatrices.posix,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]);
  assert.ok(shards.includes('shard: ${{ fromJSON(needs.impact.outputs.posix_shards) }}'));
  assert.match(shards,/^    needs: impact\n    if: \$\{\{ !cancelled\(\) && needs\.impact\.result == 'success' && needs\.impact\.outputs\.mode == 'full' \}\}$/m);
  assert.match(shards,/^    runs-on: ubuntu-24\.04\n    timeout-minutes: 90$/m);
  assert.match(shards,/^      fail-fast: false$/m);
  assert.match(shards,/^      max-parallel: 12$/m);
  assert.match(workflow,/^permissions:\n  contents: read$/m);
  assert.match(shards,/node-version: '24\.18\.0'/);
  assert.ok(shards.includes('Pillow==12.3.0'));
  assert.ok(shards.includes('npm run setup:lua-static'));
  assert.doesNotMatch(shards,/continue-on-error:|self-hosted|--test-name-pattern|--test-skip-pattern/);
  for(const command of ['node scripts/ci-shards.mjs --prepare=','node scripts/ci-shards.mjs --shard='])
    assert.ok(shards.includes(command+'${{ matrix.shard }}/${{ strategy.job-total }}'));
  assert.ok(shards.includes('          npm run build:data\n          npm run build:ui\n          node scripts/ci-shards.mjs --shard='));
  assert.ok(shards.includes('      - run: npm run check:engineering\n        if: matrix.shard == 1\n'));
  assert.ok(shards.includes('        if: always() && matrix.shard == 1\n'));
  assert.match(aggregate,/^    needs: \[impact, engineering-posix-shards, fast\]$/m);
  const canonicalPush = "(github.event_name != 'push' || github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/master')";
  const readyPullRequest = "(github.event_name != 'pull_request' || github.event.pull_request.draft == false)";
  assert.ok(aggregate.split('\n').includes(`    if: \${{ !cancelled() && ${canonicalPush} && ${readyPullRequest} }}`));
});

test('native Node four-shard selection executes every current JS file name exactly once', t => {
  const files = readdirSync('tests').filter(name => name.endsWith('.test.mjs')).sort();
  assert.ok(files.length > 0);
  const root = mkdtempSync(join(tmpdir(), 'abyss-posix-shards-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // Name-only probes exercise Node's real file partitioner. Only these empty
  // synthetic modules skip child isolation; production game tests still use
  // separate processes and VMs for every shared-output regression.
  for (const name of files) writeFileSync(join(root, name), `import test from 'node:test'; test(${JSON.stringify(name)}, () => {});\n`);
  const seen = [];
  const env = { ...process.env };
  // This is a separate CLI, as on each VM, rather than a child test file of
  // the contract's own runner (Node otherwise disables nested CLI discovery).
  delete env.NODE_TEST_CONTEXT;
  for (let shard = 1; shard <= 4; shard++) {
    // This contract also runs on Windows, where repeated roots exceed Windows' argv limits.
    const args = ['--test', '--test-isolation=none', '--test-concurrency=1', `--test-shard=${shard}/4`, '--test-reporter=tap', ...files];
    assert.deepEqual(args.filter(arg => arg.endsWith('.test.mjs')), files, 'native probe argv must retain sorted basenames');
    const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const selected = [...result.stdout.matchAll(/^# Subtest: ([^\r\n]+)$/gm)].map(match => match[1]);
    assert.ok(selected.length > 0 && selected.length < files.length, `shard ${shard} must contain a proper subset`);
    seen.push(...selected);
  }
  assert.equal(new Set(seen).size, seen.length, 'no test file can execute in both shards');
  assert.deepEqual(seen.sort(), files, 'every real tests/*.test.mjs name executes once');
});

test('current POSIX aggregate retains its complete push and draft scope',()=>{
  assert.ok(aggregate.includes("    if: ${{ !cancelled() && (github.event_name != 'push' || github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/master') && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) }}"));
  assert.match(aggregate,/^    needs: \[impact, engineering-posix-shards, fast\]$/m);
  assert.doesNotMatch(aggregate,/continue-on-error:|\|\| true/);
});
