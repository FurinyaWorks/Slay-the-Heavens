-- Permanent slot handles keep their original draw order and input identity.
local M={}
local slots=setmetatable({},{__mode='k'})
-- GetChild can return a fresh userdata wrapper for the same live native.
local nativeSlots=setmetatable({},{__mode='v'})
local function owner(box)
    return slots[box] or nativeSlots[box.id]
end
function M.managed(box) return owner(box)~=nil end
function M.cacheKey(box)
    local slot=owner(box)
    return slot and slot.box or box,slot~=nil
end
function M.same(a,b) return a==b or a and b and a.id~=nil and a.id==b.id end
function M.bind(box,slot)
    slots[box]=slot
    slot.nativeId=box.id
    if slot.nativeId~=nil then nativeSlots[slot.nativeId]=slot end
end
function M.unbind(box,slot)
    slots[box]=nil
    if slot.nativeId~=nil and nativeSlots[slot.nativeId]==slot then nativeSlots[slot.nativeId]=nil end
end
function M.get(box,name)
    local slot=owner(box)
    return slot and slot.roots[name] or box:GetChild(name)
end
function M.ensure(box)
    local slot=owner(box)
    if slot then assert(slot.ensure(),'card quality material creation failed') end
end
function M.release(box)
    local slot=owner(box)
    return not slot or slot.release()
end
function M.prepareFocus(box)
    local slot=box and owner(box)
    if not slot or not slot.focus then return true end
    local existing=slot.verified
    return slot.ensure(),not existing
end
function M.releaseFocus(box)
    local slot=box and owner(box)
    return not slot or not slot.focus or slot.release()
end
return M
