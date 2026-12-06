-- A lane stays reserved until ResourceMgr confirms destruction of its entire group.
-- Two lanes, six trail segments each; card art always travels inside the original frame.
local Flight = {}
Flight.__index = Flight
local LANES, SEGMENTS = 2, 6
local destinations = {
    card_discarded = { x = 600, y = -24, pile = "discardPile" },
    card_exhausted = { x = 600, y = 92, pile = "exhaustPile" },
    card_returned_to_draw = { x = -598, y = -24, pile = "drawPile" },
    power_played = { x = -320, y = 76, pile = "heroAnchor/heroPowers" },
}

function Flight.new(rm, projector)
    return setmetatable({ rm = rm, p = projector, lanes = {}, pulses = {}, draws = {}, waitingDraws = {} }, Flight)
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
    self:pulse(destinations[kind])
end

function Flight:pulse(dest)
    if not dest then return end
    local page = self.rm:get("PageBattle")
    local ctrl = page and self.p:child(page, dest.pile)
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
        self.rm:retireGroup(f.group)
        self.lanes[lane] = nil
    end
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
    if f.kind == "card_exhausted" then
        f.char = part("_char", face, "ArtPrimitiveRect")
        f.ember = part("_ember", face, "ArtPrimitiveRect")
        self.p:setImageColor(f.char, 0.10, 0.07, 0.06, 0.92)
        self.p:setImage(f.ember, 106056)
        self.p:setImageColor(f.ember, 1, 0.46, 0.08, 0.98)
    end
    for i = 1, tier == "A" and SEGMENTS or 3 do
        local dot = part("_trail" .. i, handLayer, "ArtPrimitiveRect")
        if dot then
            self.p:setImage(dot, 106056) -- same registered glow as the CP1 frame
            self.p:setImageColor(dot, 1, 0.54 - i * 0.04, 0.13, 1 - (i - 1) * 0.15)
            f.trail[#f.trail + 1] = dot
        end
    end
end

-- A played card can leave the hand before its suspended effect is resolved.
-- Its original face stays in the same lane until its own UID receives a route.
function Flight:resolveHeld(departures, tier)
    for _, f in pairs(self.lanes) do
        local event = not f.dest and departures and departures[f.uid]
        if event then
            f.kind = event.kind
            f.dest = self:destination(event.kind, f.host)
            self:mountFlightEffects(f, tier)
            self.p.nativeApi.setAsLastSibling(f.face)
        end
    end
end

function Flight:start(entry, event, handLayer, capacity, tier)
    local dest = self:destination(event.kind, handLayer)
    local lane
    for i = 1, math.min(capacity, LANES) do
        if self.rm:owned("card_flight_" .. i) == 0 then lane = i; break end
    end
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

    local f = { face = face, group = group, host = handLayer, uid = entry.cardUid, homeScale = entry.scale or 1.09, x = entry.x, y = entry.y, rot = entry.rot,
        showX = event.played and 0 or entry.x,
        showY = event.played and 350 or entry.y + 54, dest = dest, kind = event.kind,
        elapsed = 0, duration = event.played and 1.02 or 0.48,
        rise = event.played and 0.17 or 0.1, release = event.played and 0.41 or 0.13, trail = {}, back = {} }
    self.lanes[lane] = f
    if dest then self:mountFlightEffects(f, tier) end
    self.p.nativeApi.setAsLastSibling(face)
    return true
end

function Flight:trim(handSize)
    for lane = math.max(1, 11 - handSize), LANES do
        self:finish(lane, true)
        if self.rm:getSlot("card_flight_" .. lane .. "_face") then return false end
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
    if #self.waitingDraws > 0 or next(self.draws) or next(self.pulses) then return true end
    for _, f in pairs(self.lanes) do
        if f.dest or f.elapsed < f.rise * f.duration then return true end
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
            if f.char then
                local burn = math.min(1, trip * 1.65)
                p:setVisible(f.char, burn > 0)
                p:setSize(f.char, 156, math.max(1, 216 * burn))
                p:setPos(f.char, 0, -108 + 108 * burn)
                p:setVisible(f.ember, burn > 0 and burn < 1)
                p:setSize(f.ember, 163, 14 + 5 * math.sin(t * 40))
                p:setPos(f.ember, 0, -108 + 216 * burn)
            end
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
    end
    return true
end

return Flight
