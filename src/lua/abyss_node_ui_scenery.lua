local Materials=require('abyss_title_material')
local M={}
local specs={
    {'AbyssNodeShopRoom','shopRoom'},
    {'AbyssNodeShopCloth','shopView','v25ShopCloth'},
    {'AbyssNodeNeowFigure','eventView','neowFigure'},
    {'AbyssNodeTreasureField','treasureView','v25TreasureField'},
    {'AbyssNodeTreasureClosed','treasureView','closed'},
    {'AbyssNodeTreasureOpen','treasureView','open'},
    {'AbyssNodeTreasurePaper','treasureView','v25RewardPaper'},
}
function M.new(root,port)
    local scenery,slots={},{}
    for _,spec in ipairs(specs)do
        local page=assert(root:GetChild(spec[2]))
        local host=spec[3] and assert(page:GetChild(spec[3])) or page
        local binding={groups={{path={'roomMaterial'},parts={assert(port.templates[spec[1]])}}}}
        slots[#slots+1]={page=page,host=host,owner=Materials.new(host,binding,port.instantiate,port.destroy)}
    end
    function scenery.sync(_)
        for _,slot in ipairs(slots)do
            slot.wanted=slot.page.visible and slot.host.visible
            if not slot.wanted then assert(slot.owner:release(),'room scenery retirement failed') end
        end
        for _,slot in ipairs(slots)do
            if slot.wanted and not slot.owner.published then
                slot.owner:request(true)
                for _=1,2 do slot.owner:step() end
                assert(slot.owner:ready())
            end
        end
    end
    function scenery.clear(_)
        for _,slot in ipairs(slots)do assert(slot.owner:release(),'room scenery retirement failed') end
    end
    return scenery
end
return M
