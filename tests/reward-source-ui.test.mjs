import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
test('normal full-pool reward claims implemented card and atomically refuses a controlled missing definition',()=>{
 const result=runLua('tests/lua/reward_source_ui.lua');
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.match(result.stdout,/REWARD_SOURCE_UI_PASS 2/);
});
test('reward picker animates unchanged faces locally and publishes an updated offer',()=>{
 const result=runLua('tests/lua/support/reward_picker/hotfix_aud04_reward_animation.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/HOTFIX_AUD04_PASS/);
});
for(const caseName of ['lookup','move','focus'])test(`retired reward animation leaves the replacement page alone: ${caseName}`,()=>{
 const result=runLua('tests/lua/support/reward_picker/hotfix_aud04_reward_reentry.lua',{caseName});
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/HOTFIX_AUD04_REENTRY_PASS/);
});
