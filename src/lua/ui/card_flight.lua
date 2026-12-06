-- A lane stays reserved until ResourceMgr confirms destruction of its entire group.
-- Two lanes, six trail segments each; card art always travels inside the original frame.
local Flight = {}
Flight.__index = Flight
local LANES, SEGMENTS = 2, 6
local destinations = {
    card_discarded = { x = 572, y = -20, pile = "discardPile" },
    card_exhausted = { x = 572, y = 56, pile = "exhaustPile" },
    power_played = { x = -320, y = 76, pile = "heroAnchor/heroPowers" },
}

function Flight.new(rm, projector)
    return setmetatable({ rm = rm, p = projector, lanes = {}, pulses = {} }, Flight)
end

local function position(f, t)
    if t < 0.28 then
        local k = 1 - (1 - t / 0.28)^3
        return f.x + (f.showX - f.x) * k, f.y + (f.showY - f.y) * k
    end
    local k = (t - 0.28) / 0.72
    return f.showX + (f.dest.x - f.showX) * k,
        f.showY + (f.dest.y - f.showY) * k + 4 * k * (1 - k) * 148
end

function Flight:receive(kind)
    self:pulse(destinations[kind])
end

function Flight:pulse(dest)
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

function Flight:clear()
    for i = 1, LANES do self:finish(i, false) end
    for ctrl in pairs(self.pulses) do self.p:setScale(ctrl, 1, 1, 1) end
    self.pulses = {}
end

function Flight:start(entry, event, handLayer, capacity, tier)
    local dest = destinations[event.kind]
    local lane
    for i = 1, math.min(capacity, LANES) do
        if self.rm:owned("card_flight_" .. i) == 0 then lane = i; break end
    end
    if not lane or tier == "C" then self:pulse(dest); return false end
    local group = "card_flight_" .. lane
    local face = self.rm:transferCard(entry, group)
    if not face then self:pulse(dest); return false end

    local f = { face = face, group = group, x = entry.x, y = entry.y, rot = entry.rot,
        showX = event.played and entry.x * 0.3 or entry.x,
        showY = event.played and 210 or entry.y + 54, dest = dest, kind = event.kind,
        elapsed = 0, duration = event.played and 0.63 or 0.44, trail = {}, back = {} }
    self.lanes[lane] = f
    local function part(id, parent, template)
        return self.rm:mount({ id = group .. id, group = group, scope = "battle", pageId = "PageBattle",
            templateId = template, parent = parent })
    end
    if event.kind == "card_discarded" then
        -- Three stacked shapes form an opaque bordered back with a gold compass seal.
        for i, layer in ipairs({ {158,218,0.81,0.64,0.38}, {147,207,0.14,0.19,0.24},
                {64,84,0.86,0.70,0.43,100004} }) do
            local ctrl = part("_back" .. i, face, "ArtPrimitiveRect")
            if ctrl then
                self.p:setSize(ctrl, layer[1], layer[2])
                self.p:setImageColor(ctrl, layer[3], layer[4], layer[5], 1)
                if layer[6] then self.p:setImage(ctrl, layer[6]) end
                f.back[#f.back + 1] = ctrl
            end
        end
    end
    for i = 1, tier == "A" and SEGMENTS or 3 do
        local dot = part("_trail" .. i, handLayer, "ArtPrimitiveRect")
        if dot then
            self.p:setImage(dot, 106056) -- same registered glow as the CP1 frame
            self.p:setImageColor(dot, 1, f.kind == "card_exhausted" and 0.42 or 0.83, 0.48, 0.88 - i * 0.09)
            f.trail[#f.trail + 1] = dot
        end
    end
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

function Flight:active()
    return next(self.lanes) ~= nil or next(self.pulses) ~= nil
end

function Flight:step(dt)
    if not self:active() then return false end
    local p = self.p
    for ctrl, remaining in pairs(self.pulses) do
        remaining = math.max(0, remaining - dt)
        local scale = 1 + 0.14 * remaining / 0.15
        p:setScale(ctrl, scale, scale, 1)
        self.pulses[ctrl] = remaining > 0 and remaining or nil
    end
    for lane, f in pairs(self.lanes) do
        f.elapsed = f.elapsed + dt
        local t = math.min(1, f.elapsed / f.duration)
        if t >= 1 then
            self:finish(lane, true)
        else
            local x, y = position(f, t)
            local trip = math.max(0, (t - 0.28) / 0.72)
            local scale = 1 + 0.10 * math.sin(t * math.pi) - 0.88 * trip
            local flip = f.kind == "card_discarded" and math.abs(math.cos(trip * math.pi)) or 1
            p:setPos(f.face, x, y)
            p:setScale(f.face, scale * math.max(0.02, flip), scale, 1)
            p:setRotZ(f.face, f.rot * (1 - t) + 30 * trip * trip)
            for _, back in ipairs(f.back) do p:setVisible(back, trip >= 0.5) end
            local prevX, prevY = x, y
            for i, dot in ipairs(f.trail) do
                local tailX, tailY = position(f, math.max(0, t - i * 0.024))
                local dx, dy = prevX - tailX, prevY - tailY
                local length = math.sqrt(dx * dx + dy * dy)
                p:setPos(dot, (prevX + tailX) / 2, (prevY + tailY) / 2)
                p:setSize(dot, length + 16, 17 - i * 1.6)
                p:setRotZ(dot, math.deg(math.atan(dy, dx)))
                p:setVisible(dot, length > 0.3)
                prevX, prevY = tailX, tailY
            end
        end
    end
    return true
end

return Flight
