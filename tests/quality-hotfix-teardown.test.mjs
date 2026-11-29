import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';

test('a refused or throwing page material retirement cannot skip the original UI teardown', () => {
  const result = runLua('tests/lua/quality_hotfix_teardown.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /QUALITY_TEARDOWN_PASS/);
});
