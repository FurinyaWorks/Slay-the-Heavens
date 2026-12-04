import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const child=(root,name)=>(root.controls??root.children).find(control=>control.name===name);
const count=node=>1+(node.children??[]).reduce((sum,control)=>sum+count(control),0);

test('quality embedded combat keeps only the inactive Start labels while standalone can still start',t=>{
  const directory=mkdtempSync(join(tmpdir(),'embedded-combat-start-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  const production=join(directory,'quality'), ordinary=join(directory,'official'), legacy=join(directory,'legacy');
  buildUI(production,undefined,options);
  buildUI(ordinary,undefined,{...options,qualityMaterials:false});
  buildUI(legacy);
  buildLuaData('data',join(directory,'abyss_data.lua'));
  const layout=(directory,name)=>JSON.parse(readFileSync(join(directory,name+'-ui.json'),'utf8'));
  const embedded=directory=>child(child(child(layout(directory,'game'),'stage'),'battlePanel'),'start');
  const standalone=directory=>child(child(layout(directory,'battle'),'stage'),'start');
  const original=embedded(ordinary);
  assert.deepEqual(standalone(production),standalone(ordinary));
  assert.equal(count(standalone(production)),77);
  assert(count(embedded(legacy))>9);
  assert(count(standalone(legacy))>9);
  original.visible=false;
  for(const state of original.children)state.children=[child(state,'label')];
  assert.deepEqual(embedded(production),original);
  assert.equal(count(original),9);

  for(const profile of [production,legacy]){
    const launch=join(profile,'embedded-start-check.lua');
    writeFileSync(launch,`
package.path=${luaString(profile+'/?.lua;'+directory+'/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Battle=require('abyss_battle_ui')
local function create(root,embedded)
    return Battle.new(root,F.Data,F.Presentation,'click',F.withMonsterActors({
        imageSource='static',color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end,
    }),{embedded=embedded})
end
local panel=F.control({children=F.Layout}):GetChild('stage'):GetChild('battlePanel')
local embedded=create(panel,true)
local dormant=panel:GetChild('start')
assert(not dormant.visible and dormant:GetChild('normal'):GetChild('label').text=='启程')
dormant.click()
assert(embedded.run==nil)
embedded:setActive(false);embedded:setActive(true)
assert(not dormant.visible and embedded.run==nil)
local root=F.control({children=${toLua(layout(profile,'battle').controls)}})
local standalone=create(root,false)
local start=root:GetChild('stage'):GetChild('start')
assert(start.visible and start.interactable)
start.click()
assert(standalone.run.phase=='combat' and not start.visible)
print('EMBEDDED_BATTLE_START_PASS')
`);
    const result=runLua(launch);
    assert.ifError(result.error);
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.match(result.stdout,/EMBEDDED_BATTLE_START_PASS/);
  }
});
