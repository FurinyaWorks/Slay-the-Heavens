-- Priority-sorted combat hook event bus.
-- Breaks cross-module coupling between combat, actor, relics, powers, and enemy AI.

local EventBus = {}
EventBus.__index = EventBus

function EventBus.new()
    return setmetatable({
        _listeners = {},
        _nextSeq = 1,
    }, EventBus)
end

-- Register a handler for eventName.
-- opts: { priority = number (default 0, lower runs first), owner = any, once = boolean }
-- Returns a numeric token that can be passed to bus:off(eventName, token).
function EventBus:on(eventName, handler, opts)
    assert(type(eventName) == "string" and #eventName > 0, "eventName must be a non-empty string")
    assert(type(handler) == "function", "handler must be a function")
    opts = opts or {}
    local list = self._listeners[eventName]
    if not list then
        list = {}
        self._listeners[eventName] = list
    end
    local seq = self._nextSeq
    self._nextSeq = seq + 1
    local entry = {
        token = seq,
        priority = opts.priority or 0,
        seq = seq,
        handler = handler,
        owner = opts.owner,
        once = opts.once == true,
        active = true,
    }
    -- Insert keeping ascending priority, then ascending registration seq (stable).
    local pos = #list + 1
    for i = 1, #list do
        local cur = list[i]
        if entry.priority < cur.priority or (entry.priority == cur.priority and entry.seq < cur.seq) then
            pos = i
            break
        end
    end
    table.insert(list, pos, entry)
    return entry.token
end

-- Unregister by numeric token or handler function reference.
function EventBus:off(eventName, tokenOrHandler)
    local list = self._listeners[eventName]
    if not list then
        return false
    end
    local removed = false
    for i = #list, 1, -1 do
        local entry = list[i]
        if entry.token == tokenOrHandler or entry.handler == tokenOrHandler then
            entry.active = false
            table.remove(list, i)
            removed = true
        end
    end
    if #list == 0 then
        self._listeners[eventName] = nil
    end
    return removed
end

-- Unregister all listeners associated with an owner tag across all events.
function EventBus:offByOwner(owner)
    if owner == nil then
        return 0
    end
    local count = 0
    for eventName, list in pairs(self._listeners) do
        for i = #list, 1, -1 do
            if list[i].owner == owner then
                list[i].active = false
                table.remove(list, i)
                count = count + 1
            end
        end
        if #list == 0 then
            self._listeners[eventName] = nil
        end
    end
    return count
end

-- Emit an event to all registered listeners in priority order.
-- Listeners may mutate payload (e.g. damage/heal modifiers) or return a value;
-- returns the payload table (or last non-nil return if payload is nil).
function EventBus:emit(eventName, payload)
    local list = self._listeners[eventName]
    if not list or #list == 0 then
        return payload
    end
    -- Snapshot listener list so handlers can safely subscribe/unsubscribe during emit.
    local snapshot = {}
    for i = 1, #list do
        snapshot[i] = list[i]
    end
    local lastResult
    for i = 1, #snapshot do
        local entry = snapshot[i]
        if entry.active then
            if entry.once then
                self:off(eventName, entry.token)
            end
            local res = entry.handler(payload)
            if res ~= nil then
                lastResult = res
            end
            if type(payload) == "table" and payload.cancelled then
                break
            end
        end
    end
    if payload ~= nil then
        return payload
    end
    return lastResult
end

-- Clear listeners for a specific event, or all events if eventName is nil.
function EventBus:clear(eventName)
    if eventName ~= nil then
        local list = self._listeners[eventName]
        if list then
            for i = 1, #list do
                list[i].active = false
            end
            self._listeners[eventName] = nil
        end
    else
        for _, list in pairs(self._listeners) do
            for i = 1, #list do
                list[i].active = false
            end
        end
        self._listeners = {}
    end
end

function EventBus:listenerCount(eventName)
    if eventName ~= nil then
        local list = self._listeners[eventName]
        return list and #list or 0
    end
    local total = 0
    for _, list in pairs(self._listeners) do
        total = total + #list
    end
    return total
end

return EventBus
