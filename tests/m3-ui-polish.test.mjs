import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';

test('first UI batch keeps visual enemy slots, actual target hitboxes, lock colours and original hand-return cancellation aligned',()=>{
  const result=runLua('tests/lua/m3_ui_polish.lua');
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/M3_UI_POLISH_PASS counts=1,2,3,4,5/);
});
