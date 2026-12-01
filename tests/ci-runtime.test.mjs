import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { partition, jsShard, jsPlanningWeights, discoverJs, timings, replayPlanningMinimumMs } from '../scripts/ci-shards.mjs';
import { shardLuaScripts } from '../scripts/test-lua.mjs';
import { qualityShardMatrices } from '../scripts/ci-quality-shape.mjs';

test('weighted scheduling balances unequal files deterministically and rejects unsafe inputs', () => {
  const files = ['a', 'b', 'c', 'd'], weights = { a: 100, b: 80, c: 20, d: 10 };
  assert.deepEqual(partition(files, '1/2', weights, 1).loads, [110, 100]);
  assert.deepEqual(partition(files, '1/2', weights, 1), partition([...files].reverse(), '1/2', weights, 1));
  for (const shard of ['', '0/2', '3/2', '01/2', '1/65', '1/2/3']) assert.throws(() => partition(files, shard, weights, 1));
  assert.throws(() => partition(['a', 'a'], '1/2', weights, 1));
  for (const weight of [0, -1, NaN, Infinity]) assert.throws(() => partition(['a'], '1/2', { a: weight }, 1));
  assert.throws(() => partition(files, '1/2', weights, 1, [NaN, 0]));
});

test('platform gates reserve their measured first-shard cost for every valid shard count', () => {
  for (const [platform, measuredCount] of [['win32', 8], ['linux', 4]]) {
    const initial = timings.initialMs[platform];
    assert.equal(initial.length, measuredCount);
    assert.ok(initial[0] > 0);
    assert.ok(initial.slice(1).every(value => value === 0));
    for (const count of [1, 2, 4, 6, 8, 64]) assert.deepEqual(jsShard([], `1/${count}`, platform).loads,
      [initial[0], ...Array(count - 1).fill(0)], 'a changed matrix must not erase the measured gate');
  }
  assert.equal(jsShard([], '1/6', 'linux').loads[0], 44000);
});

test('all current JS and Lua files are scheduled exactly once; new unmeasured files cannot disappear', () => {
  const js = discoverJs(), lua = readdirSync('tests/lua').filter(f => f.endsWith('.lua')).map(f => `tests/lua/${f}`);
  for (const [files, count, select] of [
    [js, qualityShardMatrices.windows.length, (files, value) => jsShard(files, value, 'win32').files],
    [js, qualityShardMatrices.posix.length, (files, value) => jsShard(files, value, 'linux').files],
    [lua, qualityShardMatrices.windows.length, shardLuaScripts], [lua, 1, shardLuaScripts],
  ]) {
    const input = [...files, 'tests/unmeasured-new-file'];
    const slices = Array.from({ length: count }, (_, i) => select(input, `${i + 1}/${count}`));
    const union = slices.flat();
    assert.equal(new Set(union).size, union.length);
    assert.deepEqual(union.sort(), input.sort());
  }
  for (const [platform, count] of [['win32', qualityShardMatrices.windows.length], ['linux', qualityShardMatrices.posix.length]]) {
    const loads = jsShard(js, `1/${count}`, platform).loads;
    const weights = jsPlanningWeights(js, platform);
    const old = Array(count).fill(0);
    [...js].sort().forEach((file, i) => old[i % count] += weights[file] ?? timings.unknownJsMs);
    assert.ok(Math.max(...loads) < Math.max(...old), `${platform}: weighted schedule must improve measured critical path`);
  }
});

test('Windows runs strict Host result replay separately from the concurrent source replays', () => {
  const files = discoverJs(), count = qualityShardMatrices.windows.length;
  const host = 'tests/game-ui-host-result.test.mjs';
  const sourceReplays = ['tests/presentation-m3-integration.test.mjs'].filter(file => files.includes(file));
  const bins = Array.from({ length: count }, (_, index) => jsShard(files, `${index + 1}/${count}`, 'win32'));
  const weights = jsPlanningWeights(files, 'win32');
  assert.equal(bins.filter(bin => bin.files.includes(host)).length, 1);
  assert.ok(sourceReplays.every(file => bins.some(bin => bin.files.includes(file) && !bin.files.includes(host))));
  for (const [index, bin] of bins.entries()) {
    const expectedLoad = bin.files.reduce((total, path) => total + weights[path], index === 0 ? timings.initialMs.win32[0] : 0);
    assert.equal(bin.loads[index], expectedLoad, 'Lua receives the actual cost of each JS shard');
  }
});

function expectedPlanningWeight(file, platform, floor = timings.jsPlanning?.localLowerBounds?.[file]?.durationMs ?? 0) {
  const native = Object.hasOwn(timings.js, platform) ? [platform] : Object.keys(timings.js);
  return Math.max(floor, ...native.flatMap(os => [
    timings.js[os][file] ?? timings.unknownJsMs,
    replayPlanningMinimumMs[os]?.[file.slice('tests/'.length)] ?? 0,
  ]));
}

test('platform-native placement covers every current file once and unknown platforms retain the conservative fallback', () => {
  const files = discoverJs();
  for (const floor of Object.values(replayPlanningMinimumMs)) for (const [name, ms] of Object.entries(floor)) {
    assert(Number.isSafeInteger(ms) && ms > 0, 'positive replay case duration: ' + name);
  }
  const asymmetric = files.find(file => expectedPlanningWeight(file, 'win32') !== expectedPlanningWeight(file, 'linux'));
  assert.ok(asymmetric, 'the observed platform maps contain distinct costs');
  for (const platform of ['win32', 'linux']) {
    const native = jsPlanningWeights(files, platform);
    for (const file of files) assert.equal(native[file], expectedPlanningWeight(file, platform));
    const count = platform === 'win32' ? qualityShardMatrices.windows.length : qualityShardMatrices.posix.length;
    const bins = Array.from({ length: count }, (_, i) => jsShard(files, `${i + 1}/${count}`, platform).files), all = bins.flat();
    assert.equal(new Set(all).size, all.length, platform + ' must not duplicate files');
    assert.deepEqual(all.sort(), [...files].sort(), platform + ' must retain the complete current inventory');
  }
  assert.notEqual(jsPlanningWeights([asymmetric], 'win32')[asymmetric], jsPlanningWeights([asymmetric], 'linux')[asymmetric], 'known platforms must not inherit the other platform cost');
  for (const platform of ['unknown-platform', 'toString']) {
    const fallback = jsPlanningWeights(files, platform);
    for (const file of files) assert.equal(fallback[file], expectedPlanningWeight(file, platform));
  }
  assert.deepEqual(jsPlanningWeights(files), jsPlanningWeights(files, process.platform));
});

test('workflow uses the same balanced shard for materialization and isolated test execution', () => {
  const workflow = readFileSync('.github/workflows/quality.yml', 'utf8');
  assert.ok(workflow.includes("node scripts/test-lua.mjs --shard ${{ matrix.shard }}/${{ strategy.job-total }} --workers 2"));
  assert.equal((workflow.match(/node scripts\/ci-shards.mjs --prepare=/g) ?? []).length, 2);
  assert.equal((workflow.match(/node scripts\/ci-shards.mjs --shard=/g) ?? []).length, 2);
  const source = readFileSync('scripts/ci-shards.mjs', 'utf8');
  assert.match(source, /plan.files.includes\('tests\/reviewed-traveler-geo-assets.test.mjs'\)/);
  assert.match(source, /--test-concurrency=1/);
  assert.doesNotMatch(source, /--test-name-pattern|--test-skip-pattern|--test-timeout/);
});

test('real executor preserves test failure, continues later files, reports timings and includes added files', t => {
  const root = mkdtempSync(join(tmpdir(), 'abyss-ci-runtime-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['tests', 'scripts', 'build']) mkdirSync(join(root, dir));
  copyFileSync('scripts/ci-timing-reporter.mjs', join(root, 'scripts/ci-timing-reporter.mjs'));
  for (const [file, body] of [['a', "throw new Error('expected failure')"], ['b', "console.log('later-file-ran')"]]) {
    writeFileSync(join(root, `tests/${file}.test.mjs`), `import test from 'node:test';test('${file}',()=>{${body}});`);
  }
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [resolve('scripts/ci-shards.mjs'), '--shard=1/1'], {
    cwd: root, env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /expected failure/);
  assert.match(result.stdout, /later-file-ran/);
  const records = readFileSync(join(root, 'build/ci-js-timings.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(records.map(record => record.file).sort(), ['tests/a.test.mjs', 'tests/b.test.mjs']);
  assert.ok(records.every(record => Number.isFinite(record.durationMs) && record.durationMs > 0));
});

const hostedOS = { linux: 'Linux', win32: 'Windows' }[process.platform];
test('hosted execution isolates checkout writes and combines both timing reports', {
  skip: !hostedOS || availableParallelism() < 2,
}, t => {
  const parent = mkdtempSync(join(tmpdir(), 'abyss-ci-posix-executor-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const root = join(parent, 'checkout'), copyTemp = join(parent, 'scratch');
  for (const dir of ['.git', 'tests', 'scripts', 'build']) mkdirSync(join(root, dir), { recursive: true });
  mkdirSync(copyTemp);
  copyFileSync('scripts/ci-timing-reporter.mjs', join(root, 'scripts/ci-timing-reporter.mjs'));
  for (const label of ['a', 'b']) writeFileSync(join(root, `tests/${label}.test.mjs`), `
    import assert from 'node:assert/strict';
    import {realpathSync,writeFileSync} from 'node:fs';
    import test from 'node:test';
    test('${label}',()=>{
      assert.equal(process.env.GITHUB_WORKSPACE,realpathSync.native('.'));
      writeFileSync('build/checkpoint','${label}',{flag:'wx'});
      ${label === 'b' ? "throw Error('isolated failure');" : ''}
    });`);
  const env = { ...process.env, GITHUB_ACTIONS: 'true', RUNNER_OS: hostedOS, RUNNER_ENVIRONMENT: 'github-hosted',
    GITHUB_WORKSPACE: root, RUNNER_TEMP: copyTemp };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [resolve('scripts/ci-shards.mjs'), '--shard=1/1'], {
    cwd: root, env, encoding: 'utf8', timeout: 30000,
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /isolated failure/);
  assert.equal(readFileSync(join(root, 'build/checkpoint'), 'utf8'), 'a');
  assert.deepEqual(readdirSync(copyTemp), []);
  const records = readFileSync(join(root, 'build/ci-js-timings.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(records.map(({file, success}) => [file, success]).sort(), [['tests/a.test.mjs', true], ['tests/b.test.mjs', false]]);
});
