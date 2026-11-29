-- Read visible copy from the actual compact native controls.
local Theme = require('abyss_theme')
local function visibleBoxes(panel)
    local info=panel:GetChild('statusInfo')
    local tips=info:GetChild('powerTips')
    if not info.visible or not tips.visible then return {} end
    local boxes={}
    if tips:GetChild('tip1') then
        for i=1,Theme.layout.powerTips.rows do
            local tip=assert(tips:GetChild('tip'..i))
            if tip.visible then boxes[#boxes+1]=tip end
        end
    else
        local children=tips:GetChildren()
        assert(#children<=Theme.layout.powerTips.rows,'native power-tip capacity changed')
        for _,tip in ipairs(children)do
            assert(tip.name=='AbyssBattlePowerTip' and tip:GetChild('copy'),'unexpected native power-tip material')
            if tip.visible then boxes[#boxes+1]=tip end
        end
    end
    return boxes
end
local function read(panel)
    local info=panel:GetChild('statusInfo')
    local tips=info:GetChild('powerTips')
    assert(info.visible and tips.visible and not info:GetChild('plate').visible,'expected compact reader')
    local rows={}
    for _,tip in ipairs(visibleBoxes(panel))do rows[#rows+1]=tip:GetChild('copy').text end
    return table.concat(rows,'\n'),rows
end
return read,visibleBoxes
