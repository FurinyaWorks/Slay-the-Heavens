import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('native v1 slot contracts, recovery, and deterministic continuation', () => {
  const result = runLua('tests/lua/native_save_v1.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /NATIVE_SAVE_V1 15 passed/);
  assert.equal(result.stdout.match(/^BYTES .+ [1-9]\d*$/gm)?.length, 5);
});

test('production Geo checkpoints preserve the default loadout and explicit v1 saves', () => {
  const result = runLua('tests/lua/native_save_geo_identity.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /NATIVE_SAVE_GEO_IDENTITY 5 passed/);
});
