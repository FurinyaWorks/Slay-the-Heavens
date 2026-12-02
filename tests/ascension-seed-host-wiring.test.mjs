import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('Character Select and Run host wire Ascension, player seeds and optional callbacks', () => {
  const result = runLua('tests/lua/ascension_seed_host_wiring.lua', { timeout: 180_000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /ASCENSION_SEED_HOST_WIRING passed/);
});
