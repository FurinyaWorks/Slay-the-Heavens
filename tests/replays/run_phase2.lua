-- Deterministic Phase 2 Reborn Golden Replay Verifier Runner.
-- Runs against reborn/lua/domain/ + compiled build/reborn[/ineffa]/lua/content/ via Fengari,
-- replays all 5 Phase 2 scenarios (272 commands / 281 checkpoints) from
-- reborn/fixtures/golden-replays-p2/*.json, and emits canonical JSON payloads using
-- the EXACT same normalized semantic projection schema as run_baseline_phase2.lua.

local Rng = require("domain.rng")
local Actor = require("domain.actor")
local Orbs = require("domain.orbs")
local Cards = require("domain.cards")
local Relics = require("domain.relics")
local EnemyAI = require("domain.enemy_ai")
local Rooms = require("domain.rooms")
local Events = require("domain.events")
local Run = require("domain.run")

local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")

-- Canonical deterministic JSON encoder (identical schema rules to run_baseline_phase2.lua).
local ARRAY_KEYS = {
    scenarios = true,
    statuses = true,
    orbs = true,
    hand = true,
    draw = true,
    discard = true,
    exhaust = true,
    enemies = true,
    potions = true,
    relics = true,
    startingDeck = true,
    startingRelics = true,
    startingPotions = true,
    commands = true,
    indices = true,
    nodes = true,
    nextIds = true,
    availableFirstRow = true,
    available = true,
    path = true,
    countsByRow = true,
    deck = true,
    cards = true,
    cardUpgrades = true,
    items = true,
    options = true,
    events = true,
    acts = true,
    bossRelicChoices = true,
}

local function escapeStr(s)
    return s:gsub('[\\"\000-\031]', function(c)
        if c == "\\" then return "\\\\"
        elseif c == '"' then return '\\"'
        elseif c == "\n" then return "\\n"
        elseif c == "\r" then return "\\r"
        elseif c == "\t" then return "\\t"
        else return string.format("\\u%04x", string.byte(c)) end
    end)
end

local function isArrayTable(t, keyHint)
    if keyHint and ARRAY_KEYS[keyHint] then
        return true
    end
    local count = 0
    local maxIdx = 0
    for k in pairs(t) do
        if type(k) ~= "number" or k < 1 or k % 1 ~= 0 then
            return false
        end
        count = count + 1
        if k > maxIdx then maxIdx = k end
    end
    return count > 0 and count == maxIdx
end

local function encodeJson(val, keyHint)
    local tv = type(val)
    if val == nil then
        return "null"
    elseif tv == "boolean" then
        return val and "true" or "false"
    elseif tv == "number" then
        assert(val == val and val > -math.huge and val < math.huge, "non-finite number in JSON")
        if val == math.floor(val) and math.abs(val) < 9007199254740992 then
            return string.format("%.0f", val)
        end
        return string.format("%.12g", val)
    elseif tv == "string" then
        return '"' .. escapeStr(val) .. '"'
    elseif tv == "table" then
        if isArrayTable(val, keyHint) then
            local parts = {}
            for i = 1, #val do
                parts[i] = encodeJson(val[i], nil)
            end
            return "[" .. table.concat(parts, ",") .. "]"
        else
            local keys = {}
            for k in pairs(val) do
                assert(type(k) == "string", "JSON object key must be string, got " .. type(k))
                keys[#keys + 1] = k
            end
            table.sort(keys)
            local parts = {}
            for i = 1, #keys do
                local k = keys[i]
                parts[i] = '"' .. escapeStr(k) .. '":' .. encodeJson(val[k], k)
            end
            return "{" .. table.concat(parts, ",") .. "}"
        end
    end
    error("unsupported JSON type: " .. tv)
end

local function fnv1a32Hex(str)
    local hash = 2166136261.0
    for i = 1, #str do
        local byte = string.byte(str, i)
        local hi = math.floor(hash / 256.0)
        local lo = math.tointeger(hash - hi * 256.0)
        hash = hi * 256.0 + (lo ~ byte)
        local lo16 = hash % 65536.0
        local hi16 = math.floor(hash / 65536.0) + 0.0
        local prodLo = lo16 * 16777619.0
        local prodHi = (hi16 * 16777619.0) % 65536.0
        hash = (prodLo + prodHi * 65536.0) % 4294967296.0
    end
    local hi16 = math.tointeger(math.floor(hash / 65536.0))
    local lo16 = math.tointeger(hash - hi16 * 65536.0)
    return string.format("%04x%04x", hi16, lo16)
end

local function copyList(list)
    local out = {}
    for i = 1, #(list or {}) do out[i] = list[i] end
    return out
end

local function errorReason(ok, reason)
    if ok then return false end
    return tostring(reason)
end

local function localRelicId(rid)
    if Relics.localId then
        return Relics.localId(rid)
    end
    return rid
end

-- =========================================================================
-- Normalized Semantic Projection (EXACT parity with run_baseline_phase2.lua)
-- =========================================================================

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

local function projectCard(combat, instance)
    local def = Cards.resolveDef(combat.cardCatalog, instance)
    local corruptionActive = combat.player and combat.player.statuses and (combat.player.statuses.corruption or 0) > 0
    local rawDef = Cards.lookup(combat.cardCatalog, instance.cardId or instance.id)
    local baseCost = rawDef.cost
    if instance.upgraded == true and rawDef.upgrade and rawDef.upgrade.cost ~= nil then
        baseCost = rawDef.upgrade.cost
    end
    if def.costMode == "all_energy" or baseCost == -1 then
        baseCost = -1
    end
    if instance.costOverride ~= nil then
        baseCost = instance.costOverride
    elseif instance.combatCost ~= nil then
        baseCost = instance.combatCost
    elseif instance.cost ~= nil and def.costMode ~= "all_energy" then
        baseCost = instance.cost
    end
    local effCost = Cards.effectiveCost(combat, instance, def)
    local costForTurn
    if effCost == nil then
        costForTurn = baseCost
    else
        costForTurn = effCost
    end
    local exhaust = def.exhaust == true
        or instance.exhaust == true
        or (def.type == "skill" and corruptionActive)
    local ethereal = def.ethereal == true
    local retain = def.retain == true
        or def.selfRetain == true
        or instance.retain == true
        or instance.selfRetain == true
    return {
        id = instance.cardId or instance.id,
        upgraded = instance.upgraded == true,
        cost = baseCost,
        costForTurn = costForTurn,
        exhaust = exhaust,
        ethereal = ethereal,
        retain = retain,
    }
end

local function projectPile(combat, pile)
    local out = {}
    for i = 1, #(pile or {}) do
        out[i] = projectCard(combat, pile[i])
    end
    return out
end

local function projectIntent(combat, enemy, alive)
    if not alive then
        return { kind = "none", damage = 0, hits = 0, block = 0 }
    end
    local intent = EnemyAI.currentIntent(enemy)
    if not intent then
        return { kind = "none", damage = 0, hits = 0, block = 0 }
    end
    local damage = 0
    local hits = 0
    local block = 0
    for _, effect in ipairs(intent.effects or {}) do
        if effect.op == "damage" or effect.op == "damageAll" or effect.op == "enemyVampireDamage" then
            damage = Actor.calcAttackDamage(combat, enemy, combat.player, effect.value or 0, effect.fixed)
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

local function projectEnemy(combat, enemy)
    local alive = Actor.isPresent(enemy) == true
    return {
        id = enemy.definitionId or enemy.id,
        hp = enemy.hp,
        maxHp = enemy.maxHp,
        block = enemy.block or 0,
        alive = alive,
        intent = projectIntent(combat, enemy, alive),
        statuses = projectStatuses(enemy),
    }
end

local function projectOrbs(combat)
    if not combat.orbs then
        return 0, {}
    end
    local view = Orbs.view(combat)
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

local function projectPotions(combat, run)
    local capacity = (run and run.potionSlots) or combat.potionSlots or 3
    local inv = combat.potions or (run and run.potions) or {}
    local out = {}
    for slot = 1, capacity do
        out[slot] = inv[slot] or false
    end
    return out
end

local function projectRelics(combat, run)
    local ids = (run and run.relics) or combat.relics or {}
    local out = {}
    for i = 1, #ids do
        local rawId = ids[i]
        local lid = localRelicId(rawId)
        local counter = nil
        if combat.relicCounters then
            if combat.relicCounters[lid] ~= nil then
                counter = combat.relicCounters[lid]
            elseif combat.relicCounters[rawId] ~= nil then
                counter = combat.relicCounters[rawId]
            end
        end
        if counter == nil and run and run.relicCounters then
            if run.relicCounters[lid] ~= nil then
                counter = run.relicCounters[lid]
            elseif run.relicCounters[rawId] ~= nil then
                counter = run.relicCounters[rawId]
            end
        end
        if counter == nil then
            counter = -1
        end
        out[i] = {
            id = lid,
            counter = counter,
        }
    end
    return out
end

local PENDING_KIND_MAP = {
    exhaust_hand = "exhaust_choose",
    discard_hand = "discard",
    upgrade_hand = "upgrade_choose",
}

local function projectPendingChoice(combat)
    local c = combat.queue and combat.queue:getPendingChoice()
    if not c then
        return false
    end
    return {
        kind = PENDING_KIND_MAP[c.kind] or c.kind or "card",
        min = c.min or 1,
        max = c.max or 1,
    }
end

local function projectOutcome(combat)
    local outcome = combat:outcome()
    if outcome then
        return outcome
    end
    if combat.phase == "victory" or combat.phase == "defeat" or combat.phase == "escaped" then
        return combat.phase
    end
    return false
end

local function projectCombat(combat, run)
    assert(type(combat) == "table" and type(combat.player) == "table", "projectCombat requires combat")
    local orbSlots, orbs = projectOrbs(combat)
    local enemies = {}
    for i = 1, #(combat.enemies or {}) do
        enemies[i] = projectEnemy(combat, combat.enemies[i])
    end
    local outcome = projectOutcome(combat)
    return {
        player = {
            hp = combat.player.hp,
            maxHp = combat.player.maxHp,
            block = combat.player.block or 0,
            energy = combat.energy or 0,
            maxEnergy = combat.energyPerTurn or 3,
            gold = combat.player.gold ~= nil and combat.player.gold or (run and run.gold or 0),
            statuses = projectStatuses(combat.player),
            orbSlots = orbSlots,
            orbs = orbs,
        },
        piles = {
            hand = projectPile(combat, combat.hand),
            draw = projectPile(combat, combat.draw),
            discard = projectPile(combat, combat.discard),
            exhaust = projectPile(combat, combat.exhaust),
        },
        enemies = enemies,
        potions = projectPotions(combat, run),
        relics = projectRelics(combat, run),
        combat = {
            turn = combat.turn or 0,
            ended = outcome ~= false,
            outcome = outcome,
            pendingChoice = projectPendingChoice(combat),
        },
    }
end

-- =========================================================================
-- Run / Room / Reward / Map Semantic Projections
-- =========================================================================

local function projectRunPotions(run)
    local capacity = run.potionSlots or 3
    local inv = run.potions or {}
    local out = {}
    for slot = 1, capacity do
        out[slot] = inv[slot] or false
    end
    return out
end

local function projectRunRelics(run)
    local ids = run.relics or {}
    local out = {}
    for i = 1, #ids do
        local rawId = ids[i]
        local lid = localRelicId(rawId)
        local counter = nil
        if run.relicCounters then
            if run.relicCounters[lid] ~= nil then
                counter = run.relicCounters[lid]
            elseif run.relicCounters[rawId] ~= nil then
                counter = run.relicCounters[rawId]
            end
        end
        if counter == nil then counter = -1 end
        out[i] = { id = lid, counter = counter }
    end
    return out
end

local function projectDeck(run)
    local out = {}
    for i, c in ipairs(run.deck or {}) do
        local upgrades = c.upgrades or (c.upgraded and 1 or 0)
        out[i] = {
            id = c.cardId or c.id,
            upgraded = c.upgraded == true,
            upgrades = upgrades,
        }
    end
    return out
end

local function projectRewards(run)
    local r = run.rewards
    if not r then return false end
    local cards = {}
    local cardUpgrades = {}
    if r.cards then
        for i, cid in ipairs(r.cards) do
            cards[i] = cid
            cardUpgrades[i] = (r.cardUpgrades and r.cardUpgrades[i] == true) or false
        end
    elseif r.cardBundles and r.cardBundles[1] then
        for i, entry in ipairs(r.cardBundles[1].cards or {}) do
            cards[i] = entry.cardId
            cardUpgrades[i] = entry.upgraded == true
        end
    end
    local cardResolved = r.cardResolved == true
    if r.cardResolved == nil and r.cardBundles and r.cardBundles[1] then
        local b = r.cardBundles[1]
        cardResolved = (b.claimed == true) or (b.skipped == true)
    end
    local potion = false
    if type(r.potion) == "table" then
        potion = {
            id = r.potion.id,
            resolved = r.potion.resolved == true,
            result = r.potion.result or false,
        }
    elseif type(r.potion) == "string" then
        potion = {
            id = r.potion,
            resolved = r.potionClaimed == true,
            result = r.potionResult or (r.potionClaimed and "claimed" or false),
        }
    end
    local relics = {}
    for i, item in ipairs(r.relics or {}) do
        relics[i] = {
            id = localRelicId(item.id),
            claimed = item.claimed == true,
        }
    end
    return {
        gold = r.gold or 0,
        goldClaimed = r.goldClaimed == true,
        cards = cards,
        cardUpgrades = cardUpgrades,
        cardResolved = cardResolved,
        potion = potion,
        relics = relics,
    }
end

local function projectRoom(run)
    local flow = run.nodeFlow
    if not flow then return false end
    local base = {
        type = flow.type,
        roomKind = flow.roomKind or false,
        floor = flow.floor or run.floor,
        complete = flow.complete == true,
        result = flow.result or false,
    }
    if flow.type == "shop" then
        local cards, relics, potions = {}, {}, {}
        for i, c in ipairs(flow.cards or {}) do
            cards[i] = {
                slot = c.slot or i,
                id = c.id or c.cardId,
                rarity = c.rarity,
                color = c.color or (c.colorless and "colorless" or "colored"),
                price = c.price,
                sale = (c.sale == true) or (c.onSale == true),
                sold = c.sold == true,
                unavailable = c.unavailable == true,
            }
        end
        for i, r in ipairs(flow.relics or {}) do
            relics[i] = {
                slot = r.slot or i,
                id = localRelicId(r.id or r.relicId),
                rarity = r.rarity,
                price = r.price,
                sold = r.sold == true,
                unavailable = r.unavailable == true,
            }
        end
        for i, p in ipairs(flow.potions or {}) do
            potions[i] = {
                slot = p.slot or i,
                id = p.id or p.potionId,
                rarity = p.rarity,
                price = p.price,
                sold = p.sold == true,
                unavailable = p.unavailable == true,
            }
        end
        base.removePrice = Rooms.shopPurgeCost(run)
        base.removalUsed = (flow.removalUsed == true) or (flow.purgeUsed == true)
        base.cards = cards
        base.relics = relics
        base.potions = potions
    elseif flow.type == "camp" then
        base.campChoice = flow.campChoice or false
        base.upgradesLeft = flow.upgradesLeft or 0
        base.restHealed = flow.restHealed or 0
    elseif flow.type == "treasure" then
        base.chestKind = (flow.chest and flow.chest.kind) or flow.tier or false
        base.chestOpened = (flow.chest and flow.chest.opened == true) or (flow.opened == true) or false
        base.chosenRelic = (flow.chosenRelic and localRelicId(flow.chosenRelic)) or false
        local items = {}
        if flow.reward and flow.reward.items then
            for i, it in ipairs(flow.reward.items) do
                items[i] = {
                    slot = it.slot,
                    kind = it.kind,
                    id = (it.id and localRelicId(it.id)) or false,
                    amount = it.amount or 0,
                }
            end
        end
        base.items = items
    elseif flow.type == "event" then
        base.eventId = (flow.event and flow.event.id) or false
        base.stage = (flow.event and flow.event.stage) or false
        base.eventChoice = flow.eventChoice or false
        local options = {}
        if not flow.complete and flow.event then
            for i, opt in ipairs(Events.options(run, flow.event) or {}) do
                options[i] = {
                    choice = opt.choice,
                    enabled = opt.enabled ~= false,
                }
            end
        end
        base.options = options
    elseif flow.type == "combat" or flow.type == "elite" or flow.type == "boss" then
        base.encounterId = flow.encounterId or false
    end
    return base
end

local function projectMapCursor(run)
    local map = run.map
    if not map then return false end
    local avail = {}
    if run.phase == "map" then
        for _, n in ipairs(run:availableNodes()) do
            avail[#avail + 1] = n.id
        end
    end
    table.sort(avail)
    return {
        act = map.act or 1,
        floor = map.floor,
        currentNodeId = map.currentNodeId or false,
        path = copyList(map.path or {}),
        available = avail,
    }
end

local function projectRunCheckpoint(run)
    local inCombat = (run.phase == "combat" and run.activeCombat ~= nil)
    return {
        run = {
            act = run.act or 1,
            floor = run.floor,
            phase = run.phase,
            hp = run.hp,
            maxHp = run.maxHp,
            gold = run.gold,
            victories = (run.stats and run.stats.combatsWon) or 0,
            potionSlots = run.potionSlots or 3,
            potions = projectRunPotions(run),
            relics = projectRunRelics(run),
            deck = projectDeck(run),
            map = projectMapCursor(run),
            rewards = projectRewards(run),
            room = projectRoom(run),
        },
        combat = inCombat and projectCombat(run.activeCombat, run) or false,
    }
end

local function summarizeMapTopology(run, map)
    map = map or run.map
    local act = map.act or 1
    local chapter = assert(Run.ACTS[act], "invalid act " .. tostring(act))
    local countsByType = {}
    local countsByRow = {}
    local rowCount = chapter.last - chapter.first + 1
    for row = 1, rowCount do countsByRow[row] = 0 end

    local nodes = {}
    local totalEdges = 0
    for i = 1, #map.nodes do
        local n = map.nodes[i]
        countsByType[n.type] = (countsByType[n.type] or 0) + 1
        local localRow = n.localFloor or (n.floor - chapter.first + 1)
        countsByRow[localRow] = (countsByRow[localRow] or 0) + 1
        local nextIds = copyList(n.nextIds or {})
        table.sort(nextIds)
        totalEdges = totalEdges + #nextIds
        nodes[i] = {
            id = n.id,
            floor = n.floor,
            lane = n.lane,
            type = n.type,
            nextIds = nextIds,
        }
    end
    table.sort(nodes, function(a, b)
        if a.floor ~= b.floor then return a.floor < b.floor end
        if a.lane ~= b.lane then return a.lane < b.lane end
        return a.id < b.id
    end)

    local hashParts = {}
    for i = 1, #nodes do
        local n = nodes[i]
        hashParts[i] = string.format("%s:%d:%d:%s->[%s]", n.id, n.floor, n.lane, n.type, table.concat(n.nextIds, ","))
    end
    local topologyHash = fnv1a32Hex(table.concat(hashParts, "|"))

    local availFirst = {}
    for _, n in ipairs(run:availableNodes()) do
        availFirst[#availFirst + 1] = n.id
    end
    table.sort(availFirst)

    return {
        act = act,
        seed = map.seed,
        mapSeed = map.mapSeed,
        totalNodes = #nodes,
        totalEdges = totalEdges,
        countsByType = countsByType,
        countsByRow = countsByRow,
        availableFirstRow = availFirst,
        topologyHash = topologyHash,
        nodes = nodes,
    }
end

-- =========================================================================
-- Shared Catalogs
-- =========================================================================

local CATALOGS = {
    cards = DataCards,
    enemies = DataEnemies,
    relics = DataRelics,
    potions = DataPotions,
}

-- =========================================================================
-- 1. Standalone Combat Replayer (act2_combat_multiphase, act3_combat_and_relics)
-- =========================================================================

local function startRebornCombat(setup)
    local run = Run.new({
        seed = setup.seed,
        character = setup.character or "ironclad",
        catalogs = CATALOGS,
    })
    run.floor = setup.floor or 1
    if setup.act then run.act = setup.act end
    if setup.maxHp then run.maxHp = setup.maxHp end
    if setup.hp then run.hp = setup.hp end
    if setup.gold then run.gold = setup.gold end

    run.deck = {}
    run.nextUid = 1
    for _, card in ipairs(setup.startingDeck or {}) do
        run:obtainCard(card.id, card.upgraded == true, true)
    end

    run.relics = {}
    run.relicCounters = {}
    for _, rid in ipairs(setup.startingRelics or {}) do
        run:obtainRelic(rid, true)
        if rid == "pen_nib" or rid == "nunchaku" then
            run.relicCounters[rid] = 0
        end
    end

    run.potions = {}
    for _, pid in ipairs(setup.startingPotions or {}) do
        local ok, why = run:obtainPotion(pid)
        assert(ok, "failed to obtain potion " .. tostring(pid) .. ": " .. tostring(why))
    end

    local enc = DataEnemies.encounters and DataEnemies.encounters[setup.encounter]
    local encounterSpec
    if enc then
        encounterSpec = enc
    else
        encounterSpec = {
            id = setup.encounter or "custom_encounter",
            tier = setup.tier or "normal",
            enemies = copyList(setup.enemies),
        }
    end

    local combat = run:startBattle(encounterSpec, {
        explicitReplay = true,
        encounterId = setup.encounter,
    })

    local resolvedEnemies = {}
    for i, e in ipairs(combat.enemies) do
        resolvedEnemies[i] = e.definitionId or e.id
    end

    local outSetup = {
        seed = setup.seed,
        runSeed = run.seed,
        character = setup.character or "ironclad",
        act = setup.act or 1,
        floor = run.floor,
        encounter = setup.encounter,
        enemies = resolvedEnemies,
        hp = run.hp,
        maxHp = run.maxHp,
        gold = run.gold,
        startingDeck = setup.startingDeck,
        startingRelics = copyList(run.relics),
        startingPotions = copyList(setup.startingPotions or {}),
    }

    return run, combat, outSetup
end

local function replayCombatCommands(run, combat, commands)
    local outCommands = {}
    for _, cmd in ipairs(commands) do
        local ok, reason
        if run.phase ~= "combat" or not run.activeCombat then
            ok, reason = false, "not_in_combat"
        elseif cmd.type == "playCard" then
            local targetIdx = cmd.targetIdx ~= false and cmd.targetIdx or nil
            ok, reason = combat:playCard(cmd.handIdx, targetIdx)
        elseif cmd.type == "usePotion" then
            local targetIdx = cmd.targetIdx ~= false and cmd.targetIdx or nil
            ok, reason = combat:usePotion(cmd.slot, targetIdx)
        elseif cmd.type == "choose" then
            ok, reason = combat:resolveChoice(cmd.indices)
        elseif cmd.type == "endTurn" then
            ok, reason = combat:endTurn()
        else
            error("unknown combat command type: " .. tostring(cmd.type))
        end

        if ok and run.phase == "combat" and combat:outcome() then
            run:syncAfterBattle(combat)
        end

        outCommands[#outCommands + 1] = {
            command = cmd,
            ok = ok == true,
            reason = errorReason(ok, reason),
            after = projectCombat(combat, run),
        }
    end
    return outCommands
end

local function runCombatScenario(spec)
    local run, combat, outSetup = startRebornCombat(spec.setup)
    local initial = projectCombat(combat, run)
    local commands = replayCombatCommands(run, combat, spec.commands)
    return {
        schemaVersion = 1,
        scenario = spec.scenario,
        kind = "combat",
        setup = outSetup,
        initial = initial,
        commands = commands,
    }
end

-- =========================================================================
-- 2. Run-Level Command Executor
-- =========================================================================

local function dispatchRunCommand(run, cmd)
    local t = cmd.type
    if t == "enterNode" then
        return run:enterNode(cmd.nodeId)
    elseif t == "playCard" then
        local combat = run.activeCombat
        if run.phase ~= "combat" or not combat then
            return false, "not_in_combat"
        end
        local targetIdx = cmd.targetIdx ~= false and cmd.targetIdx or nil
        local ok, reason = combat:playCard(cmd.handIdx, targetIdx)
        if ok and combat:outcome() then
            run:syncAfterBattle(combat, { openRewards = true })
        end
        return ok, reason
    elseif t == "usePotion" then
        local combat = run.activeCombat
        if run.phase ~= "combat" or not combat then
            return false, "not_in_combat"
        end
        local targetIdx = cmd.targetIdx ~= false and cmd.targetIdx or nil
        local ok, reason = combat:usePotion(cmd.slot, targetIdx)
        if ok and combat:outcome() then
            run:syncAfterBattle(combat, { openRewards = true })
        end
        return ok, reason
    elseif t == "choose" then
        local combat = run.activeCombat
        if run.phase ~= "combat" or not combat then
            return false, "not_in_combat"
        end
        local ok, reason = combat:resolveChoice(cmd.indices)
        if ok and combat:outcome() then
            run:syncAfterBattle(combat, { openRewards = true })
        end
        return ok, reason
    elseif t == "endTurn" then
        local combat = run.activeCombat
        if run.phase ~= "combat" or not combat then
            return false, "not_in_combat"
        end
        local ok, reason = combat:endTurn()
        if ok and combat:outcome() then
            run:syncAfterBattle(combat, { openRewards = true })
        end
        return ok, reason
    elseif t == "claimGoldReward" then
        return run:claimGoldReward()
    elseif t == "claimCardReward" then
        return run:claimCardReward(cmd.choice)
    elseif t == "claimPotionReward" then
        return run:claimPotionReward()
    elseif t == "claimRelicReward" then
        return run:claimRelicReward(cmd.index)
    elseif t == "leaveCombatRewards" then
        return run:leaveCombatRewards()
    elseif t == "completeCombat" then
        return run:completeCombat()
    elseif t == "buyCardSlot" then
        return run:buyShopCardSlot(cmd.slot)
    elseif t == "buyRelic" then
        return run:buyShopRelicById(cmd.id)
    elseif t == "buyPotion" then
        return run:buyShopPotionSlot(cmd.slot)
    elseif t == "removeCard" then
        local card = run.deck[cmd.deckIdx]
        if not card then return false, "invalid_deck_index" end
        return run:removeShopCard(card.uid)
    elseif t == "leaveShop" then
        return run:leaveShop()
    elseif t == "rest" then
        return run:campRest()
    elseif t == "upgrade" then
        local card = run.deck[cmd.deckIdx]
        if not card then return false, "invalid_deck_index" end
        return run:campUpgrade(card.uid)
    elseif t == "openTreasure" then
        return run:openTreasure()
    elseif t == "claimTreasureReward" then
        return run:claimTreasureReward(cmd.slot)
    elseif t == "claimBossTreasure" then
        return run:claimBossTreasure(cmd.choice)
    elseif t == "beginNeow" then
        return run:beginNeow(cmd.bossCount)
    elseif t == "chooseEvent" then
        local uid = nil
        if cmd.deckIdx and cmd.deckIdx ~= false then
            local card = run.deck[cmd.deckIdx]
            if card then uid = card.uid end
        end
        return run:chooseEvent(cmd.choice, uid and { cardUid = uid } or nil)
    elseif t == "advanceAct" then
        return run:advanceAct()
    else
        error("unknown run command type: " .. tostring(t))
    end
end

local function replayRunCommands(run, commands)
    local out = {}
    for _, cmd in ipairs(commands) do
        local ok, reason = dispatchRunCommand(run, cmd)
        out[#out + 1] = {
            command = cmd,
            ok = ok == true,
            reason = errorReason(ok, reason),
            after = projectRunCheckpoint(run),
        }
    end
    return out
end

local function runRoomsScenario(spec)
    local s = spec.setup
    local run = Run.new({
        seed = s.seed,
        character = s.character or "ironclad",
        campaign = s.campaign,
        campaignProfile = s.campaignProfile,
        catalogs = CATALOGS,
    })
    if s.startingGold then
        run.gold = s.startingGold
    end
    local initial = projectRunCheckpoint(run)
    local commands = replayRunCommands(run, spec.commands)
    local mapSummary = summarizeMapTopology(run)

    local outSetup = {
        seed = s.seed,
        runSeed = run.seed,
        character = s.character or "ironclad",
        campaign = s.campaign == true,
        campaignProfile = s.campaignProfile,
    }
    if s.startingGold ~= nil then outSetup.startingGold = s.startingGold end
    if s.ineffaCharacter ~= nil then outSetup.ineffaCharacter = s.ineffaCharacter end

    return {
        schemaVersion = 1,
        scenario = spec.scenario,
        kind = spec.kind,
        setup = outSetup,
        mapSummary = mapSummary,
        initial = initial,
        commands = commands,
    }
end

local function runEventsAndActsScenario(spec)
    -- Part A: Neow
    local ns = spec.neow.setup
    local neowRun = Run.new({
        seed = ns.seed,
        character = "ironclad",
        campaign = true,
        campaignProfile = "release-three-act",
        catalogs = CATALOGS,
    })
    local neowInitial = projectRunCheckpoint(neowRun)
    local neowCommands = replayRunCommands(neowRun, spec.neow.commands)
    local selectedRewardType = neowRun.neowSelectedRewardType
    if not selectedRewardType and neowRun.nodeFlow and neowRun.nodeFlow.event and neowRun.nodeFlow.event.rewards then
        local r2 = neowRun.nodeFlow.event.rewards[2]
        selectedRewardType = r2 and r2.type or nil
    end

    -- Part B: 3 Events
    local outEvents = {}
    for idx, evSpec in ipairs(spec.events) do
        local es = evSpec.setup
        local r = Run.new({
            seed = es.seed,
            character = "ironclad",
            campaign = true,
            campaignProfile = "release-three-act",
            catalogs = CATALOGS,
        })
        if es.act and es.act > 1 then
            r.act = es.act
            r.floor = Run.ACTS[es.act].first - 1
            r.map = Run.generateActMap(r.seed, es.act, r.ascension)
        end
        if es.gold then r.gold = es.gold end
        local targetNode = r.map.byId[es.nodeId]
        assert(targetNode, "missing event node " .. tostring(es.nodeId))
        targetNode.type = "event"
        targetNode.eventId = evSpec.eventId

        local evInitial = projectRunCheckpoint(r)
        local evCommands = replayRunCommands(r, evSpec.commands)
        outEvents[idx] = {
            act = evSpec.act,
            eventId = evSpec.eventId,
            setup = {
                seed = es.seed,
                runSeed = r.seed,
                act = es.act,
                nodeId = es.nodeId,
                gold = es.gold,
            },
            initial = evInitial,
            commands = evCommands,
        }
    end

    -- Part C: Act 1 -> Act 2 -> Act 3 progression
    local ps = spec.actProgression.setup
    local progRun = Run.new({
        seed = ps.seed,
        character = ps.character or "ironclad",
        campaign = ps.campaign,
        campaignProfile = ps.campaignProfile,
        catalogs = CATALOGS,
    })
    local actMaps = {}
    actMaps[1] = summarizeMapTopology(progRun)
    local progInitial = projectRunCheckpoint(progRun)

    local function enterBossTreasureBoundary(r, act)
        while true do
            local avail = r:availableNodes()
            if #avail == 0 then break end
            table.sort(avail, function(a, b) return a.id < b.id end)
            assert(r:chooseNode(avail[1].id))
        end
        local chapter = Run.ACTS[act]
        assert(r.map.floor == chapter.last, "expected boss treasure floor " .. tostring(chapter.last))
        r.hp = math.max(1, r.maxHp - 35)
        r.floor = chapter.last
        local choices = r:openBossTreasureBoundary(chapter.last)
        return choices
    end

    local progCommands = {}
    local act1Choices = enterBossTreasureBoundary(progRun, 1)
    for ci = 1, 2 do
        local cmd = spec.actProgression.commands[ci]
        local ok, reason = dispatchRunCommand(progRun, cmd)
        progCommands[#progCommands + 1] = {
            command = cmd,
            ok = ok == true,
            reason = errorReason(ok, reason),
            after = projectRunCheckpoint(progRun),
        }
    end
    actMaps[2] = summarizeMapTopology(progRun)

    local act2Choices = enterBossTreasureBoundary(progRun, 2)
    for ci = 3, 4 do
        local cmd = spec.actProgression.commands[ci]
        local ok, reason = dispatchRunCommand(progRun, cmd)
        progCommands[#progCommands + 1] = {
            command = cmd,
            ok = ok == true,
            reason = errorReason(ok, reason),
            after = projectRunCheckpoint(progRun),
        }
    end
    actMaps[3] = summarizeMapTopology(progRun)

    return {
        schemaVersion = 1,
        scenario = spec.scenario,
        kind = "run_events_and_acts",
        neow = {
            setup = {
                seed = ns.seed,
                runSeed = neowRun.seed,
                bossCount = ns.bossCount,
                selectedRewardType = selectedRewardType,
            },
            initial = neowInitial,
            commands = neowCommands,
        },
        events = outEvents,
        actProgression = {
            setup = {
                seed = ps.seed,
                runSeed = progRun.seed,
                character = ps.character or "ironclad",
                campaign = ps.campaign == true,
                campaignProfile = ps.campaignProfile,
            },
            bossRelicOffers = {
                act1 = { bossRelicChoices = act1Choices },
                act2 = { bossRelicChoices = act2Choices },
            },
            acts = actMaps,
            initial = progInitial,
            commands = progCommands,
        },
    }
end

-- =========================================================================
-- Main Driver
-- =========================================================================

assert(type(REBORN_INPUT_FILE) == "string" and #REBORN_INPUT_FILE > 0, "REBORN_INPUT_FILE global must be set")
local inputSpec = dofile(REBORN_INPUT_FILE)
local outScenarios = {}

for _, spec in ipairs(inputSpec.scenarios) do
    if spec.kind == "combat" then
        outScenarios[#outScenarios + 1] = runCombatScenario(spec)
    elseif spec.kind == "run_rooms" or spec.kind == "ineffa_full_flow" then
        outScenarios[#outScenarios + 1] = runRoomsScenario(spec)
    elseif spec.kind == "run_events_and_acts" then
        outScenarios[#outScenarios + 1] = runEventsAndActsScenario(spec)
    else
        error("unsupported scenario kind: " .. tostring(spec.kind))
    end
end

io.write("REBORN_REPLAY_JSON_BEGIN\n")
io.write(encodeJson({ scenarios = outScenarios }))
io.write("\nREBORN_REPLAY_JSON_END\n")
io.flush()
