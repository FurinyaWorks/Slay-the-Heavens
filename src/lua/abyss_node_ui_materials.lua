local Mount=require('abyss_material_mount')
local M={}
function M.new(port,onRelease)
    local owner,slots={},{}
    local handles=setmetatable({},{__mode='k'})
    local generation,scope=0,nil
    local function retireRoots(slot,mounts)
        local clean=Mount.retire(slot.roots,mounts,port.destroy)
        for _,mount in ipairs(mounts)do clean=#mount:GetChildren()==0 and clean end
        assert(clean,'native room card material retirement incomplete')
    end
    local function release(slot)
        slot.ready=nil
        if slot.attaching then slot.cancelled=true;return end
        if slot.retiring then return end
        slot.retiring=true
        local ok,reason=pcall(retireRoots,slot,slot.box.alive~=false and slot.mounts or {})
        slot.retiring=nil
        if not ok then error(reason,0) end
        handles[slot.box],slots[slot.id]=nil,nil
        onRelease(slot.box)
    end
    function owner.drop(_,box)
        local slot=handles[box] or box.alive~=false and slots[Mount.key(box)]
        if slot then release(slot) end
    end
    function owner.touch(_,box)
        local slot=slots[Mount.key(box)]
        local tier=port.readOnlyParts()
        if not slot or not slot.ready or slot.tier~=tier then return false end
        slot.generation=generation
        return true
    end
    function owner.ensure(_,box,grid)
        local id=Mount.key(box)
        local tier,parts=port.readOnlyParts()
        if not tier or not parts or #parts~=2 then return box end
        local slot=slots[id]
        if slot and slot.box.alive~=false and slot.ready and slot.tier==tier then slot.generation=generation;return slot.box,slot.roots end
        assert(not slot or not (slot.attaching or slot.retiring),'reentrant room card allocation')
        if slot then release(slot) end
        slot={id=id,box=box,tier=tier,grid=grid,generation=generation,mounts={},roots={}}
        for i,part in ipairs(parts)do
            local mount=assert(box:GetChild(part.role),'missing room card material mount')
            assert(#mount:GetChildren()==0,'occupied room card material mount')
            slot.mounts[i]=mount
        end
        handles[box],slots[id]=slot,slot
        slot.attaching=true
        local ok,reason=pcall(function()
            for i,part in ipairs(parts)do
                local mount=slot.mounts[i]
                local root=assert(port.createReadOnlyPart(mount,part))
                slot.roots[part.role]=root
                assert(not slot.cancelled,'room card retired during allocation')
                local attached=mount:GetChildren()
                assert(#attached==1 and Mount.contains(attached,root),'room card material identity mismatch')
            end
        end)
        slot.attaching=nil
        if not ok then release(slot);error(reason,0) end
        slot.ready=true
        return slot.box,slot.roots
    end
    function owner.switch(_,nextScope)
        if scope==nextScope then return end
        for _,slot in pairs(slots)do if not slot.grid then release(slot) end end
        scope=nextScope
    end
    function owner.beginRender(_)generation=generation+1 end
    function owner.finishRender(_)
        for _,slot in pairs(slots)do if not slot.grid and slot.generation~=generation then release(slot) end end
    end
    function owner.clear(_,bestEffort)
        for _,slot in pairs(slots)do
            if bestEffort then pcall(release,slot) else release(slot) end
        end
    end
    return owner
end
return M
