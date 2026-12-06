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
local DEPLETED_SPEC = SPEC.depletedSpec or { auraOpacity = 0.14 }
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
local ORB_SHADOW_COLOR = hexColor("#090C12", 0.56)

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

-- Apply exact 96x96 native geometric silhouette & palette to PageBattle/energyOrb.
function EnergyCore.applyBattleOrb(p, orbCtrl, elementKey, energy, maxEnergy)
    if not orbCtrl then return end
    local spec = EnergyCore.getSpec(elementKey)
    if not spec then return end
    local depleted = (energy or 0) <= 0
    local pal = depleted and (spec.depleted or spec.palette) or spec.palette
    local shape = spec.shape or "hex_pointed"
    local size = SIZES.battleOrb or 96
    local s = size / 96

    local aura = p:child(orbCtrl, "aura")
    local rimA = p:child(orbCtrl, "rimA")
    local rimB = p:child(orbCtrl, "rimB")
    local rimC = p:child(orbCtrl, "rimC")
    local rimD = p:child(orbCtrl, "rimD")
    local coreA = p:child(orbCtrl, "coreA")
    local coreB = p:child(orbCtrl, "coreB")
    local coreC = p:child(orbCtrl, "coreC")
    local innerCore = p:child(orbCtrl, "innerCore")
    local accentA = p:child(orbCtrl, "accentA")
    local textCtrl = p:child(orbCtrl, "text")

    setPart(p, aura, 106057, 0, 0, 128 * s, 128 * s, 0,
        hexColor(pal.aura, depleted and (DEPLETED_SPEC.auraOpacity or 0.14) or 0.36))

    local cRimTop = hexColor(pal.rimTop, 1)
    local cRimMid = hexColor(pal.rimMid, 1)
    local cRimBot = hexColor(pal.rimBot, 1)
    local cCoreTop = hexColor(pal.coreTop, 1)
    local cCoreMid = hexColor(pal.coreMid, 1)
    local cCoreBot = hexColor(pal.coreBot, 1)
    local accAlphaA = depleted and 0.42 or 0.88
    local cAccA = hexColor(pal.accentA, accAlphaA)

    if shape == "hex_pointed" then
        -- Pointed-top regular hexagon (Geo): vertical left/right sides, sharp top/bottom vertices.
        setPart(p, rimA, 100001, 0, 0, 83.2 * s, 48.6 * s, 0, cRimMid)
        setPart(p, rimB, 100003, 0, 36.0 * s, 83.2 * s, 24.0 * s, 0, cRimTop)
        setPart(p, rimC, 100003, 0, -36.0 * s, 83.2 * s, 24.0 * s, 180, cRimBot)
        hidePart(p, rimD)
        setPart(p, coreA, 100001, 0, 0, 73.0 * s, 42.8 * s, 0, cCoreMid)
        setPart(p, coreB, 100003, 0, 31.6 * s, 73.0 * s, 21.1 * s, 0, cCoreTop)
        setPart(p, coreC, 100003, 0, -31.6 * s, 73.0 * s, 21.1 * s, 180, cCoreBot)
        setPart(p, innerCore, 100002, 0, -1 * s, 54 * s, 54 * s, 0, hexColor(pal.innerCore, 0.78))
        setPart(p, accentA, 100003, -16 * s, 22 * s, 28 * s, 9 * s, 30, hexColor(pal.accentA, depleted and 0.34 or 0.76))
    elseif shape == "chamfered_square" then
        -- Chamfered-corner octagonal square (Electro): 4 flat sides + 4 crisp 45-degree corner chamfers.
        -- Union of coreA (88x58) + coreB (58x88) + coreC (74x74) leaves an exact ~3.5px metallic rim on all 8 edges!
        setPart(p, rimA, 100001, 0, 0, 96 * s, 61 * s, 0, cRimMid)
        setPart(p, rimB, 100001, 0, 0, 61 * s, 96 * s, 0, cRimTop)
        setPart(p, rimC, 100001, 0, 0, 24.8 * s, 111.0 * s, 45, cRimTop)
        setPart(p, rimD, 100001, 0, 0, 24.8 * s, 111.0 * s, -45, cRimBot)
        setPart(p, coreA, 100001, 0, 0, 88 * s, 58 * s, 0, cCoreMid)
        setPart(p, coreB, 100001, 0, 0, 58 * s, 88 * s, 0, cCoreMid)
        setPart(p, coreC, 100001, 0, 0, 74 * s, 74 * s, 0, cCoreTop)
        setPart(p, innerCore, 100002, 0, 0, 65 * s, 65 * s, 0, hexColor(pal.innerCore, 0.96))
        setPart(p, accentA, 100004, -23 * s, 25 * s, 32 * s, 13 * s, 42, cAccA)
    elseif shape == "circle" then
        setPart(p, rimA, 100002, 0, 0, 96 * s, 96 * s, 0, cRimMid)
        setPart(p, rimB, 100002, 0, 0, 91 * s, 91 * s, 0, cRimTop)
        hidePart(p, rimC); hidePart(p, rimD)
        setPart(p, coreA, 100002, 0, 0, 86 * s, 86 * s, 0, cCoreMid)
        setPart(p, coreB, 100002, -3 * s, 3 * s, 77 * s, 77 * s, 0, cCoreTop)
        hidePart(p, coreC)
        setPart(p, innerCore, 100002, 0, 0, 64 * s, 64 * s, 0, hexColor(pal.innerCore, 0.94))
        setPart(p, accentA, 100004, -24 * s, 24 * s, 32 * s, 13 * s, 45, cAccA)
    elseif shape == "rounded_triangle" then
        setPart(p, rimA, 100003, 0, 2 * s, 92 * s, 84 * s, 0, cRimMid)
        setPart(p, rimB, 100002, 0, 39 * s, 16 * s, 16 * s, 0, cRimTop)
        setPart(p, rimC, 100002, -41 * s, -35 * s, 18 * s, 18 * s, 0, cRimBot)
        setPart(p, rimD, 100002, 41 * s, -35 * s, 18 * s, 18 * s, 0, cRimBot)
        setPart(p, coreA, 100003, 0, 1 * s, 80 * s, 73 * s, 0, cCoreMid)
        setPart(p, coreB, 100002, -35 * s, -31 * s, 14 * s, 14 * s, 0, cCoreBot)
        setPart(p, coreC, 100002, 35 * s, -31 * s, 14 * s, 14 * s, 0, cCoreBot)
        setPart(p, innerCore, 100002, 0, -10 * s, 48 * s, 48 * s, 0, hexColor(pal.innerCore, 0.92))
        setPart(p, accentA, 100004, -16 * s, 14 * s, 28 * s, 10 * s, 60, cAccA)
    elseif shape == "teardrop" then
        setPart(p, rimA, 100002, 0, -11 * s, 76 * s, 76 * s, 0, cRimMid)
        setPart(p, rimB, 100003, 0, 21 * s, 69 * s, 52 * s, 0, cRimTop)
        hidePart(p, rimC); hidePart(p, rimD)
        setPart(p, coreA, 100002, 0, -11 * s, 68 * s, 68 * s, 0, cCoreMid)
        setPart(p, coreB, 100003, 0, 19 * s, 61 * s, 46 * s, 0, cCoreTop)
        hidePart(p, coreC)
        setPart(p, innerCore, 100002, 0, -12 * s, 52 * s, 52 * s, 0, hexColor(pal.innerCore, 0.92))
        setPart(p, accentA, 100004, -17 * s, 10 * s, 26 * s, 10 * s, 60, cAccA)
    elseif shape == "diamond" then
        setPart(p, rimA, 100004, 0, 0, 94 * s, 96 * s, 0, cRimTop)
        hidePart(p, rimB); hidePart(p, rimC); hidePart(p, rimD)
        setPart(p, coreA, 100004, 0, 0, 84 * s, 86 * s, 0, cCoreMid)
        setPart(p, coreB, 100003, 0, 21.5 * s, 84 * s, 43 * s, 0, cCoreTop)
        setPart(p, coreC, 100003, 0, -21.5 * s, 84 * s, 43 * s, 180, cCoreBot)
        setPart(p, innerCore, 100004, 0, 0, 56 * s, 58 * s, 0, hexColor(pal.innerCore, 0.90))
        setPart(p, accentA, 100004, -16 * s, 20 * s, 26 * s, 10 * s, 45, cAccA)
    else -- pinwheel_4 (Anemo)
        setPart(p, rimA, 100002, 0, 22 * s, 48 * s, 52 * s, 0, cRimTop)
        setPart(p, rimB, 100002, 0, -22 * s, 48 * s, 52 * s, 0, cRimBot)
        setPart(p, rimC, 100002, -22 * s, 0, 52 * s, 48 * s, 0, cRimMid)
        setPart(p, rimD, 100002, 22 * s, 0, 52 * s, 48 * s, 0, cRimMid)
        setPart(p, coreA, 100002, 0, 21 * s, 40 * s, 44 * s, 0, cCoreTop)
        setPart(p, coreB, 100002, 0, -21 * s, 40 * s, 44 * s, 0, cCoreBot)
        setPart(p, coreC, 100002, 0, 0, 82 * s, 40 * s, 0, cCoreMid)
        setPart(p, innerCore, 100002, 0, 0, 52 * s, 52 * s, 0, hexColor(pal.innerCore, 0.92))
        setPart(p, accentA, 100004, -10 * s, 26 * s, 24 * s, 10 * s, 25, cAccA)
    end

    if textCtrl then
        local offsetY = -(spec.digitOffsetYRatio or 0) * size
        p:setPos(textCtrl, 0, offsetY)
        p:setFontColor(textCtrl, hexColor(pal.text or "#FFFFFF", 1))
        local eStr = tostring(math.floor((energy or 0) + 0.5))
        local mStr = tostring(math.floor((maxEnergy or 3) + 0.5))
        p:setText(textCtrl, eStr .. "/" .. mStr)
    end
end

local COST_CX = -66.916
local COST_CY = 94.91
local COST_TEXT_Y = 94.5

-- Apply exact 36x36 native elemental silhouette + dark outer drop-shadow to a card's cost badge.
function EnergyCore.applyCardCost(p, cardCtrl, elementKey, hasCost)
    if not cardCtrl then return end
    local shadow = p:child(cardCtrl, "cp1_costShadow_0")
    local rimA = p:child(cardCtrl, "cp1_costRimA_0")
    local rimB = p:child(cardCtrl, "cp1_costRimB_0")
    local rimC = p:child(cardCtrl, "cp1_costRimC_0")
    local rimD = p:child(cardCtrl, "cp1_costRimD_0")
    local core = p:child(cardCtrl, "cp1_costCore_0")
    local costText = p:child(cardCtrl, "costText")

    if hasCost == false then
        hidePart(p, shadow)
        hidePart(p, rimA); hidePart(p, rimB); hidePart(p, rimC); hidePart(p, rimD)
        hidePart(p, core)
        if costText then p:setVisible(costText, false) end
        return
    end

    local spec = EnergyCore.getSpec(elementKey)
    if not spec then return end
    local pal = spec.palette
    local shape = spec.shape or "hex_pointed"
    local size = SIZES.cardCost or 36
    local s = size / 36
    local cx, cy = COST_CX, COST_CY

    local shadowSz = (CARD_SHADOW.size or 43) * s
    setPart(p, shadow, CARD_SHADOW.spriteId or 106057, cx, cy - 0.8 * s, shadowSz, shadowSz, 0, SHADOW_COLOR)

    local cRimTop = hexColor(pal.rimTop, 1)
    local cRimMid = hexColor(pal.rimMid, 1)
    local cRimBot = hexColor(pal.rimBot, 1)
    local cCoreTop = hexColor(pal.coreTop, 1)
    local cCoreMid = hexColor(pal.coreMid, 1)
    local cInner = hexColor(pal.innerCore, 1)

    if shape == "hex_pointed" then
        -- 36x36 Pointed-top regular hexagon (Geo) with sunlit top crystal facet + rich amber core.
        setPart(p, rimA, 100001, cx, cy, 31.2 * s, 18.4 * s, 0, cRimMid)
        setPart(p, rimB, 100003, cx, cy + 13.5 * s, 31.2 * s, 9.0 * s, 0, cRimTop)
        setPart(p, rimC, 100003, cx, cy - 13.5 * s, 31.2 * s, 9.0 * s, 180, cRimBot)
        setPart(p, rimD, 100003, cx, cy + 10.6 * s, 26.2 * s, 8.2 * s, 0, cCoreTop)
        setPart(p, core, 100002, cx, cy - 1.0 * s, 24.5 * s, 24.5 * s, 0, cInner)
    elseif shape == "chamfered_square" then
        -- 36x36 Chamfered-corner square (Electro): vibrant electric-violet bevel + deep royal-purple core.
        setPart(p, rimA, 100001, cx, cy, 36.0 * s, 23.0 * s, 0, hexColor("#9C48F2", 1))
        setPart(p, rimB, 100001, cx, cy, 23.0 * s, 36.0 * s, 0, hexColor("#B46BFF", 1))
        setPart(p, rimC, 100001, cx, cy, 9.2 * s, 41.7 * s, 45, hexColor("#A654F7", 1))
        setPart(p, rimD, 100001, cx, cy, 9.2 * s, 41.7 * s, -45, hexColor("#8830DF", 1))
        setPart(p, core, 100002, cx, cy, 30.0 * s, 30.0 * s, 0, hexColor("#421088", 1))
    elseif shape == "circle" then
        setPart(p, rimA, 100002, cx, cy, 36 * s, 36 * s, 0, cRimMid)
        setPart(p, rimB, 100002, cx, cy, 31.5 * s, 31.5 * s, 0, cCoreTop)
        hidePart(p, rimC); hidePart(p, rimD)
        setPart(p, core, 100002, cx, cy, 24.5 * s, 24.5 * s, 0, cInner)
    elseif shape == "rounded_triangle" then
        setPart(p, rimA, 100003, cx, cy + 1 * s, 35 * s, 32 * s, 0, cRimMid)
        setPart(p, rimB, 100003, cx, cy + 0.5 * s, 29 * s, 26.5 * s, 0, cCoreMid)
        hidePart(p, rimC); hidePart(p, rimD)
        setPart(p, core, 100002, cx, cy - 4 * s, 18.5 * s, 18.5 * s, 0, cInner)
    elseif shape == "teardrop" then
        setPart(p, rimA, 100002, cx, cy - 4 * s, 28.5 * s, 28.5 * s, 0, cRimMid)
        setPart(p, rimB, 100003, cx, cy + 8 * s, 26 * s, 19.5 * s, 0, cRimTop)
        setPart(p, rimC, 100003, cx, cy + 7 * s, 21.5 * s, 16 * s, 0, cCoreTop)
        hidePart(p, rimD)
        setPart(p, core, 100002, cx, cy - 4.2 * s, 23 * s, 23 * s, 0, cInner)
    elseif shape == "diamond" then
        setPart(p, rimA, 100004, cx, cy, 35 * s, 36 * s, 0, cRimTop)
        setPart(p, rimB, 100004, cx, cy, 30.5 * s, 31.5 * s, 0, cCoreMid)
        setPart(p, rimC, 100003, cx, cy + 7.8 * s, 30.5 * s, 15.8 * s, 0, cCoreTop)
        hidePart(p, rimD)
        setPart(p, core, 100004, cx, cy, 21.5 * s, 22.5 * s, 0, cInner)
    else -- pinwheel_4 (Anemo)
        setPart(p, rimA, 100002, cx, cy + 8.5 * s, 18 * s, 19.5 * s, 0, cRimTop)
        setPart(p, rimB, 100002, cx, cy - 8.5 * s, 18 * s, 19.5 * s, 0, cRimBot)
        setPart(p, rimC, 100002, cx - 8.5 * s, cy, 19.5 * s, 18 * s, 0, cRimMid)
        setPart(p, rimD, 100002, cx + 8.5 * s, cy, 19.5 * s, 18 * s, 0, cRimMid)
        setPart(p, core, 100002, cx, cy, 22 * s, 22 * s, 0, cInner)
    end

    if costText then
        p:setVisible(costText, true)
        p:setPos(costText, cx, COST_TEXT_Y - (spec.digitOffsetYRatio or 0) * size)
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
