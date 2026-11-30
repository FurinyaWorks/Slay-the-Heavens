-- Generated official browser, real Host/Run, injected native API failures.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local cursor={CursorDown='down',CursorUp='up',CursorDrag='drag',CursorEndDrag='end'}
local host,root=F.fixture(nil,nil,nil,cursor,nil,nil,nil,nil,F.deckBrowser())
assert(F.Theme.presentationProfile=='official-assets-first')
assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
local panel=root:GetChild('battlePanel')
local actor=F.actorControl(panel,'enemy1')
local battle=host.run.combat
local hand=panel:GetChild('card1')
local map=root:GetChild('mapPanel')
local case=assert(ABYSS_COVER_CASE)
if case=='reentry-art' then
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
elseif case=='reentry-hand' then
 local target=hand:GetChild('nativePlayableRim')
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
 -- The previous cleanup may not cache a successful suspension over the nested hand paint.
 assert(host:openDeck());assert(not hand:GetChild('nativePlayableRim').visible)
 assert(host:closeDeck());assert(actor.alive and actor.visible)
elseif case=='reject-hand' then
 local target=hand:GetChild('nativePlayableRim')
 local setter=target.SetVisible;local reached=false;local rejected=false
 target.SetVisible=function(self,value)
  if not value and not rejected then rejected=true;return false end
  return setter(self,value)
 end
 map.SetVisible=function()reached=true end
 local ok=pcall(host.openDeck,host)
 assert(not ok and not reached,'rejected retirement continued to sibling publication')
 target.SetVisible=setter
 host:refresh();assert(host:closeDeck());assert(host.battleUI.active)
else error('unknown cover case '..case)end
print('DECK_REUSE_PASS '..case)
