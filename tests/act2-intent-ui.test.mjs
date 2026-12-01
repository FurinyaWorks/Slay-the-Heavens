import test from 'node:test';
import assert from 'node:assert/strict';
import { runLua } from '../scripts/test-lua.mjs';

test('Act2 enemy intentions describe healing, cleanse and life-drain without changing combat',()=>{
 for(const file of ['act2_intent_ui.lua','act2_intent_ui_slice_2.lua']){
  const result=runLua('tests/lua/'+file,{timeout:30000});
  assert.equal(result.status,0,result.stderr||result.stdout);
  assert.match(result.stdout,/ACT2_INTENT_UI_PASS 7/);
 }
});
