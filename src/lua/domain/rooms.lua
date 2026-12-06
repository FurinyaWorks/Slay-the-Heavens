-- Room Transaction Domain Owners for Project Reborn.
-- Owns Combat Rewards, Shop, Campfire, and Treasure/Boss Chest transactions with
-- exact STS1 Act 1-3 rules, RNG stream parity, Ascension A1-A14 modifiers, and relic hooks.
-- Strict DAG: rooms -> { rng, cards, relics, potions }.

local Rng = require("domain.rng")
local Cards = require("domain.cards")
local Relics = require("domain.relics")
local Potions = require("domain.potions")

local Rooms = {}

local floor = math.floor
local max = math.max
local min = math.min
local f32 = Rng.float32

local function hasRelic(run, id)
    if not run then return false end
    if run.hasRelic then return run:hasRelic(id) end
    for _, r in ipairs(run.relics or {}) do
        if r == id then return true end
    end
    return false
end

local function streamRng(run, name)
    if run and run.streams and run.streams[name] then
        return run.streams[name]
    end
    return run and run.rng or Rng.new(1)
end

local function relicContext(run, opts)
    opts = opts or {}
    local owned, deck = {}, {}
    for _, rid in ipairs(run.relics or {}) do
        owned[#owned + 1] = Relics.sourceId(rid, run.relicCatalog)
    end
    for _, card in ipairs(run.deck or {}) do
        local def = Cards.lookup(run.cardCatalog, card.cardId or card.id)
        if def and def.type and def.rarity then
            deck[#deck + 1] = {
                type = tostring(def.type):upper(),
                rarity = tostring(def.rarity):upper(),
            }
        end
    end
    return {
        act = run.act or 1,
        floor = opts.floor or run.floor or 1,
        room = opts.room or "monster",
        owned = owned,
        deck = deck,
        endless = false,
    }
end

local function cardRarityThresholds(run, context)
    local rare, uncommon = 3, 37
    if context == "elite" then
        rare, uncommon = 10, 40
    elseif context == "shop" then
        rare, uncommon = 9, 37
    end
    if hasRelic(run, "nloths_gift") then
        rare = rare * 3
    end
    return rare, rare + uncommon
end

local function rollCardRarity(run, rng, offset, context)
    local roll = Rng.randomInt(rng, 99) + offset
    if context == "boss" then
        return "rare"
    end
    local rare, uncommonCutoff = cardRarityThresholds(run, context)
    return roll < rare and "rare" or (roll < uncommonCutoff and "uncommon" or "common")
end

local function eggAutoUpgrade(run, cardId, def)
    def = def or Cards.lookup(run.cardCatalog, cardId)
    if not def or def.type == "curse" or def.type == "status" then
        return false
    end
    if def.type == "attack" and hasRelic(run, "molten_egg") then return true end
    if def.type == "skill" and hasRelic(run, "toxic_egg") then return true end
    if def.type == "power" and hasRelic(run, "frozen_egg") then return true end
    return false
end

local function rollRelicFromRunPool(run, tier, opts)
    opts = opts or {}
    if run.relicPool then
        return Relics.drawFromPool(run.relicPool, tier, relicContext(run, opts), opts)
    end
    local rng = streamRng(run, "relicRng")
    local id = Relics.rollFromPool(rng, tier, run.relics, run.relicCatalog, run.character)
    return { id = id, sourceId = Relics.sourceId(id, run.relicCatalog), rarity = tier, unavailable = false }
end

local function rollRelicTierFromRunPool(run, channel)
    if run.relicPool then
        return Relics.rollPoolTier(run.relicPool, channel)
    end
    local rng = streamRng(run, "relicRng")
    return Relics.rarityForChannel(channel, Rng.randomInt(rng, 99))
end

-- =========================================================================
-- 1. COMBAT REWARDS (Exact STS1 AbstractRoom / CardPool / PotionRewards)
-- =========================================================================

function Rooms.generateCardReward(run, opts)
    opts = opts or {}
    local rng = streamRng(run, "cardRng")
    local tier = opts.tier or "normal"
    local count = opts.count or 3
    if not opts.fixedCount then
        if hasRelic(run, "question_card") then count = count + 1 end
        if hasRelic(run, "busted_crown") then count = max(1, count - 2) end
    end

    local act = run.act or 1
    local actUpgradeChance = opts.upgradeChance
    if actUpgradeChance == nil then
        actUpgradeChance = (act == 2 and 0.25) or (act >= 3 and 0.50) or 0
    end
    if (run.ascension or 0) >= 12 and actUpgradeChance > 0 then
        actUpgradeChance = actUpgradeChance * 0.5
    end

    local offset = run.cardRarityOffset
    if offset == nil then offset = 5 end

    local sourcePools = Cards.sourcePools(run.cardCatalog, run.character)
    local rewardPools = sourcePools and sourcePools.reward or nil
    local usePrismatic = hasRelic(run, "prismatic_shard") and not opts.classFilter

    local picked = {}
    local seen = {}
    for _ = 1, count do
        local rarity
        if opts.forcedRarity then
            rarity = opts.forcedRarity
        else
            rarity = rollCardRarity(run, rng, offset, tier)
            if rarity == "common" then
                offset = max(-40, offset - 1)
            elseif rarity == "rare" then
                offset = 5
            end
        end

        local pool
        if not usePrismatic and not opts.classFilter and rewardPools and rewardPools[rarity] and #rewardPools[rarity] > 0 then
            pool = rewardPools[rarity]
        else
            local classFilter = opts.classFilter or (usePrismatic and "playable" or (run.character or "ironclad"))
            pool = Cards.poolIds(run.cardCatalog, classFilter, rarity)
            if #pool == 0 then pool = Cards.poolIds(run.cardCatalog, classFilter) end
            if #pool == 0 then pool = { "strike" } end
        end

        local chosenId
        local guard = 0
        repeat
            guard = guard + 1
            if usePrismatic then
                Rng.randomLong(rng)
            end
            chosenId = pool[Rng.randomInt(rng, #pool - 1) + 1]
        until not seen[chosenId] or guard >= 64
        seen[chosenId] = true

        picked[#picked + 1] = {
            cardId = chosenId,
            rarity = rarity,
            upgraded = false,
        }
    end
    run.cardRarityOffset = offset

    -- STS1 AbstractDungeon selects EVERY identity before upgrade rolls.
    -- Even Act 1's chance=0 spends a nextFloat for every non-rare card!
    local cardIds = {}
    local cardUpgrades = {}
    for i, entry in ipairs(picked) do
        local upg = false
        if entry.rarity ~= "rare" then
            upg = Rng.randomBoolean(rng, actUpgradeChance)
        end
        if not upg and eggAutoUpgrade(run, entry.cardId) then
            upg = true
        end
        entry.upgraded = upg
        cardIds[i] = entry.cardId
        cardUpgrades[i] = upg
    end

    return {
        cards = picked,
        cardIds = cardIds,
        cardUpgrades = cardUpgrades,
        claimed = false,
        skipped = false,
        canSingingBowl = hasRelic(run, "singing_bowl"),
    }
end

function Rooms.createCombatRewards(run, opts)
    opts = opts or {}
    local tier = opts.tier or "normal"
    local allEscaped = opts.allEscaped == true
    local eventRewards = opts.eventRewards or {}
    local treasureRng = streamRng(run, "treasureRng")
    local miscRng = streamRng(run, "miscRng")
    local potionRng = streamRng(run, "potionRng")

    -- 1. Gold reward (boss uses miscRng; normal/elite use treasureRng)
    local baseGold
    local hasGoldStream = false
    if tier == "boss" then
        baseGold = 100 + Rng.randomIntBetween(miscRng, -5, 5)
        hasGoldStream = true
        if (run.ascension or 0) >= 13 then
            baseGold = floor(baseGold * 0.75 + 0.5)
        end
    elseif tier == "elite" then
        baseGold = Rng.randomIntBetween(treasureRng, 25, 35)
        hasGoldStream = true
    else
        if allEscaped then
            baseGold = 0
        else
            baseGold = Rng.randomIntBetween(treasureRng, 10, 20)
            hasGoldStream = true
        end
    end
    if hasRelic(run, "golden_idol") then
        local bonus = floor(f32(f32(baseGold) * f32(0.25)) + 0.5)
        baseGold = baseGold + bonus
    end
    if (eventRewards.bonusGold or 0) > 0 then
        baseGold = baseGold + eventRewards.bonusGold
        hasGoldStream = true
    end

    -- 2. Elite Relic rewards (before potion roll to determine rewardCount)
    local relics = {}
    if tier == "elite" then
        local rTier = rollRelicTierFromRunPool(run, "elite")
        local draw1 = rollRelicFromRunPool(run, rTier, { room = "elite" })
        relics[#relics + 1] = { id = draw1.id, claimed = false }
        if hasRelic(run, "black_star") then
            local rTier2 = rollRelicTierFromRunPool(run, "elite")
            local draw2 = rollRelicFromRunPool(run, rTier2, { room = "elite", noncamp = true })
            relics[#relics + 1] = { id = draw2.id, claimed = false }
        end
    end
    local eventRelic = eventRewards.bonusRelic
    if eventRewards.bonusRelicRarity then
        eventRelic = rollRelicFromRunPool(run, eventRewards.bonusRelicRarity, { room = "event" }).id
    end
    if eventRelic then
        relics[#relics + 1] = { id = eventRelic, claimed = false }
    end

    -- 3. Potion drop (exact STS1 AbstractRoom order: BEFORE card reward rolls!)
    local stolenGold = opts.stolenGold or 0
    local rewardCount = (hasGoldStream and 1 or 0) + (stolenGold > 0 and 1 or 0) + #relics
    local modifier = run.potionChanceModifier or 0
    local chance = 40 + modifier
    if allEscaped and (tier == "normal" or tier == "boss") then
        chance = 0
    end
    if hasRelic(run, "white_beast_statue") then
        chance = 100
    end
    if rewardCount >= 4 then
        chance = 0
    end

    local potionObj = nil
    local pRoll = Rng.randomInt(potionRng, 99)
    if pRoll < chance then
        local selected = Potions.sampleSource(potionRng, run.character)
        run.potionChanceModifier = modifier - 10
        run.potionChance = max(0, 40 + run.potionChanceModifier)
        potionObj = {
            id = selected.id,
            sourceId = selected.sourceId,
            rarity = selected.rarity,
            resolved = false,
            result = false,
        }
    else
        run.potionChanceModifier = modifier + 10
        run.potionChance = min(100, 40 + run.potionChanceModifier)
    end

    -- 4. Card rewards (Prayer Wheel grants 2nd bundle on normal fights)
    local primaryBundle = Rooms.generateCardReward(run, { tier = tier })
    local cardBundles = { primaryBundle }
    if tier == "normal" and hasRelic(run, "prayer_wheel") then
        cardBundles[#cardBundles + 1] = Rooms.generateCardReward(run, { tier = tier })
    end

    -- 5. Boss Relics (for legacy app callers; Phase 2 Act transition uses createBossTreasure)
    local bossRelics = nil
    if tier == "boss" and (run.act or 1) < 3 and opts.includeBossRelics then
        bossRelics = {}
        for _ = 1, 3 do
            local d = rollRelicFromRunPool(run, "boss", { room = "treasure" })
            bossRelics[#bossRelics + 1] = d.id
        end
    end

    return {
        kind = "combat_rewards",
        tier = tier,
        gold = baseGold,
        goldClaimed = baseGold <= 0,
        cards = primaryBundle.cardIds,
        cardUpgrades = primaryBundle.cardUpgrades,
        cardResolved = false,
        cardBundles = cardBundles,
        potion = potionObj,
        potionClaimed = potionObj == nil,
        relics = relics,
        bossRelics = bossRelics,
        bossRelicChosen = nil,
    }
end

function Rooms.claimGold(run, rewards)
    if not rewards or rewards.goldClaimed then
        return false, "already_claimed"
    end
    rewards.goldClaimed = true
    local gained = run:gainGold(rewards.gold)
    return true, gained
end

function Rooms.claimCard(run, rewards, bundleIdx, cardIdx)
    bundleIdx = bundleIdx or 1
    local bundle = rewards and rewards.cardBundles and rewards.cardBundles[bundleIdx]
    if not bundle or bundle.claimed or bundle.skipped then
        return false, "bundle_unavailable"
    end
    if cardIdx == 0 then
        bundle.skipped = true
        if bundleIdx == 1 then
            rewards.cardResolved = true
        end
        return true, "skipped"
    end
    local entry = bundle.cards[cardIdx]
    if not entry then
        return false, "invalid_card_index"
    end
    bundle.claimed = true
    if bundleIdx == 1 then
        rewards.cardResolved = true
    end
    local inst = run:obtainCard(entry.cardId, entry.upgraded)
    return true, inst
end

function Rooms.skipCard(rewards, bundleIdx)
    bundleIdx = bundleIdx or 1
    local bundle = rewards and rewards.cardBundles and rewards.cardBundles[bundleIdx]
    if not bundle or bundle.claimed or bundle.skipped then
        return false, "bundle_unavailable"
    end
    bundle.skipped = true
    if bundleIdx == 1 then
        rewards.cardResolved = true
    end
    return true
end

function Rooms.singingBowl(run, rewards, bundleIdx)
    bundleIdx = bundleIdx or 1
    local bundle = rewards and rewards.cardBundles and rewards.cardBundles[bundleIdx]
    if not bundle or bundle.claimed or bundle.skipped then
        return false, "bundle_unavailable"
    end
    if not hasRelic(run, "singing_bowl") then
        return false, "no_singing_bowl"
    end
    bundle.skipped = true
    if bundleIdx == 1 then
        rewards.cardResolved = true
    end
    run:gainMaxHp(2, true)
    return true
end

function Rooms.claimPotion(run, rewards)
    if not rewards or not rewards.potion then
        return false, "no_potion"
    end
    local pot = rewards.potion
    local pid = type(pot) == "table" and pot.id or pot
    if (type(pot) == "table" and pot.resolved) or rewards.potionClaimed then
        return false, "potion_already_resolved"
    end
    if hasRelic(run, "sozu") then
        if type(pot) == "table" then
            pot.resolved = true
            pot.result = "blocked"
        end
        rewards.potionClaimed = true
        return true, "blocked"
    end
    local ok, res = run:obtainPotion(pid)
    if not ok then
        return false, res
    end
    if type(pot) == "table" then
        pot.resolved = true
        pot.result = "claimed"
    end
    rewards.potionClaimed = true
    return true, res
end

function Rooms.claimRelic(run, rewards, relicIdx)
    relicIdx = relicIdx or 1
    local entry = rewards and rewards.relics and rewards.relics[relicIdx]
    if not entry or entry.claimed then
        return false, "relic_unavailable"
    end
    entry.claimed = true
    local ok, reason = run:obtainRelic(entry.id)
    return ok, reason or entry.id
end

function Rooms.chooseBossRelic(run, rewards, choiceIdx)
    if not rewards or not rewards.bossRelics then
        return false, "no_boss_relics"
    end
    if rewards.bossRelicChosen then
        return false, "already_chosen"
    end
    if choiceIdx == nil or choiceIdx == 0 then
        rewards.bossRelicChosen = "skipped"
        return true, "skipped"
    end
    local rid = rewards.bossRelics[choiceIdx]
    if not rid then
        return false, "invalid_choice"
    end
    rewards.bossRelicChosen = rid
    run:obtainRelic(rid)
    return true, rid
end

-- =========================================================================
-- 2. SHOP (Exact STS1 Merchant parity with abyss_shop.lua & abyss_shop_price.lua)
-- =========================================================================

local CARD_BASE_PRICES = { common = 50, uncommon = 75, rare = 150 }
local RELIC_BASE_PRICES = { common = 150, uncommon = 250, rare = 300, shop = 150, special = 400, boss = 999, starter = 300 }
local POTION_BASE_PRICES = { common = 50, uncommon = 75, rare = 100 }

local function f32mul(a, b)
    return f32(f32(a) * f32(b))
end

local function applyShopDiscounts(run, price)
    if hasRelic(run, "courier") then
        price = floor(f32(price * f32(0.8)) + 0.5)
    end
    if hasRelic(run, "membership_card") then
        price = floor(f32(price * f32(0.5)) + 0.5)
    end
    return price
end

local function selectShopCard(run, cardRng, offset, cardKind, color, forcedRarity, previous)
    local sourcePools = Cards.sourcePools(run.cardCatalog, run.character)
    local selected, rarity
    local guard = 0
    repeat
        guard = guard + 1
        if color == "colored" then
            rarity = rollCardRarity(run, cardRng, offset, "shop")
            if cardKind == "power" and rarity == "common" then
                rarity = "uncommon"
            end
        else
            rarity = forcedRarity
        end
        local pool
        if color == "colorless" and sourcePools and sourcePools.colorlessShop then
            pool = sourcePools.colorlessShop[rarity]
        elseif color == "colored" and sourcePools and sourcePools.shop and sourcePools.shop[rarity] then
            pool = sourcePools.shop[rarity][cardKind]
        end
        if not pool or #pool == 0 then
            pool = Cards.poolIds(run.cardCatalog, color == "colorless" and "colorless" or (run.character or "ironclad"), rarity, cardKind)
        end
        if not pool or #pool == 0 then
            pool = { "strike" }
        end
        selected = pool[Rng.randomInt(cardRng, #pool - 1) + 1]
    until selected ~= previous or guard >= 64
    return selected, rarity
end

local function makeShopCardOffer(run, merchantRng, cardRng, offset, slot, cardKind, color, forcedRarity, previous, restock)
    local selected, rarity = selectShopCard(run, cardRng, offset, cardKind, color, forcedRarity, previous)
    local def = Cards.lookup(run.cardCatalog, selected)
    local mult = Rng.randomFloat(merchantRng, f32(0.9), f32(1.1))
    local price = f32mul(CARD_BASE_PRICES[rarity] or 50, mult)
    if color == "colorless" then
        price = f32mul(price, 1.2)
    end
    if restock then
        price = f32mul(price, 0.8)
        if hasRelic(run, "membership_card") then
            price = f32mul(price, 0.5)
        end
        price = floor(price)
    else
        price = floor(price)
    end
    local upgraded = eggAutoUpgrade(run, selected, def)
    return {
        slot = slot,
        id = selected,
        cardId = selected,
        type = (def and def.type) or cardKind or "skill",
        color = color,
        rarity = rarity,
        upgraded = upgraded,
        sale = false,
        onSale = false,
        price = price,
        sold = false,
        unavailable = false,
        colorless = color == "colorless",
    }
end

local RESTOCK_REJECTED = {
    ["Old Coin"] = true,
    ["Smiling Mask"] = true,
    MawBank = true,
    ["The Courier"] = true,
}

local function makeShopRelicOffer(run, merchantRng, slot, roomFloor, restock)
    local draw
    local guard = 0
    repeat
        guard = guard + 1
        local tier
        if slot == 3 and not restock then
            tier = "shop"
        else
            local roll = Rng.randomInt(merchantRng, 99)
            tier = Relics.rarityForChannel("shop", roll)
        end
        draw = rollRelicFromRunPool(run, tier, { room = "shop", floor = roomFloor, fromTail = true })
    until not (restock and RESTOCK_REJECTED[draw.sourceId]) or guard >= 32
    local base = RELIC_BASE_PRICES[draw.rarity] or 150
    local mult = Rng.randomFloat(merchantRng, f32(0.95), f32(1.05))
    local price = applyShopDiscounts(run, floor(f32(base * mult) + 0.5))
    return {
        slot = slot,
        id = draw.id,
        relicId = draw.id,
        sourceId = draw.sourceId,
        rarity = draw.rarity,
        price = price,
        sold = false,
        unavailable = draw.unavailable == true,
    }
end

local function makeShopPotionOffer(run, merchantRng, potionRng, slot)
    local selected = Potions.sampleSource(potionRng, run.character)
    local base = POTION_BASE_PRICES[selected.rarity] or 50
    local mult = Rng.randomFloat(merchantRng, f32(0.95), f32(1.05))
    local price = applyShopDiscounts(run, floor(f32(base * mult) + 0.5))
    return {
        slot = slot,
        id = selected.id,
        potionId = selected.id,
        rarity = selected.rarity,
        price = price,
        sold = false,
        unavailable = false,
    }
end

function Rooms.shopPurgeCost(run)
    if hasRelic(run, "smiling_mask") then
        return 50
    end
    local base = 75 + 25 * (run.purgeCount or 0)
    local mult = hasRelic(run, "membership_card") and 0.5 or (hasRelic(run, "courier") and 0.8 or 1)
    return floor(f32(base * f32(mult)) + 0.5)
end

function Rooms.createShop(run, opts)
    opts = opts or {}
    Relics.notifyRun(run, "onShopEnter")
    local merchantRng = streamRng(run, "merchantRng")
    local cardRng = streamRng(run, "cardRng")
    local potionRng = streamRng(run, "potionRng")
    local offset = run.cardRarityOffset ~= nil and run.cardRarityOffset or 5
    local roomFloor = opts.floor or run.floor or 1

    local kinds = { "attack", "attack", "skill", "skill", "power" }
    local cards = {}
    for i, kind in ipairs(kinds) do
        local prev = (i == 2 or i == 4) and cards[i - 1].id or nil
        cards[i] = makeShopCardOffer(run, merchantRng, cardRng, offset, i, kind, "colored", nil, prev, false)
    end
    for i, rar in ipairs({ "uncommon", "rare" }) do
        cards[i + 5] = makeShopCardOffer(run, merchantRng, cardRng, offset, i + 5, nil, "colorless", rar, nil, false)
    end

    local saleIdx = Rng.randomInt(merchantRng, 4) + 1
    cards[saleIdx].sale = true
    cards[saleIdx].onSale = true
    cards[saleIdx].price = floor(cards[saleIdx].price / 2)

    for _, offer in ipairs(cards) do
        offer.price = applyShopDiscounts(run, offer.price)
    end

    local relics = {}
    for i = 1, 3 do
        relics[i] = makeShopRelicOffer(run, merchantRng, i, roomFloor, false)
    end

    local potions = {}
    for i = 1, 3 do
        potions[i] = makeShopPotionOffer(run, merchantRng, potionRng, i)
    end

    return {
        kind = "shop",
        type = "shop",
        floor = roomFloor,
        complete = false,
        result = false,
        cards = cards,
        relics = relics,
        potions = potions,
        purgeUsed = false,
        removalUsed = false,
        purgePrice = Rooms.shopPurgeCost(run),
    }
end

local function spendShopGold(run, amount)
    if (run.gold or 0) < amount then
        return false, "insufficient_gold"
    end
    run.gold = run.gold - amount
    if run.relicCounters and run.relicCounters.maw_bank_active then
        run.relicCounters.maw_bank_active = false
    end
    if run.relicCounters and run.relicCounters.maw_bank ~= nil then
        run.relicCounters.maw_bank = -2
    end
    return true
end

function Rooms.buyShopCard(run, shop, idx)
    local item = shop and shop.cards and shop.cards[idx]
    if not item or item.sold or item.unavailable then
        return false, "item_unavailable"
    end
    local ok, reason = spendShopGold(run, item.price)
    if not ok then return false, reason end
    local inst = run:obtainCard(item.cardId or item.id, item.upgraded)
    if hasRelic(run, "courier") then
        local merchantRng = streamRng(run, "merchantRng")
        local cardRng = streamRng(run, "cardRng")
        local offset = run.cardRarityOffset ~= nil and run.cardRarityOffset or 5
        local rar = item.rarity
        if item.color == "colorless" then
            rar = Rng.randomFloat(merchantRng) < f32(0.3) and "rare" or "uncommon"
        end
        shop.cards[idx] = makeShopCardOffer(run, merchantRng, cardRng, offset, idx,
            item.color == "colored" and item.type or nil, item.color, rar, nil, true)
    else
        item.sold = true
    end
    return true, inst
end

function Rooms.buyShopRelic(run, shop, idxOrId)
    local idx, item
    if type(idxOrId) == "number" then
        idx = idxOrId
        item = shop and shop.relics and shop.relics[idx]
    else
        local targetId = Relics.localId(idxOrId, run.relicCatalog)
        for i, r in ipairs((shop and shop.relics) or {}) do
            if r.id == targetId or r.relicId == targetId then
                idx, item = i, r
                break
            end
        end
    end
    if not item or item.sold or item.unavailable then
        return false, "item_unavailable"
    end
    local rid = item.relicId or item.id
    if hasRelic(run, rid) then
        return false, "item_unavailable"
    end
    local ok, reason = spendShopGold(run, item.price)
    if not ok then return false, reason end
    run:obtainRelic(rid)
    -- Refresh egg previews on existing shop cards
    for _, c in ipairs(shop.cards or {}) do
        if eggAutoUpgrade(run, c.id) then
            c.upgraded = true
        end
    end
    if rid == "membership_card" then
        for _, cat in ipairs({ "cards", "relics", "potions" }) do
            for _, o in ipairs(shop[cat] or {}) do
                o.price = floor(f32(o.price * f32(0.5)) + 0.5)
            end
        end
    end
    if hasRelic(run, "courier") then
        shop.relics[idx] = makeShopRelicOffer(run, streamRng(run, "merchantRng"), idx, shop.floor or run.floor, true)
    else
        item.sold = true
    end
    shop.purgePrice = Rooms.shopPurgeCost(run)
    return true, rid
end

function Rooms.buyShopPotion(run, shop, idx)
    local item = shop and shop.potions and shop.potions[idx]
    if not item or item.sold or item.unavailable then
        return false, "item_unavailable"
    end
    if hasRelic(run, "sozu") then
        return false, "potions_blocked"
    end
    local hasEmpty = false
    for s = 1, (run.potionSlots or 3) do
        if not run.potions[s] then hasEmpty = true; break end
    end
    if not hasEmpty then
        return false, "potion_slots_full"
    end
    local ok, reason = spendShopGold(run, item.price)
    if not ok then return false, reason end
    local pid = item.potionId or item.id
    run:obtainPotion(pid)
    if hasRelic(run, "courier") then
        shop.potions[idx] = makeShopPotionOffer(run, streamRng(run, "merchantRng"), streamRng(run, "potionRng"), idx)
    else
        item.sold = true
    end
    return true, pid
end

function Rooms.purgeShopCard(run, shop, cardUid)
    if not shop or shop.purgeUsed or shop.removalUsed then
        return false, "removal_unavailable"
    end
    local target = nil
    for _, c in ipairs(run.deck or {}) do
        if c.uid == cardUid then target = c; break end
    end
    if not target or not Cards.isRemovable(run.cardCatalog, target) then
        return false, "card_not_purgeable"
    end
    local price = Rooms.shopPurgeCost(run)
    local ok, reason = spendShopGold(run, price)
    if not ok then return false, reason end
    run:removeCard(cardUid)
    run.purgeCount = (run.purgeCount or 0) + 1
    shop.purgeUsed = true
    shop.removalUsed = true
    shop.purgePrice = Rooms.shopPurgeCost(run)
    return true
end

-- =========================================================================
-- 3. CAMPFIRE (Rest Site)
-- =========================================================================

function Rooms.createCampfire(run)
    Relics.notifyRun(run, "onCampEnter")
    local restHeal = floor((run.maxHp or 80) * 30 / 100)
    if hasRelic(run, "regal_pillow") then
        restHeal = restHeal + 15
    end
    return {
        kind = "camp",
        type = "camp",
        floor = run.floor,
        complete = false,
        result = false,
        used = false,
        campChoice = false,
        upgradesLeft = 1,
        restHealed = 0,
        canRest = not hasRelic(run, "coffee_dripper"),
        restHeal = restHeal,
        canSmith = not hasRelic(run, "fusion_hammer"),
        canDig = hasRelic(run, "shovel"),
        canLift = hasRelic(run, "girya") and ((run.relicCounters.girya or 0) < 3),
        canToke = hasRelic(run, "peace_pipe"),
        dreamCatcherReward = nil,
    }
end

function Rooms.campRest(run, camp)
    if not camp or camp.used or camp.complete then return false, "camp_already_used" end
    if not camp.canRest then return false, "rest_blocked_by_relic" end
    camp.used = true
    camp.campChoice = "rest"
    local healed = run:heal(camp.restHeal)
    camp.restHealed = healed
    if hasRelic(run, "dream_catcher") then
        camp.dreamCatcherReward = Rooms.generateCardReward(run, { tier = "normal" })
    else
        camp.complete = true
        camp.result = "complete"
    end
    return true, { healed = healed, dreamCatcherReward = camp.dreamCatcherReward }
end

function Rooms.campSmith(run, camp, cardUid)
    if not camp or camp.used or camp.complete then return false, "camp_already_used" end
    if not camp.canSmith then return false, "upgrade_blocked_by_relic" end
    local ok = run:upgradeCard(cardUid)
    if not ok then return false, "card_not_upgradeable" end
    camp.campChoice = "upgrade"
    camp.upgradesLeft = max(0, (camp.upgradesLeft or 1) - 1)
    if camp.upgradesLeft == 0 then
        camp.used = true
        camp.complete = true
        camp.result = "complete"
    end
    return true
end

function Rooms.campDig(run, camp)
    if not camp or camp.used or camp.complete then return false, "camp_already_used" end
    if not camp.canDig then return false, "no_shovel" end
    camp.used = true
    camp.campChoice = "dig"
    local rTier = rollRelicTierFromRunPool(run, "shovel")
    local draw = rollRelicFromRunPool(run, rTier, { room = "camp" })
    run:obtainRelic(draw.id)
    camp.complete = true
    camp.result = "complete"
    return true, draw.id
end

function Rooms.campLift(run, camp)
    if not camp or camp.used or camp.complete then return false, "camp_already_used" end
    if not camp.canLift then return false, "cannot_lift" end
    camp.used = true
    camp.campChoice = "lift"
    run.relicCounters.girya = (run.relicCounters.girya or 0) + 1
    camp.complete = true
    camp.result = "complete"
    return true, run.relicCounters.girya
end

function Rooms.campToke(run, camp, cardUid)
    if not camp or camp.used or camp.complete then return false, "camp_already_used" end
    if not camp.canToke then return false, "no_peace_pipe" end
    local target = nil
    for _, c in ipairs(run.deck or {}) do
        if c.uid == cardUid then target = c; break end
    end
    if not target or not Cards.isRemovable(run.cardCatalog, target) then
        return false, "card_not_removable"
    end
    camp.used = true
    camp.campChoice = "toke"
    run:removeCard(cardUid)
    camp.complete = true
    camp.result = "complete"
    return true
end

-- =========================================================================
-- 4. TREASURE CHEST & BOSS TREASURE (Exact STS1 abyss_treasure.lua parity)
-- =========================================================================

local CHEST_RULES = {
    small = { common = 75, uncommon = 100, goldChance = 50, goldAmount = 25 },
    medium = { common = 35, uncommon = 85, goldChance = 35, goldAmount = 50 },
    large = { common = 0, uncommon = 75, goldChance = 50, goldAmount = 75 },
}

local CURSE_ORDER = { "regret", "injury", "shame", "parasite", "normality", "doubt", "writhe", "pain", "decay", "clumsy" }

local function chestRewardRule(kind, roll)
    local rule = CHEST_RULES[kind] or CHEST_RULES.small
    local tier = roll < rule.common and "common" or (roll < rule.uncommon and "uncommon" or "rare")
    return tier, roll < rule.goldChance, rule.goldAmount
end

function Rooms.createTreasure(run, forcedTier)
    local rng = streamRng(run, "treasureRng")
    local kindRoll = Rng.randomIntBetween(rng, 0, 99)
    local kind = forcedTier or (kindRoll < 50 and "small" or (kindRoll < 83 and "medium" or "large"))
    local rewardRoll = Rng.randomIntBetween(rng, 0, 99)
    local relicTier, hasGold = chestRewardRule(kind, rewardRoll)
    return {
        kind = "treasure",
        type = "treasure",
        floor = run.floor,
        complete = false,
        result = false,
        tier = kind,
        opened = false,
        chest = {
            kind = kind,
            kindRoll = kindRoll,
            rewardRoll = rewardRoll,
            relicTier = relicTier,
            goldReward = hasGold,
            opened = false,
        },
        reward = { items = {} },
        gold = 0,
        goldClaimed = true,
        relics = {},
        curseAdded = nil,
    }
end

function Rooms.createBossTreasure(run, floorNum)
    local items = {}
    local relicIds = {}
    for slot = 1, 3 do
        local draw = rollRelicFromRunPool(run, "boss", { room = "treasure", floor = floorNum or run.floor })
        items[slot] = {
            slot = slot,
            kind = "relic",
            id = draw.id,
            sourceId = draw.sourceId,
            amount = 0,
            available = not draw.unavailable,
            origin = "boss",
        }
        relicIds[slot] = draw.id
    end
    return {
        kind = "treasure",
        type = "treasure",
        roomKind = "boss_treasure",
        floor = floorNum or run.floor,
        complete = false,
        result = false,
        chest = { kind = "boss", opened = false },
        reward = { items = items, relics = relicIds },
        chosenRelic = false,
    }
end

function Rooms.openTreasure(run, flow)
    if not flow or (flow.chest and flow.chest.opened) or flow.opened then
        return false, "chest_already_open"
    end
    local chest = flow.chest
    if chest then
        chest.opened = true
    end
    flow.opened = true

    if chest and chest.kind == "boss" then
        return true, flow
    end

    local rng = streamRng(run, "treasureRng")
    local kind = (chest and chest.kind) or flow.tier or "small"
    local rewardRoll = (chest and chest.rewardRoll) or Rng.randomIntBetween(rng, 0, 99)
    local tier, hasGold, goldAmount = chestRewardRule(kind, rewardRoll)

    local items = {}
    local nextSlot = 0
    local function addItem(it)
        nextSlot = nextSlot + 1
        it.slot = nextSlot
        items[#items + 1] = it
        return it
    end

    -- beforeOpen: Matryoshka + Cursed Key (in held relic order)
    for _, held in ipairs(run.relics or {}) do
        if held == "matryoshka" and (run.relicCounters.matryoshka or 0) > 0 then
            local rem = run.relicCounters.matryoshka - 1
            run.relicCounters.matryoshka = rem == 0 and -2 or rem
            local mRng = (run.relicPool and run.relicPool.rng) or streamRng(run, "relicRng")
            local mTier = Rng.randomBoolean(mRng, 0.75) and "common" or "uncommon"
            local mDraw = rollRelicFromRunPool(run, mTier, { room = "treasure" })
            addItem({ kind = "relic", id = mDraw.id, sourceId = mDraw.sourceId, amount = 0, available = not mDraw.unavailable, origin = "matryoshka" })
            flow.relics[#flow.relics + 1] = { id = mDraw.id, claimed = false }
        elseif held == "cursed_key" then
            local cRng = streamRng(run, "cardRng")
            local curseId = CURSE_ORDER[Rng.randomIntBetween(cRng, 0, #CURSE_ORDER - 1) + 1]
            local added = run:obtainCard(curseId)
            if added then flow.curseAdded = curseId end
        end
    end

    -- Gold roll (exact STS1 ±10% binary32 range!)
    if hasGold then
        local g = Rng.randomFloat(rng, f32(goldAmount * f32(0.9)), f32(goldAmount * f32(1.1)))
        local amt = floor(g + 0.5)
        addItem({ kind = "gold", id = false, amount = amt })
        flow.gold = amt
        flow.goldClaimed = false
    end

    -- Base relic
    local draw = rollRelicFromRunPool(run, tier, { room = "treasure" })
    addItem({ kind = "relic", id = draw.id, sourceId = draw.sourceId, amount = 0, available = not draw.unavailable, origin = "base" })
    flow.relics[#flow.relics + 1] = { id = draw.id, claimed = false }

    -- afterOpen: N'loth's Hungry Face removes first relic
    if hasRelic(run, "nloths_mask") and (run.relicCounters.nloths_mask or 0) > 0 then
        run.relicCounters.nloths_mask = -2
        for idx, it in ipairs(items) do
            if it.kind == "relic" then
                table.remove(items, idx)
                break
            end
        end
        if #flow.relics > 0 then
            table.remove(flow.relics, 1)
        end
    end

    flow.reward = { items = items }
    return true, flow
end

function Rooms.claimTreasureSlot(run, flow, slot)
    if not flow or not flow.chest or not flow.chest.opened or not flow.reward then
        return false, "chest_closed"
    end
    local idx, item
    for i, it in ipairs(flow.reward.items or {}) do
        if it.slot == slot then
            idx, item = i, it
            break
        end
    end
    if not item then
        return false, "treasure_reward_unavailable"
    end
    if item.kind == "gold" then
        run:gainGold(item.amount)
        flow.goldClaimed = true
    elseif item.kind == "relic" then
        local ok, reason = run:obtainRelic(item.id)
        if not ok then return false, reason end
        for _, r in ipairs(flow.relics or {}) do
            if r.id == item.id and not r.claimed then r.claimed = true; break end
        end
    end
    table.remove(flow.reward.items, idx)
    if #flow.reward.items == 0 then
        flow.complete = true
        flow.result = item.kind
    end
    return true, item.kind
end

function Rooms.claimTreasureGold(run, chest)
    if not chest or not chest.opened or chest.goldClaimed then
        return false, "no_gold"
    end
    for _, it in ipairs((chest.reward and chest.reward.items) or {}) do
        if it.kind == "gold" then
            return Rooms.claimTreasureSlot(run, chest, it.slot)
        end
    end
    chest.goldClaimed = true
    local gained = run:gainGold(chest.gold)
    return true, gained
end

function Rooms.claimTreasureRelic(run, chest, idx)
    idx = idx or 1
    local entry = chest and chest.opened and chest.relics and chest.relics[idx]
    if not entry or entry.claimed then
        return false, "relic_unavailable"
    end
    for _, it in ipairs((chest.reward and chest.reward.items) or {}) do
        if it.kind == "relic" and it.id == entry.id then
            return Rooms.claimTreasureSlot(run, chest, it.slot)
        end
    end
    entry.claimed = true
    return run:obtainRelic(entry.id)
end

function Rooms.claimBossTreasure(run, flow, choice)
    if not flow or flow.roomKind ~= "boss_treasure" or flow.complete then
        return false, "wrong_node_type"
    end
    local items = flow.reward and flow.reward.items or {}
    if type(choice) ~= "number" or choice % 1 ~= 0 or choice < 0 or choice > #items then
        return false, "invalid_boss_relic_choice"
    end
    if choice > 0 then
        local item = items[choice]
        if not item or item.kind ~= "relic" then
            return false, "invalid_boss_relic_choice"
        end
        if item.available == false then return false, "boss_relic_unavailable" end
        local ok, reason = run:obtainRelic(item.id)
        if not ok then return false, reason end
        if flow.chest then flow.chest.opened = true end
        flow.chosenRelic = item.id
        table.remove(items, choice)
    end
    flow.complete = true
    flow.result = "boss_treasure_complete"
    return true, "boss_treasure_complete"
end

return Rooms
