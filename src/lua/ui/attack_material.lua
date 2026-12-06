-- All families share one four-control template and the existing Motion clock.
-- Parts are authored in local coordinates, with one target-aligned root per receipt.
local Material = {}
local gold = {1, .74, .28}
local ivory = {1, .97, .77}
local rust = {.72, .32, .12}
local blue = {.42, .78, 1}
local white = {.93, 1, 1}
local violet = {.69, .43, 1}
local red = {1, .38, .19}
local spec = {
    charge =     {{106056,55,55,0,0,0,blue},{100006,45,45,0,0,0,white},{100004,21,21,0,0,0,white}},
    geo =        {{100003,53,102,-13,-7,20,gold},{100003,21,91,-23,-5,20,ivory},{100003,31,60,23,-23,-23,rust}},
    blunt =      {{100006,105,48,0,-14,0,ivory},{106056,82,53,0,0,0,gold},{100004,42,60,5,3,16,white}},
    pierce =     {{106091,145,13,-24,0,0,gold},{100003,20,40,47,0,-90,ivory},{106091,73,3,-18,9,0,white}},
    projectile = {{105266,80,78,-9,0,48,white},{106056,38,30,13,0,0,blue},{100004,26,26,14,0,12,white}},
    burst =      {{106056,130,115,0,0,0,red},{100004,92,78,0,0,16,ivory},{100006,74,54,0,-8,0,gold}},
    wide =       {{106091,172,35,0,0,0,ivory},{106091,130,11,-9,9,6,gold},{106056,76,64,0,0,0,white}},
    lightning =  {{106091,1,12,0,0,0,blue},{106091,1,10,0,0,0,white},{106091,1,13,0,0,0,blue}},
    chain =      {{106091,1,15,0,0,0,violet},{106091,1,12,0,0,0,white},{106091,1,15,0,0,0,blue}},
    frost =      {{100003,23,94,0,8,-8,white},{100003,17,64,-26,-2,28,blue},{100003,16,70,24,1,-32,white}},
    poison =     {{106056,83,50,0,-12,0,{.41,.74,.23}},{100006,30,30,-18,8,0,{.64,.95,.31}},{100006,18,18,19,17,0,{.77,.5,.84}}},
    dark =       {{106056,106,106,0,0,0,violet},{100002,57,57,0,0,0,{.12,.07,.23}},{100006,74,48,0,0,28,violet}},
}
Material.contact = { poison=.12, charge=.10, geo=.16, blunt=.12, pierce=.17, projectile=.20, burst=.14,
    wide=.16, lightning=.15, chain=.15, frost=.16, dark=.20 }

-- Only connect recipients of the same actual multi-target orb; independent
-- slots in one turn have different discharge groups.
function Material.link(cues, actors, rm, p, page)
    local previous, waves = {}, {}
    for _, cue in ipairs(cues) do
-- @FEATURE_START:ineffaCharacter
        if cue.orbIndex then
            local icon = rm:get("BattleOrb_" .. cue.orbIndex)
            local host = p:child(page, "heroAnchor/orbArcHost")
            local hero = p:child(page, "heroAnchor")
            if icon and host and hero then
                cue.orbX = hero.anchoredPositionX + host.anchoredPositionX + icon.anchoredPositionX
                cue.orbY = hero.anchoredPositionY + host.anchoredPositionY + icon.anchoredPositionY
            end
        end
-- @FEATURE_END:ineffaCharacter
        local target = actors[cue.targetId]
        if target and cue.kind == "chain" then
            local key = cue.orbGroup or cue.id
            cue.linkFrom = previous[key]
            previous[key] = cue.targetId
        elseif target and cue.kind == "wide" then
            local key = tostring(cue.cardUid or cue.trigger) .. ":" .. tostring(cue.beat)
            local first = waves[key]
            if not first then
                waves[key] = cue
                cue.waveMin, cue.waveMax = target.x, target.x
            else
                first.waveMin, first.waveMax = math.min(first.waveMin,target.x), math.max(first.waveMax,target.x)
            end
        end
    end
end

local function build(hit, p)
    local cue = hit.cue
    local out = {}
    for i, row in ipairs(spec[cue.kind]) do
        local part = p:child(hit.effect, "ink" .. i)
        local tint = row[7]
        if cue.kind == "charge" and i ~= 3 then
            tint = cue.orbKind == "dark" and violet or cue.orbKind == "plasma" and gold or cue.orbKind == "frost" and white or blue
        end
        if cue.kind == "projectile" and cue.cardId == "hemokinesis" then tint = i == 3 and ivory or red end
-- @FEATURE_START:ineffaCharacter
        if cue.kind == "wide" and (cue.cardId == "hyperbeam" or cue.cardId == "sweeping_beam") then tint = i == 2 and violet or blue end
-- @FEATURE_END:ineffaCharacter
        p:setImage(part, row[1])
        p:setSize(part, row[2], row[3])
        p:setPos(part, row[4], row[5])
        p:setRotZ(part, row[6])
        p:setImageColor(part, tint[1], tint[2], tint[3], 1)
        out[i] = part
    end
    return out
end

local function segment(p, ctrl, ax, ay, bx, by, weight)
    local dx, dy = bx - ax, by - ay
    p:setPos(ctrl, (ax + bx) / 2, (ay + by) / 2)
    p:setSize(ctrl, math.sqrt(dx * dx + dy * dy) + 5, weight)
    p:setRotZ(ctrl, math.deg(math.atan(dy, dx)))
end

function Material.sample(hit, p, actors, t, tail)
    local cue, target, root = hit.cue, hit.actor, hit.effect
    local kind = cue.kind
    local parts = hit.materialParts or build(hit, p)
    hit.materialParts = parts
    local source = actors[cue.linkFrom or cue.sourceId] or target
    local u = math.min(1, t / hit.at)
    local sx, sy = source.x - target.x, source.y - target.y
    if cue.orbX and not cue.linkFrom then sx, sy = cue.orbX - target.x, cue.orbY - target.y end
    local fade = math.max(.015, 1 - tail)
    local pulse = math.sin(math.pi * math.min(1, tail * 1.7))
    if kind == "charge" then
        p:setPos(root, cue.orbX or target.x, cue.orbY or target.y + 82)
        local scale = (.12 + .9*u + .6*pulse) * fade
        p:setScale(root, scale, scale)
        p:setRotZ(parts[2], 90*tail)
    elseif kind == "lightning" or kind == "chain" then
        if not cue.linkFrom and not cue.orbX then sy = sy + (cue.orbMode and 82 or 32) end
        local x, y = sx * (1 - u), sy * (1 - u)
        local j = (cue.beat or 1) % 2 == 0 and -1 or 1
        local bend = (cue.orbMode == "evoke" and 43 or 28) * j
        local ax, ay = sx + (x-sx)*.38, sy + (y-sy)*.38 + bend*u
        local bx, by = sx + (x-sx)*.61, sy + (y-sy)*.61 - bend*.7*u
        local w = (cue.orbMode == "evoke" and 19 or 13) * fade
        segment(p, parts[1], sx, sy, ax, ay, w)
        segment(p, parts[2], ax, ay, bx, by, w*.8)
        segment(p, parts[3], bx, by, x, y, w)
    elseif kind == "pierce" or kind == "projectile" or kind == "dark" then
        local lift = kind == "pierce" and 0 or kind == "dark" and 48 or 88
        p:setPos(root, target.x + sx*(1-u), target.y + sy*(1-u) + lift*math.sin(math.pi*u))
        local angle = math.deg(math.atan(-sy + lift*math.pi*math.cos(math.pi*u), -sx))
        p:setRotZ(root, kind == "dark" and 180*u + 75*tail or angle)
        local scale = kind == "dark" and (.55 + .6*u + .36*pulse)*fade or (.6 + .5*u)*fade
        p:setScale(root, scale, scale)
    elseif kind == "geo" or kind == "frost" then
        local rise = math.min(1, u*u*(1 + .8*pulse))
        p:setPos(root, target.x, target.y - 65 + 53*rise + 20*tail)
        p:setScale(root, (.7 + .3*u)*fade, (.04 + rise)*fade)
    elseif kind == "wide" then
        local span = cue.waveMin and cue.waveMax - cue.waveMin or 0
        p:setPos(root, cue.waveMin and (cue.waveMin + cue.waveMax)/2 or target.x, target.y + 14*tail)
        p:setScale(root, (span/172 + .15 + u)*fade, (.25 + u + .7*pulse)*fade)
    elseif kind == "poison" then
        p:setPos(root, target.x, target.y + 10*u + 26*tail)
        p:setScale(root, (.45 + .6*u)*fade, (.35 + .7*u + .4*pulse)*fade)
    elseif kind == "blunt" then
        p:setPos(root, target.x, target.y - 18*tail)
        p:setScale(root, (.08 + u*u + .6*pulse)*fade, (.1 + u - .5*pulse)*fade)
    else
        p:setRotZ(root, 25*tail)
        local scale = (.08 + u*u + .55*pulse) * fade
        p:setScale(root, scale, scale)
    end
end
return Material
