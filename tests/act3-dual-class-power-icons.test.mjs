import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLuaData} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {runLua} from '../scripts/test-lua.mjs';

test('Acts 1–3 powers and Defect orbs render native icons without placeholders', () => {
  buildLuaData();
  buildUI();
  const result = runLua('tests/lua/support/act3_dual_class_power_icons.lua');
  const output = result.stdout + result.stderr;
  assert.equal(result.status, 0, output);
  assert.doesNotMatch(output, /ABYSS_POWER_ICON_MISSING/);
  assert.match(output, /ironclad: \d+ native power icons/);
  assert.match(output, /defect: \d+ native power icons and 4 orb icons/);
});
