import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { buildUI } from '../scripts/build-ui.mjs';
import { buildLuaData, toLua } from '../scripts/build-lua-data.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);

test('camp forge runs decoupled 0.60s hammer-impact-sparks-SFX choreography and blocks double-upgrade on rapid click / interrupt / page switch', t => {
  const dir = mkdtempSync(join('D:/ai-cache', 'sth-forge-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  buildLuaData('data', join(dir, 'abyss_data.lua'));
  buildUI(dir);
  const lua = require.resolve('fengari-node-cli/src/lua-cli.js');
  const script = `
package.path=${toLua(dir.replaceAll('\\','/')+'/?.lua;src/lua/?.lua;')}..package.path
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Nodes=require('abyss_nodes')
local NodeUI=require('abyss_node_ui')
local Run=require('abyss_run')
local Theme=require('abyss_theme')
assert(Theme.layout.nativeNode.roomMotion.forgeDuration==0.6,'expected 0.60s forge duration')
local sounds={}
local root=F.stage and F.stage() or F.control({name='stage',kind='container',children=F.Layout})
local nodePanel=root:GetChild('nodePanel') or root:GetChild('stage'):GetChild('nodePanel')
local Map=require('abyss_map')
local run=Run.new(F.Data,7)
local map=Map.generate(F.Data,7)
run.phase='map'
local first=Map.available(map)[1]
for _,n in ipairs(map.nodes or {}) do if n.id==first.id then n.type='camp' end end
if map.byId and map.byId[first.id] then map.byId[first.id].type='camp' end
assert(Nodes.enter(run,map,first.id))
assert(run.nodeFlow.type=='camp','expected camp node, got '..tostring(run.nodeFlow.type))
local ui=NodeUI.new(nodePanel,run,map,F.Presentation,'click',function() end,{
  enhancedRooms=true,
  color=F.color,
  imageSource='static',
  sound=function(cue) sounds[#sounds+1]=cue end,
})
ui:setVisible(true)
local targetUid=run.deck[1].uid
local beforeUpgrades=0
for _,c in ipairs(run.deck) do if c.upgraded then beforeUpgrades=beforeUpgrades+1 end end
-- Enter forge picker via real button click, select first card, then click confirm
nodePanel:GetChild('campView'):GetChild('forge'):GetChild('hit').click()
ui.selected=targetUid
ui:render()
local confirmHit=nodePanel:GetChild('confirm'):GetChild('hit')
local ok1,err1=confirmHit.click()
assert(ok1==true,'initial upgrade commit must succeed: '..tostring(ok1)..' '..tostring(err1)..' mode='..tostring(ui.mode)..' picker='..tostring(ui.picker))
assert(ui.presentationBusy==true,'forge choreography should start after commit')
-- State is already committed atomically before impact finishes:
local midUpgrades=0
for _,c in ipairs(run.deck) do if c.upgraded then midUpgrades=midUpgrades+1 end end
assert(midUpgrades==beforeUpgrades+1,'upgrade must commit exactly once immediately')
-- Hammer wind-up phase (t=0.09s): sound has NOT fired yet, icon lifted and rotated back
ui:update(0.09)
local effect=nodePanel:GetChild('roomEffect')
local icon=effect:GetChild('icon')
assert(#sounds==0,'forge SFX must wait for impact beat, not wind-up')
assert(icon.localRotationZ>10,'hammer should wind up during beat 1')
-- Rapid-click 5x during animation MUST NOT double-upgrade
for _=1,5 do
  local okDup=confirmHit.click()
  assert(okDup==false,'rapid click during forge choreography must be rejected')
end
-- Cross impact threshold (t=0.22s): sound fires on impact, sparks visible, micro-shake active
ui:update(0.13)
assert(#sounds==1 and sounds[1]=='forge','forge SFX must fire on impact beat')
assert(effect:GetChild('spark1').visible==true,'sparks must burst on impact')
assert(icon.localRotationZ<0,'hammer should snap forward on impact')
-- Simulate page switch / interrupt mid-animation: cancels cleanly and resets transform
ui:setVisible(false)
assert(ui.presentationBusy==nil,'page switch must cancel presentationBusy cleanly')
assert(effect.anchoredPositionX==0 and effect.anchoredPositionY==0,'cancel must reset shake offset')
assert(icon.localRotationZ==0,'cancel must reset hammer rotation')
-- Re-enter camp and try upgrading again: Nodes must reject any second upgrade!
ui:setVisible(true)
local okAfter,reasonAfter=Nodes.upgrade(run,run.deck[2].uid)
assert(okAfter==false,'re-entering camp after interrupt must not allow a second upgrade: '..tostring(reasonAfter))
local finalUpgrades=0
for _,c in ipairs(run.deck) do if c.upgraded then finalUpgrades=finalUpgrades+1 end end
assert(finalUpgrades==beforeUpgrades+1,'deck must contain exactly one upgrade')
print('FORGE_DECOUPLED_PASS sounds='..#sounds..' upgrades='..finalUpgrades)
`;
  const r = spawnSync(process.execPath, [lua, '-e', script], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stdout + r.stderr + String(r.error ?? ''));
  assert.match(r.stdout, /FORGE_DECOUPLED_PASS sounds=1 upgrades=1/);
});
