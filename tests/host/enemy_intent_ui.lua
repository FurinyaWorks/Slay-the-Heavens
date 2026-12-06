-- Comprehensive Enemy Intent UI Redesign Verification Suite:
-- 1. All 60 enemies / 184 moves / 22 ops semantic classification & Tooltip deduplication
-- 2. 6-tier attack thresholds + live Weak / Strength / Vulnerable / 0-dmg re-tiering
-- 3. Worst-case <= 5 widget budget (4 simple / 4 fused DEFEND_BUFF / 4 runic_dome / 5 compound)
-- 4. Dynamic per-enemy intentBaseY, 5-enemy horizontal clamping, and Aim Preview coupling
-- 5. Bounded Phase 1 motion (enter 0.26s / pulse 0.20s / Tier C snap / stationary intentHit / idle-300 0 writes)

local DataEnemies = require("content.data_enemies")
local DataArt = require("content.data_art")
local DataRules = require("content.data_rules")
local UiSpec = require("content.ui_spec")
local Actor = require("domain.actor")
local VmBattle = require("app.vm_battle")
local MockHost = require("platform.mock_host")
local Entry = require("platform.entry")

local function assertEq(actual, expected, msg)
    if actual ~= expected then
        error(string.format("%s: expected %s, got %s", tostring(msg), tostring(expected), tostring(actual)), 2)
    end
end

local function assertNear(actual, expected, eps, msg)
    if math.abs((actual or 0) - expected) > (eps or 1e-4) then
        error(string.format("%s: expected %.4f, got %s", tostring(msg), expected, tostring(actual)), 2)
    end
end

local function countLinesAndCheckUnique(text, label)
    local seen, count = {}, 0
    for line in (text .. "\n"):gmatch("(.-)\n") do
        if line ~= "" then
            assert(not seen[line], label .. ": duplicate tooltip line '" .. line .. "'")
            seen[line] = true
            count = count + 1
        end
    end
    assert(count > 0, label .. ": empty tooltip description")
    return count
end

-- =========================================================================
-- 1. Audit ALL 60 enemies / 184 moves / 22 ops through VmBattle.buildIntent
-- =========================================================================
local VALID_PRIMARY = {
    attack = true, defend = true, buff = true, debuff = true,
    strong_debuff = true, defend_buff = true, unknown = true,
    stunned = true, sleep = true, escape = true, split = true,
    charge = true, heal = true,
}
local VALID_SECONDARY = { defend = true, buff = true, debuff = true }

local enemyCount, moveCount = 0, 0
local moveIndex = {}
for enemyId, def in pairs(DataEnemies.byId) do
    enemyCount = enemyCount + 1
    moveIndex[enemyId] = {}
    assert(DataArt.monsterIntentY and type(DataArt.monsterIntentY[enemyId]) == "number",
        "missing DataArt.monsterIntentY for " .. enemyId)
    local iy = DataArt.monsterIntentY[enemyId]
    assert(iy >= 104 and iy <= 166, "intentBaseY out of bounds for " .. enemyId .. ": " .. tostring(iy))
    for _, move in ipairs(def.intents or {}) do
        moveCount = moveCount + 1
        local dmg, hits = nil, 1
        for _, eff in ipairs(move.effects or {}) do
            if eff.op == "damage" or eff.op == "damageAll" or eff.op == "enemyVampireDamage" then
                dmg = eff.value or 0
                hits = eff.times or 1
                break
            end
        end
        local built = VmBattle.buildIntent({
            id = move.id,
            kind = move.kind,
            damage = dmg,
            baseDamage = dmg,
            hits = hits,
        }, move)
        moveIndex[enemyId][move.id] = built
        local tag = enemyId .. "." .. tostring(move.id)
        assert(VALID_PRIMARY[built.primary], tag .. ": invalid primary " .. tostring(built.primary))
        assert(built.secondary == nil or VALID_SECONDARY[built.secondary], tag .. ": invalid secondary " .. tostring(built.secondary))
        assert(type(built.title) == "string" and #built.title > 0, tag .. ": missing title")
        countLinesAndCheckUnique(built.description, tag)
        if built.primary == "attack" then
            assert(built.attackTier >= 1 and built.attackTier <= 6, tag .. ": bad attackTier")
            assert(built.displayText ~= "", tag .. ": attack missing displayText")
        elseif built.primary == "sleep" then
            assertEq(built.displayText, "Zzz", tag .. " sleep displayText")
            assertEq(built.label, "Zzz", tag .. " sleep label")
        else
            assertEq(built.displayText, "", tag .. " non-attack displayText must be empty")
            assertEq(built.label, "", tag .. " non-attack label must be empty")
        end
    end
end
assertEq(enemyCount, 60, "total enemies audited")
assertEq(moveCount, 184, "total enemy moves audited")

-- Targeted assertions on every previously broken / special / compound move
do
    local ls = moveIndex.shelled_parasite.life_suck
    assertEq(ls.primary, "attack", "life_suck primary")
    assertEq(ls.secondary, "buff", "life_suck secondary")
    assertEq(ls.attackTier, 3, "life_suck tier (10 dmg)")
    assertEq(ls.description, "预计造成 10 点伤害，并回复等量生命", "life_suck deduplicated tooltip")

    local rs = moveIndex.reptomancer.summon
    assertEq(rs.primary, "unknown", "reptomancer.summon primary")
    assertEq(rs.secondary, nil, "reptomancer.summon secondary")
    assert(rs.description:find("即将召唤匕首加入战斗", 1, true), "reptomancer.summon description")

    local de = moveIndex.snake_dagger.explode
    assertEq(de.primary, "attack", "snake_dagger.explode primary")
    assertEq(de.attackTier, 5, "snake_dagger.explode tier (25 dmg)")
    assert(de.description:find("攻击后自毁", 1, true), "snake_dagger.explode description")

    local av = moveIndex.awakened_one.sludge
    assertEq(av.primary, "attack", "awakened_one.sludge primary")
    assertEq(av.secondary, "debuff", "awakened_one.sludge secondary")
    assert(av.description:find("向抽牌堆加入虚空", 1, true), "awakened_one.sludge description")

    local ob = moveIndex.orb_walker.laser
    assertEq(ob.primary, "attack", "orb_walker.laser primary")
    assertEq(ob.secondary, "debuff", "orb_walker.laser secondary")
    assert(ob.description:find("向抽牌堆与弃牌堆各加入灼伤", 1, true), "orb_walker.laser description")

    local mh = moveIndex.mystic.heal
    assertEq(mh.primary, "heal", "mystic.heal primary")
    assertEq(mh.title, "治疗", "mystic.heal title")
    assertEq(mh.description, "为所有敌人回复生命", "mystic.heal description")

    assertEq(moveIndex.lagavulin.lagavulin_1.primary, "sleep", "lagavulin sleep")
    assertEq(moveIndex.lagavulin.lagavulin_stunned.primary, "stunned", "lagavulin stunned")
    assertEq(moveIndex.looter.looter_escape.primary, "escape", "looter escape")
    assertEq(moveIndex.mugger.escape.primary, "escape", "mugger escape")
    assertEq(moveIndex.acid_slime_l.acid_slime_l_split.primary, "split", "acid_slime_l split")
    assertEq(moveIndex.wizard_gremlin.wizard_gremlin_1.primary, "charge", "wizard_gremlin charge")
    assertEq(moveIndex.wizard_gremlin.wizard_gremlin_1.title, "蓄力", "wizard_gremlin charge title")

    local th = moveIndex.time_eater.haste
    assertEq(th.primary, "buff", "time_eater.haste primary")
    assertEq(th.description, "清除自身负面效果并回复生命", "time_eater.haste deduplicated tooltip")

    local tr = moveIndex.time_eater.ripple
    assertEq(tr.primary, "defend", "time_eater.ripple primary")
    assertEq(tr.secondary, "debuff", "time_eater.ripple secondary")

    local cd = moveIndex.chosen.drain
    assertEq(cd.primary, "debuff", "chosen.drain primary")
    assertEq(cd.secondary, "buff", "chosen.drain secondary")

    for _, pair in ipairs({
        { "jaw_worm", "jaw_worm_3" },
        { "jaw_worm_hard", "bellow" },
        { "hexaghost", "inflame" },
        { "collector", "buff" },
        { "automaton", "boost" },
        { "champ", "defensive_stance" },
    }) do
        local m = moveIndex[pair[1]][pair[2]]
        assertEq(m.primary, "defend_buff", pair[1] .. "." .. pair[2] .. " fused defend_buff")
        assertEq(m.secondary, nil, pair[1] .. "." .. pair[2] .. " no lazy secondary")
        assertEq(m.title, "防御 · 强化", pair[1] .. "." .. pair[2] .. " title")
    end

    for _, pair in ipairs({
        { "chosen", "hex" },
        { "snecko", "glare" },
        { "spire_growth", "constrict" },
        { "red_guard", "red_guard_2" },
        { "lagavulin", "lagavulin_4" },
        { "bronze_orb", "stasis" },
        { "writhing_mass", "implant" },
        { "collector", "mega_debuff" },
        { "guardian", "guardian_4" },
        { "maw", "roar" },
        { "snake_plant", "spores" },
        { "slime_boss", "sticky" },
        { "nemesis", "burn" },
    }) do
        assertEq(moveIndex[pair[1]][pair[2]].primary, "strong_debuff", pair[1] .. "." .. pair[2] .. " strong_debuff")
    end
    assertEq(moveIndex.green_louse.green_louse_2.primary, "debuff", "green_louse normal debuff")
    assertEq(moveIndex.sentry.sentry_2.primary, "debuff", "sentry normal debuff")
    assertEq(moveIndex.giant_head.glare.primary, "debuff", "giant_head normal debuff")
end

-- Exact 6-tier boundary checks + multi-hit formatting
for _, tc in ipairs({
    { dmg = 0, hits = 1, tier = 1, disp = "0" },
    { dmg = 4, hits = 1, tier = 1, disp = "4" },
    { dmg = 5, hits = 1, tier = 2, disp = "5" },
    { dmg = 9, hits = 1, tier = 2, disp = "9" },
    { dmg = 10, hits = 1, tier = 3, disp = "10" },
    { dmg = 14, hits = 1, tier = 3, disp = "14" },
    { dmg = 15, hits = 1, tier = 4, disp = "15" },
    { dmg = 19, hits = 1, tier = 4, disp = "19" },
    { dmg = 20, hits = 1, tier = 5, disp = "20" },
    { dmg = 29, hits = 1, tier = 5, disp = "29" },
    { dmg = 30, hits = 1, tier = 6, disp = "30" },
    { dmg = 6, hits = 5, tier = 6, disp = "6<color=#FFD98A>×5</color>" },
    { dmg = 4, hits = 5, tier = 5, disp = "4<color=#FFD98A>×5</color>" },
    { dmg = 12, hits = 3, tier = 6, disp = "12<color=#FFD98A>×3</color>" },
}) do
    local res = VmBattle.buildIntent({ kind = "attack", damage = tc.dmg, baseDamage = tc.dmg, hits = tc.hits },
        { effects = { { op = "damage", value = tc.dmg, times = tc.hits } } })
    assertEq(res.attackTier, tc.tier, "tier for " .. tc.dmg .. "x" .. tc.hits)
    assertEq(res.displayText, tc.disp, "displayText for " .. tc.dmg .. "x" .. tc.hits)
end

-- Verify compile-time boss/tall intentBaseY table
assertEq(DataArt.monsterIntentY.collector, 144, "collector intentBaseY")
assertEq(DataArt.monsterIntentY.hexaghost, 142, "hexaghost intentBaseY")
assertEq(DataArt.monsterIntentY.snake_plant, 165, "snake_plant intentBaseY")
assertEq(DataArt.monsterIntentY.book_of_stabbing, 163, "book_of_stabbing intentBaseY")
assertEq(DataArt.monsterIntentY.centurion, 157, "centurion intentBaseY")
assertEq(DataArt.monsterIntentY.slime_boss, 104, "slime_boss intentBaseY")
assertEq(DataArt.monsterIntentY.reptomancer, 122, "reptomancer intentBaseY")
assertEq(DataArt.monsterIntentY.snake_dagger, 104, "snake_dagger intentBaseY")

-- Verify MonsterSlot template budget (+0 net delta: 14 controls, 13 direct children)
assertEq(UiSpec.stats.byTemplate.MonsterSlot, 14, "MonsterSlot control count")
assertEq(UiSpec.stats.estimatedCombatHudControls, DataRules.features.ineffaCharacter and 710 or 709,
    "estimatedCombatHudControls unchanged")

-- =========================================================================
-- 2. Live Host Integration: Re-Tiering, Budget, Motion, Idle-300 & 5-Enemy Clamp
-- =========================================================================
local Session = require("app.session")
local host = MockHost.new({ uiSpec = UiSpec, width = 1280, height = 720, device = "desktop" })
host:installRequireHook()
local okBoot, errBoot = pcall(function()
    local ctrl, session = Entry.start({ env = host.env, seed = "42", qualityTier = "A" })
    local rm = Entry.getResourceMgr()
    assert(ctrl:dispatch("startRun", { characterId = "geo_traveler", seed = "42" }))

    local function setMoveAndProject(enemy, move)
        enemy.intents = { move }
        enemy.intentIndex = 1
        session:markDirty(Session.DIRTY.ENEMIES)
        session.version = session.version + 1
        ctrl:sync()
    end

    local function settle(seconds)
        local steps = math.ceil((seconds or 0.4) / 0.02)
        for _ = 1, steps do Entry.update(0.02) end
    end

    -- 2a. Live Weak/Vulnerable re-tiering + motion pulse + 0-dmg + fused DEFEND_BUFF + compound + sleep + idle-300
    assert(ctrl:dispatch("startBattle", { enemies = { "shelled_parasite" } }))
    local battle = session.battle
    local enemy = battle.enemies[1]
    local uid = enemy.id
    local slot = assert(rm:get("MonsterSlot_" .. tostring(uid)))
    assert(slot:GetChild("intentIcon") == nil, "legacy intentIcon wrapper must be removed")
    local halo = assert(slot:GetChild("intentHalo"))
    local mark = assert(slot:GetChild("intentMark"))
    local value = assert(slot:GetChild("intentValue"))
    local hit = assert(slot:GetChild("intentHit"))
    local baseY = DataArt.monsterIntentY.shelled_parasite
    assertEq(hit.anchoredPositionY, baseY - 4, "intentHit anchored at intentBaseY - 4")

    -- Verify shelled_parasite.life_suck (enemyVampireDamage -> ATTACK_BUFF compound, 5 widgets)
    local lifeSuck = { id = "life_suck", kind = "attack", effects = { { op = "enemyVampireDamage", value = 10 } } }
    setMoveAndProject(enemy, lifeSuck)
    local secId = "MonsterIntentSec_" .. tostring(uid)
    local front = assert(rm:get(secId), "compound attack+buff mounts lazy MonsterIntentSec")
    assertEq(mark.imageId, 110010, "back secondary buff sprite 110010")
    assertEq(front.imageId, 110029, "front primary T3 attack sprite 110029 (10 dmg)")
    assert(value.raised == true and hit.raised == true, "intentValue & intentHit pinned on top")
    assertEq(hit.anchoredPositionY, baseY - 4, "intentHit stationary during enter motion")
    settle(0.32)
    assert(next(ctrl.viewBattle.motion.intents) == nil, "enter motion auto-evicted after 0.26s")
    assertEq(front.anchoredPositionX, -5, "compound front primary dx=-5")
    assertEq(front.anchoredPositionY, baseY - 2, "compound front primary dy=-2")
    assertEq(mark.anchoredPositionX, 11, "compound back buff dx=+11")
    assertEq(mark.anchoredPositionY, baseY + 6, "compound back buff dy=+6")
    assertEq(value.anchoredPositionX, 23, "compound numeral left-anchor centerX=+23")
    assertEq(value.text, "10", "vampire damage text 10")

    -- Verify Tooltip click on intentHit shows deduplicated vampire line
    hit.click()
    local detail = assert(rm:get("BattleDetail"), "clicking intentHit opens BattleDetail")
    assertEq(detail:GetChild("body").text, "预计造成 10 点伤害，并回复等量生命", "BattleDetail vampire description")
    ctrl.viewBattle:closeDetail()

    -- Verify live re-tiering: 12 (T3) -> Weak -> 9 (T2) -> remove Weak + Vulnerable -> 18 (T4)
    local strike12 = { id = "t_12", kind = "attack", effects = { { op = "damage", value = 12 } } }
    setMoveAndProject(enemy, strike12)
    assert(rm:get(secId) == nil, "leaving compound retires lazy MonsterIntentSec (back to 4 widgets)")
    settle(0.32)
    assertEq(mark.imageId, 110029, "12 dmg -> T3 110029")
    assertEq(value.text, "12", "12 dmg text")
    assertEq(value.anchoredPositionX, 26, "simple T1-T4 numeral centerX=+26")

    Actor.applyStatus(battle, enemy, "weak", 2, battle.player, true)
    setMoveAndProject(enemy, strike12)
    assert(ctrl.viewBattle.motion.intents[uid] ~= nil
        and ctrl.viewBattle.motion.intents[uid].mode == "pulse"
        and ctrl.viewBattle.motion.intents[uid].tierChanged == true, "Weak tier shift triggers pulse")
    assertEq(hit.anchoredPositionY, baseY - 4, "intentHit stationary during pulse")
    settle(0.24)
    assert(next(ctrl.viewBattle.motion.intents) == nil, "pulse auto-evicted after 0.20s")
    assertEq(mark.imageId, 102051, "Weak 12->9 dmg -> T2 102051")
    assertEq(value.text, "9", "Weak 12->9 text")

    enemy.statuses.weak = nil
    Actor.applyStatus(battle, battle.player, "vulnerable", 2, enemy, true)
    setMoveAndProject(enemy, strike12)
    settle(0.24)
    assertEq(mark.imageId, 102035, "Vulnerable 12->18 dmg -> T4 102035")
    assertEq(value.text, "18", "Vulnerable 12->18 text")
    battle.player.statuses.vulnerable = nil

    -- Multi-hit 6x5 (30 -> T6 103133, lethalT6 68x68 halo) -> Weak -> 4x5 (20 -> T5 110031, 64x64 halo)
    local multi6x5 = { id = "t_6x5", kind = "attack", effects = { { op = "damage", value = 6, times = 5 } } }
    setMoveAndProject(enemy, multi6x5)
    settle(0.32)
    assertEq(mark.imageId, 103133, "6x5=30 -> T6 103133")
    assertEq(halo.sizeDeltaX, 68, "T6 halo 68x68")
    assertEq(value.text, "6<color=#FFD98A>×5</color>", "multi-hit warm gold suffix")
    assertEq(value.anchoredPositionX, 25, "simple T5-T6 numeral centerX=+25")

    Actor.applyStatus(battle, enemy, "weak", 2, battle.player, true)
    setMoveAndProject(enemy, multi6x5)
    settle(0.24)
    assertEq(mark.imageId, 110031, "Weak 4x5=20 -> T5 110031")
    assertEq(halo.sizeDeltaX, 64, "T5 halo 64x64")
    assertEq(value.text, "4<color=#FFD98A>×5</color>", "Weak multi-hit 4x5 text")
    enemy.statuses.weak = nil

    -- 0-damage attack displays "0" on T1
    enemy.statuses.strength = -20
    setMoveAndProject(enemy, strike12)
    settle(0.24)
    assertEq(mark.imageId, 102012, "0 dmg -> T1 102012")
    assert(value.visible == true and value.text == "0", "0 dmg attack stays visible with '0'")
    enemy.statuses.strength = nil

    -- Fused DEFEND_BUFF (4 widgets only, 110021, no secondary node, no text)
    setMoveAndProject(enemy, { id = "t_db", kind = "defend", effects = { { op = "block", value = 12 }, { op = "gainStatus", status = "strength", value = 2 } } })
    settle(0.32)
    assertEq(mark.imageId, 110021, "DEFEND_BUFF fused sprite 110021")
    assertEq(mark.sizeDeltaX, 44, "DEFEND_BUFF 44x44")
    assert(rm:get(secId) == nil, "DEFEND_BUFF uses 0 lazy secondary (4 widgets total)")
    assert(not value.visible and value.text == "", "non-attack hides intentValue")

    -- Sleep ("Zzz" native outlined text, intentMark hidden, halo visible)
    setMoveAndProject(enemy, { id = "t_sleep", kind = "sleep", effects = {} })
    settle(0.32)
    assert(halo.visible == true and halo.sizeDeltaX == 58 and halo.sizeDeltaY == 42, "sleep halo 58x42")
    assert(not mark.visible, "sleep hides intentMark")
    assert(value.visible == true and value.text == "Zzz", "sleep renders Zzz text")
    assertNear(value.localScaleX, 1.10, 0.001, "sleep Zzz 1.10x scale (~22px)")

    -- Quality Tier C bypasses motion cleanly
    session.qualityTier = "C"
    setMoveAndProject(enemy, strike12)
    assert(next(ctrl.viewBattle.motion.intents) == nil, "Tier C snaps without scheduling intent motion")
    assertEq(mark.imageId, 110029, "Tier C updates intent icon immediately")
    session.qualityTier = "A"

    -- Verify 300 idle frames after settle perform ZERO nativeCalls and ZERO propertyWrites
    setMoveAndProject(enemy, { id = "t_def", kind = "defend", effects = { { op = "block", value = 8 } } })
    settle(1.0)
    assert(next(ctrl.viewBattle.motion.intents) == nil, "intent motion idle before idle-300")
    host:mark("intent_pre_idle")
    for _ = 1, 300 do Entry.update(1 / 60) end
    local idleRow = host:mark("intent_idle_300")
    assertEq(idleRow.nativeCalls, 0, "idle-300 nativeCalls == 0")
    assertEq(idleRow.propertyWrites, 0, "idle-300 propertyWrites == 0")

    -- 2b. 5-enemy horizontal spacing clamp + tall-enemy Aim Preview coupling
    assert(ctrl:dispatch("openMap", {}))
    settle(0.1)
    assert(ctrl:dispatch("startBattle", {
        enemies = { "reptomancer", "snake_dagger", "snake_dagger", "snake_dagger", "snake_dagger" },
    }))
    local expectedStageX = { -56, 98, 252, 406, 560 }
    for i = 1, 5 do
        local e = ctrl.viewBattle.input.vm.enemies[i]
        local s = assert(rm:get("MonsterSlot_" .. tostring(e.uid)))
        local stageX = 240 + s.anchoredPositionX
        assertNear(stageX, expectedStageX[i], 0.01, "5-enemy stageX[" .. i .. "]")
        assert(stageX + 48 <= 640, "5-enemy intentHit right edge stays inside +640")
    end

    -- Tall enemy Aim Preview coupling (snake_plant intentBaseY = 165 -> preview Y = ty + 213)
    assert(ctrl:dispatch("openMap", {}))
    settle(0.1)
    assert(ctrl:dispatch("startBattle", { enemies = { "snake_plant" } }))
    local spVm = ctrl.viewBattle.input.vm.enemies[1]
    assertEq(spVm.intentBaseY, 165, "snake_plant VM intentBaseY")
    local spSlot = assert(rm:get("MonsterSlot_" .. tostring(spVm.uid)))
    local ex, ey = 240 + spSlot.anchoredPositionX, -48 + spSlot.anchoredPositionY
    local input = ctrl.viewBattle.input
    local attackIdx
    for i, c in ipairs(input.vm.hand) do
        if c.playable and c.targetMode == "single" and c.targetPreview[1] then attackIdx = i; break end
    end
    assert(attackIdx ~= nil, "found targeted attack in snake_plant battle")
    local entry = assert(ctrl.viewBattle._handSlots[attackIdx])
    local aimedTarget = input:aim(entry, input.vm.hand[attackIdx], ex, ey)
    assertEq(aimedTarget, 1, "aim hit snake_plant")
    local aimDmg = assert(input.marks.damage, "aim damage preview mounted")
    assertEq(aimDmg.anchoredPositionY, ey + 165 + 48, "aim preview coupled to intentBaseY + 48")
    input:clearMarks()

    assert(Entry.destroy() and rm:totalOwned() == 0 and host.live == host.S, "clean teardown")
end)
host:restoreRequireHook()
if not okBoot then error(errBoot, 0) end
print("# PASS: 60 enemies / 184 moves / 6-tier live re-tiering / 4-5 widget budget / idle-300 / 5-enemy clamp / aim preview")
