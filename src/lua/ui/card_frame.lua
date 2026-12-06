-- Shared card frame painter for battle hand/foot and node (reward/shop/deck) cards.
-- Single-source projection from compiled content.data_rules.theme.cardFrame:
--   element/class body -> cp1 outer/body/bevel/shade (+ fallback art well)
--   rarity trims       -> cp1 frame*/banner*/plaque
--   card type          -> unchanged template geometry; cost core -> ui.energy_core
-- Recolours existing cp1_* parts only (zero widget growth), dirty-checked per control.

local EnergyCore = require("ui.energy_core")
local THEME = require("content.data_rules").theme

local CardFrame = {}

local function hexParts(hex)
    return tonumber(hex:sub(2, 3), 16) / 255, tonumber(hex:sub(4, 5), 16) / 255, tonumber(hex:sub(6, 7), 16) / 255
end

-- Body priority: colorless/status/curse > character/class override (Lumine ivory gold, Ineffa steel blue;
-- skipped when a card names its own element) > energy element.
-- The cost core always follows the element, so overrides never change the energy colour.
function CardFrame.resolve(card, charId)
    local palette = THEME.cardFrame or {}
    local bodies, rarities = palette.bodies or {}, palette.rarities or {}
    local backdrops = palette.backdrops or {}
    local kind = card.type == "attack" and "attack" or card.type == "power" and "power" or "skill"
    local element = EnergyCore.resolveCardElement(card, charId)
    local override = card.element == nil
        and ((palette.overrideClassBodies or {})[card.class] or (palette.characterBodies or {})[charId]) or nil
    local bodyKey = (palette.classBodies or {})[card.class] or override or element
    local rarityKey = type(card.rarity) == "string" and card.rarity:lower() or nil
    return {
        kind = kind,
        element = element,
        body = bodies[bodyKey] or bodies[palette.fallbackBody or "colorless"],
        rarity = (rarityKey and rarities[rarityKey]) or rarities[palette.fallbackRarity or "common"],
        backdrop = (card.backdrop and backdrops[card.backdrop])
            or backdrops[kind == "attack" and "attack" or kind == "power" and "power_buff" or "block"],
        hasCost = card.hasCost ~= false,
    }
end

-- cache: weak-keyed table owned by the view; skips repaint when nothing visible changed.
function CardFrame.paint(projector, cache, ctrl, card, charId)
    local r = CardFrame.resolve(card, charId)
    local previous = cache[ctrl]
    if previous and previous.body == r.body and previous.rarity == r.rarity and previous.kind == r.kind
        and previous.backdrop == r.backdrop and previous.hasCost == r.hasCost
        and previous.element == r.element then return end
    local body, rarity, backdrop = r.body or {}, r.rarity or {}, r.backdrop
    local tones = {
        portrait = (backdrop and backdrop.well) or body.artWell,
        portraitGlow = backdrop and backdrop.glow,
    }
    if r.kind == "power" and backdrop and backdrop.rim then
        tones.frameShadow = backdrop.rim
    end
    local glowAlpha = (backdrop and backdrop.glowAlpha) or (r.kind == "power" and 0.36 or 0.40)
    for _, part in ipairs(ctrl:GetChildren()) do
        local role = part.name:match("^cp1_(%a+)_")
        if role and role:sub(1, 4) ~= "cost" then
            local hex = tones[role] or body[role] or rarity[role]
            if hex then
                local red, green, blue = hexParts(hex)
                projector:setImageColor(part, red, green, blue, role == "portraitGlow" and glowAlpha or 1)
            end
        end
    end
    EnergyCore.applyCardCost(projector, ctrl, r.element, r.hasCost)
    cache[ctrl] = r
end

return CardFrame
