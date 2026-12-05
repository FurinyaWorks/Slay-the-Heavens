local M = {}
local PageReveal=require('abyss_page_reveal')
function M.pageMaterialsReady(platform,page)
    local owner=page=='menuPanel' and platform.titleMaterial or page=='battlePanel' and platform.rewardMaterial
    if not owner then return true end
    local ready,reason,cursor=owner:ready()
    return ready,reason,page..':'..tostring(cursor)
end
function M.syncTitleMaterial(self,platform,sync)
    if not platform.titleMaterial then return sync end
    return function(run,inMenu)
        sync(run,inMenu)
        platform.titleMaterial:request(inMenu and not self.characterOpen and not self.easterEggOpen)
    end
end
function M.releasePageMaterials(platform)
    local failure
    local function retire(owner,method,...)
        if not owner then return end
        local ok,result=pcall(owner[method],owner,...)
        if not ok or not result then failure=failure or (ok and method..' rejected' or result) end
    end
    retire(platform.titleMaterial,'release')
    retire(platform.rewardMaterial,'release')
    retire(platform.powerTipMaterial,'setPage',false)
    retire(platform.relicShapes,'release')
    return failure==nil,failure
end
local function prepareUpdate(self,dt,retryCheckpoint)
    if self.disabled then return 'ui_disabled' end
    if type(dt)~='number' or dt~=dt or dt<0 or dt==math.huge then return 'invalid_delta' end
    retryCheckpoint(dt)
    return self.disabled and 'ui_disabled'
end
local function countRunTime(self,dt,openingCovered)
    local run=self.run
    if run and not (self.pageReveal and self.pageReveal:covered()) and not openingCovered() and run.phase ~= "defeat" and self.mode ~= "victory" and self.mode ~= "defeat" then
        local elapsed=run.elapsedSeconds+dt
        if elapsed==math.huge then return false end
        run.elapsedSeconds=elapsed
    end
    return true
end

local function abandonReveal(self)
    self.nodeEntry=nil
    if self.pageReveal then self.pageReveal:abandon()end
end

function M.onEngineDestroy(self)
    return function(_)
            self.disabled=true
            self.mapUI:onEngineDestroy()
            self.nodeUI:onEngineDestroy()
            if self.choiceUI then self.choiceUI:onEngineDestroy() end
            abandonReveal(self)
            self.deckUI:onEngineDestroy()
            local ok,why=pcall(self.battleUI.onEngineDestroy,self.battleUI)
            if self.easterEgg then self.easterEgg:onEngineDestroy()end
            assert(ok,why)
        end
end

function M.resize(self,owner)
    return function(_, width, height, viewport)
            owner.exitGeneration = owner.exitGeneration + 1
            owner.menuGeneration = owner.menuGeneration + 1
            if self.choiceUI then self.choiceUI:resize() end
            if self.pageReveal then self.pageReveal:resize(width,height,viewport) end
            if self.prologue then self.prologue:resize(width,height,viewport) end
            local closed=self.potionUI:close()
            self.battleUI:resize(width, height)
            self.mapUI:resize(width, height)
            self.nodeUI:resize(width, height)
            if closed then self:refresh()end
        end
end

local function updateDeck(self,platform,dt)
    PageReveal.registerSource(platform,'deckPanel')
    self.deckUI:update(dt)
end
local function updatePrepared(self,platform,dt)
    PageReveal.registerSource(platform,'nodePanel');self.nodeUI:update(dt)
    updateDeck(self,platform,dt)
    if self.choiceUI and self.choiceUI.visible then
        PageReveal.registerSource(platform,'choicePanel');self.choiceUI:update(dt)
    end
    PageReveal.registerSource(platform,'mapPanel');return self.mapUI:update(dt)
end
local function advancePreparation(self,platform,dt)
    local reveal=self.pageReveal
    if not (reveal and reveal:covered()) then return false end
    local page=reveal.intent and reveal.intent.page
    if page=='deckPanel' then updateDeck(self,platform,dt);return true end
    PageReveal.registerSource(platform,page)
    if page=='nodePanel' then self.nodeUI:prepare(dt)
    elseif page=='choicePanel' and self.choiceUI then self.choiceUI:update(dt)
    elseif page=='mapPanel' then self.mapUI:update(dt) end
    return true
end
local function updateModal(self,platform,dt)
    -- Route preview pauses the run while its deck may still be preparing.
    if self.routeOpen and not self.menuOpen and not self.settlementBusy and not self.settlementRequested and self.deckUI.visible then
        updateDeck(self,platform,dt)
    end
    return true
end
local function updateSuspended(self,dt)
    if self.settlementRequested then self:animate(dt);return true end
    if self.sessionPaused then self:animate(dt);return true end
    return false
end
local function selectionCanDraw(self)
    return self.characterOpen and not self.deckUI.visible and not self.exitOpen
        and not self.settlementBusy and not self.settlementRequested and not self.sessionPaused
        and not (self.pageReveal and self.pageReveal:covered())
end
local function selectionPortraitReady(selection,info)
    return selection~=nil and (selection.id==nil and info.id=='ironclad' or selection.id==info.id)
        and (selection.shown==true or selection.phase=='ready')
end
local function updateSelection(self,platform,dt)
    local motion=self.selectionMotion
    if not motion or not self.characterOpen or self.deckUI.visible then return end
    local info=self.characterSelection.info
    local portraits=platform.portraits
    if info and portraits and portraits.status then
        local has=portraits.hasSelection and portraits:hasSelection(info.id) or (not portraits.hasSelection and info.id=='ironclad')
        if has then
            local selection=portraits:status().selection
            motion:syncNative(info.id,selectionPortraitReady(selection,info))
        end
    end
    motion:update(dt)
end
function M.update(self,platform,openingCovered,bgm,retryCheckpoint)
    local function advancePages(dt)
            PageReveal.registerSource(platform,'battlePanel')
            self.battleUI:update(dt)
            if self.battleUI.busy and self.battleUI.feedback.deaths.player then bgm:update("defeat") end
            local updated=updatePrepared(self,platform,dt)
            return updated
    end
    return function(_, dt)
            local blocker=prepareUpdate(self,dt,retryCheckpoint)
            if blocker then return false,blocker end
            if platform.titleMaterial then platform.titleMaterial:step() end
            if self.easterEggOpen then
                self.easterEgg:tick();return true
            end
            if platform.background then platform.background:tick() end
            if platform.portraits then platform.portraits:tick(dt,selectionCanDraw(self)) end
            self:paintArtLoading()
            if platform.cardBrowsePreview then platform.cardBrowsePreview.cancelIfBlocked() end
            if self.exitOpen or self.settlementBusy then return updateModal(self,platform,dt) end
            if updateSuspended(self,dt) then return true end
            -- Count client update time within this run; menus/results never extend it.
            -- The terminal rule state can precede the last feedback animation.
            if not countRunTime(self,dt,openingCovered) then return false,"invalid_delta" end
            self:animate(dt)
            updateSelection(self,platform,dt)
            if self.prologue then self.prologue:update(dt) end
            if openingCovered() then return true end
            if advancePreparation(self,platform,dt) then return true end
            return advancePages(dt)
        end
end

function M.disable(self,platform,characterPanel,owner)
    return function(_)
            local wasDisabled=self.disabled
            self.disabled=true
            abandonReveal(self)
            local materialsReleased,materialError=M.releasePageMaterials(platform)
            local eggReleased,eggReason=true,nil
            if self.easterEgg then eggReleased,eggReason=pcall(self.easterEgg.release,self.easterEgg)end
            if wasDisabled then
                if self.monsterCleanupPending then self.battleUI:releaseMonsterSurfaces();self.monsterCleanupPending=nil end
                assert(eggReleased,eggReason)
                assert(materialsReleased,materialError)
                return false
            end
            if platform.background then platform.background:release() end
            if platform.portraits then platform.portraits:release() end
            if platform.cardArt then platform.cardArt.clear() end
            if self.prologue then self.prologue:cancel() end
            owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1
            self.characterOpen=false
            if self.selectionMotion then self.selectionMotion:hide() end
            if characterPanel then characterPanel:SetVisible(false) end
            -- Set every controller inert before cancelling feedback: cancellation
            -- invokes its completion callback synchronously, which now cannot refresh.
            self.battleUI.active=false
            self.mapUI:setVisible(false)
            self.nodeUI:setVisible(false)
            if self.choiceUI then self.choiceUI:close() end
            self.potionUI:close();self.deckUI:close();self.deckUI:releaseBrowser()
            self.battleUI.feedback:cancel()
            local released,reason=pcall(self.battleUI.releaseMonsterSurfaces,self.battleUI)
            self.monsterCleanupPending=not released or nil
            assert(released,reason)
            assert(eggReleased,eggReason)
            assert(materialsReleased,materialError)
            return true
        end
end

return M
