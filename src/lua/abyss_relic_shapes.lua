-- The three authored relic surfaces have exclusive image pools. A hidden slot
-- has no shape handles. Each occupied slot borrows exactly its asset's layers.
local M={}
local function id(control)return control.id or control end
local function release(slot,destroy)
    local mount=slot.pool
    local hidden=mount:SetVisible(false)~=false and mount.visible==false
    local live={}
    for _,root in ipairs(slot.roots)do if root.alive~=false then live[id(root)]=root end end
    for _,root in ipairs(mount:GetChildren())do live[id(root)]=root end
    local clean=true
    slot.roots={}
    for _,root in pairs(live)do
        local ok,result=pcall(destroy,root)
        if root.alive~=false then slot.roots[#slot.roots+1]=root end
        clean=clean and ok and result~=false
    end
    return hidden and clean and #slot.roots==0 and #mount:GetChildren()==0
end
function M.new(part,create,destroy)
    if not part then return end
    assert(part.nodes==1,'invalid native relic shape')
    local slots,regions,revisions={},{},{}
    local owner={}
    function owner.releasePool(_,pool)
        local key=id(pool);local slot=slots[key]
        if not slot then return true end
        if slot.busy then slot.cancelled=true;return false end
        local ok,clean=pcall(release,slot,destroy)
        if ok and clean then slots[key]=nil;return true end
        slot.failed=true
        return false
    end
    function owner.allowed(_,region)return regions[region]==true end
    function owner.revision(_,region)return revisions[region] or 0 end
    function owner:setRegion(region,value)
        if regions[region]==value then return true end
        revisions[region]=self:revision(region)+1
        if value then regions[region]=true;return true end
        regions[region]=false
        local clean=true
        for _,slot in pairs(slots)do
            if slot.region==region then clean=self:releasePool(slot.pool) and clean end
        end
        if not clean then regions[region]=nil end
        return clean
    end
    function owner:prepare(pool,region,count)
        assert(self:allowed(region) and count>=1 and count<=16,'unavailable relic shape owner')
        local key=id(pool)
        if slots[key]then assert(self:releasePool(pool),'previous relic shapes still live')end
        assert(#pool:GetChildren()==0,'relic shape mount occupied')
        local slot={pool=pool,region=region,roots={},busy=true}
        slots[key]=slot
        local ok,why=pcall(function()
            for i=1,count do
                assert(not slot.cancelled and self:allowed(region),'retired relic shape owner')
                local root=assert(create(part.templateIndex,pool,part.name),'relic shape creation rejected')
                slot.roots[i]=root
                assert(root.alive~=false,'dead relic shape')
            end
            local seen={}
            for _,root in ipairs(pool:GetChildren())do seen[id(root)]=true end
            for _,root in ipairs(slot.roots)do assert(seen[id(root)],'missing native relic shape')end
            assert(#pool:GetChildren()==count and not slot.cancelled,'relic shape count changed')
        end)
        slot.busy=false
        if not ok then
            -- A throw can follow attachment. Reclaim the exclusive mount.
            if slots[key]==slot then self:releasePool(pool)end
            error(why,0)
        end
        return slot.roots
    end
    function owner:release()
        local clean=true
        for _,slot in pairs(slots)do clean=self:releasePool(slot.pool) and clean end
        return clean
    end
    return owner
end
return M
