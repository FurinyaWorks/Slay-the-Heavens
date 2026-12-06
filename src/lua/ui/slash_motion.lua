-- All timing is relative to one authoritative damage event. The travelling blade and
-- contact cut share one rented root; replacing its facets never clones either actor.
local axes = require("content.data_art").slashBladeAxes
local Slash = {}
local min, max, sin, pi = math.min, math.max, math.sin, math.pi

local function clamp(t) return min(1, max(0, t)) end

local function bladeReady(hit, p)
    local facets = {}
    for i, axis in ipairs(axes) do
        local facet = p:child(hit.effect, "facet" .. i)
        p:setRotation(facet, axis[1], axis[2], axis[3])
        facets[i] = facet
    end
    hit.bladeFacets = facets
end

-- Reuse the curved blade's facets for one long tapered cut, a displaced edge,
-- reflected light and a short point flash. No secondary target receives a fabricated hit.
local contactInk = {
    {106091,  0,  0, 163, 19, 0.45, 0.85, 1.00, 0.72},
    {100004,  0,  0, 153,  6, 1.00, 0.98, 0.85, 1.00},
    {100004,-13, -5,  94,  3, 0.73, 0.94, 1.00, 0.90},
    {104003, 11,  1,  33, 29, 1.00, 1.00, 0.92, 0.96},
}
local function contactReady(hit, p)
    local slot = 0
    for i, facet in ipairs(hit.bladeFacets) do
        -- The two clipped brush controls retain their crop. Use only unclipped tips for highlights.
        local ink
        if i ~= 1 and i ~= 4 then
            slot = slot + 1
            ink = contactInk[slot]
        end
        p:setVisible(facet, ink ~= nil)
        if ink then
            p:setImage(facet, ink[1])
            p:setRotation(facet, 0, 0, 0)
            p:setPos(facet, ink[2], ink[3])
            p:setSize(facet, ink[4], ink[5])
            p:setImageColor(facet, ink[6], ink[7], ink[8], ink[9])
        end
    end
    hit.cutReady = true
end

function Slash.sample(motion, hit, source)
    local p, target, effect = motion.p, hit.actor, hit.effect
    local fromLeft = target.x >= source.x
    local direction = fromLeft and 1 or -1
    local upstroke = (hit.cue.beat or 1) % 2 == 1
    local rise = upstroke and 1 or -1
    if hit.cue.kind == "crescent" then
        if not hit.bladeFacets then bladeReady(hit, p) end
        if hit.elapsed < hit.at then
            local u = clamp(hit.elapsed / hit.at)
            local travel = u * (1.34 - 0.34 * u)
            local fromX = source.x + direction * 57
            local y = source.y + 13 + (target.y - source.y) * travel
            p:setPos(effect, fromX + (target.x + direction * 9 - fromX) * travel,
                y + rise * (upstroke and 27 or 39) * sin(pi * u))
            -- The return stroke cuts across the preceding plane.
            local roll = upstroke and (20 - 32 * u) or (-39 + 27 * u)
            p:setRotZ(effect, (fromLeft and 0 or 180) + direction * roll)
            p:setScale(effect, 0.70 + 0.33 * sin(pi * u * 0.75),
                0.54 + 0.54 * min(1, u * 3.5))
            return
        end
        if not hit.cutReady then contactReady(hit, p) end
    end
    local age = max(0, hit.elapsed - hit.at)
    local u = clamp(age / 0.19)
    local remaining = 1 - u
    -- Leave the receipt over the target after the blade has completely cleared.
    if remaining == 0 then
        motion.rm:retire(hit.cue.id)
        hit.effect = nil
        return
    end
    local angle = upstroke and 48 or -57
    local drift = (u - 0.25) * 35
    p:setPos(effect, target.x + direction * drift, target.y + 9 + rise * drift * 0.72)
    p:setRotZ(effect, fromLeft and angle or (180 - angle))
    local open = min(1, u * 5)
    p:setScale(effect, (0.53 + 0.59 * open) * (1 - 0.24 * u * u),
        (0.56 + 0.66 * open) * remaining * remaining)
end

return Slash
