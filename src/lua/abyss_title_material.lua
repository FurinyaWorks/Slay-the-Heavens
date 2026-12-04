local Mount=require('abyss_material_mount')
local M={}
local function count(node,check)
    local total=1
    local children=node:GetChildren()
    check()
    for _,child in ipairs(children)do total=total+count(child,check)end
    return total
end
local function visible(node,value,check)
    local result=node:SetVisible(value)
    check()
    assert(result~=false and node.visible==value,'title mount visibility rejected')
    check()
end
function M.new(stage,binding,instantiate,destroy,isAbandoned)
    if not binding or binding.enabled==false or not binding.groups then return end
    local groups,jobs={},{}
    local owner={wanted=false,cursor=0}
    local function abandoned()return owner.dead or isAbandoned and isAbandoned()end
    local function check()assert(not abandoned(),'page material owner abandoned')end
    for _,group in ipairs(binding.groups)do
        local mount=stage
        for _,key in ipairs(group.path)do
            mount=assert(mount:GetChild(key),'missing title mount '..key)
            check()
        end
        assert(#mount:GetChildren()==0,'title mount must be exclusively owned')
        check()
        local paintVisibility=group.paintVisibility~=false
        if paintVisibility then visible(mount,false,check) end
        local slot={mount=mount,roots={},paintVisibility=paintVisibility}
        groups[#groups+1]=slot
        for _,part in ipairs(group.parts)do jobs[#jobs+1]={slot=slot,part=part}end
    end
    local function clear()
        owner.published=false
        local clean=true
        for _,slot in ipairs(groups)do
            local ok=not slot.paintVisibility or pcall(visible,slot.mount,false,check)
            check()
            clean=Mount.retire(slot.roots,{slot.mount},destroy,nil,check) and ok and clean
            clean=#slot.mount:GetChildren()==0 and clean
            check()
        end
        assert(clean,'native title cleanup failed readback')
        owner.cursor=0
    end
    local function retire()
        owner.busy=true
        local ok,reason=pcall(clear)
        owner.busy=false
        if abandoned() then return true end
        owner.dirty=not ok
        owner.error=not ok and tostring(reason) or nil
        return ok
    end
    function owner:request(wanted)
        if abandoned() or self.wanted==wanted then return end
        self.wanted=wanted;self.generation=(self.generation or 0)+1;self.error=nil;self.retried=nil
        if not self.busy and self.dirty then retire()end
    end
    local function attach(job)
        local slot,part=job.slot,job.part
        local root=assert(instantiate(part.templateIndex,slot.mount,part.name),'title batch creation rejected')
        check()
        slot.roots[#slot.roots+1]=root
        local alive=root.alive
        check()
        assert(alive~=false and count(root,check)==part.nodes,'incomplete title batch')
        local children=slot.mount:GetChildren()
        check()
        assert(#children==#slot.roots and Mount.contains(children,root,check),'title batch parent mismatch')
        check()
    end
    local function prepare(ticket)
        for _=1,2 do
            if owner.generation~=ticket then return end
            local job=jobs[owner.cursor+1]
            if not job then break end
            owner.dirty=true
            attach(job);owner.cursor=owner.cursor+1
        end
        if owner.generation~=ticket or owner.cursor~=#jobs then return end
        for _,slot in ipairs(groups)do
            assert(#slot.mount:GetChildren()==#slot.roots,'title batch count changed before reveal')
            check()
            for _,root in ipairs(slot.roots)do
                assert(root.alive~=false,'retired title batch before reveal')
                check()
            end
            if slot.paintVisibility then visible(slot.mount,true,check) end
            if owner.generation~=ticket then return end
        end
        owner.published=true
    end
    function owner:step()
        if self.busy or self.error or self.published or not self.wanted then return end
        local ticket=self.generation
        self.busy=true
        local ok,why=pcall(prepare,ticket)
        self.busy=false
        if abandoned() then return end
        if not ok or self.generation~=ticket then
            local cleaned=retire()
            if cleaned and not ok and self.generation==ticket then
                if self.retried then self.error=tostring(why)else self.retried=true end
            end
        end
    end
    function owner:ready()
        return not self.busy and not self.error and (self.published==true or not self.wanted and not self.dirty),
            self.error,self.cursor
    end
    function owner:release()
        self:request(false)
        return not self.busy and (not self.dirty or retire())
    end
    function owner:abandon()
        self.dead=true
        self.wanted,self.published,self.dirty=false,false,false
        self.generation=(self.generation or 0)+1
        groups,jobs={},{}
    end
    return owner
end
return M
