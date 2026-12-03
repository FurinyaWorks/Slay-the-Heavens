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
function M.accepts(data,options)
    local roster=options and rosterFor(options.campaignProfile,options)
    if not roster then return true end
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
    return true -- no identity markers means the unchanged production Geo loadout
end
return M
