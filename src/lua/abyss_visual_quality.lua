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

function M.new(factory,canApply,refresh)
    return setmetatable({factory=factory,canApply=canApply,refresh=refresh},Owner)
end

function Owner:setPendingTier(tier)
    if not self.factory or self.switching or not tiers[tier] then return false end
    self.pending=tier~=self.current and tier or nil
    self.settingsRequest=nil
    return true
end

function Owner:switch(tier)
    local factory,previous=self.factory,self.current
    if not call(factory,'stop') then return false end
    if prepare(factory,tier) then
        call(factory,'resume')
        self.current=tier
        return true
    end
    local restored=call(factory,'readback',previous) or prepare(factory,previous)
    if restored then call(factory,'resume') else self.current=nil end
    return false
end

function Owner:applyPending()
    local tier=self.pending
    if not tier then return true end
    self.switching=true
    local applied=self:switch(tier)
    self.switching=false
    if applied then self.pending,self.settingsRequest=nil,nil end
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
    self.factory,self.canApply,self.refresh,self.pending=nil,nil,nil,nil
end

local function combatQuiescent(run)
    if not run or run.phase~='combat' then return true end
    local combat=run.combat
    return not (combat.actionQueue or combat.pendingChoice or combat.pendingPlay or combat.pendingScry
        or combat.pendingHandChoice or combat.pendingPileChoice or combat.pendingDiscard
        or combat.cardActions or combat.queuedCards or combat.resolvingCard or combat.resolvingEffects)
end

local function quiescent(self)
    local ui=self.battleUI
    return not (ui.busy or ui.acting or ui.gesture or ui.carry or ui.potionAim or ui.cardAim)
        and combatQuiescent(self.run)
end

local function safe(self,boundary)
    if self.disabled or self.starting or self.settlementBusy or self.settlementRequested then return false end
    if self.characterOpen or self.deckUI.visible or self.potionUI.visible then return false end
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
