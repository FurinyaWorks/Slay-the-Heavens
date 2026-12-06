-- Phase 1 Paired Host Performance, Lifecycle & Contract Gate Suite for Project Reborn.
-- Executes REAL reborn/lua/domain/, reborn/lua/app/, reborn/lua/ui/, reborn/lua/platform/
-- against REAL compiled build/reborn[/ineffa]/lua/content/ (ui_spec, data_art, data_cards,
-- data_enemies, data_relics, data_potions, data_rules).
-- Invoked by reborn/tools/run-phase1-gate.mjs in an isolated Lua 5.3 state per build variant.

local function nowMs()
    if type(_G.REBORN_NOW_MS) == "function" then
        return _G.REBORN_NOW_MS()
    end
    return os.clock() * 1000
end

local function jsonEscape(s)
    return (tostring(s):gsub("\\", "\\\\"):gsub('"', '\\"'):gsub("\n", "\\n"):gsub("\r", "\\r"):gsub("\t", "\\t"))
end

local function toJson(v)
    local t = type(v)
    if v == nil then
        return "null"
    elseif t == "boolean" then
        return v and "true" or "false"
    elseif t == "number" then
        if v ~= v or v == math.huge or v == -math.huge then
            return "null"
        end
        return tostring(v)
    elseif t == "string" then
        return '"' .. jsonEscape(v) .. '"'
    elseif t == "table" then
        local isArr = true
        local maxIdx = 0
        local count = 0
        for k in pairs(v) do
            count = count + 1
            if type(k) ~= "number" or k < 1 or k ~= math.floor(k) then
                isArr = false
                break
            end
            if k > maxIdx then maxIdx = k end
        end
        if isArr and count > 0 and maxIdx == count then
            local parts = {}
            for i = 1, maxIdx do
                parts[i] = toJson(v[i])
            end
            return "[" .. table.concat(parts, ",") .. "]"
        elseif isArr and count == 0 then
            -- Treat empty tables as empty objects unless flagged
            return "{}"
        else
            local keys = {}
            for k in pairs(v) do
                keys[#keys + 1] = tostring(k)
            end
            table.sort(keys)
            local parts = {}
            for i = 1, #keys do
                local k = keys[i]
                local val = v[k]
                if val == nil then val = v[tonumber(k)] end
                parts[i] = '"' .. jsonEscape(k) .. '":' .. toJson(val)
            end
            return "{" .. table.concat(parts, ",") .. "}"
        end
    end
    return "null"
end

local VARIANT = _G.REBORN_VARIANT or "default"
local EXPECT_INEFFA = _G.REBORN_EXPECT_INEFFA == true

-- Load MockHost and compiled specs first, then install require hook BEFORE requiring Entry/App/UI/Domain
-- so cold-boot requireCalls and moduleLoads are honestly measured!
local MockHost = require("platform.mock_host")
local DataArt = require("content.data_art")
local DataRules = require("content.data_rules")
local UiSpec = require("content.ui_spec")

local assertions = {}
local function check(name, cond, detail)
    assertions[#assertions + 1] = {
        name = name,
        ok = cond == true,
        detail = detail or "",
    }
    if not cond then
        error("ASSERTION FAILED [" .. name .. "]: " .. tostring(detail or ""), 0)
    end
end

-- Verify compiled feature flags & real data_art counts before running host scenarios
check("compiled_feature_flag", (DataRules.features.ineffaCharacter == true) == EXPECT_INEFFA,
    "expected ineffaCharacter=" .. tostring(EXPECT_INEFFA) .. ", got " .. tostring(DataRules.features.ineffaCharacter))
check("art_lumine_battle_464", DataArt.lumine.battle133.count == 464, "got " .. tostring(DataArt.lumine.battle133.count))
check("art_lumine_select_1600", DataArt.lumine.selection.sourceCount == 1600, "got " .. tostring(DataArt.lumine.selection.count))
check("art_lumine_slot_457", DataArt.lumine.slot.count == 457, "got " .. tostring(DataArt.lumine.slot.count))
check("art_chapter_scene_capacity", #DataArt.chapterBattleScene.acts == 3 and DataArt.chapterBattleScene.slotCount <= 250, "got " .. tostring(DataArt.chapterBattleScene.slotCount))
check("art_title_bg_1039", DataArt.titleArt.background.count == 1039, "got " .. tostring(DataArt.titleArt.background.count))
check("art_title_logo_657", DataArt.titleArt.logo.count == 657, "got " .. tostring(DataArt.titleArt.logo.count))
check("art_monsters_42_max_115", DataArt.summary.monsterCount == 42 and DataArt.summary.monsterMaxPrimitives == 115,
    "count=" .. tostring(DataArt.summary.monsterCount) .. " max=" .. tostring(DataArt.summary.monsterMaxPrimitives))
check("art_traveler_cards_75", DataArt.cardIcons.traveler.cardCount == 75, "got " .. tostring(DataArt.cardIcons.traveler.cardCount))
if EXPECT_INEFFA then
    check("art_ineffa_battle_499", DataArt.ineffa and DataArt.ineffa.battle133.count == 499, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.battle133.count))
    check("art_ineffa_select_1121", DataArt.ineffa and DataArt.ineffa.selection.count == 1121, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.selection.count))
    check("art_ineffa_slot_84", DataArt.ineffa and DataArt.ineffa.slot.count == 84, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.slot.count))
    check("art_defect_cards_75", DataArt.cardIcons.defect and DataArt.cardIcons.defect.cardCount == 75, "got " .. tostring(DataArt.cardIcons.defect and DataArt.cardIcons.defect.cardCount))
else
    check("art_ineffa_excluded", DataArt.ineffa == nil and DataArt.cardIcons.defect == nil, "ineffa art must be excluded in default build")
end

local host = MockHost.new({ uiSpec = UiSpec })
host:installRequireHook()

-- =========================================================================
-- 1. Cold Boot & Title Screen
-- =========================================================================
local t0 = nowMs()
host:setPhaseLabel("cold_boot_title")
local Entry = require("platform.entry")
local ctrl, session = Entry.start({
    env = host.env,
    seed = "1",
    ascension = 0,
    qualityTier = "A",
})
local bootWallMs = nowMs() - t0
local rm = Entry.getResourceMgr()
local bootRow = host:mark("cold_boot_title")

check("title_static_S_10", host.S == 10, "S=" .. tostring(host.S))
check("title_templates_T", host.T == (EXPECT_INEFFA and 693 or 686), "T=" .. tostring(host.T))
check("title_D_eq_S_plus_T", host.D == host.S + host.T, "D=" .. tostring(host.D))
check("title_bg_mounted_1039", rm:getSlot("TitleBackground") and rm:getSlot("TitleBackground").primitiveCount == 1039, "TitleBackground prims")
check("title_logo_mounted_657", rm:getSlot("TitleLogo") and rm:getSlot("TitleLogo").primitiveCount == 657, "TitleLogo prims")

local metrics = {
    variant = VARIANT,
    ineffaEnabled = EXPECT_INEFFA,
    definition = {
        S = host.S,
        T = host.T,
        D = host.D,
        templateCount = UiSpec.stats.templateCount,
    },
    coldBootTitle = {
        S = host.S,
        T = host.T,
        D = host.D,
        live = bootRow.endingLive,
        peak = bootRow.peak,
        nativeCalls = bootRow.nativeCalls,
        propertyWrites = bootRow.propertyWrites,
        requireCalls = bootRow.requireCalls,
        moduleLoads = bootRow.moduleLoads,
        wallMs = math.floor(bootWallMs * 100 + 0.5) / 100,
    },
    pages = {},
    highPressure = {},
    benchmarks = {},
    lifecycle = {},
}

-- =========================================================================
-- 2. Character Select & Ineffa Foreground Unload (with Deferred Destroy)
-- =========================================================================
local tCs = nowMs()
host:setPhaseLabel("char_select_geo")
assert(ctrl:dispatch("openCharSelect", {}))
local csGeoRow = host:mark("char_select_geo")
check("char_select_title_unloaded", rm:owned("TitleBackground") == 0 and rm:owned("TitleLogo") == 0 and rm:owned("PageMenu") == 0,
    "Title art must be destroyed on leaving PageMenu")
check("char_select_lumine_1600", rm:getSlot("CharSelectPortrait") and rm:getSlot("CharSelectPortrait").primitiveCount == DataArt.lumine.selection.count,
    "Lumine select fg must be 1600 prims")
check("char_select_lumine_slot_457", rm:getSlot("CharSlotLumine") and rm:getSlot("CharSlotLumine").primitiveCount == 457,
    "Lumine slot must be 457 prims")
metrics.pages.charSelectGeo = {
    live = csGeoRow.endingLive,
    peak = csGeoRow.peak,
    nativeCalls = csGeoRow.nativeCalls,
    propertyWrites = csGeoRow.propertyWrites,
    requireCalls = csGeoRow.requireCalls,
    wallMs = math.floor((nowMs() - tCs) * 100 + 0.5) / 100,
}

if EXPECT_INEFFA then
    local tIn = nowMs()
    local okSel, errSel = ctrl:dispatch("selectCharacter", { characterId = "ineffa" })
    check("char_select_ineffa_allowed", okSel == true, tostring(errSel))
    check("char_select_ineffa_1121", rm:getSlot("CharSelectPortrait") and rm:getSlot("CharSelectPortrait").primitiveCount == 1121,
        "Ineffa select fg must be 1121 prims")
    check("char_select_ineffa_slot_84", rm:getSlot("CharSlotIneffa") and rm:getSlot("CharSlotIneffa").primitiveCount == 84,
        "Ineffa slot must be 84 prims")
    local csIneffaRow = host:mark("char_select_ineffa")
    metrics.pages.charSelectIneffa = {
        live = csIneffaRow.endingLive,
        peak = csIneffaRow.peak,
        nativeCalls = csIneffaRow.nativeCalls,
        propertyWrites = csIneffaRow.propertyWrites,
        requireCalls = csIneffaRow.requireCalls,
        wallMs = math.floor((nowMs() - tIn) * 100 + 0.5) / 100,
    }
    -- Switch Geo Traveler <-> Ineffa round-trip
    assert(ctrl:dispatch("selectCharacter", { characterId = "geo_traveler" }))
    check("char_select_switch_back_geo", rm:getSlot("CharSelectPortrait").primitiveCount == DataArt.lumine.selection.count, "back to Lumine 1600")
    assert(ctrl:dispatch("selectCharacter", { characterId = "ineffa" }))
    check("char_select_switch_back_ineffa", rm:getSlot("CharSelectPortrait").primitiveCount == 1121, "back to Ineffa 1121")
    host:mark("char_select_roundtrip")
else
    local okSel, errSel = ctrl:dispatch("selectCharacter", { characterId = "ineffa" })
    check("char_select_ineffa_rejected_when_disabled", okSel == false and errSel == "character_flag_disabled",
        "got ok=" .. tostring(okSel) .. " err=" .. tostring(errSel))
    check("char_select_no_ineffa_slot", rm:owned("CharSlotIneffa") == 0, "Ineffa slot must not exist in default build")
    metrics.pages.charSelectIneffa = { rejected = true, reason = errSel }
end

-- Enter battle directly from PageCharSelect with deferred native destroy retries!
local retriesBefore = host.counts.confirmDestroyRetries
host:injectDestroyDeferral(6)
local okEnter, errEnter = ctrl:dispatch("startRun", {
    characterId = EXPECT_INEFFA and "ineffa" or "geo_traveler",
    seed = "1",
    ascension = 0,
    potions = { "fire_potion", "block_potion", "energy_potion" },
    enterBattle = {
        encounterId = "elite_sentries",
        act = 1,
    },
})
check("deferred_battle_enter_started", okEnter == true, tostring(errEnter))
check("deferred_blocks_battle_mount_while_char_select_alive",
    rm:hasPendingTransition() and rm:owned("char_select") > 0 and rm:owned("PageBattle") == 0,
    "char_select=" .. tostring(rm:owned("char_select")) .. " PageBattle=" .. tostring(rm:owned("PageBattle")))

-- Tick 0.25s retry intervals until confirmDestroy finishes and PageBattle mounts.
local ticks = 0
local charSelectZeroBeforeBattle = false
while rm:hasPendingTransition() and ticks < 20 do
    ticks = ticks + 1
    Entry.update(0.25)
    if rm:owned("char_select") == 0 and rm:owned("PageBattle") > 0 then
        charSelectZeroBeforeBattle = true
    end
end
local deferRow = host:mark("char_select_to_battle_deferred")
local retriesDelta = host.counts.confirmDestroyRetries - retriesBefore
check("confirm_destroy_retries_gt_0", retriesDelta > 0, "retries=" .. tostring(retriesDelta))
check("char_select_owned_0_before_battle", charSelectZeroBeforeBattle and rm:owned("char_select") == 0 and rm:get("PageBattle") ~= nil and rm:owned("PageBattle") > 0,
    "char_select=" .. tostring(rm:owned("char_select")) .. " PageBattle=" .. tostring(rm:owned("PageBattle")))
metrics.lifecycle.deferredCharSelectUnload = {
    confirmDestroyRetries = retriesDelta,
    ticks = ticks,
    charSelectOwnedAfter = rm:owned("char_select"),
    pageBattleOwnedAfter = rm:owned("PageBattle"),
    peak = deferRow.peak,
    live = deferRow.endingLive,
}

-- =========================================================================
-- 3. High-Pressure Combat (10-card hand, 3 enemies standard & worst-case 3x115,
--    multiple statuses, 3 potions, battle portrait, chapter scene, active VFX)
--    Measure Tier A, Tier B, Tier C (Lumine + Ineffa when enabled)
-- =========================================================================
local function runHighPressureScenario(label, charId, enemiesSpec, actNum)
    local extraCards = charId == "ineffa"
        and { "cold_snap", "ball_lightning", "coolheaded", "darkness", "leap", "sweeping_beam" }
        or { "cleave", "iron_wave", "pommel_strike", "shrug_it_off", "anger", "impervious" }
    local potions = { "fire_potion", "block_potion", "energy_potion" }

    assert(ctrl:dispatch("returnToMenu", {}))
    assert(ctrl:dispatch("setQualityTier", { tier = "A" }))
    assert(ctrl:dispatch("startRun", {
        characterId = charId,
        seed = "42",
        ascension = 0,
        potions = potions,
        extraCards = extraCards,
    }))
    host:mark("hp_setup_" .. label)

    assert(ctrl:dispatch("startBattle", {
        enemies = enemiesSpec,
        act = actNum or 1,
        drawTo = 10,
        playerStatuses = { strength = 3, dexterity = 2, metallicize = 4, vulnerable = 2 },
        enemyStatuses = {
            [1] = { vulnerable = 2, weak = 1 },
            [2] = { vulnerable = 2, weak = 1 },
            [3] = { vulnerable = 2, weak = 1 },
        },
    }))
    -- Verify 10 cards in hand, 3 enemies, 3 potions, real portrait & scene
    check("hp_10_cards_" .. label, #session.battle.hand == 10, "hand=" .. tostring(#session.battle.hand))
    check("hp_3_enemies_" .. label, #session.battle.enemies == 3, "enemies=" .. tostring(#session.battle.enemies))
    check("hp_scene_complete_" .. label, rm:getSlot("BattleChapterScene").primitiveCount == #DataArt.chapterBattleScene.acts[actNum or 1], "all visible scene facets")
    local expectedHeroPrims = charId == "ineffa" and 499 or 464
    check("hp_hero_prims_" .. label, rm:getSlot("BattleHeroPortrait").primitiveCount == expectedHeroPrims,
        "heroPrims=" .. tostring(rm:getSlot("BattleHeroPortrait").primitiveCount))

    -- Trigger active VFX burst on Tier A (e.g. play a 0/1-cost card or emit cue? Use real potion or VFX cue so 10-card peak is measured with active VFX!)
    session:pushVfxCue("impact", "enemy_1", 12, 0.25)
    session:pushVfxCue("aoe", "enemy_2", 8, 0.25)
    session:pushVfxCue("shard", "hero", 5, 0.25)
    session:pushVfxCue("number", "enemy_1", 12, 0.25)
    ctrl:sync()
    local tierAWithVfxLive = host.live
    -- Settle VFX to verify 0 active VFX at rest
    for _ = 1, 10 do Entry.update(0.05) end
    check("hp_vfx_zero_at_rest_" .. label, rm:owned("vfx") == 0, "vfx=" .. tostring(rm:owned("vfx")))
    local rowA = host:mark("hp_" .. label .. "_tierA")
    local liveA = rowA.endingLive
    local peakA = math.max(rowA.peak, tierAWithVfxLive)

    -- Live mid-combat A -> B -> C -> A switching!
    assert(ctrl:dispatch("setQualityTier", { tier = "B" }))
    local rowB = host:mark("hp_" .. label .. "_tierB")
    local liveB = rowB.endingLive
    local peakB = rowB.peak

    assert(ctrl:dispatch("setQualityTier", { tier = "C" }))
    local rowC = host:mark("hp_" .. label .. "_tierC")
    local liveC = rowC.endingLive
    local peakC = rowC.peak

    assert(ctrl:dispatch("setQualityTier", { tier = "A" }))
    local rowA2 = host:mark("hp_" .. label .. "_tierA_return")
    local liveA2 = rowA2.endingLive

    check("hp_monotonic_tiers_" .. label, liveA > liveB and liveB > liveC,
        "A=" .. liveA .. " B=" .. liveB .. " C=" .. liveC)
    check("hp_tierA_roundtrip_exact_" .. label, liveA2 == liveA,
        "A_before=" .. liveA .. " A_after=" .. liveA2)

    -- Injected allocation failure rollback test (A -> C fails mid-batch -> rolls back cleanly to A!)
    local preFailLive = host.live
    host:injectInstantiateFailure(1, "injected_oom_card_tierC")
    local okSwitch, errSwitch = ctrl:dispatch("setQualityTier", { tier = "C" })
    check("hp_alloc_fail_surfaces_error_" .. label, okSwitch == false and tostring(errSwitch):find("rolled_back", 1, true) ~= nil,
        "ok=" .. tostring(okSwitch) .. " err=" .. tostring(errSwitch))
    check("hp_alloc_fail_rolled_back_tier_" .. label, session.qualityTier == "A" and rm:activeQualityTier() == "A",
        "session=" .. tostring(session.qualityTier) .. " rm=" .. tostring(rm:activeQualityTier()))
    check("hp_alloc_fail_live_restored_" .. label, host.live == preFailLive,
        "before=" .. tostring(preFailLive) .. " after=" .. tostring(host.live))
    host:mark("hp_" .. label .. "_rollback")

    return {
        character = charId,
        enemies = enemiesSpec,
        handCount = #session.battle.hand,
        heroPrimitives = expectedHeroPrims,
        scenePrimitives = #DataArt.chapterBattleScene.acts[actNum or 1],
        tierA = { live = liveA, liveWithVfx = tierAWithVfxLive, peak = peakA },
        tierB = { live = liveB, peak = peakB },
        tierC = { live = liveC, peak = peakC },
        roundtripA = liveA2,
        rollbackRestoredLive = host.live,
        rollbackError = errSwitch,
    }
end

metrics.highPressure.lumine_std3 = runHighPressureScenario(
    "lumine_std3", "geo_traveler", { "sentry", "sentry", "sentry" }, 1)
metrics.highPressure.lumine_worst3x115 = runHighPressureScenario(
    "lumine_worst3x115", "geo_traveler", { "raven_adept", "red_guard", "blue_guard" }, 2)

if EXPECT_INEFFA then
    metrics.highPressure.ineffa_std3 = runHighPressureScenario(
        "ineffa_std3", "ineffa", { "sentry", "sentry", "sentry" }, 1)
    metrics.highPressure.ineffa_worst3x115 = runHighPressureScenario(
        "ineffa_worst3x115", "ineffa", { "raven_adept", "red_guard", "blue_guard" }, 2)
end

-- =========================================================================
-- 4. Paired `combat-turn` & `idle-300` Benchmarks
-- =========================================================================
assert(ctrl:dispatch("returnToMenu", {}))
assert(ctrl:dispatch("setQualityTier", { tier = "A" }))
host:mark("pre_map_menu")
host:setPhaseLabel("page_map")
assert(ctrl:dispatch("startRun", {
    characterId = "geo_traveler",
    seed = "1",
    ascension = 0,
    potions = { "fire_potion", "block_potion", "energy_potion" },
}))
local mapRow = host:mark("page_map")
metrics.pages.map = {
    live = mapRow.endingLive,
    peak = mapRow.peak,
    nativeCalls = mapRow.nativeCalls,
    propertyWrites = mapRow.propertyWrites,
    requireCalls = mapRow.requireCalls,
}

assert(ctrl:dispatch("startBattle", {
    encounterId = "elite_sentries",
    act = 1,
}))
-- Settle any initial state and mark clean pre-turn baseline
for _ = 1, 10 do Entry.update(0.05) end
local battleStartRow = host:mark("battle_start_paired")
metrics.pages.battleStandard = {
    live = battleStartRow.endingLive,
    peak = battleStartRow.peak,
    nativeCalls = battleStartRow.nativeCalls,
    propertyWrites = battleStartRow.propertyWrites,
    requireCalls = battleStartRow.requireCalls,
}

-- Paired `combat-turn`: real domain playCard + usePotion + endTurn + feedback settle
local prevTurn = session.battle.turn
local enemy1HpBefore = session.battle.enemies[1].hp
local tTurn = nowMs()
local okPlay, errPlay = ctrl:dispatch("playCard", { handIndex = 1, targetIndex = 1 })
check("bench_playCard_ok", okPlay == true, tostring(errPlay))
local okPot, errPot = ctrl:dispatch("usePotion", { slotIndex = 1, targetIndex = 1 })
check("bench_usePotion_ok", okPot == true, tostring(errPot))
local okEnd, errEnd = ctrl:dispatch("endTurn", {})
check("bench_endTurn_ok", okEnd == true, tostring(errEnd))
for _ = 1, 400 do
    if not rm:hasPendingWork() then
        break
    end
    Entry.update(0.05)
end
local turnWallMs = nowMs() - tTurn
local turnRow = host:mark("combat_turn")

check("bench_turn_advanced", session.battle.turn == prevTurn + 1 and session.battle.phase == "player",
    "turn=" .. tostring(session.battle.turn) .. " phase=" .. tostring(session.battle.phase))
check("bench_enemy_damaged", session.battle.enemies[1].hp < enemy1HpBefore,
    "before=" .. tostring(enemy1HpBefore) .. " after=" .. tostring(session.battle.enemies[1].hp))
check("bench_potion_consumed", session.battle.potions[1] == nil, "potion slot 1 should be empty")
check("bench_vfx_settled", rm:owned("vfx") == 0, "vfx should be 0 after settle")
check("bench_turn_zero_requires", turnRow.requireCalls == 0, "requireCalls=" .. tostring(turnRow.requireCalls))

metrics.benchmarks.combatTurn = {
    nativeCalls = turnRow.nativeCalls,
    propertyWrites = turnRow.propertyWrites,
    requireCalls = turnRow.requireCalls,
    wallMs = math.floor(turnWallMs * 100 + 0.5) / 100,
    live = turnRow.endingLive,
    peak = turnRow.peak,
    methods = turnRow.methods,
    properties = turnRow.properties,
}

-- Paired `idle-300`: 300 frames @ 60fps in combat
local tIdle = nowMs()
for _ = 1, 300 do
    Entry.update(1 / 60)
end
local idleWallMs = nowMs() - tIdle
local idleRow = host:mark("idle_300")
check("bench_idle300_zero_native", idleRow.nativeCalls == 0, "nativeCalls=" .. tostring(idleRow.nativeCalls))
check("bench_idle300_zero_writes", idleRow.propertyWrites == 0, "propertyWrites=" .. tostring(idleRow.propertyWrites))
check("bench_idle300_zero_requires", idleRow.requireCalls == 0, "requireCalls=" .. tostring(idleRow.requireCalls))

metrics.benchmarks.idle300 = {
    nativeCalls = idleRow.nativeCalls,
    propertyWrites = idleRow.propertyWrites,
    requireCalls = idleRow.requireCalls,
    wallMs = math.floor(idleWallMs * 100 + 0.5) / 100,
    live = idleRow.endingLive,
    peak = idleRow.peak,
}

-- =========================================================================
-- 5. Pause / Deck / Exit / Re-enter / Conditional Save-Settle / OnDestroy
-- =========================================================================
-- 5a. Pause open/close
local prePauseLive = host.live
assert(ctrl:dispatch("togglePause", { open = true }))
local pauseOpenLive = host.live
local pauseDelta = pauseOpenLive - prePauseLive
check("pause_no_title_art", rm:owned("TitleBackground") == 0 and rm:owned("TitleLogo") == 0 and rm:owned("PageMenu") == 0,
    "Pause MUST NEVER mount Title art")
check("pause_lightweight_delta", pauseDelta >= 20 and pauseDelta <= 30, "pauseDelta=" .. tostring(pauseDelta))
assert(ctrl:dispatch("togglePause", { open = false }))
check("pause_close_zero_retention", rm:owned("OverlayPause") == 0 and host.live == prePauseLive,
    "live=" .. tostring(host.live) .. " expected=" .. tostring(prePauseLive))
host:mark("pause_roundtrip")
metrics.lifecycle.pause = {
    prePauseLive = prePauseLive,
    pauseOpenLive = pauseOpenLive,
    deltaControls = pauseDelta,
    postCloseLive = host.live,
}

-- 5b. Deck browser open/close
local preDeckLive = host.live
assert(ctrl:dispatch("openDeck", {}))
local deckOpenLive = host.live
check("deck_opened", rm:owned("OverlayDeck") > 0 and deckOpenLive > preDeckLive, "deckOpenLive=" .. tostring(deckOpenLive))
assert(ctrl:dispatch("closeDeck", {}))
check("deck_close_zero_retention", rm:owned("OverlayDeck") == 0 and host.live == preDeckLive,
    "live=" .. tostring(host.live) .. " expected=" .. tostring(preDeckLive))
host:mark("deck_roundtrip")
metrics.lifecycle.deck = {
    preDeckLive = preDeckLive,
    deckOpenLive = deckOpenLive,
    deltaControls = deckOpenLive - preDeckLive,
    postCloseLive = host.live,
}

-- 5c. saveEnabled = false: voluntary exit -> immediate ServerSignal("ABYSS_LOSE"), idempotent, pcall failure -> retry -> settle
local signalsBefore = #host.signals
assert(ctrl:dispatch("openExit", {}))
local okExit1, errExit1 = ctrl:dispatch("confirmExit", {})
check("save_off_immediate_settle", okExit1 == true and session.settlementState == "settled",
    "ok=" .. tostring(okExit1) .. " state=" .. tostring(session.settlementState) .. " err=" .. tostring(errExit1))
check("save_off_abyss_lose_signal", #host.signals == signalsBefore + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "signals=" .. tostring(#host.signals) .. " last=" .. tostring(host.signals[#host.signals]))

-- Idempotency check: duplicate settle call does NOT emit another signal
local okDup, statusDup = ctrl:dispatch("requestSettle", { victory = false })
check("save_off_idempotent", okDup == true and statusDup == "already_settled" and #host.signals == signalsBefore + 1,
    "status=" .. tostring(statusDup) .. " signals=" .. tostring(#host.signals))

-- pcall failure -> error state -> retrySettlement -> settled
assert(ctrl:dispatch("returnToMenu", {}))
assert(ctrl:dispatch("startRun", { characterId = "geo_traveler", seed = "99" }))
assert(ctrl:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
assert(ctrl:dispatch("openExit", {}))
local sigBeforeFail = #host.signals
host:injectSettleFailure(3, "simulated_signal_rpc_error") -- > maxSettleRetries (2)
local okFailSettle, errFailSettle = ctrl:dispatch("confirmExit", {})
check("save_off_pcall_fail_enters_error", okFailSettle == false and session.settlementState == "error" and #host.signals == sigBeforeFail,
    "state=" .. tostring(session.settlementState) .. " err=" .. tostring(errFailSettle))
local okRetry, errRetry = ctrl:dispatch("retrySettlement", {})
check("save_off_retry_settles", okRetry == true and session.settlementState == "settled" and #host.signals == sigBeforeFail + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "state=" .. tostring(session.settlementState) .. " err=" .. tostring(errRetry))
host:mark("save_off_voluntary_exit_and_retry")
metrics.lifecycle.saveOffExit = {
    immediateSignal = "ABYSS_LOSE",
    idempotentStatus = statusDup,
    pcallFailureError = errFailSettle,
    retryRecoveredState = session.settlementState,
}

-- 5d. saveEnabled = true: explicit onSaveAck, save failure, and save timeout -> clean error recovery
Entry.destroy()
local saveAdapter = host:createSaveAdapter({ mode = "async_manual" })
local ctrlSave, sessSave = Entry.start({
    env = host.env,
    saveAdapter = saveAdapter,
    flags = {
        ineffaCharacter = EXPECT_INEFFA,
        saveEnabled = true,
    },
    saveTimeoutSeconds = 2.0,
    seed = "7",
})
assert(ctrlSave:dispatch("startRun", { characterId = "geo_traveler", seed = "7" }))
assert(ctrlSave:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
local sigBeforeSave = #host.signals

-- Subcase 1: async explicit onSaveAck -> settles ONLY after ack
assert(ctrlSave:dispatch("openExit", {}))
local okSaveStart, statusSaveStart = ctrlSave:dispatch("confirmExit", {})
check("save_on_waits_for_ack", okSaveStart == true and statusSaveStart == "saving" and sessSave.settlementState == "saving" and #host.signals == sigBeforeSave,
    "state=" .. tostring(sessSave.settlementState) .. " signals=" .. tostring(#host.signals))
saveAdapter:resolve(true, nil)
ctrlSave:sync()
check("save_on_ack_triggers_settle", sessSave.settlementState == "settled" and #host.signals == sigBeforeSave + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "state=" .. tostring(sessSave.settlementState))

-- Subcase 2: save failure -> explicit error state, NEVER fakes success, recovers via cancel + retry
assert(ctrlSave:dispatch("returnToMenu", {}))
assert(ctrlSave:dispatch("startRun", { characterId = "geo_traveler", seed = "8" }))
assert(ctrlSave:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
saveAdapter.mode = "sync_fail"
saveAdapter.failError = "disk_quota_exceeded"
local sigBeforeSaveFail = #host.signals
assert(ctrlSave:dispatch("openExit", {}))
local okSaveFail, errSaveFail = ctrlSave:dispatch("confirmExit", {})
check("save_on_failure_enters_error",
    okSaveFail == false and errSaveFail == "disk_quota_exceeded"
        and sessSave.settlementState == "error" and sessSave.settlementError == "disk_quota_exceeded"
        and #host.signals == sigBeforeSaveFail,
    "ok=" .. tostring(okSaveFail) .. " state=" .. tostring(sessSave.settlementState) .. " err=" .. tostring(errSaveFail))
local okCancel, _ = ctrlSave:dispatch("cancelSettlement", {})
check("save_on_failure_cancel_recovers", okCancel == true and sessSave.settlementState == "idle",
    "state=" .. tostring(sessSave.settlementState))

-- Subcase 3: save timeout -> explicit save_timeout error, NEVER hangs, recovers cleanly
saveAdapter.mode = "hang"
local sigBeforeTimeout = #host.signals
assert(ctrlSave:dispatch("openExit", {}))
local okHang, statusHang = ctrlSave:dispatch("confirmExit", {})
check("save_on_hang_enters_saving", okHang == true and statusHang == "saving" and sessSave.settlementState == "saving",
    "state=" .. tostring(sessSave.settlementState))
for _ = 1, 5 do
    Entry.update(0.5)
end
check("save_on_timeout_enters_error", sessSave.settlementState == "error" and sessSave.settlementError == "save_timeout" and #host.signals == sigBeforeTimeout,
    "state=" .. tostring(sessSave.settlementState) .. " err=" .. tostring(sessSave.settlementError))
saveAdapter.mode = "sync_ok"
local okRetryAfterTimeout = ctrlSave:dispatch("retrySettlement", {})
check("save_on_timeout_retry_settles", okRetryAfterTimeout == true and sessSave.settlementState == "settled" and #host.signals == sigBeforeTimeout + 1,
    "state=" .. tostring(sessSave.settlementState))
host:mark("save_on_ack_fail_timeout")
metrics.lifecycle.saveOnContract = {
    asyncAckSettled = true,
    failureError = "disk_quota_exceeded",
    timeoutError = "save_timeout",
    retryAfterTimeoutSettled = true,
}

-- 5e. Re-enter new run & full OnDestroy() -> 0 leaked dynamic controls & endingLive == 0
assert(ctrlSave:dispatch("returnToMenu", {}))
local rm2 = Entry.getResourceMgr()
check("reenter_menu_clean", rm2:activePage() == "PageMenu" and rm2:owned("battle") == 0 and rm2:owned("char_select") == 0,
    "activePage=" .. tostring(rm2:activePage()))
assert(ctrlSave:dispatch("startRun", { characterId = "geo_traveler", seed = "123" }))
assert(ctrlSave:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
check("reenter_new_run_battle_live", session ~= nil and host.live > host.S, "live=" .. tostring(host.live))

Entry.destroy()
local liveAfterOnDestroy = host.live
local leakedDynamic = host.live - host.S
check("ondestroy_zero_leaked_dynamic", rm2:totalOwned() == 0 and leakedDynamic == 0,
    "rmOwned=" .. tostring(rm2:totalOwned()) .. " live=" .. tostring(host.live) .. " S=" .. tostring(host.S))

local endingLiveAfterRoot = host:destroyRoot()
check("root_teardown_endingLive_0", endingLiveAfterRoot == 0 and host.live == 0,
    "endingLive=" .. tostring(endingLiveAfterRoot))
check("max_direct_children_le_60", host.maxDirectChildrenSeen <= 60,
    "maxDirectChildrenSeen=" .. tostring(host.maxDirectChildrenSeen))

host:mark("destroy_and_teardown")
host:restoreRequireHook()

local summary = host:summary()
metrics.lifecycle.reenterAndDestroy = {
    liveAfterOnDestroy = liveAfterOnDestroy,
    leakedDynamicControls = leakedDynamic,
    endingLiveAfterRootDestroy = endingLiveAfterRoot,
    totalCreated = summary.totalCreated,
    totalReleased = summary.totalReleased,
    dynamicCreated = summary.dynamicCreated,
    dynamicReleased = summary.dynamicReleased,
    overallPeak = summary.peak,
    overallPeakPhase = summary.peakPhase,
    maxDirectChildrenSeen = summary.maxDirectChildrenSeen,
}
metrics.assertions = {
    total = #assertions,
    passed = #assertions,
    failed = 0,
}

print("PHASE1_GATE_JSON_BEGIN")
print(toJson(metrics))
print("PHASE1_GATE_JSON_END")
