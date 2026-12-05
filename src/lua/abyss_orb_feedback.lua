-- Read-only presentation feedback for Defect / Ineffa orb lifecycle events.
-- Computes orb stage coordinates via OrbView.slotPosition and dispatches
-- elemental CombatVfx and CombatAudio without touching battle rules or RNG.
local OrbView = require('abyss_orb_view')
local M = {}

local ORB_EVENTS = {
    orb_channel = true,
    orb_effect = true,
    orb_dark_growth = true,
    orb_dark_impulse = true,
    orb_focus = true,
}

function M.isOrbEvent(kind)
    return ORB_EVENTS[kind] == true
end

local function slotCoords(ctx, slotIndex, totalSlots)
    local _, _, hx, hy = ctx.actor('player')
    if not hx or not hy then return nil, nil end
    local count = math.max(1, math.min(OrbView.MAX_SLOTS, totalSlots or 3))
    local idx = math.max(1, math.min(count, slotIndex or 1))
    local ox, oy = OrbView.slotPosition(idx, count)
    return hx + ox, hy + oy
end

local function isEvoke(kind, detail, orbs, prevCount)
    if kind == 'dark' then return true end
    if kind == 'plasma' then return (detail.amount or 0) >= 2 end
    local nowCount = orbs and orbs.balls and #orbs.balls or 0
    if prevCount and nowCount < prevCount then return true end
    local focus = orbs and orbs.focus or 0
    local threshold = kind == 'lightning' and math.max(0, 8 + focus) or math.max(0, 5 + focus)
    return (detail.amount or 0) >= threshold and threshold > 0
end

local function dispatchLightning(ctx, ox, oy, detail, evoked)
    local targets = {}
    if detail.target then
        targets[1] = detail.target
    elseif ctx.recentOrbTargets and #ctx.recentOrbTargets > 0 then
        for i = 1, math.min(3, #ctx.recentOrbTargets) do targets[i] = ctx.recentOrbTargets[i] end
    elseif ctx.lastDamageTarget then
        targets[1] = ctx.lastDamageTarget
    end
    for _, tid in ipairs(targets) do
        local _, _, tx, ty = ctx.actor(tid)
        if tx and ty then
            ctx.vfx:spawnBolt(ox, oy, tx, ty, 'lightning', evoked and 0.26 or 0.22)
            ctx.vfx:spawnImpact(tx, ty, 'lightning')
        end
    end
    if evoked then
        ctx.vfx:spawnOrbEvoke(ox, oy, 'lightning')
        ctx.sound('orb_lightning')
    else
        ctx.sound('orb_lightning_zap')
    end
end

local function dispatchDark(ctx, ox, oy, detail)
    local tid = detail.target or ctx.lastDamageTarget
    local _, _, tx, ty = tid and ctx.actor(tid) or nil
    if tx and ty then
        ctx.vfx:spawnBolt(ox, oy, tx, ty, 'dark', 0.26)
        ctx.vfx:spawnImpact(tx, ty, 'dark')
    end
    ctx.vfx:spawnOrbEvoke(ox, oy, 'dark')
    ctx.sound('orb_evoke')
    ctx.sound('orb_dark')
end

local function handleEffect(ctx, detail, orbs, prevCount)
    local kind = detail.orb or 'lightning'
    local slots = orbs and orbs.slots or 3
    local evoked = isEvoke(kind, detail, orbs, prevCount)
    local ox, oy = slotCoords(ctx, 1, slots)
    if not ox then return end
    if kind == 'lightning' then
        dispatchLightning(ctx, ox, oy, detail, evoked)
    elseif kind == 'frost' then
        ctx.vfx:spawnOrbPulse(ox, oy, 'frost')
        if evoked then
            ctx.vfx:spawnOrbEvoke(ox, oy, 'frost')
            ctx.sound('orb_evoke')
        else
            ctx.sound('orb_frost')
        end
    elseif kind == 'dark' then
        dispatchDark(ctx, ox, oy, detail)
    elseif kind == 'plasma' then
        ctx.vfx:spawnOrbPulse(ox, oy, 'plasma')
        if evoked then
            ctx.vfx:spawnOrbEvoke(ox, oy, 'plasma')
            ctx.sound('orb_evoke')
        else
            ctx.sound('orb_plasma')
        end
    end
end

local function handleDarkGrowth(ctx, detail, orbs)
    local balls = orbs and orbs.balls or {}
    local slots = orbs and orbs.slots or 3
    if detail.index then
        local ox, oy = slotCoords(ctx, detail.index, slots)
        if ox then ctx.vfx:spawnOrbPulse(ox, oy, 'dark') end
    else
        for i, b in ipairs(balls) do
            if b.kind == 'dark' then
                local ox, oy = slotCoords(ctx, i, slots)
                if ox then ctx.vfx:spawnOrbPulse(ox, oy, 'dark') end
            end
        end
    end
    ctx.sound('orb_dark')
end

function M.handle(ctx, entry, old)
    if not ctx or not ctx.vfx or not ctx.vfx.root then return false end
    local kind = entry.kind
    local d = type(entry.detail) == 'table' and entry.detail or {}
    local orbs = d.orbs or (entry.frame and entry.frame.orbs)
    local prevCount = ctx.lastOrbCount
    if kind == 'orb_channel' then
        local balls = orbs and orbs.balls or {}
        local ox, oy = slotCoords(ctx, math.max(1, #balls), orbs and orbs.slots or 3)
        if ox then ctx.vfx:spawnOrbChannel(ox, oy, d.orb or 'lightning') end
        ctx.sound('orb_channel_' .. (d.orb or 'lightning'))
    elseif kind == 'orb_effect' then
        handleEffect(ctx, d, orbs, prevCount)
    elseif kind == 'orb_dark_growth' or kind == 'orb_dark_impulse' then
        handleDarkGrowth(ctx, d, orbs)
    elseif kind == 'orb_focus' then
        local _, _, hx, hy = ctx.actor('player')
        local prevFocus = old and old.orbs and old.orbs.focus or 0
        if hx then ctx.vfx:spawnOrbFocus(hx, hy + 96, (d.amount or 0) >= prevFocus) end
        ctx.sound('orb_focus')
    end
    if orbs and orbs.balls then ctx.lastOrbCount = #orbs.balls end
    ctx.recentOrbTargets = nil
    return true
end

return M
