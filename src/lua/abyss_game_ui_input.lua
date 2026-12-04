local Run = require("abyss_run")
local CharacterSelect = require("abyss_character_select")
local Pointer = require('abyss_pointer_input')
local Theme = require('abyss_theme')
local V25View=require('abyss_v25_menu_view')
local Navigation=require('abyss_game_ui_navigation')
local RunHud=require('abyss_run_hud')
local M = {}
local menuKinds={start=true,settle=true,egg_open=true,titleQuit=true,continueRun=true}
local function titleAvailable(self,kind)
    if self.mode~='menu' or self.exitOpen or self.characterOpen then return false end
    return kind~='continueRun' or self.sessionPaused==true
end
local routeModes={battleRoute='battle',runRoute='node'}

local function mapReturnCovered(self)
    return self.menuOpen or self.characterOpen or self.easterEggOpen
        or self.deckUI.visible or self.potionUI.visible
        or self.choiceUI and self.choiceUI.visible
end

function M.mapReturnAvailable(self)
    if Theme.presentationProfile~='v25-reference' then return false end
    if self.disabled or self.settlementRequested or self.settlementBusy then return false end
    if mapReturnCovered(self) then return false end
    -- Closing the route preview remains safe while its caller is suspended.
    if self.routeOpen then return self.exitOpen==true end
    if self.exitOpen or self.menuOpen then return false end
    return self.mode=='map' and self.run~=nil and self.map~=nil and self.run.phase=='map'
        and not self.battleUI.busy and not self.motion.deathReveal
end

local weakValues={__mode='v'}
local function mapReturnIdentity(self)
    local map,run=self.map or {},self.run or {}
    return setmetatable({map=self.map,mapAct=map.act,mapFloor=map.floor,mapNode=map.currentNodeId,mapSignature=map.sourceSignature,
        runAct=run.act,phase=run.phase,roomGeneration=run.roomGeneration,mode=self.mode,routeOpen=self.routeOpen==true,
        choiceGeneration=self.choiceUI and self.choiceUI.generation},weakValues)
end

local function sameIdentity(token,current)
    for key,value in pairs(current)do if token[key]~=value then return false end end
    for key,value in pairs(token)do if current[key]~=value then return false end end
    return true
end

local function sameMapReturn(self,token)
    return token~=nil and sameIdentity(token,mapReturnIdentity(self))
end

local function bindV25Hover(box,hit,cursor,available,color)
    local officialMenu=Theme.presentationProfile=='official-assets-first' and (box:GetChild('v25MenuFace') or box:GetChild('v25Face'))
    if (Theme.presentationProfile~='v25-reference' and not officialMenu) or not cursor.CursorEnter then return end
    if not box:GetChild('v25Face') and not box:GetChild('v25MenuFace')then return end
    hit:AddCursorEventListener(cursor.CursorEnter,function()V25View.pointer(box,'enter',available(),color)end)
end

local function battleRouteAvailable(self,enabled,mode)
    if self.mode~=mode or self.exitOpen or self.deckUI.visible or self.potionUI.visible
        or self.characterOpen or self.easterEggOpen then return false end
    if self.choiceUI and self.choiceUI.visible then return false end
    return enabled()
end

local function potionPointer(run,slot)
    if not (run and slot) then return nil end
    return setmetatable({inventory=run.potions,id=run.potions[slot],phase=run.phase},weakValues)
end
local function samePotionPointer(run,slot,held)
    if not slot then return true end
    return held and held.inventory==run.potions and held.id==run.potions[slot] and held.phase==run.phase
end

local function otherPointer(token,event)
    return token and event and token.touch~=event.touchId and token or nil
end

-- A native press with no matching release must not own a retired run.
local function commandOwners(run)
    return setmetatable({run=run,pending=run and run.pendingCombatRewards},weakValues)
end

local function bindDeckEntry(platform,self,box,clickEvent,owner,action,visible)
    local hit=box:GetChild('hit')
    local cursor=platform.cursorEvents or {}
    local gesture,observedTouch
    local function touch(event) return event and event.touchId end
    local function available()
        return visible() and not self.disabled and not RunHud.blocked(self) and not Pointer.blocked(platform)
    end
    local function current(token)
        return token.context and token.menuGeneration==owner.menuGeneration
            and token.choiceGeneration==self.choiceUI.generation
            and sameIdentity(token.context,platform.hudInputContext())
    end
    if cursor.CursorDown and cursor.CursorUp then
        hit:AddCursorEventListener(cursor.CursorDown,function(event)
            local id=touch(event)
            if gesture and not gesture.released and gesture.touch~=id and current(gesture) then return end
            observedTouch=observedTouch or id~=nil
            -- A missing release must not retain the previous run or room.
            gesture={touch=id,menuGeneration=owner.menuGeneration,choiceGeneration=self.choiceUI.generation,
                context=available() and setmetatable(platform.hudInputContext(),weakValues)}
        end)
        hit:AddCursorEventListener(cursor.CursorUp,function(event)
            if gesture and gesture.touch==touch(event) then
                gesture.released=true
                if not available() or not current(gesture) then gesture.context=nil end
            end
        end)
        for _, name in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do
            hit:AddCursorEventListener(name,function(event)
                if gesture and (not event or gesture.touch==touch(event)) then gesture.context=nil end
            end)
        end
    end
    hit:AddCursorEventListener(clickEvent,function(event)
        local id=touch(event)
        if gesture and gesture.touch==id then
            local token=gesture;gesture=nil
            if not token.released or not current(token) then return false end
        elseif observedTouch and id~=nil then
            -- A lone Click after a touch sequence may be a delayed release.
            return false
        end
        if not available() or Pointer.dragged(event,8) then return false end
        return action()
    end)
end

local function isCommandCovered(platform,self,characterAction,kind)
    if not Pointer.blocked(platform) then return false end
    local gate=self.pageReveal
    return not (characterAction and kind~='character_confirm' and kind~='character_deck'
        and gate and gate:allowsCharacterEdit())
end

local function touchId(event) return event and event.touchId end

local function runCommandAvailable(self,kind,enabled)
    if kind=='run_mainMenu' then return Navigation.canReturnToMainMenu(self) end
    if not self.exitOpen or not self.menuOpen then return false end
    if kind=='run_dismiss' or kind=='run_resume' then return true end
    if Theme.presentationProfile=='official-assets-first' then
        if kind=='run_quality' then return self.visualQuality~=nil end
        return kind=='run_quit' and not self.routeOpen
    end
    return not self.routeOpen and (not enabled or enabled())
end

function M.bindCommand(platform,self,canManagePotions,clickEvent,owner)
    local function bind(box, kind, action, enabled, potionSlot)
            local hit = kind=='run_dismiss' and box or box:GetChild("hit")
            local held, released, observed
            local menuAction = menuKinds[kind]
            local rewardAction = kind == "combatRewards"
            local characterAction = kind:match("^character_")~=nil
            local resourceAction = kind:match('^resource_')~=nil
            local utilityAction=resourceAction or kind=='open'
            local mapReturn = kind=='mapReturn' or kind=='mapHudReturn'
            local routeMode = routeModes[kind]
            local mapContext = mapReturn or routeMode
            local cursor = platform.cursorEvents or {}
            local runMenuAction = kind:sub(1, 4) == 'run_'
            local outsideMenu=kind=='run_dismiss'
            local function eggAvailable()
                if self.easterEggOpen then return kind=='egg_close' end
                return kind=='egg_open' and self.easterEgg:refresh()
            end
            local function menuAvailable()
                if kind=='titleQuit' or kind=='continueRun'then return titleAvailable(self,kind) end
                if menuAction then
                    if self.exitOpen or self.deckUI.visible then return false end
                    return self.mode == "victory" or self.mode == "defeat"
                        or kind == "start" and self.mode == "menu"
                end
                return kind == "open" and not self.exitOpen or kind ~= "open" and self.exitOpen == true
            end
            local function resultAvailable()
                if rewardAction then
                    return self.rewardReturnAvailable == true and self.mode == "map" and self.run and self.run.phase == "map" and self.run.pendingCombatRewards ~= nil
                        and not self.exitOpen and not self.deckUI.visible and not self.potionUI.visible
                end
                return menuAvailable()
            end
            local function characterAvailable()
                if characterAction then
                    return self.characterOpen==true and not self.exitOpen and not self.starting
                        and (not enabled or enabled())
                        and (self.mode=="menu" or self.mode=="defeat" or self.mode=="victory")
                end
                -- The exit modal owns confirmation/cancellation above selection.
                if self.characterOpen and not self.exitOpen and kind ~= 'open' then return false end
                return resultAvailable()
            end
            local function runMenuAvailable()
                if runMenuAction then
                    return runCommandAvailable(self,kind,enabled)
                end
                if self.menuOpen or self.routeOpen then return false end
                return characterAvailable()
            end
            local function modalAvailable()
                if menuAction and self.motion.deathReveal then return false end
                if kind=='open' then return Navigation.canOpenMenu(self) end
                if kind=='routeClose' or kind=='mapHudReturn' then
                    return self.exitOpen and self.routeOpen==true and not mapReturnCovered(self)
                end
                if mapReturn then return M.mapReturnAvailable(self) end
                return runMenuAvailable()
            end
            local function covered() return isCommandCovered(platform,self,characterAction,kind) end
            local function available()
                if covered() then return false end
                if self.prologue and self.prologue:covering() then return false end
                if self.disabled or self.settlementRequested or self.settlementBusy then return false end
                if routeMode then return battleRouteAvailable(self,enabled,routeMode)end
                if resourceAction then return not self.potionUI.visible and canManagePotions(self.run) and (not enabled or enabled()) end
                if self.easterEggOpen or kind=='egg_open' or kind=='egg_close' then return eggAvailable()end
                return modalAvailable()
            end
            local function currentMapReturn(token)
                return token.menuGeneration==owner.menuGeneration and token.deckGeneration==self.deckUI.generation
                    and token.potionGeneration==self.potionUI.generation and sameMapReturn(self,token.mapReturn)
            end
            local function currentReward(token)
                return not rewardAction or token.menuGeneration==owner.menuGeneration
                    and token.owners.pending==self.run.pendingCombatRewards and token.rewardGeneration==self.rewardReturnGeneration
            end
            local function current(token)
                return token and token.generation == owner.exitGeneration and token.owners.run == self.run
                    and (not utilityAction or token.deckGeneration==self.deckUI.generation and token.mode==self.mode
                        and token.potionGeneration==self.potionUI.generation)
                    and samePotionPointer(self.run,potionSlot,token.potion)
                    and (not menuAction and not characterAction or token.menuGeneration == owner.menuGeneration) and available()
                    and currentReward(token)
                    and (not mapContext or currentMapReturn(token))
            end
            local touch = touchId
            if not outsideMenu then bindV25Hover(box,hit,cursor,available,platform.color) end
            local function paintPointer(event,enabledNow)
                if not outsideMenu then V25View.pointer(box,event,enabledNow,platform.color) end
            end
            if cursor.CursorDown and cursor.CursorUp then
                hit:AddCursorEventListener(cursor.CursorDown, function(event)
                    if held and not current(held) then held = nil end
                    if released and not current(released) then released = nil end
                    if held and held.touch ~= touch(event) then return end
                    observed, held, released = true, nil, nil
                    if available() then held = {generation=owner.exitGeneration,menuGeneration=owner.menuGeneration,touch=touch(event),
                        deckGeneration=self.deckUI.generation,potionGeneration=self.potionUI.generation,mode=self.mode,
                        owners=commandOwners(self.run),rewardGeneration=self.rewardReturnGeneration,
                        potion=potionPointer(self.run,potionSlot),
                        mapReturn=mapContext and mapReturnIdentity(self) or nil} end
                    paintPointer('down',held~=nil)
                end)
                hit:AddCursorEventListener(cursor.CursorUp, function(event)
                    if not held or held.touch ~= touch(event) then return end
                    released = current(held) and held or nil
                    held = nil
                    paintPointer('up',available())
                end)
                for _, event in pairs({cursor.CursorExit, cursor.CursorEndDrag}) do
                    if event then hit:AddCursorEventListener(event, function(pointer)
                        local pointerOwner = held or released
                        if not pointer or pointerOwner and pointerOwner.touch == touch(pointer) then
                            held,released=nil,nil
                        end
                        if not pointerOwner or not pointer or pointerOwner.touch==touch(pointer)then paintPointer('exit',available())end
                    end) end
                end
            end
            hit:AddCursorEventListener(clickEvent, function(event)
                if outsideMenu and Pointer.dragged(event,Theme.layout.cardDrag.threshold) then
                    held,released=otherPointer(held,event),otherPointer(released,event)
                    return true
                end
                if covered() then return outsideMenu end
                if observed or cursor.CursorDown and cursor.CursorUp and touch(event) ~= nil then
                    local token = released
                    if not current(token) then
                        if not held or held.touch == touch(event) then held, released = nil, nil end
                        return outsideMenu
                    end
                    if token.touch ~= touch(event) then return outsideMenu end
                    held, released = nil, nil
                elseif not available() then return outsideMenu end
                if outsideMenu then action();return true end
                return action()
            end)
        end
    return function(box,kind,action,enabled,potionSlot)
        if kind=='deckHud' then return bindDeckEntry(platform,self,box,clickEvent,owner,action,enabled) end
        return bind(box,kind,action,enabled,potionSlot)
    end
end

function M.installUtilities(self,child,clickEvent,inCombat,exitPanel,runMenu)
    child("relicEntry"):GetChild("open"):GetChild("hit"):AddCursorEventListener(clickEvent, function() return self:openRelics() end)
    if not self.potionUI.localPanel then
        local potionHit=child('potionEntry'):GetChild('open'):GetChild('hit')
        local function openPotion()
            if inCombat() then return false end
            return self:openPotions()
        end
        potionHit:AddCursorEventListener(clickEvent,openPotion)
    end
    exitPanel.disableCursorEventPassthrough = true
    exitPanel:GetChild("blocker"):AddCursorEventListener(clickEvent, function() return true end)
    runMenu.disableCursorEventPassthrough = true
    runMenu:GetChild('catch'):AddCursorEventListener(clickEvent, function() return true end)
end

function M.installMenu(self,child,clickEvent,resourceHint,bindCommand,start,settlement,exitEntry,exitPanel)
    local deckEntry=child('deckEntry')
    bindCommand(deckEntry:GetChild('open'),'deckHud',function()return self:openDeck()end,function()return deckEntry.visible end)
    for _,entry in ipairs({{'battlePanel','battle'},{'mapPanel','map'}})do
        local panel,mode=entry[1],entry[2]
        for _,kind in ipairs({'hp','gold'})do
            bindCommand(child(panel):GetChild('resourceHints'):GetChild(kind),'resource_'..kind,
                function()return resourceHint(kind)end,function()return self.mode==mode end)
        end
    end
    -- Source menu actions use the same pointer ownership as exit actions, and also
    -- expire whenever their menu/run context is hidden or replaced.
    bindCommand(start, "start", function()
        if Theme.presentationProfile=='official-assets-first' and self.sessionPaused then
            return self:requestNavigation('abandon')
        end
        return self:start()
    end)
    bindCommand(child('menuPanel'):GetChild('continueRun'),'continueRun',function()return self:continueRun()end)
    local quit=child('menuPanel'):GetChild('titleQuit')
    if quit then
        bindCommand(quit,'titleQuit',function()return self:openExit()end)
    end
    if self.potionUI.localPanel then
        local entry=child('potionEntry')
        for i=1,Theme.layout.battlePotions.count do
            local box=entry:GetChild('slot'..i)
            bindCommand(box,'resource_potion',function()return self:openPotions(i)end,
                function()return box.visible and (self.run.phase~='combat' or self.routeOpen) and self.run.potions[i]~=nil end,i)
        end
    end
    bindCommand(settlement, "settle", function() return self:settle() end)
    if self.easterEgg then
        local egg=self.easterEgg
        egg.panel:GetChild('blocker'):AddCursorEventListener(clickEvent,function()return true end)
        bindCommand(egg.button,'egg_open',function()return egg:open()end)
        bindCommand(egg.panel:GetChild('close'),'egg_close',function()return egg:close()end)
    end
    bindCommand(child("combatRewards"), "combatRewards", function()
        local ok, reason = Run.reopenCombatRewards(self.run)
        if ok then self:refresh() end
        return ok, reason
    end)
    bindCommand(exitEntry:GetChild("open"), "open", function() return self:openMenu() end)
    bindCommand(exitPanel:GetChild("cancel"), "cancel", function() return self:closeExit() end)
    bindCommand(exitPanel:GetChild("confirm"), "confirm", function() return self:confirmExit() end)
end

local function bindQuality(self,bindCommand,runMenu)
    local picker=runMenu:GetChild('qualityPreference')
    if not picker or not self.visualQuality or Theme.presentationProfile~='official-assets-first' then return end
    for _,tier in ipairs({'A','B','C'})do
        bindCommand(picker:GetChild(tier),'run_quality',function()return self.visualQuality:select(tier)end)
    end
end

function M.installRunMenu(self,bindCommand,runMenu,canViewRoute,child,owner)
    local bar=Theme.presentationProfile=='official-assets-first' and child('battlePanel'):GetChild('topBar')
    local function openRoute()
        owner.exitGeneration=owner.exitGeneration+1
        self.exitOpen,self.menuOpen,self.routeOpen,self.exitError=true,false,true,nil
        Navigation.cancelNodeEntry(self)
        self:refresh()
        return true
    end
    local shortcut=bar and bar:GetChild('battleRoute')
    if shortcut then bindCommand(shortcut,'battleRoute',openRoute,canViewRoute)end
    local mapShortcut=Theme.presentationProfile=='official-assets-first' and child('mapPanel'):GetChild('mapRoute')
    if mapShortcut then bindCommand(mapShortcut,'mapHudReturn',function()return self:closeExit()end)end
    local nodeShortcut=Theme.presentationProfile=='official-assets-first' and child('nodePanel'):GetChild('runRoute')
    if nodeShortcut then bindCommand(nodeShortcut,'runRoute',openRoute,canViewRoute)end
    bindQuality(self,bindCommand,runMenu)
    bindCommand(runMenu:GetChild('blocker'),'run_dismiss',function()return self:closeExit()end)
    bindCommand(runMenu:GetChild('resume'), 'run_resume', function() return self:closeExit() end)
    bindCommand(runMenu:GetChild('mainMenu'),'run_mainMenu',function()return self:returnToMainMenu()end,
        function()return Navigation.hasRun(self) and not self.sessionPaused end)
    bindCommand(runMenu:GetChild('quit'),'run_quit',function()
        owner.exitGeneration=owner.exitGeneration+1
        self.menuOpen=false;self.navigationAction=nil;self:refresh();return true
    end,function()return Navigation.hasRun(self) and not self.sessionPaused end)
    bindCommand(runMenu:GetChild('abandon'), 'run_abandon', function()
        if Navigation.hasRun(self) then return self:requestNavigation('abandon') end
        owner.exitGeneration = owner.exitGeneration + 1
        self.menuOpen = false
        self:refresh()
        return true
    end)
    bindCommand(runMenu:GetChild('map'),'run_map',openRoute,canViewRoute)
    local v25=Theme.presentationProfile=='v25-reference'
    bindCommand(child('mapPanel'):GetChild('previewBack'),v25 and 'mapReturn' or 'routeClose',function()
        if v25 and not self.routeOpen then return self:openMenu() end
        return self:closeExit()
    end)
end

function M.installCharacters(self,characterPanel,clickEvent,bindCommand)
    characterPanel.disableCursorEventPassthrough=true
    characterPanel:GetChild("blocker"):AddCursorEventListener(clickEvent,function()return true end)
    bindCommand(characterPanel:GetChild("cancel"),"character_cancel",function() return self:closeCharacters() end)
    bindCommand(characterPanel:GetChild('confirm'),'character_confirm',function()return self:confirmCharacter()end,
        function()return self.characterSelection:canConfirm() and not self.characterSelection.deckOpen end)
    local starterDeck=Theme.presentationProfile~='official-assets-first' and characterPanel:GetChild('details'):GetChild('deckOpen')
    if starterDeck then
        bindCommand(starterDeck,'character_deck',function()
            return self:openStarterDeck()
        end,function()return self.characterSelection.info~=nil and not self.characterSelection.deckOpen end)
    end
    local officialRoster=Theme.presentationProfile=='official-assets-first' and characterPanel:GetChild('v25Roster')~=nil
    for i,id in ipairs(CharacterSelect.characters)do
        local box=characterPanel:GetChild(i==5 and 'traveler' or 'character'..i)
        bindCommand(box,'character_'..i,function()
            if officialRoster and id=='traveler' and self.characterSelection:allowsElement('ironclad') then
                if self.characterSelection.character~='traveler' then
                    if not self.characterOpen or self.starting or self.disabled then return false end
                    local prev=self.characterSelection.element
                    self.characterSelection.element='ironclad'
                    local ok,reason=self:selectCharacter('traveler')
                    if not ok then self.characterSelection.element=prev end
                    return ok,reason
                end
                return self:selectElement('ironclad')
            end
            return self:selectCharacter(id)
        end,function()return self.characterSelection:allowsCharacter(id)end)
    end
    for i,id in ipairs(CharacterSelect.elements)do
        bindCommand(characterPanel:GetChild('elements'):GetChild('element'..i),'character_element'..i,
            function()
                if officialRoster and id=='defect' and self.characterSelection.character~='traveler' then
                    if not self.characterOpen or self.starting or self.disabled then return false end
                    if not self.characterSelection:allowsElement('defect') then return false,'competition_character_unavailable' end
                    local prev=self.characterSelection.element
                    self.characterSelection.element='defect'
                    local ok,reason=self:selectCharacter('traveler')
                    if not ok then self.characterSelection.element=prev end
                    return ok,reason
                end
                return self:selectElement(id)
            end,function()
                local travelerReady=self.characterSelection.character=='traveler'
                    or (officialRoster and id=='defect' and self.characterSelection:allowsCharacter('traveler'))
                return travelerReady and self.characterSelection:allowsElement(id)
            end)
    end
    function self.stepAscension(controller,delta)
        if not controller.characterOpen or controller.starting or controller.disabled or not controller.characterSelection.info then return false end
        local level=controller.characterSelection:stepAscension(delta)
        controller:refresh()
        return level
    end
    function self.setPlayerSeed(controller,raw)
        if not controller.characterOpen or controller.starting or controller.disabled then return false,'character_choice_unavailable' end
        local ok,reason=controller.characterSelection:setPlayerSeed(raw)
        if ok then controller:refresh() end
        return ok,reason
    end
    function self.clearPlayerSeed(controller)
        if not controller.characterOpen or controller.starting or controller.disabled then return false end
        local ok=controller.characterSelection:clearPlayerSeed()
        if ok then controller:refresh() end
        return ok
    end
    local asc=characterPanel:GetChild('ascensionControl')
    if asc then
        bindCommand(asc:GetChild('ascensionPrev'),'character_ascension_prev',function()
            return self:stepAscension(-1)~=false
        end,function()
            return self.characterSelection.info~=nil and (self.characterSelection.ascension or 0)>0
        end)
        bindCommand(asc:GetChild('ascensionNext'),'character_ascension_next',function()
            return self:stepAscension(1)~=false
        end,function()
            local unlocked=self.characterSelection.unlockedAscension and self.characterSelection:unlockedAscension() or 0
            return self.characterSelection.info~=nil and (self.characterSelection.ascension or 0)<unlocked
        end)
    end
    local seed=characterPanel:GetChild('seedControl')
    if seed then
        bindCommand(seed:GetChild('seedClear'),'character_seed_clear',function()
            return self:clearPlayerSeed()
        end,function()
            return self.characterSelection.playerSeed~=nil
        end)
    end
end

return M
