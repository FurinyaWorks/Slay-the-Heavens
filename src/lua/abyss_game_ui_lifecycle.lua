local M = {}
local PageReveal=require('abyss_page_reveal')
local function validDelta(dt)
    return type(dt) == 'number' and dt == dt and dt >= 0 and dt ~= math.huge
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
    self.mapUI:cancelReturnReveal()
end

function M.onEngineDestroy(self)
    return function(_)
            self.disabled=true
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
    return function(_, width, height)
            owner.exitGeneration = owner.exitGeneration + 1
            owner.menuGeneration = owner.menuGeneration + 1
            if self.choiceUI then self.choiceUI:resize() end
            if self.pageReveal then self.pageReveal:resize(width,height) end
            if self.prologue then self.prologue:resize(width,height) end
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
    if self.choiceUI then self.choiceUI:update()end
    PageReveal.registerSource(platform,'mapPanel');return self.mapUI:update(dt)
end
local function advancePreparation(self,platform,dt)
    local reveal=self.pageReveal
    if not (reveal and reveal:covered()) then return false end
    local page=reveal.intent and reveal.intent.page
    if page=='deckPanel' or page=='battlePanel' and self.deckUI.battleBrowserRetirement then updateDeck(self,platform,dt);return true end
    PageReveal.registerSource(platform,page)
    if page=='nodePanel' then self.nodeUI:prepare(dt)
    elseif page=='choicePanel' and self.choiceUI then self.choiceUI:update()
    elseif page=='mapPanel' then self.mapUI:update(dt) end
    return true
end
local function updateModal(self,platform,dt)
    -- Route preview pauses the run, while its own deck may still be preparing.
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
function M.update(self,platform,openingCovered,bgm)
    local function advancePages(dt)
            PageReveal.registerSource(platform,'battlePanel')
            self.battleUI:update(dt)
            if self.battleUI.busy and self.battleUI.feedback.deaths.player then bgm:update("defeat") end
            local updated=updatePrepared(self,platform,dt)
            return updated
    end
    return function(_, dt)
            if self.disabled then return false,"ui_disabled" end
            if not validDelta(dt) then
                return false, "invalid_delta"
            end
            if platform.titleMaterial then platform.titleMaterial:step()end
            if self.easterEggOpen then
                self.easterEgg:tick();return true
            end
            if platform.background then platform.background:tick() end
            if platform.portraits then platform.portraits:tick(dt,selectionCanDraw(self)) end
            self:paintArtLoading()
            if self.exitOpen or self.settlementBusy then return updateModal(self,platform,dt) end
            if updateSuspended(self,dt) then return true end
            -- Count client update time within this run; menus/results never extend it.
            -- The terminal rule state can precede the last feedback animation.
            if not countRunTime(self,dt,openingCovered) then return false,"invalid_delta" end
            self:animate(dt)
            if self.prologue then self.prologue:update(dt) end
            if openingCovered() then return true end
            if advancePreparation(self,platform,dt) then return true end
            return advancePages(dt)
        end
end

local function releasePageMaterials(platform)
    local firstError
    local function release(owner,method,message,...)
        if not owner then return end
        local ok,result=pcall(owner[method],owner,...)
        if not ok or not result then firstError=firstError or (ok and message or result) end
    end
    release(platform.titleMaterial,'release','title retirement failed')
    release(platform.relicShapes,'release','relic shape retirement failed')
    release(platform.powerTipMaterial,'setPage','power tip retirement failed',false)
    release(platform.rewardMaterial,'release','reward material retirement failed')
    return firstError
end

function M.disable(self,platform,characterPanel,owner)
    return function(_)
            local wasDisabled=self.disabled
            self.disabled=true
            abandonReveal(self)
            local materialError=releasePageMaterials(platform)
            local eggReleased,eggReason=true,nil
            if self.easterEgg then eggReleased,eggReason=pcall(self.easterEgg.release,self.easterEgg)end
            if wasDisabled then
                if self.monsterCleanupPending then self.battleUI:releaseMonsterSurfaces();self.monsterCleanupPending=nil end
                assert(eggReleased,eggReason)
                assert(not materialError,materialError)
                return false
            end
            if platform.background then platform.background:release() end
            if platform.portraits then platform.portraits:release() end
            if platform.cardArt then platform.cardArt.clear() end
            if self.prologue then self.prologue:cancel() end
            owner.exitGeneration=owner.exitGeneration+1;owner.menuGeneration=owner.menuGeneration+1
            self.characterOpen=false
            if characterPanel then characterPanel:SetVisible(false) end
            -- Make each view inert before cancelling feedback: cancellation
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
            assert(not materialError,materialError)
            return true
        end
end

return M
