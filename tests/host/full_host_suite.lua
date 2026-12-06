-- Full-Product Paired Host Gate Suite for Project Reborn.
-- Executes the ENTIRE implemented product flow against REAL compiled content/
-- (ui_spec, data_art, data_cards, data_enemies, data_relics, data_potions,
-- data_events, data_rules) on BOTH default (ineffa=false) and dual (ineffa=true) builds:
--   Cold boot -> Title -> CharSelect (Lumine & Ineffa 1,121-fg deferred-destroy unload) ->
--   Act 1 Map -> High-Pressure 10-Card 3-Enemy Combat (Tiers A/B/C, combat-turn, idle-300,
--   live A->B->C->A + alloc-fail rollback) -> Combat Rewards -> Shop -> Campfire (Rest & Smith) ->
--   Event -> Treasure Chest -> Deck Browser (sort/filter/upgrade preview/zero retention) ->
--   Relic Gallery (zero retention) -> Pause & Settings (Tier/BGM/SFX/mute/zero Title mount) ->
--   Act 1 -> Act 2 -> Act 3 transitions -> BGM track changes ->
--   Conditional Save (saveEnabled=false immediate settle + pcall retry;
--   saveEnabled=true async ack + failure + timeout recovery) -> Re-enter -> Full OnDestroy().
-- Invoked by reborn/tools/run-full-host-gate.mjs in an isolated Lua 5.3 state per build variant.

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

local function countMapKeys(tbl)
    local n = 0
    if type(tbl) == "table" then
        for _ in pairs(tbl) do
            n = n + 1
        end
    end
    return n
end

local VARIANT = _G.REBORN_VARIANT or "default"
local EXPECT_INEFFA = _G.REBORN_EXPECT_INEFFA == true

-- Load MockHost and compiled content modules first, then install require hook BEFORE requiring Entry
-- so cold-boot requireCalls and moduleLoads are honestly measured!
local MockHost = require("platform.mock_host")
local DataArt = require("content.data_art")
local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")
local DataEvents = require("content.data_events")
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

-- =========================================================================
-- 0. Compiled Pure-JSON SSOT Content & Art Invariants
-- =========================================================================
check("compiled_feature_flag", (DataRules.features.ineffaCharacter == true) == EXPECT_INEFFA,
    "expected ineffaCharacter=" .. tostring(EXPECT_INEFFA) .. ", got " .. tostring(DataRules.features.ineffaCharacter))
check("content_cards_count", countMapKeys(DataCards.byId) == (EXPECT_INEFFA and 207 or 132),
    "cards=" .. tostring(countMapKeys(DataCards.byId)))
check("content_enemies_count", countMapKeys(DataEnemies.byId) == 60,
    "enemies=" .. tostring(countMapKeys(DataEnemies.byId)))
check("content_encounters_count", countMapKeys(DataEnemies.encounters) == 55,
    "encounters=" .. tostring(countMapKeys(DataEnemies.encounters)))
check("content_relics_count", countMapKeys(DataRelics.byId) == (EXPECT_INEFFA and 159 or 150),
    "relics=" .. tostring(countMapKeys(DataRelics.byId)))
check("content_potions_count", countMapKeys(DataPotions.byId) == (EXPECT_INEFFA and 36 or 33),
    "potions=" .. tostring(countMapKeys(DataPotions.byId)))
check("content_events_count", countMapKeys(DataEvents.byId) == 49,
    "events=" .. tostring(countMapKeys(DataEvents.byId)))
check("content_achievements_count", #DataRules.achievements == (EXPECT_INEFFA and 19 or 16),
    "achievements=" .. tostring(#DataRules.achievements))
check("content_statuses_count", #DataRules.statuses == (EXPECT_INEFFA and 84 or 69),
    "statuses=" .. tostring(#DataRules.statuses))

check("art_lumine_battle_96", DataArt.lumine.battle133.count == 96, "got " .. tostring(DataArt.lumine.battle133.count))
check("art_lumine_slot_457", DataArt.lumine.slot.count == 457, "got " .. tostring(DataArt.lumine.slot.count))
check("art_chapter_scene_capacity", #DataArt.chapterBattleScene.acts == 3 and DataArt.chapterBattleScene.slotCount <= 250, "got " .. tostring(DataArt.chapterBattleScene.slotCount))
check("art_title_bg_1039", DataArt.titleArt.background.count == 1039, "got " .. tostring(DataArt.titleArt.background.count))
check("art_title_logo_657", DataArt.titleArt.logo.count == 657, "got " .. tostring(DataArt.titleArt.logo.count))
check("art_monsters_60_max_115", DataArt.summary.monsterCount == 60 and DataArt.summary.monsterMaxPrimitives == 115,
    "count=" .. tostring(DataArt.summary.monsterCount) .. " max=" .. tostring(DataArt.summary.monsterMaxPrimitives))
check("art_traveler_cards_75", DataArt.cardIcons.traveler.cardCount == 75, "got " .. tostring(DataArt.cardIcons.traveler.cardCount))
if EXPECT_INEFFA then
    check("art_ineffa_battle_96", DataArt.ineffa and DataArt.ineffa.battle133.count == 96, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.battle133.count))
    check("art_ineffa_select_1121", DataArt.ineffa and DataArt.ineffa.selection.count == 1121, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.selection.count))
    check("art_ineffa_slot_84", DataArt.ineffa and DataArt.ineffa.slot.count == 84, "got " .. tostring(DataArt.ineffa and DataArt.ineffa.slot.count))
    check("art_defect_cards_75", DataArt.cardIcons.defect and DataArt.cardIcons.defect.cardCount == 75, "got " .. tostring(DataArt.cardIcons.defect and DataArt.cardIcons.defect.cardCount))
else
    check("art_ineffa_excluded", DataArt.ineffa == nil and DataArt.cardIcons.defect == nil, "ineffa art must be excluded in default build")
end

local host = MockHost.new({ uiSpec = UiSpec })
host:installRequireHook()

-- =========================================================================
-- 1. Cold Boot -> Title Screen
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
-- Eight additional definitions comprise the card ash root, four puffs and three pieces of grit.
check("title_templates_T", host.T == (EXPECT_INEFFA and 1044 or 1037), "T=" .. tostring(host.T))
check("title_D_eq_S_plus_T", host.D == host.S + host.T, "D=" .. tostring(host.D))
check("title_bg_mounted_1039", rm:getSlot("TitleBackground") and rm:getSlot("TitleBackground").primitiveCount == 1039, "TitleBackground prims")
check("title_logo_mounted_657", rm:getSlot("TitleLogo") and rm:getSlot("TitleLogo").primitiveCount == 657, "TitleLogo prims")
check("title_bgm_map_10040", host.currentBgm == 10040, "bgm=" .. tostring(host.currentBgm))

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
    rooms = {},
    overlays = {},
    actsAndBgm = {},
    lifecycle = {},
}

-- =========================================================================
-- 2. CharSelect (Lumine & Ineffa 1,121-fg + Deferred-Destroy Unload Proof)
-- =========================================================================
local tCs = nowMs()
host:setPhaseLabel("char_select_geo")
assert(ctrl:dispatch("openCharSelect", {}))
local csGeoRow = host:mark("char_select_geo")
check("char_select_title_unloaded", rm:owned("TitleBackground") == 0 and rm:owned("TitleLogo") == 0 and rm:owned("PageMenu") == 0,
    "Title art must be destroyed on leaving PageMenu")
check("char_select_lumine_half_body", rm:getSlot("CharSelectPortrait") and rm:getSlot("CharSelectPortrait").primitiveCount == DataArt.lumine.selection.count,
    "Lumine selection must reuse the native full-body art")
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
    assert(ctrl:dispatch("selectCharacter", { characterId = "geo_traveler" }))
    check("char_select_switch_back_geo", rm:getSlot("CharSelectPortrait").primitiveCount == DataArt.lumine.selection.count, "back to framed Lumine")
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
        tier = "elite",
        act = 1,
    },
})
check("deferred_battle_enter_started", okEnter == true, tostring(errEnter))
check("deferred_blocks_battle_mount_while_char_select_alive",
    rm:hasPendingTransition() and rm:owned("char_select") > 0 and rm:owned("PageBattle") == 0,
    "char_select=" .. tostring(rm:owned("char_select")) .. " PageBattle=" .. tostring(rm:owned("PageBattle")))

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
check("deferred_elite_bgm_10071", host.currentBgm == 10071, "bgm=" .. tostring(host.currentBgm))
metrics.lifecycle.deferredCharSelectUnload = {
    confirmDestroyRetries = retriesDelta,
    ticks = ticks,
    charSelectOwnedAfter = rm:owned("char_select"),
    pageBattleOwnedAfter = rm:owned("PageBattle"),
    peak = deferRow.peak,
    live = deferRow.endingLive,
}

-- The battle and full-screen deck must never allocate their contents together.
do
    local battle, firstCard = session.battle, session.battle.hand[1]
    local battleLive = host.live
    host:mark("before_combat_deck")
    assert(ctrl:dispatch("openDeck", {}))
    local row = host:mark("combat_deck_open")
    check("combat_deck_exclusive", rm:activePage() == "PageDeck" and rm:owned("battle") == 0
        and rm:owned("PageBattle") == 0 and rm:owned("PageMap") == 0 and rm:get("OverlayDeck_card_1") ~= nil,
        "active=" .. tostring(rm:activePage()) .. " live=" .. tostring(row.endingLive))
    check("combat_deck_peak", row.peak <= math.max(battleLive, row.endingLive), "peak=" .. tostring(row.peak))
    assert(ctrl:dispatch("closeDeck", {}))
    check("combat_deck_restored", rm:activePage() == "PageBattle" and rm:owned("PageDeck") == 0
        and rm:owned("OverlayDeck") == 0 and session.battle == battle and battle.hand[1] == firstCard
        and ctrl.viewBattle.input.open, "battle hand and input restored")
    assert(ctrl:dispatch("openRelics", {}))
    check("combat_relics_exclusive", rm:activePage() == "PageRelics" and rm:owned("battle") == 0
        and rm:owned("PageBattle") == 0 and rm:owned("PageMap") == 0, "battle art retired")
    assert(ctrl:dispatch("closeRelics", {}))
    check("combat_relics_restored", rm:activePage() == "PageBattle" and rm:owned("PageRelics") == 0
        and rm:owned("OverlayRelics") == 0 and session.battle == battle and battle.hand[1] == firstCard
        and ctrl.viewBattle.input.open, "battle hand and input restored after viewing relics")
end

-- =========================================================================
-- 3. High-Pressure 10-Card 3-Enemy Combat (Tiers A/B/C, Live A->B->C->A,
--    Alloc-Fail Rollback)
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
    check("hp_10_cards_" .. label, #session.battle.hand == 10, "hand=" .. tostring(#session.battle.hand))
    check("hp_3_enemies_" .. label, #session.battle.enemies == 3, "enemies=" .. tostring(#session.battle.enemies))
    check("hp_scene_complete_" .. label, rm:getSlot("BattleChapterScene").primitiveCount == #DataArt.chapterBattleScene.acts[actNum or 1], "all visible scene facets")
    local expectedHeroPrims = 96
    check("hp_hero_prims_" .. label, rm:getSlot("BattleHeroPortrait").primitiveCount == expectedHeroPrims,
        "heroPrims=" .. tostring(rm:getSlot("BattleHeroPortrait").primitiveCount))

    session:pushVfxCue("impact", "enemy_1", 12, 0.25)
    session:pushVfxCue("aoe", "enemy_2", 8, 0.25)
    session:pushVfxCue("shard", "hero", 5, 0.25)
    session:pushVfxCue("number", "enemy_1", 12, 0.25)
    ctrl:sync()
    local tierAWithVfxLive = host.live
    for _ = 1, 10 do Entry.update(0.05) end
    check("hp_vfx_zero_at_rest_" .. label, rm:owned("vfx") == 0, "vfx=" .. tostring(rm:owned("vfx")))
    local rowA = host:mark("hp_" .. label .. "_tierA")
    local liveA = rowA.endingLive
    local peakA = math.max(rowA.peak, tierAWithVfxLive)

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

-- A crowded native status strip must remain inspectable after pages shrink or change.
do
    assert(ctrl:dispatch("returnToMenu", {}))
    assert(ctrl:dispatch("startRun", { characterId = "geo_traveler", seed = "42" }))
    local ids = {"strength", "dexterity", "metallicize", "plated_armor", "rage", "dark_embrace",
        "fire_breathing", "feel_no_pain", "barricade", "corruption", "juggernaut", "evolve",
        "combust", "rupture", "brutality", "demon_form", "berserk"}
    local statuses = {}
    for i, id in ipairs(ids) do statuses[id] = i end
    assert(ctrl:dispatch("startBattle", { enemies = {"jaw_worm"}, playerStatuses = statuses }))
    local actor, battle = require("domain.actor"), session.battle
    local ui = ctrl.viewBattle
    local function sync()
        session:markDirty(session.DIRTY.HUD)
        ctrl:sync()
    end
    local function pagerClick()
        local pager = assert(rm:get("hero_power_pager"))
        assert(pager:GetChild("hit").listeners.click)({touchId = 7})
    end
    local all = ui.input.vm.hero.statuses
    local seen = 0
    for page = 1, math.ceil(#all / 7) do
        local pager = rm:get("hero_power_pager")
        assert(pager:GetChild("label").text == page .. "/" .. math.ceil(#all/7) .. " ›")
        for i = 1, math.min(7, #all - seen) do
            local status = all[seen + 1]
            local icons = DataRules.theme.icon.status
            local glyph = rm:get("hero_power_" .. i)
            assert(glyph.imageId == (icons[status.id] or DataRules.theme.icon.info))
            assert(rm:get("hero_power_" .. i .. "_stack").text == tostring(status.stacks))
            seen = seen + 1
        end
        pagerClick()
    end
    check("crowded_status_all_pages", seen == #all and ui._statusPages.hero.page == 1,
        "visible statuses visited=" .. seen)
    pagerClick()
    pagerClick()
    for i = 11, #all do actor.removeStatus(battle, battle.player, all[i].id) end
    sync()
    check("crowded_status_page_clamped", ui._statusPages.hero.page == 2, "remaining pages=2")
    host:injectDestroyDeferral(1)
    for i = 9, 10 do actor.removeStatus(battle, battle.player, all[i].id) end
    sync()
    check("short_status_strip", not rm:get("hero_power_pager") and rm:get("hero_power_8") ~= nil,
        "eight visible without a page control")
    actor.applyStatus(battle, battle.player, all[9].id, 1, battle.player)
    sync()
    for _ = 1, 12 do Entry.update(0.05) end
    check("crowded_status_retry_recovers", rm:get("hero_power_pager") ~= nil, "pager remounted")
    assert(ctrl:dispatch("returnToMenu", {}))
    check("crowded_status_teardown", rm:owned("hero_powers") == 0, "actor strip released")
end

-- =========================================================================
-- 4. Act 1 Map + Paired `combat-turn` & `idle-300` Benchmarks
-- =========================================================================
assert(ctrl:dispatch("returnToMenu", {}))
assert(ctrl:dispatch("setQualityTier", { tier = "A" }))
host:mark("pre_act1_map")
host:setPhaseLabel("page_map_act1")
local activeCharId = EXPECT_INEFFA and "ineffa" or "geo_traveler"
assert(ctrl:dispatch("startRun", {
    characterId = activeCharId,
    seed = "1",
    ascension = 0,
    potions = { "fire_potion", "block_potion" },
}))
local mapRow = host:mark("page_map_act1")
check("act1_map_mounted", rm:activePage() == "PageMap" and rm:owned("PageMap") > 0 and session.run.act == 1,
    "page=" .. tostring(rm:activePage()) .. " act=" .. tostring(session.run.act))
check("act1_map_bgm_10040", host.currentBgm == 10040, "bgm=" .. tostring(host.currentBgm))

-- Exercise map scroll and node selection
local okScrollUp = ctrl:dispatch("scrollMap", { delta = 120 })
check("act1_map_scroll_up", okScrollUp == true and session.mapScroll == 120, "scroll=" .. tostring(session.mapScroll))
local okScrollReset = ctrl:dispatch("scrollMap", { value = 0 })
check("act1_map_scroll_reset", okScrollReset == true and session.mapScroll == 0, "scroll=" .. tostring(session.mapScroll))
local availAct1 = session.run:availableNodes()
check("act1_map_has_reachable_nodes", #availAct1 > 0, "avail=" .. tostring(#availAct1))
local okPickNode = ctrl:dispatch("chooseMapNode", { nodeId = availAct1[1].id, autoEnter = false })
check("act1_map_choose_node", okPickNode == true and session.run.floor == availAct1[1].floor,
    "floor=" .. tostring(session.run.floor))
host:mark("act1_map_interaction")

metrics.pages.mapAct1 = {
    live = mapRow.endingLive,
    peak = mapRow.peak,
    nativeCalls = mapRow.nativeCalls,
    propertyWrites = mapRow.propertyWrites,
    requireCalls = mapRow.requireCalls,
}

-- Start standard battle for paired combat-turn & idle-300 benchmarks
assert(ctrl:dispatch("startBattle", {
    encounterId = "elite_sentries",
    tier = "elite",
    act = 1,
    potions = { "fire_potion", "block_potion", "energy_potion" },
}))
-- Exercise the registered cursor listeners before timing the normal play command.
do
    local input = ctrl.viewBattle.input
    local attackIndex
    for i, item in ipairs(input.vm.hand) do
        if item.playable and item.targetMode == "single" and item.targetPreview[1] then attackIndex = i; break end
    end
    local e = assert(ctrl.viewBattle._handSlots[attackIndex], "targeted card in benchmark fixture")
    local listeners = e.hit.listeners
    local function pointer(x, y, touch)
        return { touchId = touch or 2, GetUIPos = function() return x + host.width/2, y + host.height/2 end }
    end
    local initial = #session.battle.hand
    local first = rm:get("MonsterSlot_" .. tostring(input.vm.enemies[1].uid))
    local held, target = pointer(e.x, -290), pointer(240 + first.anchoredPositionX, -48 + first.anchoredPositionY)
    listeners.down(held)
    Entry.update(0.34)
    check("hand_long_press_inspects", input.focused == e and input.press.held == true)
    listeners.up(held)
    listeners.click(held)
    check("hand_inspect_release", #session.battle.hand == initial and not input.focused)
    listeners.down(held)
    listeners.drag(target)
    check("hand_target_preview", input.press.target == 1 and input.marks.corner4 and input.marks.damage ~= nil)
    listeners.up(pointer(50, -48, 9))
    check("hand_foreign_touch_ignored", input.pressDragging)
    listeners.drag(held)
    listeners.up(held)
    listeners.click(held)
    check("hand_drag_cancel", #session.battle.hand == initial and rm:owned("hand_gesture") == 0)
end
for _ = 1, 10 do Entry.update(0.05) end
local battleStartRow = host:mark("battle_start_paired")
metrics.pages.battleStandard = {
    live = battleStartRow.endingLive,
    peak = battleStartRow.peak,
    nativeCalls = battleStartRow.nativeCalls,
    propertyWrites = battleStartRow.propertyWrites,
    requireCalls = battleStartRow.requireCalls,
}

-- Paired `combat-turn`
local prevTurn = session.battle.turn
local enemy1HpBefore = session.battle.enemies[1].hp
local outgoing = ctrl.viewBattle._handSlots[1]
local originalFace, originalArt = rm:get(outgoing.id), rm:get(outgoing.artId)
local tTurn = nowMs()
local okPlay, errPlay = ctrl:dispatch("playCard", { handIndex = 1, targetIndex = 1 })
check("bench_playCard_ok", okPlay == true, tostring(errPlay))
check("flight_reuses_face_and_art", rm:get("card_flight_1_face") == originalFace
    and rm:get("card_flight_1_art") == originalArt, "exact CP1 frame and illustration handoff")
check("flight_old_input_disabled", outgoing.handIndex == nil and not rm:get(outgoing.id),
    "departed hand entry cannot dispatch a second play")
local lane = rm.cardFlight.lanes[1]
check("flight_trail_bounded", #lane.trail == 6 and rm:get("card_flight_1_trail7") == nil)
check("flight_back_three_layers", #lane.back == 3 and rm:get("card_flight_1_back4") == nil)
check("flight_foot_complete", rm:get("card_flight_1_foot") ~= nil)
check("flight_discard_ownership_exact", rm:owned("card_flight_1") == 2 + 1 + #lane.back + #lane.trail,
    "one original face and art, one restored foot, three reverse materials, six trail segments")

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
}

-- Paired `idle-300`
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
-- 5. Full Room Product Flow:
--    Combat Rewards -> Shop -> Campfire (Rest & Smith) -> Event -> Treasure
-- =========================================================================

-- 5a. Combat Rewards (gold, relic, potion, card, leave)
host:setPhaseLabel("room_rewards")
local goldBeforeRewards = session.run.gold
local relicsBeforeRewards = #session.run.relics
local deckBeforeRewards = #session.run.deck
-- Slot 1 was consumed during combat-turn so there is an empty potion slot for claimRewardPotion.
local okRew, errRew = ctrl:dispatch("openRewards", {
    tier = "elite",
    gold = 500,
    includePotion = true,
})
check("room_rewards_opened", okRew == true and rm:activePage() == "PageNode" and rm:owned("PageBattle") == 0,
    "ok=" .. tostring(okRew) .. " err=" .. tostring(errRew) .. " page=" .. tostring(rm:activePage()))
local okGold, errGold = ctrl:dispatch("claimRewardGold", {})
check("room_rewards_claim_gold", okGold == true and session.run.gold > goldBeforeRewards,
    "err=" .. tostring(errGold) .. " gold=" .. tostring(session.run.gold))
local okRel, errRel = ctrl:dispatch("claimRewardRelic", { idx = 1 })
check("room_rewards_claim_relic", okRel == true and #session.run.relics > relicsBeforeRewards,
    "err=" .. tostring(errRel) .. " relics=" .. tostring(#session.run.relics))
local okPotRew, errPotRew = ctrl:dispatch("claimRewardPotion", { idx = 1 })
check("room_rewards_claim_potion", okPotRew == true, "err=" .. tostring(errPotRew))
local shownPotion = require("app.vm_node").build(session).room.detail.potions[1]
check("room_rewards_potion_id_and_claim_state", shownPotion.id == session.run.potions[1]
    and shownPotion.claimed and DataPotions.byId[shownPotion.id].name == shownPotion.name, shownPotion.name)
local okCardRew, errCardRew = ctrl:dispatch("claimRewardCard", { idx = 1 })
check("room_rewards_claim_card", okCardRew == true and #session.run.deck == deckBeforeRewards + 1,
    "err=" .. tostring(errCardRew) .. " deck=" .. tostring(#session.run.deck))
local okLeaveRew = ctrl:dispatch("skipRewards", {})
check("room_rewards_leave_clean", okLeaveRew == true and rm:activePage() == "PageMap" and rm:owned("PageNode") == 0,
    "page=" .. tostring(rm:activePage()) .. " PageNode=" .. tostring(rm:owned("PageNode")))
local rewardsRow = host:mark("room_rewards")
metrics.rooms.rewards = {
    live = rewardsRow.endingLive,
    peak = rewardsRow.peak,
    nativeCalls = rewardsRow.nativeCalls,
    goldAfter = session.run.gold,
    relicsAfter = #session.run.relics,
    deckAfter = #session.run.deck,
}

-- 5b. Shop (buy card, buy relic, buy potion, purge card, leave)
host:setPhaseLabel("room_shop")
-- Free potion slot 1 so buyShopPotion always succeeds
assert(ctrl:dispatch("discardPotion", { slotIndex = 1 }))
local okShop, errShop = ctrl:dispatch("enterRoom", { kind = "shop" })
check("room_shop_opened", okShop == true and rm:activePage() == "PageNode" and session.node.kind == "shop",
    "err=" .. tostring(errShop))
local deckBeforeShop = #session.run.deck
local goldBeforeShop = session.run.gold
local okBuyCard, errBuyCard = ctrl:dispatch("buyShopCard", { idx = 1 })
check("room_shop_buy_card", okBuyCard == true and #session.run.deck == deckBeforeShop + 1 and session.run.gold < goldBeforeShop,
    "err=" .. tostring(errBuyCard))
local relicsBeforeShop = #session.run.relics
local okBuyRelic, errBuyRelic = ctrl:dispatch("buyShopRelic", { idx = 1 })
check("room_shop_buy_relic", okBuyRelic == true and #session.run.relics == relicsBeforeShop + 1,
    "err=" .. tostring(errBuyRelic))
local okBuyPot, errBuyPot = ctrl:dispatch("buyShopPotion", { idx = 1 })
check("room_shop_buy_potion", okBuyPot == true, "err=" .. tostring(errBuyPot))
local deckBeforePurge = #session.run.deck
local okPurge, errPurge = ctrl:dispatch("removeShopCard", { cardIdx = 1 })
check("room_shop_purge_card", okPurge == true and #session.run.deck == deckBeforePurge - 1,
    "err=" .. tostring(errPurge))
local okLeaveShop = ctrl:dispatch("leaveShop", {})
check("room_shop_leave_clean", okLeaveShop == true and rm:activePage() == "PageMap" and rm:owned("PageNode") == 0,
    "page=" .. tostring(rm:activePage()))
local shopRow = host:mark("room_shop")
metrics.rooms.shop = {
    live = shopRow.endingLive,
    peak = shopRow.peak,
    nativeCalls = shopRow.nativeCalls,
    goldAfter = session.run.gold,
    relicsAfter = #session.run.relics,
    deckAfter = #session.run.deck,
}

-- 5c. Campfire: Rest AND Smith (two camp visits verifying both options!)
host:setPhaseLabel("room_camp_rest_smith")
-- Ensure hero is below maxHp so Rest visibly heals
if session.run.hp >= session.run.maxHp then
    session.run.hp = math.max(1, session.run.maxHp - 20)
end
local hpBeforeRest = session.run.hp
local okCamp1, errCamp1 = ctrl:dispatch("enterRoom", { kind = "camp" })
check("room_camp_rest_opened", okCamp1 == true and rm:activePage() == "PageNode" and session.node.kind == "camp",
    "err=" .. tostring(errCamp1))
local okRest, errRest = ctrl:dispatch("campRest", {})
check("room_camp_rest_healed", okRest == true and session.run.hp > hpBeforeRest and session.node.acted == true,
    "err=" .. tostring(errRest) .. " before=" .. tostring(hpBeforeRest) .. " after=" .. tostring(session.run.hp))
assert(ctrl:dispatch("leaveCamp", {}))
check("room_camp_rest_leave_clean", rm:activePage() == "PageMap" and rm:owned("PageNode") == 0, "left rest camp")

local okCamp2, errCamp2 = ctrl:dispatch("enterRoom", { kind = "camp" })
check("room_camp_smith_opened", okCamp2 == true and rm:activePage() == "PageNode" and session.node.kind == "camp",
    "err=" .. tostring(errCamp2))
local smithTargetIdx = 1
for i, c in ipairs(session.run.deck) do
    if not c.upgraded then
        smithTargetIdx = i
        break
    end
end
local okSmith, errSmith = ctrl:dispatch("campSmith", { cardIdx = smithTargetIdx })
check("room_camp_smith_upgraded", okSmith == true and session.run.deck[smithTargetIdx].upgraded == true and session.node.acted == true,
    "err=" .. tostring(errSmith))
assert(ctrl:dispatch("leaveCamp", {}))
check("room_camp_smith_leave_clean", rm:activePage() == "PageMap" and rm:owned("PageNode") == 0, "left smith camp")
local campRow = host:mark("room_camp_rest_smith")
metrics.rooms.camp = {
    live = campRow.endingLive,
    peak = campRow.peak,
    nativeCalls = campRow.nativeCalls,
    hpBeforeRest = hpBeforeRest,
    hpAfterRest = session.run.hp,
    smithedCardId = session.run.deck[smithTargetIdx].cardId,
}

-- 5d. Event Room
host:setPhaseLabel("room_event")
local okEv, errEv = ctrl:dispatch("enterRoom", { kind = "event", eventId = "golden_shrine" })
check("room_event_opened", okEv == true and rm:activePage() == "PageNode" and session.node.kind == "event",
    "err=" .. tostring(errEv))
local okEvOpt, errEvOpt = ctrl:dispatch("chooseEventOption", { optIdx = 1 })
check("room_event_resolved", okEvOpt == true and session.node.resolved == true,
    "err=" .. tostring(errEvOpt))
assert(ctrl:dispatch("leaveEvent", {}))
check("room_event_leave_clean", rm:activePage() == "PageMap" and rm:owned("PageNode") == 0, "left event")
local eventRow = host:mark("room_event")
metrics.rooms.event = {
    live = eventRow.endingLive,
    peak = eventRow.peak,
    nativeCalls = eventRow.nativeCalls,
}

-- 5e. Treasure Chest Room
host:setPhaseLabel("room_treasure")
local relicsBeforeChest = #session.run.relics
local okTr, errTr = ctrl:dispatch("enterRoom", { kind = "treasure" })
check("room_treasure_opened", okTr == true and rm:activePage() == "PageNode" and session.node.kind == "treasure",
    "err=" .. tostring(errTr))
local okChest, errChest = ctrl:dispatch("openChest", {})
check("room_treasure_chest_opened", okChest == true and session.node.opened == true and #session.run.relics > relicsBeforeChest,
    "err=" .. tostring(errChest) .. " relics=" .. tostring(#session.run.relics))
assert(ctrl:dispatch("leaveChest", {}))
check("room_treasure_leave_clean", rm:activePage() == "PageMap" and rm:owned("PageNode") == 0, "left treasure")
local treasureRow = host:mark("room_treasure")
metrics.rooms.treasure = {
    live = treasureRow.endingLive,
    peak = treasureRow.peak,
    nativeCalls = treasureRow.nativeCalls,
    relicsAfter = #session.run.relics,
}

-- =========================================================================
-- 6. Deck Browser Overlay (Sort / Filter / Upgrade Preview / Pagination /
--    Zero Retention) & Relic Gallery Overlay (Select / Zero Retention)
-- =========================================================================
host:setPhaseLabel("overlay_deck_browser")
local preDeckLive = host.live
assert(ctrl:dispatch("openDeck", {}))
local deckOpenLive = host.live
check("deck_opened", rm:owned("OverlayDeck") > 0 and deckOpenLive > preDeckLive, "deckOpenLive=" .. tostring(deckOpenLive))
check("deck_sort_cost", select(1, ctrl:dispatch("setDeckSort", { mode = "cost" })) == true and session.deckBrowser.sortMode == "cost", "sort cost")
check("deck_sort_type", select(1, ctrl:dispatch("setDeckSort", { mode = "type" })) == true and session.deckBrowser.sortMode == "type", "sort type")
check("deck_sort_name", select(1, ctrl:dispatch("setDeckSort", { mode = "name" })) == true and session.deckBrowser.sortMode == "name", "sort name")
check("deck_filter_attack", select(1, ctrl:dispatch("setDeckSort", { filter = "attack" })) == true and session.deckBrowser.filter == "attack", "filter attack")
check("deck_filter_upgraded", select(1, ctrl:dispatch("setDeckSort", { filter = "upgraded" })) == true and session.deckBrowser.filter == "upgraded", "filter upgraded")
check("deck_upgrade_preview_on", select(1, ctrl:dispatch("setDeckSort", { filter = "all", upgradePreview = true })) == true and session.deckBrowser.upgradePreview == true, "upgrade preview on")
if #session.run.deck > 10 then
    check("deck_page_next", select(1, ctrl:dispatch("setDeckPage", { delta = 1 })) == true and session.deckBrowser.page == 2, "page 2")
    check("deck_page_prev", select(1, ctrl:dispatch("setDeckPage", { page = 1 })) == true and session.deckBrowser.page == 1, "page 1")
end
assert(ctrl:dispatch("closeDeck", {}))
check("deck_close_zero_retention", rm:owned("OverlayDeck") == 0 and host.live == preDeckLive,
    "live=" .. tostring(host.live) .. " expected=" .. tostring(preDeckLive))
local deckRow = host:mark("overlay_deck_browser")
metrics.overlays.deckBrowser = {
    preLive = preDeckLive,
    openLive = deckOpenLive,
    deltaControls = deckOpenLive - preDeckLive,
    postCloseLive = host.live,
    peak = deckRow.peak,
}

host:setPhaseLabel("overlay_relic_gallery")
local preRelicsLive = host.live
assert(ctrl:dispatch("openRelics", {}))
local relicsOpenLive = host.live
check("relics_gallery_opened", rm:owned("OverlayRelics") > 0 and relicsOpenLive > preRelicsLive,
    "relicsOpenLive=" .. tostring(relicsOpenLive))
if #session.run.relics >= 2 then
    check("relics_gallery_select_2", select(1, ctrl:dispatch("selectRelic", { index = 2 })) == true and session.relicGallery.selectedIndex == 2,
        "selectedIndex=" .. tostring(session.relicGallery.selectedIndex))
end
assert(ctrl:dispatch("closeRelics", {}))
check("relics_gallery_zero_retention", rm:owned("OverlayRelics") == 0 and host.live == preRelicsLive,
    "live=" .. tostring(host.live) .. " expected=" .. tostring(preRelicsLive))
local relicsRow = host:mark("overlay_relic_gallery")
metrics.overlays.relicGallery = {
    preLive = preRelicsLive,
    openLive = relicsOpenLive,
    deltaControls = relicsOpenLive - preRelicsLive,
    postCloseLive = host.live,
    ownedRelics = #session.run.relics,
}

-- =========================================================================
-- 7. Pause & Settings Overlay (Tier / BGM / SFX / Mute / Zero Title Mount /
--    Zero Retention)
-- =========================================================================
host:setPhaseLabel("overlay_pause_settings")
local prePauseLive = host.live
assert(ctrl:dispatch("togglePause", { open = true }))
local pauseOpenLive = host.live
local pauseDelta = pauseOpenLive - prePauseLive
check("pause_no_title_art", rm:owned("TitleBackground") == 0 and rm:owned("TitleLogo") == 0 and rm:owned("PageMenu") == 0,
    "Pause MUST NEVER mount Title art")
check("pause_lightweight_delta", pauseDelta >= 20 and pauseDelta <= 30, "pauseDelta=" .. tostring(pauseDelta))

assert(ctrl:dispatch("openSettings", {}))
check("settings_open_zero_title_mount", session.settingsOpen == true and rm:owned("TitleBackground") == 0 and rm:owned("PageMenu") == 0,
    "Settings MUST NEVER mount Title art")
assert(ctrl:dispatch("setQualityTier", { tier = "B" }))
check("settings_tier_B", session.qualityTier == "B", "tier=" .. tostring(session.qualityTier))
assert(ctrl:dispatch("setQualityTier", { tier = "C" }))
check("settings_tier_C", session.qualityTier == "C", "tier=" .. tostring(session.qualityTier))
assert(ctrl:dispatch("setQualityTier", { tier = "A" }))
check("settings_tier_A", session.qualityTier == "A", "tier=" .. tostring(session.qualityTier))

local bgmCountBeforeVol = #host.bgmLog
assert(ctrl:dispatch("setAudioVolume", { kind = "bgm", val = 0.5 }))
check("settings_bgm_volume_50", session.audio.bgmVolume == 0.5 and #host.bgmLog > bgmCountBeforeVol,
    "bgmVol=" .. tostring(session.audio.bgmVolume))
assert(ctrl:dispatch("setAudioVolume", { kind = "sfx", val = 0.6 }))
check("settings_sfx_volume_60", session.audio.sfxVolume == 0.6, "sfxVol=" .. tostring(session.audio.sfxVolume))
assert(ctrl:dispatch("setAudioVolume", { kind = "muted", val = true }))
check("settings_mute_stops_bgm", session.audio.muted == true and host.currentBgm == nil,
    "currentBgm=" .. tostring(host.currentBgm))
assert(ctrl:dispatch("setAudioVolume", { kind = "muted", val = false }))
check("settings_unmute_resumes_bgm", session.audio.muted == false and host.currentBgm == 10040,
    "currentBgm=" .. tostring(host.currentBgm))
assert(ctrl:dispatch("setAudioVolume", { kind = "bgm", val = 1.0 }))

assert(ctrl:dispatch("closeSettings", {}))
assert(ctrl:dispatch("togglePause", { open = false }))
check("pause_settings_close_zero_retention", rm:owned("OverlayPause") == 0 and host.live == prePauseLive,
    "live=" .. tostring(host.live) .. " expected=" .. tostring(prePauseLive))
local pauseRow = host:mark("overlay_pause_settings")
metrics.overlays.pauseAndSettings = {
    preLive = prePauseLive,
    openLive = pauseOpenLive,
    deltaControls = pauseDelta,
    postCloseLive = host.live,
    peak = pauseRow.peak,
}

-- =========================================================================
-- 8. Act 1 -> Act 2 -> Act 3 Transitions & Full BGM Track Matrix
--    (Map 10040 -> Battle 10044 -> Boss 10140 -> Act 2 Map -> Act 2 Battle ->
--     Act 3 Map -> Act 3 Elite 10071 -> Run Victory ABYSS_WIN + Victory 10152)
-- =========================================================================
host:setPhaseLabel("acts_and_bgm_transitions")
local bgmObserved = {}
bgmObserved.act1Map = host.currentBgm
check("bgm_act1_map_10040", host.currentBgm == 10040, "got " .. tostring(host.currentBgm))

-- Act 1 normal combat -> battle BGM 10044 -> Rewards -> Map 10040
assert(ctrl:dispatch("startBattle", { encounterId = "jaw_solo", tier = "normal", act = 1 }))
bgmObserved.act1Battle = host.currentBgm
check("bgm_act1_battle_10044", host.currentBgm == 10044, "got " .. tostring(host.currentBgm))
assert(ctrl:dispatch("openRewards", { tier = "normal", gold = 20 }))
assert(ctrl:dispatch("skipRewards", {}))
check("bgm_act1_post_normal_map_10040", host.currentBgm == 10040, "got " .. tostring(host.currentBgm))

-- Act 1 boss combat -> boss BGM 10140
assert(ctrl:dispatch("startBattle", { encounterId = "boss_guardian", tier = "boss", act = 1 }))
bgmObserved.act1Boss = host.currentBgm
check("bgm_act1_boss_10140", host.currentBgm == 10140, "got " .. tostring(host.currentBgm))

check("guardian_forest_scene", rm:getSlot("BattleChapterScene").artKey == "chapter_scene:1", "normal chapter route")
assert(ctrl:dispatch("openRewards", { tier = "normal", gold = 0 }))
assert(ctrl:dispatch("skipRewards", {}))
assert(ctrl:dispatch("startBattle", { encounterId = "boss_hexaghost", tier = "boss", act = 1 }))
local sanctuary = rm:getSlot("BattleChapterScene")
check("hexaghost_sanctuary", sanctuary.artKey == "chapter_scene:hexaghost"
    and sanctuary.primitiveCount == #DataArt.chapterBattleScene.hexaghost, "all altar pieces mounted")
assert(ctrl:dispatch("openRewards", { tier = "normal", gold = 0 }))
assert(ctrl:dispatch("skipRewards", {}))
assert(ctrl:dispatch("startBattle", { encounterId = "jaw_solo", tier = "normal", act = 1 }))
check("forest_after_sanctuary", rm:getSlot("BattleChapterScene").artKey == "chapter_scene:1", "normal fight returns to forest")

-- Advance Act 1 -> Act 2
local okAct2, nextAct2 = ctrl:dispatch("advanceAct", {})
check("transition_act1_to_act2", okAct2 == true and nextAct2 == 2 and session.run.act == 2 and rm:activePage() == "PageMap",
    "ok=" .. tostring(okAct2) .. " act=" .. tostring(session.run.act) .. " page=" .. tostring(rm:activePage()))
bgmObserved.act2Map = host.currentBgm
check("bgm_act2_map_10040", host.currentBgm == 10040, "got " .. tostring(host.currentBgm))
local act2Row = host:mark("act2_map")

-- Act 2 battle (verifies Act 2 chapter scene 250 prims + Act 2 enemies)
assert(ctrl:dispatch("startBattle", { enemies = { "raven_adept", "red_guard" }, tier = "normal", act = 2 }))
check("act2_battle_scene_250", rm:getSlot("BattleChapterScene").primitiveCount == #DataArt.chapterBattleScene.acts[2], "act2 scene")
bgmObserved.act2Battle = host.currentBgm
check("bgm_act2_battle_10044", host.currentBgm == 10044, "got " .. tostring(host.currentBgm))

-- Advance Act 2 -> Act 3
local okAct3, nextAct3 = ctrl:dispatch("advanceAct", {})
check("transition_act2_to_act3", okAct3 == true and nextAct3 == 3 and session.run.act == 3 and rm:activePage() == "PageMap",
    "ok=" .. tostring(okAct3) .. " act=" .. tostring(session.run.act) .. " page=" .. tostring(rm:activePage()))
bgmObserved.act3Map = host.currentBgm
check("bgm_act3_map_10040", host.currentBgm == 10040, "got " .. tostring(host.currentBgm))
local act3Row = host:mark("act3_map")

-- Act 3 elite battle -> elite BGM 10071 + Act 3 chapter scene 250 prims
assert(ctrl:dispatch("startBattle", { enemies = { "darkling", "darkling" }, tier = "elite", act = 3 }))
check("act3_battle_scene_250", rm:getSlot("BattleChapterScene").primitiveCount == #DataArt.chapterBattleScene.acts[3], "act3 scene")
bgmObserved.act3Elite = host.currentBgm
check("bgm_act3_elite_10071", host.currentBgm == 10071, "got " .. tostring(host.currentBgm))

-- Advance Act 3 -> Run Victory (ABYSS_WIN + Victory BGM 10152)
local sigBeforeWin = #host.signals
local okWin = ctrl:dispatch("advanceAct", {})
check("transition_act3_victory_settles", okWin == true and session.settlementState == "settled" and session.settlementVictory == true,
    "state=" .. tostring(session.settlementState) .. " victory=" .. tostring(session.settlementVictory))
check("act3_victory_abyss_win_signal", #host.signals == sigBeforeWin + 1 and host.signals[#host.signals] == "ABYSS_WIN",
    "lastSignal=" .. tostring(host.signals[#host.signals]))
bgmObserved.victory = host.currentBgm
check("bgm_victory_10152", host.currentBgm == 10152, "got " .. tostring(host.currentBgm))
host:mark("act3_victory_settle")

metrics.actsAndBgm = {
    act2MapLive = act2Row.endingLive,
    act3MapLive = act3Row.endingLive,
    victorySignal = host.signals[#host.signals],
    bgmTracks = bgmObserved,
    totalBgmCalls = #host.bgmLog,
}

-- =========================================================================
-- 9. Conditional Save Contract (saveEnabled=false & saveEnabled=true)
-- =========================================================================

-- 9a. saveEnabled = false: immediate settle + defeat BGM 10179 + idempotent + pcall retry
assert(ctrl:dispatch("returnToMenu", {}))
assert(ctrl:dispatch("startRun", { characterId = activeCharId, seed = "77" }))
assert(ctrl:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
local signalsBefore = #host.signals
assert(ctrl:dispatch("openExit", {}))
local okExit1, errExit1 = ctrl:dispatch("confirmExit", {})
check("save_off_immediate_settle", okExit1 == true and session.settlementState == "settled",
    "ok=" .. tostring(okExit1) .. " state=" .. tostring(session.settlementState) .. " err=" .. tostring(errExit1))
check("save_off_abyss_lose_signal", #host.signals == signalsBefore + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "last=" .. tostring(host.signals[#host.signals]))
check("bgm_defeat_10179", host.currentBgm == 10179, "got " .. tostring(host.currentBgm))
metrics.actsAndBgm.bgmTracks.defeat = host.currentBgm

local okDup, statusDup = ctrl:dispatch("requestSettle", { victory = false })
check("save_off_idempotent", okDup == true and statusDup == "already_settled" and #host.signals == signalsBefore + 1,
    "status=" .. tostring(statusDup))

assert(ctrl:dispatch("returnToMenu", {}))
assert(ctrl:dispatch("startRun", { characterId = activeCharId, seed = "99" }))
assert(ctrl:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
assert(ctrl:dispatch("openExit", {}))
local sigBeforeFail = #host.signals
host:injectSettleFailure(3, "simulated_signal_rpc_error")
local okFailSettle, errFailSettle = ctrl:dispatch("confirmExit", {})
check("save_off_pcall_fail_enters_error", okFailSettle == false and session.settlementState == "error" and #host.signals == sigBeforeFail,
    "state=" .. tostring(session.settlementState) .. " err=" .. tostring(errFailSettle))
ctrl:sync()
local failedSettlement = assert(rm:get("PageSettled"))
local retryLabel = ctrl.projector:child(failedSettlement, "contentPanel/btnProceed/label")
check("save_off_retry_button_label", retryLabel.text == "重试结算", retryLabel.text)
ctrl.projector:child(failedSettlement, "contentPanel/btnProceed/hit").listeners.click({})
check("save_off_retry_settles", session.settlementState == "settled" and #host.signals == sigBeforeFail + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "state=" .. tostring(session.settlementState))
host:mark("save_off_voluntary_exit_and_retry")
metrics.lifecycle.saveOffExit = {
    immediateSignal = "ABYSS_LOSE",
    idempotentStatus = statusDup,
    pcallFailureError = errFailSettle,
    retryRecoveredState = session.settlementState,
}

-- 9b. saveEnabled = true: async ack + failure + timeout recovery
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
assert(ctrlSave:dispatch("startRun", { characterId = activeCharId, seed = "7" }))
assert(ctrlSave:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
local sigBeforeSave = #host.signals

assert(ctrlSave:dispatch("openExit", {}))
local okSaveStart, statusSaveStart = ctrlSave:dispatch("confirmExit", {})
check("save_on_waits_for_ack", okSaveStart == true and statusSaveStart == "saving" and sessSave.settlementState == "saving" and #host.signals == sigBeforeSave,
    "state=" .. tostring(sessSave.settlementState))
saveAdapter:resolve(true, nil)
ctrlSave:sync()
check("save_on_ack_triggers_settle", sessSave.settlementState == "settled" and #host.signals == sigBeforeSave + 1 and host.signals[#host.signals] == "ABYSS_LOSE",
    "state=" .. tostring(sessSave.settlementState))

local bgmSignalSet = {}
for i = 1, #host.bgmSignals do
    bgmSignalSet[host.bgmSignals[i]] = true
end
check("bgm_server_signals_emitted",
    bgmSignalSet.ABYSS_BGM_MAP and bgmSignalSet.ABYSS_BGM_BATTLE and bgmSignalSet.ABYSS_BGM_ELITE
        and bgmSignalSet.ABYSS_BGM_BOSS and bgmSignalSet.ABYSS_BGM_VICTORY
        and bgmSignalSet.ABYSS_BGM_DEFEAT and bgmSignalSet.ABYSS_BGM_STOP,
    "bgmSignals=" .. tostring(#host.bgmSignals))

assert(ctrlSave:dispatch("returnToMenu", {}))
assert(ctrlSave:dispatch("startRun", { characterId = activeCharId, seed = "8" }))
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
local okCancel = ctrlSave:dispatch("cancelSettlement", {})
check("save_on_failure_cancel_recovers", okCancel == true and sessSave.settlementState == "idle",
    "state=" .. tostring(sessSave.settlementState))

saveAdapter.mode = "hang"
local sigBeforeTimeout = #host.signals
assert(ctrlSave:dispatch("openExit", {}))
local okHang, statusHang = ctrlSave:dispatch("confirmExit", {})
check("save_on_hang_enters_saving", okHang == true and statusHang == "saving" and sessSave.settlementState == "saving",
    "state=" .. tostring(sessSave.settlementState))
local expiredAck = assert(saveAdapter.pendingAck)
for _ = 1, 5 do
    Entry.update(0.5)
end
check("save_on_timeout_enters_error", sessSave.settlementState == "error" and sessSave.settlementError == "save_timeout" and #host.signals == sigBeforeTimeout,
    "state=" .. tostring(sessSave.settlementState) .. " err=" .. tostring(sessSave.settlementError))
saveAdapter.mode = "async_manual"
local timedOutPage = assert(Entry.getResourceMgr():get("PageSettled"))
local retryClick = ctrlSave.projector:child(timedOutPage, "contentPanel/btnProceed/hit").listeners.click
local saveCount = #saveAdapter.saves
retryClick({})
retryClick({})
check("save_on_retry_click_once", sessSave.settlementState == "saving" and #saveAdapter.saves == saveCount + 1,
    "state=" .. tostring(sessSave.settlementState))
expiredAck(true, nil)
check("save_on_expired_ack_ignored_during_retry", sessSave.settlementState == "saving" and #host.signals == sigBeforeTimeout,
    "state=" .. tostring(sessSave.settlementState))
local retryAck = assert(saveAdapter.pendingAck)
host:injectSettleFailure(3, "native_settlement_failed_after_save")
saveAdapter:resolve(true, nil)
retryAck(true, nil)
ctrlSave:sync()
check("save_on_ack_consumed_despite_native_error", sessSave.settlementState == "error"
    and #host.signals == sigBeforeTimeout, "state=" .. tostring(sessSave.settlementState))
retryClick({})
check("save_on_native_retry_does_not_write_again", #saveAdapter.saves == saveCount + 1,
    "saves=" .. tostring(#saveAdapter.saves))
check("save_on_timeout_retry_settles", sessSave.settlementState == "settled" and #host.signals == sigBeforeTimeout + 1,
    "state=" .. tostring(sessSave.settlementState))
host:mark("save_on_ack_fail_timeout")
metrics.lifecycle.saveOnContract = {
    asyncAckSettled = true,
    failureError = "disk_quota_exceeded",
    timeoutError = "save_timeout",
    retryAfterTimeoutSettled = true,
}

-- =========================================================================
-- 10. Re-enter New Run & Full OnDestroy() Teardown
-- =========================================================================
assert(ctrlSave:dispatch("returnToMenu", {}))
local rm2 = Entry.getResourceMgr()
check("reenter_menu_clean", rm2:activePage() == "PageMenu" and rm2:owned("battle") == 0 and rm2:owned("char_select") == 0 and rm2:owned("PageNode") == 0,
    "activePage=" .. tostring(rm2:activePage()))
assert(ctrlSave:dispatch("startRun", { characterId = activeCharId, seed = "123" }))
assert(ctrlSave:dispatch("startBattle", { encounterId = "jaw_solo", act = 1 }))
check("reenter_new_run_battle_live", host.live > host.S, "live=" .. tostring(host.live))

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

-- Narrow terminal-room regression fixture. It does not stand in for a played campaign.
do
    local probeHost = MockHost.new()
    local controller, state = Entry.start({ env = probeHost.env })
    local resources = Entry.getResourceMgr()
    assert(controller:dispatch("startRun", { seed = "1" }))
    assert(controller:dispatch("advanceAct", {}))
    assert(controller:dispatch("advanceAct", {}))
    local map = state.run.map
    local boss, beforeBoss
    for _, node in ipairs(map.nodes) do
        if node.type == "boss" then boss = node end
        if node.floor == 49 then beforeBoss = node end
    end
    assert(beforeBoss and boss and boss.floor == 50)
    map.floor, map.currentNodeId, state.run.floor = 49, beforeBoss.id, 49
    assert(controller:dispatch("chooseMapNode", { nodeId = boss.id }))
    for _, enemy in ipairs(state.battle.enemies) do enemy.hp = 0 end
    state:markDirty(state.DIRTY.HUD)
    controller:sync()
    local finish = controller.projector:child(resources:get("PageBattle"), "endTurnBtn/hit")
    finish.listeners.click({})
    for _ = 1, 8 do Entry.update(0.1) end
    check("floor50_boss_reaches_normal_rewards", state.node.kind == "reward" and state.run.floor == 50
        and state.run.stats.bossesKilled == 1 and state.run.result == nil and #probeHost.signals == 0,
        "floor=" .. tostring(state.run.floor))
    assert(controller:dispatch("skipRewards", {}))
    assert(controller:dispatch("chooseMapNode", { nodeId = boss.nextIds[1], eventId = "golden_shrine" }))
    assert(controller:dispatch("chooseEventOption", { choiceId = "leave" }))
    local proceed = controller.projector:child(resources:get("PageNode"), "contentPanel/btnProceed/hit")
    proceed.listeners.click({})
    for _ = 1, 8 do Entry.update(0.1) end
    check("floor51_event_proceeds_to_victory", state.run.floor == 51 and state.run.result.outcome == "victory"
        and state.settlementState == "settled" and #probeHost.signals == 1 and probeHost.signals[1] == "ABYSS_WIN",
        "floor=" .. tostring(state.run.floor))
    assert(controller:dispatch("returnToMenu", {}))
    assert(controller:dispatch("startRun", { potions = { "smoke_bomb", "regen_potion" } }))
    assert(controller:dispatch("startBattle", { encounterId = "jaw_solo" }))
    local battle = resources:get("PageBattle")
    controller.projector:child(battle, "topBar/potionSlot2/hit").listeners.click({})
    check("potion_click_opens_details_without_consuming", state.battle.potions[2] == "regen_potion" and resources:get("BattleDetail") ~= nil, "Regen Potion")
    controller.projector:child(resources:get("BattleDetail"), "btnUse/hit").listeners.click({})
    check("potion_use_consumes_authoritative_slot", not state.battle.potions[2] and not state.run.potions[2]
        and state.battle.player.statuses.regen > 0, "Regen Potion")
    controller.projector:child(battle, "topBar/potionSlot1/hit").listeners.click({})
    controller.projector:child(resources:get("BattleDetail"), "btnUse/hit").listeners.click({})
    check("smoke_bomb_yields_escaped_combat", state.battle:outcome() == "escaped" and not state.run.potions[1], "Smoke Bomb")
    controller.projector:child(battle, "endTurnBtn/hit").listeners.click({})
    for _ = 1, 8 do Entry.update(0.1) end
    check("escaped_battle_returns_to_map_without_rewards", state.screen == "map" and not state.battle and not state.node
        and resources:activePage() == "PageMap" and #probeHost.signals == 1, "Smoke Bomb")
    for _, floor in ipairs({17, 34}) do
        local chapterBoss
        for _, node in ipairs(state.run.map.nodes) do
            if node.type == "boss" then chapterBoss = node end
        end
        assert(chapterBoss and chapterBoss.floor == floor - 1)
        state.run.map.floor, state.run.map.currentNodeId, state.run.floor = floor - 1, chapterBoss.id, floor - 1
        assert(controller:dispatch("chooseMapNode", { nodeId = chapterBoss.nextIds[1] }))
        local chest = state.node
        assert(chest.roomKind == "boss_treasure" and not controller:dispatch("claimBossTreasure", { idx = 1 }))
        assert(controller:dispatch("openChest", {}))
        local relicCount = #state.run.relics
        if floor == 17 then
            local selected
            for index, item in ipairs(chest.reward.items) do
                if item.available then selected = index; break end
            end
            assert(selected and controller:dispatch("claimBossTreasure", { idx = selected }))
            assert(state.run:hasRelic(chest.chosenRelic) and not controller:dispatch("claimBossTreasure", { idx = selected }))
        end
        assert(controller:dispatch("leaveChest", {}))
        check("boss_chest_transaction_floor_" .. floor, chest.complete and state.screen == "map"
            and (floor == 17 or #state.run.relics == relicCount), "single claim or explicit skip")
        assert(controller:dispatch("advanceAct", {}))
    end
    assert(controller:dispatch("enterRoom", { kind = "event", eventId = "colosseum" }))
    assert(controller:dispatch("chooseEventOption", { choiceId = "fight" }))
    check("event_uses_configured_encounter", state.battle and #state.battle.enemies == 3 and state.run.encounterId == "slavers", "Colosseum")
    for _, enemy in ipairs(state.battle.enemies) do enemy.hp = 0 end
    assert(controller:dispatch("finishBattle", {}))
    check("event_fight_bonus_comes_from_result", state.node.gold >= 125 and #state.node.relics >= 2, "Colosseum")
    local beforeGold, rewardGold = state.run.gold, state.node.gold
    assert(controller:dispatch("claimRewardGold", {}))
    check("event_fight_bonus_gold_is_granted_once", state.run.gold == beforeGold + rewardGold
        and not controller:dispatch("claimRewardGold", {}), "Colosseum")
    assert(Entry.destroy())
    assert(probeHost:destroyRoot() == 0)
end

-- Warcry's cleanup runs after its selected effect. Both lanes must retain
-- the original native face and art, including the time spent awaiting input.
do
    local Session = require("app.session")
    local function checkWarcry(automatic)
        local probeHost = MockHost.new()
        local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
        assert(controller:dispatch("startRun", {}))
        assert(controller:dispatch("startBattle", { encounterId = "elite_sentries" }))
        local battle, view, resources = state.battle, controller.viewBattle, controller.resourceMgr
        local warcry, selected = battle:createCard("warcry"), battle:createCard("strike")
        if automatic then
            battle.hand, battle.draw, battle.discard = { warcry, selected }, {}, {}
        else
            battle.hand[1], battle.hand[2] = warcry, selected
        end
        state:markDirty(Session.DIRTY.HAND)
        controller:sync()
        local first, second = view._handSlots[1], view._handSlots[2]
        local warFace, warArt = resources:get(first.id), resources:get(first.artId)
        local topFace, topArt = resources:get(second.id), resources:get(second.artId)
        local function lane(uid)
            for _, flight in pairs(resources.cardFlight.lanes) do
                if flight.uid == uid then return flight end
            end
        end
        first.handlers.click({})
        if not automatic then
            local held = assert(lane(warcry.uid))
            assert(held.face == warFace and resources:get(held.group .. "_art") == warArt)
            assert(held.dest == nil and #held.trail == 0)
            for _ = 1, 20 do Entry.update(0.1) end
            assert(lane(warcry.uid) == held and not held.dest and not resources.cardFlight:active())
            assert(view.input.vm.controls.chooseDrawReturn and view._handSlots[1].cardUid == selected.uid)
            view._handSlots[1].handlers.click({})
        end
        local burned, returned = assert(lane(warcry.uid)), assert(lane(selected.uid))
        assert(burned.face == warFace and resources:get(burned.group .. "_art") == warArt)
        assert(burned.kind == "card_exhausted" and burned.ash and not burned.dest and #burned.trail == 0)
        assert(returned.face == topFace and resources:get(returned.group .. "_art") == topArt)
        assert(returned.dest.pile == "drawPile")
        assert(battle.exhaust[#battle.exhaust].uid == warcry.uid and battle.draw[#battle.draw].uid == selected.uid)
        local originX, originY = warFace.anchoredPositionX, warFace.anchoredPositionY
        assert(burned.ash.anchoredPositionX == originX and burned.ash.anchoredPositionY == originY)
        Entry.update(0.1)
        assert(warFace.visible and burned.ashPuffs[1].visible)
        Entry.update(0.13)
        assert(not warFace.visible and burned.ashPuffs[1].visible)
        assert(warFace.anchoredPositionX == originX and warFace.anchoredPositionY == originY)
        for _ = 1, 30 do Entry.update(0.05) end
        assert(not next(resources.cardFlight.lanes))
        assert(resources:owned(burned.group) == 0 and resources:owned(returned.group) == 0)
        check(automatic and "warcry_auto_uid_routes" or "warcry_pointer_uid_routes", Entry.destroy())
    end
    checkWarcry(false)
    checkWarcry(true)
end

-- Mandatory choices own a single page. All selections refer to combat pile identities.
local function checkMandatoryChoices()
    local Session = require("app.session")
    local choiceHost = MockHost.new()
    local controller, state = Entry.start({ env = choiceHost.env, seed = "1" })
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("startBattle", { encounterId = "jaw_solo" }))
    local battle, view, resources = state.battle, controller.viewBattle, controller.resourceMgr
    local hand = { battle:createCard("purity", { upgraded = true }) }
    for i = 2, 8 do hand[i] = battle:createCard("defend") end
    battle.hand = hand
    state:markDirty(Session.DIRTY.HAND)
    controller:sync()
    view._handSlots[1].handlers.click({})
    local function finishTransition()
        for _ = 1, 20 do Entry.update(0.05) end
    end
    finishTransition()
    local page = resources:get("PageChoice")
    check("forced_choice_owns_one_page", resources:activePage() == "PageChoice"
        and resources:owned("PageBattle") == 0 and resources:owned("battle") == 0
        and page ~= nil and not next(resources.cardFlight.lanes))
    choiceHost:mark("choice_open")
    local function button(name)
        assert(controller.projector:child(page, name .. "/hit").listeners.click)({})
    end
    local function cardHit(index)
        local card = assert(resources:get("BattleChoice_card_" .. index))
        return assert(card:GetChild("hit").listeners.click), card
    end
    local first, frame = cardHit(1)
    local oldRequest = state:pendingBattleChoice().id
    local firstUid, secondUid = battle.hand[1].uid, battle.hand[6].uid
    first({})
    button("btnNextPage")
    local second, reusedFrame = cardHit(1)
    first({})
    check("forced_choice_reuses_frame_and_rejects_stale_card_callback", reusedFrame == frame
        and state.battleChoice.selected[1] and not state.battleChoice.selected[6])
    second({})
    button("btnPrevPage")
    check("forced_choice_highlight_survives_page_roundtrip", view.choiceVm.cards[1].selected
        and state.battleChoice.selected[6] and view.choiceVm.count == 2)
    local choicePeak = choiceHost:mark("choice_paging")
    local firstOrigin, secondOrigin = view.choiceOrigins[firstUid], view.choiceOrigins[secondUid]
    assert(firstOrigin and secondOrigin and firstOrigin.x ~= secondOrigin.x)
    button("btnConfirm")
    local shown = {}
    for _ = 1, 34 do
        Entry.update(0.05)
        for _, flight in pairs(resources.cardFlight.lanes) do
            assert(flight.kind == "card_exhausted" and flight.ash and not flight.face and not flight.dest)
            shown[flight.uid] = { x = flight.ash.anchoredPositionX, y = flight.ash.anchoredPositionY }
        end
    end
    check("forced_choice_resumes_real_queue_and_retires_page", not state:pendingBattleChoice()
        and resources:activePage() == "PageBattle" and resources:owned("PageChoice") == 0
        and battle.exhaust[1].uid == secondUid and battle.exhaust[2].uid == firstUid
        and battle.exhaust[3].cardId == "purity")
    check("forced_choice_replays_each_exhaust_uid_at_its_last_visible_origin", shown[firstUid]
        and shown[firstUid].x == firstOrigin.x and shown[firstUid].y == firstOrigin.y
        and shown[secondUid] and shown[secondUid].x == secondOrigin.x and shown[secondUid].y == secondOrigin.y
        and shown[battle.exhaust[3].uid] and not next(resources.cardFlight.lanes))

    battle.hand[1] = battle:createCard("purity")
    state:markDirty(Session.DIRTY.HAND)
    controller:sync()
    view._handSlots[1].handlers.click({})
    finishTransition()
    page = resources:get("PageChoice")
    local ok = controller:dispatch("confirmBattleChoice", { choiceId = oldRequest })
    check("forced_choice_rejects_previous_request", not ok and state:pendingBattleChoice().id ~= oldRequest
        and resources:activePage() == "PageChoice")
    button("btnCancel")
    finishTransition()
    check("forced_choice_optional_skip_leaves_candidates", #battle.exhaust == 4 and #battle.hand == 4
        and resources:activePage() == "PageBattle")
    check("forced_choice_host_releases_controls", Entry.destroy() and resources:totalOwned() == 0
        and choiceHost.live == choiceHost.S and choiceHost.maxDirectChildrenSeen <= 60)
    metrics.pages.battleChoice = {
        live = choicePeak.endingLive,
        peak = choicePeak.peak,
        endingLiveAfterDestroy = choiceHost.live,
        maxDirectChildren = choiceHost.maxDirectChildrenSeen,
    }
end
checkMandatoryChoices()

do
    local Session = require("app.session")
    local probeHost = MockHost.new()
    local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("startBattle", { encounterId = "elite_sentries" }))
    local battle, view, resources = state.battle, controller.viewBattle, controller.resourceMgr
    assert(view.motion.poses.player == nil, "battle entry must leave the player art static")
    local first, second = battle:createCard("dazed"), battle:createCard("dazed")
    battle.hand, battle.draw, battle.discard = { first, second }, {}, {}
    state:markDirty(Session.DIRTY.HAND)
    controller:sync()
    assert(controller:dispatch("endTurn", {}))
    local byUid = {}
    for _, flight in pairs(resources.cardFlight.lanes) do byUid[flight.uid] = flight end
    assert(byUid[first.uid].kind == "card_exhausted" and byUid[second.uid].kind == "card_exhausted")
    assert(byUid[first.uid].ash ~= byUid[second.uid].ash and byUid[first.uid].face ~= byUid[second.uid].face)
    assert(not byUid[first.uid].dest and not byUid[second.uid].dest)
    Entry.update(0.1)
    assert(byUid[first.uid].ashPuffs[1].visible and byUid[second.uid].ashPuffs[1].visible)
    probeHost:injectDestroyDeferral(4)
    assert(controller:dispatch("openDeck", {}))
    assert(not byUid[first.uid].ash.visible and not byUid[second.uid].ash.visible)
    for _ = 1, 28 do Entry.update(0.05) end
    assert(resources:owned("card_flight_1") == 0 and resources:owned("card_flight_2") == 0)
    assert(not next(resources.cardFlight.lanes))
    check("concurrent_exhaust_cleans_up_on_overlay", Entry.destroy())
end

do
    local Session = require("app.session")
    for _, upgraded in ipairs({ false, true }) do
        local probeHost = MockHost.new()
        local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
        assert(controller:dispatch("startRun", {}))
        assert(controller:dispatch("startBattle", { encounterId = "jaw_solo" }))
        local battle, view, resources = state.battle, controller.viewBattle, controller.resourceMgr
        local grit = battle:createCard("true_grit", { upgraded = upgraded })
        local strike, defend = battle:createCard("strike"), battle:createCard("defend")
        battle.hand = { grit, strike, defend }
        state:markDirty(Session.DIRTY.HAND)
        controller:sync()
        view._handSlots[1].handlers.click({})
        if upgraded then
            for _ = 1, 12 do Entry.update(0.05) end
            assert(resources:activePage() == "PageChoice" and #battle.exhaust == 0)
            local choice, vm = resources:get("PageChoice"), view.choiceVm
            assert(vm.cards[2].uid == defend.uid)
            resources:get("BattleChoice_card_2"):GetChild("hit").listeners.click({})
            controller.projector:child(choice, "btnConfirm/hit").listeners.click({})
            for _ = 1, 6 do Entry.update(0.05) end
            assert(battle.exhaust[1].uid == defend.uid)
        end
        local expected = battle.exhaust[1].uid
        assert(expected == strike.uid or expected == defend.uid)
        local found
        for _, flight in pairs(resources.cardFlight.lanes) do
            if flight.uid == expected then found = flight end
        end
        assert(found and found.kind == "card_exhausted" and found.ash and not found.dest)
        assert(battle.player.block == (upgraded and 9 or 7) and #battle.exhaust == 1)
        check(upgraded and "true_grit_selected_exhaust_uid" or "true_grit_random_exhaust_uid", Entry.destroy())
    end
end

do
    local Session = require("app.session")
    local probeHost = MockHost.new()
    local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("startBattle", { encounterId = "jaw_solo" }))
    local battle, view, resources = state.battle, controller.viewBattle, controller.resourceMgr
    battle.hand = { battle:createCard("fiend_fire"), battle:createCard("strike"),
        battle:createCard("defend"), battle:createCard("bash") }
    state:markDirty(Session.DIRTY.HAND)
    controller:sync()
    local origins = {}
    for _, entry in ipairs(view._handSlots) do origins[entry.cardUid] = entry.x end
    local before = #battle.events
    assert(controller:dispatch("playCard", { handIndex = 1, targetIndex = 1 }))
    local expected, seen = {}, {}
    for i = before + 1, #battle.events do
        local ev = battle.events[i]
        if ev.kind == "card_exhausted" then expected[ev.seq] = ev.uid end
    end
    assert(#battle.exhaust == 4 and #resources.cardFlight.waitingAsh == 2)
    for _ = 1, 32 do
        local liveAsh = 0
        for _, flight in pairs(resources.cardFlight.lanes) do
            assert(expected[flight.seq] == flight.uid and flight.ash.anchoredPositionX == origins[flight.uid])
            seen[flight.seq] = true
            liveAsh = liveAsh + 1
        end
        assert(liveAsh <= 2)
        Entry.update(0.05)
    end
    for seq in pairs(expected) do assert(seen[seq]) end
    assert(not next(resources.cardFlight.lanes) and #resources.cardFlight.waitingAsh == 0)
    check("ordinary_exhaust_over_two_lanes_keeps_every_visible_receipt", Entry.destroy())
end

do
    local probeHost = MockHost.new()
    local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("startBattle", { enemies = { "byrd" }, act = 2 }))
    local enemy = state.battle.enemies[1]
    for i, move in ipairs(enemy.intents) do
        if move.id == "peck" then enemy.intentIndex = i end
    end
    state.battle.player.block = 3
    assert(controller:dispatch("endTurn", {}))
    local motion = controller.viewBattle.motion
    local hit = assert(motion.hits[1])
    local sounds = require("content.data_rules").sound
    Entry.update(hit.at + 0.01)
    assert(hit.guard and not hit.left and not hit.number and not motion.poses.player)
    assert(probeHost.audioLog[#probeHost.audioLog] == sounds.block_hit)
    Entry.update(0.26)
    assert(hit.left and hit.right and not hit.number and not motion.poses.player)
    assert(probeHost.audioLog[#probeHost.audioLog] == sounds.block_break)
    Entry.update(0.13)
    assert(hit.number and motion.poses.player.kind == "hurt")
    assert(probeHost.audioLog[#probeHost.audioLog] == sounds.hit_pierce)
    assert(controller:dispatch("openDeck", {}))
    assert(controller.resourceMgr:owned("vfx") == 0 and #motion.hits == 0 and #motion.waiting == 0)
    check("shield_absorption_break_hp_loss_at_their_contacts", Entry.destroy())
end

do
    local probeHost = MockHost.new()
    local controller, state = Entry.start({ env = probeHost.env, seed = "1" })
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("startBattle", { enemies = { "red_louse", "jaw_worm", "sentry" } }))
    local battle, motion = state.battle, controller.viewBattle.motion
    battle.enemies[1].hp = 1
    battle.hand[1] = battle:createCard("heavy_blade")
    assert(controller:dispatch("playCard", { handIndex = 1, targetIndex = 1 }))
    local uid = battle.enemies[1].id
    local pose = assert(motion.poses[uid])
    assert(pose.kind == "death" and pose.actor.departure == "flatten")
    for _ = 1, 6 do Entry.update(0.055) end
    assert(pose.time < pose.contact and (not pose.root.scale or pose.root.scale[2] == 1))
    for _ = 1, 3 do Entry.update(0.055) end
    assert(pose.root.scale[2] < 1)
    local survivors = controller.resourceMgr:get("MonsterArt_" .. battle.enemies[2].id)
    for _ = 1, 25 do Entry.update(0.06) end
    assert(not controller.resourceMgr:get("MonsterArt_" .. uid) and motion.poses[uid] == nil)
    assert(controller.resourceMgr:get("MonsterArt_" .. battle.enemies[2].id) == survivors)
    check("flatten_departure_retires_only_the_defeated_actor", Entry.destroy())
end

-- Exceptional room branches use real controls where the case depends on input.
do
    local Rng = require("domain.rng")
    local host = MockHost.new()
    local controller, state = Entry.start({ env = host.env, seed = "42" })
    local resources, projector = controller.resourceMgr, controller.projector
    local function click(id, path)
        local parent = assert(resources:get(id), id)
        assert(projector:child(parent, path).listeners.click)({})
    end
    local function finishTransition()
        for _ = 1, 12 do Entry.update(0.05) end
    end
    assert(controller:dispatch("startRun", {}))
    assert(controller:dispatch("enterRoom", { kind = "event", eventId = "wheel" }))
    for seed = 1, 100 do
        if Rng.randomInt(Rng.new(seed), 5) == 4 then
            state.run.streams.eventRng = Rng.new(seed)
            break
        end
    end
    local firstUid, chosenUid = state.run.deck[1].uid, state.run.deck[2].uid
    local before = #state.run.deck
    check("wheel_starts_with_real_options_only", #state.node.options == 2 and state.node.options[1].id == "spin")
    click("NodeAction_1", "hit")
    check("wheel_remove_waits_for_uid", state.node.options[1].id == "purge" and #state.run.deck == before)
    check("wheel_pending_choice_does_not_spin_again", not controller:dispatch("chooseEventOption", { choiceId = "spin" }))
    click("NodeAction_1", "hit")
    finishTransition()
    click("OverlayDeck_card_2", "hit")
    click("PageDeck", "btnConfirmChoice/hit")
    finishTransition()
    local chosenStillPresent = false
    for _, card in ipairs(state.run.deck) do chosenStillPresent = chosenStillPresent or card.uid == chosenUid end
    check("wheel_only_removes_selected_uid_once", state.node.resolved and #state.run.deck == before - 1
        and state.run.deck[1].uid == firstUid and not chosenStillPresent
        and not controller:dispatch("chooseEventOption", { choiceId = "purge", cardUid = chosenUid }))
    click("PageNode", "contentPanel/btnProceed/hit")
    finishTransition()

    local deck = state.run.deck
    state.run.deck = {}
    assert(controller:dispatch("enterRoom", { kind = "event", eventId = "living_wall" }))
    check("empty_event_choices_show_exit", not state.node.options[1].enabled
        and not state.node.options[2].enabled and not state.node.options[3].enabled
        and projector:child(resources:get("PageNode"), "contentPanel/btnProceed/hit").raycastTarget)
    click("PageNode", "contentPanel/btnProceed/hit")
    finishTransition()
    check("empty_event_choices_return_to_map", state.screen == "map" and resources:activePage() == "PageMap")
    state.run.deck = deck

    for _, fixture in ipairs({ { "beggar", "donate", 75 }, { "designer", "cleanup", 60 } }) do
        local eventId, option, cost = table.unpack(fixture)
        state.run.gold = 1
        assert(controller:dispatch("enterRoom", { kind = "event", eventId = eventId }))
        local paidOption
        for _, entry in ipairs(state.node.options) do
            if entry.id == option then paidOption = entry end
        end
        check(eventId .. "_unaffordable_removal_is_disabled", paidOption and not paidOption.enabled
            and not controller:dispatch("chooseEventOption", { choiceId = option, cardUid = state.run.deck[1].uid })
            and state.run.gold == 1)
        assert(controller:dispatch("leaveEvent", {}))

        state.run.gold = 200
        assert(controller:dispatch("enterRoom", { kind = "event", eventId = eventId }))
        local count = #state.run.deck
        check(eventId .. "_invalid_removal_costs_nothing",
            not controller:dispatch("chooseEventOption", { choiceId = option })
            and not controller:dispatch("chooseEventOption", { choiceId = option, cardUid = -1 })
            and state.run.gold == 200 and #state.run.deck == count)
        local uid = state.run.deck[2].uid
        assert(controller:dispatch("chooseEventOption", { choiceId = option, cardUid = uid }))
        check(eventId .. "_valid_removal_costs_once", state.run.gold == 200 - cost and #state.run.deck == count - 1
            and not controller:dispatch("chooseEventOption", { choiceId = option, cardUid = uid }))
        assert(controller:dispatch("leaveEvent", {}))
    end

    assert(state.run:obtainRelic("runic_dome"))
    assert(controller:dispatch("startBattle", { encounterId = "jaw_solo" }))
    local enemy = controller.viewBattle.input.vm.enemies[1]
    local monster = assert(resources:get("MonsterSlot_" .. enemy.uid))
    check("runic_dome_hides_only_projected_intent", enemy.intent == nil and state.battle:view().enemies[1].intent ~= nil
        and not monster:GetChild("intentHalo").visible and not monster:GetChild("intentMark").visible
        and not monster:GetChild("intentValue").visible and not monster:GetChild("intentHit").visible
        and not monster:GetChild("intentHit").raycastTarget and monster:GetChild("intentValue").text == ""
        and resources:get("MonsterIntentSec_" .. tostring(enemy.uid)) == nil)
    click("MonsterSlot_" .. enemy.uid, "hit")
    check("runic_dome_blocks_intent_tooltip", resources:get("BattleDetail") == nil)
    check("exceptional_room_fixture_cleanup", Entry.destroy() and resources:totalOwned() == 0 and host.live == host.S)
end

metrics.assertions = {
    total = #assertions,
    passed = #assertions,
    failed = 0,
}

print("FULL_HOST_GATE_JSON_BEGIN")
print(toJson(metrics))
print("FULL_HOST_GATE_JSON_END")
