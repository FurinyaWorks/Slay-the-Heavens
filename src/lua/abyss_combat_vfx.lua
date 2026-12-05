local M = {}
local styles = {
    slash_light = {0.18, 0xFFF4D2, 0xFF9E44, nil, 36, 148},
    slash_heavy = {0.26, 0xFFFFFF, 0xFF5A36, 0xFFB347, 52, 210, 4},
    blunt = {0.24, 0xFFE8A3, nil, 0xD9A441, nil, nil, 4},
    lightning = {0.22, 0xE6FAFF, 0x4FD8FF, nil, 36, 148},
    frost = {0.26, 0xE8F8FF, nil, nil, nil, nil, 6, 0x7CCBFF},
    dark = {0.28, 0xF2D6FF, nil, 0x9B5DE5},
}
local numberInk = {hp_damage=0xFF5247, block_absorbed=0x6FD0FF, block_broken=0xFFD166,
    heal=0x6BE675, block_gain=0x7CCBFF}
local shieldAngles = {-145, -110, -75, -45, -20, 15}
local shieldInk = {0x7CCBFF, 0xD9F2FF, 0x4A90D9}
local numberVx = {55, -55, 90, -90}

local function active(control, value)
    control:SetVisible(value)
    control:SetActive(value)
end

local function colour(platform, rgb, alpha)
    return platform.color(math.floor(rgb / 65536), math.floor(rgb / 256) % 256, rgb % 256,
        math.floor(255 * math.min(1, alpha)))
end

local function image(platform, box, ink, alpha, sx, sy)
    box:SetVisible(ink ~= nil)
    if not ink then return end
    box.imageColor = colour(platform, ink, alpha)
    box:SetLocalScale(sx, sy, 1)
end

local function impact(platform, slot, age)
    local p = age / slot.duration
    local q, alpha = 1 - (1 - p)^3, math.min(1, (1 - p) / 0.45)
    local cfg, box = slot.style, slot.box
    box:SetAnchoredPosition(slot.x, slot.y)
    image(platform, slot.slash, cfg[3], alpha, (cfg[5] or 0) + ((cfg[6] or 0) - (cfg[5] or 0)) * q, 1)
    image(platform, slot.core, cfg[2], alpha, 1, 1)
    local ring = 0.4 + 1.45 * q
    image(platform, slot.ring, cfg[4], alpha, ring, ring)
end

local function area(platform, slot, age)
    local p, box = age / slot.duration, slot.box
    box:SetAnchoredPosition(-260 + 780 * p, slot.y)
    image(platform, slot.band, slot.ink, 1 - p, 1, 1)
    image(platform, slot.halo, slot.glow, 1 - p, 1, 1)
end

local function shard(platform, slot, age)
    local box = slot.box
    box:SetAnchoredPosition(slot.x + slot.vx * age, slot.y + slot.vy * age - 340 * age^2)
    box.localRotationZ = slot.angle + slot.spin * age
    box.imageColor = colour(platform, slot.ink, (slot.duration - age) / 0.16)
end

local function number(platform, slot, age)
    local box, scale = slot.box, 1 + 0.45 * math.max(0, 1 - age / 0.10)
    box:SetAnchoredPosition(slot.x + slot.vx * age, slot.y + 165 * age - 210 * age^2)
    box:SetLocalScale(scale, scale, 1)
    local alpha = (slot.duration - age) / 0.22
    box.fontColor = colour(platform, slot.ink, alpha)
    box.outlineColor = colour(platform, 0x221820, alpha)
end

local function acquire(self, pool, index, duration, paint)
    local key = pool .. '/' .. index
    local slot = {box=self.root:GetChild(pool):GetChild(index), start=self.time, duration=duration, paint=paint}
    self.slots[key] = slot
    return slot
end

local function show(self, slot)
    slot.paint(self.platform, slot, 0)
    active(slot.box, true)
    if self.live then return end
    self.live = true
    active(self.root, true)
end

local function burst(self, x, y, count, angles, inks, duration)
    for i = 1, count do
        local p = (i - 1) / (count - 1)
        local angle = angles and angles[i] or (i - 1) * 360 / count
        local speed, radians = 180 + 140 * p, math.rad(angle)
        local slot = acquire(self, 'vfxShards', 'shard' .. self.shardIndex, duration, shard)
        self.shardIndex = self.shardIndex % 12 + 1
        slot.x, slot.y, slot.angle, slot.spin = x, y, angle, 240 + 180 * p
        -- Shield fan angles are clockwise in screen space. Native anchored Y points up.
        slot.vx, slot.vy = speed * math.cos(radians), -speed * math.sin(radians)
        slot.ink = inks[(i - 1) % #inks + 1]
        show(self, slot)
    end
end

function M:spawnImpact(x, y, style)
    if not self.root then return end
    local cfg = styles[style] or styles.slash_light
    local slot = acquire(self, 'vfxImpacts', 'impact' .. self.impactIndex, cfg[1], impact)
    self.impactIndex = self.impactIndex % 4 + 1
    slot.x, slot.y, slot.style = x, y, cfg
    slot.slash, slot.core, slot.ring = slot.box:GetChild('slash'), slot.box:GetChild('core'), slot.box:GetChild('ring')
    show(self, slot)
    if cfg[7] then burst(self, x, y, cfg[7], nil, {cfg[8] or cfg[4]}, cfg[1]) end
end

function M:spawnAoe(style)
    if not self.root then return end
    local slot = acquire(self, 'vfxAoe', 'sweep', 0.28, area)
    slot.band, slot.halo = slot.box:GetChild('band'), slot.box:GetChild('glow')
    slot.y = self.laneY
    slot.ink = style == 'lightning' and 0x6CE5FF or 0xFFE199
    slot.glow = style == 'lightning' and 0x6CE5FF or 0xFF7B3B
    show(self, slot)
end

function M:spawnBlockBreak(x, y)
    if self.root then burst(self, x, y, #shieldAngles, shieldAngles, shieldInk, 0.48) end
end

function M:spawnNumber(x, y, text, kind)
    if not self.root then return end
    local slot = acquire(self, 'vfxNumbers', 'num' .. self.numberIndex, 0.72, number)
    self.numberIndex = self.numberIndex % 8 + 1
    local fan = self.fan
    if fan and self.time - fan.time <= 0.25 then fan.index = fan.index % #numberVx + 1
    else fan = {index=1} end
    fan.time, self.fan = self.time, fan
    slot.x, slot.y, slot.vx, slot.ink = x, y, numberVx[fan.index], numberInk[kind]
    slot.box.text = text
    show(self, slot)
end

function M.hitstop(damage, broken, opts)
    if type(opts) == 'table' then
        local baseStop = opts.baseStop or 0
        if opts.blockedOnly and not broken then return 0 end
        if opts.lethal then return math.max(baseStop, 0.08) end
        if broken then return math.max(baseStop, 0.045) end
        if damage > 0 then
            return damage >= 15 and math.max(baseStop, 0.045) or baseStop
        end
        return 0
    end
    return (broken or damage >= 15) and 0.045 or 0
end

function M:shake(damage, broken, opts)
    local lethal = type(opts) == 'table' and opts.lethal == true
    local blockedOnly = type(opts) == 'table' and opts.blockedOnly == true
    if damage <= 0 and not broken and not lethal and not blockedOnly then return end
    local amp, duration = 5, 0.16
    if broken or lethal or damage >= 20 then amp, duration = 14, 0.30
    elseif damage >= 10 then amp, duration = 9, 0.22
    elseif blockedOnly then amp, duration = 3, 0.12 end
    local cur = self.shaker
    if cur then
        local elapsed = self.time - cur.start
        local remaining = cur.amp * math.max(0, 1 - elapsed / cur.duration)^2
        if remaining > amp then return end
    end
    self.shaker = {amp=amp, duration=duration, start=self.time}
end

function M:offset(reducedMotion)
    local s = self.shaker
    if not s or reducedMotion then return 0, 0 end
    local t = self.time - s.start
    local amp = s.amp * math.max(0, 1 - t / s.duration)^2
    return amp * math.sin(t * 95), amp * 0.65 * math.cos(t * 78)
end

function M:update(dt)
    self.time = self.time + dt
    local shake = self.shaker
    if shake and self.time - shake.start >= shake.duration then self.shaker = nil end
    for key, slot in pairs(self.slots) do
        local age = self.time - slot.start
        if age < slot.duration then slot.paint(self.platform, slot, age)
        else
            active(slot.box, false)
            self.slots[key] = nil
        end
    end
    if self.live and next(self.slots) == nil then
        active(self.root, false)
        self.live = false
    end
end

local function clear(self)
    self.slots, self.live, self.time, self.fan, self.shaker = {}, false, 0, nil, nil
    self.impactIndex, self.shardIndex, self.numberIndex = 1, 1, 1
end

function M:reset()
    for _, slot in pairs(self.slots) do active(slot.box, false) end
    if self.live then active(self.root, false) end
    clear(self)
    self.root = nil
end

function M:onEngineDestroy()
    clear(self)
    self.root = nil
end

function M.new(platform, laneY)
    local self = setmetatable({platform=platform, laneY=laneY}, {__index=M})
    clear(self)
    return self
end

return M
