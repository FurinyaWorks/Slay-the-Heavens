local advanceShop = dofile('tests/lua/support/shop_timeline.lua')
local NativeContract = dofile('tests/lua/support/native_ui_contract.lua')
-- Real Run/Map/Nodes and generated native controls; no gameplay rules are mocked.
package.path = "src/lua/?.lua;build/lua/?.lua;" .. package.path
local UI, Nodes = require("abyss_node_ui"), require("abyss_nodes")
local Run, Map, Combat = require("abyss_run"), require("abyss_map"), require("abyss_combat")
local Data, Layout, Presentation = require("abyss_data"), require("abyss_ui_layout"), require("abyss_presentation")
local Theme = require('abyss_theme')
local cursor = {CursorEnter="enter", CursorExit="exit", CursorDown="down", CursorUp="up", CursorEndDrag="endDrag"}
local function control(spec, parent)
    local box = {parent=parent, visible=spec.visible~=false, children={}, listeners={},
        x=(spec.position or {})[1] or 0,y=(spec.position or {})[2] or 0,
        size=spec.size,scale={1,1,1}}
    function box:GetChild(key) return self.children[key] end
    function box:SetVisible(value) self.visible=value end
    function box:SetSizeDelta(width,height) NativeContract.sizeDelta(width,height);
        self.size={width,height};self.sizeDeltaX,self.sizeDeltaY=width,height
    end
    function box:SetLocalScale(x,y,z) self.scale={x,y,z} end
    function box:SetAnchoredPosition(x,y) self.x,self.y=x,y end
    function box:AddCursorEventListener(event, fn) NativeContract.listener(event,fn);
        assert(not self.listeners[event], "duplicate listener") self.listeners[event]=fn
    end
    for _, child in ipairs(spec.children or {}) do box.children[child.name]=control(child,box) end
    return box
end
local function same(a,b)
    assert(type(a)==type(b))
    if type(a)~="table" then assert(a==b, tostring(a).." ~= "..tostring(b)) return end
    for k,v in pairs(a) do same(v,b[k]) end
    for k in pairs(b) do assert(a[k]~=nil) end
end
local function setup(touchScreen)
    local run,map=Run.new(Data,42),Map.generate(Data,42)
    -- Frozen independent relic stream used by the existing membership-card fixture.
    run.relicPool=require('abyss_relic_pool').new('2',run.data.relicSource)
    while not run.nodeFlow do
        local choices=Map.available(map) assert(#choices>0)
        for _,node in ipairs(choices) do
            if node.type=="shop" then assert(Nodes.enter(run,map,node.id)) break end
        end
        if not run.nodeFlow then assert(Map.choose(map,choices[1].id)) end
    end
    run.gold=10000 -- funding fixture only; original cards, prices and rules are unchanged
    local function find(list)
        for _,spec in ipairs(list) do
            if spec.name=="nodePanel" then return spec end
            local found=spec.children and find(spec.children) if found then return found end
        end
    end
    local root=control(assert(find(Layout)))
    local ui=UI.new(root,run,map,Presentation,"click",nil,{cursorEvents=cursor,color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,touchScreen=function() return touchScreen==true end})
    ui:setVisible(true)
    assert(root:GetChild("merchant"):GetChild("talk"):GetChild("hit").listeners.click());advanceShop(ui)
    local function get(key)
        key = key:gsub('^shopView/(%a+)', function(name)
            return (name:match('^relic') or name:match('^potion') or name:match('^removal'))
                and 'shopView/goods/'..name or 'shopView/'..name
        end)
        local box=root for part in key:gmatch("[^/]+") do box=assert(box:GetChild(part),key) end
        return box
    end
    local function emit(key,event,id,payload)
        local fn=get(key.."/hit").listeners[event]
        if fn then
            if payload=="nil" then return fn() end
            if payload=="empty" then return fn({}) end
            return fn({touchId=id})
        end
    end
    local function tap(key,id,payload)
        local box=get(key) while box do assert(box.visible,"hidden physical target") box=box.parent end
        emit(key,"down",id) emit(key,"up",id) return emit(key,"click",id,payload)
    end
    local function picker()
        assert(tap("shopView/removal",22)) assert(tap("pickerView/card1",22))
        assert(ui.mode=="picker" and ui.selected)
    end
    return ui,get,emit,tap,picker
end

local function test(name,fn) fn();print('ok source shop - '..name) end

-- Evaluate the generated cursor area's inherited transform each frame, then
-- deliver native-style enter/exit events. A stationary pointer must not churn
-- focus when the presentation moves underneath it.
local function pointerDriver(ui,get,emit)
 local previous,transitions=nil,0
 local function bounds(i)
  local hit=get('shopView/card'..i..'/hit')
  local x,y,w,h=0,0,hit.size[1],hit.size[2]
  local node=hit
  while node~=get('shopView') do
   x=x*node.scale[1]+node.x;y=y*node.scale[2]+node.y
   w=w*node.scale[1];h=h*node.scale[2];node=node.parent
  end
  return x-w/2,y-h/2,x+w/2,y+h/2
 end
 local function tick(x,y)
  local target
  for i=1,7 do
   local left,bottom,right,top=bounds(i)
   if x>=left and x<=right and y>=bottom and y<=top then target='shopView/card'..i end
  end
  if target~=previous then
   transitions=transitions+1
   if previous then emit(previous,'exit') end
   if target then emit(target,'enter') end
   previous=target
  end
  ui:update(1/60)
  return previous,transitions
 end
 return tick,bounds
end

test('desktop relic preview cancels freely and confirms exactly once',function()
 local ui,get,_,tap=setup(false);local run=ui.run
 local key='shopView/relic3'
 local offer=run.nodeFlow.relics[3];local gold=run.gold
 local before=#run.relics;local old=ui.actions[key].handler
 assert(tap(key,1));assert(run.gold==gold and #run.relics==before,'item preview charged')
 assert(get('shopView/detail').visible and #get('shopView/detail/description').text>0)
 assert(not old(),'pre-render item callback must be stale')
 assert(tap('back',2));assert(run.gold==gold and #run.relics==before)
 assert(tap(key,3));local confirm=ui.actions.confirm.handler
 assert(tap('confirm',4));assert(run.gold==gold-offer.price and #run.relics==before+1)
 assert(not confirm());assert(run.gold==gold-offer.price and #run.relics==before+1)
end)
test('relic and touch potion confirmations cannot buy a Courier replacement',function()
 for _,category in ipairs({'relics','potions'})do
  local ui,_,_,tap=setup(category=='potions');local run=ui.run
  run.relics[#run.relics+1]='courier';ui:render()
  local slot=category=='relics' and 3 or 1
  local key=category=='relics' and 'shopView/relic3' or 'shopView/potion1'
  local offer=run.nodeFlow[category][slot]
  assert(tap(key,1));local stale=ui.actions.confirm.handler
  if category=='relics' then assert(Nodes.buyRelic(run,offer.id)) else assert(Nodes.buyPotion(run,slot)) end
  assert(run.nodeFlow[category][slot]~=offer,'Courier must replace the selected offer')
  local before=Combat.copy(run)
  assert(not stale(),'confirmation may not buy the replacement offer');same(before,run)
 end
end)
test('desktop potion click only buys the Courier quote held by that gesture',function()
 local ui,get,emit,tap=setup(false);local run=ui.run
 run.relics[#run.relics+1]='courier';ui:render()
 local key='shopView/potion1'
 local offer=run.nodeFlow.potions[1]
 emit(key,'down',1)
 assert(Nodes.buyPotion(run,1));ui:render()
 assert(run.nodeFlow.potions[1]~=offer,'Courier must replace the old offer')
 emit(key,'up',1)
 local before=Combat.copy(run)
 assert(not emit(key,'click',1));same(before,run)
 local replacement=run.nodeFlow.potions[1]
 assert(tap(key,2));assert(run.potions[2]==replacement.id and run.gold==before.gold-replacement.price)
 assert(not get('confirm').visible)
 before=Combat.copy(run)
 assert(not emit(key,'click',2));same(before,run)
end)
test('hovering any card leaves every unselected card and price anchored',function()
 local ui,get,emit=setup(false)
 local base={}
 for i=1,7 do base[i]={get('shopView/card'..i).y,get('shopView/price'..i).y} end
 for focus=1,7 do
  emit('shopView/card'..focus,'enter');ui:update(.2)
  for i=1,7 do if i~=focus then
   assert(get('shopView/card'..i).y==base[i][1],'unselected card moved: '..i)
   assert(get('shopView/price'..i).y==base[i][2],'unselected price moved: '..i)
  end end
  emit('shopView/card'..focus,'exit');ui:update(.2)
 end
end)
test('stationary pointer on either lower card top edge never cycles focus or its neighbour',function()
 for i=6,7 do
  local ui,get,emit=setup(false);local gold=ui.run.gold
  local tick,bounds=pointerDriver(ui,get,emit)
  local left,_,right,top=bounds(i)
  for frame=1,60 do
   local focus,changes=tick((left+right)/2,top-.1)
   assert(focus=='shopView/card'..i and changes==1,'stationary top edge repeatedly enters/exits')
  end
  assert(get('shopView/card'..i..'/glow').visible)
  assert(not get('shopView/card'..(13-i)..'/glow').visible)
  assert(ui.run.gold==gold)
 end
end)

test('all card edges keep stable targets and moving to a neighbour or empty space releases focus',function()
 local ui,get,emit=setup(false)
 for i=1,7 do
  for _,edge in ipairs({'top','bottom','left','right'}) do
   local tick,bounds=pointerDriver(ui,get,emit)
   local left,bottom,right,top=bounds(i)
   local x=edge=='left' and left+.1 or edge=='right' and right-.1 or (left+right)/2
   local y=edge=='top' and top-.1 or edge=='bottom' and bottom+.1 or (bottom+top)/2
   for frame=1,60 do
    local focus,changes=tick(x,y)
    assert(focus=='shopView/card'..i and changes==1,'animated face changed its edge target: '..i..' '..edge)
   end
   local neighbour=i%7+1
   local nl,nb,nr,nt=bounds(neighbour)
   local focus,changes=tick((nl+nr)/2,(nb+nt)/2)
   assert(focus=='shopView/card'..neighbour and changes==2)
   focus,changes=tick(-1000,-1000)
   assert(focus==nil and changes==3)
   for frame=1,60 do tick(-1000,-1000) end
   assert(get('shopView/card'..i).scale[1]==1 and not get('shopView/card'..i..'/glow').visible)
  end
 end
end)
test('desktop hover enlarges the whole face and moves its price without purchasing',function()
 local ui,get=setup(false);local gold=ui.run.gold
 get('shopView/card1/hit').listeners.enter({})
 ui:update(.2)
 assert(get('shopView/card1').scale[1]>1.1,'shop card needs real hover enlargement')
 assert(get('shopView/price1').y < -12,'price must follow the enlarged face')
 assert(ui.run.gold==gold)
 get('shopView/card1/hit').listeners.exit({});ui:update(.2)
 assert(get('shopView/card1').scale[1]==1)
end)
test('mobile card selection previews then confirms exactly one purchase',function()
 local ui,get,emit,tap=setup(true);local gold,deck=ui.run.gold,#ui.run.deck
 local price=ui.run.nodeFlow.cards[1].price
 assert(tap('shopView/card1',1));assert(ui.run.gold==gold and #ui.run.deck==deck,'preview must not purchase')
 assert(get('confirm/label').text:find('购买'));assert(get('shopView/card1/glow').visible)
 assert(tap('confirm',2));assert(ui.run.gold==gold-price and #ui.run.deck==deck+1)
 assert(not get('confirm').visible and get('back/label').text=='关闭')
end)
test('cancel and hide discard the mobile selection without a transaction',function()
 local ui,get,emit,tap=setup(true);local gold=ui.run.gold
 assert(tap('shopView/card6',1));assert(tap('back',2));assert(ui.run.gold==gold)
 assert(not get('confirm').visible and get('back/label').text=='关闭')
 assert(tap('shopView/card2',3));ui:setVisible(false);ui:setVisible(true);ui:render()
 assert(not get('confirm').visible and get('back/label').text=='关闭' and ui.run.gold==gold)
end)
test('a changed quote retires selection and an already pressed confirmation',function()
 local ui,get,emit,tap=setup(true);local gold=ui.run.gold
 assert(tap('shopView/card1',1));emit('confirm','down',2)
 ui.run.nodeFlow.cards[1].price=ui.run.nodeFlow.cards[1].price+1
 ui:update(.02);emit('confirm','up',2);assert(not emit('confirm','click',2))
 assert(ui.run.gold==gold and not ui.run.nodeFlow.complete)
 assert(not get('confirm').visible and get('back/label').text=='关闭')
end)
test('touch relic and potion previews show complete text and require confirmation',function()
 for _,key in ipairs({'relic3','potion1'}) do
  local ui,get,emit,tap=setup(true);local gold=ui.run.gold
  assert(tap('shopView/'..key,1));assert(ui.run.gold==gold)
  assert(get('shopView/detail').visible and #get('shopView/detail/description').text>0)
  assert(tap('confirm',2));assert(ui.run.gold<gold)
 end
end)
test('desktop card preview cancels freely and confirmation buys exactly once',function()
 local ui,get,emit,tap=setup(false);local gold,deck=ui.run.gold,#ui.run.deck
 local price=ui.run.nodeFlow.cards[1].price
 assert(tap('shopView/card1',1));assert(ui.run.gold==gold and #ui.run.deck==deck)
 assert(get('confirm/label').text:find('购买'))
 assert(tap('back',2));assert(ui.run.gold==gold and #ui.run.deck==deck)
 assert(tap('shopView/card1',3));local stale=ui.actions.confirm.handler
 assert(tap('confirm',4));assert(ui.run.gold==gold-price and #ui.run.deck==deck+1)
 assert(not stale());assert(ui.run.gold==gold-price and #ui.run.deck==deck+1)
end)

test('touch can inspect unaffordable relics without arming a purchase',function()
 local ui,get,emit,tap=setup(true);ui.run.gold=0;ui:render()
 local before=Combat.copy(ui.run)
 assert(tap('shopView/relic3',1));ui:update(.2)
 assert(get('shopView/detail').visible and #get('shopView/detail/description').text>0)
 assert(get('confirm/label').text=='暂不可购买' and not ui.actions.confirm.enabled)
 assert(not tap('confirm',2));same(before,ui.run)
 assert(tap('back',3));assert(not get('shopView/detail').visible);same(before,ui.run)
end)

test('touch full-belt potion confirmation rejects without removing stock or leaving a selection',function()
 local ui,get,emit,tap=setup(true)
 while Run.potionCount(ui.run)<Run.potionCapacity(ui.run)do assert(Run.obtainPotion(ui.run,'fire_potion'))end
 ui:render();local before=Combat.copy(ui.run)
 assert(tap('shopView/potion1',1));ui:update(.2)
 assert(get('shopView/detail').visible and #get('shopView/detail/description').text>0)
 assert(get('confirm/label').text:find('购买',1,true) and ui.actions.confirm.enabled)
 local ok,why=tap('confirm',2);assert(not ok and why=='potion_slots_full');same(before,ui.run)
 assert(not get('confirm').visible and get('back/label').text=='关闭')
 assert(tap('shopView/potion1',3))
 ui:setVisible(false);ui:setVisible(true);ui:render()
 assert(not get('shopView/detail').visible and not get('confirm').visible and get('back/label').text=='关闭');same(before,ui.run)
end)
test('touch unaffordable potion previews only the current quote without enabling purchase',function()
 local ui,get,emit,tap=setup(true);ui.run.gold=0;ui:render()
 local detail,confirm=get('shopView/detail'),get('confirm')
 local function inspect(id)
  local before=Combat.copy(ui.run)
  assert(not tap('shopView/potion1',id))
  emit('shopView/potion1','exit',id);ui:update(.2)
  local expected=require('abyss_potion_text').describe(ui.run,ui.run.nodeFlow.potions[1].id)
  assert(detail.visible and detail:GetChild('description').text==expected,'unaffordable potion effects missing')
  assert(not confirm.visible and ui.notice:find('金币不足',1,true))
  same(before,ui.run)
 end
 inspect(1)
 assert(tap('shopView/relic1',2))
 assert(detail.visible and detail:GetChild('description').text==get('shopView/relic1/description').text)
 assert(tap('back',3));assert(not detail.visible and not confirm.visible)
 inspect(4)
 assert(tap('back',5));advanceShop(ui)
 assert(not ui.shopOpen and not detail.visible)
 assert(tap('merchant/talk',6));advanceShop(ui)
 assert(ui.shopOpen and not detail.visible and not confirm.visible)
 inspect(7)
 local potions=ui.run.nodeFlow.potions
 ui.run.gold=potions[1].price;ui:update(.2)
 assert(not detail.visible and not confirm.visible,'affordable potion still has a read-only preview')
 ui:render()
 assert(tap('shopView/potion1',8));assert(detail.visible and confirm.visible and ui.actions.confirm.enabled)
 assert(tap('back',9))
 ui.run.gold=0;ui:render()
 inspect(10)
 potions[1],potions[2]=assert(potions[2]),potions[1]
 ui:update(.2)
 assert(not detail.visible and not confirm.visible,'replaced potion still has a read-only preview')
end)

for _,timing in ipairs({'after release','during render'}) do
 test('touch unaffordable potion rejects a replacement '..timing,function()
  local ui,get,emit,tap=setup(true)
  local key='shopView/potion1'
  local offers=ui.run.nodeFlow.potions
  offers[1].id='fire_potion'
  ui.run.gold=0;ui:render()
  local original=offers[1]
  local replacement=Combat.copy(original);replacement.id='liquid_memories'
  local swapped=false
  local function swap()
   swapped=true;offers[1]=replacement
  end
  if timing=='during render' then
   local back=get('back')
   local position=back.SetAnchoredPosition
   function back:SetAnchoredPosition(x,y)
    self.SetAnchoredPosition=position
    position(self,x,y)
    swap()
    ui:render()
   end
  end
  emit(key,'down',31);emit(key,'up',31)
  if timing=='after release' then swap() end
  local ok=emit(key,'click',31)
  assert(swapped and not ok and not get('confirm').visible)
  local detail=get('shopView/detail')
  assert(not detail.visible,timing..': old touch previewed '..replacement.id)
  assert(ui.run.gold==0 and not original.sold and not replacement.sold and Run.potionCount(ui.run)==0)
  ui:render()
  local accepted,why=tap(key,32)
  assert(not accepted and why=='unavailable_action' and detail.visible and not get('confirm').visible)
  assert(detail:GetChild('description').text==require('abyss_potion_text').describe(ui.run,replacement.id))
  assert(ui.notice:find('金币不足',1,true) and ui.run.gold==0 and not replacement.sold and Run.potionCount(ui.run)==0)
 end)
end

local function countSameWrites(get, first, last)
 local writes={same=0,total=0}
 local function watch(box,method,read)
  local original=box[method]
  box[method]=function(self,...)
   local before={read(self)}
   local sameValue=true
   for i,value in ipairs({...}) do if value~=before[i] then sameValue=false end end
   writes.total=writes.total+1
   if sameValue then writes.same=writes.same+1 end
   return original(self,...)
  end
 end
 local function scale(box) return table.unpack(box.scale) end
 local function position(box) return box.x,box.y end
 for i=first,last do
  local card=get('shopView/card'..i)
  local hit=card:GetChild('hit')
  watch(card,'SetLocalScale',scale)
  watch(card,'SetAnchoredPosition',position)
  watch(hit,'SetLocalScale',scale)
  watch(hit,'SetAnchoredPosition',position)
  watch(card:GetChild('glow'),'SetVisible',function(box) return box.visible end)
  watch(get('shopView/price'..i),'SetAnchoredPosition',position)
 end
 return writes
end

local function hoverWrites()
 local ui,get,emit=setup(false)
 local target,stable=countSameWrites(get,1,1),countSameWrites(get,2,7)
 local duration=Theme.layout.nativeNode.shop.hoverDuration
 emit('shopView/card1','enter')
 for _=1,36 do ui:update(duration/36) end
 assert(get('shopView/card1').scale[1]>1,'fixture must animate the chosen face')
 print(('AUD-05 desktop 36 frames: unchanged slots %d writes (%d same), focused slot %d writes (%d same)')
  :format(stable.total,stable.same,target.total,target.same))
 return stable.total+target.same
end

test('AUD-05 desktop hover skips unchanged shelf work',function()
 assert(hoverWrites()==0,'shop hover repeated unchanged shelf work')
end)

test('a rejected final card scale is retried without repainting the other slots',function()
 local ui,get,emit=setup(false)
 local card=get('shopView/card1')
 local original=card.SetLocalScale
 local rejected=false
 card.SetLocalScale=function(box,...)
  if not rejected then rejected=true;return false end
  return original(box,...)
 end
 local stable=countSameWrites(get,2,7)
 emit('shopView/card1','enter');ui:update(.3);ui:update(.3)
 assert(rejected and card.scale[1]==Theme.layout.nativeNode.shop.hoverScale)
 assert(stable.total==0)
end)

local function selectionWork()
 local ui,get,_,tap=setup(true)
 local stable=countSameWrites(get,2,7)
 local project,projectRoom,definition=Nodes.view,Nodes.roomView,Combat.cardDefinition
 local projects,definitions=0,0
 Nodes.view=function(...) projects=projects+1;return project(...) end
 Nodes.roomView=function(...) projects=projects+1;return projectRoom(...) end
 Combat.cardDefinition=function(...) definitions=definitions+1;return definition(...) end
 assert(tap('shopView/card1',1))
 assert(tap('back',2))
 Nodes.view,Nodes.roomView,Combat.cardDefinition=project,projectRoom,definition
 assert(not get('confirm').visible and get('back/label').text=='关闭')
 print(('AUD-05 mobile select + cancel: %d node projections, %d card definitions, unchanged slots %d writes')
  :format(projects,definitions,stable.total))
 return projects+definitions+stable.total
end


test('AUD-05 mobile selection and cancellation skip unchanged shelf work',function()
 assert(selectionWork()==0,'mobile shop interaction repeated unchanged shelf work')
end)

test('selection falls back to the shelf renderer after a different offer changes',function()
 local ui,get,_,tap=setup(true)
 local run=ui.run
 local before=ui.actions['shopView/card2'].handler
 local offer=run.nodeFlow.cards[2]
 offer.price=offer.price+7
 assert(tap('shopView/card1',1))
 assert(get('shopView/price2/value').text==tostring(offer.price))
 assert(not before(),'previous price is not an actionable quote')
 assert(tap('shopView/card2',2))
 assert(get('confirm/label').text=='购买 · '..offer.price)
 assert(tap('confirm',3));assert(get('shopView/price2/value').text=='已售出')
end)

test('replacing the shelf list rebinds confirmation even when every offer is unchanged',function()
 local ui,_,_,tap=setup(true)
 local run,flow=ui.run,ui.run.nodeFlow
 flow.cards={table.unpack(flow.cards)}
 local gold,price=run.gold,flow.cards[1].price
 assert(tap('shopView/card1',1))
 assert(tap('confirm',2),'fresh confirmation must use the current shelf list')
 assert(run.gold==gold-price and run.nodeFlow.cards[1].sold)
end)

test('a native art binding invalidates the selection-only refresh',function()
 local ui,get,_,tap=setup(true)
 local cards=require('abyss_card_display')
 local id=ui.run.nodeFlow.cards[2].id
 local metadata={cardId=id,runtime=true}
 local before=ui.presentation[id].nativeArt
 local write,painted=cards.writeNativeArt,false
 cards.writeNativeArt=function(box,definition,art,...)
  if box==get('shopView/card2') and art==metadata then painted=true end
  return write(box,definition,art,...)
 end
 cards.bindNativeAssets(ui.presentation,{[id]=metadata})
 local accepted=tap('shopView/card1',1)
 cards.writeNativeArt,ui.presentation[id].nativeArt=write,before
 assert(accepted and painted,'fresh art on an unselected slot must be submitted')
end)

test('selection chrome matches a full shelf render and old confirmations stay stale',function()
 local ui,get,_,tap=setup(true)
 local border=get('shopView/card1/border')
 local resting=border.imageColor
 assert(tap('shopView/card1',1))
 local focused=border.imageColor
 assert(focused~=resting and get('shopView/card1/glow').visible)
 ui:render();same(focused,border.imageColor)
 local stale=ui.actions.confirm.handler
 assert(tap('back',2));same(resting,border.imageColor)
 assert(tap('shopView/card1',3))
 assert(not stale(),'an old confirmation must not regain its quote after reselecting the same card')
 assert(tap('back',4))
end)

test('mobile focus stops reading a control after the Node UI retires',function()
 local ui,get,emit=setup(true)
 local card=get('shopView/card1')
 emit('shopView/card1','down',71)
 emit('shopView/card1','up',71)
 local read=card.GetChild
 local retired,invalidReads=false,0
 function card:GetChild(name)
   local child=read(self,name)
   if name=='border' then
     self.GetChild=read
     ui:onEngineDestroy()
     retired=ui.destroyed and ui.run==nil
     self.alive=false
     self.GetChild=function()invalidReads=invalidReads+1;error('shop focus native read after retirement')end
   end
   return child
 end
 local ok,why=pcall(emit,'shopView/card1','click',71)
 assert(retired and invalidReads==0 and ok,'focus paint kept reading after the shop owner retired')
end)

test('a fresh mobile touch buys the actual Courier replacement once',function()
 local ui,get,emit,tap=setup(true);local run=ui.run
 run.relics[#run.relics+1]='courier';ui:render()
 local first=run.nodeFlow.cards[1]
 assert(tap('shopView/card1',1));local stale=ui.actions.confirm.handler
 emit('confirm','down',2)
 assert(Nodes.buyCardSlot(run,1))
 local replacement=run.nodeFlow.cards[1]
 assert(replacement~=first and not replacement.sold)
 local gold,deck=run.gold,#run.deck
 ui:update(.02)
 emit('confirm','up',2);assert(not emit('confirm','click',2))
 assert(not stale())
 assert(run.gold==gold and #run.deck==deck)
 assert(tap('shopView/card1',3));assert(tap('back',4))
 assert(run.gold==gold and #run.deck==deck)
 assert(tap('shopView/card1',5))
 assert(get('confirm/label').text=='购买 · '..replacement.price)
 local confirm=ui.actions.confirm.handler
 assert(tap('confirm',6))
 assert(run.gold==gold-replacement.price and #run.deck==deck+1)
 assert(run.deck[#run.deck].cardId==replacement.id)
 assert(not confirm() and not emit('confirm','click',6))
 assert(run.gold==gold-replacement.price and #run.deck==deck+1)
end)
