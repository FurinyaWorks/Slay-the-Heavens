local H=dofile('tests/helpers/act2_event_ui.lua')
local templates=require('abyss_ui_templates')
local fixture=dofile('tests/lua/support/game_ui_fixture.lua')
local control=H.control
function H.control(spec,parent)
    if spec.kind=='grid' then return fixture.control(spec,parent) end
    local box=control(spec,parent)
    if spec.size then box.sizeDeltaX,box.sizeDeltaY=table.unpack(spec.size) end
    if spec.position then box.anchoredPositionX,box.anchoredPositionY=table.unpack(spec.position) end
    return box
end
local parts=require('room_parts')
local tier,live,serial='history',{},0
local function count(box)
    local n=1
    for _,child in ipairs(box:GetChildren())do n=n+count(child) end
    return n
end
local function addImageMethods(box)
    function box:SetFillHorizontal(direction,amount)
        assert(direction=='right' and amount==.5);self.fill=amount
    end
    function box:SetFillUnused()self.fill=nil end
    function box:SetPivot(x,y)self.pivot={x,y} end
    for _,child in ipairs(box:GetChildren())do addImageMethods(child) end
end
local port={
    readOnlyParts=function()return tier,parts[tier] end,
    createReadOnlyPart=function(mount,part)
        assert(#mount:GetChildren()==0)
        local box=H.control(assert(templates[part.name]),mount)
        addImageMethods(box)
        serial=serial+1
        box.id=serial
        assert(count(box)==part.nodes)
        mount.children[part.name]=box
        live[box]=true
        return box
    end,
    destroy=function(box)
        assert(live[box] and box.parent.children[box.name]==box)
        box.parent.children[box.name]=nil
        box.alive,live[box]=false,nil
    end,
}
local scenes={}
local scenery={templates=require('room_scenery')}
function scenery.instantiate(index,parent,name)
    assert(index==scenery.templates[name].templateIndex and not scenes[name])
    local box=H.control(templates[name],parent)
    parent.children[name],scenes[name]=box,box
    return box
end
function scenery.destroy(box)
    assert(scenes[box.name]==box and box.parent.children[box.name]==box)
    box.parent.children[box.name],scenes[box.name],box.alive=nil,nil,false
end
local function size()
    local n=0
    for _ in pairs(live)do n=n+1 end
    return n
end
local run,map=H.fixture('match_game')
local ui,get,shown,click=H.setup(run,map,{nodeCardMaterials=port,imageFillRight='right'})
assert(size()==0)
assert(click('eventView/option1'));assert(click('eventView/option1'))
assert(shown('pickerView/forgeGrid'))
local card='pickerView/forgeGrid/card1'
local hit=get(card..'/hit')
assert(click(card));assert(size()==2)
local mount=get(card..'/stsReferenceChrome')
local first=mount:GetChildren()[1]
assert(first and get(card..'/name').text~='')
ui:render()
assert(mount:GetChildren()[1]==first and get(card..'/hit')==hit and size()==2)
ui:setVisible(false,true)
assert(size()==2 and first.alive~=false)
ui:setVisible(true)
assert(mount:GetChildren()[1]==first)
local saved=H.snapshot(run)
ui:setVisible(false)
assert(size()==0 and not first.alive and #mount:GetChildren()==0)
tier='B'
ui:setVisible(true)
assert(size()==2 and mount:GetChildren()[1].name==parts.B[2].name and get(card..'/hit')==hit)
H.same(saved,run)
assert(click('pickerView/forgeGrid/card2'));assert(size()==4)
ui:update(2)
assert(size()==0)
ui:retireRun()
assert(size()==0)
local function room(kind)
    local r=H.Run.new(H.Data,42)
    local m=H.Map.generate(r.data,42)
    while true do
        local available=H.Map.available(m)
        for _,node in ipairs(available)do
            if node.type==kind then assert(H.Nodes.enter(r,m,node.id));return r,m end
        end
        assert(H.Map.choose(m,available[1].id))
    end
end
tier='history'
local shopRun,shopMap=room('shop')
local shop,shopGet,_,shopClick=H.setup(shopRun,shopMap,{nodeCardMaterials=port,nodeRoomScenery=scenery,imageFillRight='right',deferHiddenShopProducts=true,enhancedRooms=true})
assert(scenes.AbyssNodeShopRoom and not scenes.AbyssNodeShopCloth)
for _=1,10 do shop:update(1/60) end
assert(shop:press('merchant/talk'))
assert(scenes.AbyssNodeShopCloth and scenes.AbyssNodeShopRoom)
shop:update(2);shop:update(.1)
assert(size()==#shop.view.node.cards*2)
local shelfHit=shopGet('shopView/card1/hit')
local firstShelf=shopGet('shopView/card1/stsReferenceChrome'):GetChildren()[1]
assert(shopClick('shopView/card1'))
shop:setVisible(false,true)
assert(size()==#shop.view.node.cards*2 and firstShelf.alive~=false)
shop:setVisible(true)
shop:setVisible(false)
assert(size()==0 and firstShelf.alive==false and not next(scenes))
shop:setVisible(true)
for _=1,12 do shop:update(1/60) end
assert(size()==#shop.view.node.cards*2 and shopGet('shopView/card1/hit')==shelfHit)
local neowRun,neowMap=H.Run.new(H.Data,42),H.Map.generate(H.Data,42)
assert(H.Nodes.beginNeow(neowRun,neowMap,{bossCount=0}))
shop.run,shop.map=neowRun,neowMap
shop:render()
local figure=scenes.AbyssNodeNeowFigure
assert(figure and not scenes.AbyssNodeShopRoom and not scenes.AbyssNodeShopCloth)
assert(shop:press('eventView/option1') and figure==scenes.AbyssNodeNeowFigure)
shop:setVisible(false,true);assert(figure==scenes.AbyssNodeNeowFigure)
shop:setVisible(true);assert(figure==scenes.AbyssNodeNeowFigure)
local campRun,campMap=room('camp')
shop.run,shop.map=campRun,campMap
shop:render()
assert(size()==0)
local treasureRun,treasureMap=room('treasure')
shop.run,shop.map=treasureRun,treasureMap
shop:render()
assert(size()==0 and shopGet('treasureView').visible and figure.alive==false)
assert(scenes.AbyssNodeTreasureField and scenes.AbyssNodeTreasureClosed and not scenes.AbyssNodeTreasureOpen)
assert(shop:press('treasureView/chest') and scenes.AbyssNodeTreasureClosed and not scenes.AbyssNodeTreasureOpen)
shop:update(.55)
assert(scenes.AbyssNodeTreasureOpen and not scenes.AbyssNodeTreasureClosed)
shop:update(2)
assert(scenes.AbyssNodeTreasurePaper)
shop:retireRun()
assert(not next(scenes))
local forgeRun,forgeMap=room('camp')
-- Three native items exercise viewport reuse while keeping this test independent
-- of the starting deck's size and of the forge's twelve separate Match anchors.
while #forgeRun.deck>3 do table.remove(forgeRun.deck) end
local forge,forgeGet=H.setup(forgeRun,forgeMap,{enhancedRooms=true,nodeCardMaterials=port,imageFillRight='right'})
for _=1,6 do forge:update(.1) end
local grid=forgeGet('pickerView/forgeFit')
assert(grid.items[0] and size()==#forgeRun.deck*2)
local warm=grid.items[0]:GetChild('stsReferenceChrome'):GetChildren()[1]
assert(forge:press('campView/forge'))
assert(grid.items[0]:GetChild('stsReferenceChrome'):GetChildren()[1]==warm)
assert(forge:press('pickerView/forgeScroll/card1'))
assert(warm.alive==false and size()==4 and forge.selected==forgeRun.deck[1].uid)
assert(forge:press('back'));assert(size()==#forgeRun.deck*2 and not forge.selected)
forge:setVisible(false);assert(size()==0)
forge:setVisible(true);assert(size()==#forgeRun.deck*2)
forge:retireRun();assert(size()==0)
print('NODE_MATERIALS_PASS')

-- Inject faults reachable through the actual read-only material port. A native
-- may attach then throw or detach a still-live object before returning false.
local box=H.control({name='face',children={{name='stsReferenceBack'},{name='stsReferenceChrome'}}})
box.id=99999
local fault=setmetatable({},{__index=port})
local owner=require('abyss_node_ui_materials').new(fault,function()end)
local fails=true
function fault.createReadOnlyPart(parent,part)
    local b=port.createReadOnlyPart(parent,part)
    if fails and part.role=='stsReferenceChrome' then error('after attach') end
    return b
end
assert(not pcall(owner.ensure,owner,box) and size()==0)
fails=false
assert(owner:ensure(box)==box and size()==2)
local other=setmetatable({id=box.id},{__index=box})
assert(owner:ensure(other)==box and size()==2)
function fault.destroy(b)
    b.parent.children[b.name]=nil
    return false
end
assert(not pcall(owner.clear,owner) and size()==2)
function fault.destroy(b)
    b.alive,live[b]=false,nil
end
owner:clear();assert(size()==0)
function fault.createReadOnlyPart(parent,part)
    local b=port.createReadOnlyPart(parent,part)
    owner:clear()
    return b
end
fault.destroy=port.destroy
assert(not pcall(owner.ensure,owner,box) and size()==0)
print('NODE_MATERIAL_RETIREMENT_FAULTS_PASS')
