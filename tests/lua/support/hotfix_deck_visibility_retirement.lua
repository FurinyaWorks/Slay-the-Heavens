local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local function check(name,body)
 if not ABYSS_VISIBILITY_CASE or ABYSS_VISIBILITY_CASE==name then body()end
end

-- A page setter may commit a new encounter before reporting its native error.
-- Track the old native handles themselves so losing the lookup cannot hide a leak.
local function actorHandles(actor,handles)
 handles[#handles+1]=actor
 for _,child in ipairs(actor:GetChildren())do actorHandles(child,handles) end
 return handles
end
local function liveHandles(handles)
 local live=0
 for _,handle in ipairs(handles)do if handle.alive then live=live+1 end end
 return live
end
-- Each scenario returns the Host to a mounted active battle. Reuse the native
-- scene across these transitions, just as a player would across encounters.
local projection,scene,stage,actorApi
local function projectedBattle()
 if not projection then
  scene=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
  actorApi=F.monsterActors()
  projection=F.GameUI.new(scene,F.Data,F.Presentation,'click',{seed=1,monsterActors=actorApi,deckBrowser=F.deckBrowser(),
   imageSource='static',color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end})
  scene.ui=projection
  assert(F.start(projection));assert(Run.startCombat(projection.run,'raven_adept_solo'));projection:refresh()
  stage=scene:GetChild('battlePanel')
 end
 assert(projection.battleUI.active and not projection.deckUI.visible)
 return projection,scene,stage,F.actorControl(stage,'enemy1')
end
for _,replacement in ipairs({'battle','run'})do
 for _,timing in ipairs({'before','during'})do
  check('superseded-'..replacement..'-'..timing,function()
   local host,root,panel,actor=projectedBattle()
   local run,battle=host.run,host.run.combat
   if replacement=='battle' then
    battle=F.Combat.new(F.Data,{enemies={'raven_adept'},deck={'strike'},seed=42})
   else
    run=Run.new(F.Data,2);run.phase='combat';run.combat=battle
   end
   local function replace()
    host.run,host.battleUI.run=run,run
    run.combat=battle
   end
   local old=actorHandles(actor,{})
   local map=root:GetChild('mapPanel');local setter=map.SetVisible;local marker={}
   if timing=='before' then replace()end
   map.SetVisible=function()
    if timing=='during' then replace()end
    error(marker)
   end
   local ok,why=pcall(host.openDeck,host);assert(not ok and why==marker)
   assert(liveHandles(old)==0,'superseded actor handles survived map failure: '..liveHandles(old)..'/'..#old)
   assert(not host.battleUI.active and host.deckUI.visible)
   ok,why=pcall(host.refresh,host);assert(not ok and why==marker and liveHandles(old)==0)
   map.SetVisible=setter
   -- A Run replacement during the callback invalidates the old Run's deck on refresh.
   if host.deckUI.visible then assert(host:closeDeck()) else host:refresh() end
   local current=F.actorControl(panel,'enemy1')
   assert(current~=actor and current.alive and current.visible)
   assert(host.battleUI.viewRun==run and host.battleUI.viewBattle==battle)
   print('CASE superseded '..replacement..' '..timing..' native handles '..#old..' -> '..liveHandles(old))
  end)
 end
end

for _,replacement in ipairs({'run','battle'})do
 check('superseded-reentry-'..replacement,function()
  local host,root,panel,old=projectedBattle()
  local run,battle=host.run,host.run.combat
  local map=root:GetChild('mapPanel');local setter=map.SetVisible;local marker={}
  local current
  map.SetVisible=function()
   map.SetVisible=setter
   if replacement=='run' then
    run=Run.new(F.Data,2);run.phase='combat';host.run,host.battleUI.run=run,run
   else
    battle=F.Combat.new(F.Data,{enemies={'raven_adept'},deck={'strike'},seed=42})
   end
   run.combat=battle
   assert(host:closeDeck());current=F.actorControl(panel,'enemy1');error(marker)
  end
  local ok,why=pcall(host.openDeck,host);assert(not ok and why==marker)
  assert(not old.alive and old~=current,'new Run/Battle inherited superseded actor')
  assert(host.battleUI.active and host.battleUI.viewRun==run and host.battleUI.viewBattle==battle)
  assert(current.alive and current.visible and F.actorControl(panel,'enemy1')==current,
   'failed outer cover destroyed the newly painted battle')
 end)
end

check('retirement-retry',function()
 local host,root,panel,old=projectedBattle()
 local battle=F.Combat.new(F.Data,{enemies={'raven_adept'},deck={'strike'},seed=42})
 local map=root:GetChild('mapPanel');local mapSetter=map.SetVisible;local marker={}
 local rejected,why
 map.SetVisible=function()
  map.SetVisible=mapSetter;host.run.combat=battle
  local set=old.SetVisible
  old.SetVisible=function(self,value)
   old.SetVisible=set;rejected,why=pcall(host.closeDeck,host);set(self,value)
   if not rejected then error(why,0) end
  end
  local destroy=actorApi.destroy
  actorApi.destroy=function(box)
   if box==old then actorApi.destroy=destroy;return false end
   return destroy(box)
  end
  error(marker)
 end
 local ok,reason=pcall(host.openDeck,host);assert(not ok and reason==marker)
 assert(rejected==false and tostring(why):find('reentrant monster actor selection',1,true))
 assert(old.alive,'rejected native destruction must retain the handle for retry')
 ok,reason=pcall(host.refresh,host)
 assert(ok,'ordinary refresh failed to retry superseded actor retirement: '..tostring(reason))
 local current=F.actorControl(panel,'enemy1')
 assert(not old.alive and current~=old and current.alive and current.visible)
 assert(host.battleUI.active and host.battleUI.viewBattle==battle)
end)

check('menu-reentry',function()
 local host,root,panel,old=projectedBattle()
 local menu=root:GetChild('menuPanel');local set=menu.SetVisible
 local replacement=Run.new(F.Data,2)
 replacement.phase='combat';replacement.combat=F.Combat.new(F.Data,{enemies={'raven_adept'},deck={'strike'},seed=42})
 local current
 menu.SetVisible=function(control,value)
     menu.SetVisible=set
     set(control,value)
     host.run,host.battleUI.run=replacement,replacement
     host:refresh()
     current=F.actorControl(panel,'enemy1')
     assert(current and current.alive and current.visible and current~=old)
 end
 local ok,why=pcall(host.refresh,host)
 local mounted=F.actorControl(panel,'enemy1')
 assert(ok,why)
 assert(current and current.alive and current.visible and mounted==current,'stale outer menu SetVisible destroyed the newer Host actor')
end)

check('retirement-teardown',function()
 local host,root,panel,old=projectedBattle()
 local run=Run.new(F.Data,2);run.phase='combat';run.combat=host.run.combat
 host.run,host.battleUI.run=run,run
 local setter=old.SetVisible
 old.SetVisible=function(self,value)
  old.SetVisible=setter;setter(self,value);host:onEngineDestroy()
 end
 local writes=0
 for _,page in ipairs({panel,root:GetChild('mapPanel'),root:GetChild('nodePanel')})do
  local set=page.SetVisible
  page.SetVisible=function(self,value)
   if host.disabled then writes=writes+1;error('access after engine teardown')end
   return set(self,value)
  end
 end
 local ok,reason=pcall(host.openDeck,host)
 assert(host.disabled and writes==0,'native writes after retirement teardown: '..writes..' '..tostring(reason))
 assert(ok,tostring(reason))
end)

if not ABYSS_VISIBILITY_CASE then print('DECK_VISIBILITY_RETIREMENT_PASS') end
