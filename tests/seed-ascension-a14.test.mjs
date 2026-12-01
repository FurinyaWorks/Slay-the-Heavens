import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('seed isolation and cumulative A0–A14 run rules', () => {
  const result = runLua('tests/lua/seed_ascension_a14.lua', { timeout: 180_000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /SEED_ASCENSION_A14 passed/);
});
