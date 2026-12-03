-- Quality is presentation state scoped to one GameUI session.
local M={}
local Owner={}
Owner.__index=Owner
local tiers={A=true,B=true,C=true}

local function call(factory,method,tier)
    local ok,value=pcall(factory[method],tier)
    return ok and value==true
end

local function prepare(factory,tier)
    return call(factory,'release') and call(factory,'create',tier) and call(factory,'readback',tier)
end

local function readFactoryTier(factory)
    if not factory or type(factory.currentTier)~='function' then return nil end
    local ok,tier=pcall(factory.currentTier)
    return ok and tiers[tier] and tier or nil
end

function M.new(factory,canApply,refresh)
    return setmetatable({factory=factory,canApply=canApply,refresh=refresh,current=readFactoryTier(factory)},Owner)
end

function Owner:setPendingTier(tier)
    if not self.factory or self.switching or not tiers[tier] then return false end
    self.lastError=nil
    self.pending=tier~=self.current and tier or nil
    self.settingsRequest=nil
    return true
end

local fallbackOrder={'A','B','C'}

local function restoreTier(factory,candidate,checkReadback)
    if checkReadback and call(factory,'readback',candidate) and call(factory,'resume') then return true end
    return prepare(factory,candidate) and call(factory,'resume')
end

function Owner:switch(tier)
    local factory,previous=self.factory,self.current
    if not call(factory,'stop') then
        self.lastError='switch_failed'
        return false
    end
    if type(factory.probe)=='function' and not call(factory,'probe',tier) then
        if previous and tiers[previous] and call(factory,'readback',previous) and call(factory,'resume') then
            self.current=previous
            self.lastError='switch_failed'
            return false
        end
    end
    if prepare(factory,tier) and call(factory,'resume') then
        self.current=tier
        self.lastError=nil
        return true
    end
    if previous and tiers[previous] and restoreTier(factory,previous,true) then
        self.current=previous
        self.lastError='switch_failed'
        return false
    end
    for _,candidate in ipairs(fallbackOrder)do
        if candidate~=tier and candidate~=previous and restoreTier(factory,candidate,false) then
            self.current=candidate
            self.lastError='switch_failed'
            return false
        end
    end
    if restoreTier(factory,'history',false) then
        self.current=nil
        self.lastError='switch_failed'
        return false
    end
    call(factory,'release')
    self.current=nil
    self.lastError='switch_failed'
    return false
end

function Owner:applyPending()
    local tier=self.pending
    if not tier then return true end
    self.switching=true
    local applied=self:switch(tier)
    self.switching=false
    self.pending,self.settingsRequest=nil,nil
    return applied
end

function Owner:applyTier(tier)
    if not self:setPendingTier(tier) then return false end
    if not self.pending then return true end
    if self.canApply and not self.canApply(false) then return false end
    if not self:applyPending() then return false end
    if self.refresh then self.refresh() end
    return true
end

function Owner:select(tier)
    if not self:setPendingTier(tier) then return false end
    self.settingsRequest=self.pending~=nil
    if self.refresh then self.refresh() end
    return true
end

function Owner:atPage(page)
    local changed=page~=self.page
    self.page=page
    if not self.pending or self.switching then return end
    if self.canApply and not self.canApply(changed) then return end
    self:applyPending()
end

function Owner:syncPageWith(sync,selfView)
    return function(run,inMenu)
        sync(run,inMenu)
        self:atPage(selfView.mode)
    end
end

function Owner:guardRefresh(refresh)
    return function(...)
        if not self.switching then return refresh(...) end
    end
end

function Owner:afterUpdate(update)
    return function(...)
        local ok,reason=update(...)
        if ok~=false and self.pending and self.settingsRequest and not self.switching and self.canApply(false) then
            self.refresh()
        end
        return ok,reason
    end
end

function Owner:abandon()
    if self.factory then self.factory.abandon() end
    self.factory,self.canApply,self.refresh,self.pending,self.settingsRequest,self.current=nil,nil,nil,nil,nil,nil
end

local function combatQuiescent(run)
    if not run or run.phase~='combat' then return true end
    local combat=run.combat
    return not (combat.actionQueue or combat.pendingChoice or combat.pendingPlay or combat.pendingScry
        or combat.pendingHandChoice or combat.pendingPileChoice or combat.pendingDiscard
        or combat.cardActions or combat.queuedCards or combat.resolvingCard or combat.resolvingEffects)
end

local function feedbackActive(ui)
    local fb=ui and ui.feedback
    if not fb then return false end
    if fb.busy then return true end
    if fb.cardFlow and fb.cardFlow:busy() then return true end
    if fb.vfx and fb.vfx.live then return true end
    if fb.dying and next(fb.dying)~=nil then return true end
    if fb.escaping and next(fb.escaping)~=nil then return true end
    return false
end

local function quiescent(self)
    local ui=self.battleUI
    if not ui then return combatQuiescent(self.run) end
    return not (ui.busy or ui.acting or ui.gesture or ui.carry or ui.potionAim or ui.cardAim)
        and not feedbackActive(ui)
        and combatQuiescent(self.run)
end

local function safe(self,boundary)
    if self.disabled or self.starting or self.settlementBusy or self.settlementRequested then return false end
    if self.characterOpen or self.deckUI.visible or self.potionUI.visible then return false end
    if self.choiceUI and self.choiceUI.visible then return false end
    if self.pageReveal and self.pageReveal:covered() then return false end
    if self.prologue and self.prologue:covering() then return false end
    if not quiescent(self) then return false end
    return boundary or self.exitOpen or self.mode=='menu' or self.visualQuality.settingsRequest
end

function M.install(self,platform)
    if not platform.visualQualityFactory then return end
    local owner=M.new(platform.visualQualityFactory,function(boundary)return safe(self,boundary)end,
        function()self:refresh()end)
    self.visualQuality=owner
    local blocked=platform.pointerBlocked
    platform.pointerBlocked=function()
        return owner.switching or blocked and blocked() or false
    end
    return owner
end
return M
