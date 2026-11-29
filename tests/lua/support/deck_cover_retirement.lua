-- Generated official browser, real Host/Run, injected native API failures.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local Surfaces=require('abyss_monster_surfaces')
local cursor={CursorDown='down',CursorUp='up',CursorDrag='drag',CursorEndDrag='end'}
local host,root=F.fixture(nil,nil,nil,cursor,nil,nil,nil,nil,F.deckBrowser())
assert(F.Theme.presentationProfile=='official-assets-first')
assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
local panel=root:GetChild('battlePanel')
local actor=F.actorControl(panel,'enemy1')
local battle=host.run.combat
local hand=panel:GetChild('card1')
local map=root:GetChild('mapPanel')
local start=panel:GetChild('start')
local case=assert(ABYSS_COVER_CASE)
local function covered()
 assert(host.deckUI.browserShell and host.deckUI.paged,'official paged browser missing')
 assert(not host.battleUI.active and host.battleUI.suspendedBattle==battle)
 assert(actor.alive and not actor.visible and Surfaces.get(panel):find(battle.enemies[1].id)==actor,
  'covered browser did not retire the existing actor before sibling callback')
 assert(not hand:GetChild('nativePlayableRim').visible,'covered hand glow survived sibling callback')
end
local function unchangedError(ok,why,marker)
 assert(not ok and why==marker,'native failure identity changed: '..tostring(why))
end
if case=='particle-reentry' then
 assert(host:disable())
 local api=F.monsterActors();local destroy=api.destroy
 local target,armed,nestedOk,nestedWhy
 api.destroy=function(control)
  if armed and control==target then
   armed=false;nestedOk,nestedWhy=pcall(host.closeDeck,host)
   if not nestedOk then error(nestedWhy,0)end
  end
  return destroy(control)
 end
 root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
 host=F.GameUI.new(root,F.Data,F.Presentation,'click',{seed=1,monsterActors=api,deckBrowser=F.deckBrowser(),imageSource='static',
  color=function(r,g,b,a)return{r=r,g=g,b=b,a=a}end})
 root.ui=host
 assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'))
 host.run.combat=F.Combat.new(F.Data,{enemies={'wizard_gremlin'},deck={'strike'},seed=42})
 host:refresh();host:update(.51)
 local manager=Surfaces.get(root:GetChild('battlePanel'))
 local id=host.run.combat.enemies[1].id
 local oldActor=assert(manager:find(id))
 for _,layer in ipairs({'intentVfxBehind','intentVfxAfter'})do
  local pool=require('abyss_monster_power_surfaces').get(oldActor:GetChild(layer))
  if pool then pool:each(function(control)target=control end)end
 end
 assert(target and target.alive,'actual allocated UNKNOWN particle required')
 armed=true
 local ok,why=pcall(host.openDeck,host)
 assert(nestedOk==false and tostring(nestedWhy):find('reentrant monster power selection',1,true))
 assert(not ok and tostring(why):find('reentrant monster power selection',1,true),'particle reentry rejection was swallowed')
 local retried,reason=pcall(host.refresh,host)
 assert(retried,'failed nested particle paint blocked ordinary refresh: '..tostring(reason))
 local actorNow=assert(manager:find(id))
 assert(host.battleUI.active and not host.deckUI.visible and actorNow.alive and actorNow.visible)
 assert(host:disable());assert(not target.alive and not actorNow.alive)
elseif case=='sibling' then
 local marker={};local setter=map.SetVisible
 map.SetVisible=function()covered();error(marker)end
 local ok,why=pcall(host.openDeck,host);unchangedError(ok,why,marker);covered()
 map.SetVisible=setter;host:refresh();assert(host:closeDeck())
 assert(actor.alive and actor.visible and F.actorControl(panel,'enemy1')==actor)
elseif case=='priority' then
 local renderMarker,visibilityMarker={},{};local reached=false
 start.SetVisible=function()error(renderMarker)end
 map.SetVisible=function()reached=true;error(visibilityMarker)end
 local ok,why=pcall(host.openDeck,host)
 assert(not ok and why==renderMarker and not reached,'cover start failure lost its early error priority')
elseif case=='condition' then
 local marker={}
 map.SetVisible=function()covered();start.SetVisible=function()error('new invalid render')end;error(marker)end
 local ok,why=pcall(host.openDeck,host);unchangedError(ok,why,marker);covered()
elseif case=='lethal' then
 battle.enemies[1].hp=1;battle.enemies[1].block=0;host:refresh()
 local uid
 for _,card in ipairs(battle.hand)do
  if battle.catalog.cards[card.cardId].type=='attack' and F.Combat.canPlay(battle,card.uid,1)then uid=card.uid;break end
 end
 assert(uid,'initial hand has no playable attack')
 local marker={};local setter=map.SetVisible
 map.SetVisible=function()covered();assert(Run.play(host.run,uid,1));assert(host.run.phase=='reward');error(marker)end
 local ok,why=pcall(host.openDeck,host);unchangedError(ok,why,marker)
 assert(actor.alive and not actor.visible,'lethal callback lost the already hidden actor')
 map.SetVisible=setter;host:refresh()
elseif case=='input' then
 local hit=hand:GetChild('hit');local event={touchId=7,GetUIPos=function()return 640,360 end}
 assert(hit.listeners.down and hit.listeners.up);hit.listeners.down(event)
 local revision=host.battleUI.completedRender;local energy=battle.energy;local events=#battle.events
 local marker={}
 map.SetVisible=function()
  covered();assert(host.battleUI.completedRender==revision,'partial cover retirement published completedRender')
  hit.listeners.up(event);hit.click(event)
  assert(battle.energy==energy and #battle.events==events,'covered pre-existing pointer committed a card')
  error(marker)
 end
 local ok,why=pcall(host.openDeck,host);unchangedError(ok,why,marker)
elseif case=='reentry-art' then
 -- One actual optional native-art lease on the real current hand. The default
 -- formal browser still keeps its approved cards=false preset.
 local Art=require('abyss_card_art_runtime')
 Art.configure({imageTemplateIndex=1,containerTemplateIndex=2,
  instantiate=function()return setmetatable({alive=true},{__index=function()return function()return true end end})end,
  destroy=function(control)control.alive=false end})
 local card=battle.hand[1]
 local metadata={runtime=true,cardId=card.cardId,slots={{image=100001,imageType='stretch',size={1,1},position={0,0},
  anchorMin={.5,.5},anchorMax={.5,.5},pivot={.5,.5},scale={1,1},rotation={0,0,0},colour={255,255,255,255}}}}
 hand.children.artSamples=F.control({name='artSamples',kind='container',size={144,64}},hand)
 local pool=hand:GetChild('artSamples')
 host.battleUI.presentation[card.cardId].nativeArt=metadata
 host:refresh();Art.update();assert(Art.status().livePools==1 and pool.visible)
 local getter=hand.GetChild;local nested=false
 hand.GetChild=function(self,name)
  local control=getter(self,name)
  if name=='artSamples' and not host.battleUI.active and host.deckUI.visible then
   hand.GetChild=getter;assert(host:closeDeck());Art.update()
   assert(Art.status().livePools==1 and pool.visible,'nested close did not publish the new art lease')
   nested=true
  end
  return control
 end
 assert(host:openDeck())
 assert(nested and host.battleUI.active and not host.deckUI.visible and actor.alive and actor.visible)
 assert(Art.status().livePools==1 and pool.visible,'old covered cleanup destroyed the new active art lease')
elseif case=='activation-close' or case=='activation-cover' then
 local setter=panel.SetVisible;local nested=false;local after=0
 local mapSetter=map.SetVisible
 map.SetVisible=function(self,value)if nested then after=after+1 end;return mapSetter(self,value)end
 panel.SetVisible=function(self,value)
  panel.SetVisible=setter;local accepted=setter(self,value)
  assert(host:closeDeck())
  if case=='activation-cover' then assert(host:openDeck())end
  nested=true;return accepted
 end
 assert(host:openDeck())
 local covering=case=='activation-cover'
 assert(nested and host.deckUI.visible==covering and host.battleUI.active==not covering)
 assert(actor.alive and actor.visible==not covering,'old activation changed the newer actor')
 assert(after==0,'old activation continued sibling writes after nested refresh')
elseif case=='reentry-glow' or case=='reentry-read' then
 local rim=hand:GetChild('nativePlayableRim')
 local pulse=rim:GetChild('pulseEdge');assert(pulse.visible,'playable glow required')
 local nested=false
 if case=='reentry-glow' then
  local soft=rim:GetChild('softEdge');local setter=soft.SetVisible
  soft.SetVisible=function(self,value)
   soft.SetVisible=setter;local accepted=setter(self,value)
   assert(host:closeDeck());nested=true;return accepted
  end
 else
  local getter=panel.GetChild
  panel.GetChild=function(self,name)
   local control=getter(self,name)
   if name=='card1' then panel.GetChild=getter;assert(host:closeDeck());nested=true end
   return control
  end
 end
 assert(host:openDeck())
 assert(nested and host.battleUI.active and not host.deckUI.visible and actor.alive and actor.visible)
 assert(pulse.visible,'old hand cleanup hid the newer playable glow')
elseif case=='reentry-start' or case=='reentry-actor' or case=='reentry-hand' then
 local target=case=='reentry-start' and start or case=='reentry-actor' and actor or hand:GetChild('nativePlayableRim')
 local setter=target.SetVisible;local nested=false;local mapAfter=0
 local mapSetter=map.SetVisible
 map.SetVisible=function(self,value)if nested then mapAfter=mapAfter+1 end;return mapSetter(self,value)end
 target.SetVisible=function(self,value)
  target.SetVisible=setter
  local accepted=setter(self,value)
  assert(host:closeDeck());nested=true
  return accepted
 end
 assert(host:openDeck())
 assert(nested and not host.deckUI.visible and host.battleUI.active,'nested close state was overwritten')
 assert(actor.alive and actor.visible,'old cover hid or destroyed the newly active actor')
 assert(mapAfter==0,'cancelled cover continued sibling writes after nested close')
 if case=='reentry-hand' then
  -- The previous cleanup may not cache a successful suspension over the nested hand paint.
  assert(host:openDeck());assert(not hand:GetChild('nativePlayableRim').visible)
  assert(host:closeDeck());assert(actor.alive and actor.visible)
 end
elseif case=='throw-start' or case=='throw-actor' or case=='throw-hand' then
 local target=case=='throw-start' and start or case=='throw-actor' and actor or hand:GetChild('nativePlayableRim')
 local setter=target.SetVisible;local marker={}
 target.SetVisible=function(self,value)
  target.SetVisible=setter
  assert(host:closeDeck());assert(host:openDeck());error(marker)
 end
 local ok,why=pcall(host.openDeck,host);unchangedError(ok,why,marker)
 assert(host.deckUI.visible and not host.battleUI.active and actor.alive and not actor.visible,
  'old cover failure cleaned the newer covered view')
 assert(host:closeDeck());assert(actor.alive and actor.visible,'newer retained actor was not reusable')
elseif case=='reject-actor' or case=='reject-hand' then
 local target=case=='reject-actor' and actor or hand:GetChild('nativePlayableRim')
 local setter=target.SetVisible;local reached=false;local rejected=false
 target.SetVisible=function(self,value)
  if not value and not rejected then rejected=true;return false end
  return setter(self,value)
 end
 map.SetVisible=function()reached=true end
 local ok=pcall(host.openDeck,host)
 assert(not ok and not reached,'rejected retirement continued to sibling publication')
 if case=='reject-actor' then assert(not actor.alive,'rejected actor suspension retained the failed native actor')end
 target.SetVisible=setter
 host:refresh();assert(host:closeDeck());assert(host.battleUI.active)
else error('unknown cover case '..case)end
print('DECK_COVER_PASS '..case)
