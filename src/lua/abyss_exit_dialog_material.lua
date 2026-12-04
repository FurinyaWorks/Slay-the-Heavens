local Batches=require('abyss_title_material')
local M={}
local shield={blocker=true,veil=true}
local retirementRetry,preparationStall,preparationLimit=.25,4,12

function M.new(stage,binding,instantiate,destroy)
    if not binding then return end
    local panel=assert(stage:GetChild('exitPanel'),'missing Exit dialog')
    local owner={generation=0,wanted=false,published=false}
    local lease,hidden,waitingForChildren
    local elapsed,waiting,totalWait=0,0,0
    local function owns(ticket)
        return not owner.dead and ticket==owner.generation
    end
    local function setVisible(control,value,ticket)
        local previous=control.visible
        if not owns(ticket) then return false end
        if previous==value then return true end
        local accepted=control:SetVisible(value)
        if not owns(ticket) or accepted==false then return false end
        local actual=control.visible
        return owns(ticket) and actual==value
    end
    local function setShield(value,ticket)
        if not hidden and value then
            local children=panel:GetChildren()
            if not owns(ticket) then return false end
            local visibility={}
            for _,control in ipairs(children)do
                local name=control.name
                if not owns(ticket) then return false end
                local visible=control.visible
                if not owns(ticket) then return false end
                assert(type(visible)=='boolean','Exit dialog visibility unavailable')
                if not shield[name] then visibility[#visibility+1]={control,visible} end
            end
            hidden=visibility
        end
        for _,row in ipairs(hidden or {})do
            local target=not value and row[2] or false
            if not setVisible(row[1],target,ticket) then return false end
        end
        if not value then hidden=nil end
        return true
    end
    local function keepShield(ticket)
        return setShield(true,ticket) and setVisible(panel,true,ticket)
    end
    local function retire(ticket)
        if owner.wanted then
            if not keepShield(ticket) then return false end
        else
            local concealed=setVisible(panel,false,ticket)
            if not owns(ticket) then return false end
            owner.hidePending=not concealed
            if not concealed then return false end
        end
        if lease and not lease:release() then return false end
        if not owns(ticket) then return false end
        lease,waitingForChildren=nil,nil
        if not owner.wanted and not setShield(false,ticket) then return false end
        owner.retiring,owner.hidePending=false,false
        return true
    end
    local function prepare(ticket)
        if owner.retiring or waitingForChildren then return false end
        if not lease then
            local material=Batches.new(stage,binding,instantiate,destroy,function()return owner.dead end)
            if owner.dead then material:abandon();return false end
            lease=material
        end
        if not owns(ticket) then return false end
        lease:request(true)
        -- All eight passive states are normally ready in the existing opening
        -- turn. Native failure retains the shield and retries on update.
        for _=1,4 do
            if not owns(ticket) then return false end
            local ready,reason,cursor=lease:ready()
            if reason then return false,reason end
            if ready then return true end
            local retried=lease.retried
            lease:step()
            if not owns(ticket) then return false end
            local _,_,progress,pending=lease:ready()
            if progress>cursor then waiting=0 end
            waitingForChildren=pending
            if pending then break end
            if lease.retried and not retried then break end
        end
        return lease:ready()
    end
    local function present(ticket,paint)
        if not owner.wanted then return not owner.retiring or retire(ticket) end
        local ready,reason=prepare(ticket)
        if not owns(ticket) then return false end
        if not ready then
            owner.failure=reason
            assert(keepShield(ticket) or not owns(ticket),'Exit dialog shield rejected')
            if owns(ticket) then panel:SetAsLastSibling() end
            return false
        end
        assert(setShield(false,ticket) or not owns(ticket),'Exit dialog content visibility rejected')
        if not owns(ticket) then return false end
        paint()
        if not owns(ticket) then return false end
        local shown=setVisible(panel,true,ticket)
        assert(shown or not owns(ticket),'Exit dialog visibility rejected')
        return shown
    end
    function owner:blocked(wanted)
        return not self.dead and (self.hidePending or (wanted or self.wanted) and not self.published)
    end
    function owner:present(wanted,paint)
        if self.dead then return false end
        if self.wanted~=wanted then
            self.wanted,self.generation,self.failure=wanted,self.generation+1,nil
            self.published=false
            waiting,totalWait=0,0
            if not wanted then self.retiring=true end
        end
        if self.busy then return false end
        self.busy=true
        local ticket=self.generation
        local ok,ready=pcall(present,ticket,paint)
        self.busy=false
        if not owns(ticket) then
            if not self.dead and not self.wanted then self:present(false) end
            return false
        end
        if not ok then self.failure=tostring(ready) end
        self.published=ok and ready and wanted or false
        return ok and ready
    end
    local function retryRetirement(frame)
        elapsed=elapsed+frame
        if elapsed<retirementRetry then return false end
        elapsed=0
        owner.busy=true
        local ok,clean=pcall(retire,owner.generation)
        owner.busy=false
        if not ok or not clean then owner.retiring=true;return false end
        return true
    end
    local function preparationTimedOut(frame)
        if not owner.wanted or owner.published then return false end
        waiting=waiting+frame
        totalWait=totalWait+frame
        return waiting>=preparationStall or totalWait>=preparationLimit
    end
    function owner:update(dt)
        if self.dead or self.busy then return end
        local frame=type(dt)=='number' and dt>=0 and dt<math.huge and dt or 0
        if preparationTimedOut(frame) then self.failure='Exit dialog preparation stalled' end
        if self.failure and self.wanted then return 'failed' end
        if self.retiring and not retryRetirement(frame) then return end
        if self.wanted and not self.published then
            waitingForChildren=false
            return 'refresh'
        end
    end
    function owner:release()
        if self.dead then return true end
        self:present(false)
        return not self.busy and not self.retiring
    end
    function owner:bindDisable(view)
        local disable=view.disable
        function view.disable(self)
            local accepted=disable(self)
            assert(owner:release(),'Exit dialog cleanup rejected')
            return accepted
        end
    end
    function owner:abandon()
        self.dead,self.generation=true,self.generation+1
        if lease then lease:abandon() end
        lease,hidden=nil,nil
    end
    return owner
end
return M
