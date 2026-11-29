-- Presentation preferences live with the GameUI session. No Run or snapshot dependency.
local M={}
local quality={pc={balanced='A',performance='B'},mobile={balanced='B',performance='C'}}
local labels={balanced='均衡画质',performance='性能优先'}
local Owner={}
Owner.__index=Owner

function M.device(read,devices)
    if type(read)~='function' or not devices then return nil end
    local ok,device=pcall(read)
    if not ok or device==nil then return nil end
    if device==devices.KeyboardAndMouse then return 'pc' end
    if device==devices.Mobile or device==devices.MobileController then return 'mobile' end
end

function M.new(device,factory)
    return setmetatable({device=device,factory=factory,preference='balanced',pending=true},Owner)
end

function Owner:select(value)
    if self.switching or not labels[value] then return false end
    self.preference=value
    local target=quality[self.device] and quality[self.device][value]
    self.pending=target==nil or target~=self.current
    self.status=self.pending and 'pending' or 'active'
    return true
end

local function call(factory,method,key)
    local ok,value=pcall(factory[method],key)
    return ok and value==true
end

local function prepare(factory,key)
    return call(factory,'release') and call(factory,'create',key) and call(factory,'readback',key)
end

local function switch(owner,target)
    local f,previous=owner.factory,owner.current
    if not call(f,'stop') then
        -- Input or an update may still own the old resources.
        call(f,'resume')
        return 'unavailable'
    end
    if not previous and not call(f,'readback',nil) then
        -- A nil key is only restorable after verifying the original native layout.
        call(f,'resume')
        return 'unavailable'
    end
    if prepare(f,target) then
        if call(f,'resume') then
            owner.current=target
            return 'active'
        end
        -- A rejected resume may have partially re-enabled the target.
        if not call(f,'stop') then
            owner.current=nil
            call(f,'resume')
            return 'unavailable'
        end
    end
    local restored=call(f,'readback',previous) or prepare(f,previous)
    local usable=call(f,'resume')
    if restored and usable then return 'restored' end
    owner.current=nil
    return 'unavailable'
end

function Owner:apply(safe)
    if not self.pending or self.switching or not safe or self.status=='restored' or self.status=='unavailable' then return false end
    local target=quality[self.device] and quality[self.device][self.preference]
    if not target or not self.factory then self.status='unavailable';return false end
    self.switching=true
    self.status=switch(self,target)
    self.switching=false
    self.pending=self.status~='active'
    return not self.pending
end

function Owner:label()
    return labels[self.preference]
end

function Owner:message()
    if self.status=='unavailable' then return '偏好已记录，暂未应用' end
    if self.status=='restored' then return '切换失败，已恢复原画质' end
    if not self.pending then return '' end
    local tiers=quality[self.device]
    if tiers and self.current then
        local current=self.current==tiers.balanced and labels.balanced or labels.performance
        return '当前'..current..'，回主菜单应用'
    end
    return '返回主菜单后应用'
end

function M.install(self,platform,syncNavigation)
    local owner=M.new(platform.visualQualityDevice,platform.visualQualityFactory)
    self.visualQuality=owner
    local pageBlocked=platform.pointerBlocked
    platform.pointerBlocked=function()
        return owner.switching or pageBlocked and pageBlocked() or false
    end
    self.selectVisualQuality=function(_,value)
        if not self.menuOpen or not self.exitOpen or self.disabled or owner.switching then return false end
        if not owner:select(value) then return false end
        self:refresh()
        return true
    end
    return function(run,inMenu)
        syncNavigation(run,inMenu)
        M.atMenu(self)
    end
end

function M.atMenu(self)
    local owner=self.visualQuality
    if not owner.pending then return end
    local safe=self.mode=='menu' and not self.characterOpen and not self.exitOpen and not self.starting
        and not self.disabled and not self.settlementBusy and not self.settlementRequested
        and not (self.pageReveal and self.pageReveal:covered())
    owner:apply(safe)
end
return M
