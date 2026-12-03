local Materials=require('abyss_title_material')
local M={}
local specs={
    {'AbyssNodeShopRoom','shopRoom'},{'AbyssNodeShopCloth','shopView','v25ShopCloth'},
    {'AbyssNodeCampScene','campView','v25CampScene'},
    {'AbyssNodeNeowFigure','eventView','neowFigure'},{'AbyssNodeTreasureField','treasureView','v25TreasureField'},
    {'AbyssNodeTreasureClosed','treasureView','closed'},{'AbyssNodeTreasureOpen','treasureView','open'},
    {'AbyssNodeTreasurePaper','treasureView','v25RewardPaper'},
}
function M.new(root,port)
    if not port or not port.templates then return {sync=function()end,clear=function()end} end
    local scenery,slots={},{}
    for _,spec in ipairs(specs)do
        local tpl=port.templates[spec[1]]
        if tpl then
            local page=assert(root:GetChild(spec[2]));local host=spec[3] and assert(page:GetChild(spec[3])) or page
            slots[#slots+1]={page=page,host=host,owner=Materials.new(host,{groups={{path={'roomMaterial'},parts={tpl}}}},port.instantiate,port.destroy)}
        end
    end
    function scenery.sync(_)
        for _,slot in ipairs(slots)do
            slot.wanted=slot.page.visible and slot.host.visible
            if not slot.wanted then assert(slot.owner:release(),'room scenery retirement failed') end
        end
        for _,slot in ipairs(slots)do
            if slot.wanted and not slot.owner.published then
                slot.owner:request(true);for _=1,2 do slot.owner:step() end;assert(slot.owner:ready())
            end
        end
    end
    function scenery.clear(_,bestEffort)
        for _,slot in ipairs(slots)do
            if bestEffort then pcall(slot.owner.release,slot.owner)
            else assert(slot.owner:release(),'room scenery retirement failed') end
        end
    end
    return scenery
end
return M
