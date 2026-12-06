-- Ineffa (Defect) Orb Engine: Lightning, Frost, Dark, Plasma.
-- Exact parity with baseline abyss_orbs.lua (Focus scaling, Lock-On, Electrodynamics,
-- Gold-Plated Cables, Loop, Dualcast, Impulse, Dark passive growth & lowest-HP targeting).

local Rng = require("domain.rng")
local Actor = require("domain.actor")

local Orbs = {}

local floor = math.floor
local max = math.max
local min = math.min

Orbs.MAX_SLOTS = 10
Orbs.KINDS = { lightning = true, frost = true, dark = true, plasma = true }
Orbs.ORDERED_KINDS = { "lightning", "frost", "dark", "plasma" }

local function hasRelic(ctx, relicId)
    if not ctx then
        return false
    end
    if ctx.hasRelic then
        return ctx:hasRelic(relicId)
    end
    for _, r in ipairs(ctx.relics or {}) do
        local id = type(r) == "table" and r.id or r
        if id == relicId then
            return true
        end
    end
    return false
end

local function emitFeedback(ctx, kind, detail)
    if ctx and ctx.emit then
        ctx:emit(kind, detail)
    end
end

local function livingEnemies(ctx)
    local out = {}
    for _, enemy in ipairs(ctx.enemies or {}) do
        if Actor.isActive(enemy) then
            out[#out + 1] = enemy
        end
    end
    return out
end

local function combatRunning(ctx)
    if not ctx or not Actor.isActive(ctx.player) then
        return false
    end
    for _, enemy in ipairs(ctx.enemies or {}) do
        if Actor.isPresent(enemy) then
            return true
        end
    end
    return false
end

function Orbs.init(state, slots)
    slots = slots or 0
    assert(type(slots) == "number" and slots % 1 == 0 and slots >= 0 and slots <= Orbs.MAX_SLOTS, "invalid orb slots")
    state.orbs = {
        slots = slots,
        balls = {},
        channeledHistory = {},
        channeledCounts = { lightning = 0, frost = 0, dark = 0, plasma = 0 },
    }
    return state.orbs
end

function Orbs.ensure(state)
    if not state.orbs then
        return Orbs.init(state, 0)
    end
    return state.orbs
end

function Orbs.getFocus(state)
    return Actor.getStatus(state.player, "focus")
end

function Orbs.passiveAmount(state, orb)
    if orb.kind == "plasma" then
        return 1
    end
    local base = orb.kind == "lightning" and 3 or (orb.kind == "frost" and 2 or 6)
    return max(0, base + Orbs.getFocus(state))
end

function Orbs.evokeAmount(state, orb)
    if orb.kind == "plasma" then
        return 2
    end
    if orb.kind == "dark" then
        return orb.stored or 6
    end
    local base = orb.kind == "lightning" and 8 or 5
    return max(0, base + Orbs.getFocus(state))
end

-- Lock-On increases Lightning/Dark orb damage by 50% (floored).
function Orbs.orbDamage(target, amount)
    if target and Actor.getStatus(target, "lock_on") > 0 then
        return floor(amount * 1.5)
    end
    return amount
end

local function lowestHpEnemy(ctx)
    local chosen = nil
    for _, enemy in ipairs(livingEnemies(ctx)) do
        if not chosen or enemy.hp < chosen.hp then
            chosen = enemy
        end
    end
    return chosen
end

local function buildOrbAction(ctx, orb, isEvoke)
    local amt = isEvoke and Orbs.evokeAmount(ctx, orb) or Orbs.passiveAmount(ctx, orb)
    local act = {
        kind = orb.kind,
        amount = amt,
        isEvoke = isEvoke == true,
    }
    if orb.kind == "lightning" then
        act.hitAll = Actor.getStatus(ctx.player, "electrodynamics") > 0
    elseif orb.kind == "dark" then
        -- Dark locks onto lowest-HP enemy when its evoke action is constructed.
        act.target = lowestHpEnemy(ctx)
    end
    return act
end

local function resolveOrbAction(ctx, act)
    if not act or not Actor.isActive(ctx.player) then
        return false
    end
    if act.kind ~= "frost" and not combatRunning(ctx) then
        return false
    end
    local discharge = (ctx._eventSeq or 0) + 1
    if act.kind == "frost" then
        Actor.gainBlock(ctx, ctx.player, act.amount, true)
    elseif act.kind == "plasma" then
        ctx.energy = (ctx.energy or 0) + act.amount
        emitFeedback(ctx, "energy", { amount = act.amount, source = "plasma" })
    elseif act.kind == "lightning" then
        local enemies = livingEnemies(ctx)
        if act.hitAll then
            for _, enemy in ipairs(enemies) do
                if Actor.isActive(enemy) then
                    Actor.dealDamage(ctx, ctx.player, enemy, Orbs.orbDamage(enemy, act.amount), true, { reason = "lightning_orb", orbMode = act.isEvoke and "evoke" or "passive", orbGroup = discharge, hitAll = act.hitAll })
                end
            end
        elseif #enemies > 0 then
            local rng = ctx.cardRandomRng or ctx.rng
            local idx = rng and (Rng.randomInt(rng, #enemies - 1) + 1) or 1
            local target = enemies[idx]
            if Actor.isActive(target) then
                Actor.dealDamage(ctx, ctx.player, target, Orbs.orbDamage(target, act.amount), true, { reason = "lightning_orb", orbMode = act.isEvoke and "evoke" or "passive", orbGroup = discharge, hitAll = act.hitAll })
                act.target = target
            end
        end
    elseif act.kind == "dark" then
        local target = act.target
        if not Actor.isActive(target) then
            target = lowestHpEnemy(ctx)
        end
        if Actor.isActive(target) then
            Actor.dealDamage(ctx, ctx.player, target, Orbs.orbDamage(target, act.amount), true, { reason = "dark_orb", orbMode = act.isEvoke and "evoke" or "passive", orbGroup = discharge })
            act.target = target
        end
    end
    emitFeedback(ctx, "orb_effect", {
        orb = act.kind,
        amount = act.amount,
        evoke = act.isEvoke,
        target = act.target and act.target.id or nil,
        orbs = Orbs.view(ctx),
    })
    return true
end

-- Evoke the frontmost (oldest, index 1) orb. If removeFront == false, keeps it in place (Dualcast/Multi-Cast).
function Orbs.evoke(ctx, removeFront)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 or not Actor.isActive(ctx.player) then
        return false
    end
    local orb = o.balls[1]
    local act = buildOrbAction(ctx, orb, true)
    if removeFront ~= false then
        table.remove(o.balls, 1)
    end
    return resolveOrbAction(ctx, act), orb
end

-- Dualcast: evoke front orb once without removing, then evoke and remove it.
function Orbs.dualcast(ctx)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 then
        return false
    end
    Orbs.evoke(ctx, false)
    return Orbs.evoke(ctx, true)
end

-- Multi-Cast: evoke front orb `times` times (removing on final evoke).
function Orbs.multicast(ctx, times)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 or times <= 0 then
        return false
    end
    for i = 1, times do
        local isLast = (i == times)
        Orbs.evoke(ctx, isLast)
    end
    return true
end

-- Channel a new orb (or rechannel an existing orb preserving Dark stored damage).
-- If slots are full, evokes frontmost orb first.
function Orbs.channel(ctx, kind, existingOrb)
    assert(Orbs.KINDS[kind], "unsupported orb kind: " .. tostring(kind))
    local o = Orbs.ensure(ctx)
    if o.slots == 0 or not combatRunning(ctx) then
        return false
    end
    if #o.balls >= o.slots then
        Orbs.evoke(ctx, true)
        if not combatRunning(ctx) then
            return false
        end
    end
    local ball = existingOrb or {
        kind = kind,
        stored = kind == "dark" and 6 or nil,
    }
    o.balls[#o.balls + 1] = ball
    o.channeledHistory[#o.channeledHistory + 1] = kind
    o.channeledCounts[kind] = (o.channeledCounts[kind] or 0) + 1
    emitFeedback(ctx, "orb_channel", { orb = kind, orbs = Orbs.view(ctx) })
    return true
end

-- Trigger a single orb's passive for the given phase ("start" or "end").
function Orbs.triggerPassive(ctx, index, phase)
    local o = Orbs.ensure(ctx)
    local orb = o.balls[index]
    if not orb or not combatRunning(ctx) then
        return false
    end
    if phase == "start" then
        if orb.kind == "plasma" then
            return resolveOrbAction(ctx, buildOrbAction(ctx, orb, false))
        end
        return false
    end
    -- End-of-turn / general passive
    if orb.kind == "dark" then
        local gain = Orbs.passiveAmount(ctx, orb)
        orb.stored = (orb.stored or 6) + gain
        emitFeedback(ctx, "orb_dark_growth", { index = index, amount = gain, stored = orb.stored, orbs = Orbs.view(ctx) })
        return true
    elseif orb.kind ~= "plasma" then
        return resolveOrbAction(ctx, buildOrbAction(ctx, orb, false))
    end
    return false
end

-- Start of player turn: Plasma passives + Gold-Plated Cables (if front is Plasma) + Loop power on front orb.
function Orbs.startOfTurnPassives(ctx)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 or not combatRunning(ctx) then
        return
    end
    local actions = {}
    for _, orb in ipairs(o.balls) do
        if orb.kind == "plasma" then
            actions[#actions + 1] = buildOrbAction(ctx, orb, false)
        end
    end
    if hasRelic(ctx, "gold_plated_cables") and o.balls[1] and o.balls[1].kind == "plasma" then
        actions[#actions + 1] = buildOrbAction(ctx, o.balls[1], false)
    end
    for _, act in ipairs(actions) do
        resolveOrbAction(ctx, act)
    end
    -- Loop power triggers frontmost orb's passive `loop` extra times at start of turn.
    local loopStacks = Actor.getStatus(ctx.player, "loop")
    if loopStacks > 0 and o.balls[1] then
        for _ = 1, loopStacks do
            if not combatRunning(ctx) or not o.balls[1] then
                break
            end
            if o.balls[1].kind == "plasma" then
                Orbs.triggerPassive(ctx, 1, "start")
            else
                Orbs.triggerPassive(ctx, 1, "end")
            end
        end
    end
end

-- End of player turn: Lightning, Frost, Dark passives + Gold-Plated Cables extra trigger on front orb.
function Orbs.endOfTurnPassives(ctx)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 or not combatRunning(ctx) then
        return
    end
    local extra = hasRelic(ctx, "gold_plated_cables") and o.balls[1] or nil
    local actions = {}
    for _, orb in ipairs(o.balls) do
        if orb.kind == "dark" then
            local gain = Orbs.passiveAmount(ctx, orb)
            orb.stored = (orb.stored or 6) + gain
        elseif orb.kind ~= "plasma" then
            actions[#actions + 1] = buildOrbAction(ctx, orb, false)
        end
    end
    if extra then
        if extra.kind == "dark" then
            local gain = Orbs.passiveAmount(ctx, extra)
            extra.stored = (extra.stored or 6) + gain
        elseif extra.kind ~= "plasma" then
            actions[#actions + 1] = buildOrbAction(ctx, extra, false)
        end
    end
    for _, act in ipairs(actions) do
        resolveOrbAction(ctx, act)
    end
    emitFeedback(ctx, "orb_end_turn", { orbs = Orbs.view(ctx) })
end

-- Emotion Chip Impulse: trigger both start and end passives for every orb (+ Cables extra on front).
function Orbs.impulse(ctx)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 or not combatRunning(ctx) then
        return false
    end
    for i = 1, #o.balls do
        Orbs.triggerPassive(ctx, i, "start")
        Orbs.triggerPassive(ctx, i, "end")
    end
    if hasRelic(ctx, "gold_plated_cables") and o.balls[1] then
        Orbs.triggerPassive(ctx, 1, "start")
        Orbs.triggerPassive(ctx, 1, "end")
    end
    emitFeedback(ctx, "orb_impulse", { orbs = Orbs.view(ctx) })
    return true
end

-- Darkness+: immediately grow all Dark orbs once (+ Cables extra if front is Dark).
function Orbs.darkImpulse(ctx)
    local o = Orbs.ensure(ctx)
    if not combatRunning(ctx) then
        return false
    end
    for _, orb in ipairs(o.balls) do
        if orb.kind == "dark" then
            orb.stored = (orb.stored or 6) + Orbs.passiveAmount(ctx, orb)
        end
    end
    if hasRelic(ctx, "gold_plated_cables") and o.balls[1] and o.balls[1].kind == "dark" then
        o.balls[1].stored = (o.balls[1].stored or 6) + Orbs.passiveAmount(ctx, o.balls[1])
    end
    emitFeedback(ctx, "orb_dark_impulse", { orbs = Orbs.view(ctx) })
    return true
end

function Orbs.increaseSlots(ctx, count)
    assert(type(count) == "number" and count % 1 == 0 and count >= 0, "invalid slot gain")
    local o = Orbs.ensure(ctx)
    local before = o.slots
    o.slots = min(Orbs.MAX_SLOTS, o.slots + count)
    if o.slots ~= before then
        emitFeedback(ctx, "orb_slots", { amount = o.slots - before, slots = o.slots })
    end
    return o.slots - before
end

function Orbs.decreaseSlots(ctx, count)
    assert(type(count) == "number" and count % 1 == 0 and count >= 0, "invalid slot loss")
    local o = Orbs.ensure(ctx)
    local before = o.slots
    o.slots = max(0, o.slots - count)
    while #o.balls > o.slots do
        table.remove(o.balls)
    end
    if o.slots ~= before then
        emitFeedback(ctx, "orb_slots", { amount = o.slots - before, slots = o.slots })
    end
    return before - o.slots
end

-- Distinct orb kinds currently channeled (for Compile Driver).
function Orbs.distinctKinds(state)
    local o = state.orbs
    if not o then
        return 0
    end
    local seen, count = {}, 0
    for _, orb in ipairs(o.balls) do
        if not seen[orb.kind] then
            seen[orb.kind] = true
            count = count + 1
        end
    end
    return count
end

-- Read-only snapshot for HUD projection.
function Orbs.view(state)
    local o = state.orbs
    if not o then
        return { slots = 0, focus = 0, balls = {} }
    end
    local balls = {}
    for i, orb in ipairs(o.balls) do
        balls[i] = {
            kind = orb.kind,
            passive = Orbs.passiveAmount(state, orb),
            evoke = Orbs.evokeAmount(state, orb),
            stored = orb.stored,
        }
    end
    return {
        slots = o.slots,
        focus = Orbs.getFocus(state),
        balls = balls,
    }
end

return Orbs
