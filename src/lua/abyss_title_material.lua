local Mount=require('abyss_material_mount')
local M={}
local function count(node)
    local total=1
    for _,child in ipairs(node:GetChildren())do total=total+count(child)end
    return total
end
local function visible(node,value)
    assert(node:SetVisible(value)~=false and node.visible==value,'title mount visibility rejected')
end
function M.new(stage,binding,instantiate,destroy)
    if not binding or binding.enabled==false or not binding.groups then return end
    local groups,jobs={},{}
    for _,group in ipairs(binding.groups)do
        local mount=stage
        for _,key in ipairs(group.path)do mount=assert(mount:GetChild(key),'missing title mount '..key)end
        assert(#mount:GetChildren()==0,'title mount must be exclusively owned')
        visible(mount,false)
        local slot={mount=mount,roots={}}
        groups[#groups+1]=slot
        for _,part in ipairs(group.parts)do jobs[#jobs+1]={slot=slot,part=part}end
    end
    local owner={wanted=false,cursor=0}
    local function clear()
        owner.published=false
        local clean=true
        for _,slot in ipairs(groups)do
            local ok=pcall(visible,slot.mount,false)
            clean=Mount.retire(slot.roots,{slot.mount},destroy) and ok and clean
            clean=#slot.mount:GetChildren()==0 and clean
        end
        assert(clean,'native title cleanup failed readback')
        owner.cursor=0
    end
    local function retire()
        owner.busy=true
        local ok,reason=pcall(clear)
        owner.busy=false
        owner.dirty=not ok
        owner.error=not ok and tostring(reason) or nil
        return ok
    end
    function owner:request(wanted)
        if self.wanted==wanted then return end
        self.wanted=wanted;self.generation=(self.generation or 0)+1;self.error=nil;self.retried=nil
        if not self.busy and self.dirty then retire()end
    end
    local function attach(job)
        local slot,part=job.slot,job.part
        local root=assert(instantiate(part.templateIndex,slot.mount,part.name),'title batch creation rejected')
        slot.roots[#slot.roots+1]=root
        assert(root.alive~=false and count(root)==part.nodes,'incomplete title batch')
        local children=slot.mount:GetChildren()
        assert(#children==#slot.roots and Mount.contains(children,root),'title batch parent mismatch')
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
            for _,root in ipairs(slot.roots)do assert(root.alive~=false,'retired title batch before reveal')end
            visible(slot.mount,true)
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
    return owner
end
return M
