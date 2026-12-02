import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildUI } from '../scripts/build-ui.mjs';

const require = createRequire(import.meta.url);

test('MonsterArt.tint and LowCostArt.pose eliminate 108-frame fade write storms and release cached handles on teardown', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'abyss-tint-storm-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  buildUI(out, undefined, { officialAssets: true, nativePageLifecycle: true });
  const luaPath = `${out.replaceAll('\\', '/')}/?.lua;./build/lua/?.lua;./src/lua/?.lua;;`;
  const result = spawnSync(
    process.execPath,
    [require.resolve('fengari-node-cli/src/lua-cli.js'), '-e', "dofile('tests/lua/support/monster_tint_write_storm.lua')"],
    {
      encoding: 'utf8',
      timeout: 30_000,
      env: { ...process.env, LUA_PATH: luaPath, LUA_PATH_5_3: luaPath, LUA_INIT: '', LUA_INIT_5_3: '' },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /MONSTER_ART_STORM_PASS/);
  assert.match(result.stdout, /LOWCOST_ART_STORM_PASS/);
  for (const line of result.stdout.split(/\r?\n/).filter(l => /_STORM_PASS|^LOWCOST_ART_VISIBILITY /.test(l))) {
    console.log(line);
  }
});
