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

local function bindLayers(panel,sizes)
    local byName, groups = {}, {}
    for _,child in ipairs(panel:GetChildren()) do byName[child.name] = child end
    for index,capacity in ipairs(sizes) do
        local group = assert(byName['mapGroup' .. index], 'missing map edge layer')
        local host = assert(group:GetChild('edgePool'), 'missing map edge host')
        groups[index] = {host=host, capacity=capacity, used=0, controls={}}
    end
    return groups
end

function M.new(panel, binding, instantiate, destroy)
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
        local ok, result = pcall(bindLayers,panel,binding.groupSizes)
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
        error('map edge slot exceeds authored capacity')
    end

    local function create(self,group,active)
        materialized, busy = true, true
        local ok, control = pcall(function()
            local root = instantiate(binding.templateIndex,group.host)
            if abandoned then return end
            assert(root, 'map edge allocation failed')
            group.controls[group.used] = root
            assert(root.alive ~= false, 'map edge allocation returned a dead handle')
            assert(Mount.contains(group.host:GetChildren(),root), 'map edge attachment failed')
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
        assert(group.used <= group.capacity, 'map edge layer capacity exceeded')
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

return M
