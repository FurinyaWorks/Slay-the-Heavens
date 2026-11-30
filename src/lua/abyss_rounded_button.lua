local M = {}

local function current(owns,control)
    return not owns or owns() and control.alive~=false
end
local function paintLayer(chrome,name,ink,owns)
    if not current(owns,chrome) then return end
    local layer=chrome:GetChild(name)
    if not current(owns,layer) then return end
    local parts=layer:GetChildren()
    if not current(owns,layer) then return end
    for _,part in ipairs(parts)do
        if not current(owns,part) then return end
        part.imageColor=ink
    end
end

function M.paint(chrome, palette, color, owns)
    if not color then return end
    for index, name in ipairs({'rim', 'cloth'}) do
        if not current(owns,chrome) then return end
        local token = palette[index]
        local ink = color(token.r, token.g, token.b, token.a)
        paintLayer(chrome,name,ink,owns)
    end
end

return M
