-- Real Host contract: preserve native visibility and battle ownership across callbacks.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local Surfaces=require('abyss_monster_surfaces')
local function fixture()
 local host,root=F.fixture();assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
 local panel=root:GetChild('battlePanel')
 return host,root,panel,F.actorControl(panel,'enemy1')
end
local function check(name,body)
 if not ABYSS_VISIBILITY_CASE or ABYSS_VISIBILITY_CASE==name then body()end
end
-- Error-order boundary: both real native rendering and later sibling visibility reject.
check("priority",function()
 local host,root,panel,actor=fixture();local rm,vm={},{};local reached=false
 panel:GetChild('start').SetVisible=function()error(rm)end
 root:GetChild('mapPanel').SetVisible=function()reached=true;error(vm)end
 local ok,why=pcall(host.openDeck,host)
 assert(not ok)
 assert(why==rm and not reached,'render error must precede later page setter');
 print('CASE priority marker='..(why==rm and 'render' or why==vm and 'visibility' or 'other')..' map_reached='..tostring(reached))
end)
-- Active refresh must retain its committed display work before a later setter fails.
check("active",function()
 local host,root,panel=fixture();assert(panel:GetChild('energy').text=='3/3')
 host.run.combat.energy=1;local vm={}
 root:GetChild('mapPanel').SetVisible=function()error(vm)end
 local ok,why=pcall(host.refresh,host);assert(not ok and why==vm)
 assert(panel:GetChild('energy').text=='1/3','active display must commit before sibling failure');
 print('CASE active_energy value='..panel:GetChild('energy').text..' active='..tostring(host.battleUI.active))
end)
-- Failing the first page setter is before this refresh's activation/render boundary.
check("early",function()
 local host,root,panel=fixture();assert(host:openDeck())
 local count,render=0,host.battleUI.render;local vm={}
 host.battleUI.render=function(self,...)count=count+1;return render(self,...)end
 root:GetChild('menuPanel').SetVisible=function()error(vm)end
 local before=host.battleUI.rewardRender
 local ok,why=pcall(host.refresh,host);assert(not ok and why==vm)
 assert(count==0 and host.battleUI.rewardRender==before,'pre-activation failure must not render');
 print('CASE early_menu renders='..count..' rewardRender_delta='..(host.battleUI.rewardRender-before))
end)
-- Native callback commits a real lethal Run command without requesting a new Host refresh.
check("lethal",function()
 local host,root,panel,actor=fixture();local battle=host.run.combat
 battle.enemies[1].hp=1;battle.enemies[1].block=0;host:refresh()
 local uid
 for _,card in ipairs(battle.hand)do
  if battle.catalog.cards[card.cardId].type=='attack' and F.Combat.canPlay(battle,card.uid,1)then uid=card.uid;break end
 end
 assert(uid,'initial hand has usable attack')
 local vm={};local page=root:GetChild('mapPanel');local setter=page.SetVisible
 page.SetVisible=function()
  assert(Run.play(host.run,uid,1));assert(host.run.phase=='reward');error(vm)
 end
 local ok,why=pcall(host.openDeck,host);assert(not ok and why==vm)
 local manager=Surfaces.get(panel)
 assert(actor.alive and not actor.visible and manager:find(battle.enemies[1].id)==actor,'lethal reentry must preserve already hidden actor on failure');
 print('CASE lethal phase='..host.run.phase..' alive='..tostring(actor.alive)..' visible='..tostring(actor.visible)..' same='..tostring(manager:find(battle.enemies[1].id)==actor))
 page.SetVisible=setter;local retried,err=pcall(host.refresh,host)
 print('CASE lethal_retry ok='..tostring(retried)..' old_alive='..tostring(actor.alive)..' phase='..host.run.phase)
 assert(retried,tostring(err))
end)
-- The setter makes an earlier native render operation invalid before throwing.
check("condition",function()
 local host,root,panel,actor=fixture();local vm,rm={},{}
 root:GetChild('mapPanel').SetVisible=function()
  panel:GetChild('start').SetVisible=function()error(rm)end
  error(vm)
 end
 local ok,why=pcall(host.openDeck,host);assert(not ok and why==vm)
 assert(actor.alive and not actor.visible,'later setter cannot retroactively invalidate hidden actor');
 print('CASE changed_render_condition alive='..tostring(actor.alive)..' visible='..tostring(actor.visible))
end)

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

if ABYSS_VISIBILITY_CASE then return end

-- Real Host lifecycle regression: a failed sibling page setter must not leave
-- suspended native monster actors visible. This is offline native API injection.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
for _,page in ipairs({'mapPanel','nodePanel'})do
 local host,root=F.fixture();assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
 local panel=root:GetChild('battlePanel')
 local actor=F.actorControl(panel,'enemy1')
 assert(actor.visible and actor.alive)
 local original= root:GetChild(page).SetVisible
 local marker={page=page}
 root:GetChild(page).SetVisible=function()error(marker)end
 local ok,why=pcall(host.openDeck,host)
 assert(not ok and why==marker,'visibility failure must propagate unchanged')
 assert(host.deckUI.visible and not host.battleUI.active,'cover state was not committed')
 assert(actor.alive and not actor.visible,'failed page setter left suspended actor visible')
 root:GetChild(page).SetVisible=original
 host:refresh()
 assert(F.actorControl(panel,'enemy1')==actor and actor.alive and not actor.visible,'covered retry replaced actor')
 assert(host:closeDeck())
 assert(F.actorControl(panel,'enemy1')==actor and actor.alive and actor.visible,'uncover retry did not restore retained actor')
 print('ok '..page..' failure preserves actor lifecycle and error identity')
end


-- Legacy activation paints eagerly. The official browser retires covered inputs
-- and actors before the native callback, then performs its single complete paint.
do
 local host,root,panel,actor=fixture()
 local ui=host.battleUI;local render,count=ui.render,0
 ui.render=function(self,...)count=count+1;return render(self,...)end
 local official=F.Theme.presentationProfile=='official-assets-first'
 local page=root:GetChild('mapPanel');local setter=page.SetVisible;local atMap
 page.SetVisible=function(self,value)atMap=count;return setter(self,value)end
 assert(host:openDeck());assert(atMap==(official and 0 or 1) and count==atMap+1)
 assert(actor.alive and not actor.visible)
 count=0;assert(host:closeDeck());assert(atMap==1 and count==2 and actor.alive and actor.visible)
 print('CASE normal ordered cover/uncover '..(official and '1/2' or '2/2'))
end
-- An early render error may itself reenter a newer view. Do not compensate by
-- destroying or repainting that newer active or covered view after unwind.
for _,coverAgain in ipairs({false,true})do
 local host,root,panel,actor=fixture()
 local start=panel:GetChild('start');local setter=start.SetVisible;local marker={}
 start.SetVisible=function(self,value)
  self.SetVisible=setter
  assert(host:closeDeck())
  if coverAgain then assert(host:openDeck())end
  error(marker)
 end
 local ok,why=pcall(host.openDeck,host)
 assert(not ok and why==marker and actor.alive)
 assert(host.deckUI.visible==coverAgain and host.battleUI.active==not coverAgain)
 assert(actor.visible==not coverAgain,'old unwind modified newer actor')
 assert(host:disable());assert(not actor.alive)
 print('CASE reentrant render preserves newer view '..tostring(coverAgain))
end
