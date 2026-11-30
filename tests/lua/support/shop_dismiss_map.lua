local advanceShop = dofile('tests/lua/support/shop_timeline.lua')
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Map=require('abyss_map')
local cursor={CursorDown='down',CursorDrag='drag',CursorUp='up',CursorEnter='enter',CursorExit='exit',CursorEndDrag='endDrag'}
local h,r=F.fixture(nil,nil,nil,cursor,false,nil,{touchScreen=function()return true end})
h.seed=42;assert(F.start(h))
-- Existing reachable-map fixture policy: use original graph edges, then enter
-- the actual shop through GameUI's public coordinator, without a fabricated flow.
local routes=dofile('tests/lua/support/map_routes.lua')
local path=routes.to(h.map,function(n)return n.type=='shop'end)
for i=1,#path-1 do assert(Map.choose(h.map,path[i])) end
h:refresh();assert(h.mapUI:choose(routes.at(h.map,path[#path]).id))
assert(h.mode=='node' and h.run.nodeFlow.type=='shop')
local panel=r:GetChild('nodePanel')
local function get(root,path)
        path = path:gsub('^shopView/(%a+)', function(name)
            return (name:match('^relic') or name:match('^potion') or name:match('^removal'))
                and 'shopView/goods/'..name or 'shopView/'..name
        end)
 for name in path:gmatch('[^/]+')do root=assert(root:GetChild(name),path)end
 return root
end
local function receiver(root,path)
 local c=get(root,path);return c.kind=='cursorArea' and c or assert(c:GetChild('hit'),path)
end
local function emit(hit,kind,id)
 local fn=kind=='click' and (hit.click or hit.listeners.click) or hit.listeners[kind]
 return assert(fn,'missing actual '..kind)({touchId=id})
end
local function tap(hit,id)emit(hit,'down',id);emit(hit,'up',id);return emit(hit,'click',id)end
local function same(a,b)
 if type(a)~=type(b)then return false end
 if type(a)~='table'then return a==b end
 for k,v in pairs(a)do if not same(v,b[k])then return false end end
 for k in pairs(b)do if a[k]==nil then return false end end
 return true
end
-- Fund both relic quotes while retaining the generated shop and prices.
h.run.gold=10000
assert(tap(receiver(panel,'merchant/talk'),10));advanceShop(h.nodeUI)
local relic,outside=receiver(panel,'shopView/relic3'),receiver(panel,'shopDismiss')
local detail,confirm=get(panel,'shopView/detail'),receiver(panel,'confirm')
assert(tap(relic,11));assert(get(panel,'shopView/detail').visible)
local before=F.Combat.copy(h.run);local run,map,flow=h.run,h.map,h.run.nodeFlow
emit(outside,'down',12)
assert(tap(receiver(panel,'runRoute'),13));assert(h.routeOpen)
assert(not h.mapUI.navigationEnabled and not h.mapUI:choose('f1_l1'))
assert(tap(receiver(r,'mapPanel/previewBack'),14))
assert(h.mode=='node' and not h.routeOpen and h.run==run and h.map==map and h.run.nodeFlow==flow)
assert(same(before,h.run),'read-only Map and return must preserve complete Run/RNG')
-- A pending background press from the covered page cannot dismiss a new item.
assert(tap(relic,15));assert(get(panel,'shopView/detail').visible)
emit(outside,'up',12);emit(outside,'click',12)
assert(get(panel,'shopView/detail').visible,'covered-page tail dismissed fresh selection')
emit(confirm,'up',12);emit(confirm,'click',12)
assert(detail.visible and same(before,run),'returning from the read-only map must not let an old touch buy')
assert(tap(outside,16));assert(not get(panel,'shopView/detail').visible)
assert(same(before,h.run),'outside dismissal must not buy, leave or advance RNG')
assert(tap(relic,17));assert(get(panel,'shopView/detail').visible)
assert(same(before,h.run),'fresh item input must retain ordinary inspection')

-- A touch begun on blank space may end over the purchase target. That target
-- has no Down for this touch, even though the original quote is still live.
local oldName=detail:GetChild('name').text
local nextRelic,offer=receiver(panel,'shopView/relic1'),flow.relics[1]
assert(offer and offer.id~=flow.relics[3].id and not offer.unavailable and not offer.sold)
assert(get(panel,'confirm').visible,'the old quote must be purchasable')
emit(outside,'down',18)
assert(tap(nextRelic,19) and detail.visible and detail:GetChild('name').text~=oldName)
emit(confirm,'up',18);emit(confirm,'click',18)
assert(detail.visible and same(before,run),'a new quote must retain the old backdrop touch ownership')
assert(tap(relic,26) and detail:GetChild('name').text==oldName)

for _,kind in ipairs({'drag','exit','endDrag'}) do
    emit(outside,'down',27);emit(outside,kind,27)
    emit(confirm,'up',27);emit(confirm,'click',27)
    assert(detail.visible and same(before,run),'a backdrop '..kind..' must not become a purchase')
end
emit(outside,'down',28)
emit(outside,'down',20)
emit(confirm,'up',20);emit(confirm,'click',20)
assert(detail.visible and same(before,run),'a release over Buy must not buy or change the current quote')
emit(outside,'up',20);emit(confirm,'click',20)
assert(detail.visible and same(before,run),'Buy must also reject the released backdrop touch')
assert(emit(outside,'click',20) and not detail.visible,'blank touch must close the relic detail')
assert(not get(panel,'confirm').visible and get(panel,'shopView').visible and not flow.complete,
 'dismissal must clear the quote and keep the shop open')
assert(same(before,run),'dismissal must preserve Run, stock and RNG')

assert(tap(nextRelic,21) and detail.visible and detail:GetChild('name').text~=oldName,
 'a fresh touch must inspect a different relic')
emit(confirm,'up',28);emit(confirm,'click',28)
assert(detail.visible and same(before,run),'dismissing with another touch must not free a held backdrop owner')
emit(confirm,'up',20);emit(confirm,'click',20)
assert(detail.visible and same(before,run),'a late dismissal tail must not buy the new quote')
local price,id,relicCount=offer.price,offer.id,#run.relics
emit(outside,'down',22);emit(outside,'exit',22)
emit(confirm,'down',22)
emit(confirm,'up',20);emit(confirm,'click',20)
assert(detail.visible and same(before,run),'the old touch must not steal the new Buy gesture')
emit(confirm,'up',22)
assert(emit(confirm,'click',22) and run.gold==before.gold-price and #run.relics==relicCount+1
 and run.relics[#run.relics]==id and run.nodeFlow.relics[1].sold,'one fresh confirmation must buy exactly the displayed relic')
local purchased=F.Combat.copy(run)
emit(confirm,'click',22)
assert(same(purchased,run),'a repeated confirmation must not buy again')
local back=receiver(panel,'back')
assert(tap(back,23) and not get(panel,'shopView').visible and not run.nodeFlow.complete,'close the shelf before leaving')
h.nodeUI:update(.7)
assert(tap(back,24) and run.nodeFlow.complete and h.mode=='map','a fresh Back touch must leave the shop')
h:disable();print('POST697_GAMEUI_MAP_SHOP_PASS 1')
