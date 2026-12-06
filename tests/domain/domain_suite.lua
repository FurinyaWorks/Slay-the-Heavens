-- Phase 2 Full Domain Expansion Verification Suite (Fengari Lua 5.3)
local Rng = require("domain.rng")
local Actor = require("domain.actor")
local Orbs = require("domain.orbs")
local Cards = require("domain.cards")
local Effects = require("domain.effects")
local EnemyAI = require("domain.enemy_ai")
local Relics = require("domain.relics")
local Potions = require("domain.potions")
local Combat = require("domain.combat")
local Rooms = require("domain.rooms")
local Events = require("domain.events")
local Achievements = require("domain.achievements")
local Run = require("domain.run")

local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")
local DataEvents = require("content.data_events")
local DataRules = require("content.data_rules")

local passed, failed = 0, 0
local function check(name, cond, detail)
    if cond then
        passed = passed + 1
    else
        failed = failed + 1
        print("[FAIL] " .. name .. (detail and (" :: " .. tostring(detail)) or ""))
    end
end

local isDual = DataRules.features and DataRules.features.ineffaCharacter == true
print("=== Phase 2 Domain Suite (ineffaCharacter=" .. tostring(isDual) .. ") ===")

do
    local run = Run.new({ seed = 17 })
    run.act = 2
    for _, fixture in ipairs({
        { "Raven Adept and Chosen", "act2_raven_adept_chosen", "normal", "raven_adept,chosen" },
        { "3 Raven Adepts", "act2_raven_adepts", "normal", "raven_adept,raven_adept,raven_adept" },
        { "Arena Guards", "act2_arena_guards", "elite", "blue_guard,taskmaster,red_guard" },
    }) do
        local source, id, tier, expected = table.unpack(fixture)
        run.encounters = { act = 2, [tier] = { source } }
        local encounter = run:pickEncounter(tier)
        check("act2_encounter_source_" .. id, encounter.id == id and encounter.tier == tier
            and table.concat(encounter.enemies, ",") == expected, encounter.id)
    end
end

-- 1. ALL 60 Act 1-3 enemies (25 Act 1 + 17 Act 2 + 18 Act 3 = 60/60 canonical DataEnemies.byId)
local ALL_60_ENEMIES = {
    -- Act 1 (25)
    "acid_slime_s", "acid_slime_m", "acid_slime_l", "spike_slime_s", "spike_slime_m", "spike_slime_l",
    "red_louse", "green_louse", "raven_adept", "looter", "blue_guard", "red_guard",
    "sneaky_gremlin", "shield_gremlin", "wizard_gremlin", "mad_gremlin", "fat_gremlin",
    "gremlin_nob", "jaw_worm", "fungi_beast", "lagavulin", "sentry", "guardian", "slime_boss", "hexaghost",
    -- Act 2 (17 -> 42 refined total)
    "mugger", "taskmaster", "spheric_guardian", "centurion", "mystic", "chosen", "book_of_stabbing",
    "snake_plant", "shelled_parasite", "byrd", "snecko", "torch_head", "collector", "automaton",
    "bronze_orb", "champ", "gremlin_leader",
    -- Act 3 (18 -> 60 total)
    "darkling", "orb_walker", "exploder", "repulsor", "spiker", "spire_growth", "transient",
    "maw", "writhing_mass", "giant_head", "nemesis", "reptomancer", "snake_dagger", "jaw_worm_hard",
    "awakened_one", "time_eater", "donu", "deca",
}

local enemiesTested = 0
local testedEnemySet = {}
for _, eid in ipairs(ALL_60_ENEMIES) do
    local def = EnemyAI.resolveDef(DataEnemies, eid, 0)
    check("enemy_def_" .. eid, def ~= nil and def.intents and #def.intents > 0, "missing intents")
    local run = Run.new({ seed = 101, character = "ironclad" })
    run.hp = 999; run.maxHp = 999
    local c = run:startBattle({ eid })
    check("enemy_init_" .. eid, #c.enemies == 1 and EnemyAI.currentIntent(c.enemies[1]) ~= nil)
    -- Step 3 turns to verify AI transitions never crash
    for _ = 1, 3 do
        if not c:outcome() then
            c:endTurn()
        end
    end
    testedEnemySet[eid] = true
    enemiesTested = enemiesTested + 1
end
local uncoveredEnemies = {}
for eid in pairs(DataEnemies.byId) do
    if not testedEnemySet[eid] then
        uncoveredEnemies[#uncoveredEnemies + 1] = eid
    end
end
check("all_60_enemies_tested", enemiesTested == 60 and #uncoveredEnemies == 0,
    "tested=" .. tostring(enemiesTested) .. " uncovered=" .. table.concat(uncoveredEnemies, ","))

-- Specific Act 2 & Act 3 mechanics checks
do
    -- Spheric Guardian: starts with Barricade + 3 Artifact + 40 Block
    local r = Run.new({ seed = 42 }); local c = r:startBattle({ "spheric_guardian" })
    local sg = c.enemies[1]
    check("spheric_guardian_setup", Actor.getStatus(sg, "barricade") == 1 and Actor.getStatus(sg, "artifact") == 3 and sg.block == 40)

    -- Byrd: starts with Flight 3, 3 attack hits stun it
    local r2 = Run.new({ seed = 42 }); local c2 = r2:startBattle({ "byrd" })
    local byrd = c2.enemies[1]
    check("byrd_flight", Actor.getStatus(byrd, "flight") == 3)
    Actor.dealDamage(c2, c2.player, byrd, 4, false)
    Actor.dealDamage(c2, c2.player, byrd, 4, false)
    Actor.dealDamage(c2, c2.player, byrd, 4, false)
    check("byrd_stunned_after_3_hits", Actor.getStatus(byrd, "flight") == 0 and EnemyAI.currentIntent(byrd).id == "stunned")

    -- Bronze Automaton summons 2 Bronze Orbs on turn 1
    local r3 = Run.new({ seed = 42 }); r3.hp = 500; r3.maxHp = 500
    local c3 = r3:startBattle({ "automaton" })
    c3:endTurn()
    check("automaton_summoned_orbs", #c3.enemies == 3, #c3.enemies)
    -- Kill Automaton -> minions flee -> victory!
    Actor.dealDamage(c3, c3.player, c3.enemies[1], 999, true)
    check("automaton_death_minions_flee", c3:outcome() == "victory", c3:outcome())

    -- Awakened One Phase 1 -> Phase 2 rebirth
    local r4 = Run.new({ seed = 42 }); r4.hp = 500; r4.maxHp = 500
    local c4 = r4:startBattle({ "awakened_one" })
    local ao = c4.enemies[1]
    check("awakened_one_phase1", Actor.getStatus(ao, "unawakened") == 1 and Actor.getStatus(ao, "curiosity") == 1)
    Actor.dealDamage(c4, c4.player, ao, 500, true)
    check("awakened_one_half_dead", ao.halfDead == true and c4:outcome() == nil and EnemyAI.currentIntent(ao).id == "rebirth")
    c4:endTurn()
    check("awakened_one_reborn_phase2", ao.halfDead == false and ao.hp == ao.maxHp and Actor.getStatus(ao, "unawakened") == 0 and EnemyAI.currentIntent(ao).id == "dark_echo")

    -- Darkling Life Link: killing 1 of 3 triggers halfDead regrow, killing all 3 wins
    local r5 = Run.new({ seed = 42 }); r5.hp = 500; r5.maxHp = 500
    local c5 = r5:startBattle("3 Darklings")
    Actor.dealDamage(c5, c5.player, c5.enemies[1], 500, true)
    check("darkling_half_dead", c5.enemies[1].halfDead == true and c5:outcome() == nil)
    Actor.dealDamage(c5, c5.player, c5.enemies[2], 500, true)
    Actor.dealDamage(c5, c5.player, c5.enemies[3], 500, true)
    check("darkling_all_dead_wins", c5:outcome() == "victory", c5:outcome())

    -- Time Eater 12-card Time Warp triggers strength +2 and forces turn end
    local r6 = Run.new({ seed = 42 }); r6.hp = 500; r6.maxHp = 500
    local c6 = r6:startBattle({ "time_eater" })
    local te = c6.enemies[1]
    for i = 1, 12 do
        EnemyAI.onCardPlayed(c6, { type = "attack" })
    end
    check("time_eater_warp", te.statuses.time_warp == 0 and Actor.getStatus(te, "strength") == 2 and c6.forceEndPlayerTurn == true)

    local warpBattle = r6:startBattle({ "time_eater" })
    warpBattle.enemies[1].statuses.time_warp = 11
    local purity = warpBattle:createCard("purity")
    table.insert(warpBattle.hand, 1, purity)
    check("time_warp_waits_for_last_cards_choice", warpBattle:playCard(1) and warpBattle.turn == 1
        and warpBattle.queue:isSuspended() and warpBattle.forceEndPlayerTurn)
    check("time_warp_resumes_after_choice", warpBattle:resolveChoice({}) and warpBattle.turn == 2
        and not warpBattle.forceEndPlayerTurn and warpBattle.player.hp < warpBattle.player.maxHp)
    local enemyDamage, nextTurn
    for index, event in ipairs(warpBattle.events) do
        if event.source == warpBattle.enemies[1].id and event.kind == "damage" then enemyDamage = index
        elseif event.kind == "turn_start" and event.turn == 2 then nextTurn = index end
    end
    check("time_warp_enemy_actions_precede_next_player_turn", enemyDamage and nextTurn and enemyDamage < nextTurn)

    -- Giant Head Slow & Transient Shifting/Fading
    local r7 = Run.new({ seed = 42 }); local c7 = r7:startBattle({ "giant_head" })
    check("giant_head_slow", c7.enemies[1].statuses.slow == 0)
    EnemyAI.onCardPlayed(c7, { type = "attack" })
    check("giant_head_slow_inc", c7.enemies[1].statuses.slow == 1)

    local r8 = Run.new({ seed = 42 }); r8.hp = 999; r8.maxHp = 999
    local c8 = r8:startBattle({ "transient" })
    local tr = c8.enemies[1]
    Actor.dealDamage(c8, c8.player, tr, 20, true)
    check("transient_shifting", Actor.getStatus(tr, "strength") == -20 and tr.shiftingGainBack == 20)

    -- Exploder explodes on turn 3
    local r9 = Run.new({ seed = 42 }); r9.hp = 500; r9.maxHp = 500
    local c9 = r9:startBattle({ "exploder" })
    c9:endTurn(); c9:endTurn(); c9:endTurn()
    check("exploder_exploded", c9.enemies[1].hp == 0 and c9:outcome() == "victory")
end

-- 2. Cards & Effects coverage check (all ops in compiled DataCards)
do
    local missingOps = {}
    local cardCount = 0
    for cid, def in pairs(DataCards.byId) do
        cardCount = cardCount + 1
        local function scan(list)
            for _, eff in ipairs(list or {}) do
                if eff.op and not Effects.supports(eff.op) then
                    missingOps[eff.op] = cid
                end
                if eff["then"] then scan(eff["then"]) end
                if eff["else"] then scan(eff["else"]) end
            end
        end
        scan(def.effects)
        if def.upgrade then scan(def.upgrade.effects) end
    end
    local missingCount = 0
    for op in pairs(missingOps) do missingCount = missingCount + 1; print("MISSING CARD OP:", op) end
    check("all_card_ops_supported", missingCount == 0, "cards=" .. cardCount .. " missing=" .. missingCount)
    check("card_count_matches_build", cardCount == (isDual and 207 or 132), cardCount)
end

-- A played card must drive actual outcomes, not merely register a supported effect op.
do
    local function fixture()
        local dummy = {
            id = "target",
            hp = 500,
            intents = { { id = "wait", kind = "buff", effects = {} } },
        }
        local combat = Combat.new({ seed = 42, drawPerTurn = 0, energyPerTurn = 5, enemies = { dummy, dummy } })
        return combat:start()
    end
    local function add(combat, id, upgraded, pile)
        local card = combat:createCard(id, { upgraded = upgraded })
        local target = combat[pile or "hand"]
        target[#target + 1] = card
        return card
    end
    local function play(combat, id, upgraded, target)
        add(combat, id, upgraded)
        return combat:playCard(#combat.hand, target)
    end
    local function status(combat, id)
        return Actor.getStatus(combat.player, id)
    end

    local c = fixture()
    check("panache_arms_without_counting_itself", play(c, "panache") and status(c, "panache") == 5)
    check("upgraded_panache_stacks_existing_damage", play(c, "panache", true)
        and status(c, "panache") == 4 and c.player.panacheDamage == 24)
    for _ = 1, 3 do assert(play(c, "good_instincts")) end
    check("panache_waits_for_fifth_card", c.enemies[1].hp == 500 and status(c, "panache") == 1)
    check("panache_deals_group_damage_and_resets", play(c, "good_instincts")
        and c.enemies[1].hp == 476 and c.enemies[2].hp == 476 and status(c, "panache") == 5)
    assert(play(c, "good_instincts"))
    check("panache_resets_on_new_turn", c:endTurn() and status(c, "panache") == 5)

    c = fixture()
    check("bomb_has_three_turns", play(c, "the_bomb") and status(c, "colorless_bomb") == 3)
    check("bomb_waits_then_ticks", c:endTurn() and status(c, "colorless_bomb") == 2 and c.enemies[1].hp == 500)
    assert(play(c, "the_bomb", true))
    assert(c:endTurn())
    check("bombs_keep_independent_timers", c:endTurn() and status(c, "colorless_bomb") == 1 and c.enemies[1].hp == 460)
    check("upgraded_bomb_triggers_once", c:endTurn() and status(c, "colorless_bomb") == 0
        and c.enemies[1].hp == 410 and c.enemies[2].hp == 410 and c:endTurn() and c.enemies[1].hp == 410)

    c = fixture()
    assert(play(c, "sadistic_nature", true))
    Actor.applyStatus(c, c.enemies[2], "artifact", 1, c.enemies[2], true)
    check("sadistic_uses_compiled_status_and_real_debuff", play(c, "blind", true)
        and c.enemies[1].hp == 493 and c.enemies[2].hp == 500 and Actor.getStatus(c.enemies[2], "artifact") == 0)

    c = fixture()
    assert(play(c, "magnetism", true))
    check("magnetism_generates_non_healing_colorless", c:endTurn() and #c.hand == 1
        and DataCards.byId[c.hand[1].cardId].class == "colorless" and not DataCards.byId[c.hand[1].cardId].healing)

    c = fixture()
    assert(play(c, "mayhem", true))
    assert(play(c, "mayhem", true))
    add(c, "swift_strike", false, "draw")
    add(c, "swift_strike", false, "draw")
    check("mayhem_plays_each_card_once_free", c:endTurn() and c.energy == 5 and #c.discard == 2
        and c.enemies[1].hp + c.enemies[2].hp == 986)

    c = fixture()
    for _ = 1, 5 do add(c, "defend", false, "discard") end
    check("upgraded_deep_breath_draws_exactly_twice", play(c, "deep_breath", true) and #c.hand == 2 and #c.draw == 3)
    local mindBlast = add(c, "mind_blast", true)
    check("mind_blast_preview_matches_damage", Cards.preview(c, mindBlast).damage == 3
        and c:playCard(#c.hand, 1) and c.enemies[1].hp == 497)

    c = fixture()
    local first = add(c, "defend")
    for _ = 1, 5 do add(c, "defend") end
    local last = add(c, "strike")
    assert(play(c, "purity", true))
    local candidates = c:choiceCandidates()
    local request = c.queue:getPendingChoice()
    check("purity_choices_hold_real_uids", request.min == 0 and request.max == 5
        and candidates[1].uid == first.uid and candidates[7].uid == last.uid)
    check("invalid_choice_does_not_dispose_any_candidate", not c:resolveChoice({1, 1}) and #c.hand == 7 and #c.exhaust == 0)
    check("purity_exhausts_only_selected_cards", c:resolveChoice({1, 7}) and #c.hand == 5 and #c.exhaust == 3
        and c.exhaust[1] == last and c.exhaust[2] == first and not c.queue:getPendingChoice())
    assert(play(c, "forethought", true))
    check("different_choices_get_different_ids", c.queue:getPendingChoice().id ~= request.id)
    check("optional_forethought_can_skip", c:resolveChoice({}) and #c.hand == 5 and not c.queue:getPendingChoice())

    c = fixture()
    local strike = add(c, "strike", false, "draw")
    add(c, "defend", false, "draw")
    assert(play(c, "secret_weapon"))
    local selected = c:choiceCandidates()
    check("secret_weapon_only_offers_matching_cards", #selected == 1 and selected[1].uid == strike.uid
        and not c:resolveChoice({2}) and c:resolveChoice({selected[1].index}) and c.hand[1] == strike)
    check("secret_weapon_with_no_eligible_candidate_finishes", play(c, "secret_weapon") and not c.queue:getPendingChoice())

    c = fixture()
    add(c, "void", false, "draw")
    check("void_applies_energy_loss_on_real_draw", c:drawCards(1) == 1 and c.energy == 4)

    local run = Run.new({ seed = 42 })
    run.deck = {}
    local dagger = run:obtainCard("ritual_dagger", true)
    local battle = run:startBattle({ "jaw_worm" })
    battle.enemies[1].hp = 10
    check("ritual_dagger_permanent_uid_kill", battle.hand[1].uid == dagger.uid and battle:playCard(1, 1)
        and battle:outcome() == "victory")
    run:syncAfterBattle(battle)
    local nextBattle = run:startBattle({ "jaw_worm" })
    check("ritual_dagger_growth_survives_next_battle", nextBattle.hand[1].uid == dagger.uid
        and dagger.damageBonus == 5 and Cards.preview(nextBattle, nextBattle.hand[1]).damage == 20)
end

-- 3. Relics coverage check (every compiled DataRelics entry registered!)
do
    local missingRelics = {}
    local totalRelics = 0
    for rid in pairs(DataRelics.byId) do
        totalRelics = totalRelics + 1
        if not Relics.get(rid) then
            missingRelics[#missingRelics + 1] = rid
        end
    end
    check("all_compiled_relics_registered", #missingRelics == 0, "total=" .. totalRelics .. " missing=" .. table.concat(missingRelics, ","))

    -- Functional relic hooks: Strike Dummy, Paper Frog, Omamori, Molten Egg, Ceramic Fish, Bloody Idol, Ginger, Turnip
    local r = Run.new({ seed = 55 })
    r:obtainRelic("omamori")
    local curseRes = r:obtainCard("doubt")
    check("omamori_blocks_curse", curseRes == nil and r.relicCounters.omamori == 1)
    r:obtainRelic("molten_egg")
    r:obtainRelic("ceramic_fish")
    local gBefore = r.gold
    local cInst = r:obtainCard("cleave")
    check("molten_egg_and_ceramic_fish", cInst.upgraded == true and r.gold == gBefore + 9)
    r:obtainRelic("bloody_idol")
    r.hp = 40
    r:gainGold(20)
    check("bloody_idol_heals_on_gold", r.hp == 45)
end

-- 4. Potions coverage (33 default / 36 dual) + in-combat & out-of-combat
do
    local poolCount = 0
    for pid, pdef in pairs(DataPotions.byId) do
        poolCount = poolCount + 1
        check("potion_lookup_" .. pid, Potions.lookup(DataPotions, pid) ~= nil)
        for _, eff in ipairs(pdef.effects or {}) do
            local ok = Effects.supports(eff.op) or eff.op == "generatePotions" or eff.op == "essenceOfDarkness" or eff.op == "channelDarkAllSlots"
            check("potion_op_" .. pid .. "_" .. eff.op, ok)
        end
    end
    check("potion_count_matches_flag", (isDual and poolCount == 36) or (not isDual and poolCount == 33), poolCount)

    -- Outside-combat potions: Fruit Juice, Blood Potion, Entropic Brew + Sacred Bark + Toy Ornithopter
    local r = Run.new({ seed = 77 })
    r:obtainRelic("sacred_bark")
    r:obtainRelic("toy_ornithopter")
    r.hp = 40
    r:obtainPotion("fruit_juice")
    local okFj = r:usePotionOutsideCombat(1)
    check("fruit_juice_sacred_bark_ornithopter", okFj and r.maxHp == 90 and r.hp == 55, "max=" .. r.maxHp .. " hp=" .. r.hp)
    r:obtainPotion("blood_potion")
    local okBp = r:usePotionOutsideCombat(1)
    -- 40% of 90 = 36 + 5 ornithopter = 41 -> capped at 90
    check("blood_potion_outside_combat", okBp and r.hp == 90, r.hp)
    r:obtainPotion("entropic_brew")
    local okEb = r:usePotionOutsideCombat(1)
    check("entropic_brew_fills_slots", okEb and r.potions[1] ~= nil and r.potions[2] ~= nil and r.potions[3] ~= nil)

    if isDual then
        local rd = Run.new({ seed = 88, character = "defect" })
        rd:obtainPotion("focus_potion")
        rd:obtainPotion("potion_of_capacity")
        rd:obtainPotion("essence_of_darkness")
        local cd = rd:startBattle({ "jaw_worm" })
        check("defect_focus_potion", cd:usePotion(1) and Actor.getStatus(cd.player, "focus") == 2)
        check("defect_capacity_potion", cd:usePotion(2) and cd.orbs.slots == 5)
        check("defect_darkness_potion", cd:usePotion(3) and #cd.orbs.balls == 5)
    end
end

-- 5. Rooms (Combat Rewards, Shop, Campfire, Treasure Chest)
do
    -- Combat Rewards + Question Card + Singing Bowl + Golden Idol + White Beast Statue + Black Star
    local r = Run.new({ seed = 123 })
    r:obtainRelic("question_card")
    r:obtainRelic("singing_bowl")
    r:obtainRelic("golden_idol")
    r:obtainRelic("white_beast_statue")
    r:obtainRelic("black_star")
    local rew = Rooms.createCombatRewards(r, { tier = "elite" })
    check("rewards_question_card_4_cards", #rew.cardBundles[1].cards == 4)
    check("rewards_white_beast_potion", rew.potion ~= nil)
    check("rewards_black_star_2_relics", #rew.relics == 2)
    local hpBefore = r.maxHp
    check("rewards_singing_bowl", Rooms.singingBowl(r, rew, 1) and r.maxHp == hpBefore + 2)
    check("rewards_claim_gold", Rooms.claimGold(r, rew))
    check("rewards_claim_potion", Rooms.claimPotion(r, rew))
    check("rewards_claim_relics", Rooms.claimRelic(r, rew, 1) and Rooms.claimRelic(r, rew, 2))

    -- Shop + Meal Ticket + Membership Card + Courier + Smiling Mask + Maw Bank
    local rs = Run.new({ seed = 234 })
    rs.hp = 50; rs.gold = 1000
    rs:obtainRelic("meal_ticket")
    rs:obtainRelic("membership_card")
    rs:obtainRelic("courier")
    rs:obtainRelic("smiling_mask")
    rs:obtainRelic("maw_bank")
    local shop = Rooms.createShop(rs)
    check("shop_meal_ticket_heal", rs.hp == 65)
    check("shop_inventory_counts", #shop.cards == 7 and #shop.relics == 3 and #shop.potions == 3)
    check("shop_smiling_mask_50", shop.purgePrice == 50)
    local origCard = shop.cards[1].cardId
    local okBuy = Rooms.buyShopCard(rs, shop, 1)
    check("shop_courier_restock_and_maw_bank_off", okBuy and shop.cards[1].sold == false and rs.relicCounters.maw_bank_active == false)
    check("shop_purge_card", Rooms.purgeShopCard(rs, shop, rs.deck[1].uid) and shop.purgeUsed == true)

    -- Campfire: Rest + Regal Pillow + Dream Catcher + Eternal Feather + Smith + Dig + Lift + Toke
    local rc = Run.new({ seed = 345 })
    rc.hp = 30
    rc:obtainRelic("regal_pillow")
    rc:obtainRelic("dream_catcher")
    rc:obtainRelic("eternal_feather")
    rc:obtainRelic("shovel")
    rc:obtainRelic("girya")
    rc:obtainRelic("peace_pipe")
    local camp = Rooms.createCampfire(rc)
    check("camp_eternal_feather", rc.hp == 36) -- 10 cards -> 2*3 = 6 heal
    check("camp_actions_available", camp.canRest and camp.canSmith and camp.canDig and camp.canLift and camp.canToke)
    local okRest, restRes = Rooms.campRest(rc, camp)
    check("camp_rest_pillow_dream_catcher", okRest and restRes.healed == 39 and restRes.dreamCatcherReward ~= nil)
    local camp2 = Rooms.createCampfire(rc)
    check("camp_lift_girya", Rooms.campLift(rc, camp2) and rc.relicCounters.girya == 1)
    local camp3 = Rooms.createCampfire(rc)
    check("camp_dig_shovel", Rooms.campDig(rc, camp3))

    -- Treasure Chest: Matryoshka + Cursed Key + N'loth's Mask
    local rt = Run.new({ seed = 456 })
    rt:obtainRelic("matryoshka")
    rt:obtainRelic("cursed_key")
    local chest = Rooms.createTreasure(rt, "medium")
    Rooms.openTreasure(rt, chest)
    check("treasure_matryoshka_2_relics", #chest.relics == 2 and rt.relicCounters.matryoshka == 1)
    check("treasure_cursed_key_adds_curse", chest.curseAdded ~= nil)
    check("treasure_claim_relics", Rooms.claimTreasureRelic(rt, chest, 1) and Rooms.claimTreasureRelic(rt, chest, 2))
end

-- 6. Neow & ALL 49 Act 1-3 Events
do
    local evList = Events.listRegistered()
    check("all_49_events_registered", #evList == 49, #evList)
    for eid in pairs(DataEvents.byId) do
        check("compiled_event_registered_" .. eid, Events.get(eid) ~= nil)
    end
    -- Neow fresh run (2 blessings) & boss-cleared run (4 blessings + boss swap)
    local rn = Run.new({ seed = 789 })
    rn:openNeow(0)
    assert(rn:chooseEvent("continue"))
    local opts0 = Events.options(rn, rn.activeEvent)
    check("neow_fresh_2_choices", #opts0 == 2, #opts0)
    check("neow_choose_lament", rn:chooseEvent("reward_1") and rn:hasRelic("neows_lament"))
    local rn2 = Run.new({ seed = 790 })
    rn2:openNeow(1)
    assert(rn2:chooseEvent("continue"))
    local opts1 = Events.options(rn2, rn2.activeEvent)
    check("neow_boss_4_choices", #opts1 == 4, #opts1)
    check("neow_boss_swap", rn2:chooseEvent("reward_4") and not rn2:hasRelic("burning_blood"))

    -- Exercise every single one of the 49 events!
    for _, eid in ipairs(evList) do
        local re = Run.new({ seed = 900 })
        re.gold = 500
        re:obtainPotion("fire_potion")
        re:obtainRelic("golden_idol")
        re:obtainRelic("red_mask")
        re:obtainRelic("blood_vial")
        re.activeEvent = Events.create(re, eid)
        re.phase = "event"
        local spec = Events.get(eid)
        local c1 = spec.choices[1]
        local payload
        local choiceKind = Events.cardChoiceKind(re.activeEvent, c1)
        if choiceKind then
            for index = #re.deck, 1, -1 do
                local card = re.deck[index]
                if Events.cardChoiceEligible(re, re.activeEvent, card, choiceKind) then
                    payload = { cardUid = card.uid }
                    break
                end
            end
            assert(payload, "event fixture requires an eligible card: " .. eid)
        end
        local ok, res = re:chooseEvent(c1, payload)
        check("event_exec_" .. eid, ok == true and res ~= nil, tostring(res))
    end
end

-- 7. Achievements (16 default / 19 dual)
do
    local active = Achievements.activeCatalog({ ineffaCharacter = isDual })
    check("achievement_catalog_count", (isDual and #active == 19) or (not isDual and #active == 16), #active)
    local tracker = Achievements.newTracker(nil, { ineffaCharacter = isDual })
    local r = Run.new({ seed = 111, character = "ironclad", ascension = 14, achievements = tracker, features = { ineffaCharacter = isDual } })
    -- Trim deck to 5 common/basic cards for Minimalist + Common Sense + One Relic + Speed Climber + A1/A10/A14
    while #r.deck > 5 do table.remove(r.deck) end
    r.stats.elapsedSeconds = 600
    local c = r:startBattle({ "guardian" }, { tier = "boss" })
    c.player.block = 999
    Actor.applyStatus(c, c.player, "strength", 55, c.player)
    c.energy = 10
    c:_sampleMilestones()
    Actor.dealDamage(c, c.player, c.enemies[1], 9999, true)
    r:syncAfterBattle(c)
    check("ach_combat_unlocked", tracker.unlocked.boss_act1_slayer and tracker.unlocked.perfect_boss and tracker.unlocked.turn1_boss
        and tracker.unlocked.barricaded and tracker.unlocked.juggernaut_str and tracker.unlocked.plasma_energy)
    r.act = 3
    r:finish("victory")
    check("ach_run_victory_unlocked", tracker.unlocked.first_victory_ironclad and tracker.unlocked.minimalist
        and tracker.unlocked.common_sense and tracker.unlocked.one_relic and tracker.unlocked.speed_climber
        and tracker.unlocked.ascend_0 and tracker.unlocked.ascend_10 and tracker.unlocked.ascend_14)
end

-- 8. Full Act 1 -> Act 2 -> Act 3 progression + Ascension A1-A14 + TASK-53 Opt-in Persistence Codec
do
    local r = Run.new({ seed = 2026, character = "ironclad", ascension = 14 })
    check("a14_starting_rules", r.maxHp == 75 and r.hp == 68 and r.potionSlots == 2 and #r.deck == 11)
    -- saveEnabled=false MUST reject serializeRun / deserializeRun
    local snapDisabled, errDisabled = Run.serializeRun(r)
    check("save_disabled_rejects_serialize", snapDisabled == nil and errDisabled == "save_disabled")

    -- Act 1 -> Act 2 -> Act 3 map & healing transitions
    r.hp = 20
    local ok2, act2 = r:advanceAct()
    check("advance_act2_a14_heal", ok2 and act2 == 2 and r.map.act == 2 and r.hp == 20 + math.floor((75 - 20) * 0.75 + 0.5))
    local ok3, act3 = r:advanceAct()
    check("advance_act3", ok3 and act3 == 3 and r.map.act == 3)
    local enc3 = r:pickEncounter("boss")
    check("act3_boss_encounter", enc3 ~= nil and enc3.tier == "boss")

    -- TASK-53 Persistence Codec with saveEnabled = true
    local rs = Run.new({ seed = 3030, character = "ironclad", ascension = 10, saveEnabled = true })
    rs:gainGold(123)
    rs:obtainRelic("vajra")
    rs:obtainPotion("fire_potion")
    local firstNodes = rs:availableNodes()
    rs:enterNode(firstNodes[1].id)
    local snap, serr = Run.serializeRun(rs)
    check("save_enabled_serialize_ok", snap ~= nil and type(snap.fingerprint) == "string" and #snap.fingerprint == 8, serr)
    local restored, derr = Run.deserializeRun(snap, { saveEnabled = true })
    check("save_enabled_deserialize_ok", restored ~= nil and restored.gold == rs.gold and #restored.deck == #rs.deck
        and restored:hasRelic("vajra") and restored.potions[1] == "fire_potion" and restored.map.currentNodeId == rs.map.currentNodeId, derr)
    -- Tampering with gold must fail fingerprint check!
    snap.gold = snap.gold + 999
    local tampered, terr = Run.deserializeRun(snap, { saveEnabled = true })
    check("save_tamper_rejected", tampered == nil and terr == "checkpoint_fingerprint_mismatch", terr)
end

print(string.format("RESULT: passed=%d failed=%d", passed, failed))
if failed > 0 then
    error("domain_suite failed: " .. tostring(failed) .. " assertions")
end
