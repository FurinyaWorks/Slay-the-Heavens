local M = {}
-- The page owner decides whether a pointer may reach a covered surface.
function M.blocked(owner)
    return owner and owner.pointerBlocked and owner.pointerBlocked() or false
end

-- A trailing click can carry drag metadata even without a local Down.
function M.dragged(event, threshold)
    if not event then return false end
    if event.dragging then return true end
    if not event.GetPressUIPos or not event.GetUIPos then return false end
    local x, y = event:GetUIPos()
    local startX, startY = event:GetPressUIPos()
    if type(x) ~= 'number' or type(y) ~= 'number' or type(startX) ~= 'number' or type(startY) ~= 'number' then
        return false
    end
    return (x - startX)^2 + (y - startY)^2 >= threshold^2
end

-- Own one press for the current view generation. A foreign event cannot consume it.
function M.trackPress(owner,platform,threshold,available)
    local token
    local function current()
        return available() and token and token.generation==owner.generation
    end
    local function matching(event)
        return current() and token.touch==(event and event.touchId)
    end
    return {
        down=function(event)
            if not available() or M.blocked(platform) then return false end
            if current() and not token.released and not matching(event) then return false end
            token={generation=owner.generation,touch=event and event.touchId}
            return true
        end,
        up=function(event)
            if not matching(event) then return end
            if M.dragged(event,threshold) then token=nil
            else token.released=true end
        end,
        cancel=function(event)
            if not event or matching(event) then token=nil end
        end,
        hasNumberedPress=function(event)
            return event and event.touchId~=nil and current() and token.touch~=nil
        end,
        consume=function(event)
            if not matching(event) or not token.released or M.dragged(event,threshold) then return false end
            token=nil
            return true
        end,
    }
end

return M
