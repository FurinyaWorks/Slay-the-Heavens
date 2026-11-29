local H=dofile('tests/lua/support/battle_gesture_fixture.lua')
if ABYSS_DETAIL_TIER then
 local F,GameUI,Factory=H.F,require('abyss_game_ui'),require('abyss_card_quality_factory')
 local binding=require('abyss_card_quality_binding');local ids={}
 for _,parts in pairs(binding.tiers)do for _,part in ipairs(parts)do ids[part.templateIndex]=part.name end end
 local tip=assert(require('abyss_page_material_binding').powerTip);ids[tip.templateIndex]=tip.name
 local function fill(node)
  function node:SetFillUnused()self.fill=nil end
  function node:SetFillHorizontal(dir,amount)self.fill={dir,amount}end
  function node:SetPivot(x,y)self.pivot={x,y}end
  for _,child in ipairs(node:GetChildren())do fill(child)end
 end
 local setup=H.setup
 function H.setup(...)
  local create=GameUI.new
  GameUI.new=function(stage,data,presentation,event,platform)
   local destroy,serial=F.deckBrowser().destroy,0
   local function make(id,parent,name)
    assert(ids[id]==name);serial=serial+1
    local child=F.control(assert(F.Templates[name]),parent);fill(child);parent.children[name..serial]=child;return child
   end
   local factory=Factory.new(stage,function(id,parent,name)
    assert(#parent:GetChildren()==0);return make(id,parent,name)
   end,destroy,binding)
   platform.visualQualityFactory,platform.imageFillRight=factory,'right'
   platform.powerTipMaterial=require('abyss_power_tip_material').new(stage,tip,make,destroy)
   platform.visualQualityDevice=ABYSS_DETAIL_TIER=='A' and 'pc' or 'mobile'
   return create(stage,data,presentation,event,platform)
  end
  local result=table.pack(pcall(setup,...));GameUI.new=create
  if not result[1] then error(result[2],0)end
  local host,panel,root=result[2],result[4],result[9]
  if ABYSS_DETAIL_TIER=='C' then
   assert(host:openMenu())
   assert(root:GetChild('runMenu'):GetChild('qualityPreference'):GetChild('performance'):GetChild('hit').click())
   assert(root:GetChild('runMenu'):GetChild('mainMenu'):GetChild('hit').click() and host:continueRun())
  end
  assert(host.visualQuality.current==ABYSS_DETAIL_TIER)
  for i in ipairs(host.run.combat.hand)do
   local box=panel:GetChild('card'..i)
   assert(require('abyss_card_quality_roots').managed(box))
   assert(require('abyss_card_skin').referenceGeometry(box).cardFaceTier==ABYSS_DETAIL_TIER)
  end
  print('DETAIL_QUALITY_READY '..ABYSS_DETAIL_TIER)
  return table.unpack(result,2,result.n)
 end
end
local function selected(name)
 if ABYSS_DETAIL_CASE then return ABYSS_DETAIL_CASE==name end
 return not ABYSS_DETAIL_CASES or ABYSS_DETAIL_CASES[name]
end
if selected('original') then
local host,ui,panel,_,_,_,_,root=H.setup({'bash','defend'})
local counts={render=0,deck=0,close=0,refresh=0}
local function spy(object,key,counter)
 local old=object[key];object[key]=function(...) counts[counter]=counts[counter]+1;return old(...) end
end
spy(ui,'render','render');spy(host.deckUI,'open','deck');spy(host.deckUI,'close','close');spy(host,'refresh','refresh')
local before=H.F.Combat.copy(host.run)
assert(host:openRelics(1));assert(host.relicUI.visible and host.deckUI.visible and not ui.active)
assert(counts.deck==0 and counts.close==0,'relic entry built then discarded the deck')
assert(counts.refresh==1,'relic entry refreshed twice')
assert(host:closeDeck());assert(ui.active)
counts.render=0
assert(ui:openHelp({kind='card',index=0,uid=host.run.combat.hand[1].uid},panel:GetChild('card1'):GetChild('hit'),false))
assert(ui.info and panel:GetChild('statusInfo').visible)
assert(counts.render==0,'detail open repainted the battle')
assert(ui:showStatus(0));assert(not ui.info)
assert(ui:showStatus(0));assert(ui.info.index==0)
assert(ui:showStatus(0));assert(not ui.info and not panel:GetChild('statusInfo').visible)
assert(counts.render==0,'status toggle repainted the battle')
-- The regular card press dismisses the actor reader and can select without playing.
local beforeHand=#host.run.combat.hand
assert(ui:showStatus(0))
local hit=panel:GetChild('card1'):GetChild('hit')
hit.listeners.down({touchId=71})
assert(not ui.info,'new Down must close explicit details')
if hit.listeners.up then hit.listeners.up({touchId=71}) end
hit.listeners.click({touchId=71})
assert(#host.run.combat.hand==beforeHand and ui.selected==host.run.combat.hand[1].uid,'actor reader blocked regular card selection')
-- Content is re-read, never cached by mutable actor identity.
host.run.combat.player.hp=17
assert(ui:showStatus(0))
assert(panel:GetChild('statusInfo'):GetChild('summary').text:find('17',1,true))
ui:showStatus(0)
host.run.combat.player.hp=before.combat.player.hp
local function same(a,b)
 if type(a)~='table' or type(b)~='table' then return a==b end
 for k,v in pairs(a)do if not same(v,b[k])then return false end end
 for k in pairs(b)do if a[k]==nil then return false end end
 return true
end
assert(same(before,host.run),'detail browsing changed run/RNG')
-- Guards preserved without opening a hidden deck first.
ui.busy=true;assert(not host:openRelics(1));ui.busy=false
host.exitOpen=true;assert(not host:openRelics(1));host.exitOpen=false
assert(host:openRelics(1));assert(not host:openRelics(1));assert(host:closeDeck())
print('DETAIL_LATENCY_PASS')
end

local function check(name,fn)
 if selected(name) then fn();print('DETAIL_FOCUS_PASS '..name) end
end
local function fixture()
 local host,ui,panel,_,tap=H.setup({'bash','bash'})
 local battle,boxes,hits=host.run.combat,{},{}
 for i=1,2 do boxes[i]=panel:GetChild('card'..i);hits[i]=boxes[i]:GetChild('hit') end
 local renders={count=0};local render=ui.render
 function ui:render(...)renders.count=renders.count+1;return render(self,...)end
 local function open(slot)
  return ui:openHelp({kind='card',index=0,uid=battle.hand[slot].uid},hits[slot],false)
 end
 return host,ui,panel,battle,boxes,hits,renders,open,tap
end
local function readable(panel)
 local text
 if ABYSS_DETAIL_TIER then
  local info=panel:GetChild('statusInfo');local tips=info:GetChild('powerTips');local rows={}
  assert(info.visible and tips.visible and not info:GetChild('plate').visible)
  for _,box in ipairs(tips:GetChildren())do if box.visible then rows[#rows+1]=box:GetChild('copy').text end end
  text=table.concat(rows,'\n')
 else text=dofile('tests/lua/support/power_tip_fixture.lua')(panel)end
 assert(text:find('易伤',1,true),'current card keyword was not painted in the native help: '..text)
end
check('current-help',function()
 local host,ui,panel,battle,boxes,_,renders,open=fixture()
 assert(open(1) and renders.count==0,'current card help repainted the battle')
 local info=ui.info
 assert(info.kind=='card' and info.run==host.run and info.battle==battle and info.turn==battle.turn
  and info.uid==battle.hand[1].uid and info.slot==1 and ui.hover==1)
 assert(boxes[1]:GetChild('glow').visible and not boxes[2]:GetChild('glow').visible)
 readable(panel)
end)
check('stale-info',function()
 local _,ui,panel,battle,_,hits,renders,open=fixture()
 assert(open(1));local old=ui.info
 assert(open(2));local current=ui.info;renders.count=0
 ui:setHover(1,old)
 assert(ui.info==current and ui.hover==2 and renders.count==0,'old help capability changed the new reader')
 assert(not ui:openHelp({kind='card',index=0,uid=-1},hits[1],false))
 assert(not ui:openHelp({kind='card',index=0,slot=2,uid=battle.hand[1].uid},hits[1],false))
 assert(ui.info==current and renders.count==0,'stale card help repainted or replaced current help')
 for key,bad in pairs({run={},battle={},turn=battle.turn+1})do
  local value=current[key];current[key]=bad;ui:setHover(nil,current)
  assert(ui.hover==2 and renders.count==0,'stale '..key..' granted local focus')
  current[key]=value
 end
 local uid=battle.hand[2].uid;battle.hand[2].uid=-1;ui:setHover(nil,current)
 assert(ui.hover==2 and renders.count==0,'replaced UID granted local focus');battle.hand[2].uid=uid
 readable(panel)
end)
check('cache-fallback',function()
 local _,ui,panel,battle,_,_,renders,open=fixture()
 ui.canvasWidth=ui.canvasWidth+1
 assert(open(1) and renders.count==1,'current owner with stale geometry must use the full fallback')
 readable(panel)
 assert(ui:showStatus(0));battle.hand[1],battle.hand[2]=battle.hand[2],battle.hand[1];renders.count=0
 assert(open(1) and renders.count==1 and ui.info.uid==battle.hand[1].uid,'rebound slot skipped its full projection')
 readable(panel)
end)
check('selection-fallback',function()
 local _,ui,panel,battle,_,_,renders,open,tap=fixture()
 tap('card2',90);assert(ui.selected==battle.hand[2].uid)
 renders.count=0
 assert(open(1) and renders.count==1,'existing selection must retain the full fallback')
 readable(panel)
end)
check('native-face-fallback',function()
 local _,_,panel,battle,boxes,_,renders,open=fixture()
 local set=boxes[1].SetAnchoredPosition
 boxes[1].SetAnchoredPosition=function(self,...)
  local value=set(self,...);self.SetAnchoredPosition=set;battle.hand[1].costForTurn=0;return value
 end
 assert(open(1) and renders.count==1,'mutated face during native focus skipped full fallback')
 assert(boxes[1]:GetChild('cost').text=='0','new card cost was not painted');readable(panel)
end)
check('potion-cancel',function()
 local host,ui,panel,battle,_,_,renders,open,tap=fixture()
 host.run.potions={'fire_potion'};host:refresh()
 tap('potion1',91);assert(ui.potionMenu)
 dofile('tests/lua/support/confirm_potion_popup.lua')(ui,panel,91)
 assert(ui.potionAim and not ui.potionMenu)
 local hp=battle.enemies[1].hp;renders.count=0
 assert(open(1) and not ui.potionAim and renders.count==1,'cancelled potion aim requires the full fallback')
 assert(host.run.potions[1]=='fire_potion' and battle.enemies[1].hp==hp)
 readable(panel)
end)
local function reentry(kind,newRun)
 local host,ui,panel,battle,boxes,_,renders,open=fixture()
 local border=boxes[1]:GetChild('border')
 local fired,current,afterNested,afterBorder,afterPose=false,nil,nil,nil,nil
 local function enter()
  fired=true
  if newRun then
   assert(host:openMenu() and host:requestNavigation('abandon') and host:confirmNavigation())
   assert(H.F.start(host));assert(host.run.combat~=battle)
  else
   assert(open(2));current=ui.info
   if kind=='pose-restore' then ui:update(1/60) end
  end
  afterNested,afterBorder=renders.count,border.imageColor
  afterPose={boxes[1].x,boxes[1].y,boxes[1].localScaleX,boxes[1].localRotationZ}
 end
 if kind=='lookup' then
  local get=panel.GetChild
  panel.GetChild=function(self,name)
   local value=get(self,name)
   if name=='card1' then self.GetChild=get;enter() end
   return value
  end
 elseif kind=='pose' or kind=='pose-restore' then
  local set=boxes[1].SetAnchoredPosition;local calls=0
  boxes[1].SetAnchoredPosition=function(self,...)
   local value=set(self,...);calls=calls+1
   if calls==(kind=='pose' and 1 or 2) then self.SetAnchoredPosition=set;enter() end
   return value
  end
 else
  local get=boxes[1].GetChild
  boxes[1].GetChild=function(self,name)
   local value=get(self,name)
   if name=='border' then self.GetChild=get;enter() end
   return value
  end
 end
 assert(not open(1),'obsolete help reported success after native reentry')
 assert(fired and renders.count==afterNested,'obsolete focus fell back to a full render of the new owner')
 if newRun then
  assert(ui.run==host.run and ui.viewRun==host.run and not ui.info and not ui.active
   and host.mode=='node' and host.run.nodeFlow.event.id=='neow')
 else
  assert(ui.info==current and ui.info.uid==battle.hand[2].uid and ui.hover==2,'obsolete help replaced the new reader')
  assert(not boxes[1]:GetChild('glow').visible and boxes[2]:GetChild('glow').visible,
   'obsolete focus overwrote the newer card pose')
  assert(border.imageColor==afterBorder,'obsolete focus recoloured the newer card frame')
  assert(boxes[1].x==afterPose[1] and boxes[1].y==afterPose[2] and boxes[1].localScaleX==afterPose[3]
   and boxes[1].localRotationZ==afterPose[4],'obsolete focus rewrote the newer hand geometry')
  assert(renders.count==0,'nested current help repainted the battle')
  readable(panel)
 end
end
for _,kind in ipairs({'lookup','pose','pose-restore','focus'})do check('reentry-'..kind,function()reentry(kind,false)end)end
check('reentry-run',function()reentry('lookup',true)end)
check('reentry-close',function()
 local _,ui,panel,battle,boxes,_,renders,open=fixture()
 assert(open(1));renders.count=0
 local get=boxes[1].GetChild;local fired,current=false,nil
 boxes[1].GetChild=function(self,name)
  local value=get(self,name)
  if name=='border' then self.GetChild=get;fired=true;assert(open(2));current=ui.info end
  return value
 end
 assert(not ui:showStatus(0),'obsolete close reported success after a new reader opened')
 assert(fired and ui.info==current and current.uid==battle.hand[2].uid and ui.hover==2)
 assert(renders.count==0,'closing help repainted the battle')
 readable(panel)
end)
check('native-error',function()
 local _,ui,_,_,boxes,_,_,open=fixture()
 local set=boxes[1].SetAnchoredPosition
 boxes[1].SetAnchoredPosition=function()error('DETAIL_NATIVE_WRITE_FAILURE')end
 local ok,why=pcall(open,1)
 assert(not ok and tostring(why):find('DETAIL_NATIVE_WRITE_FAILURE',1,true),'native detail error was swallowed')
 boxes[1].SetAnchoredPosition=set;ui:render()
 assert(open(2),'detail did not recover after a native failure')
end)

local function mobileReentry(kind)
 local host,ui,panel,dispatch=H.setup({'bash','bash'},nil,{touchScreen=function()return true end})
 local first,second=panel:GetChild('card1'),panel:GetChild('card2')
 assert(not require('abyss_card_display').bodyOverflows(first:GetChild('label')))
 local oldRun,render=host.run,ui.render
 local renders,afterNested,fired,current=0,nil,false,nil
 function ui:render(...)renders=renders+1;return render(self,...)end
 local closing=kind:sub(1,6)=='close-'
 local function nested()
  fired=true
  if kind=='lookup-run' then
   assert(host:openMenu() and host:requestNavigation('abandon') and host:confirmNavigation())
   assert(H.F.start(host));assert(host.run~=oldRun)
  else
   if not closing then dispatch('card1','up',81) end
   dispatch('card2','down',82);host:update(.36)
   current=assert(ui.info);assert(current.press and current.press.touch==82)
   assert(panel:GetChild('statusInfo').visible);readable(panel)
  end
  afterNested=renders
 end
 if closing then
  dispatch('card1','down',81);host:update(.36)
  assert(ui.info and ui.info.press and ui.info.press.touch==81 and renders==0)
 end
 if kind=='lookup-run' or kind=='close-panel' or kind=='close-lookup' then
  local get=panel.GetChild
  panel.GetChild=function(self,name)
   local value=get(self,name)
   local opening=kind=='lookup-run' and name=='dragLayer' and ui.info and ui.info.press
   local closed=not ui.info and name==(kind=='close-panel' and 'statusInfo' or 'dragLayer')
   if opening or closing and closed then self.GetChild=get;nested() end
   return value
  end
 else
  local set=first.SetAnchoredPosition
  first.SetAnchoredPosition=function(self,...)
   local value=set(self,...)
   if closing or ui.info and ui.info.press then self.SetAnchoredPosition=set;nested() end
   return value
  end
 end
 if closing then dispatch('card1','up',81)
 else dispatch('card1','down',81);host:update(.36) end
 assert(fired,'actual mobile native callback did not fire')
 assert(renders==afterNested,'old mobile stack repainted the newer owner')
 if kind~='lookup-run' then
  assert(ui.info==current and ui.hover==2,'old mobile stack replaced the newer reader')
  assert(not first:GetChild('glow').visible and second:GetChild('glow').visible,'old mobile pose overwrote the new focus')
  assert(panel:GetChild('statusInfo').visible,'old mobile close hid the new reader');readable(panel)
  local battle=host.run.combat;local energy,hand=battle.energy,#battle.hand
  for _,event in ipairs({'up','endDrag','click'})do dispatch('card1',event,81) end
  assert(ui.info==current and current.press.touch==82 and renders==afterNested,'old pointer retired the new reader')
  assert(not ui.selected and not ui.gesture and not ui.carry and battle.energy==energy and #battle.hand==hand)
 else assert(ui.run==host.run and host.run~=oldRun and not ui.active) end
end
if require('abyss_theme').presentationProfile=='official-assets-first' then
 for _,kind in ipairs({'open-pose','lookup-run','close-pose','close-panel','close-lookup'})do
  check('mobile-'..kind,function()mobileReentry(kind)end)
 end
end
