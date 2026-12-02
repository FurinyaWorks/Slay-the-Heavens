import assert from 'node:assert/strict';
import test from 'node:test';
import { runLua } from '../scripts/test-lua.mjs';

test('Ineffa presentation preserves the canonical Defect loadout and admission', () => {
  const result = runLua('tests/lua/ineffa_identity.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /INEFFA_IDENTITY_PASS/);
});
