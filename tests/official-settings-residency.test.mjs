import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString} from '../scripts/build-lua-data.mjs';
import {nativeAudioBuildArgs} from '../scripts/build-native-audio-game.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const child=(box,name)=>(box.controls??box.children).find(c=>c.name===name);
const count=node=>1+(node.children??[]).reduce((sum,c)=>sum+count(c),0);
function menuAt(directory){
  const layout=JSON.parse(readFileSync(join(directory,'game-ui.json'),'utf8'));
  return child(child(layout,'stage'),'runMenu');
}

test('quality settings strip hidden action artwork and keep every preset receiver',t=>{
  const root=mkdtempSync(join(tmpdir(),'settings-residency-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const target=join(root,'quality'), official=join(root,'official'), legacy=join(root,'legacy');
  const {options}=nativeAudioBuildArgs(['base.gil','--work-key=offline-candidate']);
  buildUI(target,undefined,options);
  buildUI(official,undefined,{...options,qualityMaterials:false});
  buildUI(legacy);
  buildLuaData('data',join(root,'abyss_data.lua'));
  const expected=menuAt(official);
  const prior=count(expected);
  for(const name of ['map','abandon']){
    const control=child(expected,name), hit=child(control,'hit');
    assert.equal(control.visible,false);
    assert.equal(hit.kind,'presetButton');
    for(const state of hit.children){
      const label=child(state,'label');
      assert.ok(state.children.length>1&&label);
      state.children=[label];
    }
    assert(child(child(menuAt(legacy),name),'hit').children.every(state=>state.children.length>1));
  }
  assert.deepEqual(menuAt(target),expected);
  assert.equal(prior-count(expected),136);

  for(const [directory,compact] of [[target,true],[legacy,false]]){
    const entry=join(directory,'settings-residency.lua');
    writeFileSync(entry,`
package.path=${luaString(directory+'/?.lua;'+root+'/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local nav=require('abyss_game_ui_navigation_view')
local ui=F.control({children=F.Layout}):GetChild('stage'):GetChild('runMenu')
local compact=${compact}
local host={run={phase='map'},mode='map',exitOpen=true,menuOpen=true}
local function visible(name)return ui:GetChild(name).visible end
local function paint(route,quality)
    nav.runMenu(host,ui,route,quality)
    if compact then assert(not visible('map')and not visible('abandon')and not visible('dismissHint'))end
end
paint(true)
assert(visible('resume') and visible('mainMenu') and visible('quit'))
assert(visible('map')==not compact and visible('abandon')==not compact)
assert(ui:GetChild('mainMenu'):GetChild('hit').interactable)
host.routeOpen=true
paint(false)
assert(not visible('map'))
assert(visible('quit')==not compact)
host.routeOpen=false;host.sessionPaused=true
paint(false)
assert(not visible('mainMenu') and not ui:GetChild('mainMenu'):GetChild('hit').interactable)
host.sessionPaused=false;host.characterOpen=true
paint(true)
host.characterOpen=false;host.settlementRequested=true
paint(false)
assert(not visible('mainMenu'))
host.settlementRequested=false;host.run=nil;host.mode='menu'
paint(false)
assert(not visible('mainMenu') and visible('resume'))
if not compact then
    assert(ui:GetChild('abandon'):GetChild('hit'):GetChild('normal'):GetChild('label').text=='退出游戏')
end
print('SETTINGS_RESIDENCY_PASS')
`);
    const result=runLua(entry);
    assert.ifError(result.error);
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.match(result.stdout,/SETTINGS_RESIDENCY_PASS/);
  }
});
