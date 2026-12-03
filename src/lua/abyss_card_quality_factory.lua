local Roots=require('abyss_card_quality_roots')
local CardGlow=require('abyss_battle_card_glow')
local CardSkin=require('abyss_card_skin')
local CardDisplay=require('abyss_card_display')
local M={}
local roles={'stsReferenceBack','stsReferenceChrome','nativePlayableRim'}
local readOnlyRoles={roles[1],roles[2]}
local function check(slot,role)
    local root=slot.roots[role]
    local children=slot.mounts[role]:GetChildren()
    return root and root.alive~=false and #children==1 and Roots.same(root,children[1]) and #root:GetChildren()>0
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
function M.new(stage,instantiate,destroy,binding,onOwned,initialTier)
    binding=binding or require('abyss_card_quality_binding')
    local tiers=binding.tiers
    if binding.enabled==false or not tiers then return end
    assert(type(instantiate)=='function' and type(destroy)=='function','native card quality ports unavailable')
    local battle=stage:GetChild('battlePanel')
    local focus=stage:GetChild('deckPanel'):GetChild('cardFocus'):GetChild('face')
    local factory,slots={},{}
    local readOnly={}
    for tier,parts in pairs(tiers)do readOnly[tier]={parts[1],parts[2]}end
    local defaultTier=(initialTier and tiers[initialTier] and initialTier)
        or (tiers.A and 'A') or (tiers.B and 'B') or (tiers.C and 'C') or 'history'
    local retirementFailed,abandoned,bound
    local key,stopped,busy=defaultTier,true,false
    local function bindSlots()
        if bound then return end
        for _,slot in ipairs(slots)do Roots.bind(slot.box,slot) end
        bound=true
    end
    local function unbindSlots()
        if not bound then return end
        for _,slot in ipairs(slots)do
            CardGlow.abandon(slot.box)
            CardSkin.resetReference(slot.box)
            CardDisplay.resetReference(slot.box)
            Roots.unbind(slot.box,slot)
        end
        bound=false
    end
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
    function factory.abandon()
        stopped,abandoned=true,true
        unbindSlots()
        slots={}
        instantiate,destroy=nil,nil
    end
    function factory.probe(target)
        if abandoned or not stopped or busy or retirementFailed or not tiers[target] then return false end
        local probeSlot
        for i=10,2,-1 do
            if not slots[i].dirty then probeSlot=slots[i];break end
        end
        if not probeSlot and not slots[11].dirty then probeSlot=slots[11] end
        if not probeSlot then return true end
        local parts=probeSlot.focus and readOnly[target] or tiers[target]
        local ok=transaction(function()
            local attached=attach(probeSlot,parts,instantiate) and complete(probeSlot,parts)
            local cleaned=release(probeSlot,destroy)
            if not cleaned then retirementFailed=true end
            return attached and cleaned
        end)
        return ok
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
        target=target or defaultTier
        if abandoned or not stopped or busy or retirementFailed or not tiers[target] then return false end
        for _,slot in ipairs(slots)do if slot.dirty then return false end end
        key=target
        -- Exercise actual candidate-local templates before acknowledging the
        -- tier. Other hand slots acquire materials only for a visible card.
        return transaction(ensure,slots[1])
    end
    function factory.readback(target)
        if abandoned or busy or retirementFailed or key~=(target or defaultTier) then return false end
        if stopped and not slots[1].dirty and not transaction(ensure,slots[1]) then return false end
        if not slots[1].verified then return false end
        for _,slot in ipairs(slots)do
            if slot.dirty and not complete(slot,slot.focus and readOnly[key] or tiers[key]) then return false end
        end
        return true
    end
    function factory.resume()
        if abandoned or busy then return false end
        bindSlots()
        stopped=false
        return true
    end
    function factory.currentTier()
        if abandoned or stopped or retirementFailed or not slots[1] or not slots[1].verified then return nil end
        return key
    end
    function factory.browserParts()
        if not stopped and binding.browser and binding.browser[key] then return binding.browser[key],key end
    end
    function factory.createBrowserPart(parent,part)
        if not stopped then return instantiate(part.templateIndex,parent,part.name) end
    end
    function factory.nodeCardMaterials(onRelease)
        return require('abyss_node_ui_materials').new({
            readOnlyParts=function()
                if not stopped then return key,readOnly[key] end
            end,
            createReadOnlyPart=factory.createBrowserPart,
            destroy=destroy,
        },onRelease)
    end
    if onOwned then onOwned(factory) end
    local ok,ready=pcall(function()
        bindSlots()
        return factory.create(defaultTier) and factory.readback(defaultTier) and factory.resume()
    end)
    if not ok or not ready then
        if factory.stop() and factory.release() then
            factory.abandon()
            error('card material bootstrap failed')
        end
        -- Native destruction was refused. The entry already owns this object.
        -- Other callers can retry through the error object's factory as well.
        error(setmetatable({factory=factory},{__tostring=function()return 'card material cleanup pending' end}))
    end
    return factory
end
return M
