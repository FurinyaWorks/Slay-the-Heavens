local materials, cardParts = ...
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Map, Run = require('abyss_map'), require('abyss_run')
local NodeUI = require('abyss_node_ui')
local CardQuality = require('abyss_card_quality_factory')
local Scenery = require('abyss_node_ui_scenery')
local RelicView = require('abyss_relic_view_ui')
local Title = require('abyss_title_material')
local advanceShop = dofile('tests/lua/support/shop_timeline.lua')

local serial = 0
local reparent,registerOrder,detach = dofile('tests/lua/support/treasure_room_native.lua')()
local pending,stageFailure,allocations = {},nil,0
local roomOrder,roomDestroys,matchAllocations=nil,0,0
local deferHolder
local shopAllocations,pickerAllocations,eventArtAllocations=0,0,0
local deferEventChildren,eventChildren,createEventHook

local function materializeFill(control)
    if control.kind=='image' then
        function control:SetFillUnused() self.enableMask=false end
        function control:SetFillHorizontal(side,amount) assert(side=='right' and amount==.5) end
    end
    for _,child in ipairs(control:GetChildren())do materializeFill(child) end
end
local function create(_, mount, name)
    local root = F.control(assert(F.Templates[name], name), mount)
    materializeFill(root)
    serial=serial+1
    mount.children['material'..serial]=root
    if name=='AbyssTreasureRoomContent' then
        allocations=allocations+1
        registerOrder(mount,{'details'})
        reparent(root,F.Templates[name],roomOrder)
    elseif name=='AbyssNodeMatchBoardContent' then
        matchAllocations=matchAllocations+1
        registerOrder(mount,{})
        reparent(root,F.Templates[name])
    elseif name=='AbyssNodeShopShelfContent' then
        shopAllocations=shopAllocations+1
        registerOrder(mount,{'v25ShopCloth'})
        reparent(root,F.Templates[name])
    elseif name=='AbyssNodePickerContent' then
        pickerAllocations=pickerAllocations+1
        registerOrder(mount,{'forgeShade','forgeFit','forgeScroll','forgePrompt','page','label','hint','forgeGrid','matchRetry'})
        reparent(root,F.Templates[name])
    end
    if name=='AbyssNodeEventArtContent' then
        eventArtAllocations=eventArtAllocations+1
        if deferEventChildren then
            eventChildren,root.children=root.children,{}
            deferEventChildren=false
        end
        mount.children['material'..serial]=nil
        mount.children[name]=root
        if createEventHook then createEventHook() end
    end
    if deferHolder==name then stageFailure=root;deferHolder=nil end
    return root
end
local function destroy(root)
    if root.name=='AbyssTreasureRoomContent' then roomDestroys=roomDestroys+1 end
    detach(root.parent,root)
    if stageFailure==root then
        root.parent=nil
        pending[root]=true
        return false
    end
    F.destroyControl(root)
end
local function stage()
    return F.Viewport.apply(F.control({children=F.Layout}),1280,720)
end
local function color(r,g,b,a) return {r=r,g=g,b=b,a=a} end
local function options()
    return {enhancedRooms=true,imageSource='static',imageFillRight='right',color=color}
end
local function nodeStage()
    for _,stageSpec in ipairs(F.Layout)do
        if stageSpec.name=='stage' then
            for _,spec in ipairs(stageSpec.children)do
                if spec.name=='nodePanel' then return F.control({name=stageSpec.name,children={spec}}) end
            end
        end
    end
    error('missing node panel in generated stage')
end
local function node(kind, tier, defer)
    local root=defer and not tier and nodeStage() or stage()
    local panel=root:GetChild('nodePanel')
    local run,map=Run.new(F.Data,42),Map.generate(F.Data,42)
    local first=Map.available(map)[1]
    for _,entry in ipairs(map.nodes) do if entry.id==first.id then entry.type=kind end end
    if not defer then assert(F.Nodes.enter(run,map,first.id)) end
    local platform=options()
    platform.nodeRoomScenery=function(root)
        return Scenery.new(root,{templates=materials.roomScenery,instantiate=create,destroy=destroy})
    end
    local quality=tier and CardQuality.new(root,create,destroy,{tiers=cardParts},nil,tier)
    if quality then platform.nodeCardMaterials=quality.nodeCardMaterials end
    local presentation=require('abyss_character_presentation').prepare(F.Presentation,run.data)
    local ui=NodeUI.new(panel,run,map,presentation,'click',nil,platform)
    if not defer then ui:setVisible(true) end
    return ui,panel,quality,first.id
end
local function rootAt(box,role)
    local children=box:GetChild(role):GetChildren()
    assert(#children==1,box.name..'/'..role..' should own a material')
    return children[1]
end

do
    local ui,panel,_,id=node('treasure','A',true)
    local view=panel:GetChild('treasureView')
    assert(#view:GetChildren()==1 and allocations==0 and not view.visible)
    assert(F.Nodes.enter(ui.run,ui.map,id))
    assert(ui:setVisible(true,nil,true)~=false)
    deferHolder='AbyssTreasureRoomContent'
    assert(ui:render()==false and not ui:presentationReady() and not view.visible)
    local chest=assert(view:GetChild('chest'))
    local holder=assert(stageFailure)
    assert(pending[holder] and allocations==1 and #holder:GetChildren()==0)
    ui:prepare(.25)
    assert(not ui:presentationReady() and allocations==1)
    stageFailure=nil
    ui:prepare(.25)
    assert(ui:presentationReady() and not holder.alive and allocations==1 and #view:GetChildren()==19)
    assert(view:GetChild('chest')==chest)
    assert(chest.parent==view and chest:GetSiblingIndex()==4)
    assert(view:GetChild('details'):GetSiblingIndex()==18)
    assert(chest.anchoredPositionY==60 and view:GetChild('v25RewardPaper').localScaleX>1)
    local closed=rootAt(view:GetChild('closed'),'roomMaterial')
    local hit=assert(chest:GetChild('hit'))
    assert(hit.click() and ui.run.nodeFlow.chest.opened)
    ui:update(.4)
    assert(not closed.alive)
    local opened=rootAt(view:GetChild('open'),'roomMaterial')
    ui:setVisible(false,true)
    assert(opened.alive and view:GetChild('chest')==chest)
    ui:setVisible(true,nil,true)
    ui:render()
    assert(opened.alive and allocations==1 and view:GetChild('chest')==chest)
    stageFailure=chest
    local mt=getmetatable(chest)
    local previous=mt.__index
    local fail='throw'
    mt.__index=function(self,key)
        if self==chest and key=='alive' and pending[chest] then
            if fail=='throw' then error('destroy detached before alive read') end
            if fail=='unknown' then return nil end
        end
        return previous(self,key)
    end
    ui:setVisible(false)
    assert(not panel.visible and not view.visible and not opened.alive and pending[chest])
    assert(not hit.click(),'detached input from a retired room generation was accepted')
    ui:setVisible(true,nil,true)
    assert(ui:render()==false and not ui:presentationReady() and allocations==1)
    fail='unknown'
    ui:prepare(.25)
    assert(ui:render()==false and not ui:presentationReady() and allocations==1)
    fail,stageFailure=nil,nil
    ui:prepare(.25)
    ui:render()
    assert(ui:presentationReady() and not chest.alive and allocations==2 and view:GetChild('chest')~=chest and not hit.click())
    local reopened=rootAt(view:GetChild('open'),'roomMaterial')
    ui:retireRun()
    assert(not reopened.alive and #view:GetChildren()==1)
end

do
    local ui,panel,_,id=node('treasure',nil,true)
    local view=panel:GetChild('treasureView')
    local rawShow=view.SetVisible
    local prior=allocations
    function view:SetVisible(visible)
        rawShow(self,visible)
        if not visible then ui:onEngineDestroy() end
    end
    assert(F.Nodes.enter(ui.run,ui.map,id))
    ui:setVisible(true,nil,true)
    assert(not pcall(ui.render,ui) and ui.destroyed and allocations==prior,
        'retired shell allocated after SetVisible')
end

do
    local ui,panel,_,id=node('treasure',nil,true)
    local moves=0
    local prior,destroys=allocations,roomDestroys
    roomOrder=function()
        moves=moves+1
        ui:onEngineDestroy()
    end
    assert(F.Nodes.enter(ui.run,ui.map,id))
    ui:setVisible(true,nil,true)
    assert(not pcall(ui.render,ui))
    assert(ui.destroyed and moves==1 and allocations==prior+1 and roomDestroys==destroys,
        'engine teardown permitted further moves or destroyed abandoned holder')
    roomOrder=nil
end

do
    local H=dofile('tests/helpers/act2_event_ui.lua')
    local run,map=H.fixture('match_game')
    local root=stage()
    local panel=root:GetChild('nodePanel')
    local grid=panel:GetChild('pickerView'):GetChild('forgeGrid')
    local platform=options()
    platform.nodeRoomScenery=function(root)
        return Scenery.new(root,{templates=materials.roomScenery,instantiate=create,destroy=destroy})
    end
    local quality=CardQuality.new(root,create,destroy,{tiers=cardParts},nil,'A')
    platform.nodeCardMaterials=quality.nodeCardMaterials
    local ui=NodeUI.new(panel,run,map,F.Presentation,'click',nil,platform)
    ui:setVisible(true)
    assert(matchAllocations==0 and #grid:GetChildren()==0)
    assert(ui:press('eventView/option1'))
    assert(matchAllocations==0 and #grid:GetChildren()==0)
    deferHolder='AbyssNodeMatchBoardContent'
    assert(ui:press('eventView/option1'))
    assert(not ui:presentationReady() and not grid.visible and matchAllocations==1)
    local card=grid:GetChild('card1')
    local holder=assert(stageFailure)
    assert(pending[holder] and #holder:GetChildren()==0 and #grid:GetChildren()==12)
    ui:prepare(.25)
    assert(not ui:presentationReady() and matchAllocations==1)
    stageFailure=nil
    ui:prepare(.25)
    assert(ui:presentationReady() and not holder.alive and matchAllocations==1 and grid.visible)
    assert(grid:GetChild('card1')==card)
    assert(card.parent==grid and card:GetSiblingIndex()==0 and card:GetChild('matchBack').visible)
    local hit=card:GetChild('hit')
    assert(hit.click() and not card:GetChild('matchBack').visible)
    local chrome=rootAt(card,'stsReferenceChrome')
    ui:setVisible(false,true)
    assert(card.alive and chrome.alive and matchAllocations==1)
    ui:setVisible(true,nil,true)
    ui:render()
    assert(grid:GetChild('card1')==card and matchAllocations==1)
    ui:setVisible(false)
    assert(not card.alive and not chrome.alive and #grid:GetChildren()==0 and not hit.click())
    ui:setVisible(true,nil,true)
    ui:render()
    assert(matchAllocations==2 and grid:GetChild('card1')~=card)
    local reopened=grid:GetChild('card1')
    assert(not reopened:GetChild('matchBack').visible and not hit.click())
    local function flip(i) assert(grid:GetChild('card'..i):GetChild('hit').click()) end
    local deck=#run.deck
    local board=run.nodeFlow.event.board
    local first,others=nil,{}
    local remaining={}
    for i,row in ipairs(board)do
        local other=remaining[row.cardId]
        if other==1 then first=i
        elseif other then others[#others+1]={other,i}
        else remaining[row.cardId]=i end
    end
    assert(first and #others==5)
    flip(first)
    local Hooks=require('abyss_relic_hooks')
    local obtain=Hooks.onObtainCard
    local fails=0
    Hooks.onObtainCard=function()
        fails=fails+1
        return false,'match_late_refusal'
    end
    ui:update(2)
    Hooks.onObtainCard=obtain
    local retry=panel:GetChild('pickerView'):GetChild('matchRetry')
    assert(retry.visible and fails==1 and #run.deck==deck)
    stageFailure=reopened
    ui:setVisible(false)
    assert(pending[reopened] and #grid:GetChildren()==0)
    ui:setVisible(true,nil,true)
    assert(ui:render()==false and not ui:presentationReady() and matchAllocations==2)
    stageFailure=nil
    ui:prepare(.25)
    assert(ui:presentationReady() and matchAllocations==3 and not reopened.alive)
    reopened=grid:GetChild('card1')
    ui:update(20)
    assert(retry.visible and run.nodeFlow.event.stage=='resolving' and #run.deck==deck)
    assert(retry:GetChild('hit').click() and #run.deck==deck+1)
    for i=1,4 do
        flip(others[i][1]);flip(others[i][2]);ui:update(2)
    end
    stageFailure=reopened
    local mt=getmetatable(reopened)
    local previous=mt.__index
    local fail='throw'
    mt.__index=function(self,key)
        if self==reopened and key=='alive' and pending[reopened] then
            if fail=='throw' then error('destroy detached after final Match result') end
            if fail=='unknown' then return nil end
        end
        return previous(self,key)
    end
    ui:update(2)
    assert(run.nodeFlow.event.stage=='result' and #run.deck==deck+5)
    assert(pending[reopened] and not grid.visible and #grid:GetChildren()==0 and matchAllocations==3)
    assert(panel:GetChild('eventView').visible and ui:press('eventView/option1'))
    fail='unknown'
    ui:update(.25)
    assert(pending[reopened] and reopened.alive==nil and #run.deck==deck+5)
    ui:retireRun()
    local pickRun,pickMap=H.selecting({{uid=7,cardId='strike',inBottleFlame=true},
        {uid=8,cardId='defend',upgraded=true},{uid=9,cardId='parasite'},{uid=10,cardId='Necronomicurse'}})
    pickRun.hp,pickRun.maxHp=80,80
    ui.run,ui.map=pickRun,pickMap
    local prior=pickerAllocations
    ui:setVisible(true,nil,true)
    local picker=panel:GetChild('pickerView')
    assert(ui:render()==false and not ui:presentationReady() and not picker.visible and pickerAllocations==prior)
    fail,stageFailure=nil,nil
    ui:prepare(.25)
    assert(not reopened.alive and #grid:GetChildren()==0 and #run.deck==deck+5)
    assert(ui:presentationReady() and picker.visible and pickerAllocations==prior+1)
    local roles={previous=4,next=5,card1=7,card2=8,card3=9,card4=10,card5=11,card6=12,
        before=13,after=14,target=15,arrow=16,empty=19}
    for name,order in pairs(roles)do
        local role=assert(picker:GetChild(name),name)
        assert(role.parent==picker and role:GetSiblingIndex()==order,name)
    end
    assert(picker:GetChild('card2'):GetChild('hit').click() and ui.selected==9)
    assert(ui:press('confirm'))
    assert(pickRun.gold==25 and pickRun.hp==77 and #pickRun.deck==3 and pickRun.nodeFlow.event.removedUid==9)
    assert(not picker.visible and #picker:GetChildren()==9)
    ui:retireRun()
end

do
    local ui,panel,_,id=node('shop',nil,true)
    local shelf=panel:GetChild('shopView')
    local preview=panel:GetChild('shopRoom')
    assert(#shelf:GetChildren()==1 and shopAllocations==0 and #preview:GetChild('roomMaterial'):GetChildren()==0)
    ui.run.gold=999
    assert(F.Nodes.enter(ui.run,ui.map,id))
    ui:setVisible(true,nil,true)
    deferHolder='AbyssNodeShopShelfContent'
    assert(ui:render()==false and not ui:presentationReady())
    assert(#shelf:GetChildren()==20 and shopAllocations==1 and not shelf.visible)
    local card=assert(shelf:GetChild('card1'))
    local holder=assert(stageFailure)
    assert(pending[holder] and #holder:GetChildren()==0)
    ui:prepare(.25)
    assert(not ui:presentationReady() and shopAllocations==1)
    stageFailure=nil
    ui:prepare(.25)
    assert(ui:presentationReady() and not holder.alive and shelf:GetChild('card1')==card)
    assert(card.parent==shelf and card:GetSiblingIndex()==4)
    local backdrop=rootAt(preview,'roomMaterial')
    assert(ui:press('merchant/talk'))
    advanceShop(ui)
    assert(shelf.visible and card.visible and card:GetChild('name').text~='')
    local cloth=rootAt(shelf:GetChild('v25ShopCloth'),'roomMaterial')
    local hit=card:GetChild('hit')
    local before,price,deck=ui.run.gold,ui.run.nodeFlow.cards[1].price,#ui.run.deck
    assert(hit.click())
    assert(ui:press('confirm'))
    assert(ui.run.gold==before-price and #ui.run.deck==deck+1 and ui.run.nodeFlow.cards[1].sold)
    assert(ui:press('back'))
    advanceShop(ui)
    assert(not shelf.visible and preview.visible and rootAt(preview,'roomMaterial')==backdrop)
    assert(not cloth.alive and card.alive and shopAllocations==1)
    assert(ui:press('merchant/talk'))
    advanceShop(ui)
    assert(shelf.visible and shopAllocations==1 and shelf:GetChild('card1')==card and not hit.click())
    stageFailure=card
    assert(ui:press('shopView/removal'))
    assert(panel:GetChild('pickerView').visible and not shelf.visible and pending[card])
    assert(ui:press('back'))
    assert(not ui:presentationReady() and shopAllocations==1 and not shelf.visible)
    stageFailure=nil
    ui:prepare(.25)
    assert(ui:presentationReady() and shelf.visible and shopAllocations==2 and not card.alive)
    local fresh=assert(shelf:GetChild('card1'))
    assert(fresh~=card and not hit.click())
    ui:setVisible(false,true)
    assert(fresh.alive and shopAllocations==2)
    ui:setVisible(false)
    assert(not fresh.alive and not backdrop.alive and #shelf:GetChildren()==1 and not shelf.visible)
    ui:setVisible(true,nil,true)
    ui:render()
    assert(shelf.visible and shopAllocations==3 and shelf:GetChild('card1')~=fresh)
    assert(ui.run.gold==before-price and #ui.run.deck==deck+1 and ui.run.nodeFlow.cards[1].sold)
    ui:retireRun()
    assert(#shelf:GetChildren()==1 and not shelf.visible)
end

do
    local ui,panel,quality=node('shop','A')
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
    assert(chrome.name=='AbyssCardQualityAChrome')
    for _,tier in ipairs({'B','C','A'})do
        assert(quality.stop() and quality.release() and quality.create(tier) and quality.readback(tier) and quality.resume())
        ui:render()
        assert(not chrome.alive,'shop quote retained a retired tier')
        chrome=rootAt(card,'stsReferenceChrome')
        assert(chrome.name=='AbyssCardQuality'..tier..'Chrome')
    end
    ui:setVisible(false,true)
    assert(chrome.alive and backdrop.alive and cloth.alive,'covered room released its retained projection')
    ui:setVisible(false)
    assert(not chrome.alive and not backdrop.alive and not cloth.alive)
    assert(not ui:press('merchant/talk'))
end

do
    local ui,panel,quality=node('camp','C')
    local picker=panel:GetChild('pickerView')
    local prior=pickerAllocations
    assert(#picker:GetChildren()==9 and not picker.visible)
    assert(ui:press('campView/forge'))
    assert(pickerAllocations==prior+1 and picker.visible and #picker:GetChildren()==22)
    local grid=picker:GetChild('forgeFit')
    if not grid.items[0] then grid=picker:GetChild('forgeScroll') end
    local cell=assert(grid.items[0])
    local chrome=rootAt(cell,'stsReferenceChrome')
    assert(chrome.name=='AbyssCardQualityCChrome')
    assert(quality.stop() and quality.release() and quality.create('A') and quality.readback('A') and quality.resume())
    ui:render()
    assert(grid.items[0]==cell and not chrome.alive,'forge must repaint the reused cell after a tier change')
    chrome=rootAt(cell,'stsReferenceChrome')
    assert(ui:press('pickerView/forgeScroll/card1'))
    assert(not chrome.alive,'retired forge list kept its chrome')
    local preview=rootAt(picker:GetChild('before'),'stsReferenceChrome')
    assert(chrome.name=='AbyssCardQualityAChrome' and preview.name=='AbyssCardQualityAChrome')
    assert(ui:press('back'))
    assert(not preview.alive,'leaving the preview should free its fixed face')
    assert(pickerAllocations==prior+1 and picker.visible)
    assert(ui:press('pickerView/forgeScroll/card1'))
    local selected=assert(ui.selected)
    assert(ui:press('confirm'))
    assert(ui.run.nodeFlow.campChoice=='upgrade')
    local upgraded
    for _,card in ipairs(ui.run.deck)do
        if card.uid==selected then upgraded=card.upgraded;break end
    end
    assert(upgraded,'confirm must upgrade the selected UID')
    local late=grid.refreshCallback
    ui:onEngineDestroy()
    late(cell,0)
    assert(#cell:GetChild('stsReferenceChrome'):GetChildren()==0)
end

do
    local H=dofile('tests/helpers/act2_event_ui.lua')
    local run,map=H.fixture('nest')
    deferEventChildren=true
    local previousAllocations=eventArtAllocations
    local quality=CardQuality.new(stage(),create,destroy,{tiers=cardParts},nil,'B')
    local ui,get,shown,click=H.setup(run,map,{nodeCardMaterials=quality.nodeCardMaterials,imageFillRight='right',
        nodeRoomScenery=function(root)
            return Scenery.new(root,{templates=materials.roomScenery,instantiate=create,destroy=destroy})
        end})
    ui.presentation=require('abyss_character_presentation').prepare(ui.presentation,run.data)
    local art=require('abyss_lowcost_art')
    local pool=get('eventView/artArt')
    local icon=get('eventView/art')
    local canvas=assert(pool:GetChild('AbyssNodeEventArtContent'))
    assert(#canvas:GetChildren()==0 and not ui:presentationReady() and not art.ownsPortrait(icon))
    ui:prepare(.1)
    assert(eventArtAllocations==previousAllocations+1 and not ui:presentationReady())
    canvas.children,eventChildren=assert(eventChildren),nil
    ui:prepare(.15)
    assert(ui:presentationReady() and eventArtAllocations==previousAllocations+1)
    assert(#pool:GetChildren()==1 and #canvas:GetChildren()==60 and art.ownsPortrait(icon))
    for i,shape in ipairs(F.Theme.lowCostArt.event.assets.nest.shapes)do
        local drawn=canvas:GetChild('shape'..(i-1))
        assert(drawn.imageId==shape.image and drawn.visible)
    end
    assert(click('eventView/option1'))
    local hit=get('eventView/option2/hit')
    hit:emit('enter',1)
    local preview=get('eventView/previewCard')
    local chrome=rootAt(preview,'stsReferenceChrome')
    assert(shown('eventView/previewCard') and chrome.name=='AbyssCardQualityBChrome')
    local function copy()
        local result={}
        for _,name in ipairs({'name','type','cost','description'})do result[#result+1]=preview:GetChild(name).text end
        return table.concat(result,'|')
    end
    local expected=copy()
    hit:emit('exit',1)
    assert(not chrome.alive)
    for _,tier in ipairs({'A','C'})do
        assert(quality.stop() and quality.release() and quality.create(tier) and quality.readback(tier) and quality.resume())
        ui:render()
        hit:emit('enter',1)
        local material=rootAt(preview,'stsReferenceChrome')
        assert(shown('eventView/previewCard') and copy()==expected and material.name=='AbyssCardQuality'..tier..'Chrome')
        hit:emit('exit',1)
        assert(not material.alive)
    end
    assert(quality.stop())
    ui:render()
    hit:emit('enter',1)
    assert(shown('eventView/previewCard') and #preview:GetChild('stsReferenceChrome'):GetChildren()==0)
    assert(copy()==expected and not preview:GetChild('artPlate').visible and preview:GetChild('art_attack').visible)
    hit:emit('exit',1)
    assert(not shown('eventView/previewCard'))
    assert(quality.release() and quality.create('B') and quality.readback('B') and quality.resume())
    ui:setVisible(false,true)
    assert(canvas.alive and pool:GetChild('AbyssNodeEventArtContent')==canvas)
    local native=getmetatable(canvas)
    local unknown='throw'
    setmetatable(canvas,{
        __newindex=native.__newindex,
        __index=function(control,key)
            if pending[control] and key=='alive' and unknown then
                if unknown=='throw' then error('native stale event artwork') end
                return nil
            end
            return native.__index(control,key)
        end,
    })
    stageFailure=canvas
    ui:setVisible(false)
    assert(pending[canvas] and #pool:GetChildren()==0)
    ui:setVisible(true,nil,true)
    ui:render()
    assert(not ui:presentationReady() and eventArtAllocations==previousAllocations+1)
    unknown='nil'
    ui:prepare(.25)
    assert(not ui:presentationReady() and eventArtAllocations==previousAllocations+1)
    unknown,stageFailure=nil,nil
    ui:prepare(.25)
    local nextCanvas=assert(pool:GetChild('AbyssNodeEventArtContent'))
    assert(ui:presentationReady() and not canvas.alive and eventArtAllocations==previousAllocations+2)
    assert(nextCanvas~=canvas and art.ownsPortrait(icon))
    ui:setVisible(false)
    assert(not nextCanvas.alive and #pool:GetChildren()==0)
    deferEventChildren=true
    ui:setVisible(true,nil,true)
    ui:render()
    local malformed=assert(pool:GetChild('AbyssNodeEventArtContent'))
    malformed.children,eventChildren=assert(eventChildren),nil
    malformed:GetChild('shape0').name='unrecognized-shape'
    ui:prepare(.25)
    assert(ui:presentationReady() and shown('eventView/art') and not art.ownsPortrait(icon) and not malformed.alive)
    assert(click('eventView/option1'),'fallback illustration keeps event actions available')
    ui:setVisible(false)
    ui:setVisible(true,nil,true)
    createEventHook=function() ui:onEngineDestroy() end
    local ok,reason=ui:render()
    createEventHook=nil
    assert(not ok and reason=='panel_hidden')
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
    if materials.potionPopup then
        platform.potionPopupMaterial=require('abyss_potion_popup_material').new(materials.potionPopup,create,destroy)
    end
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
