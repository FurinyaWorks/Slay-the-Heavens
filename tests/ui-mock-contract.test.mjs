import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {luaString} from '../scripts/build-lua-data.mjs';
import {randomUUID} from 'node:crypto';

test('real UI mock factories share public argument contracts and preserve scene isolation',()=>{
  const result=runLua('tests/lua/ui_mock_contract.lua');
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/UI_MOCK_CONTRACT_PASS 6/);
});

test('native grid destruction invalidates handles and deck consumers survive refresh and viewport churn',()=>{
  const result=runLua('tests/lua/grid_lifecycle_contract.lua');
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/GRID_LIFECYCLE_CONTRACT_PASS 3/);
});

function runDeckLifecycleControl(prelude){
 const entry=`build/deck-lifecycle-mutant-${randomUUID()}.lua`;
 writeFileSync(entry,`${prelude}\ndofile('tests/lua/deck_item_lifecycle.lua')\n`,{flag:'wx'});
 try{
  const result=runLua(entry);
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.doesNotMatch(result.stdout,/DECK_ITEM_LIFECYCLE_PASS/);
  return result.stderr;
 }finally{unlinkSync(entry);}
}

test('native lifecycle gate detects removal of the production dead-item guard',()=>{
 const source=readFileSync('src/lua/abyss_deck_ui.lua','utf8');
 const anchor='if control.alive==false then';
 assert.equal(source.split(anchor).length,2,'one production lifetime boundary');
 const mutant=source.replace(anchor,'if false then');
 const failure=runDeckLifecycleControl(`ABYSS_DECK_LIFECYCLE_MUTANT=${luaString(mutant)}`);
 assert.match(failure,/deck update failed during native item retirement: .*GetChild.*invalid object/);
});

test('native lifecycle gate rejects a fixture that reuses every retired cell',()=>{
 const failure=runDeckLifecycleControl(`
local loadFile=dofile
function dofile(path)
 local loaded=loadFile(path)
 if path=='tests/lua/support/game_ui_fixture.lua' then
  local fixture=loaded.fixture
  function loaded.fixture(...)
   local host,root=fixture(...)
   local grid=root:GetChild('deckPanel'):GetChild('grid')
   local refresh=grid.RefreshItems
   function grid:RefreshItems(...)
    self.destroyOnRefresh=false
    return refresh(self,...)
   end
   return host,root
  end
 end
 return loaded
end`);
 assert.match(failure,/fixture must actually destroy calibration item/);
});
