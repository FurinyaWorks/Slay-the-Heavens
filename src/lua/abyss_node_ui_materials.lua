-- The fixed face owns its input, labels and authored layer order. Only the
-- frame and background inside its two exclusive mount points are transient.
local Roots=require('abyss_card_quality_roots')
local Skin=require('abyss_card_skin')
local Display=require('abyss_card_display')
local M={}

function M.new(port,onRelease)
    local owner,slots={},{}
    local handles=setmetatable({},{__mode='k'})
    local generation,scope=0,nil
    local function key(box)return box.id or box end

    local function forget(slot)
        Roots.unbind(slot.box,slot)
        handles[slot.box],slots[slot.id]=nil,nil
        onRelease(slot.box)
    end
    local function retireRoots(slot,mounts)
        local live={}
        for _,root in pairs(slot.roots)do
            if root.alive~=false then live[key(root)]=root end
        end
        -- An engine can attach before a failed/throwing allocation returns.
        for _,mount in ipairs(mounts)do
            for _,root in ipairs(mount:GetChildren())do live[key(root)]=root end
        end
        slot.roots={}
        local clean=true
        for id,root in pairs(live)do
            local ok,result=pcall(port.destroy,root)
            if root.alive~=false then slot.roots[id]=root end
            clean=clean and ok and result~=false
        end
        for _,mount in ipairs(mounts)do
            if #mount:GetChildren()~=0 then clean=false end
        end
        assert(clean and not next(slot.roots),'native room card material retirement incomplete')
    end
    local function release(slot)
        slot.ready=nil
        if slot.attaching then slot.cancelled=true;return end
        if slot.retiring then return end
        local attached=slot.box.alive~=false
        if attached then
            Skin.resetReference(slot.box)
            Display.resetReference(slot.box)
        end
        slot.retiring=true
        -- Never read a dead native grid item. A previously detached handle
        -- can outlive it after a rejected destruction and still needs retry.
        local ok,reason=pcall(retireRoots,slot,attached and slot.mounts or {})
        slot.retiring=nil
        if not ok then error(reason,0) end
        forget(slot)
    end
    function owner.drop(_,box)
        local slot=handles[box] or box.alive~=false and slots[key(box)]
        if slot then release(slot) end
    end
    function owner.touch(_,box)
        local slot=slots[key(box)]
        if slot then slot.generation=generation;return slot.box end
        return box
    end
    function owner.ensure(_,box,grid)
        local id=key(box)
        local tier,parts=port.readOnlyParts()
        assert(tier and parts and #parts==2,'unbound room card materials')
        local slot=slots[id]
        if slot and slot.box.alive~=false and slot.ready and slot.tier==tier then slot.generation=generation;return slot.box end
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
                assert(#attached==1 and Roots.same(attached[1],root),'room card material identity mismatch')
            end
        end)
        slot.attaching=nil
        if not ok then release(slot);error(reason,0) end
        Roots.bind(box,slot)
        slot.ready=true
        return slot.box
    end
    function owner.switch(_,nextScope)
        if scope~=nextScope then
            for _,slot in pairs(slots)do if not slot.grid then release(slot) end end
            scope=nextScope
        end
    end
    function owner.beginRender(_)generation=generation+1 end
    function owner.finishRender(_)
        for _,slot in pairs(slots)do
            if not slot.grid and slot.generation~=generation then release(slot) end
        end
    end
    function owner.clear(_)
        for _,slot in pairs(slots)do release(slot) end
    end
    return owner
end
return M
