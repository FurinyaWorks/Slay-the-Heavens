-- A lane stays reserved until ResourceMgr confirms destruction of its entire group.
-- Two lanes, six trail segments each; card art always travels inside the original frame.
local EnergyCore = require("ui.energy_core")
local Flight = {}
Flight.__index = Flight
local LANES, SEGMENTS = 2, 6
local ASH_WAIT_LIMIT = 20 -- Two full hands of visual receipts; further bursts still pulse the real pile.
local destinations = {
    card_discarded = { x = 600, y = -24, pile = "discardPile" },
    card_returned_to_draw = { x = -598, y = -24, pile = "drawPile" },
    power_played = { x = -320, y = 76, pile = "heroAnchor/heroPowers" },
}
local ASH_DURATION, ASH_DISINTEGRATE = 0.74, 0.22
-- { x0, y0, dx, dy, w, h, delay, rot0, drot, r, g, b, maxA, fadeStart, fadeEnd }
local ashPuffs = {
    {   0,  -8,   0, 108, 224, 286, 0.00,   0, -14, 0.043, 0.039, 0.063, 0.94, 0.28, 0.62 }, -- #0B0A10 deep soot-black core column
    { -54, -22, -56, 126, 208, 178, 0.02, -12, -30, 0.078, 0.071, 0.110, 0.88, 0.30, 0.66 }, -- #14121C lower-left heavy billowing roll
    {  52,  24,  62, 152, 212, 182, 0.04,  15,  29, 0.118, 0.106, 0.157, 0.82, 0.33, 0.69 }, -- #1E1B28 mid-right billowing dark curl
    { -34,  68, -42, 184, 198, 214, 0.07, -10, -24, 0.184, 0.165, 0.243, 0.74, 0.36, 0.72 }, -- #2F2A3E upper-left rising charcoal-violet plume
    {  24,  86,  38, 218, 188, 194, 0.10,  12,  26, 0.306, 0.282, 0.384, 0.56, 0.40, 0.74 }, -- #4E4862 high rising smoky ash-slate crown
}
local ashFlecks = {
    { -34,  12, -34, 242, 11, 30, 0.04, 0.64, -10, -26, 10, 0.047, 0.039, 0.071, 0.92 }, -- #0C0A12 dark charred vertical ash shard (100004)
    {  30,  24,  48, 238, 28, 28, 0.08, 0.72,  16,  68, -11, 0.839, 0.796, 0.922, 0.74 }, -- #D6CBEB delicate rising pale-ash spark wisp (104003)
}

function Flight.new(rm, projector)
    return setmetatable({ rm = rm, p = projector, lanes = {}, pulses = {}, draws = {}, waitingDraws = {}, waitingAsh = {} }, Flight)
end

local function position(f, t)
    if t < f.release then
        local rise = math.min(1, t / f.rise)
        local k = 1 - (1 - rise)^2
        return f.x + (f.showX - f.x) * k, f.y + (f.showY - f.y) * k
    end
    local k = (t - f.release) / (1 - f.release)
    return f.showX + (f.dest.x - f.showX) * k,
        f.showY + (f.dest.y - f.showY) * k + 4 * k * (1 - k) * 190
end

function Flight:destination(kind, handLayer)
    local dest = destinations[kind]
    if not dest then return nil end
    local page = self.rm:get("PageBattle")
    local target = self.p:child(page, dest.pile)
    if not target or not handLayer then return dest end
    local x, y = target.anchoredPositionX, target.anchoredPositionY
    if kind == "power_played" then
        local hero = self.p:child(page, "heroAnchor")
        x, y = x + hero.anchoredPositionX, y + hero.anchoredPositionY
    end
    return { pile = dest.pile, x = x - handLayer.anchoredPositionX, y = y - handLayer.anchoredPositionY }
end

function Flight:returnDiscard(uid)
    local dest = destinations.card_returned_to_draw
    for _, f in pairs(self.lanes) do
        if f.uid == uid and f.dest and f.dest.pile == "discardPile" then
            local t = f.elapsed / f.duration
            f.showX, f.showY = position(f, t)
            f.dest, f.elapsed, f.release, f.duration = self:destination("card_returned_to_draw", f.host), 0, 0, 0.48
            f.redirectScale, f.redirectRot = f.lastScale or 1, f.lastRot or 0
            return
        end
    end
    self:pulse(dest)
end

function Flight:receive(kind)
    self:pulse(kind == "card_exhausted" and { pile = "exhaustPile" } or destinations[kind])
end

function Flight:pulse(dest)
    if not dest then return end
    local page = self.rm:get("PageBattle")
    local ctrl = (dest.pile == "exhaustPile" and self.rm:get("BattleExhaustPile"))
        or (page and self.p:child(page, dest.pile))
    if ctrl then
        self.pulses[ctrl] = 0.15
        self.p:setScale(ctrl, 1.14, 1.14, 1)
    end
end

function Flight:finish(lane, receive)
    local f = self.lanes[lane]
    if f then
        if receive then self:pulse(f.dest) end
        self.p:setVisible(f.face, false)
        self.p:setVisible(f.ash, false)
        self.rm:retireGroup(f.group)
        self.lanes[lane] = nil
    end
end

function Flight:raise(f)
    if f.face then self.p.nativeApi.setAsLastSibling(f.face) end
    if f.ash then self.p.nativeApi.setAsLastSibling(f.ash) end
end

-- Quality changes replace card controls, not their UIDs or their deal clock.
function Flight:suspendDraws()
    if #self.waitingDraws == 0 and not next(self.draws) then return nil end
    local state = { waiting = self.waitingDraws, active = self.draws }
    self.waitingDraws, self.draws = {}, {}
    return state
end

function Flight:resumeDraws(state, slots)
    if not state then return end
    local byUid = {}
    for _, entry in ipairs(slots) do byUid[entry.cardUid] = entry end
    for _, old in ipairs(state.waiting) do
        local entry = byUid[old.entry.cardUid]
        if entry then
            local face = self.rm:get(entry.id)
            entry.dealHidden = true
            self.p:setVisible(face, false)
            self.waitingDraws[#self.waitingDraws + 1] = { entry = entry, ctrl = face }
        end
    end
    for oldEntry, draw in pairs(state.active) do
        local entry = byUid[oldEntry.cardUid]
        if entry then
            local pose, face = oldEntry.dealPose, self.rm:get(entry.id)
            self.draws[entry] = { entry = entry, ctrl = face, elapsed = draw.elapsed }
            entry.dealPose = pose
            if pose then
                self.p:setPos(face, pose.x, pose.y)
                self.p:setRotZ(face, pose.rot)
                self.p:setScale(face, pose.scale, pose.scale, 1)
                self.projectFoot(entry, pose.y, pose.rot, pose.scale)
            end
        end
    end
    self.refreshArt()
end

function Flight:stopDraws()
    local changed = #self.waitingDraws > 0 or next(self.draws) ~= nil
    for _, waiting in ipairs(self.waitingDraws) do
        waiting.entry.dealHidden = nil
        self.p:setVisible(waiting.ctrl, true)
    end
    self.waitingDraws = {}
    for entry, draw in pairs(self.draws) do
        entry.dealPose = nil
        if self.projectFoot then self.projectFoot(entry) end
        self.p:setPos(draw.ctrl, entry.x, entry.y)
        self.p:setRotZ(draw.ctrl, entry.rot)
        self.p:setScale(draw.ctrl, entry.scale, entry.scale, 1)
        self.draws[entry] = nil
    end
    if changed and self.refreshArt then self.refreshArt() end
end

function Flight:clear()
    self:stopDraws()
    self.waitingAsh = {}
    for i = 1, LANES do self:finish(i, false) end
    for ctrl in pairs(self.pulses) do self.p:setScale(ctrl, 1, 1, 1) end
    self.pulses = {}
end

function Flight:mountFlightEffects(f, tier)
    local group, handLayer, face = f.group, f.host, f.face
    local function part(id, parent, template)
        return self.rm:mount({ id = group .. id, group = group, scope = "battle", pageId = "PageBattle",
            templateId = template, parent = parent })
    end
    if f.kind == "card_discarded" or f.kind == "card_returned_to_draw" then
        -- Brown leather back, near-black upper well and fine gilt rim from the reference.
        for i, layer in ipairs({ {160,220,0.68,0.48,0.28,0}, {153,213,0.49,0.31,0.20,0},
                {143,131,0.13,0.095,0.075,36} }) do
            local ctrl = part("_back" .. i, face, "ArtPrimitiveRect")
            if ctrl then
                self.p:setSize(ctrl, layer[1], layer[2])
                self.p:setImageColor(ctrl, layer[3], layer[4], layer[5], 1)
                self.p:setPos(ctrl, 0, layer[6])
                f.back[#f.back + 1] = ctrl
            end
        end
    end
    local count = tier == "A" and SEGMENTS or 3
    local c1, c2 = EnergyCore.trailColors(f.element)
    for i = 1, count do
        local dot = part("_trail" .. i, handLayer, "ArtPrimitiveRect")
        if dot then
            local k = count > 1 and (i - 1) / (count - 1) or 0
            self.p:setImage(dot, 106056) -- same registered glow as the CP1 frame
            self.p:setImageColor(dot,
                c1.r + (c2.r - c1.r) * k,
                c1.g + (c2.g - c1.g) * k,
                c1.b + (c2.b - c1.b) * k,
                1 - (i - 1) * 0.15)
            f.trail[#f.trail + 1] = dot
        end
    end
end

function Flight:mountAsh(f, x, y)
    local group, p = f.group, self.p
    f.ash = self.rm:mount({ id = group .. "_ash", group = group, scope = "battle", pageId = "PageBattle",
        templateId = "VfxCardAsh", parent = f.host })
    f.elapsed = 0
    if not f.ash then return end
    f.ashPuffs, f.ashGrit = {}, {}
    for i = 1, #ashPuffs do f.ashPuffs[i] = p:child(f.ash, "puff" .. i) end
    for i = 1, #ashFlecks do f.ashGrit[i] = p:child(f.ash, "grit" .. i) end
    local scale = f.lastScale or f.homeScale or 1
    f.ashScale = scale
    p:setPos(f.ash, x, y)
    p:setScale(f.ash, scale, scale, 1)
    p:setRotZ(f.ash, (f.lastRot or f.rot or 0) * 0.2)
end

function Flight:availableLane(capacity)
    for i = 1, math.min(capacity, LANES) do
        if self.rm:owned("card_flight_" .. i) == 0 then return i end
    end
end

function Flight:advanceAsh()
    while #self.waitingAsh > 0 do
        local lane = self:availableLane(LANES)
        if not lane then return end
        local entry = table.remove(self.waitingAsh, 1)
        local f = { kind = "card_exhausted", group = "card_flight_" .. lane,
            uid = entry.uid, seq = entry.seq, host = entry.host, homeScale = 1, rot = 0 }
        self:mountAsh(f, entry.x, entry.y)
        if f.ash then
            self.lanes[lane] = f
        else
            self:receive("card_exhausted")
        end
    end
end

function Flight:queueAsh(entries, host, tier)
    if tier == "C" then
        if #entries > 0 then self:receive("card_exhausted") end
        return
    end
    for _, entry in ipairs(entries) do
        if #self.waitingAsh >= ASH_WAIT_LIMIT then
            self:receive("card_exhausted")
            break
        end
        entry.host = host
        entry.x = entry.x - host.anchoredPositionX
        entry.y = entry.y - host.anchoredPositionY
        self.waitingAsh[#self.waitingAsh + 1] = entry
    end
    self:advanceAsh()
end

local function sampleAsh(f, p)
    local t = f.elapsed
    if t >= ASH_DISINTEGRATE then
        if not f.faceGone then
            p:setVisible(f.face, false)
            f.faceGone = true
        end
    elseif f.face then
        -- Beat 1 (0.00-0.22s): card subtly draws inward underneath the enveloping smoke veil.
        local k1 = math.min(1, t / ASH_DISINTEGRATE)
        local s = (f.ashScale or f.homeScale or 1) * (1 - 0.08 * k1 * k1)
        p:setScale(f.face, s, s, 1)
    end
    if not f.ash then return end
    for i, puff in ipairs(f.ashPuffs) do
        local form = ashPuffs[i]
        local delay, fadeStart, fadeEnd = form[7], form[14], form[15]
        local localT = t - delay
        if localT <= 0 or t >= fadeEnd then
            p:setVisible(puff, false)
        else
            local riseT = math.min(1, localT / 0.13)
            local rise = 1 - (1 - riseT) * (1 - riseT)
            local fade = 1
            if t > fadeStart then
                local u = math.min(1, (t - fadeStart) / (fadeEnd - fadeStart))
                fade = (1 - u)^1.08
            end
            local alpha = form[13] * rise * fade
            local progress = math.min(1, localT / (fadeEnd - delay))
            local drift = 1 - (1 - progress)^1.55
            local spread = 0.56 + 0.90 * drift
            -- Subtle cool smoky lift as the plume expands and thins out.
            local lift = 0.040 * drift
            p:setVisible(puff, alpha > 0.01)
            p:setPos(puff, form[1] + form[3] * drift, form[2] + form[4] * drift)
            p:setSize(puff, form[5] * spread, form[6] * spread)
            p:setRotZ(puff, form[8] + form[9] * drift)
            p:setImageColor(puff,
                math.min(1, form[10] + lift * 0.85),
                math.min(1, form[11] + lift * 0.80),
                math.min(1, form[12] + lift * 1.15),
                alpha)
        end
    end
    for i, grain in ipairs(f.ashGrit) do
        local fl = ashFlecks[i]
        local t0, t1 = fl[7], fl[8]
        if t <= t0 or t >= t1 then
            p:setVisible(grain, false)
        else
            local u = (t - t0) / (t1 - t0)
            local rise = 1 - (1 - u)^1.55
            local fadeIn = math.min(1, u / 0.18)
            local fadeOut = (1 - u)^1.25
            local alpha = fl[15] * fadeIn * fadeOut
            local sway = fl[11] * math.sin(u * math.pi * 1.8)
            local sz = 1.0 - 0.34 * u
            p:setVisible(grain, alpha > 0.01)
            p:setPos(grain, fl[1] + fl[3] * rise + sway, fl[2] + fl[4] * rise)
            p:setSize(grain, fl[5] * sz, fl[6] * sz)
            p:setRotZ(grain, fl[9] + fl[10] * u)
            p:setImageColor(grain, fl[12], fl[13], fl[14], alpha)
        end
    end
end

-- A played card can leave the hand before its suspended effect is resolved.
-- Its original face stays in the same lane until its own UID receives a route.
function Flight:resolveHeld(departures, tier)
    for _, f in pairs(self.lanes) do
        local event = not f.kind and departures and departures[f.uid]
        if event then
            f.kind = event.kind
            if event.kind == "card_exhausted" then
                f.seq = event.seq
                self:mountAsh(f, position(f, f.elapsed / f.duration))
            else
                f.dest = self:destination(event.kind, f.host)
                if f.dest then self:mountFlightEffects(f, tier) end
            end
            self:raise(f)
        end
    end
end

function Flight:start(entry, event, handLayer, capacity, tier)
    local dest = self:destination(event.kind, handLayer)
    local lane = self:availableLane(capacity)
    if not lane or tier == "C" then self:pulse(dest); return false end
    if self.projectFoot and not self.projectFoot(entry, nil, nil, nil, true) then
        self:pulse(dest)
        return false
    end
    local group = "card_flight_" .. lane
    -- Deferred native destruction keeps that facet physically present. Restore
    -- it on confirmation at the transferred slot while this face is in flight.
    self.rm:setCardArtClip(entry.artId, math.huge)
    local face = self.rm:transferCard(entry, group)
    if not face then self:pulse(dest); return false end
    self.p:setVisible(self.p:child(face, "readyRim"), false)

    local f = { face = face, group = group, host = handLayer, uid = entry.cardUid, element = entry.element, homeScale = entry.scale or 1.09, x = entry.x, y = entry.y, rot = entry.rot,
        showX = event.played and 0 or entry.x,
        showY = event.played and 350 or entry.y + 54, dest = dest, kind = event.kind,
        elapsed = 0, seq = event.seq, duration = event.played and 1.02 or 0.48,
        rise = event.played and 0.17 or 0.1, release = event.played and 0.41 or 0.13, trail = {}, back = {} }
    self.lanes[lane] = f
    if f.kind == "card_exhausted" then
        self:mountAsh(f, f.x, f.y)
    elseif dest then
        self:mountFlightEffects(f, tier)
    end
    self:raise(f)
    return true
end

function Flight:trim(handSize)
    for lane = math.max(1, 11 - handSize), LANES do
        local faceId = "card_flight_" .. lane .. "_face"
        if self.rm:getSlot(faceId) then
            self:finish(lane, true)
            if self.rm:getSlot(faceId) then return false end
        end
    end
    return true
end

function Flight:draw(entry, tier)
    if tier == "C" then return end
    local ctrl = self.rm:get(entry.id)
    -- Awaiting cards already belong to the hand: no overlay copies or additional nodes.
    entry.dealHidden = true
    self.waitingDraws[#self.waitingDraws + 1] = { entry = entry, ctrl = ctrl }
    self.p:setVisible(ctrl, false)
end

local function deal(self, dt)
    local active = 0
    for _ in pairs(self.draws) do active = active + 1 end
    for i = 1, LANES do
        if self.rm:getSlot("card_flight_" .. i .. "_face") then active = active + 1 end
    end
    while active < LANES and #self.waitingDraws > 0 do
        local draw = table.remove(self.waitingDraws, 1)
        draw.elapsed = -0.065 * active
        draw.entry.dealHidden = nil
        self.draws[draw.entry] = draw
        self.p:setVisible(draw.ctrl, true)
        active = active + 1
    end
    for entry, draw in pairs(self.draws) do
        draw.elapsed = draw.elapsed + dt
        local t = math.min(1, math.max(0, draw.elapsed / 0.28))
        local k = 1 - (1 - t)^2
        local y = entry.y - 168 * (1 - k) + 40 * t * (1 - t)
        local rot = -8 + (entry.rot + 8) * k
        local scale = 0.82 + ((entry.scale or 1.09) - 0.82) * k
        local x = entry.x * (0.24 + 0.76 * k)
        entry.dealPose = t < 1 and { x = x, y = y, rot = rot, scale = scale } or nil
        if self.projectFoot then self.projectFoot(entry, y, rot, scale) end
        self.p:setPos(draw.ctrl, x, y)
        self.p:setRotZ(draw.ctrl, rot)
        self.p:setScale(draw.ctrl, scale, scale, 1)
        if t == 1 then self.draws[entry] = nil end
    end
end

function Flight:active()
    if #self.waitingAsh > 0 or #self.waitingDraws > 0 or next(self.draws) or next(self.pulses) then return true end
    for _, f in pairs(self.lanes) do
        if f.kind == "card_exhausted" or f.dest or f.elapsed < f.rise * f.duration then return true end
    end
    return false
end

function Flight:step(dt)
    if not self:active() then return false end
    local p = self.p
    local drawing = next(self.draws) or #self.waitingDraws > 0
    deal(self, dt)
    if drawing and self.refreshArt then self.refreshArt() end
    for ctrl, remaining in pairs(self.pulses) do
        remaining = math.max(0, remaining - dt)
        local scale = 1 + 0.14 * remaining / 0.15
        p:setScale(ctrl, scale, scale, 1)
        self.pulses[ctrl] = remaining > 0 and remaining or nil
    end
    for lane, f in pairs(self.lanes) do
        f.elapsed = f.elapsed + dt
        if f.kind == "card_exhausted" then
            if f.elapsed >= ASH_DURATION then
                self:finish(lane, false)
            else
                sampleAsh(f, p)
            end
            goto nextFlight
        end
        if not f.dest then f.elapsed = math.min(f.elapsed, f.rise * f.duration) end
        local t = math.min(1, f.elapsed / f.duration)
        if t >= 1 then
            self:finish(lane, true)
        else
            local x, y = position(f, t)
            local trip = math.max(0, (t - f.release) / (1 - f.release))
            local turn = math.min(1, trip / 0.095)
            local shrink = math.min(1, trip / 0.35)
            local scale = 0.075 + 1.015 * (1 - shrink)^1.45
            if t < f.rise then scale = f.homeScale + (1.09 - f.homeScale) * t / f.rise end
            local flip = #f.back > 0 and math.abs(math.cos(turn * math.pi)) or 1
            local direction = f.dest and f.dest.pile == "drawPile" and -1 or 1
            local rot = f.rot * math.max(0, 1 - t / f.rise) - direction * (41 * turn + 31 * shrink)
            if f.redirectScale then
                scale = 0.075 + (f.redirectScale - 0.075) * (1 - t)
                rot = f.redirectRot + 50 * t
                if f.flipped then flip = 1 end
            end
            f.lastScale, f.lastRot = scale, rot
            p:setPos(f.face, x, y)
            p:setScale(f.face, scale * math.max(0.02, flip), scale, 1)
            p:setRotZ(f.face, rot)
            if #f.back > 0 and turn >= 0.5 and not f.flipped then
                f.flipped = true
                for _, part in ipairs(f.face:GetChildren()) do p:setVisible(part, false) end
                for _, back in ipairs(f.back) do p:setVisible(back, true) end
            end
            local prevX, prevY = x, y
            for i, dot in ipairs(f.trail) do
                local tailStart = f.release + (1 - f.release) * 0.12
                local trailAge = math.min(math.max(0, t - tailStart), 0.46)
                local tailX, tailY = position(f, t - trailAge * i / #f.trail)
                local dx, dy = prevX - tailX, prevY - tailY
                local length = math.sqrt(dx * dx + dy * dy)
                p:setPos(dot, (prevX + tailX) / 2, (prevY + tailY) / 2)
                p:setSize(dot, length * 1.85 + 9, 21 - i * 2.9)
                p:setRotZ(dot, math.deg(math.atan(dy, dx)))
                p:setVisible(dot, length > 0.3)
                prevX, prevY = tailX, tailY
            end
        end
        ::nextFlight::
    end
    self:advanceAsh()
    return true
end

return Flight
