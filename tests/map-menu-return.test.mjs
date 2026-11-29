import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';

test('map menu admission and one-back route previews preserve caller and pointer ownership',()=>{
 const result=runLua('tests/lua/map_menu_return.lua');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/MAP_MENU_RETURN_PASS 2/);
});

for(const [fixture, marker] of [
 ['hotfix_aud01_route_deck', /AUD01_ROUTE_DECK_PASS/],
 ['hotfix_aud06_hidden_map', /AUD06_HIDDEN_MAP_PASS/],
 ['hotfix_aud07_map_position', /AUD07_MAP_POSITION_PASS/],
 ['hotfix_aud08_run_retirement', /AUD08_RUN_RETIREMENT_PASS/],
 ['hotfix_match_retirement', /MATCH_RETRY_RETIREMENT_PASS/],
])test(`map Host regression: ${fixture}`,()=>{
 const result=runLua(`tests/lua/support/${fixture}.lua`);
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,marker);
});
