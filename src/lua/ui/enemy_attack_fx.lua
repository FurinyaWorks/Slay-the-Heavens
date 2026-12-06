-- Local geometry is authored facing right. Ranged effects orient to the actual source and victim.
-- One active root owns the three drawing controls through the ordinary VFX lease.
local Fx = {}
local min, max, sin, pi = math.min, math.max, math.sin, math.pi
local function clamp(t) return min(1, max(0, t)) end

local rect, oval, tooth, ring = 100001, 100002, 100003, 100006
local stroke, brush, comet, spark = 106091, 105013, 105266, 103046
local function part(image, x, y, w, h, angle, tint)
    return { image = image, x = x, y = y, w = w, h = h, angle = angle, tint = tint }
end

local profiles = {
    nip = { path = "pinch", at = .18,
        part(tooth, -8, 11, 18, 29, 162, 0xE6B575), part(tooth, 10, -9, 15, 23, -16, 0xFFF1BC), part(oval, 0, 0, 13, 10, 0, 0xB75E48) },
    peck = { path = "jab", at = .13,
        part(stroke, -25, 4, 48, 6, -13, 0xE0BA79), part(tooth, -2, 5, 18, 49, -78, 0xEAB453), part(tooth, 4, 0, 10, 34, -89, 0xFFE4A2) },
    stab = { path = "jab", at = .16,
        part(stroke, -40, 0, 90, 6, 0, 0xA1B1B7), part(tooth, -4, 1, 14, 73, -90, 0xD0D7D0), part(stroke, 0, 3, 57, 3, 0, 0xFFF2BC) },
    blade = { path = "cut", at = .17,
        part(brush, -5, 2, 103, 52, -27, 0xBC976B), part(stroke, 4, 3, 113, 8, -38, 0xFFF0C6), part(stroke, 11, -5, 55, 3, -42, 0xE2A667) },
    claw = { path = "cut", at = .14,
        part(brush, -15, 6, 72, 23, -53, 0xCE644F), part(brush, 1, 1, 84, 23, -53, 0xFFE0AA), part(brush, 16, -3, 70, 21, -53, 0xD98362) },
    spike = { path = "jab", at = .15,
        part(tooth, -10, 10, 16, 52, -63, 0x8C9CAA), part(tooth, 5, 0, 17, 65, -89, 0xD8E9DF), part(tooth, -11, -11, 14, 45, -110, 0x91A898) },
    ram = { path = "ram", at = .21,
        part(stroke, -25, 14, 76, 8, -8, 0xB6A481), part(stroke, -33, -8, 75, 6, 6, 0xEECE97), part(ring, 10, 1, 28, 76, 0, 0xF3D3A0) },
    dive = { path = "dive", at = .25,
        part(brush, -22, 6, 108, 39, -19, 0x669FAA), part(stroke, -14, -4, 114, 6, -16, 0xD4F4EF), part(tooth, 23, -5, 16, 44, -106, 0xD0B777) },
    crush = { path = "ground", at = .28,
        part(ring, 0, -28, 133, 27, 0, 0xDCA66E), part(tooth, -17, -7, 33, 65, 18, 0xA17A5B), part(tooth, 14, -5, 24, 79, -20, 0xF0CF96) },
    spin = { path = "spin", at = .19,
        part(ring, 0, 0, 119, 45, -24, 0x86B8BF), part(brush, -6, 3, 119, 43, 24, 0xC1E2DA), part(stroke, 12, -2, 94, 5, -31, 0xF6E6BF) },
    whip = { path = "whip", at = .22,
        part(stroke, -30, 7, 53, 11, 18, 0x80524A), part(stroke, 7, 6, 51, 8, -21, 0xD89778), part(stroke, 40, 0, 32, 4, 14, 0xF2C198) },
    beam = { path = "beam", at = .29,
        part(stroke, 0, 0, 100, 22, 0, 0xCB6F74), part(stroke, 0, 0, 100, 6, 0, 0xFFF0CC), part(ring, 46, 0, 9, 29, 0, 0xE88178) },
    flame = { path = "throw", at = .35,
        part(comet, -12, 5, 74, 37, -35, 0xD86735), part(oval, 9, 0, 36, 38, 0, 0xF39747), part(oval, 15, 2, 18, 19, 0, 0xFFDF9B) },
    acid = { path = "lob", at = .39,
        part(oval, -21, 7, 16, 11, 20, 0x8AA94A), part(oval, -6, 0, 32, 26, -12, 0xA9C455), part(oval, 6, 6, 14, 10, 15, 0xE4EF99) },
    hex = { path = "spell", at = .33,
        part(ring, 0, 0, 51, 51, 0, 0xB897D0), part(rect, 0, 0, 22, 22, 45, 0xB5A1DB), part(spark, 0, 0, 24, 42, -15, 0xE4DAF7) },
    drain = { path = "drain", at = .22,
        part(ring, 0, 0, 52, 46, -16, 0xB2709A), part(oval, 10, 2, 18, 18, 0, 0xE6A1B0), part(oval, -14, -3, 10, 10, 0, 0xB76779) },
    blast = { path = "burst", at = .28,
        part(ring, 0, 0, 110, 103, 0, 0xE67D57), part(brush, 0, 0, 88, 76, 15, 0xF2A44E), part(oval, 0, 0, 39, 42, 0, 0xFFE3A1) },
}
local overrides = {
    hexaghost = { flame = {0x64A58D, 0x7DC9A1, 0xDCF4B3}, blast = {0x67B497, 0xA3E2AE, 0xECFFCC} },
    awakened_one = { blast = {0x725B9B, 0xA68CBF, 0xDDCBE5}, acid = {0x725B81, 0x93809D, 0xC9AFCA} },
    bronze_orb = { beam = {0xC8A44F, 0xFFF3A1, 0xE9CA74} },
    automaton = { beam = {0xB67639, 0xFFF4B2, 0xF3BC5E} },
    donu = { beam = {0x63A492, 0xD7FFF7, 0x8ADCCB} },
    deca = { beam = {0x7297BF, 0xDAF1FF, 0xA7D8F5} },
}
local parts = {"trail", "edge", "core"}
function Fx.contact(style)
    return profiles[style] and profiles[style].at or .30
end
function Fx.pose(style)
    local p = profiles[style]
    local path = p and p.path
    if path == "dive" then return "dive" end
    if path == "beam" or path == "spell" or path == "throw" or path == "lob" or path == "drain" then return "cast" end
    if path == "ground" or path == "ram" or path == "burst" then return "heavy" end
    return "attack"
end
function Fx.bind(hit, p, source)
    local style = hit.cue.enemyStyle
    local profile = profiles[style]
    if not profile then return end
    hit.profile, hit.parts = profile, {}
    hit.origin = source or hit.actor
    local dx, dy = hit.actor.x - hit.origin.x, hit.actor.y - hit.origin.y
    hit.angle = math.deg(math.atan(dy, dx))
    hit.distance = math.sqrt(dx * dx + dy * dy)
    local colors = overrides[hit.cue.enemyId]
    for i, name in ipairs(parts) do
        local shape = profile[i]
        local ctrl = p:child(hit.effect, name)
        hit.parts[i] = ctrl
        p:setImage(ctrl, shape.image)
        p:setPos(ctrl, shape.x, shape.y)
        p:setSize(ctrl, shape.w, shape.h)
        p:setRotZ(ctrl, shape.angle)
        local tint = colors and colors[style] and colors[style][i] or shape.tint
        p:setImageColor(ctrl, math.floor(tint / 65536) / 255, math.floor(tint / 256) % 256 / 255, tint % 256 / 255, 1)
    end
end

function Fx.sample(hit, p, t, tail)
    local origin, target = hit.origin, hit.actor
    local path = hit.profile.path
    local lead = clamp(t / hit.at)
    local repeatTime = max(0, t - hit.at)
    local count = min(4, hit.cue.hitCount or 1)
    local beat = min(count - 1, math.floor(repeatTime / .13))
    local pulse = t < hit.at and 0 or clamp((repeatTime - beat * .13) / .24)
    local fade = t < hit.at and 1 or max(0, 1 - tail * tail)
    local x, y, angle = target.x, target.y, 0
    local sx, sy = 1, 1
    if path == "beam" then
        local reach = clamp((lead - .38) / .62)
        x, y = origin.x + (target.x - origin.x) * reach / 2, origin.y + (target.y - origin.y) * reach / 2
        angle, sx, sy = hit.angle, max(.035, hit.distance * reach / 100), .35 + sin(pi * lead) + .65 * (1 - pulse)
    elseif path == "throw" or path == "lob" or path == "spell" or path == "dive" then
        local travel = path == "dive" and lead * lead or lead
        local arc = path == "lob" and 83 or (path == "dive" and 75 or 18)
        x, y = origin.x + (target.x - origin.x) * travel, origin.y + (target.y - origin.y) * travel + arc * sin(pi * travel)
        angle = path == "spell" and 190 * lead + 80 * pulse or hit.angle
        sx, sy = .60 + .4 * lead + .65 * sin(pi * pulse), .60 + .4 * lead + .65 * sin(pi * pulse)
    elseif path == "drain" then
        x, y = target.x + (origin.x - target.x) * tail, target.y + (origin.y - target.y) * tail + 18 * sin(pi * tail)
        sx, sy = .5 + .5 * lead, .5 + .5 * lead
    elseif path == "whip" then
        angle = hit.angle - 34 * (1 - lead) + 12 * sin(pi * pulse)
        x = target.x - 26 * (1 - lead)
        sx, sy = .22 + .9 * lead, .6 + .55 * sin(pi * lead)
        p:setRotZ(hit.parts[2], -21 + 35 * sin(pi * (lead + pulse)))
    elseif path == "pinch" then
        p:setPos(hit.parts[1], -8, 11 + (1 - lead) * 19 + 5 * pulse)
        p:setPos(hit.parts[2], 10, -9 - (1 - lead) * 15 - 5 * pulse)
    elseif path == "ground" or path == "burst" then
        sx = t < hit.at and .16 + .26 * lead or .45 + 1.09 * pulse
        sy = path == "ground" and (.24 + .85 * sin(pi * lead / 2) - .4 * pulse) or sx
        y = target.y - (path == "ground" and 27 or 0)
    elseif path == "spin" or path == "cut" then
        angle = (path == "spin" and 122 or 39) * (lead + pulse - .9)
        x, y = target.x + 22 * (1 - lead) - 22 * pulse, target.y + 11 * (lead - pulse)
        sx, sy = .25 + .9 * lead, .55 + .5 * lead
    else -- narrow thrust and the broad compressed shoulder check
        angle = hit.angle
        local step = .62 + .38 * lead
        x, y = origin.x + (target.x-origin.x) * step, origin.y + (target.y-origin.y) * step
        sx, sy = .28 + 1.02 * lead - .3 * pulse, path == "ram" and .75 + .32 * pulse or 1
    end
    p:setPos(hit.effect, x, y)
    p:setRotZ(hit.effect, angle)
    p:setScale(hit.effect, max(.001, sx * fade), max(.001, sy * fade))
end
return Fx
