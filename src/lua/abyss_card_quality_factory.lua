local Roots=require('abyss_card_quality_roots')
local CardGlow=require('abyss_battle_card_glow')
local CardSkin=require('abyss_card_skin')
local CardDisplay=require('abyss_card_display')
local M={}
local roles={'stsReferenceBack','stsReferenceChrome','nativePlayableRim'}
local readOnlyRoles={roles[1],roles[2]}
local function same(a,b)
    return a==b or a and b and a.id~=nil and a.id==b.id
end
local function check(slot,role)
    local root=slot.roots[role]
    local children=slot.mounts[role]:GetChildren()
    return root and root.alive~=false and #children==1 and same(root,children[1]) and #root:GetChildren()>0
end
local function count(root)
    local total=1
    for _,child in ipairs(root:GetChildren())do total=total+count(child) end
    return total
end
local function release(slot,destroy)
    slot.verified,slot.dirty=nil,true
    if CardGlow.clear(slot.box)==false then return false end
    CardSkin.resetReference(slot.box)
    CardDisplay.resetReference(slot.box)
    local empty=true
    for _,role in ipairs(slot.roles)do
        local mount=slot.mounts[role]
        -- These mounts are exclusively owned and generated empty. Enumeration
        -- also recovers a creation that attached a native before throwing.
        for _,child in ipairs(mount:GetChildren())do
            local ok,removed=pcall(destroy,child)
            if not ok or removed==false then empty=false end
        end
        if #mount:GetChildren()==0 then slot.roots[role]=nil else empty=false end
    end
    slot.dirty=not empty
    return empty
end
local function attach(slot,parts,instantiate)
    slot.dirty=true
    for _,part in ipairs(parts)do
        local mount=slot.mounts[part.role]
        if #mount:GetChildren()~=0 then return false end
        local root=instantiate(part.templateIndex,mount,part.name)
        if not root then return false end
        slot.roots[part.role]=root
        if not check(slot,part.role) then return false end
    end
    CardSkin.resetReference(slot.box)
    CardDisplay.resetReference(slot.box)
    slot.verified=true
    return true
end
local function complete(slot,parts)
    if not slot.verified then return false end
    for _,part in ipairs(parts)do
        if not check(slot,part.role) or count(slot.roots[part.role])~=part.nodes then return false end
    end
    return true
end
function M.new(stage,instantiate,destroy,binding,onOwned)
    binding=binding or require('abyss_card_quality_binding')
    local tiers=binding.tiers
    if not tiers then return end
    assert(type(instantiate)=='function' and type(destroy)=='function','native card quality ports unavailable')
    local battle=stage:GetChild('battlePanel')
    local focus=stage:GetChild('deckPanel'):GetChild('cardFocus'):GetChild('face')
    local factory,slots={},{}
    local readOnly={}
    for tier,parts in pairs(tiers)do readOnly[tier]={parts[1],parts[2]}end
    local releaseBrowser,releaseReadOnly,retirementFailed
    local key,stopped,busy='history',true,false
    local function transaction(action,...)
        if busy then return false end
        busy=true
        local ok,value=pcall(action,...)
        busy=false
        return ok and value==true
    end
    local function ensure(slot)
        if slot.verified then return true end
        if slot.dirty and not release(slot,destroy) then return false end
        local parts=slot.focus and readOnly[key] or tiers[key]
        local ok,value=pcall(function()
            return attach(slot,parts,instantiate) and (not slot.focus or complete(slot,parts))
        end)
        if ok and value then return true end
        release(slot,destroy)
        return false
    end
    local function clearAll()
        if releaseBrowser and releaseBrowser()~=true then return false end
        if releaseReadOnly and releaseReadOnly()~=true then return false end
        local cleared=true
        for _,slot in ipairs(slots)do
            if slot.dirty then
                local ok,removed=pcall(release,slot,destroy)
                if not ok or not removed then cleared=false end
            end
        end
        return cleared
    end
    local function addSlot(box,materialRoles,isFocus)
        local slot={box=box,mounts={},roots={},roles=materialRoles,focus=isFocus}
        for _,role in ipairs(materialRoles)do
            local mount=assert(slot.box:GetChild(role))
            assert(#mount:GetChildren()==0,'card quality mount already occupied')
            slot.mounts[role]=mount
        end
        slot.ensure=function() return not stopped and (slot.verified or transaction(ensure,slot)) end
        slot.release=function() return not slot.dirty or transaction(release,slot,destroy) end
        slots[#slots+1]=slot
    end
    for i=1,10 do addSlot(assert(battle:GetChild('card'..i)),roles)end
    addSlot(focus,readOnlyRoles,true)
    function factory.browserParts()
        if binding.browser and key~='history' then return key,binding.browser[key] end
    end
    function factory.onBrowserRelease(callback)
        releaseBrowser=callback
    end
    local function createPart(parent,part,current,surface)
        assert(not stopped and not busy,'native '..surface..' tier is changing')
        for _,allowed in ipairs(current or {})do
            if part.name==allowed.name and part.role==allowed.role and part.templateIndex==allowed.templateIndex then
                local root=assert(instantiate(part.templateIndex,parent,part.name),surface..' material allocation rejected')
                assert(count(root)==allowed.nodes,surface..' material native readback differs')
                return root
            end
        end
        error(surface..' material belongs to a retired tier')
    end
    function factory.createBrowserPart(parent,part)
        local _,current=factory.browserParts()
        return createPart(parent,part,current,'browser')
    end
    function factory.readOnlyParts()
        return key,readOnly[key]
    end
    function factory.onReadOnlyRelease(callback)
        releaseReadOnly=callback
    end
    function factory.createReadOnlyPart(parent,part)
        return createPart(parent,part,readOnly[key],'read-only card')
    end
    function factory.abandon()
        stopped=true
        releaseBrowser,releaseReadOnly=nil,nil
        for _,slot in ipairs(slots)do Roots.unbind(slot.box,slot) end
    end
    function factory.stop()
        if busy then return false end
        stopped=true
        return true
    end
    function factory.release()
        if not stopped then return false end
        retirementFailed=not transaction(clearAll)
        return not retirementFailed
    end
    function factory.create(target)
        target=target or 'history'
        if not stopped or busy or retirementFailed or not tiers[target] then return false end
        for _,slot in ipairs(slots)do if slot.dirty then return false end end
        key=target
        -- Exercise actual candidate-local templates before acknowledging the
        -- tier. Other hand slots acquire materials only for a visible card.
        return transaction(ensure,slots[1])
    end
    function factory.readback(target)
        if busy or retirementFailed or key~=(target or 'history') then return false end
        if stopped and not slots[1].dirty and not transaction(ensure,slots[1]) then return false end
        if not slots[1].verified then return false end
        for _,slot in ipairs(slots)do
            if slot.dirty and not complete(slot,slot.focus and readOnly[key] or tiers[key]) then return false end
        end
        return true
    end
    function factory.resume()
        if busy then return false end
        stopped=false
        return true
    end
    if onOwned then onOwned(factory) end
    local ok,ready=pcall(function()
        for _,slot in ipairs(slots)do Roots.bind(slot.box,slot) end
        return factory.create(nil) and factory.readback(nil) and factory.resume()
    end)
    if not ok or not ready then
        if factory.stop() and factory.release() then
            factory.abandon()
            error('historical card material bootstrap failed')
        end
        -- Native destruction was refused. The entry already owns this object.
        -- Other callers can retry through the error object's factory as well.
        error(setmetatable({factory=factory},{__tostring=function()return 'historical card material cleanup pending' end}))
    end
    return factory
end
return M
