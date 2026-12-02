-- Public bounded release profiles restrict the admitted roster.
-- Explicit full-source hosts retain every development/future role and content pool.
local M={}
local rosters={
    ['competition-two-act']={ironclad='ironclad'},
    ['release-three-act']={ironclad='ironclad',defect='defect'},
}
function M.allows(profile,id)
    local roster=rosters[profile]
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
    local roster=options and rosters[options.campaignProfile]
    return not roster or declaredCharacter(data,options,roster)~=false
end

function M.defaultCharacter(data,profile)
    local roster=rosters[profile]
    if roster and declaredCharacter(data,{},roster)==nil then
        return roster.ironclad -- No identity markers means the production Geo loadout.
    end
end
return M
