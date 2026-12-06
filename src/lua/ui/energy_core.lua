-- 7-Element Energy Core & Elemental Card Trail Runtime Helper.
-- Single-source projection from compiled content.data_rules.theme.energyCores onto:
--   1. PageBattle/energyOrb (96x96 battle orb, active & 0-energy depleted states)
--   2. BattleCardTier{A,B,C} cp1_cost* + costText (36x36 card cost emblem + 2-3px drop shadow)
--   3. CardFlight elemental trail tinting (zero red fallback on Electro / other elements)
--   4. Inline 22x22 energy icon helper for card descriptions / detail panels.
-- Depends ONLY on content.data_rules (unidirectional DAG, zero lazy require).

local DataRules = require("content.data_rules")
local THEME = DataRules.theme or {}
local SPEC = THEME.energyCores or {}
local ELEMENTS = SPEC.elements or {}
local BINDINGS = SPEC.bindings or {}
local SIZES = SPEC.sizes or { battleOrb = 96, cardCost = 36, inlineIcon = 22 }
local CARD_SHADOW = SPEC.cardShadow or { spriteId = 106057, color = "#090C12", opacity = 0.68, size = 43 }
local INLINE_SPEC = SPEC.inlineIcon or { size = 22, glyphByElement = {} }

local EnergyCore = {}

local COLOR_CACHE = {}
local function hexColor(hex, alpha)
    local a = alpha == nil and 1 or alpha
    local key = tostring(hex or "#FFFFFF") .. ":" .. string.format("%.3f", a)
    local cached = COLOR_CACHE[key]
    if cached then return cached end
    local s = type(hex) == "string" and hex or "#FFFFFF"
    if s:sub(1, 1) == "#" and #s >= 7 then
        cached = {
            r = (tonumber(s:sub(2, 3), 16) or 255) / 255,
            g = (tonumber(s:sub(4, 5), 16) or 255) / 255,
            b = (tonumber(s:sub(6, 7), 16) or 255) / 255,
            a = a,
        }
    else
        cached = { r = 1, g = 1, b = 1, a = a }
    end
    COLOR_CACHE[key] = cached
    return cached
end

local SHADOW_COLOR = hexColor(CARD_SHADOW.color or "#090C12", CARD_SHADOW.opacity or 0.68)

local function setPart(p, ctrl, spriteId, x, y, w, h, rotZ, color)
    if not ctrl then return end
    p:setVisible(ctrl, true)
    p:setImage(ctrl, spriteId)
    p:setPos(ctrl, x, y)
    p:setSize(ctrl, w, h)
    p:setRotZ(ctrl, rotZ or 0)
    p:setImageColor(ctrl, color)
end

local function hidePart(p, ctrl)
    if ctrl then p:setVisible(ctrl, false) end
end

function EnergyCore.defaultElement()
    return BINDINGS.defaultElement or "geo"
end

function EnergyCore.getSpec(elementKey)
    local key = elementKey or EnergyCore.defaultElement()
    return ELEMENTS[key] or ELEMENTS.geo or next(ELEMENTS) and ELEMENTS[next(ELEMENTS)] or nil
end

function EnergyCore.resolveCharacterElement(charId)
    local map = BINDINGS.characterToElement or {}
    if charId and map[charId] then
        return map[charId]
    end
-- @FEATURE_START:ineffaCharacter
    if charId == "ineffa" or charId == "defect" then
        return "electro"
    end
-- @FEATURE_END:ineffaCharacter
    return EnergyCore.defaultElement()
end

function EnergyCore.resolveCardElement(card, charId)
    if type(card) == "table" then
        if card.element and ELEMENTS[card.element] then
            return card.element
        end
        local cls = card.class
        local clsMap = BINDINGS.classToElement or {}
        if cls and clsMap[cls] then
            return clsMap[cls]
        end
-- @FEATURE_START:ineffaCharacter
        if cls == "defect" or cls == "blue" then
            return "electro"
        end
-- @FEATURE_END:ineffaCharacter
        if cls == "ironclad" or cls == "red" then
            return "geo"
        end
    end
    return EnergyCore.resolveCharacterElement(charId)
end

function EnergyCore.trailColors(elementKey)
    local spec = EnergyCore.getSpec(elementKey)
    local primary = spec and spec.trailPrimary or "#FFD65A"
    local glow = spec and spec.trailGlow or "#D98412"
    return hexColor(primary, 1), hexColor(glow, 1)
end

function EnergyCore.inlineIconSpec(elementKey)
    local key = (elementKey and ELEMENTS[elementKey]) and elementKey or EnergyCore.defaultElement()
    local spec = EnergyCore.getSpec(key)
    local pal = spec and spec.palette or {}
    return {
        element = key,
        size = INLINE_SPEC.size or SIZES.inlineIcon or 22,
        glyphId = (INLINE_SPEC.glyphByElement and INLINE_SPEC.glyphByElement[key]) or 102005,
        color = hexColor(pal.coreTop or "#FFD44F", 1),
        rimColor = hexColor(pal.rimTop or "#F5C85E", 1),
        assetPath = spec and spec.assetPath or nil,
        digitOffsetYRatio = spec and spec.digitOffsetYRatio or 0,
    }
end

local HUD_SLOTS = {
    "aura", "rimA", "rimB", "rimC", "rimD",
    "coreA", "coreB", "coreC", "innerCore", "accentA",
}

local CARD_SLOTS = {
    "cp1_costRimA_0", "cp1_costRimB_0", "cp1_costRimC_0",
    "cp1_costRimD_0", "cp1_costCore_0",
}

local function resolveLayerColor(pal, colorKey, alpha)
    local hex = (pal and colorKey and pal[colorKey]) or colorKey or "#FFFFFF"
    return hexColor(hex, alpha == nil and 1 or alpha)
end

-- Apply exact 96x96 SSOT geometric layers & palette to PageBattle/energyOrb.
function EnergyCore.applyBattleOrb(p, orbCtrl, elementKey, energy, maxEnergy)
    if not orbCtrl then return end
    local spec = EnergyCore.getSpec(elementKey)
    if not spec then return end
    local depleted = (energy or 0) <= 0
    local pal = depleted and (spec.depleted or spec.palette) or spec.palette
    local size = SIZES.battleOrb or 96
    local s = size / 96

    local used = {}
    local layers = spec.hudLayers or {}
    for _, layer in ipairs(layers) do
        local slot = layer.slot
        if slot then
            used[slot] = true
            local ctrl = p:child(orbCtrl, slot)
            local alpha = depleted and (layer.depletedAlpha or layer.alpha or 1) or (layer.alpha or 1)
            setPart(
                p, ctrl,
                layer.sprite or 100001,
                (layer.x or 0) * s,
                (layer.y or 0) * s,
                (layer.w or 0) * s,
                (layer.h or 0) * s,
                layer.rot or 0,
                resolveLayerColor(pal, layer.color, alpha)
            )
        end
    end
    for _, slot in ipairs(HUD_SLOTS) do
        if not used[slot] then
            hidePart(p, p:child(orbCtrl, slot))
        end
    end

    local textCtrl = p:child(orbCtrl, "text")
    if textCtrl then
        local off = spec.hudDigitOffset
        local ox = off and ((off.x or 0) * s) or 0
        local oy = off and ((off.y or 0) * s) or (-(spec.digitOffsetYRatio or 0) * size)
        p:setPos(textCtrl, ox, oy)
        p:setFontColor(textCtrl, hexColor((pal and pal.text) or "#FFFFFF", 1))
        local eStr = tostring(math.floor((energy or 0) + 0.5))
        local mStr = tostring(math.floor((maxEnergy or 3) + 0.5))
        p:setText(textCtrl, eStr .. "/" .. mStr)
    end
end

local COST_CX = -66.916
local COST_CY = 94.91
local COST_TEXT_Y = 94.5

-- Apply exact 36x36 SSOT elemental layers + dark outer drop-shadow to a card's cost badge.
function EnergyCore.applyCardCost(p, cardCtrl, elementKey, hasCost)
    if not cardCtrl then return end
    local shadow = p:child(cardCtrl, "cp1_costShadow_0")
    local costText = p:child(cardCtrl, "costText")

    if hasCost == false then
        hidePart(p, shadow)
        for _, slot in ipairs(CARD_SLOTS) do
            hidePart(p, p:child(cardCtrl, slot))
        end
        if costText then p:setVisible(costText, false) end
        return
    end

    local spec = EnergyCore.getSpec(elementKey)
    if not spec then return end
    local pal = spec.palette
    local size = SIZES.cardCost or 36
    local s = size / 36
    local cx, cy = COST_CX, COST_CY

    local shadowSz = (CARD_SHADOW.size or 43) * s
    setPart(p, shadow, CARD_SHADOW.spriteId or 106057, cx, cy - 0.8 * s, shadowSz, shadowSz, 0, SHADOW_COLOR)

    local used = {}
    local layers = spec.cardLayers or {}
    for _, layer in ipairs(layers) do
        local slot = layer.slot
        if slot then
            used[slot] = true
            local ctrl = p:child(cardCtrl, slot)
            setPart(
                p, ctrl,
                layer.sprite or 100001,
                cx + (layer.x or 0) * s,
                cy + (layer.y or 0) * s,
                (layer.w or 0) * s,
                (layer.h or 0) * s,
                layer.rot or 0,
                resolveLayerColor(pal, layer.color, layer.alpha or 1)
            )
        end
    end
    for _, slot in ipairs(CARD_SLOTS) do
        if not used[slot] then
            hidePart(p, p:child(cardCtrl, slot))
        end
    end

    if costText then
        p:setVisible(costText, true)
        local off = spec.cardDigitOffset
        local ox = off and ((off.x or 0) * s) or 0
        local oy = off and ((off.y or 0) * s) or (-(spec.digitOffsetYRatio or 0) * size)
        p:setPos(costText, cx + ox, COST_TEXT_Y + oy)
    end
end

-- Raise cost emblem parts & costText & hit above a lazy-mounted blockedVeil so cost stays crisp.
function EnergyCore.raiseCardCostAboveVeil(p, cardCtrl)
    local api = p and p.nativeApi
    if not cardCtrl or not api or type(api.setAsLastSibling) ~= "function" then return end
    for _, name in ipairs({
        "cp1_costShadow_0", "cp1_costRimA_0", "cp1_costRimB_0",
        "cp1_costRimC_0", "cp1_costRimD_0", "cp1_costCore_0",
        "costText", "hit",
    }) do
        local ch = p:child(cardCtrl, name)
        if ch then api.setAsLastSibling(ch) end
    end
end

return EnergyCore
