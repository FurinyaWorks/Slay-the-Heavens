local Mount = require('abyss_material_mount')
local M = {}

local function liveness(control) return control.alive end
local function dead(control)
    local ok, alive = pcall(liveness,control)
    return ok and alive == false
end
local function remember(roots,control)
    if dead(control) then return end
    local ok,key = pcall(Mount.key,control)
    local token = ok and key or control
    roots[token] = roots[token] or control
end
local function hideAndRead(host)
    if host.visible then host:SetVisible(false) end
    return host:GetChildren()
end

local function bindLayers(panel,binding)
    local byName, groups = {}, {}
    for _,child in ipairs(panel:GetChildren()) do byName[child.name] = child end
    local first = binding.firstGroup or 1
    for index,capacity in ipairs(binding.groupSizes) do
        local group = assert(byName['mapGroup' .. (first+index-1)], 'missing map draw layer')
        local host = assert(group:GetChild(binding.hostName or 'edgePool'), 'missing map draw host')
        groups[index] = {host=host, capacity=capacity, used=0, controls={}}
    end
    return groups
end

local function newPool(panel, binding, instantiate, destroy)
    local groups
    local pool = {}
    local materialized, retiring, busy = false, false, false
    local projected, abandoned, retryElapsed = false, false, 0

    local function retireGroup(group)
        local live = {}
        for _,control in ipairs(group.controls) do remember(live,control) end
        local readable, attached = true, {}
        if not dead(group.host) then readable, attached = pcall(hideAndRead,group.host) end
        if readable then
            for _,control in ipairs(attached) do remember(live,control) end
        end
        local unconfirmed = {}
        for _,control in pairs(live) do
            pcall(destroy,control)
            if not dead(control) then unconfirmed[#unconfirmed+1] = control end
        end
        -- A destroy call may detach first and then fail or stop exposing alive.
        -- Hold detached handles until the engine explicitly confirms death.
        group.controls = unconfirmed
        return readable and #unconfirmed == 0
    end
    function pool:release()
        projected = false
        if not materialized then return true end
        retiring = true
        if busy then return false end
        busy = true
        local clean = true
        for _,group in ipairs(groups) do
            local ok, retired = pcall(retireGroup,group)
            clean = ok and retired and clean
            group.used = 0
        end
        busy, materialized, retiring = false, not clean, not clean
        return clean
    end
    function pool:service(dt)
        if not retiring or busy then return false end
        retryElapsed = retryElapsed + dt
        if retryElapsed < .25 then return false end
        retryElapsed = 0
        return self:release()
    end

    local function bind()
        busy = true
        local ok, result = pcall(bindLayers,panel,binding)
        busy = false
        if abandoned then return false end
        if not ok then error(result,0) end
        groups = result
        return true
    end
    function pool:begin()
        if abandoned or busy or retiring then return false end
        if not groups and not bind() then return false end
        projected = false
        for _,group in ipairs(groups) do group.used = 0 end
        return true
    end

    local function sourceGroup(slot)
        for _,group in ipairs(groups) do
            if slot <= group.capacity then return group end
            slot = slot - group.capacity
        end
        error('map draw slot exceeds authored capacity')
    end

    local function create(self,group,active)
        materialized, busy = true, true
        local ok, control = pcall(function()
            local root = instantiate(binding.templateIndex,group.host)
            if abandoned then return end
            assert(root, 'map draw allocation failed')
            group.controls[group.used] = root
            assert(root.alive ~= false, 'map draw allocation returned a dead handle')
            assert(Mount.contains(group.host:GetChildren(),root), 'map draw attachment failed')
            return root
        end)
        busy = false
        if abandoned then return nil end
        if not ok then
            self:release()
            error(control,0)
        end
        if retiring or not active() then
            if retiring then self:release() end
            return nil
        end
        return control
    end

    function pool:lease(slot, active)
        if busy or retiring or not active() then return nil end
        local group = sourceGroup(slot)
        group.used = group.used + 1
        assert(group.used <= group.capacity, 'map draw layer capacity exceeded')
        local control = group.controls[group.used]
        if control and control.alive ~= false then return control end
        return create(self,group,active)
    end

    function pool:finish(active)
        for _,group in ipairs(groups) do
            for i=group.used+1,#group.controls do
                if not active() then return false end
                local control = group.controls[i]
                if control.alive ~= false and control.visible then control:SetVisible(false) end
            end
            if not active() then return false end
            if not group.host.visible then group.host:SetVisible(true) end
        end
        projected = active()
        return projected
    end

    function pool:ready()
        return projected and not retiring
    end

    function pool:abandon()
        abandoned, projected, materialized, retiring = true, false, false, false
        groups = {}
    end

    return pool
end

local function roomInput(pool)
    local begin, lease, finish = pool.begin, pool.lease, pool.finish
    local release, abandon = pool.release, pool.abandon
    local bound = setmetatable({},{__mode='k'})
    local previous,pending,published = {},{},{}
    local function unbind(box,active)
        local entry = bound[box]
        if not entry then return true end
        for event,callback in pairs(entry.listeners) do
            assert(entry.hit:RemoveCursorEventListener(event,callback)~=false,'map room listener retirement refused')
            entry.listeners[event]=nil
            if not active() then return false end
        end
        return true
    end
    local function bind(box,entry,install,active)
        install(box,entry,function(event,callback)
            if not active() then return end
            local function currentLease(pointerEvent)
                if published[box]~=entry or not pool.owns(entry) then return false,'stale_room_lease' end
                return callback(pointerEvent)
            end
            entry.listeners[event]=currentLease
            assert(entry.hit:AddCursorEventListener(event,currentLease)~=false,'map room listener attachment refused')
        end)
    end
    function pool:begin()
        if not begin(self) then return false end
        previous,published,pending=published,{},{}
        return true
    end
    function pool:lease(slot,active,nodeId,owner,install)
        local box=lease(self,slot,active)
        if not box or not active() then return end
        local entry=previous[box]
        if not entry or entry.index~=slot or entry.nodeId~=nodeId or entry.owner~=owner then
            if not unbind(box,active) then return end
            entry={index=slot,nodeId=nodeId,owner=owner,hit=assert(box:GetChild('hit')),listeners={}}
            if not active() then return end
            bound[box]=entry
            bind(box,entry,install,active)
        end
        if not active() then return end
        pending[box]=entry
        return box
    end
    function pool:finish(active)
        if not finish(self,active) then return false end
        previous,published,pending={},pending,{}
        return true
    end
    function pool:release()
        previous,published,pending={},{},{}
        return release(self)
    end
    function pool:abandon()
        previous,pending,published,bound={},{},{},{}
        abandon(self)
    end
    return pool
end

function M.new(panel, binding, instantiate, destroy)
    local routes = newPool(panel,binding,instantiate,destroy)
    if not binding.room then return routes end
    local rooms = roomInput(newPool(panel,binding.room,instantiate,destroy))
    local map = {rooms=rooms}
    function map:begin() return routes:begin() and rooms:begin() end
    function map:lease(slot,active) return routes:lease(slot,active) end
    function map:finish(active) return routes:finish(active) end
    function map:ready() return routes:ready() and rooms:ready() end
    function map:release()
        local routesReleased = routes:release()
        return rooms:release() and routesReleased
    end
    function map:service(dt)
        local routesReleased = routes:service(dt)
        return rooms:service(dt) or routesReleased
    end
    function map:abandon()
        routes:abandon()
        rooms:abandon()
    end
    return map
end

return M
