import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {scenarios,windows,runPair} from './helpers/game-ui-host-equivalence.mjs';
for(const kind of ['overlays', 'egg'])for(const [from,to]of windows(scenarios[kind]))test(`whole Host ${kind} boundaries ${from}-${to}`,()=>runPair({scenario:'short-'+kind,from,to}));
for(const caseName of ['menu','potion','pile','deck'])test(`recovery retains the active intent: ${caseName}`,()=>{
 const result=runLua('tests/lua/support/host_lifecycle/hotfix_aud12_choice_retry.lua',{caseName});
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,new RegExp(`AUD12_CHOICE_RETRY_PASS ${caseName}`));
});
