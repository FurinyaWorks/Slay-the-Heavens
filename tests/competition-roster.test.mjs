import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {resolve} from 'node:path';

for (const [name, marker] of [
  ['run', 'COMPETITION_ROSTER_RUN_PASS 4'],
  ['ui', 'COMPETITION_ROSTER_UI_PASS'],
]) test(`competition roster ${name} permits public Geo, keeps development Raiden and rejects unavailable effective identities`, () => {
  const result=runLua(`tests/lua/competition_roster_${name}.lua`);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.ok(result.stdout.includes(marker),result.stdout);
});
test('current competition roster rejects stale touches across shared starter browsing and resize',()=>{
  const result=runLua(resolve('tests/lua/competition_roster_ui.lua'));
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/COMPETITION_ROSTER_UI_PASS native controls\/direct config\/touch\/stale confirm/);
});
test('native startup failure lifecycle covers competition Geo and retained full-source Watcher',()=>{
  const result=runLua('tests/lua/game_ui_classes_failure.lua');
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/GAME_UI_CLASSES_FAILURE_PASS 7/);
});
