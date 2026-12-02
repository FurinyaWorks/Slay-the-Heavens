local materials, cardParts = ...
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Map, Run = require('abyss_map'), require('abyss_run')
local NodeUI = require('abyss_node_ui')
local NodeCards = require('abyss_node_ui_materials')
local Scenery = require('abyss_node_ui_scenery')
local RelicView = require('abyss_relic_view_ui')
local Title = require('abyss_title_material')
local advanceShop = dofile('tests/lua/support/shop_timeline.lua')

local serial = 0
local function create(_, mount, name)
    local root = F.control(assert(F.Templates[name], name), mount)
    serial=serial+1
    mount.children['material'..serial]=root
    return root
end
local function destroy(root)
    for key,child in pairs(root.parent.children) do
        if child==root then root.parent.children[key]=nil;break end
    end
    F.destroyControl(root)
end
local function stage()
    return F.Viewport.apply(F.control({children=F.Layout}),1280,720)
end
local function color(r,g,b,a) return {r=r,g=g,b=b,a=a} end
local function options()
    return {enhancedRooms=true,imageSource='static',color=color}
end
local function node(kind, enableCards)
    local panel=stage():GetChild('nodePanel')
    local run,map=Run.new(F.Data,42),Map.generate(F.Data,42)
    local first=Map.available(map)[1]
    for _,entry in ipairs(map.nodes) do if entry.id==first.id then entry.type=kind end end
    assert(F.Nodes.enter(run,map,first.id))
    local platform=options()
    platform.nodeRoomScenery=function(root)
        return Scenery.new(root,{templates=materials.roomScenery,instantiate=create,destroy=destroy})
    end
    if enableCards then
        platform.nodeCardMaterials=function(onRelease)
            return NodeCards.new({
                readOnlyParts=function() return 'history',cardParts end,
                createReadOnlyPart=function(mount,part) return create(part.templateIndex,mount,part.name) end,
                destroy=destroy,
            },onRelease)
        end
    end
    local presentation=require('abyss_character_presentation').prepare(F.Presentation,run.data)
    local ui=NodeUI.new(panel,run,map,presentation,'click',nil,platform)
    ui:setVisible(true)
    return ui,panel
end
local function rootAt(box,role)
    local children=box:GetChild(role):GetChildren()
    assert(#children==1,box.name..'/'..role..' should own a material')
    return children[1]
end

do
    local ui,panel=node('treasure',true)
    local view=panel:GetChild('treasureView')
    local closed=rootAt(view:GetChild('closed'),'roomMaterial')
    assert(ui:press('treasureView/chest'))
    ui:update(.4)
    assert(not closed.alive)
    local opened=rootAt(view:GetChild('open'),'roomMaterial')
    ui:retireRun()
    assert(not opened.alive)
end

do
    local ui,panel=node('shop',true)
    local scenery=panel:GetChild('shopRoom')
    local backdrop=rootAt(scenery,'roomMaterial')
    assert(ui:press('merchant/talk'))
    advanceShop(ui)
    local shelf=panel:GetChild('shopView')
    local cloth=rootAt(shelf:GetChild('v25ShopCloth'),'roomMaterial')
    local card=shelf:GetChild('card1') or shelf:GetChild('goods'):GetChild('card1')
    local chrome=rootAt(card,'stsReferenceChrome')
    ui:render()
    assert(rootAt(card,'stsReferenceChrome')==chrome,'reused shop quote lost its card material')
    ui:setVisible(false,true)
    assert(chrome.alive and backdrop.alive and cloth.alive,'covered room released its retained projection')
    ui:setVisible(false)
    assert(not chrome.alive and not backdrop.alive and not cloth.alive)
    assert(not ui:press('merchant/talk'))
end

do
    local ui,panel=node('camp',true)
    assert(ui:press('campView/forge'))
    local picker=panel:GetChild('pickerView')
    local grid=picker:GetChild('forgeFit')
    if not grid.items[0] then grid=picker:GetChild('forgeScroll') end
    local cell=assert(grid.items[0])
    local chrome=rootAt(cell,'stsReferenceChrome')
    assert(ui:press('pickerView/'..grid.name..'/card1'))
    assert(not chrome.alive,'retired forge list kept its chrome')
    local preview=rootAt(picker:GetChild('before'),'stsReferenceChrome')
    assert(ui:press('back'))
    assert(not preview.alive,'leaving the preview should free its fixed face')
    local late=grid.refreshCallback
    ui:onEngineDestroy()
    late(cell,0)
    assert(#cell:GetChild('stsReferenceChrome'):GetChildren()==0)
end

do
    local ui,panel=node('shop',false)
    assert(ui:press('merchant/talk'))
    advanceShop(ui)
    local shelf=panel:GetChild('shopView')
    local card=shelf:GetChild('card1') or shelf:GetChild('goods'):GetChild('card1')
    assert(card:GetChild('name').text~='')
    assert(#card:GetChild('stsReferenceChrome'):GetChildren()==0)
    ui:retireRun()
end

do
    local root=stage()
    local platform=options()
    platform.relicShapes=require('abyss_relic_shapes').new(materials.relicShape,create,destroy)
    local panel,bar=root:GetChild('relicPanel'),root:GetChild('relicBar')
    local view=RelicView.new(panel,bar,'click',platform,function()return '' end,function()end,function()end)
    local run=Run.new(F.Data,42)
    local registry=F.Theme.lowCostArt.relic.assets
    local id='calling_bell'
    run.relics={id}
    view:refreshBar(run,true)
    local slot=bar:GetChild('slot1')
    local pool=slot:GetChild('iconArt')
    assert(#pool:GetChildren()==#registry[id].shapes and not slot:GetChild('icon').visible)
    view:refreshBar(run,true)
    assert(view:open(run,1))
    local single=panel:GetChild('single'):GetChild('iconArt')
    assert(#single:GetChildren()==#registry[id].shapes)
    view.selectedIndex=nil
    view:render()
    local rows=panel:GetChild('row1'):GetChild('slot'):GetChild('iconArt')
    assert(#single:GetChildren()==0 and #rows:GetChildren()==#registry[id].shapes)
    assert(view:close() and #single:GetChildren()==0 and #pool:GetChildren()>0)
    assert(#rows:GetChildren()==0)
    view:refreshBar(run,false)
    assert(#pool:GetChildren()==0)
    platform.relicShapes=nil
    view:refreshBar(run,true)
    assert(slot:GetChild('icon').visible and #pool:GetChildren()==0,'missing material must leave the atlas icon visible')
end

do
    local root=stage()
    local platform=options()
    platform.titleMaterial=Title.new(root,materials,create,destroy)
    local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',platform)
    local logo=root:GetChild('menuPanel'):GetChild('v25MainMenu'):GetChild('sts1TitleLogo')
    assert(not logo.visible,'title must wait for publication')
    for _=1,16 do ui:update(.05) end
    assert(logo.visible and #logo:GetChildren()>0)
    assert(ui:start())
    assert(#logo:GetChildren()==0 and not logo.visible)
    assert(ui:closeCharacters())
    for _=1,16 do ui:update(.05) end
    assert(logo.visible)
    ui:disable()
    assert(not logo.visible and #logo:GetChildren()==0)
end

print('PAGE_MATERIAL_CALLERS_PASS')
