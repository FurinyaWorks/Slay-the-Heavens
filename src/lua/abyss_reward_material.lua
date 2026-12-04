local Batches=require('abyss_title_material')
local M={}
local states={'normal','hover','pressed','disabled'}
local names={'goldReward','stolenGold','claimPotion','cardReward','relicReward1','relicReward2','emeraldKeyReward'}
local exclusive={stolenGold='emeraldKeyReward',emeraldKeyReward='stolenGold'}

local function rowPath(name)
    if name=='relicReward1' or name=='relicReward2' or name=='emeraldKeyReward' then
        return {'battlePanel','potionHelp',name}
    end
    return {'battlePanel',name}
end
local function row(stage,name,bag,faces,instantiate,destroy)
    local groups={}
    local path=rowPath(name)
    local function add(state,host,part)
        if not part then return end
        local mount={table.unpack(path)}
        mount[#mount+1],mount[#mount+2]=state,host
        groups[#groups+1]={path=mount,parts={part}}
    end
    for _,state in ipairs(states)do
        add(state,'rewardIcon',bag)
        add(state,'stsRewardFace',faces and faces[state])
    end
    if #groups==0 then return end
    return {lease=Batches.new(stage,{groups=groups},instantiate,destroy),steps=#groups/2,wanted=false}
end

local function updateRow(row,other)
    local lease=row.lease
    -- Only non-elite thieves return stolen gold and only a marked elite can
    -- offer Emerald. An old, detached native root still holds that budget.
    if row.wanted and other and (other.wanted or other.lease.dirty) then return false end
    if row.wanted and not lease.wanted and lease.dirty and not lease:release() then return false end
    lease:request(row.wanted)
    if not row.wanted then return true end
    for _=1,row.steps do lease:step() end
    return lease:ready()
end

function M.new(stage,part,instantiate,destroy,relicShapes,faces)
    if not part then return end
    local owners={}
    for _,name in ipairs(names)do
        local bag=(name=='goldReward' or name=='stolenGold') and part or nil
        owners[name]=row(stage,name,bag,faces,instantiate,destroy)
    end
    local page,elapsed,dead=false,0,false
    local material={faceLeases=faces~=nil}
    function material.setPage(_,value)
        page=value
        if page or dead then return end
        if relicShapes then for i=1,2 do relicShapes:setRegion('relicReward'..i,false)end end
        for _,owner in pairs(owners)do owner.wanted=false;updateRow(owner) end
    end
    function material.setRow(_,name,show)
        if dead then return false end
        if relicShapes and (name=='relicReward1' or name=='relicReward2')then relicShapes:setRegion(name,page and show)end
        local owner=owners[name]
        if not owner then return true end
        owner.wanted=page and show
        return updateRow(owner,owners[exclusive[name]])
    end
    function material.ready(_)
        for name,owner in pairs(owners)do
            if owner.wanted or not material.faceLeases then
                if owner.wanted and not owner.lease.wanted then return false,nil,name..':retiring' end
                local ok,why,cursor=owner.lease:ready()
                if not ok then return false,why,name..':'..cursor end
            end
        end
        return true
    end
    function material.service(_,dt)
        if dead then return false end
        elapsed=elapsed+dt
        if elapsed<.25 then return false end
        elapsed=0
        local changed=false
        for name,owner in pairs(owners)do
            if dead then return false end
            local lease=owner.lease
            if owner.wanted and not lease.published and not (lease.wanted and lease.error) then
                changed=updateRow(owner,owners[exclusive[name]]) or changed
            elseif not owner.wanted and lease.dirty then
                lease:release()
            end
        end
        return not dead and changed
    end
    function material.release(_)
        if dead then return true end
        page=false
        if relicShapes then for i=1,2 do relicShapes:setRegion('relicReward'..i,false)end end
        local clean=true
        for _,owner in pairs(owners)do
            owner.wanted=false
            clean=owner.lease:release() and clean
        end
        return clean
    end
    function material.abandon(_)
        dead=true
        for _,owner in pairs(owners)do owner.lease:abandon() end
        owners={}
    end
    function material.abandoned() return dead end
    return material
end
return M
