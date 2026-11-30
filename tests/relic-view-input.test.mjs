import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {runLua} from '../scripts/test-lua.mjs';
import {mkdtempSync,mkdirSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {beforeReleaseEnemyClearance,releaseEnemyClearanceStage} from './helpers/release-enemy-clearance-source.mjs';
import {chapterBattleSceneReader} from './helpers/chapter-battle-scene-source.mjs';
import {exactSourceMatches} from './helpers/source-fingerprint.mjs';

test('relic paging theme restores the exact prior clearance input for historical reads',()=>{
 const path='data/presentation/ui_theme.json';
 const source=readFileSync(path,'utf8');
 const prior=beforeReleaseEnemyClearance(path,source);
 assert(exactSourceMatches(prior,{
  sha256:'ecffd748962d2e8193599992639ab8ccc43018fd6ff2c7252c85a48ea31fdfb8',
  gitBlob:'20e31d0c2b6d65d97fabbe16606f1d7ddbd8ccce',
 }));
 const lf=source.replaceAll('\r\n','\n');
 assert.equal(releaseEnemyClearanceStage(path,lf),'current');
 const crlf=lf.replaceAll('\n','\r\n');
 assert.equal(beforeReleaseEnemyClearance(path,crlf),prior.replaceAll('\r\n','\n').replaceAll('\n','\r\n'));
 assert.deepEqual(beforeReleaseEnemyClearance(path,Buffer.from(source)),Buffer.from(prior));
 for(const bad of [lf+'\n',lf.replace('\n','\r\n'),lf.replace('[-583, 270]','[-582, 270]')]){
  assert.equal(beforeReleaseEnemyClearance(path,bad),bad);
  assert.equal(releaseEnemyClearanceStage(path,bad),undefined);
 }
 const historical=chapterBattleSceneReader(path,source,owner=>readFileSync(owner,'utf8'));
 assert.equal(historical.read(path,'utf8'),historical.source);
 assert.throws(()=>chapterBattleSceneReader(path,source,()=>lf+'\n'),/combined linked owner identity/);
});

test('relic pointer opens, pages, and closes without reopening on a stale close',()=>{
  buildLuaData();buildUI();
  const result=runLua('tests/lua/relic_view_input.lua');
  assert.equal(result.status,0,result.stderr+result.stdout);
  assert.match(result.stdout,/RELIC_POINTER_PASS/);
  assert.match(result.stdout,/RELIC_PAGING_GEOMETRY_PASS 12 slots 4 painted pages/);
});

test('official generated relic HUD shares geometry, hover and owned details across run pages',t=>{
  const parent=resolve('.artifacts/test-tmp');mkdirSync(parent,{recursive:true});
  const directory=mkdtempSync(join(parent,'relic-hud-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  buildLuaData('data',join(directory,'abyss_data.lua'));
  buildUI(directory,undefined,{officialAssets:true});
  const modules=readdirSync(directory).filter(n=>n.endsWith('.lua')).map(n=>n.slice(0,-4));
  const script=`local generated=${luaString(directory.replaceAll('\\','/'))}
package.path=generated..'/?.lua;src/lua/?.lua'
for _,name in ipairs(${toLua(modules)})do package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))end
dofile('tests/lua/relic_view_input.lua')
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Relics=require('abyss_relic_view_ui')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local platform={imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
local run={data=F.Data,phase='reward',relics={'blue_candle','anchor'},relicCounters={},
 rewards={relics={{sourceId='Blue Candle',claimed=false}}}}
local rewards=root:GetChild('battlePanel'):GetChild('potionHelp')
local row=rewards:GetChild('relicReward1')
local writer=require('abyss_battle_details').install({run=run},{},{platform=platform},{
 child=function(name)return rewards:GetChild(name)end,
 tint=function(c,tone)c.imageColor=tone end,ink=function(c,tone)c.fontColor=tone end,
})
local states={'normal','hover','pressed','disabled'}
local setters={}
local function rejectImage()return false end
local function expectHidden(owner,name)
 assert(not owner:GetChild(name..'Art').visible and not owner:GetChild(name).visible,
  'unavailable candle art must not show the treasure image')
end
local function expectCandle(owner,name)
 local art=owner:GetChild(name..'Art')
 assert(art.visible and not owner:GetChild(name).visible)
 for i,id in ipairs({100002,100001,100001,100001,100001,100003,100002})do
  local shape=art:GetChild('shape'..(i-1))
  assert(shape.visible and shape.imageId==id,'the seven approved candle shapes must return with the asset')
 end
end
for _,state in ipairs(states)do
 local shape=row:GetChild(state):GetChild('rewardIconArt'):GetChild('shape0')
 setters[state]=shape.SetImage;shape.SetImage=rejectImage
end
writer.button('relicReward1',true,false,'蓝蜡烛')
for _,state in ipairs(states)do
 local part=row:GetChild(state)
 expectHidden(part,'rewardIcon');assert(part:GetChild('label').text=='蓝蜡烛')
end
assert(not run.rewards.relics[1].claimed,'the unavailable art does not claim the reward')
run.rewards.relics[1].sourceId='anchor';writer.button('relicReward1',true,false,'石锚')
for _,state in ipairs(states)do
 local part=row:GetChild(state)
 local icon=part:GetChild('rewardIcon')
 assert(icon.visible and icon.imageId==105065,'the next reward restores its own atlas image')
 part:GetChild('rewardIconArt'):GetChild('shape0').SetImage=setters[state]
end
run.rewards.relics[1].sourceId='blue_candle';writer.button('relicReward1',true,false,'蓝蜡烛')
for _,state in ipairs(states)do expectCandle(row:GetChild(state),'rewardIcon')end
local bar,panel=root:GetChild('relicBar'),root:GetChild('relicPanel')
local view=Relics.new(panel,bar,'click',platform,function()return '遗物说明'end)
run.phase='map'
local detail=panel:GetChild('single')
local lookup=detail.GetChild
function detail:GetChild(name)
 if name=='iconArt'then return nil end
 return lookup(self,name)
end
assert(view:open(run,1));local icon=detail:GetChild('icon')
assert(not icon.visible and detail:GetChild('name').text=='蓝蜡烛' and detail:GetChild('description').text=='遗物说明')
assert(view:turn(1));assert(icon.visible and icon.imageId==105065,'a reused detail without an art pool must restore Anchor')
assert(view:close())
local slot=bar:GetChild('slot1')
local barIcon=slot:GetChild('icon')
local shape=slot:GetChild('iconArt'):GetChild('shape0')
local setImage=shape.SetImage
shape.SetImage=rejectImage
view:refreshBar(run,true);expectHidden(slot,'icon')
view:refreshBar(run,true);expectHidden(slot,'icon')
local setVisible=barIcon.SetVisible
local reentered=false
function barIcon:SetVisible(show)
 if not show and not reentered then
  reentered=true;run.relics[1]='anchor';view:refreshBar(run,true)
  assert(self.visible and self.imageId==105065,'the new owner displays Anchor inside the native callback')
 end
 return setVisible(self,show)
end
view:refreshBar(run,true)
assert(reentered and barIcon.visible and barIcon.imageId==105065,'the late candle write must not hide the new owner')
local function reenterCandle(expect)
 run.relics[1]='blue_candle';view:refreshBar(run,true);expect(slot,'icon')
 run.relics[1]='anchor'
 reentered=false
 function barIcon:SetVisible(show)
  if show and self.imageId==105065 and not reentered then
   reentered=true;run.relics[1]='blue_candle';view:refreshBar(run,true);expect(slot,'icon')
  end
  return setVisible(self,show)
 end
 view:refreshBar(run,true)
 barIcon.SetVisible=setVisible
 assert(reentered and barIcon.imageId==102028,'the latest candle owns the reused slot')
 expect(slot,'icon')
end
barIcon.SetVisible=setVisible
reenterCandle(expectHidden)
shape.SetImage=setImage
run.relics[1]='anchor';view:refreshBar(run,true)
reenterCandle(expectCandle)
print('BLUE_CANDLE_ART_FALLBACK_PASS')`;
  const require=createRequire(import.meta.url);
  const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',script],{
    encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''},
  });
  assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
  assert.match(result.stdout,/RELIC_HUD_FEEDBACK_PASS/);
  assert.match(result.stdout,/RELIC_PAGING_GEOMETRY_PASS 25 slots 4 painted pages/);
  assert.match(result.stdout,/BLUE_CANDLE_ART_FALLBACK_PASS/);
});
