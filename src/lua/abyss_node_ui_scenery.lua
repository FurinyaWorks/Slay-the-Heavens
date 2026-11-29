-- The semantic hosts retain room visibility and motion. Their exclusive paint
-- mounts use the same checked native allocation and retirement as the title.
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
        local group={path={'roomMaterial'},parts={assert(port.templates[spec[1]])}}
        local owner=Materials.new(host,{groups={group}},port.instantiate,port.destroy)
        slots[#slots+1]={page=page,host=host,owner=owner}
    end
    function scenery.sync(_)
        -- Retire the departing room before preparing the incoming art. Record
        -- native roots individually even when several hosts are simultaneously shown.
        for _,slot in ipairs(slots)do
            slot.wanted=slot.page.visible and slot.host.visible
            if not slot.wanted and (slot.owner.wanted or slot.owner.dirty) then
                assert(slot.owner:release(),'room scenery retirement failed')
            end
        end
        for _,slot in ipairs(slots)do
            if slot.wanted and not slot.owner.published then
                slot.owner:request(true)
                slot.owner:step()
                slot.owner:step()
                local ready,reason=slot.owner:ready()
                assert(ready,reason or 'room scenery publication failed')
            end
        end
    end
    function scenery.clear(_)
        for _,slot in ipairs(slots)do
            assert(slot.owner:release(),'room scenery retirement failed')
        end
    end
    return scenery
end
return M
