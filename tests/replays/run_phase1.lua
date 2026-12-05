-- Deterministic Reborn Golden Replay Verifier Runner.
-- Runs against reborn/lua/domain/ + compiled build/reborn[/ineffa]/lua/content/ via Fengari,
-- replays the exact scenario setups & commands from reborn/fixtures/golden-replays/*.json,
-- and emits canonical JSON payloads using the exact same normalized semantic projection schema.

local Rng = require("domain.rng")
local Actor = require("domain.actor")
local Orbs = require("domain.orbs")
local Cards = require("domain.cards")
local EnemyAI = require("domain.enemy_ai")
local Run = require("domain.run")

local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")

-- Canonical deterministic JSON encoder (identical schema rules to run_baseline_scenarios.lua).
local ARRAY_KEYS = {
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
    availableFloor1 = true,
    nextAvailable = true,
    countsByRow = true,
    ints = true,
    booleans = true,
    floats = true,
    seeds = true,
    scenarios = true,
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

-- =========================================================================
-- Normalized Semantic Projection (EXACT schema parity with semantic_projection.lua)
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
        local rid = ids[i]
        local counter = nil
        if combat.relicCounters and combat.relicCounters[rid] ~= nil then
            counter = combat.relicCounters[rid]
        elseif run and run.relicCounters and run.relicCounters[rid] ~= nil then
            counter = run.relicCounters[rid]
        end
        if counter == nil then
            counter = -1
        end
        out[i] = {
            id = rid,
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
-- Scenario Replayers
-- =========================================================================

local function errorReason(ok, reason)
    if ok then return false end
    return tostring(reason)
end

local function startRebornCombat(setup)
    local catalogs = {
        cards = DataCards,
        enemies = DataEnemies,
        relics = DataRelics,
        potions = DataPotions,
    }
    local run = Run.new({
        seed = setup.seed,
        character = setup.character or "ironclad",
        catalogs = catalogs,
    })
    run.floor = setup.floor or 1
    if setup.maxHp then run.maxHp = setup.maxHp end
    if setup.hp then run.hp = setup.hp end
    if setup.gold then run.gold = setup.gold end

    run.deck = {}
    run.nextUid = 1
    for _, card in ipairs(setup.startingDeck or {}) do
        run:obtainCard(card.id, card.upgraded == true)
    end

    run.relics = {}
    run.relicCounters = {}
    for _, rid in ipairs(setup.startingRelics or {}) do
        run:obtainRelic(rid)
    end

    run.potions = {}
    for _, pid in ipairs(setup.startingPotions or {}) do
        local ok, why = run:obtainPotion(pid)
        assert(ok, "failed to obtain potion " .. tostring(pid) .. ": " .. tostring(why))
    end

    -- Lookup encounter in DataEnemies.encounters or use explicit setup.enemies list.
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
            error("unknown command type: " .. tostring(cmd.type))
        end

        -- Auto-settle combat into Run if combat ended on this command (matches baseline Run.play/endTurn).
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

local function runMapAndRunStartSeed(seedSpec)
    local catalogs = {
        cards = DataCards,
        enemies = DataEnemies,
        relics = DataRelics,
        potions = DataPotions,
    }
    local run = Run.new({
        seed = seedSpec.seed,
        character = seedSpec.character,
        catalogs = catalogs,
    })

    local rng = Rng.new(run.seed)
    local ints, booleans, floats = {}, {}, {}
    for i = 1, 5 do ints[i] = Rng.randomInt(rng, 99) end
    for i = 1, 5 do booleans[i] = Rng.randomBoolean(rng) end
    for i = 1, 3 do floats[i] = string.format("%.9f", Rng.randomFloat(rng)) end

    local map = run.map
    local countsByType = {}
    local countsByRow = {}
    for row = 1, 17 do countsByRow[row] = 0 end

    local nodes = {}
    local totalEdges = 0
    for i = 1, #map.nodes do
        local n = map.nodes[i]
        countsByType[n.type] = (countsByType[n.type] or 0) + 1
        countsByRow[n.floor] = (countsByRow[n.floor] or 0) + 1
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

    local avail1 = {}
    for _, n in ipairs(run:availableNodes()) do
        avail1[#avail1 + 1] = n.id
    end
    table.sort(avail1)

    local deckOut = {}
    for i, c in ipairs(run.deck) do
        deckOut[i] = { id = c.cardId or c.id, upgraded = c.upgraded == true }
    end

    local runStart = {
        hp = run.hp,
        maxHp = run.maxHp,
        gold = run.gold,
        floor = run.floor,
        phase = run.phase,
        potionSlots = run.potionSlots,
        startingRelics = copyList(run.relics),
        startingDeck = deckOut,
    }

    local chosenId = seedSpec.chosenNodeId or avail1[1]
    local chosenOk, chosenErr = run:chooseNode(chosenId)
    assert(chosenOk, "run:chooseNode failed: " .. tostring(chosenErr))
    local nextAvail = {}
    for _, n in ipairs(run:availableNodes()) do
        nextAvail[#nextAvail + 1] = n.id
    end
    table.sort(nextAvail)

    return {
        seed = seedSpec.seed,
        runSeed = run.seed,
        character = seedSpec.character,
        rngProbe = {
            ints = ints,
            booleans = booleans,
            floats = floats,
        },
        runStart = runStart,
        map = {
            act = map.act,
            seed = map.seed,
            mapSeed = map.mapSeed,
            totalNodes = #nodes,
            totalEdges = totalEdges,
            countsByType = countsByType,
            countsByRow = countsByRow,
            availableFloor1 = avail1,
            topologyHash = topologyHash,
            nodes = nodes,
        },
        firstStep = {
            chosenNodeId = chosenId,
            floor = map.floor,
            nextAvailable = nextAvail,
        },
    }
end

local function runCombatLossAndExitScenario(spec)
    -- Part A: Defeat
    local dRun, dCombat, dSetup = startRebornCombat(spec.defeat.setup)
    local dInitial = projectCombat(dCombat, dRun)
    local dCommands = replayCombatCommands(dRun, dCombat, spec.defeat.commands)

    local scoreObj, scoreErr = dRun:resultScore()
    local defeatHist = Run.newNeowHistory()
    local defeatHistOk = Run.commitNeowHistory(defeatHist, dRun, "defeat")
    local defeatHistDup = Run.commitNeowHistory(defeatHist, dRun, "defeat")
    local defeatHistEntry = Run.readNeowHistory(defeatHist, dRun.character)

    -- Part B: Voluntary mid-combat exit / abandon
    local eRun, eCombat, eSetup = startRebornCombat(spec.voluntaryExit.setup)
    local eInitial = projectCombat(eCombat, eRun)
    local eCommands = replayCombatCommands(eRun, eCombat, spec.voluntaryExit.commands)

    local exitScore, exitScoreReason = eRun:resultScore()
    local exitHist = Run.newNeowHistory()
    local exitHistOk = Run.commitNeowHistory(exitHist, eRun, "abandon")
    local exitHistDup = Run.commitNeowHistory(exitHist, eRun, "abandon")
    local exitHistEntry = Run.readNeowHistory(exitHist, eRun.character)

    return {
        schemaVersion = 1,
        scenario = spec.scenario,
        kind = "combat_loss_and_exit",
        defeat = {
            setup = dSetup,
            initial = dInitial,
            commands = dCommands,
            settlement = {
                runPhase = dRun.phase,
                hasRewards = dRun.rewards ~= nil,
                victories = dRun.stats.combatsWon,
                lastResult = dRun.lastResult and {
                    outcome = dRun.lastResult.outcome,
                    turn = dRun.lastResult.turn,
                    encounterId = dRun.lastResult.encounterId,
                } or false,
                score = scoreObj and {
                    total = scoreObj.total,
                    base = scoreObj.base,
                    bonuses = scoreObj.bonuses,
                    victory = scoreObj.victory == true,
                } or { error = tostring(scoreErr) },
                neowHistory = {
                    committed = defeatHistOk,
                    duplicateAccepted = defeatHistDup,
                    bossCount = defeatHistEntry and defeatHistEntry.bossCount or -1,
                    source = defeatHistEntry and defeatHistEntry.source or false,
                },
            },
        },
        voluntaryExit = {
            setup = eSetup,
            initial = eInitial,
            commands = eCommands,
            settlement = {
                runPhase = eRun.phase,
                hasRewards = eRun.rewards ~= nil,
                victories = eRun.stats.combatsWon,
                scoreAvailable = exitScore ~= nil,
                scoreReason = exitScoreReason or false,
                neowHistory = {
                    committed = exitHistOk,
                    duplicateAccepted = exitHistDup,
                    bossCount = exitHistEntry and exitHistEntry.bossCount or -1,
                    source = exitHistEntry and exitHistEntry.source or false,
                },
            },
        },
    }
end

assert(type(REBORN_INPUT_FILE) == "string" and #REBORN_INPUT_FILE > 0, "REBORN_INPUT_FILE global must be set")
local inputSpec = dofile(REBORN_INPUT_FILE)
local outScenarios = {}

for _, spec in ipairs(inputSpec.scenarios) do
    if spec.kind == "combat" then
        outScenarios[#outScenarios + 1] = runCombatScenario(spec)
    elseif spec.kind == "run_and_map" then
        local outSeeds = {}
        for i, seedSpec in ipairs(spec.seeds) do
            outSeeds[i] = runMapAndRunStartSeed(seedSpec)
        end
        outScenarios[#outScenarios + 1] = {
            schemaVersion = 1,
            scenario = spec.scenario,
            kind = "run_and_map",
            seeds = outSeeds,
        }
    elseif spec.kind == "combat_loss_and_exit" then
        outScenarios[#outScenarios + 1] = runCombatLossAndExitScenario(spec)
    else
        error("unsupported scenario kind: " .. tostring(spec.kind))
    end
end

io.write("REBORN_REPLAY_JSON_BEGIN\n")
io.write(encodeJson({ scenarios = outScenarios }))
io.write("\nREBORN_REPLAY_JSON_END\n")
io.flush()
