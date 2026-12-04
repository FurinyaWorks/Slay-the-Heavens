local Materials=require('abyss_choice_material')
local M={}
local function variant(view)
    if not view or view.characterOpen or view.easterEggOpen then return end
    if view.mode=='menu' then return view.sessionPaused and 'resume' or 'title' end
    if view.mode=='defeat' or view.mode=='victory' then return 'outcome' end
end
local function includes(menu,role)return menu==role or menu=='resume' and role=='title' end

function M.new(stage,binding,instantiate,destroy)
    if not binding then return end
    local lease=Materials.new(stage,binding,instantiate,destroy,includes,true)
    local owner={generation=0}
    local function request(active)
        owner.active,owner.recoverySeen=active,nil
        owner.generation=owner.generation+1
        if active then lease:request(active) else return lease:release() end
    end
    local function recover(view,active,ticket)
        local gate=view.pageReveal
        if not gate or not active then return end
        if gate.timedOut then owner.recoverySeen=true end
        if not owner.recoverySeen or view.exitOpen or gate.state~='preparing' then return end
        lease:release()
        if not owner.dead and owner.generation==ticket then request(active) end
    end
    function owner:beginPaint(view)
        if self.dead then return end
        local active=variant(view)
        local ticket=self.generation
        if active~=self.active then
            ticket=ticket+1
            request(active)
        else
            recover(view,active,ticket)
            ticket=self.generation
        end
        if not self.dead and active and ticket==self.generation and lease:ready() then return ticket end
    end
    function owner:publish(ticket)
        if not self.dead and self.generation==ticket then self.painted=ticket end
    end
    function owner:ready(view)
        if not view or self.active~=variant(view) then return false,nil,0 end
        local ready,_,cursor=lease:ready()
        return ready and (not self.active or self.painted==self.generation),nil,cursor
    end
    function owner:blocked(view)
        return variant(view)~=nil and not self:ready(view)
    end
    function owner:step(view)
        if self.dead or not self.active or self.active~=variant(view) then return end
        if view.pageReveal and view.pageReveal.timedOut then return end
        lease:step()
        return not self.dead and self.active==variant(view) and lease:ready() and self.painted~=self.generation
    end
    function owner:service(dt)lease:service(dt) end
    function owner:release()
        if self.dead then return true end
        return request(nil)
    end
    function owner:abandon()
        self.dead=true
        lease:abandon()
    end
    return owner
end
return M
