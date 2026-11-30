for _,case in ipairs({'activation-close','activation-cover','activation-destroy','throw-actor','reject-actor'})do
 local F=dofile('tests/lua/support/game_ui_fixture.lua')
 local Run=require('abyss_run')
 local cursor={CursorDown='down',CursorUp='up',CursorDrag='drag',CursorEndDrag='end'}
 local host,root=F.fixture(nil,nil,nil,cursor,nil,nil,nil,nil,F.deckBrowser())
 assert(F.Theme.presentationProfile=='official-assets-first')
 assert(F.start(host));assert(Run.startCombat(host.run,'raven_adept_solo'));host:refresh()
 local panel=root:GetChild('battlePanel')
 local actor=F.actorControl(panel,'enemy1')
 local map=root:GetChild('mapPanel')
 if case=='throw-actor' then
  local setter,marker=actor.SetVisible,{}
  actor.SetVisible=function()
   actor.SetVisible=setter
   assert(host:closeDeck());assert(host:openDeck());error(marker,0)
  end
  local ok,why=pcall(host.openDeck,host)
  assert(not ok and why==marker,'native failure identity changed: '..tostring(why))
  assert(host.deckUI.visible and not host.battleUI.active and actor.alive and not actor.visible,
   'old cover failure cleaned the newer covered view')
  assert(host:closeDeck());assert(actor.alive and actor.visible,'newer retained actor was not reusable')
 elseif case=='reject-actor' then
  local setter=actor.SetVisible;local reached,rejected=false,false
  actor.SetVisible=function(self,value)
   if not value and not rejected then rejected=true;return false end
   return setter(self,value)
  end
  map.SetVisible=function()reached=true end
  local ok=pcall(host.openDeck,host)
  assert(not ok and not reached and rejected,'rejected retirement continued to sibling publication')
  assert(not actor.alive,'rejected actor suspension retained the failed native actor')
  actor.SetVisible=setter
  host:refresh();assert(host:closeDeck());assert(host.battleUI.active)
 elseif case=='activation-destroy' then
  local setter=panel.SetVisible;local mapSetter=map.SetVisible
  local invalid=0
  map.SetVisible=function(self,value)
   if host.disabled then invalid=invalid+1;error('map visibility after engine teardown',0) end
   return mapSetter(self,value)
  end
  panel.SetVisible=function(self,value)
   panel.SetVisible=setter;local accepted=setter(self,value)
   host:onEngineDestroy()
   return accepted
  end
  local ok,why=pcall(host.openDeck,host)
  assert(ok and host.disabled and invalid==0,'stale deck activation called siblings after engine teardown')
 else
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
 end
 print('DECK_COVER_ACTIVATION_PASS '..case)
end
