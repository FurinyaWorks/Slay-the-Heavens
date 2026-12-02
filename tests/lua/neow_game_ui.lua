local testStart=dofile('tests/lua/support/game_ui_fixture.lua').start
-- Actual generated GameUI/Nodes/core. Provider values are staged test input;
-- the death below is produced by real end-turn commands, not a forged result.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local SaveStore=require('abyss_save_store')
local function eq(a,b)assert(a==b,tostring(a)..' ~= '..tostring(b))end
local function fixture(seed,provider,prologue,settle,options)
 local canvas=F.control({children=F.Layout});local root=F.Viewport.apply(canvas,1280,720)
 local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',{seed=seed,imageSource='static',
  color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,prologue=prologue==true,readNeowHistory=provider,settle=settle,
  campaign=options and options.campaign,onRunCheckpoint=options and options.onRunCheckpoint})
 root.ui=ui;return ui,root
end
local function nodeClick(root,button)return F.click(root,'nodePanel',button)end
local n=0
local function test(name,fn)fn();n=n+1;print('PASS neow host '..n..' '..name)end
test('unknown first load keeps existing playable opening and displays exact history blocker',function()
 local ui,root=fixture(42);assert(testStart(ui));eq(ui.mode,'map');eq(ui.run.neowStatus,'unavailable')
 eq(ui.run.neowUnavailableReason,'neow_history_unavailable');eq(ui.run.nodeFlow,nil);eq(ui.run.hp,80);eq(ui.run.maxHp,80)
 assert(F.mapControl(root:GetChild('mapPanel'),'notice').text:find('未取得上一局历史',1,true));assert(F.Nodes.available(ui.run,ui.map)[1])
end)
test('normal Start accepts explicit platform mini history and generated buttons return to first legal room',function()
 local calls=0;local ui,root=fixture(42,function(role)calls=calls+1;eq(role,'ironclad');return {bossCount=0}end)
 assert(testStart(ui));eq(calls,1);eq(ui.mode,'node');eq(ui.run.nodeFlow.event.stage,'neow_intro')
 assert(nodeClick(root,'eventView/option1'));assert(nodeClick(root,'eventView/option2'));eq(ui.run.maxHp,88)
 assert(nodeClick(root,'eventView/option1'));eq(ui.mode,'map');eq(ui.run.neowStatus,'complete');eq(ui.map.floor,0)
 local first=F.Nodes.available(ui.run,ui.map)[1];assert(ui.mapUI:choose(first.id));eq(ui.run.phase,'combat')
end)
test('checkpoint waits for real Neow and retries failures without replacing the old save',function()
 local old=fixture(41,nil,nil,nil,{campaign=true});assert(testStart(old,'defect'))
 local bytes,attempts,writes,calls=nil,0,0,0
 local store=SaveStore.new({
  readSlot=function()return bytes end,
  writeSlot=function(_,payload)
   attempts=attempts+1
   if attempts==2 then return false end
   bytes=payload;writes=writes+1;return true
  end,
 })
 local saved=store.saveRunResume(old.run,old.map);assert(saved.ok,saved.reason)
 local oldBytes=bytes
 local ui,root
 ui,root=fixture(42,function()return {bossCount=0}end,nil,nil,{campaign=true,onRunCheckpoint=function(reason,run,map)
  calls=calls+1
  eq(reason,'started')
  eq(run,ui.run);eq(map,ui.map)
  if calls==1 then error('injected callback error') end
  if calls==2 then return false end
  if calls==4 then ui:refresh() end
  return store.saveRunResume(run,map)
 end})
 assert(testStart(ui,'defect'));eq(ui.run.phase,'node');eq(ui.run.nodeFlow.event.id,'neow')
 ui:refresh()
 eq(calls,0);eq(attempts,1);eq(bytes,oldBytes)
 assert(nodeClick(root,'eventView/option1'));assert(nodeClick(root,'eventView/option2'))
 eq(ui.run.phase,'node');eq(calls,0);eq(attempts,1);eq(bytes,oldBytes)
 assert(nodeClick(root,'eventView/option1'))
 eq(ui.run.phase,'map');eq(ui.run.neowStatus,'complete')
 eq(calls,1);eq(attempts,1);eq(bytes,oldBytes)
 local function retryFromIdle(expected)
  for _=1,3 do ui:update(0.125);eq(calls,expected-1) end
  ui:update(0.125)
  assert(calls==expected,'idle GameUI.update did not retry the pending map checkpoint')
 end
 retryFromIdle(2);eq(attempts,1);eq(bytes,oldBytes)
 ui:refresh();ui:refresh();eq(calls,2)
 retryFromIdle(3);eq(attempts,2);eq(writes,1);eq(bytes,oldBytes)
 local restored=store.restoreRunResume(F.Data)
 assert(restored.ok);eq(restored.run.runSeed,old.run.runSeed)
 retryFromIdle(4);eq(attempts,3);eq(writes,2);assert(bytes~=oldBytes)
 restored=store.restoreRunResume(F.Data)
 assert(restored.ok,restored.reason);eq(restored.run.runSeed,ui.run.runSeed)
 eq(restored.run.maxHp,ui.run.maxHp);assert(restored.run.maxHp>old.run.maxHp)
 ui:refresh();ui:update(2);ui:refresh();eq(calls,4);eq(attempts,3);eq(writes,2)
end)
test('approved prologue hands off to the full-source Neow only after its fade',function()
 local ui,root=fixture(4,function()return {bossCount=1}end,true)
 assert(testStart(ui))
 for _=1,80 do if not ui.starting and not ui.prologue:covering()then break end;ui:update(0.05)end
 eq(ui.mode,'node');eq(ui.run.phase,'node');eq(ui.run.nodeFlow.event.id,'neow')
 assert(not ui.prologue:covering() and not root:GetChild('prologuePanel').visible)
 eq(ui.mode,'node');assert(root:GetChild('nodePanel').visible);assert(not root:GetChild('mapPanel').visible)
 assert(nodeClick(root,'eventView/option1'));eq(#ui.run.nodeFlow.event.rewards,4)
 assert(nodeClick(root,'eventView/option1'));eq(ui.nodeUI.picker,'neow_card')
 assert(nodeClick(root,'pickerView/card1'));assert(nodeClick(root,'confirm'));eq(ui.run.deck[1].upgraded,true)
 assert(nodeClick(root,'eventView/option1'));eq(ui.mode,'map')
end)
test('real first-room death creates next-run mini qualification only inside the same host',function()
 local ui,root=fixture(42);assert(testStart(ui));local first=F.Nodes.available(ui.run,ui.map)[1]
 assert(ui.mapUI:choose(first.id));eq(ui.run.phase,'combat')
 for _=1,40 do if ui.run.phase~='combat'then break end;assert(Run.endTurn(ui.run))end
 eq(ui.run.phase,'defeat');eq(ui.run.hp,0);local ended=ui.run;ui:refresh();eq(ui.mode,'defeat')
 assert(testStart(ui));assert(ui.run~=ended);eq(ui.run.neowHistorySource,'session-completed-run');eq(ui.mode,'node')
 assert(nodeClick(root,'eventView/option1'));eq(#ui.run.nodeFlow.event.rewards,2)
 local other=fixture(42);assert(testStart(other));eq(other.run.neowStatus,'unavailable')
end)
test('leaving the level preserves the checkpoint; explicit abandonment retries its notification',function()
 local accepted,abandoned=false,0
 local function checkpoint(reason)
  if reason=='abandoned' then
   abandoned=abandoned+1
   return abandoned>1
  end
 end
 local ui=fixture(42,nil,false,function()return accepted end,{onRunCheckpoint=checkpoint})
 assert(testStart(ui));assert(ui:openExit());local ok=ui:confirmExit();eq(ok,false);eq(ui.run.neowStatus,'unavailable')
 eq(abandoned,0)
 accepted=true;assert(ui:confirmExit());eq(ui.settlementRequested,true)
 ui:refresh();ui:update(1);eq(abandoned,0)
 local other=fixture(42,nil,nil,nil,{onRunCheckpoint=checkpoint})
 assert(testStart(other));eq(other.run.neowStatus,'unavailable')
 assert(other:openMenu() and other:requestNavigation('abandon') and other:confirmNavigation())
 eq(other.run,nil);eq(abandoned,1)
 other:refresh();other:update(0.25);eq(abandoned,1)
 other:update(0.25);other:refresh();other:update(1);eq(abandoned,2)
end)
print('NEOW_GAME_UI '..n..' passed')
