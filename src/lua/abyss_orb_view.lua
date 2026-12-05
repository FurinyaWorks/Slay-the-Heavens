-- Presentation-only 10-slot visual orb arc for Defect / Ineffa combat.
-- Slot #1 sits rightmost (Evoke-Next), matching STS1 AbstractOrb.setSlot ordering.
local Orbs = require("abyss_orbs")
local Theme = require("abyss_theme")
local number = require("abyss_numbers").integer
local M = {}

M.MAX_SLOTS = 10
local CENTER_Y, BASE_RADIUS, STEP_RADIUS = 16, 96, 6
local PULSE_DURATION, EVOKE_DURATION, FOCUS_DURATION = 0.28, 0.30, 0.32
local BOB_AMP, BOB_SPEED, BOB_PHASE = 3.5, 2.4, 0.85
local SHIFT_RATE = 13
local WHITE = {r = 255, g = 255, b = 255, a = 255}
local FOCUS_UP = {r = 200, g = 255, b = 248, a = 255}
local FOCUS_DOWN = {r = 182, g = 136, b = 232, a = 255}

M.palette = {
    empty = {
        ring = {r = 124, g = 136, b = 156, a = 150},
        text = Theme.color.textMuted,
    },
    lightning = {
        ring = {r = 255, g = 228, b = 112, a = 255},
        core = {r = 92, g = 232, b = 255, a = 245},
        glow = {r = 255, g = 236, b = 130, a = 210},
        text = {r = 255, g = 252, b = 214, a = 255},
    },
    frost = {
        ring = {r = 198, g = 242, b = 255, a = 255},
        core = {r = 96, g = 192, b = 248, a = 245},
        glow = {r = 156, g = 230, b = 255, a = 205},
        text = {r = 242, g = 252, b = 255, a = 255},
    },
    dark = {
        ring = {r = 190, g = 112, b = 255, a = 255},
        core = {r = 46, g = 22, b = 74, a = 250},
        glow = {r = 196, g = 118, b = 255, a = 215},
        text = {r = 244, g = 212, b = 255, a = 255},
    },
    plasma = {
        ring = {r = 255, g = 230, b = 138, a = 255},
        core = {r = 255, g = 136, b = 46, a = 250},
        glow = {r = 255, g = 186, b = 78, a = 220},
        text = {r = 255, g = 248, b = 224, a = 255},
    },
}

local function round1(v) return math.floor(v * 10 + 0.5) / 10 end

local function blend(a, b, w)
    return {
        r = math.floor(a.r + (b.r - a.r) * w + 0.5),
        g = math.floor(a.g + (b.g - a.g) * w + 0.5),
        b = math.floor(a.b + (b.b - a.b) * w + 0.5),
        a = a.a or 255,
    }
end

function M.slotPosition(slot, total)
    assert(slot >= 1 and slot <= total and total <= M.MAX_SLOTS, "invalid orb slot geometry")
    local radius = BASE_RADIUS + total * STEP_RADIUS
    local angle = 90
    if total > 1 then
        local span = math.min(180, 80 + total * 10)
        angle = (90 - span / 2) + ((slot - 1) / (total - 1)) * span
    end
    local rad = angle * math.pi / 180
    return round1(radius * math.cos(rad)), round1(CENTER_Y + radius * math.sin(rad))
end

function M.label(ball)
    if not ball then return "" end
    return number(ball.passive) .. "/" .. number(ball.evoke)
end

local function cacheSlots(arc)
    local slots = {}
    for i = 1, M.MAX_SLOTS do
        local box = arc:GetChild("orb" .. i)
        slots[i] = {
            box = box,
            glow = i == 1 and box:GetChild("glow") or nil,
            ring = box:GetChild("ring"),
            core = box:GetChild("core"),
            value = box:GetChild("value"),
            hit = box:GetChild("hit"),
        }
    end
    return slots
end

local function copyBalls(balls)
    local out = {}
    for i, b in ipairs(balls) do out[i] = {kind = b.kind, passive = b.passive, evoke = b.evoke} end
    return out
end

local function pulseScale(pulse)
    if not pulse then return 1 end
    local p = math.min(1, pulse.age / pulse.duration)
    if pulse.kind == "channel" then
        return p < 0.42 and (0.55 + 0.73 * (p / 0.42)) or (1.28 - 0.28 * ((p - 0.42) / 0.58))
    end
    return 1 + 0.28 * math.sin(p * math.pi)
end

local function queueSlotShifts(self, count, prevSlots)
    self.shiftStarts = {}
    for i = 1, count do
        if i + 1 <= prevSlots then
            local fx, fy = M.slotPosition(i + 1, prevSlots)
            self.shiftStarts[i] = {fx, fy}
        end
    end
end

local function detectTransitions(self, view)
    local prev = self.prev
    self.shiftStarts = nil
    if not prev then return end
    local prevBalls, balls = prev.balls, view.balls
    local prevCount, count = #prevBalls, #balls
    local shifted = false
    if count < prevCount then
        self.evokeFlash = {age = 0, duration = EVOKE_DURATION}
        shifted = true
    elseif count == prevCount and count > 0 and prevBalls[1].kind ~= balls[1].kind then
        self.evokeFlash = {age = 0, duration = EVOKE_DURATION}
        self.pulses[count] = {kind = "channel", age = 0, duration = PULSE_DURATION}
        shifted = true
    end
    if shifted and prev.slots and prev.slots > 0 then
        queueSlotShifts(self, count, prev.slots)
    end
    if prev.focus ~= nil and view.focus ~= prev.focus then
        self.focusShimmer = {age = 0, duration = FOCUS_DURATION, positive = view.focus > prev.focus}
    end
    for i = 1, count do
        local curr, old = balls[i], prevBalls[i]
        if i > prevCount or not old then
            self.pulses[i] = {kind = "channel", age = 0, duration = PULSE_DURATION}
        elseif curr.kind == "dark" and old.kind == "dark" and curr.evoke > old.evoke then
            self.pulses[i] = {kind = "dark_growth", age = 0, duration = PULSE_DURATION}
        end
    end
end

local function hideSlot(slot, state)
    if not state.visible then return end
    slot.box:SetVisible(false)
    slot.hit:SetVisible(false)
    slot.core:SetVisible(false)
    slot.value:SetVisible(false)
    if slot.glow then slot.glow:SetVisible(false) end
    state.visible, state.kind, state.label = false, nil, nil
    state.x, state.y, state.curX, state.curY, state.shifting = nil, nil, nil, nil, false
    state.baseScale, state.glowVisible, state.glowKind = nil, false, nil
    state.ringTinted, state.shimmered = false, false
end

local function paintGlow(view, i, slot, state, filled, kind, pal)
    local showGlow = i == 1 and filled
    if slot.glow then
        if state.glowVisible ~= showGlow then
            state.glowVisible = showGlow
            slot.glow:SetVisible(showGlow)
        end
        if showGlow and state.glowKind ~= kind then
            state.glowKind = kind
            view.tint(slot.glow, pal.glow)
        elseif not showGlow then
            state.glowKind = nil
        end
    end
    local baseScale = showGlow and 1.12 or 1
    if state.baseScale ~= baseScale then
        state.baseScale = baseScale
        slot.box:SetLocalScale(baseScale, baseScale, 1)
    end
end

local function paintSlot(view, i, slot, state, ball, total)
    local x, y = M.slotPosition(i, total)
    local kind = ball and ball.kind or "empty"
    local text = M.label(ball)
    local filled = ball ~= nil
    local pal = M.palette[kind] or M.palette.empty
    local wasVisible = state.visible
    if not state.visible then
        slot.box:SetVisible(true)
        slot.hit:SetVisible(true)
        state.visible = true
    end
    local shiftFrom = view.shiftStarts and view.shiftStarts[i]
    if shiftFrom and filled and wasVisible and not view.reducedMotion then
        state.x, state.y = x, y
        state.curX, state.curY = shiftFrom[1], shiftFrom[2]
        state.shifting = true
        slot.box:SetAnchoredPosition(state.curX, state.curY)
    elseif state.x ~= x or state.y ~= y or state.curX == nil then
        state.x, state.y, state.curX, state.curY, state.shifting = x, y, x, y, false
        slot.box:SetAnchoredPosition(x, y)
    end
    if state.kind ~= kind then
        state.kind = kind
        state.ringTinted, state.shimmered = false, false
        view.tint(slot.ring, pal.ring)
        slot.core:SetVisible(filled)
        if filled then view.tint(slot.core, pal.core) end
        view.ink(slot.value, pal.text)
    end
    if state.label ~= text then
        state.label = text
        slot.value.text = text
        slot.value:SetVisible(filled)
    end
    paintGlow(view, i, slot, state, filled, kind, pal)
end

local function advanceTimers(view, dt)
    if view.evokeFlash then
        view.evokeFlash.age = view.evokeFlash.age + dt
        if view.evokeFlash.age >= view.evokeFlash.duration then view.evokeFlash = nil end
    end
    if view.focusShimmer then
        view.focusShimmer.age = view.focusShimmer.age + dt
        if view.focusShimmer.age >= view.focusShimmer.duration then view.focusShimmer = nil end
    end
    for i, pulse in pairs(view.pulses) do
        pulse.age = pulse.age + dt
        if pulse.age >= pulse.duration then view.pulses[i] = nil end
    end
end

local function advanceShift(state, dt, reducedMotion)
    if not state.shifting then return false end
    if reducedMotion or state.curX == nil then
        state.curX, state.curY, state.shifting = state.x, state.y, false
        return true
    end
    local k = 1 - math.exp(-SHIFT_RATE * dt)
    local nx = math.abs(state.x - state.curX) < 0.5 and state.x or state.curX + (state.x - state.curX) * k
    local ny = math.abs(state.y - state.curY) < 0.5 and state.y or state.curY + (state.y - state.curY) * k
    state.curX, state.curY = round1(nx), round1(ny)
    if state.curX == state.x and state.curY == state.y then state.shifting = false end
    return true
end

local function paintRingTint(view, slot, state, pulse, shimmer)
    local pal = M.palette[state.kind] or M.palette.empty
    local filled = state.kind and state.kind ~= "empty"
    if pulse and pulse.kind == "channel" and filled then
        local p = math.min(1, pulse.age / pulse.duration)
        if p < 0.65 then
            view.tint(slot.ring, blend(pal.ring, WHITE, 1 - p / 0.65))
            state.ringTinted = true
            return
        end
    end
    if shimmer and filled and state.kind ~= "plasma" then
        local p = math.min(1, shimmer.age / shimmer.duration)
        local w = math.sin(p * math.pi) * 0.75
        local target = shimmer.positive and FOCUS_UP or FOCUS_DOWN
        view.tint(slot.ring, blend(pal.ring, target, w))
        view.ink(slot.value, blend(pal.text, target, w))
        state.ringTinted, state.shimmered = true, true
        return
    end
    if state.ringTinted then
        view.tint(slot.ring, pal.ring)
        state.ringTinted = false
    end
    if state.shimmered then
        view.ink(slot.value, pal.text)
        state.shimmered = false
    end
end

local function paintSlotMotion(view, i, slot, state, dt, allowBob, reducedMotion)
    local shifted = advanceShift(state, dt, reducedMotion)
    local pulse = view.pulses[i]
    local shimmer = view.focusShimmer
    local dy = allowBob and round1(math.sin(view.clock * BOB_SPEED + i * BOB_PHASE) * BOB_AMP) or 0
    local px, py = (state.curX or state.x), (state.curY or state.y) + dy
    if allowBob or shifted or state.lastPx ~= px or state.lastPy ~= py then
        slot.box:SetAnchoredPosition(px, py)
        state.lastPx, state.lastPy = px, py
    end
    local scale = (state.baseScale or 1) * pulseScale(pulse)
    if i == 1 and view.evokeFlash then
        local p = math.min(1, view.evokeFlash.age / view.evokeFlash.duration)
        scale = scale * (1 + 0.22 * math.sin(p * math.pi))
    end
    if shimmer and state.kind and state.kind ~= "empty" and state.kind ~= "plasma" then
        scale = scale * (1 + 0.10 * math.sin(math.min(1, shimmer.age / shimmer.duration) * math.pi))
    end
    if allowBob or pulse or view.evokeFlash or shimmer or state.lastScale ~= scale then
        slot.box:SetLocalScale(scale, scale, 1)
        state.lastScale = scale
    end
    paintRingTint(view, slot, state, pulse, shimmer)
    if slot.glow and state.glowVisible and (allowBob or view.evokeFlash) then
        local g = allowBob and (1 + 0.08 * math.sin(view.clock * 3.8)) or 1
        if view.evokeFlash then g = g + 0.28 * math.sin(math.min(1, view.evokeFlash.age / view.evokeFlash.duration) * math.pi) end
        slot.glow:SetLocalScale(g, g, 1)
    end
end

local function hasActiveTransient(view)
    if view.evokeFlash or view.focusShimmer or next(view.pulses) ~= nil then return true end
    for i = 1, view.activeSlots do
        local st = view.painted[i]
        if st.shifting or st.ringTinted or st.shimmered then return true end
    end
    return false
end

function M.new(stage, tint, ink)
    local hero = stage and stage:GetChild("hero")
    local arc = hero and hero:GetChild("orbArc")
    local view = {
        stage = stage,
        arc = arc,
        slots = arc and cacheSlots(arc) or nil,
        tint = tint,
        ink = ink,
        visible = false,
        destroyed = false,
        activeSlots = 0,
        clock = 0,
        combatId = nil,
        prev = nil,
        pulses = {},
        evokeFlash = nil,
        focusShimmer = nil,
        shiftStarts = nil,
        reducedMotion = false,
        qualityTier = 'A',
        painted = {},
    }
    for i = 1, M.MAX_SLOTS do view.painted[i] = {visible = false, glowVisible = false} end

    function view:hide()
        if self.destroyed or not self.arc then self.visible = false; return end
        if self.visible then
            self.arc:SetVisible(false)
            for i = 1, M.MAX_SLOTS do hideSlot(self.slots[i], self.painted[i]) end
        end
        self.visible, self.activeSlots, self.combatId = false, 0, nil
        self.prev, self.pulses, self.evokeFlash, self.focusShimmer, self.shiftStarts = nil, {}, nil, nil, nil
    end

    function view:onEngineDestroy()
        self.destroyed, self.visible, self.activeSlots = true, false, 0
        self.stage, self.arc, self.slots, self.combatId = nil, nil, nil, nil
        self.prev, self.pulses, self.evokeFlash, self.focusShimmer, self.shiftStarts = nil, {}, nil, nil, nil
    end

    function view:render(battle, active, combatId)
        if self.destroyed or not self.arc then return end
        local show = active == true and battle ~= nil and battle.orbs ~= nil and battle.orbs.slots > 0
        if not show then self:hide(); return end
        local snapshot = Orbs.view(battle)
        local owner = combatId or battle
        if self.combatId ~= owner then
            self.combatId, self.prev, self.pulses, self.evokeFlash, self.focusShimmer = owner, nil, {}, nil, nil
            self.shiftStarts = nil
        else
            detectTransitions(self, snapshot)
        end
        self.prev = {slots = snapshot.slots, focus = snapshot.focus, balls = copyBalls(snapshot.balls)}
        if not self.visible then self.arc:SetVisible(true); self.visible = true end
        self.activeSlots = snapshot.slots
        for i = 1, M.MAX_SLOTS do
            if i <= snapshot.slots then paintSlot(self, i, self.slots[i], self.painted[i], snapshot.balls[i], snapshot.slots)
            else hideSlot(self.slots[i], self.painted[i]) end
        end
        self.shiftStarts = nil
    end

    function view:update(dt, opts)
        if self.destroyed or not self.visible or not self.arc or self.arc.visible == false then return end
        if self.stage and self.stage.visible == false then return end
        if type(dt) ~= "number" or dt <= 0 or dt ~= dt then return end
        local reduced = (opts and opts.reducedMotion) or self.reducedMotion
        local tier = (opts and opts.qualityTier) or self.qualityTier
        local allowBob = not reduced and tier ~= 'C'
        if not allowBob and not hasActiveTransient(self) then return end
        if allowBob then self.clock = (self.clock + dt) % 628.31853 end
        advanceTimers(self, dt)
        for i = 1, self.activeSlots do
            local state = self.painted[i]
            if state.visible then paintSlotMotion(self, i, self.slots[i], state, dt, allowBob, reduced) end
        end
    end

    function view:activeCount()
        if not self.visible or not self.arc or self.arc.visible == false then return 0 end
        local total = 1
        for i = 1, M.MAX_SLOTS do
            local s = self.slots[i]
            if s.box.visible then
                total = total + 1
                if s.glow and s.glow.visible then total = total + 1 end
                if s.ring.visible then total = total + 1 end
                if s.core.visible then total = total + 1 end
                if s.value.visible then total = total + 1 end
                if s.hit.visible then total = total + 1 end
            end
        end
        return total
    end

    return view
end

return M
