-- Public bounded release profiles restrict the admitted roster.
-- Explicit full-source hosts retain every development/future role and content pool.
local M={}
local singleRoster={ironclad='ironclad'}
local dualRoster={ironclad='ironclad',defect='defect'}
local function ineffaEnabled(options)
    return options==true or type(options)=='table' and options.ineffaCharacter==true
end
local function rosterFor(profile,options)
    if profile=='competition-two-act' then return singleRoster end
    if profile=='release-three-act' then
        return ineffaEnabled(options) and dualRoster or singleRoster
    end
    return nil
end
function M.allows(profile,id,options)
    local roster=rosterFor(profile,options)
    return not roster or id==nil or roster[id]~=nil
end
local function declaredCharacter(data,options,roster)
    local identity
    -- runCardCharacter describes the assembled source catalogue, not an active
    -- prepared role. A raw shared catalogue remains a legal Geo input.
    for _,field in ipairs({{options,'character'},{data,'experimentalCharacter'},{data,'characterId'},
        {data,'originalV4Role'}})do
        local id=field[1][field[2]]
        if id~=nil then
            local canonical=roster[id]
            if not canonical or identity and identity~=canonical then return false end
            identity=canonical
        end
    end
    return identity
end

function M.accepts(data,options)
    local roster=options and rosterFor(options.campaignProfile,options)
    return not roster or declaredCharacter(data,options,roster)~=false
end

function M.defaultCharacter(data,profile,options)
    local roster=rosterFor(profile,options)
    if roster and declaredCharacter(data,{},roster)==nil then
        return roster.ironclad -- No identity markers means the production Geo loadout.
    end
end
return M
