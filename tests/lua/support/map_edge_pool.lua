local maps, template, roomTemplate, binding = ...
local Map, MapUI = require('abyss_map'), require('abyss_map_ui')
local Layout = require('abyss_map_layout')
local EdgePool = require('abyss_map_edge_pool')
local Data = require('abyss_data')

local Control = {}
function Control:GetChild(name) return self.children[name] end
function Control:GetChildren()
    local children={}
    for _,child in pairs(self.children) do children[#children+1]=child end
    return children
end
function Control:SetVisible(value) self.visible=value end
function Control:SetAnchoredPosition(x,y) self.x,self.y=x,y end
function Control:SetSizeDelta(w,h) self.sizeDeltaX,self.sizeDeltaY=w,h end
function Control:SetLocalRotation(x,y,z) self.localRotationZ=z end
function Control:SetImage(_,image) self.image=image end
function Control:AddCursorEventListener(event,callback)
    assert(not self.listeners[event])
    self.listeners[event]=callback
end
function Control:RemoveCursorEventListener(event,callback)
    assert(self.listeners[event]==callback,'incorrect listener retirement')
    self.listeners[event]=nil
end
local function control(spec,parent)
    local node=setmetatable({name=spec.name, parent=parent, alive=true, children={}, listeners={},
        x=(spec.position or {})[1],y=(spec.position or {})[2],sizeDeltaX=spec.size[1],
        sizeDeltaY=spec.size[2],visible=spec.visible~=false},{__index=Control})
    for _,child in ipairs(spec.children or {}) do node.children[child.name]=control(child,node) end
    return node
end
local function mapControl(panel,name)
    for _,group in ipairs(panel:GetChildren()) do
        local node=group:GetChild(name)
        if node then return node end
    end
    error('missing map control '..name)
end

local function ink(r,g,b,a) return table.concat({r,g,b,a}, ',') end
local function nativeMap(seed,activeOptions,onChoose)
    local root, serial, live, peak = control(maps[2]),0,0,0
    local roomLive,roomPeak=0,0
    local lookups,groupCensuses = 0,0
    function root:GetChild(name)
        if name:match('^mapGroup%d+$') then lookups=lookups+1 end
        return Control.GetChild(self,name)
    end
    function root:GetChildren()
        groupCensuses=groupCensuses+1
        return Control.GetChildren(self)
    end
    local fail, deny, detach
    local pool = EdgePool.new(root,binding,function(index,parent)
        local room=index==binding.room.templateIndex
        assert(room or index==binding.templateIndex)
        local control = control(room and roomTemplate or template,parent)
        serial = serial+1
        if room then roomLive=roomLive+1;roomPeak=math.max(roomPeak,roomLive)
        else live=live+1;peak=math.max(peak,live) end
        control.id = serial
        parent.children[serial] = control
        assert(#parent:GetChildren()<=50)
        if fail then error('attached allocation fault') end
        return control
    end,function(control)
        if deny then return false end
        control.parent.children[control.id] = nil
        if detach then
            control.alive=nil
            setmetatable(control,{__index=function(_,name)
                if name=='alive' then
                    if detach=='throw' then error('detached handle cannot read alive') end
                    return nil
                end
                return Control[name]
            end})
            error('native destroy detached before throwing')
        end
        control.alive=false
        if control.name==roomTemplate.name then roomLive=roomLive-1 else live=live-1 end
        return true
    end)
    assert(lookups==0 and groupCensuses==0,'closed edge pool queried native map layers')
    local ui
    ui = MapUI.new(root,nil,onChoose or function(node) return Map.choose(ui.map,node.id) end,'click',activeOptions)
    ui:bindEdgePool(pool)
    assert(live==0 and roomLive==0 and serial==0 and lookups<=6 and groupCensuses==0,'closed map allocated or re-queried layers')
    ui.map=Map.generate(Data,seed)
    return {root=root,ui=ui,pool=pool,counts=function()return live,peak,serial end,
        roomCounts=function()return roomLive,roomPeak end,
        fail=function(value)fail=value end,deny=function(value)deny=value end,
        detach=function(value)detach=value end,
        confirm=function(node)rawset(node,'alive',false);live=live-1 end}
end

local function occupant(ui,room)
    for _,id in pairs(ui.slots) do
        if ui.roomFx[id].box==room then return id end
    end
end

local function mark(node)
    return table.concat({node.x or 0,node.y or 0,node.sizeDeltaX,node.sizeDeltaY,
        node.localRotationZ or 0,node.imageColor or ''}, '|')
end

local function visibleRooms(root,pooled,visit)
    for i=3,5 do
        local group=root:GetChild('mapGroup'..i)
        local host=pooled and group:GetChild('roomPool') or group
        for _,room in ipairs(host:GetChildren())do
            if room.visible and (pooled or room.name:match('^node%d+$')) then visit(room) end
        end
    end
end

local function roomPaint(root,pooled)
    local marks={}
    visibleRooms(root,pooled,function(room)
        local icon,ring,hit,label=room:GetChild('icon'),room:GetChild('ring'),room:GetChild('hit'),room:GetChild('emeraldLabel')
        marks[#marks+1]=table.concat({mark(room), icon.visible and mark(icon)..':'..tostring(icon.image) or '',
            ring.visible and mark(ring)..':'..tostring(ring:GetChild('outline').imageColor)..':'..tostring(ring:GetChild('brush').imageColor) or '',
            hit.visible and mark(hit) or '', label.visible and mark(label) or ''},'/')
    end)
    table.sort(marks)
    return table.concat(marks,';')
end

local function roomHit(root,reference)
    local hit
    visibleRooms(root,true,function(room)
        if room.x==reference.x and room.y==reference.y then hit=room:GetChild('hit') end
    end)
    return assert(hit,'visible room has no native hit')
end

local function projected(root,pooled)
    local marks={}
    for i=1,3 do
        local group=root:GetChild('mapGroup'..i)
        local edges=pooled and group:GetChild('edgePool'):GetChildren() or group:GetChildren()
        for _,edge in ipairs(edges) do
            if edge.visible and (pooled or edge.name:match('^edge%d+$')) then
                local row={mark(edge)}
                for dash=1,8 do
                    local control=edge:GetChild('routeInk'..dash)
                    if control.visible then row[#row+1]=mark(control) end
                end
                marks[#marks+1]=table.concat(row,'/')
            end
        end
    end
    table.sort(marks)
    return table.concat(marks,';')
end

local function options(hudTop,bossName)
    return {embedded=true,color=ink,imageSource='static',hudTop=hudTop,
        cursor={CursorDown='down',CursorUp='up',CursorDrag='drag'},
        bossName=function()return bossName end}
end

for _,demo in ipairs({{42,nil},{16,170}}) do
    local seed,hudTop=demo[1],demo[2]
    local bossName=next(Layout.bossInk.variants)
    local native=nativeMap(seed,options(hudTop,bossName))
    local legacyMap=Map.generate(Data,seed)
    local legacyRoot=control(maps[1])
    local legacy=MapUI.new(legacyRoot,legacyMap,function(node)return Map.choose(legacyMap,node.id)end,
        'click',options(hudTop,bossName))
    native.ui:setVisible(true)
    assert(native.counts()>0)
    local count=0
    for step=0,8 do
        local y=Layout.bossTreasureMaxScroll*step/8
        assert(legacy:setScroll(y) and native.ui:setScroll(y))
        assert(projected(legacyRoot,false)==projected(native.root,true),'route geometry drift at '..y)
        assert(roomPaint(legacyRoot,false)==roomPaint(native.root,true),'room projection drift at '..y)
        count=count+1
    end
    local live,peak,serial=native.counts()
    assert(live<Layout.maxEdges and peak<Layout.maxEdges)
    local rooms,roomPeak=native.roomCounts()
    assert(rooms>0 and roomPeak<Layout.maxNodes,'room pool eagerly allocated the complete map')
    assert(legacy:setScroll(0))
    assert(native.ui:setScroll(0))
    local slot,id=next(native.ui.slots)
    assert(id and slot)
    local reference=mapControl(legacyRoot,'node'..slot)
    local hit=roomHit(native.root,reference)
    local event={touchId=7}
    hit.listeners.down(event)
    hit.listeners.up(event)
    assert(native.ui:setScroll(Layout.bossTreasureMaxScroll))
    assert(native.ui:setScroll(0))
    assert(not hit.listeners.click(event),'stale room gesture crossed a viewport lease')
    hit=roomHit(native.root,reference)
    hit.listeners.down(event)
    native.ui:render()
    hit.listeners.up(event)
    assert(hit.visible and hit.listeners.click(event),'route pool blocked an immediate node tap')
    assert(native.ui.map.currentNodeId==id)
    local coveredCount=native.counts()
    local coveredRooms=native.roomCounts()
    native.ui:setVisible(false,true)
    assert(native.counts()==coveredCount and native.pool:ready(),'covered map lost edge material')
    assert(native.roomCounts()==coveredRooms,'covered map lost room material')
    assert(not native.pool:service(.25) and native.counts()==coveredCount)
    native.ui:setVisible(false)
    assert(native.counts()==0 and native.roomCounts()==0,'departed map retained live controls')
    print('map seed '..seed..' viewport states '..count..' peak edges '..peak..' peak rooms '..roomPeak..' allocated '..serial)
end

do
    local picked
    local opts=options()
    opts.available=function(map) return map.nodes end
    local native=nativeMap(42,opts,function(node) picked=node.id;return false end)
    native.ui:setVisible(true)
    local host=native.root:GetChild('mapGroup4'):GetChild('roomPool')
    local room=assert(host:GetChildren()[1])
    local hit=room:GetChild('hit')
    local first=assert(occupant(native.ui,room))
    local oldClick,oldDown,oldUp=hit.listeners.click,hit.listeners.down,hit.listeners.up
    local nextId
    for y=40,800,40 do
        assert(native.ui:setScroll(y))
        nextId=occupant(native.ui,room)
        if nextId and nextId~=first then break end
    end
    assert(nextId and nextId~=first,'fixture did not reassign the physical room')
    assert(hit.listeners.click~=oldClick and hit.listeners.down~=oldDown and hit.listeners.up~=oldUp)
    assert(not oldClick() and picked==nil,'stale accessibility click reached a replacement room')
    local event={touchId=73}
    assert(not oldDown(event) and not oldUp(event))
    hit.listeners.click()
    assert(picked==nextId,'late down poisoned the fresh accessibility click')
    picked=nil
    hit.listeners.down(event)
    assert(not oldUp(event) and picked==nil)
    hit.listeners.up(event)
    hit.listeners.click(event)
    assert(picked==nextId,'late up consumed the fresh room gesture')

    assert(native.ui:setScroll(0))
    local repeated=assert(occupant(native.ui,room))
    local retired=hit.listeners.click
    picked=nil
    native.ui.map=Map.generate(Data,42)
    assert(not retired() and picked==nil,'old map input reached a replacement map before paint')
    native.ui:render()
    assert(occupant(native.ui,room)==repeated)
    assert(hit.listeners.click~=retired)
    assert(not retired() and picked==nil,'repeated room ID reused a previous map listener')
    hit.listeners.down(event)
    hit.listeners.up(event)
    hit.listeners.click(event)
    assert(picked==repeated,'replacement map did not publish its room listener')
end

do
    local native=nativeMap(42,options())
    local pool=native.pool
    local active=function()return true end
    assert(not pool:ready())
    assert(pool:begin())
    for slot=1,Layout.maxEdges do assert(pool:lease(slot,active)) end
    assert(pool:finish(active))
    assert(native.counts()==126,'legal maximum was capped')
    native.deny(true)
    assert(not pool:release() and not pool:begin() and native.counts()==126)
    native.deny(false)
    assert(not pool:service(.1) and native.counts()==126)
    assert(pool:service(.15) and not pool:ready())
    assert(pool:begin() and native.counts()==0)
    native.fail(true)
    assert(not pcall(pool.lease,pool,1,active))
    assert(native.counts()==0,'allocation that attached before raising was not retired')
    native.fail(false)
    assert(pool:begin() and pool:lease(1,active) and pool:finish(active))

    local host=native.root:GetChild('mapGroup1'):GetChild('edgePool')
    local calls=0
    host.GetChildren=function()calls=calls+1;error('dead engine parent')end
    host.SetVisible=function()calls=calls+1;error('dead engine parent')end
    native.ui:onEngineDestroy()
    assert(calls==0 and not pool:ready() and not pool:service(.25),'engine teardown touched a dead handle')
end

do
    local native=nativeMap(16,options())
    local pool=native.pool
    native.ui:setVisible(true)
    assert(pool:ready())
    native.deny(true)
    native.ui:setVisible(false)
    assert(not pool:ready() and native.counts()>0 and native.roomCounts()>0)
    native.ui:setVisible(true)
    local shown
    local cover={SetVisible=function(_,v)shown=v end,SetAsLastSibling=function()end,GetChild=function()return nil end}
    local gate=require('abyss_page_reveal').new(cover,function()return pool:ready()end)
    local intent={page='mapPanel',mode='map',run={}}
    assert(gate:request(intent) and not gate:step(intent) and shown,'pending edge cleanup uncovered the map')
    native.deny(false)
    assert(pool:service(.25) and native.counts()==0 and native.roomCounts()==0,'hidden retirement was not retried')
    assert(not gate:step(intent) and shown,'cleanup completion published before painting')
    native.ui:render()
    assert(pool:ready() and not gate:step(intent) and shown)
    assert(gate:step(intent) and not shown)
end
do
    local native=nativeMap(42,options())
    local pool,active=native.pool,function()return true end
    assert(pool:begin())
    local edge=assert(pool:lease(1,active))
    native.detach('throw')
    assert(not pool:release() and #edge.parent:GetChildren()==0)
    assert(not pool:begin() and native.counts()==1)
    native.detach('unknown')
    assert(not pool:service(.25) and not pool:begin() and native.counts()==1)
    native.confirm(edge)
    assert(pool:service(.25) and pool:begin() and native.counts()==0)
end
