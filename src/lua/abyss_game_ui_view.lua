local Nodes = require("abyss_nodes")
local Run = require("abyss_run")
local PotionDiscardUI = require("abyss_potion_discard_ui")
local Bgm = require("abyss_bgm")
local CharacterView = require("abyss_character_select_view")
local MenuView=require("abyss_game_ui_menu_view")
local Theme=require("abyss_theme")
local CardSkin=require('abyss_card_skin')
local number = require("abyss_numbers").integer
local NeowHistory=require('abyss_neow_history')
local Acts=require('abyss_acts')
local ChapterBattleScene=require('abyss_chapter_battle_scene')
local NativePages=require('abyss_native_pages')
local Input=require('abyss_game_ui_input')
local Navigation=require('abyss_game_ui_navigation')
local PageReveal=require('abyss_page_reveal')
local RunHud=require('abyss_run_hud')
local M = {}
local function setActive(control,active)
    if control and control.alive~=false and type(control.SetActive)=='function' and control.active~=active then
        control:SetActive(active)
    end
end
local function building(status)
    return status and (status.phase=='building' or status.phase=='revealing')
end
local function currentAvatar(portraits)
    return portraits and (portraits.selection and portraits.selection.phase~='idle' and portraits.selection or portraits.avatar)
end

function M.present(menuView)
    return function() MenuView.present(menuView) end
end

function M.animate(menuView)
    return function(_,dt) MenuView.animate(menuView,dt) end
end

local function retryChapterLease(self,material,updates)
    local nextUpdate,retired=ChapterBattleScene.retryRelease(material,updates)
    if retired and self.mode=='battle' then self:refresh() end
    return nextUpdate
end

function M.paintArtLoading(platform,menu,self,characterPanel)
    local menuLoading,characterLoading,originalCharacterHint
    local chapterRetry=0
    return function(_)
            if platform.titleMaterial then platform.titleMaterial:step() end
            chapterRetry=retryChapterLease(self,platform.chapterMaterial,chapterRetry)
            if Theme.presentationProfile=='official-assets-first' then return end
            local bg=platform.background and platform.background:status()
            local portraits=platform.portraits and platform.portraits:status()
            local avatar=currentAvatar(portraits)
            local function percent(s)return math.min(99,math.floor(100*((s.nextIndex or 1)-1)/math.max(1,s.total or 1)))end
            local summary=menu:GetChild('summary')
            if self.mode=='menu' and not self.characterOpen and building(bg) then
                summary.text='正在载入画面… '..percent(bg)..'%';summary:SetVisible(true);menuLoading=true
            elseif menuLoading then summary:SetVisible(false);menuLoading=false end
            local hint=characterPanel:GetChild('hint')
            if self.characterOpen and building(avatar) then
                if not characterLoading then originalCharacterHint=hint.text end
                hint.text='正在载入角色画面… '..percent(avatar)..'%';characterLoading=true
            elseif characterLoading then hint.text=originalCharacterHint or '查看初始信息，确认后开始冒险。';characterLoading=false end
        end
end

local function enterBossTreasure(run,map)
    local flow = run.nodeFlow
    if not flow or not flow.complete or flow.result ~= 'boss_victory' then return end
    local chapter = Acts.get(run.act or 1)
    if chapter.terminal ~= 'boss_treasure' or run.floor ~= chapter.boss then return end
    local rooms = Nodes.available(run, map)
    local chest = rooms[1]
    if #rooms == 1 and chest.roomKind == 'boss_treasure' and Nodes.enter(run, map, chest.id) then return end
    -- A refused entry leaves the reward owner recoverable, including unclaimed items.
    Run.reopenCombatRewards(run)
end

function M.finishRunFlow(neowHistory,observeRun,self)
    return function(run)
            if run and (run.phase=='victory' or run.phase=='defeat')then NeowHistory.finish(neowHistory,run,run.phase)end
            if not self.sessionPaused and not self.exitOpen and not self.settlementRequested and run and run.phase == "map" then
                if run.nodeFlow and not run.nodeFlow.complete then Nodes.completeCombat(run, self.map) end
                enterBossTreasure(run, self.map)
            end
            observeRun(run)
        end
end

function M.selectMode(self)
    return function(run)
            if self.sessionPaused then self.mode='menu'
            elseif self.battleUI.busy then self.mode = "battle"
            elseif not run then self.mode = "menu"
            elseif require('abyss_relic_pending').owner(run)then self.mode='node'
            elseif run.phase == "defeat" then self.mode = "defeat"
            elseif run.phase == "victory" then self.mode = "victory"
            elseif run.phase == "combat" or run.phase == "reward" then self.mode = "battle"
            elseif run.phase == "node" or run.phase == 'act_transition' or run.phase=='ending_proceed' then self.mode = "node"
            -- Camp/event results stay on screen until the player presses 继续.
            elseif self.nodeUI.run == run and self.nodeUI:holding() then self.mode = "node"
            else self.mode = "map" end
        end
end

function M.syncMenuContext(self,owner)
    local menuRun,menuMode
    return function(run,inMenu)
            if menuRun ~= run or menuMode ~= self.mode then
                owner.menuGeneration = owner.menuGeneration + 1
                menuRun, menuMode = run, self.mode
            end
            if self.characterOpen and (not inMenu or self.settlementRequested or self.settlementBusy) then
                self.characterOpen=false;owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1
            end
        end
end

function M.syncCardChoice(self)
    return function(run)
            if self.choiceUI then
                self.choiceUI:refresh(run,not self.sessionPaused and not self.battleUI.busy and not self.exitOpen and not self.settlementRequested
                    and not self.settlementBusy and not self.deckUI.visible and not self.potionUI.visible)
            end
        end
end

local function staleCardFocus(self)
    local read=self.deckUI.focusRead
    return read and not self.battleUI:cardHelpReady(read,true)
end
local function stalePile(deck,run)
    return deck.pileKind and (run.phase~='combat' or run.combat~=deck.battle)
end
function M.closeStaleDeck(self)
    return function(run,inMenu)
            if self.deckUI.previewInfo then
                if not self.characterOpen or not self.characterSelection.deckOpen or self.deckUI.previewInfo~=self.characterSelection.info then
                    self.deckUI:close();self.characterSelection.deckOpen=false
                end
                return
            end
            if staleCardFocus(self) then self.deckUI:close();return end
            if self.deckUI.visible and (inMenu or run and run.phase=='ending_proceed' or self.battleUI.busy or self.deckUI.run ~= run
            or stalePile(self.deckUI,run))then self.deckUI:close()end
        end
end

function M.openCardChoice(self,platform)
    return function(run)
            if not self.sessionPaused and run and run.phase=="combat" and run.combat.pendingChoice and not self.battleUI.busy
                and not self.deckUI.visible and not self.exitOpen then
                PageReveal.registerSource(platform,'deckPanel')
                self.deckUI:open(run,run.combat.pendingChoice,function(token,uid)
                    self.battleUI:chooseCard(token,uid)
                    self:refresh()
                end)
            end
        end
end

function M.syncRewardReturn(self)
    return function(run,deckOpen,potionOpen,blocked,covering)
            local returnAvailable = self.mode == "map" and run and run.pendingCombatRewards ~= nil
                and not deckOpen and not potionOpen and not blocked and not covering or false
            if self.rewardReturnAvailable ~= returnAvailable then
                self.rewardReturnAvailable = returnAvailable
                self.rewardReturnGeneration = (self.rewardReturnGeneration or 0) + 1
            end
            return returnAvailable
        end
end

local function mapPotionFrame(open,hit,run,mapSlots,mobile)
    local values=Theme.layout.nativeNode.topBar.potions
    local x,y,w,h=table.unpack(values)
    if mapSlots then
        local capacity=run and require('abyss_run').potionCapacity(run) or 3
        -- Keep the leftmost slot clear of live gold when Potion Belt adds two.
        x,y,w,h=-250+math.max(0,capacity-3)*21,338,capacity*42,44
        if Theme.presentationProfile=='official-assets-first' then
            local hud=mobile or Theme.officialAssets.battleHud
            x,y,w,h=hud.potionX+(capacity-1)*hud.potionStep/2,hud.y,capacity*hud.potionStep,hud.hit or 44
        end
    end
    open:SetAnchoredPosition(x,y);hit:SetSizeDelta(w,h)
end

local function potionSnapshotRun(run,displayBattle)
    if run and displayBattle and displayBattle.potionInventory then
        return setmetatable({potions=displayBattle.potionInventory},{__index=run})
    end
    return run
end

function M.refreshPotionEntry(child,inCombat,canManagePotions,platform)
    return function(run,mapVisible,displayBattle)
            local open=child("potionEntry"):GetChild("open")
            local potionHit=open:GetChild("hit")
            local anchor=Theme.presentationProfile=='v25-reference' and child('mapPanel'):GetChild('v25MapPotionAnchor')
            local official=Theme.presentationProfile=='official-assets-first'
            local viewRun=potionSnapshotRun(run,displayBattle)
            -- Battle rewards retain mode='battle' after combat has ended. The
            -- shared official entry keeps its physical slots on every run page.
            local mapSlots=official and viewRun~=nil or anchor and mapVisible==true
            if anchor or official then mapPotionFrame(open,potionHit,viewRun,mapSlots,platform.mobileRunHud)end
            if official then
                potionHit.interactable=not inCombat();potionHit.raycastTarget=false
                for i=1,Theme.layout.battlePotions.count do
                    local slot=child('potionEntry'):GetChild('slot'..i)
                    if slot then
                        local occupied=(not inCombat() or mapVisible) and viewRun~=nil and viewRun.potions[i]~=nil
                        slot:SetVisible(occupied);slot:GetChild('hit').raycastTarget=occupied
                    end
                end
            else
                potionHit.interactable=not inCombat() and canManagePotions(run);potionHit.raycastTarget=potionHit.interactable
            end
            PotionDiscardUI.refreshEntry(potionHit,viewRun,platform,mapSlots)
        end
end

local function mapPotionVisible(self)
    return self.mode=='map' or self.mode=='node' or self.routeOpen==true
end

local function paintDeckCount(deckHit,run,count)
    for _, state in ipairs({ "normal", "hover", "pressed", "disabled" }) do
        local variant = deckHit:GetChild(state)
        if variant then
            variant:GetChild("label").text = run and "卡组 " .. count or "卡组"
            variant:GetChild('count').text=run and number(count) or ''
            local hud=variant:GetChild('officialBattleHud')
            if hud then hud:GetChild('count').text=run and number(count)or ''end
        end
    end
end

function M.refreshDeckEntry(child,self)
    return function(run)
            local deckHit = child("deckEntry"):GetChild("open"):GetChild("hit")
            deckHit.interactable = not self.battleUI.busy;deckHit.raycastTarget=deckHit.interactable
            local battle=RunHud.displayBattle(self,run)
            local count=battle and battle.masterDeckCount or run and #run.deck or 0
            -- The shared deck button carries the deck size, so no screen repeats it as loose text.
            paintDeckCount(deckHit,run,count)
        end
end

local function refreshRewardsBack(button,available)
    button:SetVisible(available)
    if button:GetChild('v25Face') then
        require('abyss_v25_menu_view').button(button,available)
    end
    -- Route preview raises the map. Raise this sibling when navigation returns.
    if available then button:SetAsLastSibling() end
end

local function showsUtilities(self,run,inMenu,deckOpen,blocked)
    return not (run and run.phase=='ending_proceed' and RunHud.displayBattle(self,run)==nil) and not inMenu and not deckOpen
        and (not blocked or self.routeOpen==true and not self.menuOpen)
end

local function sameCounters(a,b)
    if a==b then return true end
    if not a or not b then return false end
    for k,v in pairs(a)do if b[k]~=v then return false end end
    for k,v in pairs(b)do if a[k]~=v then return false end end
    return true
end

local function copyCounters(source)
    local out={}
    for k,v in pairs(source)do out[k]=v end
    return out
end

local function battleHudOverlayBlocked(self)
    return self.easterEggOpen or self.exitOpen or self.settlementRequested or self.settlementBusy
        or self.characterOpen or (self.choiceUI and self.choiceUI.visible) or (self.prologue and self.prologue:covering()) or false
end

local function battleHudPresentation(self,run)
    local official=Theme.presentationProfile=='official-assets-first'
    local inMenu=self.sessionPaused or self.mode=='menu' or self.mode=='defeat' or self.mode=='victory'
    local deckOpen=self.deckUI and self.deckUI.visible==true
    local potionOpen=self.potionUI and self.potionUI.visible==true
    local hudVisible=showsUtilities(self,run,inMenu,deckOpen,battleHudOverlayBlocked(self))
    local visible=official and RunHud.visible(self) or (hudVisible and (not potionOpen or self.potionUI.localPanel==true))
    local blocked=official and RunHud.blocked(self) or potionOpen or self.battleUI.busy
    return visible,blocked
end

local function syncPlaybackRelics(self,synced,run,battle,visible,blocked)
    if not (self.relicUI and battle and battle.relicCounters) then return end
    local counters=battle.relicCounters
    local bar=self.relicUI.bar
    local barShown=bar and bar.visible==true
    local relicDirty=synced.run~=run or synced.relics~=run.relics or synced.relicCount~=#run.relics
        or synced.visible~=visible or synced.blocked~=blocked or barShown~=visible
        or self.relicUI.barRun~=run or self.relicUI.barCounters==nil
        or not sameCounters(synced.counters,counters)
    if relicDirty then
        self.relicUI:refreshBar(run,visible,blocked,false,counters)
        synced.run,synced.relics,synced.relicCount=run,run.relics,#run.relics
        synced.visible,synced.blocked,synced.counters=visible,blocked,copyCounters(counters)
    end
end

local function syncPlaybackDeckCount(self,synced,run,battle)
    if not (battle and battle.masterDeckCount~=nil) then return end
    local deckHit=self.root:GetChild('deckEntry'):GetChild('open'):GetChild('hit')
    local normal=deckHit:GetChild('normal')
    local expected=number(battle.masterDeckCount)
    if synced.deckRun~=run or synced.deckCount~=battle.masterDeckCount
        or (normal and normal:GetChild('count').text~=expected) then
        paintDeckCount(deckHit,run,battle.masterDeckCount)
        synced.deckRun,synced.deckCount=run,battle.masterDeckCount
    end
end

function M.bindHudInput(self,platform,owner)
    platform.previewingRoute=function()return self.routeOpen==true end
    platform.hudAlive=function()return not self.disabled end
    platform.hudInputContext=function()return {self.run,self.mode,self.run and self.run.phase,
        self.run and self.run.nodeFlow,self.run and self.run.nodeFlow and self.run.nodeFlow.event and self.run.nodeFlow.event.stage,
        self.deckUI.generation,self.potionUI and self.potionUI.generation,owner.exitGeneration}end
    local synced={}
    platform.syncBattleHud=function(run,battle)
        if self.disabled or not run or self.run~=run or self.battleUI.displayBattle~=battle then return end
        if self.deckUI and self.deckUI.visible and self.deckUI.browserShell then return end
        local visible,blocked=battleHudPresentation(self,run)
        syncPlaybackRelics(self,synced,run,battle,visible,blocked)
        syncPlaybackDeckCount(self,synced,run,battle)
    end
end
local function refreshRelicCount(control,run)
    for _,state in ipairs({'normal','hover','pressed','disabled'})do
        local variant=control:GetChild('open'):GetChild('hit'):GetChild(state)
        variant:GetChild('label').text=run and '遗物 '..#run.relics or '遗物'
        variant:GetChild('count').text=run and number(#run.relics) or ''
    end
end

function M.refreshUtilities(child,self,inCombat,refreshPotionEntry,refreshDeckEntry)
    local official=Theme.presentationProfile=='official-assets-first'
    return function(run,inMenu,deckOpen,potionOpen,blocked,returnAvailable)
            local hudVisible=showsUtilities(self,run,inMenu,deckOpen,blocked)
            local utilitiesVisible=hudVisible and not potionOpen
            local inventoryVisible=hudVisible and (not potionOpen or self.potionUI.localPanel==true)
            local inventoryBlocked=potionOpen
            if official then inventoryVisible,inventoryBlocked=RunHud.visible(self),RunHud.blocked(self) end
            refreshRewardsBack(child("combatRewards"),returnAvailable)
            child("deckEntry"):SetVisible(utilitiesVisible)
            -- STS has no separate relic button: the discs under the HP row are the one control.
            child("relicEntry"):SetVisible(false)
            local browser=deckOpen and self.deckUI.browserShell
            local battle=RunHud.displayBattle(self,run)
            self.relicUI:refreshBar(run,inventoryVisible,inventoryBlocked,browser,battle and battle.relicCounters)
            if not browser then refreshRelicCount(child('relicEntry'),run) end
            child("potionEntry"):SetVisible((not inCombat() or self.routeOpen==true) and inventoryVisible)
            if browser then return end
            refreshPotionEntry(run,mapPotionVisible(self),battle)
            child("nodePanel"):GetChild("potions"):SetVisible(false)
            refreshDeckEntry(run)
        end
end

function M.refreshMapResources(child)
    return function(run,displayBattle)
            if run then
                local resources = child("mapPanel"):GetChild("resources")
                local hp,gold=RunHud.resourceText(run,displayBattle and displayBattle.player)
                resources:GetChild("hp").text=hp
                resources:GetChild("gold").text=gold
            end
        end
end

function M.suspendBattle(self,openingCovered)
    return function(run,deckOpen,potionOpen)
            return run~=nil and (self.sessionPaused or self.mode=='battle' and run.phase=='combat'
                and (deckOpen or potionOpen or self.exitOpen)) and not self.disabled
                and not self.settlementRequested and not self.settlementBusy and not openingCovered()
        end
end

local function battlePagePhase(run)
    return run and (run.phase=='combat' or run.phase=='reward')
end

local function stableBattleRecovery(self,run,active)
    local view=self.battleUI
    if not (active and view.active and battlePagePhase(run) and run.combat==self.presentedBattle
        and view.viewRun==run and view.viewBattle==run.combat) then return end
    local battle,revision=run.combat,view.rewardRender
    return function()
        if self.mode=='battle' and self.run==run and view.run==run and battlePagePhase(run)
            and run.combat==battle and view.active and view.rewardRender==revision then
            view:render()
        end
    end
end

local function visibilityRunCurrent(self,run,battle)
    return not self.disabled and self.run==run and (not run or run.combat==battle)
end

local function retireSupersededProjection(self,run)
    local view,deck=self.battleUI,self.deckUI
    local battle,revision=run and run.combat,view.rewardRender
    local mode,session,visible=self.mode,deck.openSession,deck.visible
    if not view:retireSupersededActors(run) then return true end
    -- Native destruction can reenter the Host or tear down every panel.
    return visibilityRunCurrent(self,run,battle) and view.run==run
        and view.rewardRender==revision and self.mode==mode and deck.openSession==session and deck.visible==visible
end

local function siblingFailureRecovery(self,deckOpen,recover)
    if deckOpen and self.mode=='battle' then
        -- The native setter can replace the Run or encounter before throwing.
        return function()self.battleUI:retireSupersededActors(self.run)end
    end
    return recover
end

local function recoverBattleVisibility(recover,callback,...)
    if not recover then return callback(...) end
    local ok,reason=pcall(callback,...)
    if ok then return end
    pcall(recover)
    error(reason,0)
end

function M.refreshPageVisibility(menu,self,suspendBattle,child,refreshMapResources,nativePageLifecycle)
    local syncNative=nativePageLifecycle==true and NativePages.new(child,self) or nil
    local coveredDeckBattle
    local visibilityPass=0
    local function refreshMapVisibility(run,deckOpen,blocked)
        local onMap=self.mode=="map"
        if not self.routeOpen then
            local mapRoute=child('mapPanel'):GetChild('mapRoute')
            if mapRoute then mapRoute:SetVisible(false) end
        end
        local retainMap=onMap or self.routeOpen
        self.mapUI:setVisible(onMap and not deckOpen and not blocked,retainMap,true,true)
        if self.sessionPaused and self.mapUI.navigationEnabled then self.mapUI:setNavigationEnabled(false) end
        child("mapPanel"):SetVisible(retainMap==true)
        refreshMapResources(run,RunHud.displayBattle(self,run))
    end
    local function coveredPaintCheck(run,battle,pass)
        if not self.pageReveal or not battle or run.phase~='combat' or self.battleUI.busy then return end
        local events,epoch=battle.events,self.pageReveal.epoch
        local eventCount=#events
        -- Inventory and the health cap can change without a combat event.
        local potionInventory,maxHp=battle.potionInventory,run.maxHp
        return function()
            return visibilityPass==pass and self.run==run and run.phase=='combat' and run.combat==battle
                and self.deckUI.visible and not self.battleUI.active and not self.battleUI.busy
                and self.pageReveal.epoch==epoch and battle.events==events and #events==eventCount
                and battle.potionInventory==potionInventory and run.maxHp==maxHp
        end
    end
    local function coveredMapBrowser(deckOpen)
        return self.mode=='map' and deckOpen and self.deckUI.browserShell and not self.battleUI.active
    end
    local function refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)
        -- Reuse a cover only after its eager render has committed suspension.
        -- The active flag changes before the native setter and can survive failure.
        local deckBattle=self.mode=='battle' and deckOpen and run and run.combat or nil
        local deferDeckRender=coveredMapBrowser(deckOpen) or deckBattle~=nil and coveredDeckBattle==deckBattle
        local coveredPaint
        if not deferDeckRender then
            coveredDeckBattle=nil
            coveredPaint=coveredPaintCheck(run,deckBattle,pass)
        end
        self.battleUI:setActive(active,
            suspendBattle(run,deckOpen,potionOpen),deferDeckRender or recover~=nil,deckBattle~=nil and self.deckUI.browserShell==true)
        if visibilityPass==pass then coveredDeckBattle=deckBattle end
        return coveredPaint
    end
    local function refreshSiblingVisibility(run,deckOpen,potionOpen,blocked)
        child("battlePanel"):SetVisible(self.mode == "battle")
        refreshMapVisibility(run,deckOpen,potionOpen or blocked)
        self.nodeUI:setVisible(self.mode == "node" and not deckOpen and not potionOpen and not blocked,
            self.mode == "node",true,self.mode == "battle" and deckOpen)
        child("nodePanel"):SetVisible(self.mode == "node")
    end
    return function(run,inMenu,deckOpen,potionOpen,blocked)
            visibilityPass=visibilityPass+1
            local pass,battle=visibilityPass,run and run.combat
            if syncNative then syncNative(run) end
            menu:SetVisible(inMenu and not self.characterOpen and not self.easterEggOpen)
            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then
                return nil,nil,false
            end
            if not retireSupersededProjection(self,run) or visibilityPass~=pass then return nil,nil,false end
            local active=self.mode=='battle' and not deckOpen and not potionOpen and not blocked
            -- A stable battle can paint after the native callbacks, while deck cover
            -- continues to carry its own projection validity check.
            local recover=stableBattleRecovery(self,run,active)
            local coveredPaint=refreshBattleVisibility(run,deckOpen,potionOpen,active,pass,recover)
            if visibilityPass~=pass or not visibilityRunCurrent(self,run,battle) then return nil,nil,false end
            local onFailure=siblingFailureRecovery(self,deckOpen,recover)
            recoverBattleVisibility(onFailure,refreshSiblingVisibility,run,deckOpen,potionOpen,blocked)
            return coveredPaint,recover
        end
end

function M.renderBattlePage(self,child)
    return function(run,coveredPaint)
            -- Page readiness can reuse the eager deck cover, unless a native
            -- callback advanced the page or the combat after that paint.
            if not (coveredPaint and coveredPaint()) then
                self.battleUI:render()
            end
            if run.phase == "combat" and self.presentedBattle ~= run.combat then
                self.presentedBattle = run.combat
                child("battlePanel"):GetChild("notice").text = ""
            end
        end
end

function M.renderMapPage(self)
    return function(run,deckOpen,potionOpen,blocked,covering)
            if deckOpen then return self.mapUI:setNavigationEnabled(false,true) end
            if run.neowStatus=='unavailable' and self.map.floor==0 and not self.mapUI.entryError then
                self.mapUI.entryError='开局恩赐暂不可用：未取得上一局历史；本次保持原开局资源。'
            end
            -- Apply the input grant and paint the position staged by visibility together.
            local enabled=not potionOpen and not blocked and not covering and not self.sessionPaused
                and #Nodes.available(run, self.map) > 0
            self.mapUI:setNavigationEnabled(enabled)
        end
end

local function recordEntryProjection(self,platform,entry,epoch)
    if self.nodeEntry~=entry or self.run~=entry.run or self.map~=entry.map
        or entry.run.roomGeneration~=entry.committedGeneration or self.pageReveal.epoch~=epoch then return end
    self.nodeEntry=nil
    if platform.entryTrace then pcall(platform.entryTrace,'projection_built',entry.id,self.mode)end
end

function M.renderCurrentPage(self,renderBattlePage,renderMapPage,platform)
    return function(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)
            local entry=self.nodeEntry
            local epoch=entry and self.pageReveal.epoch
            recoverBattleVisibility(recoverBattle,PageReveal.registerSource,platform,PageReveal.basePage(self.mode))
            if self.mode == "battle" then
                renderBattlePage(run,coveredPaint)
            elseif self.mode == "map" then
                renderMapPage(run,deckOpen,potionOpen,blocked,covering)
            elseif self.mode == "node" then self.nodeUI:render() end
            if entry and entry.committedGeneration then recordEntryProjection(self,platform,entry,epoch)end
        end
end

function M.exitDialogOwnsForeground(self)
    return function()
            return self.exitOpen == true and not self.routeOpen and not self.menuOpen
        end
end

function M.refreshExitDialog(exitDialogOwnsForeground,exitPanel,self)
    return function()
            if exitDialogOwnsForeground() then
                exitPanel:SetAsLastSibling()
                require('abyss_game_ui_navigation_view').dialog(self,exitPanel)
                exitPanel:GetChild("status").text = self.settlementRequested and "结算请求已发送，等待平台结算界面。"
                    or self.exitError and "退出请求失败，请重试或继续游戏。" or ""
                local enabled = not self.settlementRequested and not self.settlementBusy
                for _, name in ipairs({"cancel", "confirm"}) do
                    local hit=exitPanel:GetChild(name):GetChild("hit");hit.interactable,hit.raycastTarget=enabled,enabled
                end
            end
        end
end

function M.syncPortraits(platform,self)
    return function()
            if not platform.portraits then return end
            local character
            if self.characterOpen then
                character=self.characterSelection.info and self.characterSelection.info.id
            elseif self.run then character=self.run.character or 'ironclad'end
            local gate=self.pageReveal
            local retained=self.selectionMotion and gate and gate.published and gate.published.page=='characterPanel'
                and gate.published.character
            platform.portraits:sync(self.mode,self.characterOpen,self.settlementRequested or self.settlementBusy,character,
                self.mode=='menu' and not self.characterOpen,retained)
            return retained
        end
end

local function menuOwnsForeground(self)
    return self.exitOpen and (not self.routeOpen or self.menuOpen)
end
function M.exitEntryVisible(self)
    return function()
            if not Navigation.routeAllowsMenu(self) then return false end
            local minimal=(Theme.presentationProfile=='official-assets-first' or Theme.presentationProfile=='v25-reference')
                and Theme.menuPresentation and Theme.menuPresentation.minimal
            if minimal and self.mode=='menu' and not self.characterOpen then return false end
            return not (self.prologue and self.prologue:covering())
                and not (self.potionUI.localPanel and self.potionUI.visible)
                and not self.easterEggOpen and not menuOwnsForeground(self)
                and not self.settlementRequested and not self.settlementBusy
        end
end

local function positionUtility(control,values,mobile,deck)
    local x=mobile and (values==deck and mobile.deckX or mobile.menuX) or values[1]
    control:SetAnchoredPosition(x,mobile and mobile.y or values[2])
    local hit=control:GetChild('hit')
    if mobile then hit:SetSizeDelta(mobile.hit,mobile.hit) end
    return hit
end
local function showRoute(self,child,mapEdges)
    if not self.routeOpen then return end
    self.mapUI.map = self.map
    self.mapUI:setVisible(true,false,true,true)
    self.mapUI:setNavigationEnabled(false)
    local mapPanel=child('mapPanel')
    if mapEdges and not mapEdges:ready() then mapPanel:SetVisible(false);return end
    local mapRoute=mapPanel:GetChild('mapRoute')
    local visible=not self.menuOpen and not self.deckUI.visible and not self.potionUI.visible
    if mapRoute then mapRoute:SetVisible(visible) end
    if visible then
        mapPanel:SetAsLastSibling()
        for _,name in ipairs({'relicBar','potionEntry','deckEntry','exitEntry'})do child(name):SetAsLastSibling()end
    end
end
function M.refreshForeground(characterPanel,self,platform,exitEntry,exitEntryVisible,exitPanel,exitDialogOwnsForeground,runMenu,canViewRoute,child,refreshExitDialog)
    local official=Theme.presentationProfile=='official-assets-first'
    local hud=official and Theme.officialAssets.battleHud
    local backKey=official and platform.keyEvents and platform.keyEvents.KeyboardCraftspersonKey42Down
    local menuKeyListener=backKey and runMenu.AddKeyEventListener
    if menuKeyListener then
        runMenu:AddKeyEventListener(backKey,function()
            return not self.disabled and runMenu.visible and self.exitOpen and self.menuOpen and self:closeExit() or false
        end)
    end
    local utilitiesReady=false
    local routeLabels={}
    local function routeCaption(back)
        if not hud then return end
        local label=back:GetChild('label')
        if not label then return end
        if routeLabels[label]==nil then routeLabels[label]=label.text or ''end
        label.text=self.routeOpen and self.mode=='battle' and hud.routeBackText or routeLabels[label]
    end
    local function utilityFace(variant)
        local overlay=variant:GetChild('officialBattleHud')
        if not overlay then return end
        for _,part in ipairs(variant:GetChildren())do part:SetVisible(part==overlay)end
        return overlay
    end
    local function battleUtilities()
        if not hud or utilitiesReady then return end
        for _,entry in ipairs({{child('deckEntry'):GetChild('open'),hud.deck},{exitEntry:GetChild('open'),hud.menu}})do
            local control,values=entry[1],entry[2]
            local hit=positionUtility(control,values,platform.mobileRunHud,hud.deck)
            for _,name in ipairs({'normal','hover','pressed','disabled'})do
                local variant=hit:GetChild(name)
                variant:SetLocalScale((variant.localScaleX or 1)*values[3],(variant.localScaleY or 1)*values[3],1)
                local face=utilityFace(variant)
                if values==hud.deck and face then variant:SetSizeDelta(face.sizeDeltaX,face.sizeDeltaY)end
            end
        end
        utilitiesReady=true
    end
    local function characterForeground()
        if not characterPanel then return end
        characterPanel:SetVisible(self.characterOpen==true and not self.deckUI.visible)
        if self.characterOpen and not self.deckUI.visible then
            PageReveal.registerSource(platform,'characterPanel')
            if self.selectionMotion then
                if not self.selectionChromeReady then
                    CharacterView.prepare(characterPanel,self.characterSelection,platform)
                    self.selectionChromeReady=true
                end
            else CharacterView.render(characterPanel,self.characterSelection,platform) end
            characterPanel:SetAsLastSibling()
        end
    end
    local function paintRouteBack()
            local back = child('mapPanel'):GetChild('previewBack')
            local showBack=self.routeOpen==true
            if Theme.presentationProfile=='v25-reference' then
                showBack=Input.mapReturnAvailable(self)
                back:GetChild('hit').raycastTarget=showBack
            end
            if showBack then setActive(back,true) end
            back:SetVisible(showBack)
            if hud and back:GetChild('v25Face') then
                require('abyss_v25_menu_view').button(back,showBack and not self.disabled
                    and not self.settlementRequested and not self.settlementBusy,platform.color)
            end
            routeCaption(back)
            if not showBack then setActive(back,false) end
    end
    return function()
            battleUtilities()
            characterForeground()
            if self.choiceUI and self.choiceUI.visible then self.choiceUI.root:SetAsLastSibling() end
            -- Shared utilities stay above the deck overlay; the confirmation stays
            -- above every page, including an in-flight battle presentation.
            exitEntry:SetVisible(exitEntryVisible())
            if not self.deckUI.visible then exitEntry:SetAsLastSibling() end
            exitPanel:SetVisible(exitDialogOwnsForeground())
            runMenu:SetVisible(self.exitOpen == true and self.menuOpen == true)
            if menuKeyListener and runMenu.disableKeyEventPassthrough ~= runMenu.visible then
                runMenu.disableKeyEventPassthrough = runMenu.visible
            end
            require('abyss_game_ui_navigation_view').runMenu(self,runMenu,canViewRoute(),self.visualQuality)
            if runMenu.visible then runMenu:SetAsLastSibling() end
            paintRouteBack()
            showRoute(self,child,platform.mapEdgePool)
            refreshExitDialog()
        end
end

function M.overlaysBlocked(self)
    return function()
            local blocked = self.easterEggOpen or self.exitOpen or self.settlementRequested or self.settlementBusy or self.characterOpen
                or self.choiceUI and self.choiceUI.visible
            return blocked
        end
end

function M.syncOpening(self,openingCovered)
    return function(run)
            if self.prologue and (self.settlementRequested or not self.starting and run and (run.phase=='defeat' or run.phase=='victory')) then self.prologue:cancel() end
            return openingCovered()
        end
end

-- Completed UI preparation stages, not bytes or an unobservable GPU/network percentage.
function M.openingProgress(self,child,platform)
    return function()
        local done=self.openingPrepared or 0
        if done<6 or self.starting then return done end
        if not self.run or not self.map then return 6 end
        if self.mode~='node' and self.mode~='map' then return 6 end
        local page=child(self.mode=='node' and 'nodePanel' or 'mapPanel')
        if platform.nativePageLifecycle==true and page.active~=true then return 6 end
        return 7
    end
end

function M.openingForeground(self,child,prologuePanel,runMenu,exitPanel)
    return function(covering)
            if self.prologue and self.prologue:opaque() then
                child('mapPanel'):SetVisible(false);child('nodePanel'):SetVisible(false)
            end
            if not covering then return end
            prologuePanel:SetAsLastSibling()
            if self.menuOpen then runMenu:SetAsLastSibling()
            elseif self.exitOpen then exitPanel:SetAsLastSibling() end
        end
end

local function battleSceneKey(run)
    local floor=math.max(1,run and run.floor or 1)
    local act=Acts.forFloor(floor)
    if act==2 and run and run.encounterId=='act2_collector' then return 'act2_collector' end
    return act
end
local function officialBackdropKey(scenes,floor)
    local act,row=Acts.forFloor(floor)
    local boss=floor==Acts.get(act).boss
    local key=boss and ('boss'..act) or ('act'..act..'_'..((row-1)%3+1))
    if scenes:GetChild(key) then return key end
    local fallback=math.min(2,act)
    return boss and ('boss'..fallback) or ('act'..fallback..'_'..((row-1)%3+1))
end
function M.syncOfficialBattleScene(root,self,platform)
    local lastBackdropVisible,lastBackdrop
    local battle=root:GetChild('battlePanel')
    local chapterScene=ChapterBattleScene.bind(battle and battle:GetChild('chapterBattleScene'),platform)
    return function(run)
            local visible=self.mode=='battle'
            if chapterScene then
                return chapterScene(visible and battleSceneKey(run) or nil)
            end
            local scenes=root:GetChild('officialBattleBackdrop')
            if not scenes then return end
            if visible~=lastBackdropVisible then scenes:SetVisible(visible);lastBackdropVisible=visible end
            local floor=math.max(1,run and run.floor or 1)
            local key=officialBackdropKey(scenes,floor)
            if key==lastBackdrop then return end
            for _,name in ipairs({'act1_1','act1_2','act1_3','act2_1','act2_2','act2_3','act3_1','act3_2','act3_3','boss1','boss2','boss3'})do
                local slot=scenes:GetChild(name)
                if slot then slot:SetVisible(name==key) end
            end
            lastBackdrop=key
        end
end

local function surfaceScopes(self)
    return {battle=self.mode=='battle',node=self.mode=='node',character=self.characterOpen==true,
        deck=self.deckUI and self.deckUI.visible==true,choice=self.choiceUI and self.choiceUI.visible==true}
end
local function requestReveal(self,platform)
    local intent=PageReveal.intent(self)
    PageReveal.registerSource(platform,intent.page)
    if self.pageReveal then return self.pageReveal:begin(intent)end
    return true
end
local function paintReveal(self)
    if not self.pageReveal then return end
    local modalOwnsInput=self.exitOpen and not self.routeOpen
    self.pageReveal:paint(not modalOwnsInput)
    if modalOwnsInput then
        self.root:GetChild('runMenu'):SetAsLastSibling()
        self.root:GetChild('exitPanel'):SetAsLastSibling()
    end
end
local function finishReveal(self,platform,roomPainted)
    if self.disabled then return false end
    local intent=PageReveal.intent(self)
    PageReveal.registerSource(platform,intent.page)
    if self.pageReveal then
        self.pageReveal:finish(intent,roomPainted)
        if self.disabled then return false end
        if not self.selectionMotion and self.pageReveal.localOnly and self.pageReveal:covered()then
            CharacterView.render(self.root:GetChild('characterPanel'),self.characterSelection,platform,false)
        end
    end
end
local function revealPainted(self,run,battle,render)
    if self.mode~='battle' then return self.nodeUI.visible and not self.nodeUI.pendingOwner end
    local view=self.battleUI
    return battle and visibilityRunCurrent(self,run,battle) and run.phase=='reward'
        and view.active and view.viewRun==run and view.viewBattle==battle and view.rewardScreen=='list'
        and view.rewardRender==render and view.completedRender==render
end
local function hasRetainedPortrait(portraits,retained)
    return retained~=nil and portraits~=nil
        and (portraits.hasSelection and portraits:hasSelection(retained) or (not portraits.hasSelection and retained=='ironclad'))
end

local function publishCharacter(self,platform,syncPortraits,retained)
    local motion=self.selectionMotion
    if not motion then return end
    if not self.characterOpen then self.selectionChromeReady=nil;motion:hide();return end
    local paused=self.deckUI.visible or self.exitOpen or self.sessionPaused or self.settlementBusy
    motion:pause(paused == true)
    if paused then return end
    local gate=self.pageReveal
    if gate and not gate:publishedIntent(PageReveal.intent(self)) then return end
    PageReveal.registerSource(platform,'characterPanel')
    local panel=self.root:GetChild('characterPanel')
    local info=self.characterSelection.info
    if hasRetainedPortrait(platform.portraits,retained) and (not info or info.id~=retained) then syncPortraits() end
    CharacterView.render(panel,self.characterSelection,platform,true,motion)
end

local function selectionPageVisible(self,panel)
    return panel.visible and self.characterOpen and not self.disabled and not self.deckUI.visible
        and not self.exitOpen and not self.sessionPaused and not self.settlementRequested and not self.settlementBusy
end
function M.refreshSelection(self,platform,syncPortraits)
    local panel=self.root:GetChild('characterPanel')
    local painting,pending=false,false
    return function()
        if painting then pending=true;return end
        if not selectionPageVisible(self,panel) or self.pageReveal and self.pageReveal:covered() then
            return self:refresh()
        end
        -- A role change replaces the summary and decorative art on the same
        -- page. Reuse the publication boundary for any actual readiness work.
        painting=true
        repeat
            pending=false
            if not requestReveal(self,platform) then painting=false;return self:refresh()end
            if not self.selectionMotion then CharacterView.render(panel,self.characterSelection,platform)end
            local retained=syncPortraits()
            if not pending and selectionPageVisible(self,panel) then
                finishReveal(self,platform)
                publishCharacter(self,platform,syncPortraits,retained)
                paintReveal(self)
            end
        until not pending or not selectionPageVisible(self,panel)
        painting=false
    end
end

-- Sorting has already painted the deck projection. Keep its publication and
-- resource cleanup boundary without repainting the covered battle/map/room.
function M.deckChanged(self,owner,platform,changed)
    return function()
        if not owner.ready or self.disabled then return end
        local intent=PageReveal.intent(self)
        if intent.page~='deckPanel' or self.exitOpen or self.settlementRequested or self.settlementBusy then
            return changed()
        end
        local surfaceFrame=CardSkin.beginFrame()
        requestReveal(self,platform)
        CardSkin.endFrame(surfaceFrame,surfaceScopes(self))
        -- Readiness checks this generation's visible cells and native leases;
        -- a deferred or replaced face still acquires the original input cover.
        finishReveal(self,platform)
        paintReveal(self)
    end
end

local function refreshOpenPotions(potions, canManagePotions)
    if not potions.visible then return end
    if canManagePotions(potions.run) then potions:render() else potions:close() end
end

local function beginRefresh(self,platform,refreshForeground)
    if platform.titleMaterial then
        platform.titleMaterial:request(self.mode=='menu' and not self.characterOpen and not self.easterEggOpen)
    end
    local entry=self.nodeEntry
    if entry and entry.committedGeneration and (self.run~=entry.run or self.map~=entry.map or self.sessionPaused)then
        self.nodeEntry=nil
    end
    if requestReveal(self,platform)then
        if not (self.pageReveal and self.pageReveal.projectionError)then return true end
        -- A room projection can fail after the rule transaction succeeded.
        -- Keep the recovery menu usable without trying the failing panel again.
        refreshForeground()
    end
    paintReveal(self);return false
end

local function bindPageMaterials(self,platform)
    if platform.nodeCardMaterials or platform.nodeRoomScenery then self.nodeUI:bindMaterials(platform) end
    if platform.mapEdgePool then self.mapUI:bindEdgePool(platform.mapEdgePool) end
    if not platform.titleMaterial and not platform.relicShapes then return end
    local disable,engineDestroy=self.disable,self.onEngineDestroy
    local function release()
        if self.root.alive==false then return end
        if platform.titleMaterial then platform.titleMaterial:release() end
        if platform.relicShapes then platform.relicShapes:release() end
    end
    function self.disable(_)
        local result=disable(self)
        if platform.chapterMaterial then assert(platform.chapterMaterial:release(),'chapter cleanup rejected') end
        release()
        return result
    end
    function self.onEngineDestroy(_)
        engineDestroy(self)
        release()
    end
end

function M.refresh(self,finishRunFlow,syncOpening,selectMode,syncOfficialBattleScene,syncMenuContext,platform,syncCardChoice,closeStaleDeck,openCardChoice,canManagePotions,overlaysBlocked,syncRewardReturn,refreshUtilities,refreshPageVisibility,renderCurrentPage,bgm,present,refreshForeground,syncPortraits,openingForeground)
    local materialsBound=false
    local function bindMaterials()
        if materialsBound then return end
        materialsBound=true
        bindPageMaterials(self,platform)
    end
    return function(_)
            if self.disabled then return false,"ui_disabled" end
            bindMaterials()
            local run = self.run
            self.deckUI:syncRun(run)
            finishRunFlow(run)
            local covering = syncOpening(run)
            selectMode(run)
            if not beginRefresh(self,platform,refreshForeground)then return end
            local surfaceFrame=CardSkin.beginFrame()
            syncOfficialBattleScene(run)
            local inMenu = self.mode == "menu" or self.mode == "defeat" or self.mode == "victory"
            syncMenuContext(run,inMenu)
            if platform.background then platform.background:sync(self.mode,self.characterOpen,self.settlementRequested or self.settlementBusy) end
            syncCardChoice(run)
            closeStaleDeck(run,inMenu)
            openCardChoice(run)
            local deckOpen = self.deckUI.visible
            refreshOpenPotions(self.potionUI,canManagePotions)
            local potionOpen=self.potionUI.visible
            local blocked=overlaysBlocked() or covering
            local returnAvailable=syncRewardReturn(run,deckOpen,potionOpen,blocked,covering)
            refreshUtilities(run,inMenu,deckOpen,potionOpen,blocked,returnAvailable)
            local coveredPaint,recoverBattle,current=refreshPageVisibility(run,inMenu,deckOpen,potionOpen,blocked)
            if current==false then return end
            local battle,render=run and run.combat,(self.battleUI.rewardRender or 0)+1
            renderCurrentPage(run,deckOpen,potionOpen,blocked,covering,coveredPaint,recoverBattle)
            bgm:update(self.settlementRequested and "stop" or Bgm.scene(self.mode, run, self.battleUI.busy, bgm.cue))
            present()
            refreshForeground()
            if self.easterEgg then self.easterEgg:refresh()end
            local retained=syncPortraits()
            CardSkin.endFrame(surfaceFrame,surfaceScopes(self))
            if finishReveal(self,platform,revealPainted(self,run,battle,render))==false then return end
            publishCharacter(self,platform,syncPortraits,retained)
            paintReveal(self)
            openingForeground(covering)
        end
end

return M
