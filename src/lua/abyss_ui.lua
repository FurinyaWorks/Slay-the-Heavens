local view, Viewport, background, cardArt, portraits, v25Textures, nativeStage, componentBridge, chapterScene
local qualityFactory,qualityCleanupElapsed
local materials, materialCleanupElapsed
local artFailures={}
local canvasWidth, canvasHeight
local function mobileCanvas()
    local device=game.GetDevice and game.GetDevice()
    local devices=Enum.Device
    return device~=nil and devices~=nil and (device==devices.Mobile or device==devices.MobileController)
end
local attempted = false
local fatalMusic
local function retireQuality()
    if not qualityFactory then return true end
    if not (qualityFactory.stop() and qualityFactory.release()) then return false end
    qualityFactory.abandon()
    qualityFactory=nil
    return true
end
local function releaseMenuMaterials(active)
    local settings=active.runMenuMaterial
    local settingsReleased=not settings or settings:release()
    local menuActions=active.menuActionMaterial
    local actionsReleased=not menuActions or menuActions:release()
    local exitDialog=active.exitDialogMaterial
    local exitReleased=not exitDialog or exitDialog:release()
    return settingsReleased and actionsReleased and exitReleased
end
local function releasePageOwners(active)
    if not active then return true end
    local menuReleased=releaseMenuMaterials(active)
    if materials~=active then return true end
    local pager=active.overlayPager
    local pagerReleased=not pager or pager:release()
    if materials~=active then return true end
    local other=require('abyss_game_ui_lifecycle').releasePageMaterials(active)
    return menuReleased and pagerReleased and other
end
local function releaseMaterials()
    local map = materials.mapEdgePool
    local ok, released = true, true
    if map then ok, released = pcall(map.release,map) end
    local chapter=materials.chapterMaterial
    local chapterOk, chapterReleased=true,true
    if chapter then chapterOk,chapterReleased=pcall(chapter.release,chapter) end
    local choice = materials.choiceMaterial
    local choiceReleased = not choice or choice:release()
    local popup=materials.potionPopupMaterial
    local potionReleased=not popup or popup.releaseAll()
    local ownersReleased=releasePageOwners(materials)
    return ok and released and chapterOk and chapterReleased and choiceReleased and potionReleased and ownersReleased
end
local function failed(phase, reason)
    -- The independent server music graph survives a disabled Lua UI. Retire
    -- this live signal port before cleanup; failure must never retry it.
    local stopMusic=fatalMusic;fatalMusic=nil
    if stopMusic then pcall(stopMusic,"ABYSS_BGM_STOP") end
    pcall(function()require('abyss_card_skin').clearSurface()end)
    if v25Textures then pcall(function()v25Textures:clear()end)end
    print("ABYSS_UI failed " .. phase .. ": " .. tostring(reason))
    if portraits then pcall(function()portraits:release()end) end
    if cardArt then pcall(cardArt.clear) end
    if background then pcall(function()background:release()end) end
    if view then
        local cleaned,why=pcall(function()view:disable()end)
        if cleaned then view=nil else print('ABYSS_UI cleanup_failed '..tostring(why))end
    end
    chapterScene=nil
    if not retireQuality() then qualityCleanupElapsed=0 end
    if materials and not releaseMaterials() then
        materialCleanupElapsed=0
    end
    script:EnableUpdate(qualityCleanupElapsed~=nil or materialCleanupElapsed~=nil)
    pcall(function()
        local stage = script.object:GetChild("stage")
        for _, name in ipairs({"battlePanel", "mapPanel", "nodePanel", "deckEntry", "deckPanel",
            "characterPanel", "choicePanel", "potionPanel", "potionEntry", "prologuePanel", "exitPanel", "exitEntry", "runMenu", "combatRewards", "victoryEasterEgg"}) do
            local panel=stage:GetChild(name)
            if panel then panel:SetVisible(false) end
        end
        local menu = stage:GetChild("menuPanel")
        menu:SetVisible(true)
        menu:SetAsLastSibling()
        menu:GetChild("start"):SetVisible(false)
        local settle = menu:GetChild("settle")
        if settle then settle:SetVisible(false) end
        local result = menu:GetChild("result")
        if result then result:SetVisible(false) end
        menu:GetChild("summary"):SetVisible(true)
        local message = "关卡启动失败，请退出后重新进入。"
        if game.IsTestPlay and game.IsTestPlay() then
            message = message .. "\n测试诊断 · " .. phase .. "\n" .. tostring(reason)
        end
        menu:GetChild("summary").text = message
    end)
end
-- One immutable candidate snapshot; never sourced from player parameters or polled.
local function artFeatures()
    local flags = {cards=false,menuBackground=false,selectionAvatar=false,battlePortrait=false,monsters=false}
    local ok, value = pcall(function()
        local config = require("abyss_art_features")
        assert(type(config)=='table' and config.schemaVersion==2 and type(config.flags)=='table', 'invalid art feature schema')
        for key in pairs(config) do
            assert(key=='schemaVersion' or key=='flags', 'unknown art config field '..tostring(key))
        end
        local snapshot = {}
        for key in pairs(flags) do
            assert(type(config.flags[key])=='boolean', 'invalid art feature '..key)
            snapshot[key] = config.flags[key]
        end
        for key in pairs(config.flags) do assert(flags[key]~=nil, 'unknown art feature '..tostring(key)) end
        return snapshot
    end)
    if ok then return value end
    print('ABYSS_ART config=default_off reason='..tostring(value))
    return flags
end
local function optionalArt(name, create)
    local ok, value = pcall(create)
    if ok then
        if value==nil and (name=='portraits' or name=='cards') then artFailures[name]='requested art owner unavailable'end
        return value
    end
    print('ABYSS_ART '..name..' phase=unavailable reason='..tostring(value))
    artFailures[name]=tostring(value)
end
local function boundIndex(value)
    return type(value)=='number' and value>0 and value<math.huge and value%1==0
end
local function attachComponents(stage,flags)
        local hasComponents, componentControls = pcall(function()return script:GetParam('nativeComponentControls')end)
        if hasComponents and componentControls==true then
            for key,value in pairs(flags)do assert(value==false,'component comparison forbids legacy artwork: '..key)end
            local binding=require('abyss_component_binding')
            componentBridge=require('abyss_component_bridge').new(stage,binding,{
                instantiate=game.InstantiateClientUIControl,destroy=game.DestroyClientUIControl,color=Color,imageSource=Enum.ImageSource.StaticReference})
            stage=componentBridge.root
            print('ABYSS_COMPONENTS attached original-components-control-v1')
        end
    return stage
end
local function preparedArtOwners(page)
    for name,reason in pairs(artFailures)do
        if name=='portraits' or name=='cards' or name=='v25CardSurface' then return false,reason end
    end
    if componentBridge then
        local state,reason,_,cursor=componentBridge:pageState(page)
        if state=='failed' then return false,reason end
        if state~='visible' then return false,nil,cursor end
    end
    return true
end
local function deckPending(intent)
    local deck=view and intent.page=='deckPanel' and view.deckUI
    if not deck then return false end
    local painted=deck.preparedCards
    if deck.gridReady and not deck.pending and not deck.calibrating then
        local _,completed=deck.gridReady();painted=completed
    end
    return deck.pending or deck.calibrating or deck.pendingGrid,painted
end
local function portraitReady(intent)
    -- Selection retains static fallbacks while its decorative portrait loads.
    if not portraits or intent.page=='characterPanel' then return true end
    return portraits:readyForPage(intent.mode,intent.characterOpen,intent.character,intent.page)
end
local function currentMenuActions()
    return materials and materials.menuActionMaterial
end
local function pageSceneReady(page)
    local chapter=materials and materials.chapterMaterial
    if page=='battlePanel' and chapter then
        return require('abyss_chapter_battle_scene').ready(chapter)
    end
    if page~='menuPanel' then return true end
    local actions=currentMenuActions()
    if actions then
        local ready,reason,cursor=actions:ready(view)
        if not ready then return false,reason,'menu-actions:'..tostring(cursor) end
    end
    if not background then return true end
    local state=background:status()
    if state.phase=='failed' then return false,state.reason end
    if state.phase~='ready' and state.phase~='disabled' then
        return false,nil,'background:'..state.phase..':'..tostring(state.owned or 0)
    end
    return true
end
local function mapEdgesReady(page)
    local routes=materials and materials.mapEdgePool
    return page~='mapPanel' or not routes or routes:ready()
end
local function nodeContentReady(page)
    return page~='nodePanel' or not view or not view.nodeUI or view.nodeUI:presentationReady()
end
local function presentationReady(intent)
    if not mapEdgesReady(intent.page) then return false,nil,'map-edges:pending' end
    if not nodeContentReady(intent.page) then return false,nil,'room-content:retiring' end
    local prepared,why,progress=preparedArtOwners(intent.page)
    if not prepared then return false,why,'component:'..tostring(progress) end
    local portraitsReady,portraitReason,portraitCursor=portraitReady(intent)
    if not portraitsReady then return false,portraitReason,'portrait:'..tostring(portraitCursor) end
    local pendingDeck,painted=deckPending(intent)
    if intent.page=='deckPanel' and view and view.deckUI.prepareError then
        return false,view.deckUI.prepareError
    end
    local backgroundPainted,backgroundReason,backgroundProgress=pageSceneReady(intent.page)
    if not backgroundPainted then return false,backgroundReason,backgroundProgress end
    if v25Textures then
        local ready,reason,cursor=v25Textures:presentationReady(intent.page)
        if not ready then return false,reason,'texture:'..tostring(cursor) end
    end
    local ready,reason,cursor=require('abyss_card_art_runtime').presentationReady(intent.page)
    if not ready then return false,reason,'card:'..tostring(cursor) end
    if pendingDeck then return false,nil,'deck:'..tostring(painted or 0) end
    return true
end
local function presentationPage(page)
    require('abyss_card_art_runtime').setPresentationPage(page)
    if v25Textures then v25Textures:setPresentationPage(page)end
end
local function readUiProfile()
    local uiProfile=require('abyss_ui_profile')
    assert(type(uiProfile)=='table' and uiProfile.schemaVersion==1 and type(uiProfile.nativePageLifecycle)=='boolean','invalid UI profile')
    assert(uiProfile.ineffaCharacter==nil or type(uiProfile.ineffaCharacter)=='boolean','invalid UI profile')
    for key in pairs(uiProfile)do
        assert(key=='schemaVersion' or key=='nativePageLifecycle' or key=='ineffaCharacter','unknown UI profile field '..tostring(key))
    end
    return uiProfile.nativePageLifecycle,uiProfile.ineffaCharacter==true
end
local function traceEntry(phase,requestId,detail)
    print(string.format('ABYSS_ROOM_ENTRY phase=%s request=%s lua_clock_ms=%.3f detail=%s',
        phase,tostring(requestId),os.clock()*1000,tostring(detail or '')))
end
local function defaultQualityTier()
    return mobileCanvas() and 'B' or 'A'
end
local function mountCardQuality(stage,destroy)
    local binding=require('abyss_card_quality_binding')
    if binding.enabled==false or not binding.tiers then return end
    local instantiate=componentBridge and componentBridge.instantiateBusiness or game.InstantiateClientUIControl
    return require('abyss_card_quality_factory').new(stage,instantiate,destroy,binding,function(owner)
        qualityFactory=owner
    end,defaultQualityTier())
end
local function mountPageMaterials(stage,theme,instantiate,destroy)
    if not theme.qualityMaterials then return end
    local binding=require('abyss_page_material_binding')
    assert(binding.enabled and binding.roomScenery,'missing native page material binding')
    local create=componentBridge and componentBridge.instantiateBusiness or instantiate
    materials={}
    materials.titleMaterial=require('abyss_title_material').new(stage,binding,create,destroy)
    if binding.chapterScene then
        materials.chapterMaterial=require('abyss_title_material').new(stage,{groups={binding.chapterScene}},create,destroy)
        materials.chapterMaterial.parts=binding.chapterScene.parts
    end
    if binding.potionPopup then
        materials.potionPopupMaterial=require('abyss_potion_popup_material').new(binding.potionPopup,create,destroy)
    end
    materials.powerTipMaterial=require('abyss_power_tip_material').new(stage,binding.powerTip,create,destroy)
    materials.relicShapes=require('abyss_relic_shapes').new(binding.relicShape,create,destroy)
    materials.rewardMaterial=require('abyss_reward_material').new(stage,binding.rewardBag,create,destroy,materials.relicShapes,binding.rewardFaces)
    materials.choiceMaterial=require('abyss_choice_material').new(stage,binding.choice,create,destroy)
    materials.runMenuMaterial=require('abyss_run_menu_material').new(stage,binding.runMenu,create,destroy)
    materials.menuActionMaterial=require('abyss_menu_action_material').new(stage,binding.menuActions,create,destroy)
    materials.exitDialogMaterial=require('abyss_exit_dialog_material').new(stage,binding.exitDialog,create,destroy)
    materials.overlayPager=require('abyss_deck_grid').newOverlayPager(stage,binding.overlayPager,create,destroy)
    local scenery=require('abyss_node_ui_scenery')
    local port={templates=binding.roomScenery,instantiate=create,destroy=destroy}
    materials.nodeRoomScenery=function(root) return scenery.new(root,port) end
    if binding.mapEdge then
        local panel=assert(stage:GetChild('mapPanel'),'missing map edge panel')
        materials.mapEdgePool=require('abyss_map_edge_pool').new(panel,binding.mapEdge,create,destroy)
    end
end
local function bindInteractiveMaterialDisable()
    local popup=materials and materials.potionPopupMaterial
    if popup then popup.bindDisable(view) end
    local exitDialog=materials and materials.exitDialogMaterial
    if exitDialog then exitDialog:bindDisable(view) end
end
local function staticPresentation(presentation,cards)
    -- Suppress legacy native art without changing the cached presentation.
    if cards then return presentation end
    local official={}
    for id,entry in pairs(presentation)do
        if type(entry)=='table' and entry.nativeArt~=nil then
            local copy={}
            for key,value in pairs(entry)do if key~='nativeArt' then copy[key]=value end end
            official[id]=copy
        else official[id]=entry end
    end
    return official
end
local function wantsPortraits(flags)
    return flags.selectionAvatar or flags.battlePortrait or flags.cards or flags.menuBackground
end
local function nativeMusic()
    -- Only candidates containing the independent ABYSS_BGM graph opt in.
    local ok,enabled=pcall(function()return script:GetParam("nativeBgmEnabled")end)
    if not ok or enabled~=true then return end
    return function(signal)
        game.ServerSignal(signal):SendSignal()
        print("ABYSS_BGM_REQUEST " .. signal)
    end
end
local function admissionProfile()
    local ok,value=pcall(function()return game.IsTestPlay()end)
    local testPlay=ok and value==true
    local lifecycle,ineffaCharacter=readUiProfile()
    local build=require('abyss_narrative').build
    local alpha=type(build)=='table' and build.workKey=='alpha-test'
    return (alpha or testPlay) and 'competition-candidate' or 'production',testPlay and traceEntry or nil,lifecycle,ineffaCharacter
end
local function deckBrowser(binding,instantiate,destroy)
    local index=binding.templateIndex
    if index<=0 then return end
    return {parts=binding.parts,destroy=destroy,
        create=function(parent,part)return instantiate(part and part.templateIndex or index,parent)end}
end
local function deckTemplateNames(binding)
    local index=binding.templateIndex
    local names={[index]='AbyssBattlePileCard'}
    if index>0 then
        for _,part in ipairs(binding.parts)do
            names[assert(part.templateIndex,'unbound deck browser chunk')]=part.name
        end
    end
    return names
end
function OnStart()
    if attempted then return end
    attempted = true
    local ok, reason = pcall(function()
        print("ABYSS_UI init Color=" .. type(Color))
        local GameUI = require("abyss_game_ui")
        local Data = require("abyss_data")
        local Presentation = require("abyss_presentation")
        local Theme = require("abyss_theme")
        Viewport = require("abyss_viewport")
        local width, height = game.GetUICanvasSize()
        local stage, _, viewport = Viewport.apply(script.object, width, height, mobileCanvas())
        nativeStage=stage
        print("ABYSS_UI viewport_ready")
        local flags = artFeatures()
        stage=attachComponents(stage,flags)
        local createEasterEggArt
        Presentation=staticPresentation(Presentation,flags.cards)
        -- CardDisplay already loads this small shared lifecycle module. Reset
        -- prior ownership even when off; nil cannot create or load asset data.
        -- Use native require, not the desktop-only package.loaded assumption.
        require("abyss_card_art_runtime").configure(nil)
        -- Approved gold chrome is pure UI; it remains independent of deferred card illustrations and select fan.
        if not componentBridge then
          optionalArt('cardChrome', function()require("abyss_card_skin").configure('premium')end)
          optionalArt('v25CardSurface',function()
            local binding=require('abyss_v25_card_assets')
            v25Textures=require('abyss_v25_texture_runtime').new(binding,{
                instantiate=game.InstantiateClientUIControl,destroy=game.DestroyClientUIControl})
            require('abyss_card_skin').configureSurface(binding,v25Textures:surfaceApi())
          end)
        end
        if flags.menuBackground then
            createEasterEggArt=function()
                local factory=require('abyss_traveler_portraits').createController
                return require('abyss_menu_background').new(stage,print,factory,Color,{standalone=true})
            end
        end
        if wantsPortraits(flags) then
            -- menuBackground owns low-poly select/combat scenes; cards also owns the low-poly select fan (premium frames + illustrations); off = untouched official path.
            portraits = optionalArt('portraits', function()
                local templates
                if flags.cards then
                    local ok, binding = pcall(function() return require("abyss_ready_card_binding") end)
                    if ok and type(binding)=='table' and binding.enabled==true then templates = binding end
                end
                return require("abyss_traveler_portraits").new(stage, print, flags, templates)
            end)
        end
        if flags.cards then
            cardArt = optionalArt('cards', function()
                local binding = require("abyss_ready_card_binding")
                if type(binding)~='table' or binding.enabled~=true
                    or not boundIndex(binding.imageTemplateIndex) or not boundIndex(binding.containerTemplateIndex)
                    or (binding.halfImageTemplateIndex~=nil and not boundIndex(binding.halfImageTemplateIndex)) then return nil end
                local assets = require("abyss_ready_card_assets")
                local runtime = require("abyss_card_art_runtime")
                -- Validate/bind first, so missing payload cannot enable creation.
                require("abyss_card_display").bindNativeAssets(Presentation, assets)
                runtime.configure({instantiate=game.InstantiateClientUIControl,destroy=game.DestroyClientUIControl,
                    imageTemplateIndex=binding.imageTemplateIndex,containerTemplateIndex=binding.containerTemplateIndex,
                    halfImageTemplateIndex=binding.halfImageTemplateIndex})
                return runtime
            end)
        end
        local music=nativeMusic()
        fatalMusic=music
        local characterProfile,entryTrace,nativePageLifecycle,ineffaCharacter=admissionProfile()
        local deckBinding=require('abyss_deck_browser_binding')
        local deckNames=deckTemplateNames(deckBinding)
        local actorBinding=require('abyss_monster_actor_binding')
        local actorInstantiate,actorDestroy=game.InstantiateClientUIControl,game.DestroyClientUIControl
        if componentBridge then
            actorInstantiate=function(index,parent)
                local name=deckNames[index]
                    or index==actorBinding.templateIndex and 'AbyssMonsterActor'
                    or index==actorBinding.powerTemplateIndex and 'AbyssMonsterPower'
                    or index==actorBinding.containerTemplateIndex and 'AbyssReadyCardGroup'
                assert(name,'unmapped component business template '..tostring(index))
                return componentBridge.instantiateBusiness(index,parent,name)
            end
            actorDestroy=function(control)return game.DestroyClientUIControl(componentBridge.unwrap(control))end
        end
        qualityFactory=mountCardQuality(stage,actorDestroy)
        mountPageMaterials(stage,Theme,actorInstantiate,actorDestroy)
        local platform =
            { background = background, portraits = portraits, cardArt = cardArt, music = music, prologue = true, campaign = true, campaignProfile = "release-three-act",
              ineffaCharacter = ineffaCharacter,
              visualQualityFactory=qualityFactory,
              nodeCardMaterials=qualityFactory and qualityFactory.nodeCardMaterials,
              nativePageLifecycle = nativePageLifecycle,presentationReady=presentationReady,presentationPage=presentationPage,
              entryTrace=entryTrace,
              -- Native OnUpdate timing has not been verified across mobile
              -- foreground/background transitions. Do not publish it as accurate
              -- elapsed time; retain the internal Host counter unchanged.
              runTimeUnavailable = true,
              onChapterSceneBind = function(ctrl) chapterScene = ctrl end,
              battleMood = function() local r=view and view.run; return r and (r.encounterTier or (r.nodeFlow and r.nodeFlow.type)) or 'normal' end,
              createEasterEggArt=createEasterEggArt,
              characterProfile=characterProfile,
              deckBrowser=deckBrowser(deckBinding,actorInstantiate,actorDestroy),
              monsterActors=setmetatable({instantiate=actorInstantiate,destroy=actorDestroy},{__index=actorBinding}),
              nativeMonsterArtEnabled=flags.monsters,
              color = Color, imageSource = Enum.ImageSource.StaticReference, cursorEvents = Enum.CursorEventType, keyEvents = Enum.KeyEventType,
              keyRoot = not componentBridge and script.object or nil,
              tween = game.Tween and function(control,fields,duration)
                  return game.Tween(componentBridge and componentBridge.unwrap(control) or control,fields,duration)
              end,
              tweenSequence = game.TweenSequence, easeTypes = Enum.EaseType,
              imageTypes = Enum.ImageType and {basic=Enum.ImageType.Basic,stretch=Enum.ImageType.Stretch},
              imageFillRight = Enum.ImageFillHorizontalType and Enum.ImageFillHorizontalType.Right,
              textAlignments = {horizontal=Enum.TextHorizontalAlignment,vertical=Enum.TextVerticalAlignment},
              cursorPosition = function() return game.GetCursorUIPos() end,
              touchScreen = mobileCanvas,
              sound = function(cue)
                local id = require('abyss_combat_audio').resolve(cue, Theme.sound)
                if id and game.PlayAudio2D then
                    local instance = game.PlayAudio2D(id)
                    print("ABYSS_AUDIO " .. cue .. " id=" .. id .. " instance=" .. tostring(instance))
                end
            end, settle = function(victory)
                if victory then game.ServerSignal("ABYSS_WIN"):SendSignal()
                else game.ServerSignal("ABYSS_LOSE"):SendSignal() end
                print("ABYSS_UI settlement_requested " .. (victory and "victory" or "defeat"))
                return true
            end }
        view = GameUI.new(stage, Data, Presentation, Enum.CursorEventType.CursorClick, setmetatable(platform,{__index=materials}))
        bindInteractiveMaterialDisable()
        view:resize(width, height, viewport)
        canvasWidth, canvasHeight = width, height
        script:EnableUpdate(true)
        print("ABYSS_UI ready")
    end)
    if not ok then failed("startup", reason) end
end
local function paintReveal(gate)
    gate:paint(not view.exitOpen or view.routeOpen)
end
local function refreshPreparedPage(gate,reveal)
    local entry=gate and gate.entry
    if not entry then view:refresh();return end
    local ok,reason=pcall(view.refresh,view)
    if not ok and gate.entry==entry then
        if not gate:failProjection(entry,reveal.intent(view),reason) and gate.entry==entry then error(reason,0)end
    end
end
local function applyRevealStep(gate,reveal,changed,repaint)
    if changed and repaint~=false then refreshPreparedPage(gate,reveal) end
    paintReveal(gate)
end
local function prepareRunDeck(gate)
    local deck=view.deckUI
    if not deck or not deck.browserWarmupPending or not view.run or not gate or gate:covered() then return end
    if view.disabled or view.exitOpen or view.sessionPaused or view.starting or view.battleUI.busy then return end
    if view.mode=='map' or view.mode=='battle' and view.run.phase=='combat' then
        deck:prepareBrowser()
    end
end
local function titleAllowsSelectionWarmup()
    return view.mode=='menu' and not view.run and not view.characterOpen and not view.disabled and not view.starting
        and not view.exitOpen and not view.settlementRequested and not view.settlementBusy
        and not view.sessionPaused and not view.easterEggOpen and not view.deckUI.visible
end
local function prewarmSelection(gate,dt,frameStarted)
    if not portraits or not portraits.warmSelection then return end
    local eligible=frameStarted and gate and not gate:covered() and titleAllowsSelectionWarmup()
    portraits:warmSelection(eligible==true,dt,frameStarted)
end
local function serviceQualityCleanup(dt)
    if qualityCleanupElapsed==nil then return false end
    qualityCleanupElapsed=qualityCleanupElapsed+(tonumber(dt) or 0)
    if qualityCleanupElapsed>=.25 then
        qualityCleanupElapsed=0
        if retireQuality() then qualityCleanupElapsed=nil;if materialCleanupElapsed==nil then script:EnableUpdate(false) end end
    end
    return true
end
local function serviceMaterialCleanup(dt)
    if materialCleanupElapsed==nil then return false end
    materialCleanupElapsed=materialCleanupElapsed+(tonumber(dt) or 0)
    if materialCleanupElapsed>=.25 then
        materialCleanupElapsed=0
        if releaseMaterials() then
            materialCleanupElapsed=nil
            if qualityCleanupElapsed==nil then script:EnableUpdate(false) end
        end
    end
    return true
end
local function serviceMapEdges(intent,gate,reveal,dt)
    local routes=materials and materials.mapEdgePool
    if routes and routes:service(dt) and intent.page=='mapPanel' then
        refreshPreparedPage(gate,reveal)
        return reveal.intent(view)
    end
    return intent
end
local function serviceRewards(owner,gate,reveal,dt)
    local material=materials and materials.rewardMaterial
    local changed=material and material:service(dt)
    if view~=owner or owner.disabled then return false end
    if changed and owner.mode=='battle' then
        local ok,reason=pcall(refreshPreparedPage,gate,reveal)
        if view~=owner or owner.disabled then return false end
        if not ok then error(reason,0) end
    end
    return true
end
local function serviceInteractiveMaterials(dt)
    local choice=materials and materials.choiceMaterial
    if choice then choice:service(dt) end
    local exitDialog=materials and materials.exitDialogMaterial
    local exitState=exitDialog and exitDialog:update(dt)
    if exitState=='failed' then view:closeExit()
    elseif exitState=='refresh' then view:refresh() end
    if not view then return end
    local settings=materials and materials.runMenuMaterial
    if not settings then return end
    local state=settings:update(dt)
    if state=='failed' then view:closeExit()
    elseif state=='ready' or state=='hide' then view:refresh() end
end
local function serviceOverlayPager(dt)
    local current=view
    if not current or current.disabled then return false end
    local pager=materials and materials.overlayPager
    local repaint=pager and pager:service(dt)
    if repaint and view==current and not current.disabled then
        local ok,reason=pcall(current.refresh,current)
        if not ok and view==current and not current.disabled then error(reason,0) end
    end
    return view==current and not current.disabled
end

local function abandonOverlayPager()
    local pager=materials and materials.overlayPager
    if pager then pager:abandon() end
end
local function servicePotionPopup(dt)
    local popup=materials and materials.potionPopupMaterial
    if popup then popup.service(dt) end
end
local function updateCanvas()
    local width,height=game.GetUICanvasSize()
    if width==canvasWidth and height==canvasHeight then return end
    local _,_,viewport=Viewport.apply(script.object,width,height,mobileCanvas())
    view:resize(width,height,viewport)
    canvasWidth,canvasHeight=width,height
end
local function serviceMenuActions(dt)
    local actions=currentMenuActions()
    if not actions or not view then return end
    actions:service(dt)
    local current=view
    if current and actions:step(current) and view==current and not current.disabled then current:refresh() end
end
function OnUpdate(dt)
    local cleaning=serviceQualityCleanup(dt)
    if serviceMaterialCleanup(dt) or cleaning then return end
    if not view or view.disabled then return end
    local ok, reason = pcall(function()
        servicePotionPopup(dt)
        local frameStarted=portraits and view.mode=='menu' and os.clock()
        serviceInteractiveMaterials(dt)
        serviceMenuActions(dt)
        if not serviceOverlayPager(dt) then return end
        updateCanvas()
        local reveal=require('abyss_page_reveal')
        local gate=view.pageReveal
        if not serviceRewards(view,gate,reveal,dt) then return end
        local intent=serviceMapEdges(reveal.intent(view),gate,reveal,dt)
        if gate then
            local departing,changed,repaint=gate:advanceDeparture(intent,dt)
            if departing then
                applyRevealStep(gate,reveal,changed,repaint)
                return -- Give this cover write its own scheduler turn before native preparation.
            end
            if not view.exitOpen and gate:takeProjectionRetry()then
                refreshPreparedPage(gate,reveal)
                paintReveal(gate)
                return
            end
        end
        presentationPage(intent.page)
        view:update(dt)
        if chapterScene then chapterScene.tick(view,dt) end
        presentationPage(reveal.intent(view).page)
        if componentBridge then componentBridge:step()end
        if v25Textures then
            v25Textures:syncMask(nativeStage)
            if v25Textures:update() then refreshPreparedPage(gate,reveal)end
        end
        if cardArt then cardArt.update() end
        if gate then
            applyRevealStep(gate,reveal,gate:step(reveal.intent(view),dt))
        end
        prepareRunDeck(gate)
        prewarmSelection(gate,dt,frameStarted)
    end)
    if not ok then failed("update", reason) end
end

local function abandonInteractiveMaterials()
    abandonOverlayPager()
    local menuActions=currentMenuActions()
    if menuActions then menuActions:abandon() end
    local popup=materials and materials.potionPopupMaterial
    if popup then popup.abandon() end
    local settings=materials and materials.runMenuMaterial
    if settings then settings:abandon() end
    local reward=materials and materials.rewardMaterial
    if reward then reward:abandon() end
    local exitDialog=materials and materials.exitDialogMaterial
    if exitDialog then exitDialog:abandon() end
end
function OnDestroy()
    abandonInteractiveMaterials()
    materials,materialCleanupElapsed=nil,nil
    fatalMusic=nil -- Engine teardown only forgets ownership; no native signals.
    pcall(function()require('abyss_card_skin').destroySurface()end)
    if v25Textures then pcall(function()v25Textures:onDestroy()end)end
    if view then pcall(function()view:onEngineDestroy()end) end
    if cardArt then cardArt.onEngineDestroy() end
    if portraits then portraits:onEngineDestroy() end
    if background then background:onEngineDestroy() end
    if qualityFactory then qualityFactory.abandon();qualityFactory=nil end
    qualityCleanupElapsed=nil
    if componentBridge then componentBridge:onEngineDestroy()end
    background, portraits, cardArt, view, chapterScene = nil, nil, nil, nil, nil
    v25Textures,nativeStage=nil,nil
    componentBridge=nil
    script:EnableUpdate(false)
end
