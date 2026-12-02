import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('native achievements enforce the Act 3 catalog and settlement contract', () => {
  const result = runLua('tests/lua/native_achievements.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /LUA_NATIVE_ACHIEVEMENTS_PASS 13/);
});
