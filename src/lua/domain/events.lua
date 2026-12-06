-- Declarative Event & Neow Opening Blessing Engine for Project Reborn.
-- Covers Neow + all 49 Act 1-3 events from data/release/launch-content.json & content.data_events.
-- Strict DAG: events -> { rng, cards, relics, potions, rooms }.

local Rng = require("domain.rng")
local Cards = require("domain.cards")
local Relics = require("domain.relics")
local Potions = require("domain.potions")
local Rooms = require("domain.rooms")

local DataEvents = require("content.data_events")

local Events = {}

local floor = math.floor
local max = math.max
local min = math.min

local REGISTRY = {}

function Events.register(id, spec)
    assert(type(id) == "string" and type(spec) == "table", "invalid event spec")
    spec.id = id
    REGISTRY[id] = spec
end

local function eventRng(run)
    return (run.streams and run.streams.eventRng) or run.rng or Rng.new(1)
end

local function hasRelic(run, id)
    if run.hasRelic then return run:hasRelic(id) end
    for _, r in ipairs(run.relics or {}) do
        if r == id then return true end
    end
    return false
end

local function pickCardUid(run, payload, predicate)
    if payload and payload.cardUid then
        for _, c in ipairs(run.deck or {}) do
            if c.uid == payload.cardUid and (not predicate or predicate(c)) then
                return c.uid
            end
        end
        return nil
    end
    for _, c in ipairs(run.deck or {}) do
        if not predicate or predicate(c) then
            return c.uid
        end
    end
    return nil
end

local function selectedRemovableCard(run, payload)
    if not payload or not payload.cardUid then return nil end
    return pickCardUid(run, payload, function(card)
        return Cards.isRemovable(run.cardCatalog, card)
    end)
end

local function payToRemoveCard(run, payload, cost)
    if run.gold < cost then return false, "insufficient_gold" end
    local uid = selectedRemovableCard(run, payload)
    if not uid or not run:removeCard(uid) then return false, "no_removable_card" end
    run.gold = run.gold - cost
    return true
end

local function takeDamage(run, amount)
    amount = max(0, floor(amount or 0))
    run.hp = max(1, (run.hp or 1) - amount)
    return amount
end

local function loseMaxHp(run, amount)
    amount = max(0, floor(amount or 0))
    run.maxHp = max(1, (run.maxHp or 1) - amount)
    run.hp = min(run.hp, run.maxHp)
    return amount
end

local function randomRelic(run, forcedRarity)
    local rng = eventRng(run)
    local rar = forcedRarity
    if not rar then
        local r = Rng.randomInt(rng, 99)
        rar = (r < 50 and "common") or (r < 83 and "uncommon") or "rare"
    end
    local rid = Relics.rollFromPool(rng, rar, run.relics, run.relicCatalog, run.character)
    run:obtainRelic(rid)
    return rid
end

local function randomCard(run, classFilter, rarity, upgraded)
    local rng = eventRng(run)
    local pool = Cards.poolIds(run.cardCatalog, classFilter or (run.character or "ironclad"), rarity)
    if #pool == 0 then
        pool = Cards.poolIds(run.cardCatalog, classFilter or (run.character or "ironclad"))
    end
    local cid = pool[Rng.randomInt(rng, max(0, #pool - 1)) + 1] or "strike"
    return run:obtainCard(cid, upgraded == true)
end

local function transformOne(run, uid, upgraded)
    if not uid then return nil end
    local removed = run:removeCard(uid)
    if not removed then return nil end
    return randomCard(run, run.character or "ironclad", nil, upgraded)
end

local function done(summary, extra)
    local out = { done = true, summary = summary }
    if type(extra) == "table" then
        for k, v in pairs(extra) do out[k] = v end
    end
    return out
end

-- =========================================================================
-- NEOW OPENING BLESSINGS (Exact STS1 abyss_neow.lua multi-stage parity)
-- =========================================================================

local NEOW_CAT0 = { "THREE_CARDS", "ONE_RANDOM_RARE_CARD", "REMOVE_CARD", "UPGRADE_CARD", "TRANSFORM_CARD", "RANDOM_COLORLESS" }
local NEOW_CAT1 = { "THREE_SMALL_POTIONS", "RANDOM_COMMON_RELIC", "TEN_PERCENT_HP_BONUS", "THREE_ENEMY_KILL", "HUNDRED_GOLD" }
local NEOW_DRAWBACKS = { "TEN_PERCENT_HP_LOSS", "NO_GOLD", "CURSE", "PERCENT_DAMAGE" }

local function neowPick(rng, list)
    return list[Rng.randomIntBetween(rng, 0, #list - 1) + 1]
end

local function neowHpBonus(maxHp)
    return floor(Rng.float32(Rng.float32(maxHp) * Rng.float32(0.1)))
end

local function drawRelicFromPool(run, tier, opts)
    opts = opts or {}
    if run.relicPool then
        local owned, deck = {}, {}
        for _, rid in ipairs(run.relics or {}) do
            owned[#owned + 1] = Relics.sourceId(rid, run.relicCatalog)
        end
        for _, card in ipairs(run.deck or {}) do
            local def = Cards.lookup(run.cardCatalog, card.cardId or card.id)
            if def and def.type and def.rarity then
                deck[#deck + 1] = { type = tostring(def.type):upper(), rarity = tostring(def.rarity):upper() }
            end
        end
        local rTier = tier
        if not rTier and opts.channel then
            rTier = Relics.rollPoolTier(run.relicPool, opts.channel)
        end
        local draw = Relics.drawFromPool(run.relicPool, rTier or "common", {
            act = run.act or 1,
            floor = run.floor or 1,
            room = opts.room or "event",
            owned = owned,
            deck = deck,
            endless = false,
        }, opts)
        return draw.id
    end
    return randomRelic(run, tier)
end

local function potionCount(run)
    local n = 0
    for s = 1, (run.potionSlots or 3) do
        if run.potions and run.potions[s] then n = n + 1 end
    end
    return n
end

function Events.createNeow(run, bossCount)
    return {
        id = "neow",
        stage = "neow_intro",
        step = "neow_intro",
        neowBossCount = bossCount or 0,
        choices = { "continue" },
        completed = false,
        result = nil,
    }
end

local function neowPrepareOffers(run, state)
    state.hpBonus = neowHpBonus(run.maxHp)
    state.damageLabel = floor(run.hp / 10) * 3
    if (state.neowBossCount or 0) == 0 then
        state.rewards = {
            { type = "THREE_ENEMY_KILL", drawback = "NONE" },
            { type = "TEN_PERCENT_HP_BONUS", drawback = "NONE" },
        }
    else
        local rng = Rng.new(run.seed)
        local first = neowPick(rng, NEOW_CAT0)
        local second = neowPick(rng, NEOW_CAT1)
        local drawback = neowPick(rng, NEOW_DRAWBACKS)
        local third = { "RANDOM_COLORLESS_2" }
        if drawback ~= "CURSE" then third[#third + 1] = "REMOVE_TWO" end
        third[#third + 1] = "ONE_RARE_RELIC"
        third[#third + 1] = "THREE_RARE_CARDS"
        if drawback ~= "NO_GOLD" then third[#third + 1] = "TWO_FIFTY_GOLD" end
        third[#third + 1] = "TRANSFORM_TWO_CARDS"
        if drawback ~= "TEN_PERCENT_HP_LOSS" then third[#third + 1] = "TWENTY_PERCENT_HP_BONUS" end
        state.rewards = {
            { type = first, drawback = "NONE" },
            { type = second, drawback = "NONE" },
            { type = neowPick(rng, third), drawback = drawback },
            { type = neowPick(rng, { "BOSS_RELIC" }), drawback = "NONE" },
        }
        state.neowRng = rng
    end
    state.stage = "neow_blessing"
    return { done = false, summary = "neow_blessing" }
end

local function neowResult(state)
    state.stage = "neow_result"
    return { done = false, summary = "neow_result" }
end

Events.register("neow", {
    act = 1,
    options = function(run, state)
        if state.stage == "neow_intro" then
            return { { choice = "continue", enabled = true } }
        elseif state.stage == "neow_blessing" then
            local rows = {}
            for i = 1, #(state.rewards or {}) do
                rows[i] = { choice = "reward_" .. i, enabled = true }
            end
            return rows
        elseif state.stage == "neow_choose_card" then
            return { { choice = "select", enabled = true } }
        elseif state.stage == "neow_card_reward" then
            local rows = {}
            for i = 1, #(state.cardOffers or {}) do
                rows[i] = { choice = "claim_" .. i, enabled = true }
            end
            rows[#rows + 1] = { choice = "skip", enabled = true }
            return rows
        elseif state.stage == "neow_potions" then
            local rows = {}
            local full = potionCount(run) >= (run.potionSlots or 3)
            for i, offer in ipairs(state.potionOffers or {}) do
                rows[i] = {
                    choice = "potion_" .. i,
                    enabled = (not offer.claimed) and (not full or hasRelic(run, "sozu")),
                }
            end
            rows[#rows + 1] = { choice = "skip", enabled = true }
            return rows
        elseif state.stage == "neow_result" then
            return { { choice = "leave", enabled = true } }
        end
        return {}
    end,
    choose = function(run, state, choiceId, payload)
        if state.stage == "neow_intro" then
            if choiceId ~= "continue" then return nil, "invalid_event_choice" end
            return neowPrepareOffers(run, state)
        elseif state.stage == "neow_blessing" then
            local idxStr = type(choiceId) == "string" and choiceId:match("^reward_([1234])$")
            local offer = idxStr and state.rewards and state.rewards[tonumber(idxStr)]
            if not offer then return nil, "invalid_event_choice" end
            if offer.drawback == "NO_GOLD" then
                run.gold = 0
            elseif offer.drawback == "TEN_PERCENT_HP_LOSS" then
                loseMaxHp(run, state.hpBonus)
            elseif offer.drawback == "PERCENT_DAMAGE" then
                takeDamage(run, floor(run.hp / 10) * 3)
            end
            state.selectedType = offer.type
            state.selectedDrawback = offer.drawback
            local kind = offer.type
            local res
            if kind == "THREE_SMALL_POTIONS" then
                local pool = Potions.sourcePool(run.character)
                local pRng = (run.streams and run.streams.potionRng) or Rng.new(run.seed)
                local offers = {}
                for i = 1, 3 do
                    local sel = neowPick(pRng, pool)
                    offers[i] = { id = sel.id, claimed = false }
                end
                state.potionOffers = offers
                state.stage = "neow_potions"
                res = { done = false, summary = "neow_potions" }
            elseif kind == "THREE_CARDS" or kind == "THREE_RARE_CARDS" or kind == "RANDOM_COLORLESS" or kind == "RANDOM_COLORLESS_2" then
                local srcPools = Cards.sourcePools(run.cardCatalog, run.character)
                local colorless = kind == "RANDOM_COLORLESS" or kind == "RANDOM_COLORLESS_2"
                local choices, used = {}, {}
                for _ = 1, 3 do
                    local rar = Rng.randomBoolean(state.neowRng, Rng.float32(0.33)) and "uncommon" or "common"
                    if kind == "THREE_RARE_CARDS" or kind == "RANDOM_COLORLESS_2" then rar = "rare"
                    elseif colorless and rar == "common" then rar = "uncommon" end
                    local pool = colorless and srcPools.colorlessShop[rar] or srcPools.reward[rar]
                    local cid
                    repeat
                        cid = neowPick(colorless and run.streams.cardRng or state.neowRng, pool)
                    until not used[cid]
                    used[cid] = true
                    choices[#choices + 1] = { cardId = cid, rarity = rar }
                end
                state.cardOffers = choices
                state.stage = "neow_card_reward"
                res = { done = false, summary = "neow_card_reward" }
            elseif kind == "REMOVE_CARD" or kind == "REMOVE_TWO" or kind == "TRANSFORM_CARD" or kind == "TRANSFORM_TWO_CARDS" or kind == "UPGRADE_CARD" then
                state.selectionTotal = (kind == "REMOVE_TWO" or kind == "TRANSFORM_TWO_CARDS") and 2 or 1
                state.selectedUids = {}
                state.stage = "neow_choose_card"
                res = { done = false, summary = "neow_choose_card" }
            elseif kind == "RANDOM_COMMON_RELIC" then
                local rid = drawRelicFromPool(run, "common", { room = "neow" })
                run:obtainRelic(rid)
                res = neowResult(state)
            elseif kind == "ONE_RARE_RELIC" then
                local rid = drawRelicFromPool(run, "rare", { room = "neow" })
                run:obtainRelic(rid)
                res = neowResult(state)
            elseif kind == "BOSS_RELIC" then
                if #run.relics > 0 then table.remove(run.relics, 1) end
                local rid = drawRelicFromPool(run, "boss", { room = "neow" })
                run:obtainRelic(rid)
                res = neowResult(state)
            elseif kind == "THREE_ENEMY_KILL" then
                run:obtainRelic("neows_lament")
                res = neowResult(state)
            elseif kind == "TEN_PERCENT_HP_BONUS" or kind == "TWENTY_PERCENT_HP_BONUS" then
                run:gainMaxHp(state.hpBonus * (kind == "TWENTY_PERCENT_HP_BONUS" and 2 or 1), true)
                res = neowResult(state)
            elseif kind == "HUNDRED_GOLD" or kind == "TWO_FIFTY_GOLD" then
                run:gainGold(kind == "HUNDRED_GOLD" and 100 or 250)
                res = neowResult(state)
            elseif kind == "ONE_RANDOM_RARE_CARD" then
                local srcPools = Cards.sourcePools(run.cardCatalog, run.character)
                local pool = srcPools and srcPools.reward and srcPools.reward.rare or Cards.poolIds(run.cardCatalog, run.character, "rare")
                run:obtainCard(neowPick(state.neowRng, pool))
                res = neowResult(state)
            else
                return nil, "invalid_neow_reward"
            end
            if offer.drawback == "CURSE" then
                local curses = { "clumsy", "decay", "doubt", "injury", "normality", "pain", "parasite", "regret", "shame", "writhe" }
                run:obtainCard(neowPick(run.streams.cardRng, curses))
            end
            return res
        elseif state.stage == "neow_potions" then
            if choiceId == "skip" then
                return neowResult(state)
            end
            local idxStr = type(choiceId) == "string" and choiceId:match("^potion_([123])$")
            local offer = idxStr and state.potionOffers and state.potionOffers[tonumber(idxStr)]
            if not offer or offer.claimed then return nil, "invalid_event_choice" end
            if hasRelic(run, "sozu") then
                offer.claimed = true
                return { done = false, summary = "potion_blocked" }
            end
            local ok, why = run:obtainPotion(offer.id)
            if not ok then return nil, why end
            offer.claimed = true
            return { done = false, summary = "potion_claimed" }
        elseif state.stage == "neow_card_reward" then
            if choiceId == "skip" then return neowResult(state) end
            local idxStr = type(choiceId) == "string" and choiceId:match("^claim_([123])$")
            local offer = idxStr and state.cardOffers and state.cardOffers[tonumber(idxStr)]
            if not offer then return nil, "invalid_event_choice" end
            run:obtainCard(offer.cardId)
            return neowResult(state)
        elseif state.stage == "neow_choose_card" then
            if choiceId ~= "select" then return nil, "invalid_event_choice" end
            local kind = state.selectedType
            local pred = kind == "UPGRADE_CARD"
                and function(c) return Cards.canUpgrade(run.cardCatalog, c) end
                or function(c) return Cards.isRemovable(run.cardCatalog, c) end
            local uid = pickCardUid(run, payload, pred)
            if not uid then return nil, "invalid_card" end
            state.selectedUids[#state.selectedUids + 1] = uid
            if #state.selectedUids < (state.selectionTotal or 1) then
                return { done = false, summary = "choose_card" }
            end
            for _, id in ipairs(state.selectedUids) do
                if kind == "UPGRADE_CARD" then run:upgradeCard(id)
                elseif kind == "REMOVE_CARD" or kind == "REMOVE_TWO" then run:removeCard(id)
                else transformOne(run, id, false) end
            end
            return neowResult(state)
        elseif state.stage == "neow_result" then
            if choiceId ~= "leave" then return nil, "invalid_event_choice" end
            return done("complete")
        end
        return nil, "invalid_neow_choice"
    end,
})

-- =========================================================================
-- ALL 49 ACT 1-3 EVENTS
-- =========================================================================

-- 1. The Cleric
Events.register("cleric", {
    act = 1, poolMode = "restricted-seven",
    choices = { "heal", "purify", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "heal" then
            if run.gold < 35 then return nil, "insufficient_gold" end
            run.gold = run.gold - 35
            run:heal(floor(run.maxHp * 0.25 + 0.5))
            return done("cleric_healed")
        elseif cid == "purify" then
            if run.gold < 50 then return nil, "insufficient_gold" end
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if not uid then return nil, "no_removable_card" end
            run.gold = run.gold - 50
            run:removeCard(uid)
            return done("cleric_purified")
        elseif cid == "leave" then
            return done("left")
        end
        return nil, "invalid_choice"
    end,
})

-- 2. Purifier
Events.register("purifier", {
    act = "shared", poolMode = "restricted-seven",
    choices = { "pray", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "pray" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if uid then run:removeCard(uid) end
            return done("purified")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 3. World of Goop
Events.register("goop", {
    act = 1, poolMode = "restricted-seven",
    choices = { "gather", "leave" },
    choose = function(run, _, cid)
        if cid == "gather" then
            takeDamage(run, 11)
            run:gainGold(75)
            return done("gathered_goop")
        elseif cid == "leave" then
            local loss = min(run.gold, Rng.randomIntBetween(eventRng(run), 20, 50))
            run.gold = run.gold - loss
            return done("left_goop")
        end
        return nil, "invalid_choice"
    end,
})

-- 4. Upgrade Shrine
Events.register("upgrade_shrine", {
    act = "shared", poolMode = "restricted-seven",
    choices = { "upgrade", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "upgrade" then
            local uid = pickCardUid(run, payload, function(c) return Cards.canUpgrade(run.cardCatalog, c) end)
            if uid then run:upgradeCard(uid) end
            return done("upgraded")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 5. Wing Statue (Golden Wing)
Events.register("golden_wing", {
    act = 1, poolMode = "restricted-seven",
    choices = { "endure_damage", "purge", "take_gold", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "endure_damage" or cid == "purge" then
            takeDamage(run, 7)
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if uid then run:removeCard(uid) end
            return done("purged_wing")
        elseif cid == "take_gold" then
            local g = Rng.randomIntBetween(eventRng(run), 50, 80)
            run:gainGold(g)
            return done("wing_gold")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 6. Shining Light
Events.register("shining_light", {
    act = 1, poolMode = "restricted-seven",
    choices = { "accept", "leave" },
    prepare = function(run, state)
        state.damage = floor(Rng.float32(run.maxHp * Rng.float32(0.20)) + 0.5)
    end,
    options = function(run)
        local hasUp = false
        for _, c in ipairs(run.deck or {}) do
            if Cards.canUpgrade(run.cardCatalog, c) then hasUp = true; break end
        end
        return {
            { choice = "accept", enabled = hasUp },
            { choice = "leave", enabled = true },
        }
    end,
    choose = function(run, state, cid)
        if cid == "accept" then
            local cards = {}
            for _, c in ipairs(run.deck or {}) do
                if Cards.canUpgrade(run.cardCatalog, c) then
                    cards[#cards + 1] = c
                end
            end
            if #cards == 0 then return nil, "card_not_upgradeable" end
            local rng = (run.streams and run.streams.miscRng) or run.rng or Rng.new(1)
            Rng.shuffle(rng, cards)
            local dmg = state.damage or floor(Rng.float32(run.maxHp * Rng.float32(0.20)) + 0.5)
            takeDamage(run, dmg)
            for i = 1, min(2, #cards) do
                Cards.upgrade(run.cardCatalog, cards[i])
            end
            return done("complete")
        elseif cid == "leave" then
            return done("complete")
        end
        return nil, "invalid_choice"
    end,
})

-- 7. Golden Shrine
Events.register("golden_shrine", {
    act = "shared", poolMode = "restricted-seven",
    choices = { "pray", "desecrate", "leave" },
    choose = function(run, _, cid)
        if cid == "pray" then
            run:gainGold(100)
            return done("prayed_gold")
        elseif cid == "desecrate" then
            run:gainGold(275)
            run:obtainCard("regret")
            return done("desecrated")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 8. Living Wall
Events.register("living_wall", {
    act = 1, choices = { "forget", "change", "grow" },
    choose = function(run, _, cid, payload)
        if cid == "forget" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if uid then run:removeCard(uid) end
            return done("forgotten")
        elseif cid == "change" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            transformOne(run, uid, false)
            return done("changed")
        elseif cid == "grow" then
            local uid = pickCardUid(run, payload, function(c) return Cards.canUpgrade(run.cardCatalog, c) end)
            if uid then run:upgradeCard(uid) end
            return done("grown")
        end
        return nil, "invalid_choice"
    end,
})

-- 9. Fountain of Cleansing
Events.register("fountain", {
    act = "shared", choices = { "cleanse", "leave" },
    choose = function(run, _, cid)
        if cid == "cleanse" then
            local toRemove = {}
            for _, c in ipairs(run.deck or {}) do
                local def = Cards.lookup(run.cardCatalog, c.cardId or c.id)
                if Cards.isCurse(def) and Cards.isRemovable(run.cardCatalog, c) then
                    toRemove[#toRemove + 1] = c.uid
                end
            end
            for _, uid in ipairs(toRemove) do run:removeCard(uid) end
            return done("cleansed_" .. tostring(#toRemove))
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 10. The Ssssserpent
Events.register("sssserpent", {
    act = 1, choices = { "agree", "disagree", "confirm", "leave" },
    choose = function(run, _, cid)
        if cid == "agree" or cid == "confirm" then
            run:gainGold(175)
            run:obtainCard("doubt")
            return done("agreed_serpent")
        elseif cid == "disagree" or cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 11. Big Fish
Events.register("big_fish", {
    act = 1, choices = { "banana", "donut", "box", "leave" },
    choose = function(run, _, cid)
        if cid == "banana" then
            run:heal(floor(run.maxHp / 3))
            return done("ate_banana")
        elseif cid == "donut" then
            run:gainMaxHp(5, true)
            return done("ate_donut")
        elseif cid == "box" then
            randomRelic(run)
            run:obtainCard("regret")
            return done("opened_box")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 12. Accursed Blacksmith
Events.register("accursed_blacksmith", {
    act = "shared", choices = { "forge", "rummage", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "forge" then
            local uid = pickCardUid(run, payload, function(c) return Cards.canUpgrade(run.cardCatalog, c) end)
            if uid then run:upgradeCard(uid) end
            return done("forged")
        elseif cid == "rummage" then
            run:obtainRelic("warped_tongs")
            run:obtainCard("pain")
            return done("rummaged")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 13. Bonfire Spirits
Events.register("bonfire", {
    act = "shared", choices = { "approach", "offer", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "approach" or cid == "offer" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if not uid then return done("no_card") end
            local target = nil
            for _, c in ipairs(run.deck) do if c.uid == uid then target = c; break end end
            local def = target and Cards.lookup(run.cardCatalog, target.cardId or target.id)
            run:removeCard(uid)
            local rar = def and def.rarity or "common"
            if def and Cards.isCurse(def) then
                run:obtainRelic("spirit_poop")
            elseif rar == "common" then
                run:heal(5)
            elseif rar == "uncommon" then
                run:heal(run.maxHp)
            elseif rar == "rare" then
                run:gainMaxHp(10, false)
                run:heal(run.maxHp)
            end
            return done("offered_" .. rar)
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 14. Transmogrifier
Events.register("transmogrifier", {
    act = "shared", choices = { "change", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "change" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            transformOne(run, uid, false)
            return done("transformed")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 15. Scrap Ooze
Events.register("scrap_ooze", {
    act = 1, choices = { "search", "leave" },
    choose = function(run, state, cid)
        if cid == "search" then
            state.tries = (state.tries or 0) + 1
            local dmg = 2 + state.tries
            local chance = 15 + state.tries * 10
            takeDamage(run, dmg)
            if Rng.randomInt(eventRng(run), 99) < chance then
                local rid = randomRelic(run)
                return done("found_" .. rid)
            end
            return { done = false, summary = "missed_ooze", tries = state.tries }
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 16. Wheel of Change
Events.register("wheel", {
    act = "shared", choices = { "spin", "leave" },
    options = function(_, state)
        if state.step == "wheel_choose_card" then return { { choice = "purge", enabled = true } } end
        return { { choice = "spin", enabled = true }, { choice = "leave", enabled = true } }
    end,
    choose = function(run, state, cid, payload)
        if state.step == "wheel_choose_card" then
            if cid ~= "purge" then return nil, "invalid_choice" end
            local uid = selectedRemovableCard(run, payload)
            if not uid or not run:removeCard(uid) then return nil, "no_removable_card" end
            return done("wheel_remove")
        end
        if cid == "spin" or cid == "accept" then
            local roll = Rng.randomInt(eventRng(run), 5)
            if roll == 0 then
                run:gainGold((run.act or 1) * 100)
                return done("wheel_gold")
            elseif roll == 1 then
                local rid = randomRelic(run)
                return done("wheel_relic_" .. rid)
            elseif roll == 2 then
                run:heal(run.maxHp)
                return done("wheel_heal")
            elseif roll == 3 then
                run:obtainCard("decay")
                return done("wheel_curse")
            elseif roll == 4 then
                state.step = "wheel_choose_card"
                return { done = false, summary = "wheel_choose_card" }
            else
                takeDamage(run, floor(run.maxHp * 0.10 + 0.5))
                return done("wheel_shiv")
            end
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 17. Lab
Events.register("lab", {
    act = "shared", choices = { "take", "claim_1", "claim_2", "claim_3", "leave" },
    choose = function(run, _, cid)
        if cid == "take" or cid:sub(1, 5) == "claim" then
            local rng = eventRng(run)
            for _ = 1, 3 do
                run:obtainPotion(Potions.rollRandom(rng, run.potionCatalog, run.character))
            end
            return done("lab_potions")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 18. The Woman in Blue
Events.register("woman_in_blue", {
    act = "shared", choices = { "buy_1", "buy_2", "buy_3", "leave" },
    choose = function(run, _, cid)
        local costs = { buy_1 = { 20, 1 }, buy_2 = { 30, 2 }, buy_3 = { 40, 3 } }
        if costs[cid] then
            local cost, n = costs[cid][1], costs[cid][2]
            if run.gold < cost then return nil, "insufficient_gold" end
            run.gold = run.gold - cost
            local rng = eventRng(run)
            for _ = 1, n do
                run:obtainPotion(Potions.rollRandom(rng, run.potionCatalog, run.character))
            end
            return done("bought_" .. tostring(n) .. "_potions")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 19. We Meet Again!
Events.register("we_meet_again", {
    act = "shared", choices = { "trade_potion", "trade_gold", "trade_card", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "trade_potion" then
            for s = 1, (run.potionSlots or 3) do
                if run.potions[s] then
                    run.potions[s] = nil
                    local rid = randomRelic(run)
                    return done("traded_potion_for_" .. rid)
                end
            end
            return nil, "no_potion"
        elseif cid == "trade_gold" then
            local cost = min(run.gold, 50)
            if cost <= 0 then return nil, "insufficient_gold" end
            run.gold = run.gold - cost
            local rid = randomRelic(run)
            return done("traded_gold_for_" .. rid)
        elseif cid == "trade_card" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if not uid then return nil, "no_card" end
            run:removeCard(uid)
            local rid = randomRelic(run)
            return done("traded_card_for_" .. rid)
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 20. Old Beggar
Events.register("beggar", {
    act = 2, choices = { "donate", "leave" },
    options = function(run)
        return {
            { choice = "donate", enabled = run.gold >= 75, reason = run.gold < 75 and "金币不足" or nil },
            { choice = "leave", enabled = true },
        }
    end,
    choose = function(run, _, cid, payload)
        if cid == "donate" or cid == "purge" or cid == "confirm" then
            local ok, err = payToRemoveCard(run, payload, 75)
            if not ok then return nil, err end
            return done("beggar_purged")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 21. The Mausoleum
Events.register("mausoleum", {
    act = 2, choices = { "open", "leave" },
    choose = function(run, _, cid)
        if cid == "open" then
            local rid = randomRelic(run)
            if Rng.randomBoolean(eventRng(run)) then
                run:obtainCard("writhe")
            end
            return done("mausoleum_" .. rid)
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 22. Traveling Merchant
Events.register("traveling_merchant", {
    act = 2, choices = { "buy", "steal", "leave" },
    prepare = function(_, state)
        state.stage = "intro"
    end,
    options = function(run, state)
        if state.stage == "intro" then
            return {
                { choice = "buy", enabled = (run.gold or 0) >= 85 },
                { choice = "steal", enabled = true },
                { choice = "leave", enabled = true },
            }
        elseif state.stage == "result" then
            return { { choice = "leave", enabled = true } }
        end
        return {}
    end,
    choose = function(run, state, cid)
        if state.stage == "result" then
            if cid == "leave" then return done("complete") end
            return nil, "invalid_event_choice"
        end
        if cid == "leave" then return done("complete") end
        if cid == "buy" then
            if (run.gold or 0) < 85 then return nil, "insufficient_gold" end
            local rid = drawRelicFromPool(run, nil, { channel = "event", screenless = true, room = "event" })
            run.gold = run.gold - 85
            run:obtainRelic(rid)
            state.stage = "result"
            return { done = false, summary = "merchant_bought_" .. rid }
        elseif cid == "steal" then
            local rid = drawRelicFromPool(run, nil, { channel = "event", screenless = true, room = "event" })
            run:obtainRelic(rid)
            run:obtainCard("shame")
            state.stage = "result"
            return { done = false, summary = "merchant_stole_" .. rid }
        end
        return nil, "invalid_event_choice"
    end,
})

-- 23. Back to Basics
Events.register("back_to_basics", {
    act = 2, choices = { "elegance", "simplicity", "purge", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "elegance" or cid == "purge" then
            local uid = pickCardUid(run, payload, function(c) return Cards.isRemovable(run.cardCatalog, c) end)
            if uid then run:removeCard(uid) end
            return done("elegance_removed")
        elseif cid == "simplicity" then
            for _, c in ipairs(run.deck or {}) do
                local id = c.cardId or c.id
                local isBasic = (id == "strike" or id == "defend")
-- @FEATURE_START:ineffaCharacter
                isBasic = isBasic or id == "strike_blue" or id == "defend_blue" or id == "strike_b" or id == "defend_b"
-- @FEATURE_END:ineffaCharacter
                if isBasic then
                    Cards.upgrade(run.cardCatalog, c)
                end
            end
            return done("simplicity_upgraded")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 24. Council of Ghosts
Events.register("ghosts", {
    act = 2, choices = { "accept", "leave" },
    choose = function(run, _, cid)
        if cid == "accept" then
            loseMaxHp(run, floor(run.maxHp * 0.5 + 0.5))
            for _ = 1, 5 do run:obtainCard("apparition") end
            return done("accepted_ghosts")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 25. Falling
Events.register("falling", {
    act = 3, choices = { "continue", "skill", "power", "attack", "escape", "leave" },
    prepare = function(run, state)
        local groups = { attack = {}, skill = {}, power = {} }
        for _, card in ipairs(run.deck or {}) do
            local def = Cards.lookup(run.cardCatalog, card.cardId or card.id)
            local unbottled = not card.inBottleFlame and not card.inBottleLightning and not card.inBottleTornado
            if def and groups[def.type] and unbottled then
                groups[def.type][#groups[def.type] + 1] = card
            end
        end
        state.candidates = {}
        local rng = (run.streams and run.streams.miscRng) or run.rng or Rng.new(1)
        for _, kind in ipairs({ "attack", "skill", "power" }) do
            local cards = groups[kind]
            if #cards > 0 then
                state.candidates[kind] = cards[Rng.randomInt(rng, #cards - 1) + 1]
            end
        end
        state.stage = "intro"
    end,
    options = function(_, state)
        if state.stage == "intro" then
            return { { choice = "continue", enabled = true } }
        elseif state.stage == "result" then
            return { { choice = "leave", enabled = true } }
        elseif state.stage == "choice" then
            local cands = state.candidates or {}
            if not cands.skill and not cands.power and not cands.attack then
                return { { choice = "escape", enabled = true } }
            end
            return {
                { choice = "skill", enabled = cands.skill ~= nil },
                { choice = "power", enabled = cands.power ~= nil },
                { choice = "attack", enabled = cands.attack ~= nil },
            }
        end
        return {}
    end,
    choose = function(run, state, cid)
        if state.stage == "intro" then
            if cid ~= "continue" then return nil, "invalid_event_choice" end
            state.stage = "choice"
            return { done = false, summary = "falling_choose" }
        elseif state.stage == "result" then
            if cid ~= "leave" then return nil, "invalid_event_choice" end
            return done("complete")
        elseif state.stage == "choice" then
            if cid == "escape" then
                state.stage = "result"
                return { done = false, summary = "escaped" }
            end
            local selected = state.candidates and state.candidates[cid]
            if not selected then return nil, "event_condition_unmet" end
            run:removeCard(selected.uid)
            state.stage = "result"
            return { done = false, summary = "fell_" .. cid }
        end
        return nil, "invalid_event_choice"
    end,
})

-- 26. The Moai Head
Events.register("moai_head", {
    act = 3, choices = { "heal", "give_idol", "leave" },
    choose = function(run, _, cid)
        if cid == "heal" then
            loseMaxHp(run, floor(run.maxHp * 0.125 + 0.5))
            run:heal(run.maxHp)
            return done("moai_healed")
        elseif cid == "give_idol" then
            if not hasRelic(run, "golden_idol") then return nil, "no_golden_idol" end
            for i, r in ipairs(run.relics) do
                if r == "golden_idol" then table.remove(run.relics, i); break end
            end
            run:gainGold(333)
            return done("moai_sold_idol")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 27. Winding Halls
Events.register("winding_halls", {
    act = 3, choices = { "continue", "madness", "writhe", "max_hp", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "winding_choose" }
        elseif cid == "madness" then
            takeDamage(run, floor(run.maxHp * 0.125 + 0.5))
            run:obtainCard("madness")
            run:obtainCard("madness")
            return done("embrace_madness")
        elseif cid == "writhe" then
            run:heal(floor(run.maxHp * 0.25 + 0.5))
            run:obtainCard("writhe")
            return done("focus_writhe")
        elseif cid == "max_hp" then
            loseMaxHp(run, floor(run.maxHp * 0.05 + 0.5))
            return done("retrace_steps")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 28. Golden Idol
Events.register("golden_idol", {
    act = 1, choices = { "take", "leave", "injury", "damage", "max_hp" },
    choose = function(run, state, cid)
        if cid == "take" then
            if hasRelic(run, "golden_idol") then run:obtainRelic("circlet") else run:obtainRelic("golden_idol") end
            state.step = "trap"
            return { done = false, summary = "idol_taken_choose_trap" }
        elseif cid == "injury" then
            run:obtainCard("injury")
            return done("idol_injury")
        elseif cid == "damage" then
            takeDamage(run, floor(run.maxHp * 0.25 + 0.5))
            return done("idol_damage")
        elseif cid == "max_hp" then
            loseMaxHp(run, floor(run.maxHp * 0.08 + 0.5))
            return done("idol_max_hp")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 29. Sensory Stone
Events.register("sensory_stone", {
    act = 3, choices = { "continue", "one", "two", "three", "proceed", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "sensory_choose" }
        elseif cid == "one" then
            randomCard(run, "colorless")
            return done("sensory_1")
        elseif cid == "two" then
            takeDamage(run, 5)
            randomCard(run, "colorless")
            randomCard(run, "colorless")
            return done("sensory_2")
        elseif cid == "three" then
            takeDamage(run, 10)
            randomCard(run, "colorless")
            randomCard(run, "colorless")
            randomCard(run, "colorless")
            return done("sensory_3")
        elseif cid == "proceed" or cid == "leave" then return done("left") end
        return done("sensory_" .. tostring(cid))
    end,
})

-- 30. Tomb of Lord Red Mask
Events.register("tomb_red_mask", {
    act = 3, choices = { "wear", "pay", "leave" },
    choose = function(run, _, cid)
        if cid == "wear" then
            if not hasRelic(run, "red_mask") then return nil, "no_red_mask" end
            run:gainGold(222)
            return done("tomb_gold")
        elseif cid == "pay" then
            run.gold = 0
            run:obtainRelic("red_mask")
            return done("tomb_red_mask")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 31. The Joust
Events.register("joust", {
    act = 2, choices = { "continue", "support_challenger", "support_owner", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "joust_bet" }
        elseif cid == "support_challenger" then
            if run.gold < 50 then return nil, "insufficient_gold" end
            run.gold = run.gold - 50
            if Rng.randomInt(eventRng(run), 99) < 30 then
                run:gainGold(250)
                return done("joust_won_250")
            end
            return done("joust_lost")
        elseif cid == "support_owner" then
            if run.gold < 50 then return nil, "insufficient_gold" end
            run.gold = run.gold - 50
            if Rng.randomInt(eventRng(run), 99) < 70 then
                run:gainGold(100)
                return done("joust_won_100")
            end
            return done("joust_lost")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 32. The Library
Events.register("the_library", {
    act = 2, choices = { "read", "sleep", "leave" },
    choose = function(run, _, cid)
        if cid == "read" then
            local bundle = Rooms.generateCardReward(run, { tier = "normal", count = 3, fixedCount = true })
            local first = bundle.cards[1]
            if first then run:obtainCard(first.cardId, first.upgraded) end
            return done("library_read", { cardBundle = bundle })
        elseif cid == "sleep" then
            run:heal(floor(run.maxHp / 3 + 0.5))
            return done("library_slept")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 33. Mind Bloom
Events.register("mind_bloom", {
    act = 3, choices = { "fight", "awake", "rich", "healthy", "leave" },
    choose = function(run, _, cid)
        if cid == "fight" then
            local bosses = { "The Guardian", "Hexaghost", "Slime Boss" }
            local pick = bosses[Rng.randomInt(eventRng(run), 2) + 1]
            return done("mind_bloom_fight", { startCombat = pick, bonusRelicRarity = "rare", bonusGold = 100 })
        elseif cid == "awake" then
            for _, c in ipairs(run.deck or {}) do Cards.upgrade(run.cardCatalog, c) end
            run:obtainRelic("mark_of_bloom")
            return done("mind_bloom_awake")
        elseif cid == "rich" then
            run:gainGold(999)
            run:obtainCard("normality")
            run:obtainCard("normality")
            return done("mind_bloom_rich")
        elseif cid == "healthy" then
            run:heal(run.maxHp)
            run:obtainCard("doubt")
            return done("mind_bloom_healthy")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 34. Mysterious Sphere
Events.register("mysterious_sphere", {
    act = 3, choices = { "open", "fight", "leave" },
    choose = function(_, _, cid)
        if cid == "open" or cid == "fight" then
            return done("sphere_fight", { startCombat = "2 Orb Walkers", bonusRelicRarity = "rare" })
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 35. Hypnotizing Colored Mushrooms
Events.register("mushrooms", {
    act = 1, choices = { "fight", "heal", "leave" },
    choose = function(run, _, cid)
        if cid == "fight" then
            return done("mushroom_fight", { startCombat = "3 Fungi Beasts", bonusRelic = "odd_mushroom" })
        elseif cid == "heal" then
            run:heal(floor(run.maxHp * 0.25 + 0.5))
            run:obtainCard("parasite")
            return done("mushroom_healed")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 36. The Nest
Events.register("nest", {
    act = 2, choices = { "continue", "gold", "dagger", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "nest_choose" }
        elseif cid == "gold" then
            run:gainGold(99)
            return done("nest_gold")
        elseif cid == "dagger" then
            takeDamage(run, 6)
            run:obtainCard("ritual_dagger")
            return done("nest_dagger")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 37. Duplicator
Events.register("duplicator", {
    act = "shared", choices = { "copy", "select", "leave" },
    choose = function(run, _, cid, payload)
        if cid == "copy" or cid == "select" then
            local uid = pickCardUid(run, payload)
            for _, c in ipairs(run.deck or {}) do
                if c.uid == uid then
                    run:obtainCard(c.cardId or c.id, c.upgraded)
                    return done("duplicated_" .. (c.cardId or c.id))
                end
            end
            return done("no_card")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 38. Match and Keep!
Events.register("match_game", {
    act = "shared", choices = { "continue", "start", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "match_ready" }
        elseif cid == "start" then
            -- Deterministic 5-attempt simulation: grant 1-2 matched cards
            local rng = eventRng(run)
            local gained = 0
            for _ = 1, 2 do
                if Rng.randomBoolean(rng) then
                    randomCard(run, run.character)
                    gained = gained + 1
                end
            end
            return done("matched_" .. tostring(gained))
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 39. Dead Adventurer
Events.register("dead_adventurer", {
    act = 1, choices = { "search", "fight", "leave" },
    choose = function(run, state, cid)
        if cid == "search" then
            state.searches = (state.searches or 0) + 1
            local ambushChance = state.searches * 25
            if Rng.randomInt(eventRng(run), 99) < ambushChance then
                return done("adventurer_ambush", { startCombat = "lagavulin", bonusRelicRarity = "common" })
            end
            if state.searches == 1 then
                run:gainGold(30)
            else
                randomRelic(run)
            end
            if state.searches >= 3 then return done("adventurer_looted") end
            return { done = false, summary = "adventurer_found_" .. tostring(state.searches) }
        elseif cid == "fight" then
            return done("adventurer_fight", { startCombat = "lagavulin", bonusRelicRarity = "common" })
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 40. The Colosseum
Events.register("colosseum", {
    act = 2, choices = { "continue", "fight", "leave" },
    choose = function(_, _, cid)
        if cid == "continue" then return { done = false, summary = "colosseum_ready" }
        elseif cid == "fight" then
            return done("colosseum_fight", { startCombat = "Slavers", bonusRelicRarity = "rare", bonusGold = 100 })
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 41. Masked Bandits
Events.register("masked_bandits", {
    act = 2, choices = { "pay", "fight", "continue", "leave" },
    choose = function(run, _, cid)
        if cid == "pay" then
            run.gold = 0
            return done("bandits_paid")
        elseif cid == "fight" then
            return done("bandits_fight", { startCombat = "Masked Bandits", bonusRelic = "red_mask" })
        elseif cid == "continue" or cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 42. Cursed Tome
Events.register("cursed_tome", {
    act = 2, choices = { "read", "continue", "obtain", "stop", "claim", "skip", "leave" },
    choose = function(run, state, cid)
        if cid == "read" or cid == "continue" then
            state.page = (state.page or 0) + 1
            local pageDmg = ({ 1, 2, 3, 10 })[state.page] or 10
            takeDamage(run, pageDmg)
            if state.page >= 4 then
                local books = { "necronomicon", "enchiridion", "nilrys_codex" }
                local pick = books[Rng.randomInt(eventRng(run), 2) + 1]
                run:obtainRelic(pick)
                return done("obtained_" .. pick)
            end
            return { done = false, summary = "tome_page_" .. tostring(state.page) }
        elseif cid == "obtain" or cid == "claim" then
            takeDamage(run, 10)
            local books = { "necronomicon", "enchiridion", "nilrys_codex" }
            local pick = books[Rng.randomInt(eventRng(run), 2) + 1]
            run:obtainRelic(pick)
            return done("obtained_" .. pick)
        elseif cid == "stop" or cid == "skip" or cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 43. Forgotten Altar
Events.register("forgotten_altar", {
    act = 2, choices = { "offer_idol", "accept_trial", "smash", "leave" },
    choose = function(run, _, cid)
        if cid == "offer_idol" then
            if not hasRelic(run, "golden_idol") then return nil, "no_golden_idol" end
            for i, r in ipairs(run.relics) do
                if r == "golden_idol" then table.remove(run.relics, i); break end
            end
            run:obtainRelic("bloody_idol")
            return done("obtained_bloody_idol")
        elseif cid == "accept_trial" then
            run:gainMaxHp(5, false)
            takeDamage(run, floor(run.maxHp * 0.25 + 0.5))
            return done("altar_trial")
        elseif cid == "smash" then
            run:obtainCard("decay")
            return done("altar_smashed")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 44. Augmenter
Events.register("augmenter", {
    act = 2, choices = { "jax", "test_subject", "claim_core", "transform", "leave" },
    choose = function(run, _, cid)
        if cid == "jax" then
            run:obtainCard("jax")
            return done("obtained_jax")
        elseif cid == "test_subject" or cid == "claim_core" then
            run:obtainRelic("augmentation_core")
            return done("obtained_augmentation_core")
        elseif cid == "transform" then
            if run.transformRandomCards then run:transformRandomCards(2, false) end
            return done("augmenter_transformed")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 45. Vampires(?)
Events.register("vampires", {
    act = 2, choices = { "accept", "give_vial", "leave" },
    choose = function(run, _, cid)
        if cid == "accept" or cid == "give_vial" then
            if cid == "give_vial" then
                if not hasRelic(run, "blood_vial") then return nil, "no_blood_vial" end
                for i, r in ipairs(run.relics) do
                    if r == "blood_vial" then table.remove(run.relics, i); break end
                end
            else
                loseMaxHp(run, floor(run.maxHp * 0.30 + 0.5))
            end
            local kept = {}
            for _, c in ipairs(run.deck or {}) do
                local id = c.cardId or c.id
                local isStrike = (id == "strike")
-- @FEATURE_START:ineffaCharacter
                isStrike = isStrike or id == "strike_blue" or id == "strike_b"
-- @FEATURE_END:ineffaCharacter
                if not isStrike then
                    kept[#kept + 1] = c
                end
            end
            run.deck = kept
            for _ = 1, 5 do run:obtainCard("bite") end
            return done("vampires_" .. cid)
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 46. Designer In-Spire
local DESIGNER_COSTS = { adjust = 40, cleanup = 60, full = 90, transform = 60 }
Events.register("designer", {
    act = 2, choices = { "continue", "adjust", "cleanup", "full", "punch", "upgrade", "remove", "full_remove", "transform", "leave" },
    options = function(run)
        local choices = {}
        for _, choice in ipairs({ "adjust", "cleanup", "full", "transform", "punch", "leave" }) do
            local enabled = run.gold >= (DESIGNER_COSTS[choice] or 0)
            choices[#choices + 1] = { choice = choice, enabled = enabled, reason = not enabled and "金币不足" or nil }
        end
        return choices
    end,
    choose = function(run, _, cid, payload)
        if cid == "continue" then return { done = false, summary = "designer_choose" }
        elseif cid == "adjust" or cid == "upgrade" then
            if run.gold < DESIGNER_COSTS.adjust then return nil, "insufficient_gold" end
            run.gold = run.gold - DESIGNER_COSTS.adjust
            if run.upgradeRandomCards then run:upgradeRandomCards(2) end
            return done("designer_adjusted")
        elseif cid == "cleanup" or cid == "remove" then
            local ok, err = payToRemoveCard(run, payload, DESIGNER_COSTS.cleanup)
            if not ok then return nil, err end
            return done("designer_cleaned")
        elseif cid == "transform" then
            if run.gold < DESIGNER_COSTS.transform then return nil, "insufficient_gold" end
            run.gold = run.gold - DESIGNER_COSTS.transform
            if run.transformRandomCards then run:transformRandomCards(2, false) end
            return done("designer_transformed")
        elseif cid == "full" or cid == "full_remove" then
            local ok, err = payToRemoveCard(run, payload, DESIGNER_COSTS.full)
            if not ok then return nil, err end
            if run.upgradeRandomCards then run:upgradeRandomCards(1) end
            return done("designer_full")
        elseif cid == "punch" then
            takeDamage(run, 3)
            return done("designer_punched")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 47. Face Trader
Events.register("face_trader", {
    act = "shared", choices = { "continue", "touch", "trade", "leave" },
    choose = function(run, _, cid)
        if cid == "continue" then return { done = false, summary = "face_choose" }
        elseif cid == "touch" then
            takeDamage(run, floor(run.maxHp * 0.10 + 0.5))
            run:gainGold(50)
            return done("face_touched")
        elseif cid == "trade" then
            local faces = { "raven_mask", "face_of_cleric", "gremlin_mask", "nloths_mask", "ssserpent_head" }
            local pick = faces[Rng.randomInt(eventRng(run), #faces - 1) + 1]
            run:obtainRelic(pick)
            return done("face_" .. pick)
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- 48. Knowing Skull
Events.register("knowing_skull", {
    act = 2, choices = { "continue", "potion", "gold", "card", "leave" },
    choose = function(run, state, cid)
        if cid == "continue" then return { done = false, summary = "skull_ask" }
        elseif cid == "potion" then
            state.potionCost = (state.potionCost or 5) + 1
            takeDamage(run, state.potionCost)
            run:obtainPotion(Potions.rollRandom(eventRng(run), run.potionCatalog, run.character))
            return { done = false, summary = "skull_potion" }
        elseif cid == "gold" then
            state.goldCost = (state.goldCost or 5) + 1
            takeDamage(run, state.goldCost)
            run:gainGold(90)
            return { done = false, summary = "skull_gold" }
        elseif cid == "card" then
            state.cardCost = (state.cardCost or 5) + 1
            takeDamage(run, state.cardCost)
            randomCard(run, "colorless", "uncommon")
            return { done = false, summary = "skull_card" }
        elseif cid == "leave" then
            takeDamage(run, 6)
            return done("skull_left")
        end
        return nil, "invalid_choice"
    end,
})

-- 49. N'loth
Events.register("nloth", {
    act = 2, choices = { "trade_1", "trade_2", "leave" },
    choose = function(run, _, cid)
        if cid == "trade_1" or cid == "trade_2" then
            local idx = cid == "trade_1" and 1 or min(2, #(run.relics or {}))
            if run.relics and run.relics[idx] then
                table.remove(run.relics, idx)
            end
            run:obtainRelic("nloths_gift")
            return done("obtained_nloths_gift")
        elseif cid == "leave" then return done("left") end
        return nil, "invalid_choice"
    end,
})

-- =========================================================================
-- Event Pool Selection & Runtime API
-- =========================================================================

function Events.get(id)
    return REGISTRY[id]
end

local CARD_CHOICES = {
    cleric = { purify = "remove" },
    purifier = { pray = "remove" },
    upgrade_shrine = { upgrade = "upgrade" },
    golden_wing = { endure_damage = "remove", purge = "remove" },
    living_wall = { forget = "remove", change = "remove", grow = "upgrade" },
    accursed_blacksmith = { forge = "upgrade" },
    bonfire = { approach = "remove", offer = "remove" },
    transmogrifier = { change = "remove" },
    we_meet_again = { trade_card = "remove" },
    beggar = { donate = "remove", purge = "remove", confirm = "remove" },
    back_to_basics = { elegance = "remove", purge = "remove" },
    duplicator = { copy = "any", select = "any" },
    designer = { cleanup = "remove", remove = "remove", full = "remove", full_remove = "remove" },
    wheel = { purge = "remove" },
}

function Events.cardChoiceKind(state, optionId)
    if state.id == "neow" and state.stage == "neow_choose_card" and optionId == "select" then
        return state.selectedType == "UPGRADE_CARD" and "upgrade" or "remove"
    end
    local choices = CARD_CHOICES[state.id]
    return choices and choices[optionId]
end

function Events.cardChoiceEligible(run, state, card, choiceKind)
    for _, uid in ipairs(state.selectedUids or {}) do
        if uid == card.uid then return false end
    end
    if choiceKind == "upgrade" then return Cards.canUpgrade(run.cardCatalog, card) end
    if choiceKind == "remove" then return Cards.isRemovable(run.cardCatalog, card) end
    return choiceKind == "any"
end

function Events.create(run, eventId)
    if eventId == "neow" then
        return Events.createNeow(run, 0)
    end
    local spec = assert(REGISTRY[eventId], "unknown event: " .. tostring(eventId))
    local meta = DataEvents and DataEvents.byId and DataEvents.byId[eventId]
    local state = {
        id = eventId,
        step = "start",
        choices = spec.choices or (meta and meta.choices) or { "leave" },
        completed = false,
        result = nil,
    }
    if spec.prepare then
        spec.prepare(run, state)
    end
    return state
end

function Events.options(run, state)
    if not state or state.completed then
        return {}
    end
    local spec = REGISTRY[state.id]
    if spec and spec.options then
        return spec.options(run, state)
    end
    local out = {}
    for i, cid in ipairs(state.choices or {}) do
        out[i] = { choice = cid, enabled = true }
    end
    return out
end

-- Pick a deterministic unseen event appropriate for run.act.
function Events.pickForAct(run)
    local act = run.act or 1
    local seen = run.seenEvents or {}
    local candidates = {}
    for id, spec in pairs(REGISTRY) do
        if id ~= "neow" and not seen[id] then
            if spec.act == act or spec.act == "shared" then
                candidates[#candidates + 1] = id
            end
        end
    end
    table.sort(candidates)
    if #candidates == 0 then
        return "golden_shrine"
    end
    local rng = eventRng(run)
    local chosen = candidates[Rng.randomInt(rng, #candidates - 1) + 1]
    run.seenEvents = run.seenEvents or {}
    run.seenEvents[chosen] = true
    return chosen
end

function Events.choose(run, state, choiceId, payload)
    if not state or state.completed then
        return false, "event_completed"
    end
    local spec = REGISTRY[state.id]
    if not spec or not spec.choose then
        return false, "unknown_event"
    end
    local res, err = spec.choose(run, state, choiceId, payload)
    if not res then
        return false, err or "invalid_choice"
    end
    state.result = res
    if res.done then
        state.completed = true
    end
    return true, res
end

function Events.listRegistered()
    local out = {}
    for id in pairs(REGISTRY) do
        if id ~= "neow" then
            out[#out + 1] = id
        end
    end
    table.sort(out)
    return out
end

return Events
