import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {gameLayout} from '../../scripts/game-ui-layout.mjs';
import {nativeTheme} from '../../scripts/native-ui-theme.mjs';
import {officialAssetsTheme,applyOfficialAssets} from '../../scripts/official-assets-layout.mjs';
import {buildUiTheme} from '../../scripts/build-ui-theme.mjs';
import {buildLuaData} from '../../scripts/build-lua-data.mjs';
import {runLua} from '../../scripts/test-lua.mjs';
const child=(n,name)=>(n.children??n.controls??[]).find(c=>c.name===name);
const all=n=>[n,...(n.children??n.controls??[]).flatMap(all)];
test('distinct shipped powers have distinct native icon identities',()=>{
 const theme=JSON.parse(readFileSync('data/presentation/ui_theme.json'));
 const statuses=JSON.parse(readFileSync('data/statuses.json')).statuses;
 const seen=new Map();
 for(const id of ['shackled','panache','no_block','intangible','magnetism','mayhem','sadistic_nature','colorless_bomb'])statuses.push({id});
 for(const s of statuses){const icon=theme.icon.status[s.id],id=icon.id??icon;
  assert.ok(!seen.has(id),s.id+' shares icon with '+seen.get(id));seen.set(id,s.id);}
});
test('official blocked card dims its face while cost material and numeral paint above the veil',()=>{
 const tree=gameLayout();applyOfficialAssets([tree],officialAssetsTheme(nativeTheme));
 for(const face of all(tree).filter(n=>/^card\d+$/.test(n.name)&&child(n,'blockedVeil'))){
  const names=face.children.map(n=>n.name),veil=names.indexOf('blockedVeil');
  assert.ok(names.indexOf('stsReferenceCost')>veil,'cost material must paint above disabled veil');
  assert.ok(names.indexOf('cost')>veil,'cost numeral must paint above disabled veil');
  assert.ok(names.indexOf('stsReferenceChrome')<veil,'face must be dimmed');
 }
});
test('STS1 reference keeps the complete orb material dimmed at zero and restores it on recharge',()=>{
 buildLuaData();mkdirSync('build/lua',{recursive:true});
 writeFileSync('build/visual-theme.json',JSON.stringify(officialAssetsTheme(nativeTheme)));
 mkdirSync('build/visual-test',{recursive:true});
 buildUiTheme('build/visual-theme.json','data','build/visual-test/abyss_theme.lua');
 mkdirSync('build/visual-test',{recursive:true});
 writeFileSync('build/visual-test/energy.lua',`package.path='build/visual-test/?.lua;build/lua/?.lua;src/lua/?.lua;'..package.path
local nodes={}
local function node(name)
 local c={name=name,visible=true,children={}}
 function c:GetChild(n)if not self.children[n]then self.children[n]=node(n)end;return self.children[n]end
 function c:SetVisible(v)self.visible=v end
 return c
end
local function get(n)if not nodes[n]then nodes[n]=node(n)end;return nodes[n]end
local owner={data={rules={player={energyPerTurn=3}}}}
local host={options={},platform={mobileRunHud=false}}
local writers=require('abyss_battle_render_hud').install(owner,nil,host,{child=get,label=function(n,v)get(n).text=v end,show=function(n,v)get(n):SetVisible(v)end,tint=function(c,v)c.tint=v end,ink=function(c,v)c.ink=v end})
local frame={battle={energy=3,exhaust={}},fighting=true}
writers.renderEnergy(frame)
local chrome=get('energyIcon'):GetChild('v25Chrome')
assert(chrome.visible)
frame.battle.energy=0;writers.renderEnergy(frame)
assert(chrome.visible,'STS1 empty orb keeps its complete material, rather than dropping its decoration')
local Theme=require('abyss_theme')
for name,active in pairs(Theme.officialAssets.energyOrb.charged)do
 local part=chrome:GetChild(name);assert(part.visible)
 local empty=part.tint;assert(empty and empty.r+empty.g+empty.b<active.r+active.g+active.b,'empty material must be visibly dimmer: '..name)
end
assert(not get('energyIcon'):GetChild('light').visible)
assert(get('energy').text=='0/3')
frame.battle.energy=5;writers.renderEnergy(frame)
assert(chrome.visible and get('energyIcon'):GetChild('light').visible)
assert(get('energy').text=='5/3' and frame.battle.energy==5)
for name,active in pairs(Theme.officialAssets.energyOrb.charged)do
 local tint=chrome:GetChild(name).tint
 assert(tint.r==active.r and tint.g==active.g and tint.b==active.b,'charged material must restore: '..name)
end
print('ENERGY_VISUAL_READONLY_PASS')`);
 const r=runLua('build/visual-test/energy.lua');assert.equal(r.status,0,r.stdout+r.stderr);
});
