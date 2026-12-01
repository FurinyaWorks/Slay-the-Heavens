import {historicalCardInputPrelude} from '../tests/helpers/historical-card-input.mjs';
import {runHistoricalStsStyle,historicalStsStyleFixtures} from '../tests/helpers/historical-sts-style-runner.mjs';
import {runHistoricalMonsterUi,historicalMonsterUiFixtures} from '../tests/helpers/historical-monster-ui-runner.mjs';
import { spawnSync } from 'node:child_process';
import {runHistoricalPresentation,historicalPresentationFixtures} from '../tests/helpers/historical-presentation-runner.mjs';
import {frozenBattleHandPrelude} from '../tests/helpers/battle-life-frozen-hand.mjs';
import {eventCombatRoutePrelude} from '../tests/helpers/event-combat-route-input.mjs';
import {v25TextureBindingPrelude} from '../tests/helpers/v25-texture-binding-fixture.mjs';
import { readdirSync, writeFileSync, unlinkSync, mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { resolve, join, dirname, basename } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { luaString, toLua } from './build-lua-data.mjs';
import { battleLayout } from './ui-layout.mjs';
import { partition, timings as runtimeTimings, jsShard, discoverJs } from './ci-shards.mjs';
import { runLuaWorkers, luaSchedulingWeight } from './lua-workers.mjs';
import { luaTimeoutMs } from './ci-timeout-policy.mjs';
import { buildUI } from './build-ui.mjs';

const require = createRequire(import.meta.url);

export function runLua(script = 'tests/lua/combat.lua', { timeout, cwd = process.cwd(), caseName, maxBuffer = 1024 * 1024 } = {}) {
  if (!Number.isSafeInteger(maxBuffer) || maxBuffer <= 0) throw new Error('Lua output buffer must be a positive safe integer');
  if (caseName !== undefined && (typeof caseName !== 'string' || !caseName.trim())) {
    throw new Error('Selected Lua case must have a nonempty name');
  }
  if (resolve(cwd) === resolve(fileURLToPath(new URL('..', import.meta.url))) && historicalMonsterUiFixtures.includes(script.replaceAll('\\', '/'))) return runHistoricalMonsterUi(script, { timeout, cwd, caseName, maxBuffer });
  if (resolve(cwd) === resolve(fileURLToPath(new URL('..', import.meta.url))) && historicalPresentationFixtures.includes(script.replaceAll('\\', '/'))) return runHistoricalPresentation(runLua, script, { timeout, cwd, caseName, maxBuffer });
  if (resolve(cwd) === resolve(fileURLToPath(new URL('..', import.meta.url))) && historicalStsStyleFixtures.includes(script.replaceAll('\\', '/'))) return runHistoricalStsStyle(script, { timeout, cwd, caseName, maxBuffer });
  const cli = require.resolve('fengari-node-cli/src/lua-cli.js');
  // The upstream CLI's positional-script path loses Lua errors' exit status.
  // Its -e path explicitly exits nonzero when dofile raises, including syntax errors.
  const normalizedScript = script.replaceAll('\\', '/');
  // This fixture verifies imported art pools, absent from the default profile.
  // Prepare its own real production profile; never rewrite shared build/lua.
  const artProfile = normalizedScript === 'tests/lua/lowcost_art.lua'
    ? mkdtempSync(join(tmpdir(), 'abyss-lowcost-')) : null;
  const luaPath = (artProfile ? artProfile.replaceAll('\\','/')+'/?.lua;' : '')+'./build/lua/?.lua;./src/lua/?.lua;;';
  const frozenHand = historicalCardInputPrelude(normalizedScript,{cwd}) + frozenBattleHandPrelude(normalizedScript, {cwd})
    + eventCombatRoutePrelude(normalizedScript,{cwd}) + v25TextureBindingPrelude(normalizedScript,{cwd});
  const fixture = ['tests/lua/battle_ui.lua', 'tests/lua/battle_ui_slice_2.lua', 'tests/lua/battle_ui_slice_3.lua',
    'tests/lua/battle_ui_slice_4.lua', 'tests/lua/battle_ui_slice_5.lua',
    'tests/lua/battle_ui_slice_6.lua', 'tests/lua/battle_ui_slice_7.lua']
    .some(path => normalizedScript.endsWith(path));
  const mapProperties = ['map_floor_boundaries.lua', 'map_no_crossings.lua', 'map_treasure_placement.lua']
    .some(name => normalizedScript.endsWith(`tests/lua/${name}`));
  // Default guards include runner overhead and leave generous execution margin.
  // Explicit caller limits, including deliberate timeout probes, stay unchanged.
  const composedHost = normalizedScript.endsWith('tests/lua/game_ui.lua');
  timeout ??= normalizedScript.endsWith('tests/lua/encounter_coverage.lua') || mapProperties ? luaTimeoutMs.veryHeavy : fixture || composedHost ? luaTimeoutMs.heavy : luaTimeoutMs.default;
  const temporary = fixture ? join(tmpdir(), `abyss-ui-test-${randomUUID()}.lua`) : null;
  if (temporary) writeFileSync(temporary, `ABYSS_TEST_LAYOUT=${toLua(battleLayout())}\ndofile(${luaString(resolve(cwd, script))})\n`);
  let result;
  // Mutation checks target one registered original regression. Each child is
  // fresh; ordinary invocations receive no selector and still run every case.
  const selection = caseName === undefined ? '' : `ABYSS_MUTATION_CASE=${luaString(caseName)};`;
  const jawTail = normalizedScript === 'tests/lua/jaw_worm_ai_slice_3.lua' && caseName === undefined
    && resolve(cwd) === resolve(fileURLToPath(new URL('..', import.meta.url)));
  const args = jawTail
    ? [fileURLToPath(new URL('../tests/helpers/jaw-worm-parallel.mjs', import.meta.url)), String(Date.now() + timeout), String(maxBuffer)]
    : [cli, '-e', `${selection}${frozenHand}dofile(${luaString(temporary || resolve(cwd, script))})`];
  try {
    if (artProfile) buildUI(artProfile, undefined, {officialAssets:true,nativePageLifecycle:true});
    result = spawnSync(process.execPath, args, {
    cwd, encoding: 'utf8', timeout, maxBuffer,
    env: { ...process.env, LUA_PATH: luaPath, LUA_PATH_5_3: luaPath, LUA_INIT: '', LUA_INIT_5_3: '' }
  }); } finally {
    if (temporary) unlinkSync(temporary);
    if (artProfile) {
      if (dirname(resolve(artProfile)) !== resolve(tmpdir()) || !basename(artProfile).startsWith('abyss-lowcost-')) throw Error('Unexpected art fixture temporary path');
      rmSync(artProfile, {recursive:true,force:true});
    }
  }
  if (result.error) {
    // Keep the last completed groups visible on timeout in both CLI and node:test.
    // The child is still a failure, with its original error retained as the cause.
    const output = [
      result.stdout ? `\n--- Lua stdout ---\n${result.stdout}` : '',
      result.stderr ? `\n--- Lua stderr ---\n${result.stderr}` : '',
    ].join('');
    throw new Error(`Lua runner failed (${script}, ${timeout} ms): ${result.error.message}${output}`, { cause: result.error });
  }
  if (result.signal) throw new Error(`Lua runner terminated by ${result.signal}`);
  return result;
}

export function shardLuaScripts(scripts, value, timings = runtimeTimings, workers = 1) {
  if (![1, 2].includes(workers)) throw new Error('Lua workers must be 1 or 2');
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(String(value));
  const index = Number(match?.[1]), count = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index > count || count > 64) {
    throw new Error('Lua shard must be i/n with integers 1 <= i <= n <= 64');
  }
  if (!Array.isArray(scripts) || scripts.some(script => typeof script !== 'string' || !script)
      || new Set(scripts).size !== scripts.length) throw new Error('Lua fixtures must be unique nonempty paths');
  const safetyWeight = script => timings.lua?.[script] ?? timings.unknownLuaMs;
  const weight = script => timings.luaShard?.[script] ?? safetyWeight(script);
  if (scripts.some(script => [weight(script), safetyWeight(script)].some(value => !Number.isFinite(value) || value <= 0))) {
    throw new Error('Lua scheduling weights must be positive finite milliseconds');
  }
  // Balance against the exact weighted JS plan preceding the raw Lua suite.
  // Explicit injected timings keep the diagnostic API's initial-load contract.
  const initial = timings === runtimeTimings ? jsShard(discoverJs(), value, 'win32').loads
    : timings.windowsJsShardMs?.length === count ? timings.windowsJsShardMs : undefined;
  if (initial?.some(load => !Number.isFinite(load) || load < 0)) throw new Error('Invalid initial shard loads');
  // An exclusive fixture occupies both potential worker slots. Balance its
  // full cost, while short fixtures retain the benefit of the two-worker pool.
  // Calibration changes placement, never the worker pool's deadline safety
  // classification. A measured short fixture must not unlock old exclusives.
  const weights = Object.fromEntries(scripts.map(script => [script,
    weight(script) * luaSchedulingWeight(safetyWeight(script), workers) / safetyWeight(script)]));
  return partition(scripts, value, weights, luaSchedulingWeight(timings.unknownLuaMs, workers), initial?.map(load => load * workers)).files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let script, shard;
    let workers = 1, workersSeen = false;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--workers') {
        if (workersSeen || !/^[12]$/.test(args[i + 1] ?? '')) throw new Error('Lua workers must be 1 or 2 and specified once');
        workers = Number(args[++i]); workersSeen = true;
      } else if (args[i] === '--shard' && shard === undefined) shard = args[++i] ?? '';
      else if (args[i].startsWith('-') || script !== undefined) throw new Error('Usage: test-lua.mjs [script.lua] [--shard i/n] [--workers 1|2]');
      else script = args[i];
    }
    if (shard !== undefined && script !== undefined) throw new Error('Lua sharding cannot be combined with a single script');
    if (shard !== undefined && process.env.STH_FULL_COVERAGE_VARIANT) {
      // The collector owns this shard's single test execution and returns the worker's exit status.
      const { STH_FULL_COVERAGE_VARIANT: variant, ...env } = process.env;
      const cli = fileURLToPath(new URL('./check-lua-coverage.mjs', import.meta.url));
      const child = spawnSync(process.execPath, [cli, '--capture-shard', shard, '--workers', String(workers),
        '--variant', variant], { env, stdio: 'inherit' });
      if (child.error) throw child.error;
      process.exit(child.status ?? 1);
    }
    let scripts = script ? [script] : readdirSync('tests/lua')
      .filter(file => file.endsWith('.lua')).sort().map(file => `tests/lua/${file}`);
    if (!scripts.length) throw new Error('No Lua test files discovered');
    if (shard !== undefined) {
      scripts = shardLuaScripts(scripts, shard, runtimeTimings, workers);
      console.log(`Lua shard ${shard}: ${scripts.length} fixtures`);
    }
    if (workers === 2 && scripts.length) {
      process.exitCode = await runLuaWorkers(scripts, { cli: process.argv[1], weights: runtimeTimings.lua });
    } else for (const script of scripts) {
      const startedAt = Date.now();
      try {
        const result = runLua(script);
        process.stdout.write(result.stdout);
        process.stderr.write(result.stderr);
        if (result.status !== 0) process.exitCode = result.status ?? 1;
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      } finally {
        console.log(`Lua fixture ${script}: ${Date.now() - startedAt} ms`);
      }
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
