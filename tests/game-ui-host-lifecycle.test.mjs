import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {mainWindows,runPair} from './helpers/game-ui-host-equivalence.mjs';
for(const index of [8,9,10])for(const seed of [1,6]){const [from,to]=mainWindows[index];test(`whole Host lifecycle seed ${seed} boundaries ${from}-${to}`,()=>runPair({seed,from,to}));}
for(const caseName of ['attack','turn','lethal','before','after','reentry','notice-retire','notice-reentry'])test(`Host combat feedback completes once: ${caseName}`,()=>{
  const result=runLua('tests/lua/support/host_lifecycle/hotfix_aud03_feedback_completion.lua',{caseName});
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/HOTFIX_AUD03_PASS/);
});
