-- Pooled presentation-only combat VFX with verified Theme sprites, priority
-- eviction, quality-tier particle scaling, and zero idle native writes.
local Theme = require('abyss_theme')
local IM = Theme.image
local M = {}

local P = {LOW = 1, NORMAL = 2, HIGH = 3, CRITICAL = 4}
M.PRIORITY = P

local STYLES = {
    slash_light = {
        dur = 0.18, prio = P.HIGH,
        slashImg = IM.slashArc, slashInk = 0xFFAE48, slashRot = -28, s0 = 0.58, s1 = 1.32,
        coreImg = IM.glow, coreInk = 0xFFF4D2, c0 = 0.65, c1 = 1.05,
    },
    multi_slash = {
        dur = 0.16, prio = P.HIGH,
        slashImg = IM.slashArc, slashInk = 0xFFB84D, slashRot = -38, s0 = 0.56, s1 = 1.24,
        coreImg = IM.glow, coreInk = 0xFFF6DC, c0 = 0.58, c1 = 0.96,
    },
    geo_slam = {
        dur = 0.28, prio = P.CRITICAL,
        slashImg = IM.slashCrescent, slashInk = 0xFFE8A0, slashRot = 162, s0 = 0.92, s1 = 1.92,
        coreImg = IM.shatterBurst, coreInk = 0xFFFBE8, c0 = 0.88, c1 = 1.58,
        ringImg = IM.fissure, ringInk = 0xE6952E, r0 = 0.62, r1 = 2.00,
        shards = 4, shardInks = {0xFFE8A3, 0xF0B850, 0xD98528},
    },
    slash_heavy = {
        dur = 0.28, prio = P.CRITICAL,
        slashImg = IM.slashCrescent, slashInk = 0xFF7844, slashRot = 160, s0 = 0.95, s1 = 1.95,
        coreImg = IM.shatterBurst, coreInk = 0xFFFFFF, c0 = 0.92, c1 = 1.62,
        ringImg = IM.ringWide, ringInk = 0xFFB84D, r0 = 0.50, r1 = 2.15,
        shards = 4, shardInks = {0xFFB347, 0xFF6B3D},
    },
    blunt = {
        dur = 0.30, prio = P.CRITICAL,
        slashImg = IM.slamImpact, slashInk = 0xFFF0B4, slashRot = 0, s0 = 1.02, s1 = 2.02,
        coreImg = IM.shatterBurst, coreInk = 0xFFFFFF, c0 = 1.05, c1 = 1.75,
        ringImg = IM.fissure, ringInk = 0xE89428, r0 = 0.65, r1 = 2.15,
        shards = 4, shardInks = {0xFFF0B4, 0xF0B850, 0xD98528},
    },
    geo_charge = {
        dur = 0.18, prio = P.HIGH,
        coreImg = IM.glowTight, coreInk = 0xFFBE55, c0 = 0.55, c1 = 1.40,
        ringImg = IM.ringThin, ringInk = 0xFFE8A0, r0 = 1.65, r1 = 0.58,
    },
    block_gain = {
        dur = 0.26, prio = P.NORMAL,
        coreImg = IM.glow, coreInk = 0x9AD8FF, c0 = 0.72, c1 = 1.08, coreAlpha = 0.36,
        ringImg = IM.ringThin, ringInk = 0x7CCBFF, r0 = 1.38, r1 = 0.94,
    },
    block_break = {
        dur = 0.42, prio = P.CRITICAL,
        slashImg = IM.shieldBreak, slashInk = 0xD9F2FF, slashRot = 0, s0 = 0.74, s1 = 1.50,
        coreImg = IM.shatterBurst, coreInk = 0xE8F9FF, c0 = 0.65, c1 = 1.25,
        ringImg = IM.ringWide, ringInk = 0x5FA8E8, r0 = 0.55, r1 = 1.95,
    },
    buff = {
        dur = 0.34, prio = P.LOW, liftY = 34,
        slashImg = IM.twinkle, slashInk = 0xFFE28A, slashRot = 0, s0 = 0.52, s1 = 1.12,
        coreImg = IM.glow, coreInk = 0xE6A24A, c0 = 0.65, c1 = 1.15, coreAlpha = 0.40,
        ringImg = IM.ringWide, ringInk = 0xFFE082, r0 = 0.62, r1 = 1.22,
        shards = 2, shardInks = {0xFFE28A, 0xFFF4C4}, rise = true, decorative = true,
    },
    debuff = {
        dur = 0.34, prio = P.LOW, liftY = -18,
        slashImg = IM.orbDark, slashInk = 0xB884F0, slashRot = 0, s0 = 1.12, s1 = 0.62,
        coreImg = IM.glow, coreInk = 0x7A46B8, c0 = 0.85, c1 = 0.55, coreAlpha = 0.40,
        ringImg = IM.ringThin, ringInk = 0xA77BE0, r0 = 1.32, r1 = 0.68,
    },
    heal = {
        dur = 0.38, prio = P.NORMAL, liftY = 38,
        slashImg = IM.sparkle, slashInk = 0x9BFF9F, slashRot = 0, s0 = 0.54, s1 = 1.18,
        coreImg = IM.glow, coreInk = 0x6BE675, c0 = 0.68, c1 = 1.22, coreAlpha = 0.42,
        ringImg = IM.ringWide, ringInk = 0x6BE675, r0 = 0.55, r1 = 1.32,
        shards = 3, shardInks = {0x9BFF9F, 0x6BE675}, rise = true, decorative = true,
    },
    dot = {
        dur = 0.26, prio = P.LOW,
        coreImg = IM.glow, coreInk = 0x65D96E, c0 = 0.65, c1 = 1.05, coreAlpha = 0.48,
        ringImg = IM.ringThin, ringInk = 0x65D96E, r0 = 0.50, r1 = 1.16,
        shards = 2, shardInks = {0x65D96E, 0xA8F5AE}, rise = true, decorative = true,
    },
    lightning = {
        dur = 0.24, prio = P.HIGH,
        slashImg = IM.orbElectro, slashInk = 0x7CF0FF, slashRot = -15, s0 = 0.64, s1 = 1.36,
        coreImg = IM.shatterBurst, coreInk = 0xFFF8CC, c0 = 0.62, c1 = 1.18,
        ringImg = IM.ringThin, ringInk = 0xFFE470, r0 = 0.45, r1 = 1.52,
    },
    frost = {
        dur = 0.28, prio = P.NORMAL,
        slashImg = IM.orbCryo, slashInk = 0xD9F6FF, slashRot = 0, s0 = 0.64, s1 = 1.26,
        coreImg = IM.glow, coreInk = 0xE8F8FF, c0 = 0.72, c1 = 1.12, coreAlpha = 0.52,
        ringImg = IM.ringThin, ringInk = 0x7CCBFF, r0 = 0.48, r1 = 1.40,
        shards = 4, shardInks = {0x7CCBFF, 0xD9F6FF},
    },
    dark = {
        dur = 0.30, prio = P.HIGH,
        slashImg = IM.orbDark, slashInk = 0xBE70FF, slashRot = 0, s0 = 0.78, s1 = 1.42,
        coreImg = IM.shatterBurst, coreInk = 0xF2D6FF, c0 = 0.58, c1 = 1.18,
        ringImg = IM.ringThin, ringInk = 0x9B5DE5, r0 = 0.48, r1 = 1.62,
        shards = 4, shardInks = {0xBE70FF, 0x9B5DE5},
    },
    plasma = {
        dur = 0.30, prio = P.NORMAL,
        slashImg = IM.sparkle, slashInk = 0xFFE68A, slashRot = 0, s0 = 0.68, s1 = 1.42,
        coreImg = IM.glowWide, coreInk = 0xFF9E44, c0 = 0.75, c1 = 1.25, coreAlpha = 0.65,
        ringImg = IM.ringWide, ringInk = 0xFFE68A, r0 = 0.45, r1 = 1.62,
    },
    orb_channel = {
        dur = 0.26, prio = P.NORMAL,
        slashImg = IM.orbChannel, slashInk = 0x9CF3FF, slashRot = 0, s0 = 0.90, s1 = 0.44,
        coreImg = IM.glow, coreInk = 0xE8FAFF, c0 = 0.42, c1 = 0.78, coreAlpha = 0.58,
    },
    orb_evoke = {
        dur = 0.30, prio = P.CRITICAL,
        slashImg = IM.shatterBurst, slashInk = 0xFFF4CC, slashRot = 0, s0 = 0.52, s1 = 1.15,
        coreImg = IM.glowWide, coreInk = 0xFFFFFF, c0 = 0.56, c1 = 1.05, coreAlpha = 0.75,
        ringImg = IM.ringWide, ringInk = 0x7CF0FF, r0 = 0.42, r1 = 1.28,
    },
    orb_focus = {
        dur = 0.34, prio = P.NORMAL,
        slashImg = IM.orbChannel, slashInk = 0xC8FFF8, slashRot = 0, s0 = 0.80, s1 = 1.38,
        ringImg = IM.ringWide, ringInk = 0xC8FFF8, r0 = 0.70, r1 = 1.48,
    },
    death_dissolve = {
        dur = 0.46, prio = P.LOW,
        coreImg = IM.glow, coreInk = 0xFFE39A, c0 = 0.80, c1 = 1.25, coreAlpha = 0.52,
        ringImg = IM.ringWide, ringInk = 0xB0A4C8, r0 = 0.55, r1 = 1.42,
        shards = 4, shardInks = {0xFFE39A, 0xC8BDD8, 0x9B8FB8}, rise = true, decorative = true,
    },
}

local ORB_INKS = {
    lightning = {0x7CF0FF, 0xFFE470},
    frost = {0xD9F6FF, 0x60C0F8},
    dark = {0xBE70FF, 0x9B5DE5},
    plasma = {0xFFE68A, 0xFF882E},
}

local BOLT_STYLES = {
    lightning = {img = IM.fadeLine, halo = IM.glowWide, core = 0xFFF8CC, glow = 0x5CE8FF, prio = P.HIGH, travel = false, jitter = 6},
    dark = {img = IM.fadeLine, halo = IM.glowWide, core = 0xF2D6FF, glow = 0x9B5DE5, prio = P.HIGH, travel = false, jitter = 3},
    ranged_streak = {img = IM.fadeLine, halo = IM.glowWide, core = 0xFFF4D2, glow = 0x7CF0FF, prio = P.HIGH, travel = true, jitter = 0},
    geo_drop = {img = IM.beam, halo = IM.glowWide, core = 0xFFF2C2, glow = 0xD98528, prio = P.CRITICAL, travel = true, jitter = 0, vertical = true},
}

local NUMBER_INK = {
    hp_damage = 0xFF5247,
    block_absorbed = 0x6FD0FF,
    block_broken = 0xFFD166,
    heal = 0x6BE675,
    block_gain = 0x7CCBFF,
}
local NUMBER_PRIO = {
    hp_damage = P.HIGH,
    block_broken = P.CRITICAL,
    block_absorbed = P.NORMAL,
    heal = P.NORMAL,
    block_gain = P.NORMAL,
}
local SHIELD_ANGLES = {-145, -110, -75, -45, -20, 15}
local SHIELD_INK = {0x7CCBFF, 0xD9F2FF, 0x4A90D9}
local NUMBER_VX = {55, -55, 90, -90}

local function setActive(control, value)
    control:SetVisible(value)
    if type(control.SetActive) == 'function' then control:SetActive(value) end
end

local function colour(platform, rgb, alpha)
    return platform.color(
        math.floor(rgb / 65536),
        math.floor(rgb / 256) % 256,
        rgb % 256,
        math.floor(255 * math.max(0, math.min(1, alpha)))
    )
end

local function setSprite(platform, box, imgId)
    if not imgId or not platform.imageSource or type(box.SetImage) ~= 'function' then return end
    if box._vfxImg ~= imgId then
        box._vfxImg = imgId
        box:SetImage(platform.imageSource, imgId)
    end
end

local function paintLayer(platform, box, imgId, ink, alpha, sx, sy, rot)
    box:SetVisible(ink ~= nil)
    if not ink then return end
    setSprite(platform, box, imgId)
    box.imageColor = colour(platform, ink, alpha)
    box:SetLocalScale(sx, sy, 1)
    if rot ~= nil then box.localRotationZ = rot end
end

local function qualityTier(platform)
    local factory = platform and platform.visualQualityFactory
    if factory and type(factory.currentTier) == 'function' then
        return factory.currentTier() or 'A'
    end
    return platform and platform.qualityTier or 'A'
end

local function scaleShards(platform, count, decorative)
    if not count or count <= 0 then return 0 end
    local tier = qualityTier(platform)
    if tier == 'C' then return decorative and 0 or math.max(2, math.floor(count * 0.5)) end
    if tier == 'B' then return math.max(1, math.ceil(count * 0.67)) end
    return count
end

local function paintImpact(platform, slot, age)
    local p = math.min(1, age / slot.duration)
    local q = 1 - (1 - p)^3
    local alpha = math.min(1, (1 - p) / 0.45)
    local cfg = slot.style
    local lift = (cfg.liftY or 0) * q
    slot.box:SetAnchoredPosition(slot.x, slot.y + lift)
    local sScale = (cfg.s0 or 1) + ((cfg.s1 or 1) - (cfg.s0 or 1)) * q
    paintLayer(platform, slot.slash, slot.slashImg, slot.slashInk, alpha, sScale, sScale, slot.slashRot)
    local cScale = (cfg.c0 or 1) + ((cfg.c1 or 1) - (cfg.c0 or 1)) * q
    paintLayer(platform, slot.core, cfg.coreImg, slot.coreInk, alpha * (cfg.coreAlpha or 1), cScale, cScale)
    local rScale = (cfg.r0 or 0.45) + ((cfg.r1 or 1.6) - (cfg.r0 or 0.45)) * q
    paintLayer(platform, slot.ring, cfg.ringImg, slot.ringInk, alpha, rScale, rScale)
end

local function paintArea(platform, slot, age)
    local p = math.min(1, age / slot.duration)
    local arcY = slot.y + 18 * math.sin(p * math.pi)
    local sx = 1.15 + 0.45 * math.sin(p * math.pi)
    local sy = 0.78 + 0.24 * math.sin(p * math.pi)
    local alpha = math.min(1, (1 - p) / 0.35)
    slot.box:SetAnchoredPosition(-240 + 760 * p, arcY)
    -- 106090 crescent opens right in source art; 180deg puts the razor leading edge sweeping left-to-right.
    paintLayer(platform, slot.band, IM.slashCrescent, slot.ink, alpha, sx, sy, 174 + 16 * p)
    paintLayer(platform, slot.halo, IM.glowWide, slot.glow, alpha * 0.68, sx * 1.18, sy * 0.85, 0)
end

local function paintShard(platform, slot, age)
    local box = slot.box
    local grav = slot.gravity or 340
    box:SetAnchoredPosition(slot.x + slot.vx * age, slot.y + slot.vy * age - grav * age^2)
    box.localRotationZ = slot.angle + slot.spin * age
    box.imageColor = colour(platform, slot.ink, (slot.duration - age) / 0.16)
end

local function paintNumber(platform, slot, age)
    local box = slot.box
    local scale = 1 + 0.45 * math.max(0, 1 - age / 0.10)
    box:SetAnchoredPosition(slot.x + slot.vx * age, slot.y + 165 * age - 210 * age^2)
    box:SetLocalScale(scale, scale, 1)
    local alpha = (slot.duration - age) / 0.22
    box.fontColor = colour(platform, slot.ink, alpha)
    box.outlineColor = colour(platform, 0x221820, alpha)
end

local function paintBolt(platform, slot, age)
    local p = math.min(1, age / slot.duration)
    local cfg = slot.style
    local alpha = cfg.travel and math.min(1, (1 - p) / 0.28) or math.min(1, (1 - p) / 0.42)
    local dx, dy = slot.tx - slot.sx, slot.ty - slot.sy
    local dist = math.max(24, math.sqrt(dx * dx + dy * dy))
    local angle = math.deg(math.atan(dy, dx))
    local cx, cy, lenScale
    if cfg.travel then
        local ease = p * p * (3 - 2 * p)
        cx, cy = slot.sx + dx * ease, slot.sy + dy * ease
        lenScale = cfg.vertical and 0.95 or math.max(0.55, math.min(1.4, dist / 260))
    else
        local jitter = (cfg.jitter or 0) * math.sin(age * 95 + slot.seed)
        local nx, ny = -dy / dist, dx / dist
        cx, cy = (slot.sx + slot.tx) * 0.5 + nx * jitter, (slot.sy + slot.ty) * 0.5 + ny * jitter
        lenScale = math.max(0.5, dist / 150)
    end
    slot.box:SetAnchoredPosition(cx, cy)
    if cfg.vertical then
        paintLayer(platform, slot.streak, cfg.img, cfg.core, alpha, 1.15, 1.85, 0)
        paintLayer(platform, slot.halo, cfg.halo, cfg.glow, alpha * 0.75, 1.25, 1.65, 0)
    elseif cfg.travel then
        paintLayer(platform, slot.streak, cfg.img, cfg.core, alpha, lenScale * 1.15, 0.62, angle)
        paintLayer(platform, slot.halo, cfg.halo, cfg.glow, alpha * 0.65, lenScale * 1.25, 0.78, angle)
    else
        local pulse = 0.55 + 0.30 * math.abs(math.sin(age * 85))
        paintLayer(platform, slot.streak, cfg.img, cfg.core, alpha, lenScale, pulse, angle)
        paintLayer(platform, slot.halo, cfg.halo, cfg.glow, alpha * 0.74, lenScale * 1.04, pulse * 1.45, angle)
    end
end

local function pickSlotIndex(self, pool, prefix, cap, priority)
    local cursor = self.cursors[pool] or 1
    for offset = 0, cap - 1 do
        local idx = (cursor + offset - 1) % cap + 1
        if not self.slots[pool .. '/' .. prefix .. idx] then
            self.cursors[pool] = idx % cap + 1
            return idx
        end
    end
    local bestIdx, bestPrio, bestProgress = nil, priority + 1, -1
    for offset = 0, cap - 1 do
        local idx = (cursor + offset - 1) % cap + 1
        local existing = self.slots[pool .. '/' .. prefix .. idx]
        local progress = existing.duration > 0 and ((self.time - existing.start) / existing.duration) or 1
        if existing.priority <= priority and (existing.priority < bestPrio
            or (existing.priority == bestPrio and progress > bestProgress)) then
            bestIdx, bestPrio, bestProgress = idx, existing.priority, progress
        end
    end
    if bestIdx then self.cursors[pool] = bestIdx % cap + 1 end
    return bestIdx
end

local function syncPoolCounters(self)
    self.impactIndex = self.cursors.vfxImpacts or 1
    self.shardIndex = self.cursors.vfxShards or 1
    self.numberIndex = self.cursors.vfxNumbers or 1
    self.boltIndex = self.cursors.vfxBolts or 1
end

local function acquire(self, pool, prefix, cap, duration, paint, priority)
    local okPool, container = pcall(self.root.GetChild, self.root, pool)
    if not okPool or not container then return nil end
    local slotName
    if cap == 1 then
        slotName = prefix
    else
        local idx = pickSlotIndex(self, pool, prefix, cap, priority or P.NORMAL)
        if not idx then return nil end
        slotName = prefix .. idx
    end
    syncPoolCounters(self)
    local okChild, box = pcall(container.GetChild, container, slotName)
    if not okChild or not box then return nil end
    local key = pool .. '/' .. slotName
    local slot = {box = box, start = self.time, duration = duration, paint = paint, priority = priority or P.NORMAL}
    self.slots[key] = slot
    return slot
end

local function show(self, slot)
    if not slot then return end
    slot.paint(self.platform, slot, 0)
    setActive(slot.box, true)
    if self.live then return end
    self.live = true
    setActive(self.root, true)
end

local function burst(self, x, y, count, angles, inks, duration, priority, rise, decorative)
    local actual = scaleShards(self.platform, count, decorative)
    if actual <= 0 then return end
    for i = 1, actual do
        local p = actual > 1 and (i - 1) / (actual - 1) or 0.5
        local angle = angles and angles[i] or (rise and (-125 + 70 * p) or (i - 1) * 360 / actual)
        local speed = rise and (85 + 55 * p) or (180 + 140 * p)
        local radians = math.rad(angle)
        local slot = acquire(self, 'vfxShards', 'shard', 12, duration, paintShard, priority or P.NORMAL)
        if not slot then break end
        slot.x, slot.y, slot.angle, slot.spin = x, y, angle, 240 + 180 * p
        if rise then
            slot.vx, slot.vy, slot.gravity = (p - 0.5) * 90, speed, -95
        else
            -- Shield fan angles are clockwise in screen space. Native anchored Y points up.
            slot.vx, slot.vy, slot.gravity = speed * math.cos(radians), -speed * math.sin(radians), 340
        end
        slot.ink = inks[(i - 1) % #inks + 1]
        show(self, slot)
    end
end

function M:spawnImpact(x, y, style, opts)
    if not self.root then return end
    local cfg = STYLES[style] or STYLES.slash_light
    local o = type(opts) == 'table' and opts or {}
    local prio = o.priority or cfg.prio or P.HIGH
    local slot = acquire(self, 'vfxImpacts', 'impact', 4, cfg.dur, paintImpact, prio)
    if not slot then return end
    slot.x, slot.y, slot.style = x, y, cfg
    slot.slash = slot.box:GetChild('slash')
    slot.core = slot.box:GetChild('core')
    slot.ring = slot.box:GetChild('ring')
    slot.slashImg = cfg.slashImg
    slot.slashInk = o.tint or cfg.slashInk
    slot.coreInk = o.coreTint or cfg.coreInk
    slot.ringInk = o.ringTint or cfg.ringInk
    slot.slashRot = cfg.slashRot
    if style == 'multi_slash' and (o.hitIndex or 1) % 2 == 0 then
        slot.slashImg, slot.slashRot = IM.slashClaw, 32
    elseif o.fromEnemy and slot.slashRot then
        slot.slashRot = -180 - slot.slashRot
    end
    show(self, slot)
    local shards = o.shards or cfg.shards
    if shards and shards > 0 then
        local shardPrio = prio >= P.CRITICAL and P.NORMAL or P.LOW
        burst(self, x, y, shards, nil, o.shardInks or cfg.shardInks or {slot.ringInk or slot.coreInk or 0xFFE8A3},
            cfg.dur, shardPrio, cfg.rise, cfg.decorative)
    end
end

function M:spawnAoe(style)
    if not self.root then return end
    local slot = acquire(self, 'vfxAoe', 'sweep', 1, 0.28, paintArea, P.HIGH)
    if not slot then return end
    slot.band, slot.halo = slot.box:GetChild('band'), slot.box:GetChild('glow')
    slot.y = self.laneY
    slot.ink = style == 'lightning' and 0x6CE5FF or 0xFFE199
    slot.glow = style == 'lightning' and 0x6CE5FF or 0xFF7B3B
    show(self, slot)
end

function M:spawnBlockBreak(x, y)
    if not self.root then return end
    self:spawnImpact(x, y, 'block_break', {priority = P.CRITICAL})
    burst(self, x, y, #SHIELD_ANGLES, SHIELD_ANGLES, SHIELD_INK, 0.48, P.CRITICAL, false, false)
end

function M:spawnBolt(sx, sy, tx, ty, style, duration)
    if not self.root then return end
    local cfg = BOLT_STYLES[style] or BOLT_STYLES.lightning
    local slot = acquire(self, 'vfxBolts', 'bolt', 3, duration or 0.22, paintBolt, cfg.prio)
    if not slot then return end
    slot.sx, slot.sy, slot.tx, slot.ty = sx, sy, tx, ty
    slot.style, slot.seed = cfg, self.time * 13 + sx * 0.1
    slot.streak, slot.halo = slot.box:GetChild('streak'), slot.box:GetChild('halo')
    show(self, slot)
end

function M:spawnOrbChannel(x, y, kind)
    if not self.root then return end
    local inks = ORB_INKS[kind] or ORB_INKS.lightning
    self:spawnImpact(x, y, 'orb_channel', {tint = inks[1], coreTint = inks[2], priority = P.NORMAL})
    burst(self, x, y, 3, nil, inks, 0.28, P.LOW, true, true)
end

function M:spawnOrbPulse(x, y, kind)
    if not self.root then return end
    self:spawnImpact(x, y, STYLES[kind] and kind or 'lightning', {priority = P.NORMAL})
end

function M:spawnOrbEvoke(x, y, kind)
    if not self.root then return end
    local inks = ORB_INKS[kind] or ORB_INKS.lightning
    self:spawnImpact(x, y, 'orb_evoke', {tint = inks[1], ringTint = inks[2], priority = P.CRITICAL})
    burst(self, x, y, 4, nil, inks, 0.34, P.NORMAL, false, false)
end

function M:spawnOrbFocus(x, y, positive)
    if not self.root then return end
    local ink = positive and 0xC8FFF8 or 0xB688E8
    self:spawnImpact(x, y, 'orb_focus', {tint = ink, ringTint = ink, priority = P.NORMAL})
end

function M:spawnDeathDissolve(x, y)
    if not self.root then return end
    self:spawnImpact(x, y, 'death_dissolve', {priority = P.LOW})
end

function M:spawnNumber(x, y, text, kind, opts)
    if not self.root then return end
    local prio = (type(opts) == 'table' and opts.priority) or NUMBER_PRIO[kind] or P.NORMAL
    local slot = acquire(self, 'vfxNumbers', 'num', 8, 0.72, paintNumber, prio)
    if not slot then return end
    local fan = self.fan
    if fan and self.time - fan.time <= 0.25 then fan.index = fan.index % #NUMBER_VX + 1
    else fan = {index = 1} end
    fan.time, self.fan = self.time, fan
    slot.x, slot.y, slot.vx, slot.ink = x, y, NUMBER_VX[fan.index], NUMBER_INK[kind] or 0xFFFFFF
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
    self.shaker = {amp = amp, duration = duration, start = self.time}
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
            setActive(slot.box, false)
            self.slots[key] = nil
        end
    end
    if self.live and next(self.slots) == nil then
        setActive(self.root, false)
        self.live = false
    end
end

local function clear(self)
    self.slots, self.live, self.time, self.fan, self.shaker = {}, false, 0, nil, nil
    self.cursors = {vfxImpacts = 1, vfxShards = 1, vfxNumbers = 1, vfxBolts = 1, vfxAoe = 1}
    syncPoolCounters(self)
end

function M:reset()
    for _, slot in pairs(self.slots) do setActive(slot.box, false) end
    if self.live then setActive(self.root, false) end
    clear(self)
    self.root = nil
end

function M:onEngineDestroy()
    clear(self)
    self.root = nil
end

function M.new(platform, laneY)
    local self = setmetatable({platform = platform, laneY = laneY}, {__index = M})
    clear(self)
    return self
end

return M
