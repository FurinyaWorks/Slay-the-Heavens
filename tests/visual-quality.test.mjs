import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';

test('visual quality resolves native device classes and restores the usable owner on failure', () => {
  const result=runLua('tests/lua/visual_quality.lua');
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/VISUAL_QUALITY_PASS/);
});

test('existing settings defer a mobile choice in combat and apply it on return to the title', () => {
  const result=runLua('tests/lua/visual_quality_menu.lua');
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/VISUAL_QUALITY_MENU_PASS/);
});
