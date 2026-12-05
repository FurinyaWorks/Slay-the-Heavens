-- Native Achievement Evaluator for Project Reborn.
-- Covers all 16 default (Geo Traveler) / 19 dual (+ Ineffa) native achievements from data/achievements.json.
-- Pure domain module; zero UI/platform dependencies, zero deferred character references.

local DataRules = require("content.data_rules")

local Achievements = {}

-- Canonical catalog matching data/achievements.json (16 default + 3 defect = 19 dual).
Achievements.CATALOG = {
    { id = "first_victory_ironclad", name = "岩旅凯旋", classFilter = "ironclad" },
-- @FEATURE_START:ineffaCharacter
    { id = "first_victory_defect", name = "机关觉醒", classFilter = "defect" },
-- @FEATURE_END:ineffaCharacter
    { id = "dual_class_master", name = "双星辉映" },
    { id = "boss_act1_slayer", name = "蒙德破晓" },
    { id = "perfect_boss", name = "毫发无损" },
    { id = "turn1_boss", name = "瞬杀首领" },
    { id = "barricaded", name = "坚不可摧" },
    { id = "juggernaut_str", name = "力量巅峰" },
-- @FEATURE_START:ineffaCharacter
    { id = "focused", name = "极致集中", classFilter = "defect" },
    { id = "neon", name = "霓虹充能", classFilter = "defect" },
-- @FEATURE_END:ineffaCharacter
    { id = "plasma_energy", name = "能量过载" },
    { id = "purity", name = "极简纯净" },
    { id = "minimalist", name = "极简构筑" },
    { id = "common_sense", name = "凡铁之锋" },
    { id = "one_relic", name = "独遗行者" },
    { id = "speed_climber", name = "疾风登塔" },
    { id = "ascend_0", name = "进阶初阶" },
    { id = "ascend_10", name = "进阶大师" },
    { id = "ascend_14", name = "顶峰试炼" },
}

local function isIneffaEnabled(opts)
    if opts and opts.ineffaCharacter ~= nil then
        return opts.ineffaCharacter == true
    end
    if DataRules and DataRules.features and DataRules.features.ineffaCharacter ~= nil then
        return DataRules.features.ineffaCharacter == true
    end
    return false
end

-- Return active achievement definitions filtered by feature flag (16 default / 19 dual).
function Achievements.activeCatalog(opts)
    local ineffaEnabled = isIneffaEnabled(opts)
    local src = (DataRules and type(DataRules.achievements) == "table" and #DataRules.achievements > 0)
        and DataRules.achievements or Achievements.CATALOG
    local out = {}
    for _, entry in ipairs(src) do
        local include = (entry.classFilter == nil or entry.classFilter == "ironclad")
-- @FEATURE_START:ineffaCharacter
        include = include or (entry.classFilter == "defect" and ineffaEnabled)
-- @FEATURE_END:ineffaCharacter
        if include then
            out[#out + 1] = entry
        end
    end
    return out
end

function Achievements.newTracker(initialUnlocked, opts)
    local unlocked = {}
    if type(initialUnlocked) == "table" then
        for k, v in pairs(initialUnlocked) do
            if type(k) == "number" and type(v) == "string" then
                unlocked[v] = true
            elseif type(k) == "string" and v == true then
                unlocked[k] = true
            end
        end
    end
    return {
        unlocked = unlocked,
        ineffaCharacter = isIneffaEnabled(opts),
        recent = {},
    }
end

local function grant(tracker, id, newlyUnlocked)
    if not tracker then
        return
    end
-- @FEATURE_START:ineffaCharacter
    if not tracker.ineffaCharacter and (id == "first_victory_defect" or id == "focused" or id == "neon") then
        return
    end
-- @FEATURE_END:ineffaCharacter
    if not tracker.unlocked[id] then
        tracker.unlocked[id] = true
        newlyUnlocked[#newlyUnlocked + 1] = id
        tracker.recent[#tracker.recent + 1] = id
    end
end

-- Evaluate combat-end achievements (called on combat victory).
function Achievements.evaluateCombat(tracker, run, combat)
    if not tracker or not combat then
        return {}
    end
    local newly = {}
    local m = combat.milestones or {}
    local isBoss = combat.tier == "boss"

    if (m.maxBlock or 0) >= 999 then
        grant(tracker, "barricaded", newly)
    end
    if (m.maxStrength or 0) >= 50 then
        grant(tracker, "juggernaut_str", newly)
    end
-- @FEATURE_START:ineffaCharacter
    if (m.maxFocus or 0) >= 25 then
        grant(tracker, "focused", newly)
    end
    if (m.maxPlasmaPerTurn or 0) >= 9 then
        grant(tracker, "neon", newly)
    end
-- @FEATURE_END:ineffaCharacter
    if (m.maxEnergy or 0) >= 9 then
        grant(tracker, "plasma_energy", newly)
    end
    if (m.minPilesCount or 999) <= 3 then
        grant(tracker, "purity", newly)
    end
    if isBoss and combat:outcome() == "victory" then
        if run and (run.act or 1) == 1 then
            grant(tracker, "boss_act1_slayer", newly)
        end
        if not m.tookDamage then
            grant(tracker, "perfect_boss", newly)
        end
        if (combat.turn or 0) == 1 then
            grant(tracker, "turn1_boss", newly)
        end
    end
    return newly
end

-- Evaluate run-completion achievements (called when Act 3 is cleared with outcome == "victory").
function Achievements.evaluateRunVictory(tracker, run, cardLookupFn)
    if not tracker or not run or run.phase ~= "victory" then
        return {}
    end
    local newly = {}
    local role = run.character or "ironclad"
    if role == "ironclad" then
        grant(tracker, "first_victory_ironclad", newly)
-- @FEATURE_START:ineffaCharacter
    elseif role == "defect" then
        grant(tracker, "first_victory_defect", newly)
-- @FEATURE_END:ineffaCharacter
    end
-- @FEATURE_START:ineffaCharacter
    if tracker.unlocked.first_victory_ironclad and tracker.unlocked.first_victory_defect then
        grant(tracker, "dual_class_master", newly)
    end
-- @FEATURE_END:ineffaCharacter

    local deck = run.deck or {}
    if #deck <= 5 then
        grant(tracker, "minimalist", newly)
    end

    local hasRare = false
    for _, c in ipairs(deck) do
        local cid = c.cardId or c.id
        local def = cardLookupFn and cardLookupFn(cid) or nil
        if def and def.rarity == "rare" then
            hasRare = true
            break
        end
    end
    if not hasRare then
        grant(tracker, "common_sense", newly)
    end

    if #(run.relics or {}) <= 1 then
        grant(tracker, "one_relic", newly)
    end

    local elapsed = (run.stats and run.stats.elapsedSeconds) or run.elapsedSeconds
    if type(elapsed) == "number" and elapsed > 0 and elapsed <= 1200 then
        grant(tracker, "speed_climber", newly)
    end

    local asc = run.ascension or 0
    if asc >= 1 then
        grant(tracker, "ascend_0", newly)
    end
    if asc >= 10 then
        grant(tracker, "ascend_10", newly)
    end
    if asc >= 14 then
        grant(tracker, "ascend_14", newly)
    end

    return newly
end

function Achievements.listUnlocked(tracker)
    local out = {}
    if tracker and tracker.unlocked then
        for id, ok in pairs(tracker.unlocked) do
            if ok then
                out[#out + 1] = id
            end
        end
    end
    table.sort(out)
    return out
end

return Achievements
