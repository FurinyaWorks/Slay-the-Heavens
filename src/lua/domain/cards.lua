-- Card domain model: catalog lookup, instance creation, upgrades, cost calculation,
-- playability checks, and dynamic preview values.

local Actor = require("domain.actor")
local DataCards = require("content.data_cards")

local Cards = {}

local max = math.max

local CARD_ID_ALIASES = {
-- @FEATURE_START:ineffaCharacter
    strike_b = "strike_blue",
    defend_b = "defend_blue",
-- @FEATURE_END:ineffaCharacter
}

local function copyTable(v)
    if type(v) ~= "table" then
        return v
    end
    local out = {}
    for k, val in pairs(v) do
        out[k] = copyTable(val)
    end
    return out
end

-- Catalog lookup supporting content.data_cards (`byId`, `cards` array, or plain map).
function Cards.lookup(catalog, cardId)
    if type(cardId) == "table" then
        return cardId
    end
    local resolvedId = CARD_ID_ALIASES[cardId] or cardId
    local sources = catalog and { catalog, DataCards } or { DataCards }
    for _, src in ipairs(sources) do
        if type(src) == "table" then
            if src.byId and src.byId[resolvedId] then
                return src.byId[resolvedId]
            end
            if src[resolvedId] and type(src[resolvedId]) == "table" and (src[resolvedId].id == resolvedId or src[resolvedId].type) then
                return src[resolvedId]
            end
            if type(src.cards) == "table" then
                for _, entry in ipairs(src.cards) do
                    if entry.id == resolvedId then
                        return entry
                    end
                end
            end
        end
    end
    return nil
end

function Cards.defaultCatalog()
    return DataCards
end

-- Resolve effective definition for a card instance (merging upgrade overrides when upgraded).
function Cards.resolveDef(catalog, instance)
    local cardId = type(instance) == "string" and instance or (instance.cardId or instance.id)
    local base = Cards.lookup(catalog, cardId)
    assert(base, "unknown card definition: " .. tostring(cardId))
    if type(instance) ~= "table" or not instance.upgraded then
        return base
    end
    local merged = copyTable(base)
    merged.text = base.upgradeText or base.text
    local upg = base.upgrade
    if type(upg) == "table" then
        for k, v in pairs(upg) do
            merged[k] = copyTable(v)
        end
    end
    -- Searing Blow multi-upgrade scaling: 12 + n*(n+7)/2
    local upgrades = instance.upgrades or 1
    if cardId == "searing_blow" and upgrades > 0 and merged.effects and merged.effects[1] then
        merged.effects[1].value = 12 + (upgrades * (upgrades + 7)) / 2
    end
    return merged
end

function Cards.newInstance(cardDefOrId, opts)
    opts = opts or {}
    local catalog = opts.catalog
    local cardId = type(cardDefOrId) == "table" and (cardDefOrId.id or cardDefOrId.cardId) or cardDefOrId
    local upgraded = opts.upgraded == true or (opts.upgrades or 0) > 0
    local upgrades = opts.upgrades or (upgraded and 1 or 0)
    local def = Cards.resolveDef(catalog, { cardId = cardId, upgraded = upgraded, upgrades = upgrades })
    return {
        uid = opts.uid or 0,
        id = cardId,
        cardId = cardId,
        upgraded = upgraded,
        upgrades = upgrades,
        cost = opts.cost ~= nil and opts.cost or def.cost,
        costForTurn = opts.costForTurn,
        freeToPlayOnce = opts.freeToPlayOnce == true,
        damageBonus = opts.damageBonus or 0,
        blockBonus = opts.blockBonus,
        retain = opts.retain == true,
        temporary = opts.temporary == true,
    }
end

function Cards.canUpgrade(catalog, instance)
    local def = Cards.lookup(catalog, instance.cardId or instance.id)
    if not def then
        return false
    end
    if def.type == "status" or def.type == "curse" then
        return false
    end
    if instance.cardId == "searing_blow" or def.canUpgradeMultiple then
        return true
    end
    return not instance.upgraded
end

function Cards.upgrade(catalog, instance)
    if not Cards.canUpgrade(catalog, instance) then
        return false
    end
    instance.upgraded = true
    instance.upgrades = (instance.upgrades or 0) + 1
    local def = Cards.resolveDef(catalog, instance)
    if def.cost ~= nil then
        -- Preserve permanent combat cost reductions only if lower than upgraded cost.
        if instance.cost == nil or def.cost < instance.cost then
            instance.cost = def.cost
        end
    end
    return true
end

function Cards.isStrike(def)
    if def.strikeTag then
        return true
    end
    if type(def.sourceTags) == "table" then
        for _, tag in ipairs(def.sourceTags) do
            if tag == "STRIKE" then
                return true
            end
        end
    end
    return (def.id and def.id:find("strike", 1, true) ~= nil) or false
end

function Cards.isUnplayable(def)
    return def.unplayable == true or def.cost == -2 or (def.cost == nil and def.type ~= nil and (def.type == "status" or def.type == "curse"))
end

function Cards.isCurse(def)
    return def ~= nil and (def.type == "curse" or def.rarity == "curse")
end

local UNREMOVABLE_IDS = {
    necronomicurse = true,
    curse_of_the_bell = true,
    ascenders_bane = true,
}

function Cards.isRemovable(catalog, instance)
    if not instance then
        return false
    end
    local cid = type(instance) == "string" and instance or (instance.cardId or instance.id)
    if UNREMOVABLE_IDS[cid] then
        return false
    end
    local def = Cards.lookup(catalog, cid)
    if def and def.unremovable then
        return false
    end
    return true
end

-- Determine if playing this card requires a single enemy target.
function Cards.needsTarget(def)
    local target = def.target
    if type(target) == "string" then
        local lower = target:lower()
        if lower == "enemy" or lower == "enemy_one" then
            return true
        end
        if lower == "self" or lower == "none" or lower == "all_enemies" or lower == "enemy_all" or lower == "random_enemy" then
            return false
        end
    end
    for _, eff in ipairs(def.effects or {}) do
        if eff.op == "damage" or eff.op == "applyStatus" or eff.op == "apply_status"
            or eff.op == "damageEqualToBlock" or eff.op == "feed" or eff.op == "fiendFire"
            or eff.op == "spotWeakness" or eff.op == "melter" or eff.op == "sunder"
            or eff.op == "claw" or eff.op == "ftl" or eff.op == "streamline" then
            return true
        end
    end
    return false
end

local function hasRelic(ctx, relicId)
    if not ctx then
        return false
    end
    if ctx.hasRelic then
        return ctx:hasRelic(relicId)
    end
    for _, r in ipairs(ctx.relics or {}) do
        local id = type(r) == "table" and r.id or r
        if id == relicId then
            return true
        end
    end
    return false
end

-- Calculate effective energy cost for playing this card right now.
-- Returns nil for unplayable, -1 for X-cost, or integer >= 0.
function Cards.effectiveCost(ctx, instance, def)
    def = def or Cards.resolveDef(ctx and ctx.cardCatalog, instance)
    if Cards.isUnplayable(def) then
        if def.type == "status" and hasRelic(ctx, "medical_kit") then
            return 0
        end
        if def.type == "curse" and hasRelic(ctx, "blue_candle") then
            return 0
        end
        return nil
    end
    if def.costMode == "all_energy" then
        return -1
    end
    local rawCost = instance.costForTurn ~= nil and instance.costForTurn or (instance.cost ~= nil and instance.cost or def.cost)
    if rawCost == nil then
        return nil
    end
    if rawCost == -1 then
        return -1
    end
    if instance.freeToPlayOnce then
        return 0
    end
    if def.type == "skill" and ctx and ctx.player and Actor.getStatus(ctx.player, "corruption") > 0 then
        return 0
    end
    local cost = rawCost
    local cid = instance.cardId or def.id
    if cid == "blood_for_blood" and ctx then
        cost = cost - (ctx.damagedThisCombat or 0)
    elseif cid == "force_field" and ctx then
        cost = cost - (ctx.powersPlayedThisCombat or 0)
    end
    return max(0, cost)
end

-- Check whether a card in hand can currently be played (with optional targetIdx).
function Cards.canPlay(ctx, instance, targetIdx)
    if not ctx or not instance then
        return false, "invalid_card"
    end
    if ctx.phase ~= "player" then
        return false, "not_player_turn"
    end
    local def = Cards.resolveDef(ctx.cardCatalog, instance)
    local cost = Cards.effectiveCost(ctx, instance, def)
    if cost == nil then
        return false, "unplayable"
    end
    if def.type == "attack" and Actor.getStatus(ctx.player, "entangled") > 0 then
        return false, "entangled"
    end
    -- Normality curse in hand caps cards played per turn to 3.
    for _, c in ipairs(ctx.hand or {}) do
        if (c.cardId or c.id) == "normality" and (ctx.cardsPlayedThisTurn or 0) >= 3 then
            return false, "normality_limit"
        end
    end
    -- Velvet Choker caps cards played per turn to 6.
    if hasRelic(ctx, "velvet_choker") and (ctx.cardsPlayedThisTurn or 0) >= 6 then
        return false, "velvet_choker_limit"
    end
    -- Clash: only playable if every card in hand is an Attack.
    local cid = instance.cardId or def.id
    if cid == "clash" or def.condition == "all_attacks_in_hand" then
        for _, c in ipairs(ctx.hand or {}) do
            local cdef = Cards.resolveDef(ctx.cardCatalog, c)
            if cdef.type ~= "attack" then
                return false, "clash_requires_only_attacks"
            end
        end
    end
    -- Signature Move: only playable if this is the only Attack in hand.
    if cid == "signature_move" or def.condition == "only_attack_in_hand" then
        for _, c in ipairs(ctx.hand or {}) do
            if c ~= instance then
                local cdef = Cards.resolveDef(ctx.cardCatalog, c)
                if cdef.type == "attack" then
                    return false, "signature_move_requires_single_attack"
                end
            end
        end
    end
    -- Energy check (X-cost cards with cost == -1 are always affordable at >= 0 energy).
    if cost >= 0 and (ctx.energy or 0) < cost then
        return false, "insufficient_energy"
    end
    -- Target validation when targetIdx is explicitly provided or required.
    local needsTarget = Cards.needsTarget(def)
    if needsTarget then
        if targetIdx ~= nil then
            local enemy = ctx.enemies and ctx.enemies[targetIdx]
            if not Actor.isActive(enemy) then
                return false, "invalid_target"
            end
        else
            local anyAlive = false
            for _, enemy in ipairs(ctx.enemies or {}) do
                if Actor.isActive(enemy) then
                    anyAlive = true
                    break
                end
            end
            if not anyAlive then
                return false, "no_valid_target"
            end
        end
    end
    return true
end

local function countStrikesInDeck(ctx)
    local total = 0
    for _, pile in ipairs({ ctx.hand, ctx.draw, ctx.discard }) do
        for _, c in ipairs(pile or {}) do
            local d = Cards.resolveDef(ctx.cardCatalog, c)
            if Cards.isStrike(d) then
                total = total + 1
            end
        end
    end
    return total
end

-- Dynamic preview calculation for UI rendering (computed damage, block, cost, playability).
function Cards.preview(ctx, instance, targetActor)
    local def = Cards.resolveDef(ctx and ctx.cardCatalog, instance)
    local cost = Cards.effectiveCost(ctx, instance, def)
    local playable, reason = Cards.canPlay(ctx, instance)
    local cid = instance.cardId or def.id
    local damage, block, hits = nil, nil, 1

    for _, eff in ipairs(def.effects or {}) do
        local op = eff.op
        if op == "damage" or op == "damageAll" or op == "damage_all" or op == "damageRandom"
            or op == "reaper" or op == "feed" or op == "fiendFire" or op == "whirlwind"
            or op == "melter" or op == "sunder" or op == "claw" or op == "ftl" or op == "streamline"
            or op == "ripAndTear" or op == "heavyBlade" or op == "perfectedStrike" then
            local base = (eff.value or 0) + (instance.damageBonus or 0)
            if cid == "claw" or op == "claw" then
                base = base + (ctx and ctx.clawBonus or 0)
            elseif cid == "perfected_strike" or op == "perfectedStrike" then
                local mult = eff.perStrike or (instance.upgraded and 3 or 2)
                base = base + mult * countStrikesInDeck(ctx)
            elseif cid == "mind_blast" then
                base = base + #(ctx.draw or {})
            end
            local strMult = eff.strengthMultiplier or (cid == "heavy_blade" and (instance.upgraded and 5 or 3)) or 1
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, base, eff.fixed, {
                strengthMultiplier = strMult,
                isStrike = Cards.isStrike(def),
            })
            hits = eff.times or (op == "whirlwind" and (ctx.energy or 0)) or 1
        elseif op == "damageEqualToBlock" then
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, ctx.player.block or 0, false)
        elseif op == "ritualDagger" or (op == "colorless" and eff.kind == "ritual") then
            local base = (eff.damage or eff.value or 15) + (instance.damageBonus or 0)
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, base, false)
        elseif op == "blizzard" then
            local frost = ctx.orbs and ctx.orbs.channeledCounts and ctx.orbs.channeledCounts.frost or 0
            local mult = eff.value or (instance.upgraded and 3 or 2)
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, frost * mult, false)
        elseif op == "thunderStrike" then
            local lightning = ctx.orbs and ctx.orbs.channeledCounts and ctx.orbs.channeledCounts.lightning or 0
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, eff.value or 7, false)
            hits = lightning
        elseif op == "barrage" then
            local orbCount = ctx.orbs and #ctx.orbs.balls or 0
            damage = Actor.calcAttackDamage(ctx, ctx.player, targetActor, eff.value or 4, false)
            hits = orbCount
        elseif op == "block" or op == "autoShields" or op == "reinforcedBody" then
            block = Actor.calcBlock(ctx, ctx.player, eff.value or 0, eff.fixed)
-- @FEATURE_START:ineffaCharacter
        elseif op == "defectFinal" and eff.action == "genetic" then
            block = Actor.calcBlock(ctx, ctx.player, 1 + (instance.blockBonus or 0), false)
-- @FEATURE_END:ineffaCharacter
        elseif op == "stack" then
            local base = #(ctx.discard or {}) + (instance.upgraded and 3 or 0)
            block = Actor.calcBlock(ctx, ctx.player, base, false)
        end
    end

    return {
        uid = instance.uid,
        cardId = cid,
        name = def.name or cid,
        type = def.type,
        rarity = def.rarity,
        upgraded = instance.upgraded == true,
        cost = cost,
        playable = playable,
        reason = reason,
        needsTarget = Cards.needsTarget(def),
        damage = damage,
        hits = hits,
        block = block,
        exhaust = def.exhaust == true,
        ethereal = def.ethereal == true,
        retain = def.selfRetain == true or instance.retain == true,
    }
end

-- Return sorted list of card IDs matching class ("ironclad"|"defect"|"colorless"|"curse"|"all") and optional rarity / cardType.
function Cards.poolIds(catalog, classFilter, rarityFilter, typeFilter)
    local src = catalog or DataCards
    local byId = (type(src) == "table" and src.byId) or {}
    local out = {}
    for id, def in pairs(byId) do
        if type(def) == "table" and def.type then
            local cls = def.class or (def.type == "curse" and "curse") or (def.type == "status" and "status")
                or (def.color == "colorless" and "colorless") or "ironclad"
-- @FEATURE_START:ineffaCharacter
            if not def.class and def.color == "blue" then
                cls = "defect"
            end
-- @FEATURE_END:ineffaCharacter
            local classOk = classFilter == nil or classFilter == "all"
                or (classFilter == "playable" and cls ~= "status" and cls ~= "curse")
                or cls == classFilter
            local rarOk = rarityFilter == nil or def.rarity == rarityFilter
            local typeOk = typeFilter == nil or def.type == typeFilter
            if classOk and rarOk and typeOk and def.rarity ~= "basic" and def.rarity ~= "special" then
                if rarityFilter == "curse" or def.type ~= "curse" or classFilter == "curse" then
                    out[#out + 1] = id
                end
            end
        end
    end
    table.sort(out)
    return out
end

-- Return exact STS1 ordered source pools ({ reward, shop, colorlessShop }).
function Cards.sourcePools(catalog, character)
    local src = catalog or DataCards
    local pools = type(src) == "table" and src.pools or nil
    if not pools then
        return nil
    end
    local classPools = pools
-- @FEATURE_START:ineffaCharacter
    local role = character or "ironclad"
    if role == "defect" and type(pools.defect) == "table" then
        classPools = pools.defect
    end
-- @FEATURE_END:ineffaCharacter
    return {
        reward = classPools.reward or pools.reward,
        shop = classPools.shop or pools.shop,
        colorlessShop = pools.colorlessShop,
    }
end

return Cards
