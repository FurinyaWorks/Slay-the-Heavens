local Materials=require('abyss_choice_material')
local M={}
local roles={{'mainMenu','mainMenu'},{'quit','quit'},{'qualityPreference','quality'}}
local function includes(variant,role)return variant:find('|'..role..'|',1,true)~=nil end

function M.new(stage,binding,instantiate,destroy)
    if not binding then return end
    local menu=assert(stage:GetChild('runMenu'),'missing Settings roots')
    local lease=Materials.new(stage,binding,instantiate,destroy,includes)
    local owner={generation=0}
    local function setVisible(value,owns)
        local previous=menu.visible
        if not owns() then return false end
        if previous==value then return true end
        local accepted=menu:SetVisible(value)
        if not owns() or accepted==false then return false end
        local actual=menu.visible
        return owns() and actual==value
    end
    local function variant(owns)
        local parts={'','resume'}
        for _,entry in ipairs(roles) do
            local child=menu:GetChild(entry[1])
            if not owns() then return end
            local visible=child.visible
            if not owns() then return end
            if visible then parts[#parts+1]=entry[2] end
        end
        parts[#parts+1]=''
        return table.concat(parts,'|')
    end
    local function conceal(owns)
        local hidden=setVisible(false,owns)
        if owns() then owner.hidePending=not hidden end
        return hidden
    end
    local function publish(ready,wasPublished,owns,paint)
        if not ready then return conceal(owns) end
        local shown=setVisible(true,owns)
        if not owns() then return false end
        owner.hidePending,owner.published,owner.publishRejected=false,shown,not shown
        if shown and not wasPublished then paint() end
        return shown and owns()
    end
    function owner:blocked(wanted)
        return not self.dead and (self.hidePending or (wanted or self.requested) and not self.published)
    end
    function owner:present(show,paint)
        if self.dead then return end
        local wasRequested,wasPublished=self.requested,self.published
        self.requested,self.generation=show,self.generation+1
        self.published=false
        if not wasRequested then self.publishRejected=nil end
        local ticket=self.generation
        local function owns()return not self.dead and self.generation==ticket end
        if not show then
            local retire=wasRequested or self.hidePending
            if not conceal(owns) then return false end
            if retire then lease:release() end
            if owns() then paint() end
            return owns()
        end
        paint()
        if not owns() then return end
        local wanted=variant(owns)
        if not wanted then return end
        lease:request(wanted)
        local ready=lease:ready()
        return publish(ready,wasPublished,owns,paint)
    end
    function owner:update(dt)
        if self.dead then return end
        if self.hidePending then return 'hide' end
        if not self.requested then lease:service(dt);return end
        lease:step()
        if self.dead or not self.requested then return end
        local ready,reason=lease:ready()
        if reason or self.publishRejected then return 'failed' end
        if ready and not self.published then return 'ready' end
    end
    function owner:release()
        if self.dead then return true end
        self.requested,self.published=false,false
        self.generation=self.generation+1
        local ticket=self.generation
        return conceal(function()return not self.dead and self.generation==ticket end) and lease:release()
    end
    function owner:abandon()
        self.dead=true
        lease:abandon()
    end
    return owner
end
return M
