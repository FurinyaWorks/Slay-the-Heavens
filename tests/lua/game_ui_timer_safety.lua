-- Real generated controls + production GameUI, with controlled native APIs.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local function finish(ui,root,seconds,waitForResult)
 ui.run.elapsedSeconds=seconds;ui.run.phase='defeat';ui:refresh()
 if waitForResult then waitForResult() end
 return F.statValue(root,'time')
end
local ui,root=F.fixture()
assert(F.start(ui))
assert(finish(ui,root,0)=='00:00','zero is a valid recorded duration, not an unavailable sentinel')
assert(finish(ui,root,62.25)=='01:02')
assert(finish(ui,root,3725.9)=='62:05')
assert(finish(ui,root,864000)=='14400:00','long recorded durations have no arbitrary cap')
for _,value in ipairs({false,'62',-1,math.huge,-math.huge,0/0,1e100})do
 assert(finish(ui,root,value)=='暂不可用','invalid elapsed value must not be formatted: '..tostring(value))
end
assert(finish(ui,root,nil)=='暂不可用')
assert(F.start(ui) and ui.run.elapsedSeconds==0)
ui:update(60.5);ui:update(1.75)
assert(finish(ui,root,ui.run.elapsedSeconds)=='01:02')
ui:update(100);assert(ui.run.elapsedSeconds==62.25,'terminal duration must freeze')
print('TIMER_VALUE_SAFETY_PASS valid zero/minutes, invalid values, terminal freeze, restart')

local GameUI=require('abyss_game_ui')
local canvas=F.control({children=F.Layout})
local host
local signals={}
local originalNew=GameUI.new
GameUI.new=function(...)host=originalNew(...);return host end
script={object=canvas,GetParam=function()return false end,EnableUpdate=function(self,v)self.updating=v end}
Enum={CursorEventType={CursorClick='click'},ImageSource={StaticReference='static'},Device={Mobile='mobile',Controller='controller',MobileController='mobile-controller'}}
Color=setmetatable({},{__call=function(_,r,g,b,a)return {r=r,g=g,b=b,a=a}end})
local actors=F.monsterActors()
package.loaded.abyss_monster_actor_binding={enabled=true,templateIndex=actors.templateIndex,
 containerTemplateIndex=actors.containerTemplateIndex,powerTemplateIndex=actors.powerTemplateIndex}
game={IsTestPlay=function()return false end,GetUICanvasSize=function()return 1280,720 end,
 InstantiateClientUIControl=actors.instantiate,DestroyClientUIControl=actors.destroy,
 GetDevice=function()return 'mobile' end,GetCursorUIPos=function()return 0,0 end,
 ServerSignal=function(name)return {SendSignal=function()signals[#signals+1]=name end}end}
dofile('src/lua/abyss_ui.lua');OnStart();GameUI.new=originalNew
assert(host and script.updating,'actual native public entry must start')
host.seed=42
local nativeRoot=canvas:GetChild('stage');nativeRoot.ui=host
local function finishReveal()
 for _=1,80 do
  if not host.pageReveal:covered() then return end
  OnUpdate(.05)
 end
 error('native page publication never completed')
end
local function startNativeRun()
 finishReveal()
 assert(host:start());finishReveal()
 assert(host:selectCharacter('traveler'));finishReveal()
 assert(host:selectElement('ironclad'));finishReveal()
 assert(host:confirmCharacter())
end
startNativeRun()
local function openingReady()
 -- Both publication gates must settle: the interstitial can finish before the
 -- destination's native page scheduler. Only advance positive time under cover.
 for _=1,80 do
  local opening=host.prologue and host.prologue:covering()
  local page=host.pageReveal and host.pageReveal:covered()
  if not opening and not page then
   assert(host.run and host.run.elapsedSeconds==0,'preparation must not count as playing time')
   return
  end
  OnUpdate(.05)
 end
 error('native opening/page publication never completed')
end
openingReady()
-- Actual OnUpdate path remains internally compatible, but has no verified
-- foreground/background clock guarantee and therefore must not claim accuracy.
OnUpdate(60.5);OnUpdate(1.75)
assert(host.run.elapsedSeconds==62.25,'native fallback must not alter internal accumulation')
assert(finish(host,nativeRoot,62.25,finishReveal)=='暂不可用','unverified native clock must be unavailable even for plausible values')
for _,value in ipairs({0,3074457345,184467440737.0955,math.huge,-1,0/0})do
 assert(finish(host,nativeRoot,value,finishReveal)=='暂不可用','native values must never leak into the timer display')
end
startNativeRun();openingReady();assert(host.run.elapsedSeconds==0)
OnUpdate(3600) -- background/resume-like interval, not a device timing claim
-- Prepare a legal Act 3 map immediately before the final boss. Use the
-- release profile, the real encounter, and an affordable one-hit hand.
for _,option in ipairs({1,2,1})do
 assert(F.click(nativeRoot,'nodePanel','eventView/option'..option));finishReveal()
end
local run,map=host.run,host.map
assert(run.phase=='map' and run.campaignProfile=='release-three-act')
local Run=require('abyss_run')
local Map=require('abyss_map')
local Encounters=require('abyss_encounter_queue')
for _,card in ipairs(F.Combat.copy(run.deck))do assert(Run.removeCard(run,card.uid)) end
assert(Run.obtainCard(run,'bludgeon'))
run.act,run.nodeFlow=3,nil
run.encounters=Encounters.new(run.runSeed,3,run.encounters.monsterRng)
run.bossInitialization,run.encounters=Encounters.initializeBoss(run.encounters,{CROW=true,DONUT=true})
local actThree=Map.generate(run.data,run.runSeed,3,assert(Run.freezeMapContext(run)))
for key in pairs(map)do map[key]=nil end
for key,value in pairs(actThree)do map[key]=value end
while map.floor<49 do assert(Map.choose(map,assert(Map.available(map)[1]).id)) end
run.floor=map.floor
host:refresh();finishReveal()
local boss=assert(F.Nodes.available(run,map)[1])
assert(boss.type=='boss' and boss.floor==50)
assert(host.mapUI:choose(boss.id));finishReveal()
assert(run.phase=='combat' and run.encounterSource=='Time Eater' and not run.nodeFlow.complete)
local battle=run.combat
assert(#battle.enemies==1 and battle.enemies[1].definitionId=='time_eater')
battle.enemies[1].hp=1
host:refresh()
local recorded=run.elapsedSeconds
OnUpdate(nil)
assert(run.elapsedSeconds==recorded and not host.disabled,'missing native delta must preserve time')
OnUpdate(-1)
assert(run.elapsedSeconds==recorded and not host.disabled,'backward native delta must preserve time')
assert(battle.hand[1].cardId=='bludgeon')
host.battleUI:playSlot(1)
assert(host.battleUI.selected==battle.hand[1].uid)
host.battleUI:playSelected(1)
assert(host.battleUI.busy,'lethal play must start real native feedback')
for _=1,500 do
 if not host.battleUI.busy then break end
 OnUpdate(.05)
end
assert(not host.battleUI.busy,'native battle feedback did not complete')
finishReveal()

assert(F.Combat.outcome(battle)=='victory' and run.phase=='reward' and run.victories==1 and #signals==0)
F.click(nativeRoot,'battlePanel','continue');finishReveal()
assert(run.phase=='map' and run.nodeFlow.complete and run.nodeFlow.result=='boss_victory' and #signals==0)
local ending=assert(F.Nodes.available(run,map)[1])
assert(ending.roomKind=='ending' and ending.floor==51 and host.mapUI:choose(ending.id));finishReveal()
assert(run.phase=='victory' and host.mode=='victory' and run.nodeFlow.result=='normal_victory')
assert(F.statValue(nativeRoot,'floor')=='51 / 51')
assert(F.statValue(nativeRoot,'time')=='暂不可用','normal victory must preserve the unavailable time label')
local settle=nativeRoot:GetChild('menuPanel'):GetChild('settle')
assert(settle.visible and F.click(nativeRoot,'menuPanel','settle'),'safe fallback must permit settlement through the result button')
assert(host.settlementRequested and #signals==1 and signals[1]=='ABYSS_WIN')
assert(not settle:GetChild('hit').click() and #signals==1,'repeat input must not send a second win signal')
assert(F.statValue(nativeRoot,'time')=='暂不可用','settlement must preserve the unavailable time label')
print('NATIVE_TIMER_FALLBACK_PASS public OnStart/OnUpdate, defeat fixture, controlled final boss, real rewards and normal victory, one win signal; device NOT_RUN')
