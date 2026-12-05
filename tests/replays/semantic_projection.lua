-- Pure canonical semantic projection for Project Reborn Golden Replay Oracles.
-- Extracts only normalized gameplay state (no internal UIDs, tokens, serials, or memory addresses).

local Combat = require("abyss_combat")
local Actors = require("abyss_actor")
local Orbs = require("abyss_orbs")
local RelicHooks = require("abyss_relic_hooks")

local M = {}

local ZERO_ACTIVE_STATUSES = {
    slow = true,
    time_warp = true,
    invincible = true,
}

local function projectStatuses(actor)
    local merged = {}
    local raw = actor and actor.statuses or {}
    for id, amount in pairs(raw) do
        if type(amount) == "number" and (amount ~= 0 or ZERO_ACTIVE_STATUSES[id]) then
            merged[id] = amount
        end
    end
    -- Normalize baseline flat-field STS1 powers into canonical status entries.
    if actor then
        if actor.noDraw == true and merged.no_draw == nil then
            merged.no_draw = 1
        end
        if type(actor.temporaryStrength) == "number" and actor.temporaryStrength > 0 and merged.lose_strength == nil then
            merged.lose_strength = actor.temporaryStrength
        end
        if type(actor.temporaryDexterity) == "number" and actor.temporaryDexterity > 0 and merged.lose_dexterity == nil then
            merged.lose_dexterity = actor.temporaryDexterity
        end
    end
    local keys = {}
    for id in pairs(merged) do
        keys[#keys + 1] = id
    end
    table.sort(keys)
    local out = {}
    for i = 1, #keys do
        local id = keys[i]
        out[i] = { id = id, amount = merged[id] }
    end
    return out
end

local function baseCardCost(battle, instance)
    local rawDef = battle.catalog and battle.catalog.cards and battle.catalog.cards[instance.cardId]
    assert(rawDef, "unknown card in projection: " .. tostring(instance.cardId))
    local cost = rawDef.cost
    if instance.upgraded == true and rawDef.upgrade and rawDef.upgrade.cost ~= nil then
        cost = rawDef.upgrade.cost
    end
    if instance.costOverride ~= nil then
        cost = instance.costOverride
    end
    if instance.combatCost ~= nil then
        cost = instance.combatCost
    end
    return cost
end

local function projectCard(battle, instance)
    local def = Combat.cardDefinition(battle, instance)
    local corruptionActive = battle.player and battle.player.statuses and (battle.player.statuses.corruption or 0) > 0
    local cost = baseCardCost(battle, instance)
    local costForTurn = def.cost
    local exhaust = def.exhaust == true
        or instance.exhaust == true
        or (def.type == "skill" and corruptionActive)
    local ethereal = def.ethereal == true
    local retain = def.retain == true
        or def.selfRetain == true
        or instance.retain == true
        or instance.selfRetain == true
    return {
        id = instance.cardId,
        upgraded = instance.upgraded == true,
        cost = cost,
        costForTurn = costForTurn,
        exhaust = exhaust,
        ethereal = ethereal,
        retain = retain,
    }
end

local function projectPile(battle, pile)
    local out = {}
    for i = 1, #(pile or {}) do
        out[i] = projectCard(battle, pile[i])
    end
    return out
end

local function projectIntent(battle, enemyIndex, enemy, alive)
    if not alive then
        return { kind = "none", damage = 0, hits = 0, block = 0 }
    end
    local intent = Combat.intent(battle, enemyIndex)
    if not intent then
        return { kind = "none", damage = 0, hits = 0, block = 0 }
    end
    local damage = 0
    local hits = 0
    local block = 0
    for _, effect in ipairs(intent.effects or {}) do
        if effect.op == "damage" or effect.op == "damageAll" or effect.op == "enemyVampireDamage" then
            damage = Combat.intentAttackAmount(battle, enemy, battle.player, effect.value)
            hits = hits + (effect.times or 1)
        elseif effect.op == "block" then
            block = block + (effect.value or 0)
        end
    end
    return {
        kind = intent.kind or "unknown",
        damage = damage,
        hits = hits,
        block = block,
    }
end

local function projectEnemy(battle, enemyIndex, enemy)
    local alive = Actors.isPresent(enemy) == true
    return {
        id = enemy.definitionId or enemy.id,
        hp = enemy.hp,
        maxHp = enemy.maxHp,
        block = enemy.block or 0,
        alive = alive,
        intent = projectIntent(battle, enemyIndex, enemy, alive),
        statuses = projectStatuses(enemy),
    }
end

local function projectOrbs(battle)
    if not battle.orbs then
        return 0, {}
    end
    local view = Orbs.view(battle)
    local orbs = {}
    for i = 1, #view.balls do
        local b = view.balls[i]
        orbs[i] = {
            id = b.kind,
            passive = b.passive,
            evoke = b.evoke,
        }
    end
    return view.slots, orbs
end

local function projectPotions(battle, run)
    local capacity = (run and (run.potionSlots or (run.data and run.data.rules and run.data.rules.player and run.data.rules.player.potionSlots)))
        or battle.potionCapacity
        or (battle.rules and battle.rules.player and battle.rules.player.potionSlots)
        or 3
    local inv = (run and run.potions) or battle.potionInventory or {}
    local out = {}
    for slot = 1, capacity do
        out[slot] = inv[slot] or false
    end
    return out
end

local function projectRelics(battle, run)
    local ids = (run and run.relics) or battle.relics or {}
    local out = {}
    for i = 1, #ids do
        local rawId = ids[i]
        local localId = RelicHooks.localId(rawId)
        local counter = nil
        if battle.relicCounters then
            if battle.relicCounters[localId] ~= nil then
                counter = battle.relicCounters[localId]
            elseif battle.relicCounters[rawId] ~= nil then
                counter = battle.relicCounters[rawId]
            end
        end
        if counter == nil and run and run.relicCounters then
            if run.relicCounters[localId] ~= nil then
                counter = run.relicCounters[localId]
            elseif run.relicCounters[rawId] ~= nil then
                counter = run.relicCounters[rawId]
            end
        end
        if counter == nil then
            counter = -1
        end
        out[i] = {
            id = localId,
            counter = counter,
        }
    end
    return out
end

local function projectPendingChoice(battle)
    if battle.pendingChoice then
        local c = battle.pendingChoice
        local minCount, maxCount
        if c.multiple then
            minCount = c.required or 0
            maxCount = c.required or #(c.uids or {})
        else
            minCount = 1
            maxCount = 1
        end
        return {
            kind = c.op or "card",
            min = minCount,
            max = maxCount,
        }
    end
    if battle.pendingHandChoice then
        local c = battle.pendingHandChoice
        local count = c.count or 1
        return {
            kind = c.mode or "hand",
            min = count,
            max = count,
        }
    end
    if battle.pendingDiscard then
        local c = battle.pendingDiscard
        return {
            kind = "discard",
            min = c.minCount or c.count or 1,
            max = c.maxCount or c.count or 1,
        }
    end
    if battle.pendingPileChoice then
        local c = battle.pendingPileChoice
        return {
            kind = c.mode or "pile",
            min = c.minCount or c.count or 1,
            max = c.maxCount or c.count or 1,
        }
    end
    if battle.pendingScry then
        local c = battle.pendingScry
        return {
            kind = "scry",
            min = 0,
            max = #(c.candidateUids or {}),
        }
    end
    if battle.pendingPotionChoice then
        return {
            kind = "potion",
            min = 1,
            max = 1,
        }
    end
    return false
end

local function projectOutcome(battle)
    local outcome = Combat.outcome(battle)
    if outcome then
        return outcome
    end
    if battle.phase == "victory" or battle.phase == "defeat" or battle.phase == "escaped" then
        return battle.phase
    end
    return false
end

function M.projectCombat(battle, run)
    assert(type(battle) == "table" and type(battle.player) == "table", "projectCombat requires a battle state")
    local orbSlots, orbs = projectOrbs(battle)
    local enemies = {}
    for i = 1, #(battle.enemies or {}) do
        enemies[i] = projectEnemy(battle, i, battle.enemies[i])
    end
    local outcome = projectOutcome(battle)
    return {
        player = {
            hp = battle.player.hp,
            maxHp = battle.player.maxHp,
            block = battle.player.block or 0,
            energy = battle.energy or 0,
            maxEnergy = (battle.rules and battle.rules.player and battle.rules.player.energyPerTurn) or 3,
            gold = battle.player.gold ~= nil and battle.player.gold or (run and run.gold or 0),
            statuses = projectStatuses(battle.player),
            orbSlots = orbSlots,
            orbs = orbs,
        },
        piles = {
            hand = projectPile(battle, battle.hand),
            draw = projectPile(battle, battle.draw),
            discard = projectPile(battle, battle.discard),
            exhaust = projectPile(battle, battle.exhaust),
        },
        enemies = enemies,
        potions = projectPotions(battle, run),
        relics = projectRelics(battle, run),
        combat = {
            turn = battle.turn or 0,
            ended = outcome ~= false,
            outcome = outcome,
            pendingChoice = projectPendingChoice(battle),
        },
    }
end

return M
