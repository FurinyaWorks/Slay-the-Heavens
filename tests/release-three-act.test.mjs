import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runLua } from '../scripts/test-lua.mjs';

test('release-three-act profile completes 3-act ironclad + defect runs, gates Act 4 off, and passes Act 3 battle scenes', () => {
  const result = runLua('tests/lua/release_three_act_profile.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /RELEASE_THREE_ACT_PROFILE_PASS 7/);
});

test('all three Act 3 bosses complete via real card plays and both alternate bosses settle in release-three-act', () => {
  const result = runLua('tests/lua/act3_boss_complete_fights.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /ACT3_BOSS_COMPLETE_FIGHTS_PASS 3/);
  assert.match(result.stdout, /TASK62_CONTROLLED_BOSS_SETTLEMENTS_PASS 2/);
});

test('abyss_game_ui_view does not clamp chapterBattleScene act to 2', () => {
  const source = readFileSync('src/lua/abyss_game_ui_view.lua', 'utf8');
  const start = source.indexOf('local function battleSceneKey');
  const end = source.indexOf('local function officialBackdropKey');
  assert.ok(start >= 0 && end > start, 'battleSceneKey helper exists');
  const block = source.slice(start, end);
  assert.doesNotMatch(block, /math\.min\s*\(\s*2\s*,\s*act\s*\)/);
});
