local M = {}

local nativeAwards = setmetatable({}, {__mode='k'})
local offlineAwards = setmetatable({}, {__mode='k'})
local hosts = setmetatable({}, {__mode='k'})

-- The host binds these two functions to the current player. The native graph
-- queries completion and sets a threshold-one tally for that player's serial.
function M.attach(run, host, explicitSeed)
    hosts[run] = host
    if explicitSeed ~= nil then run.seedSource = explicitSeed and 'player' or 'clock' end
end

local function character(run)
    return run.character or run.data.characterId or run.data.experimentalCharacter or 'ironclad'
end

local function eligible(run)
    if run.seedSource == 'player' or not run.act then return false end
    local class = character(run)
    return (class == 'ironclad' or class == 'defect')
        and run.act and run.act >= 1 and run.act <= 3
end

local function cacheFor(store, host)
    if not store[host] then store[host] = {} end
    return store[host]
end

local function hasNativeApi(host)
    return type(host.queryIfAchievementIsCompleted) == 'function'
        or type(host.setAchievementProgressTally) == 'function'
end

local function completed(host, achievement)
    if not host then return false end
    local native = hasNativeApi(host)
    local awarded = cacheFor(native and nativeAwards or offlineAwards, host)
    if awarded[achievement.serial] then return true end
    local query = host.queryIfAchievementIsCompleted
    if type(query) ~= 'function' then return false end
    local ok, result = pcall(query, achievement.serial)
    if ok and result == true then awarded[achievement.serial] = true; return true end
    return false
end

local function award(host, achievement)
    if not host or completed(host, achievement) then return end
    local hasSetter = type(host.setAchievementProgressTally) == 'function'
    if not hasSetter and cacheFor(offlineAwards, host)[achievement.serial] then return end
    local ok, result
    if hasSetter then
        ok, result = pcall(host.setAchievementProgressTally, achievement.serial, 1)
    elseif type(host.awardAchievement) == 'function' then
        ok, result = pcall(host.awardAchievement, achievement.serial)
    end
    if ok and result ~= false then
        cacheFor(hasSetter and nativeAwards or offlineAwards, host)[achievement.serial] = true
    end
end

local function publish(run, facts, scope)
    local host = hosts[run]
    for _, achievement in ipairs(run.data.achievements or {}) do
        if achievement.scope == scope and facts[achievement.id]
            and (not achievement.classFilter or achievement.classFilter == character(run)) then
            award(host, achievement)
        end
    end
end

local function observePlasma(facts, kind, detail, turn)
    if kind ~= 'orb_channel' or detail.orb ~= 'plasma' then return end
    if facts.plasmaTurn ~= turn then facts.plasmaTurn, facts.plasmaCount = turn, 0 end
    facts.plasmaCount = facts.plasmaCount + 1
    if facts.plasmaCount >= 9 then facts.neon = true end
end

local damageEvents = {damage=true, status_damage=true, hp_loss=true}

local function queuedCards(battle)
    local count = 0
    for _, item in ipairs(battle.queuedCards or {}) do
        if item.card and not item.purge then count = count + 1 end
    end
    return count
end

local function hasLiveEnemy(battle)
    for _, enemy in ipairs(battle.enemies or {}) do
        if (enemy.hp or 0) > 0 and not enemy.escaped then return true end
    end
    return false
end

local function purity(frame, battle)
    if battle.phase and battle.phase ~= 'player' then return false end
    if battle.enemies and #battle.enemies > 0 and not hasLiveEnemy(battle) then return false end
    local card = battle.cardInUse
    local definition = card and battle.catalog and battle.catalog.cards[card.cardId]
    -- An exhaust stays in flight until it actually leaves the active piles.
    local inFlight = card and (not definition or definition.type ~= 'power')
    local active = #frame.hand + #frame.draw + #frame.discard + (inFlight and 1 or 0) + queuedCards(battle)
    return frame.turn >= 1 and active <= 3
end

function M.observe(battle, event)
    local stats = battle.scoreStats
    if not stats then return end
    local facts = stats.achievements or {}
    stats.achievements = facts
    local frame, detail = event.frame, event.detail
    local player = frame.player
    if damageEvents[event.kind] and detail.target == player.id and detail.amount > 0 then facts.lostHp = true end
    if player.block >= 999 then facts.barricaded = true end
    if (player.statuses.strength or 0) >= 50 then facts.juggernaut_str = true end
    if frame.orbs and frame.orbs.focus >= 25 then facts.focused = true end
    if frame.energy >= 9 then facts.plasma_energy = true end
    if purity(frame, battle) then facts.purity = true end
    observePlasma(facts, event.kind, detail, frame.turn)
end

function M.finishCombat(run, battle, outcome)
    if not eligible(run) then return end
    local facts = battle.scoreStats and battle.scoreStats.achievements
    if not facts then return end
    if outcome == 'victory' and run.encounterTier == 'boss' then
        facts.boss_act1_slayer = run.act == 1
        facts.perfect_boss = not facts.lostHp
        facts.turn1_boss = battle.turn == 1
    end
    publish(run, facts, 'combat')
end

local function noRares(run)
    local definitions = {}
    for _, card in ipairs(run.data.cards.cards) do definitions[card.id] = card end
    for _, instance in ipairs(run.deck) do
        local card = definitions[instance.cardId]
        if not card or not card.rarity or card.rarity == 'rare' then return false end
    end
    return true
end

local function ascensionFacts(facts, level)
    if type(level) ~= 'number' or level % 1 ~= 0 or level > 14 then return end
    facts.ascend_0, facts.ascend_10, facts.ascend_14 = level >= 1, level >= 10, level == 14
end

function M.finishActThree(run)
    if run.phase ~= 'victory' or run.act ~= 3 or run.floor ~= 51 or not eligible(run)
        or not run.nodeFlow or run.nodeFlow.result ~= 'normal_victory' then return end
    local catalog = run.data.achievements
    if not catalog then return end
    local facts = {
        first_victory_ironclad = true,
        first_victory_defect = true,
        minimalist = #run.deck <= 5,
        common_sense = noRares(run),
        one_relic = #run.relics == 1,
        speed_climber = type(run.elapsedSeconds) == 'number' and run.elapsedSeconds > 0 and run.elapsedSeconds < 1200,
    }
    ascensionFacts(facts, run.ascension)
    publish(run, facts, 'run_victory')
    local host = hosts[run]
    if catalog[1] and catalog[2] and catalog[3]
        and completed(host, catalog[1]) and completed(host, catalog[2]) then award(host, catalog[3]) end
end

return M
