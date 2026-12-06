-- Typed command validator & dispatcher for Project Reborn.
-- Executes REAL domain/ (Run, Combat, Cards, Potions, Actor) against compiled content/.
-- UI ONLY submits commands through this module; UI NEVER mutates domain state directly.
-- Zero lazy require() calls; strictly adheres to app -> domain -> content DAG.

local Session = require("app.session")
local PlayerAttacks = require("app.player_attacks")
local Run = require("domain.run")
local Cards = require("domain.cards")
local Relics = require("domain.relics")
local Potions = require("domain.potions")
local Actor = require("domain.actor")
local Rooms = require("domain.rooms")
local Events = require("domain.events")
local Achievements = require("domain.achievements")

local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")
local DataEvents = require("content.data_events")

local DIRTY = Session.DIRTY
local bitOr = Session.bitOr

local Commands = {}

local function isTable(v)
    return v == nil or type(v) == "table"
end

local function isPositiveInt(v)
    return type(v) == "number" and v == math.floor(v) and v >= 1
end

local function isBusySettling(session)
    return session.settlementState == "saving" or session.settlementState == "settling"
end

local function firstLivingEnemyIndex(battle)
    for i = 1, #(battle.enemies or {}) do
        if Actor.isActive(battle.enemies[i]) then
            return i
        end
    end
    return nil
end

local function defaultCatalogs(session)
    local c = session.content or {}
    return {
        cards = c.cards or DataCards,
        enemies = c.enemies or DataEnemies,
        relics = c.relics or DataRelics,
        potions = c.potions or DataPotions,
    }
end

local function resolveEncounter(catalogs, payload)
    if type(payload.enemies) == "table" and #payload.enemies > 0 then
        return payload.enemies
    end
    local encId = payload.encounterId or "jaw_solo"
    local enemiesCat = catalogs.enemies
    if type(enemiesCat) == "table" and type(enemiesCat.encounters) == "table" then
        local enc = enemiesCat.encounters[encId]
        if enc and type(enc.enemies) == "table" and #enc.enemies > 0 then
            return enc
        end
        if enc and type(enc.pool) == "table" and #enc.pool > 0 then
            local list = {}
            local count = enc.count or 2
            for i = 1, count do
                list[i] = enc.pool[((i - 1) % #enc.pool) + 1]
            end
            return { enemies = list, tier = enc.tier or payload.tier or "normal" }
        end
    end
    if type(enemiesCat) == "table" and enemiesCat.byId and enemiesCat.byId[encId] then
        return { encId }
    end
    return { "jaw_worm" }
end

-- Capture block before the domain transaction so a fully absorbed final point can still break a guard.
local function blockBeforeAction(battle)
    local block = { [battle.player.id] = battle.player.block }
    for _, enemy in ipairs(battle.enemies) do block[enemy.id] = enemy.block end
    return block
end

local enemySounds = {
    bite = "hit_bite", nip = "hit_bite", peck = "hit_pierce", stab = "hit_pierce", spike = "hit_pierce",
    claw = "hit_slash", blade = "hit_slash", spin = "hit_crescent", whip = "hit_slash",
    ram = "hit_blunt", dive = "hit_blunt", crush = "hit_geo", flame = "hit_projectile",
    acid = "hit_projectile", beam = "hit_lightning", hex = "hit_dark", drain = "hit_dark", blast = "hit_area",
}

local function emitVfxFromEvents(session, battle, startIndex, block)
    local enemyIntent, actingEnemy
    local enemiesByUid, attackOrder, attackCount = {}, {}, 0
    for _, actor in ipairs(battle.enemies) do
        -- Older summoned dagger instances retain the public encounter alias in definitionId.
        enemiesByUid[actor.id] = actor.definitionId == "dagger" and "snake_dagger" or actor.definitionId
    end
    local grouped, latestImpact, emitted = {}, {}, 0
    for i = startIndex + 1, #battle.events do
        local ev = battle.events[i]
        local style, sound, amount, enemyStyle, enemyId
        local absorbed, broke
        if ev.kind == "enemy_action" then
            enemyIntent, actingEnemy = ev.intent, ev.enemy
        elseif ev.kind == "enemy_died" then
            local receipt = latestImpact[ev.enemy]
            if receipt then receipt.enemyDied = true end
        elseif ev.kind == "block_reset" then
            block[ev.target] = ev.remaining or 0
        elseif ev.kind == "block" and ev.amount > 0 then
            block[ev.target] = ev.total
            style, sound, amount = "guard", "block_gain", ev.amount
        elseif ev.kind == "damage" and (ev.cardUid or (ev.amount or 0) > 0 or (ev.blocked or 0) > 0
            or (ev.source == actingEnemy and actingEnemy and ev.target == battle.player.id)) then
            absorbed = ev.blocked or 0
            broke = absorbed > 0 and absorbed == block[ev.target]
            block[ev.target] = math.max(0, (block[ev.target] or 0) - absorbed)
            style, sound, amount = "slash", "hit", ev.amount
            enemyId = enemiesByUid[ev.source]
            if ev.target == battle.player.id and (enemyId or ev.reason == "constricted") then
                local styles = DataEnemies.attackStyles[enemyId]
                if ev.reason == "thorns" or (enemyId == "guardian" and ev.fixed and ev.source ~= actingEnemy) then
                    enemyStyle = "spike"
                elseif ev.reason == "constricted" then
                    enemyStyle = "whip"
                elseif ev.source == actingEnemy then
                    enemyStyle = styles and styles[enemyIntent]
                end
                if enemyStyle then
                    style = enemyStyle == "bite" and "bite" or "enemyAttack"
                    sound = enemySounds[enemyStyle]
                end
            elseif ev.source == battle.player.id and ev.target ~= battle.player.id then
                style, sound = PlayerAttacks.classify(ev)
            end
            if broke then
                sound = "block_break"
            elseif absorbed > 0 and ev.amount == 0 then
                sound = "block_hit"
            end
        elseif ev.kind == "status_damage" and ev.reason == "poison" and ev.amount > 0 then
            style, sound, amount = "poison", "hit_dark", ev.amount
            absorbed = 0
        elseif ev.kind == "hp_loss" and ev.amount > 0 then
            style, sound, amount = "hpLoss", "hurt", ev.amount
            absorbed = 0
        elseif ev.kind == "orb_channel" or ev.kind == "orb_dark_growth" or
            (ev.kind == "orb_effect" and (ev.orb == "plasma" or ev.orb == "frost")) then
            style, amount = "charge", 0
        end
        if style then
            local target = ev.target or battle.player.id
            local key = table.concat({ tostring(ev.source), target, style, tostring(ev.cardUid), tostring(ev.reason), tostring(ev.orbMode), tostring(ev.orb), tostring(ev.index), tostring(style == "charge" and ev.seq) }, ":")
            if enemyStyle then key = key .. ":" .. enemyStyle .. ":" .. tostring(enemyIntent) end
            local cue = grouped[key]
            local repeated = style == "crescent" or (ev.cardUid and ev.source == battle.player.id)
                or ev.orbMode ~= nil
            if cue and (not repeated or cue.beat >= 4) then
                cue.amount = cue.amount + amount
                if amount > 0 then cue.noDamage = false end
            else
                local beat = cue and cue.beat + 1 or 1
                cue = session:pushVfxCue(style, target, amount, style == "bite" and 0.68 or style == "crescent" and 0.52 or 0.48)
                cue.sourceId, cue.sound = ev.source, sound
                cue.noDamage = ev.kind == "damage" and ev.amount == 0 and (ev.blocked or 0) == 0
                cue.cardUid, cue.cardId, cue.trigger = ev.cardUid, ev.cardId, ev.reason
                cue.orbMode, cue.hitAll, cue.orbGroup = ev.orbMode, ev.hitAll, ev.orbGroup
                cue.orbIndex = ev.orbIndex
                if style == "charge" then
                    cue.orbKind = ev.orb or "dark"
                    cue.orbIndex = ev.index or #ev.orbs.balls
                    cue.orbMode = ev.kind == "orb_channel" and "channel" or ev.evoke and "evoke" or "passive"
                end
                cue.beat, cue.delay = beat, (beat - 1) * (style == "crescent" and 0.40 or 0.20)
                grouped[key] = cue
                emitted = emitted + 1
            end
            if enemyStyle then
                local orderKey = ev.source or "status"
                if not attackOrder[orderKey] then
                    attackCount = attackCount + 1
                    attackOrder[orderKey] = attackCount
                end
                cue.delay = (attackOrder[orderKey] - 1) * 0.24
                cue.enemyStyle, cue.enemyIntent, cue.enemyId = enemyStyle, enemyIntent, enemyId
                cue.hitCount = (cue.hitCount or 0) + 1
                cue.heroDamageBeats = cue.heroDamageBeats or {}
                local visibleBeat = math.min(4, cue.hitCount)
                cue.heroDamageBeats[visibleBeat] = (cue.heroDamageBeats[visibleBeat] or 0) + amount
                cue.duration = (enemyStyle == "bite" and 0.68 or 0.62) + math.min(3, cue.hitCount - 1) * 0.13
            end
            if absorbed ~= nil then
                cue.suppressNumber = cue.amount == 0
                cue.contactBeats = cue.contactBeats or {}
                local beat = enemyStyle and math.min(4, cue.hitCount) or 1
                local receipt = cue.contactBeats[beat] or { amount = 0, blocked = 0 }
                receipt.amount = receipt.amount + amount
                receipt.blocked = receipt.blocked + absorbed
                receipt.breakGuard = receipt.breakGuard or broke
                if receipt.breakGuard then
                    receipt.sound = "block_break"
                elseif amount > 0 or absorbed > 0 then
                    receipt.sound = sound
                end
                cue.contactBeats[beat] = receipt
                if amount > 0 then latestImpact[target] = receipt end
            end
            if ev.orbGroup then
                cue.discharges = cue.discharges or {}
                cue.discharges[#cue.discharges + 1] = { group = ev.orbGroup, slot = ev.orbIndex,
                    target = ev.target, amount = ev.amount, seq = ev.seq }
            end
            if sound == "block_break" then cue.breakGuard, cue.sound = true, sound end
        end
    end
    return emitted
end

local function syncRunFromBattle(session, battle)
    local run = session.run
    if not run or not battle then
        return
    end
    if battle.player then
        run.hp = battle.player.hp
        run.maxHp = battle.player.maxHp
        run.gold = battle.player.gold or run.gold
    end
    if battle.potions then
        for s = 1, (run.potionSlots or 3) do
            run.potions[s] = battle.potions[s]
        end
    end
end

local handlers = {}
local createEventNode

function handlers.openCharSelect(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    session.pauseOpen = false
    session.exitOpen = false
    session:setScreen("char_select", DIRTY.MENU)
    return true, nil
end

function handlers.selectCharacter(session, payload)
    if type(payload) ~= "table" or type(payload.characterId) ~= "string" then
        return false, "invalid_character_id"
    end
    return session:setSelectedCharacter(payload.characterId)
end

function handlers.setAscension(session, payload)
    if type(payload) ~= "table" or type(payload.ascension) ~= "number" then
        return false, "invalid_ascension"
    end
    return session:setAscension(payload.ascension)
end

function handlers.setSeed(session, payload)
    if type(payload) ~= "table" or payload.seed == nil then
        return false, "invalid_seed"
    end
    return session:setSeed(payload.seed)
end

function handlers.startRun(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    payload = payload or {}
    if payload.characterId ~= nil then
        local ok, err = session:setSelectedCharacter(payload.characterId)
        if not ok then
            return false, err
        end
    end
    if payload.ascension ~= nil then
        local ok, err = session:setAscension(payload.ascension)
        if not ok then
            return false, err
        end
    end
    if payload.seed ~= nil then
        local ok, err = session:setSeed(payload.seed)
        if not ok then
            return false, err
        end
    end

    session.runSerial = session.runSerial + 1
    session.settlementState = "idle"
    session.settlementVictory = nil
    session.settlementNeedsSave = false
    session.settlementError = nil
    session.pauseOpen = false
    session.exitOpen = false
    session.relicsOpen = false
    session.settingsOpen = false
    session.mapScroll = 0
    session.battle = nil
    session.battleChoice = nil
    session.node = nil
    session.vfxQueue = {}

    local catalogs = defaultCatalogs(session)
    local run = Run.new({
        character = Session.toDomainCharacter(session.selectedCharacter),
        ascension = session.ascension,
        seed = session.seed,
        catalogs = catalogs,
        features = {
            ineffaCharacter = session.flags.ineffaCharacter,
            saveEnabled = session.flags.saveEnabled,
        },
    })
    if type(payload.potions) == "table" then
        for i = 1, #payload.potions do
            run:obtainPotion(payload.potions[i])
        end
    end
    if type(payload.extraCards) == "table" then
        for i = 1, #payload.extraCards do
            run:obtainCard(payload.extraCards[i])
        end
    end
    session.run = run

    if type(payload.enterBattle) == "table" then
        return handlers.startBattle(session, payload.enterBattle)
    end

    if payload.openingBlessing == true then
        local ok, err = run:beginNeow()
        if not ok then return false, err end
        session.node = createEventNode(run, { eventState = run.activeEvent })
        session:setScreen("node", bitOr(DIRTY.NODE, DIRTY.HUD))
        return true, session.run
    end

    session:setScreen("map", bitOr(DIRTY.MAP, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, session.run
end

-- =========================================================================
-- Room / Event / Achievement Delegation Helpers
-- =========================================================================

local function resolveAchievementMeta(id, flags)
    local cat = Achievements.activeCatalog({ ineffaCharacter = flags and flags.ineffaCharacter == true })
    for i = 1, #cat do
        if cat[i].id == id then
            return cat[i]
        end
    end
    return { id = id, name = id, description = "" }
end

local function evaluateAchievements(session, trigger, ctx)
    if not session then
        return
    end
    if not session.achievementTracker then
        session.achievementTracker = Achievements.newTracker(session.achievements and session.achievements.unlocked, {
            ineffaCharacter = session.flags and session.flags.ineffaCharacter == true,
        })
    end
    local tracker = session.achievementTracker
    local unlocked = nil
    if trigger == "combat_victory" and ctx and ctx.combat then
        unlocked = Achievements.evaluateCombat(tracker, session.run, ctx.combat)
    elseif trigger == "run_victory" then
        unlocked = Achievements.evaluateRunVictory(tracker, session.run, function(cid)
            return Cards.lookup(session.run and session.run.cardCatalog, cid)
        end)
    end
    if type(unlocked) == "table" then
        for i = 1, #unlocked do
            local entry = unlocked[i]
            if type(entry) == "string" then
                session:pushAchievement(resolveAchievementMeta(entry, session.flags))
            elseif type(entry) == "table" and entry.id then
                session:pushAchievement(entry)
            end
        end
    end
end

local function createRewardNode(run, opts)
    opts = opts or {}
    local state = Rooms.createCombatRewards(run, opts)
    state.kind = "reward"
    if opts.gold ~= nil then
        state.gold = opts.gold
        state.goldClaimed = opts.gold <= 0
    end
    if opts.includePotion == true and not state.potion then
        local selected = Potions.sampleSource(run.streams.potionRng, run.character)
        state.potion = {
            id = selected.id,
            sourceId = selected.sourceId,
            rarity = selected.rarity,
            resolved = false,
            result = false,
        }
        state.potionClaimed = false
    end
    return state
end

local function createShopNode(run, opts)
    local state = Rooms.createShop(run, opts or {})
    state.kind = "shop"
    return state
end

local function createCampNode(run)
    local state = Rooms.createCampfire(run)
    state.kind = "camp"
    return state
end

local function openingOptionLabel(state, choiceId)
    if choiceId == "continue" then return "聆听祝福" end
    if choiceId == "leave" then return "接受祝福" end
    local index = tonumber(choiceId:match("^reward_(%d+)$"))
    local reward = index and state.rewards and state.rewards[index]
    if reward and reward.type == "THREE_ENEMY_KILL" then return "前三场战斗的敌人仅有 1 点生命" end
    if reward and reward.type == "TEN_PERCENT_HP_BONUS" then
        return "最大生命值 +" .. tostring(state.hpBonus)
    end
end

local function syncEventOptions(run, node)
    local raw = Events.options(run, node.eventState)
    local options = {}
    for i = 1, #raw do
        local o = raw[i]
        local cid = o.choice or o.id
        local label = node.eventId == "neow" and openingOptionLabel(node.eventState, cid)
        local cardChoice = Events.cardChoiceKind(node.eventState, cid)
        local eligible = not cardChoice
        if cardChoice then
            for _, card in ipairs(run.deck or {}) do
                if Events.cardChoiceEligible(run, node.eventState, card, cardChoice) then
                    eligible = true
                    break
                end
            end
        end
        options[i] = {
            id = cid,
            label = o.label or label or (cid == "leave" and "离开" or ("选择：" .. tostring(cid))),
            enabled = o.enabled ~= false and eligible,
            reason = o.reason or not eligible and "无符合条件的牌" or nil,
            cardChoice = cardChoice,
        }
    end
    node.options = options
end

createEventNode = function(run, opts)
    opts = opts or {}
    local eventState = opts.eventState or Events.create(run, opts.eventId or Events.pickForAct(run))
    local eventId = eventState.id
    local def = DataEvents.byId and DataEvents.byId[eventId]
    local node = {
        kind = "event",
        eventId = eventId,
        eventState = eventState,
        title = eventId == "neow" and "高塔恩赐" or (def and (def.originalId or def.id)) or eventId,
        body = eventId == "neow" and "登塔之前，请在神像前选择一项祝福。"
            or (def and def.copy and def.copy.intro) or "旅途中遇到了一处神秘遗迹。",
        options = {},
        resolved = eventState.completed == true,
        resultText = nil,
    }
    syncEventOptions(run, node)
    return node
end

local function createTreasureNode(run, opts)
    local state = Rooms.createTreasure(run, (opts or {}).tier)
    state.kind = "treasure"
    return state
end

local function showBattle(session, battle)
    session.battle = battle
    session.battleChoice = nil
    session.node = nil
    session.pauseOpen = false
    session.exitOpen = false
    session.vfxQueue = {}
    session:setScreen("battle")
    return true, battle
end

function handlers.chooseMapNode(session, payload)
    if type(payload) ~= "table" or type(payload.nodeId) ~= "string" then
        return false, "invalid_node_id"
    end
    if not session.run or isBusySettling(session) then
        return false, "no_active_run"
    end
    if payload.autoEnter == false then
        local ok, nodeOrErr = session.run:chooseNode(payload.nodeId)
        if not ok then return false, nodeOrErr end
        session:markDirty(bitOr(DIRTY.MAP, DIRTY.HUD))
        return true, nodeOrErr
    end

    if session.screen ~= "map" or Session.hasModalOverlay(session) then return false, "map_input_blocked" end
    if session.mapReturnScreen ~= nil then return false, "map_preview_only" end
    local ok, room = session.run:enterNode(payload.nodeId, payload)
    if not ok then return false, room end
    if room.combat then return showBattle(session, room.combat) end
    if room.event then
        session.node = createEventNode(session.run, { eventState = room.event })
    else
        session.node = room.room
        session.node.kind = room.roomType
    end
    session:setScreen("node")
    return true, session.node
end

function handlers.startBattle(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    if not session.run then
        return false, "no_active_run"
    end
    payload = payload or {}

    if type(payload.act) == "number" and payload.act >= 1 and payload.act <= 3 then
        session.run.act = payload.act
    end
    if type(payload.potions) == "table" then
        session.run.potions = {}
        for i = 1, #payload.potions do
            session.run:obtainPotion(payload.potions[i])
        end
    end

    local catalogs = defaultCatalogs(session)
    local encounter = resolveEncounter(catalogs, payload)
    local combat = session.run:startBattle(encounter, {
        tier = payload.tier or "normal",
    })
    if type(payload.drawTo) == "number" and payload.drawTo > #combat.hand then
        combat:drawCards(payload.drawTo - #combat.hand)
    end
    if type(payload.playerStatuses) == "table" then
        for statusId, stacks in pairs(payload.playerStatuses) do
            Actor.applyStatus(combat, combat.player, statusId, stacks, combat.player, true)
        end
    end
    if type(payload.enemyStatuses) == "table" then
        for enemyIdx, statusMap in pairs(payload.enemyStatuses) do
            local enemy = combat.enemies[enemyIdx]
            if enemy and type(statusMap) == "table" then
                for statusId, stacks in pairs(statusMap) do
                    Actor.applyStatus(combat, enemy, statusId, stacks, combat.player, true)
                end
            end
        end
    end
    return showBattle(session, combat)
end

function handlers.playCard(session, payload)
    if type(payload) ~= "table" or not isPositiveInt(payload.handIndex) or payload.handIndex > 10 then
        return false, "invalid_hand_index"
    end
    if session.screen ~= "battle" or not session.battle then
        return false, "not_in_battle"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end
    if payload.targetIndex ~= nil and not isPositiveInt(payload.targetIndex) then
        return false, "invalid_target_index"
    end

    local battle = session.battle
    if type(battle.outcome) == "function" and battle:outcome() ~= nil then
        return false, "battle_ended"
    end

    local card = battle.hand and battle.hand[payload.handIndex]
    if not card then
        return false, "card_not_found"
    end
    local targetIdx = payload.targetIndex
    if targetIdx == nil then
        local def = Cards.resolveDef(battle.cardCatalog, card)
        if Cards.needsTarget(def) then
            targetIdx = firstLivingEnemyIndex(battle)
        end
    end

    local evStart = #(battle.events or {})
    local block = blockBeforeAction(battle)
    local ok, err = battle:playCard(payload.handIndex, targetIdx)
    if not ok then
        return false, err or "play_card_failed"
    end
    syncRunFromBattle(session, battle)

    local emitted = emitVfxFromEvents(session, battle, evStart, block)
    if emitted == 0 then
        session:pushVfxCue("shard", "hero", 0, 0.25)
    end

    local dirty = bitOr(DIRTY.HUD, bitOr(DIRTY.HAND, DIRTY.ENEMIES))
    if battle.orbs and (battle.orbs.slots or 0) > 0 then
        dirty = bitOr(dirty, DIRTY.ORBS)
    end
    session:markDirty(dirty)
    return true, nil
end

function handlers.usePotion(session, payload)
    if type(payload) ~= "table" or not isPositiveInt(payload.slotIndex) or payload.slotIndex > 3 then
        return false, "invalid_potion_slot"
    end
    if session.screen ~= "battle" or not session.battle or not session.run then
        return false, "not_in_battle"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end

    local battle = session.battle
    if type(battle.outcome) == "function" and battle:outcome() ~= nil then
        return false, "battle_ended"
    end

    local potionId = battle.potions and battle.potions[payload.slotIndex]
    if not potionId then
        return false, "empty_potion_slot"
    end
    local targetIdx = payload.targetIndex
    if targetIdx == nil then
        local def = Potions.lookup(battle.potionCatalog, potionId)
        if Potions.needsTarget(def) then
            targetIdx = firstLivingEnemyIndex(battle)
        end
    end

    local evStart = #(battle.events or {})
    local block = blockBeforeAction(battle)
    local ok, err = battle:usePotion(payload.slotIndex, targetIdx)
    if not ok then
        return false, err or "use_potion_failed"
    end
    syncRunFromBattle(session, battle)

    local emitted = emitVfxFromEvents(session, battle, evStart, block)
    if emitted == 0 then
        session:pushVfxCue("shard", "hero", 0, 0.25)
    end

    local dirty = bitOr(DIRTY.POTIONS, bitOr(DIRTY.HUD, bitOr(DIRTY.ENEMIES, DIRTY.HAND)))
    if battle.orbs and (battle.orbs.slots or 0) > 0 then
        dirty = bitOr(dirty, DIRTY.ORBS)
    end
    session:markDirty(dirty)
    return true, nil
end

function handlers.discardPotion(session, payload)
    if type(payload) ~= "table" or not isPositiveInt(payload.slotIndex) or payload.slotIndex > 3 then
        return false, "invalid_potion_slot"
    end
    if not session.run then
        return false, "no_active_run"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end

    local ok, err
    if session.battle and type(session.battle.discardPotion) == "function" then
        ok, err = session.battle:discardPotion(payload.slotIndex)
        if ok then
            syncRunFromBattle(session, session.battle)
        end
    else
        ok, err = session.run:discardPotion(payload.slotIndex)
    end
    if not ok then
        return false, err or "discard_potion_failed"
    end
    session:markDirty(DIRTY.POTIONS)
    return true, nil
end

function handlers.endTurn(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if session.screen ~= "battle" or not session.battle then
        return false, "not_in_battle"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end

    local battle = session.battle
    if type(battle.outcome) == "function" and battle:outcome() ~= nil then
        return false, "battle_ended"
    end

    local evStart = #(battle.events or {})
    local block = blockBeforeAction(battle)
    local ok, err = battle:endTurn()
    if not ok then
        return false, err or "end_turn_failed"
    end
    syncRunFromBattle(session, battle)

    emitVfxFromEvents(session, battle, evStart, block)

    local dirty = bitOr(DIRTY.HUD, bitOr(DIRTY.HAND, DIRTY.ENEMIES))
    if battle.orbs and (battle.orbs.slots or 0) > 0 then
        dirty = bitOr(dirty, DIRTY.ORBS)
    end
    session:markDirty(dirty)
    return true, nil
end

function handlers.resolveChoice(session, payload)
    if type(payload) ~= "table" or (payload.choiceId == nil and payload.choiceIndex == nil and payload.selection == nil) then
        return false, "invalid_choice"
    end
    if session.screen ~= "node" and session.screen ~= "map" and session.screen ~= "battle" then
        return false, "no_choice_screen"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end

    if session.screen == "battle" and session.battle and type(session.battle.resolveChoice) == "function" then
        local battle = session.battle
        local startIndex, block = #battle.events, blockBeforeAction(battle)
        local ok, err = battle:resolveChoice(payload.selection or payload.choiceIndex)
        if not ok then
            return false, err or "resolve_choice_failed"
        end
        session.battleChoice = nil
        syncRunFromBattle(session, battle)
        emitVfxFromEvents(session, battle, startIndex, block)
        session:markDirty(bitOr(DIRTY.HUD, bitOr(DIRTY.HAND, DIRTY.ENEMIES)))
        return true, nil
    end

    session.node = nil
    if session.screen == "node" then
        session:setScreen("map", bitOr(DIRTY.MENU, DIRTY.HUD))
    else
        session:markDirty(bitOr(DIRTY.HUD, DIRTY.MENU))
    end
    return true, nil
end

local function currentBattleChoice(session, payload)
    local pending = session:pendingBattleChoice()
    if type(payload) ~= "table" or not pending or payload.choiceId ~= pending.id then
        return nil
    end
    return pending
end

local function battleChoiceSelection(session, pending)
    local choice = session.battleChoice
    if not choice or choice.id ~= pending.id then
        choice = { id = pending.id, page = 1, selected = {} }
        session.battleChoice = choice
    end
    return choice
end

function handlers.toggleBattleChoice(session, payload)
    local pending = currentBattleChoice(session, payload)
    if not pending then return false, "stale_battle_choice" end
    local candidates = session.battle:choiceCandidates()
    for _, candidate in ipairs(candidates) do
        if candidate.index == payload.index then
            local choice = battleChoiceSelection(session, pending)
            if choice.selected[payload.index] then
                choice.selected[payload.index] = nil
            elseif pending.max == 1 then
                choice.selected = { [payload.index] = true }
            else
                local count = 0
                for _ in pairs(choice.selected) do count = count + 1 end
                if count >= (pending.max or #candidates) then return false, "choice_limit_reached" end
                choice.selected[payload.index] = true
            end
            session:markDirty(DIRTY.HAND)
            return true, nil
        end
    end
    return false, "ineligible_battle_choice"
end

function handlers.setBattleChoicePage(session, payload)
    local pending = currentBattleChoice(session, payload)
    if not pending then return false, "stale_battle_choice" end
    if payload.delta ~= -1 and payload.delta ~= 1 then return false, "invalid_choice_page_delta" end
    local choice = battleChoiceSelection(session, pending)
    local pages = math.max(1, math.ceil(#session.battle:choiceCandidates() / Session.BATTLE_CHOICE_PAGE_SIZE))
    choice.page = math.max(1, math.min(pages, choice.page + payload.delta))
    session:markDirty(DIRTY.HAND)
    return true, nil
end

function handlers.confirmBattleChoice(session, payload)
    local pending = currentBattleChoice(session, payload)
    if not pending then return false, "stale_battle_choice" end
    local choice = session.battleChoice
    local indices = {}
    if payload.skip ~= true and choice and choice.id == pending.id then
        for index in pairs(choice.selected) do indices[#indices + 1] = index end
        table.sort(indices)
    end
    return handlers.resolveChoice(session, { selection = indices })
end

function handlers.setQualityTier(session, payload)
    if type(payload) ~= "table" or type(payload.tier) ~= "string" then
        return false, "invalid_quality_tier"
    end
    return session:setQualityTier(payload.tier)
end

function handlers.togglePause(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    local nextOpen
    if payload and payload.open ~= nil then
        if type(payload.open) ~= "boolean" then
            return false, "invalid_pause_flag"
        end
        nextOpen = payload.open
    else
        nextOpen = not session.pauseOpen
    end
    session:setPauseOpen(nextOpen)
    return true, nextOpen
end

function handlers.openExit(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    session:setExitOpen(true)
    return true, nil
end

function handlers.confirmExit(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.exitOpen then
        return false, "exit_not_open"
    end
    payload = payload or {}
    if payload.mode == "save_only" then
        return session:requestExitPersistence()
    end
    if session.run ~= nil then
        if type(session.run.abandon) == "function" and session.run.result == nil then
            session.run:abandon()
        end
        return session:requestSettle(false, {
            requireSave = payload.requireSave,
            timeout = payload.timeout,
        })
    end
    return session:requestExitPersistence()
end

function handlers.cancelExit(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if session.settlementState == "saving" then
        return false, "save_in_progress"
    end
    session:setExitOpen(false)
    return true, nil
end

function handlers.reenterRun(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run then
        return false, "no_active_run"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    session.pauseOpen = false
    session.exitOpen = false
    local target = session.battle and "battle" or "map"
    session:setScreen(target)
    return true, target
end

function handlers.returnToMenu(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    session:_completeExitToMenu()
    return true, nil
end

function handlers.requestSettle(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    payload = payload or {}
    if type(payload.victory) ~= "boolean" then
        return false, "invalid_victory_flag"
    end
    return session:requestSettle(payload.victory, {
        requireSave = payload.requireSave,
        timeout = payload.timeout,
    })
end

-- =========================================================================
-- Phase 2 Map, Act Transition, Reward, Shop, Camp, Event, Treasure Handlers
-- =========================================================================

local function findDeckCardByPayload(run, payload)
    local deck = run and run.deck or {}
    if type(payload) ~= "table" then
        return nil, nil
    end
    local idx = payload.cardIdx or payload.idx or payload.index
    if isPositiveInt(idx) and deck[idx] then
        return idx, deck[idx]
    end
    if payload.uid ~= nil then
        for i = 1, #deck do
            if deck[i].uid == payload.uid then
                return i, deck[i]
            end
        end
    end
    return nil, nil
end

local function enterScreenDirty(session, nextScreen, dirtyBits)
    if not session:setScreen(nextScreen, dirtyBits) then
        session:markDirty(dirtyBits)
    end
end

local function leaveRoomToMap(session)
    session.node = nil
    if session.run then
        local run = session.run
        run:leaveRoom()
        if run.hp <= 0 then
            run:finish("defeat")
            return session:requestSettle(false)
        end
        if run.act == Run.MAX_ACT and run.map.currentNodeId and run.floor == run.map.terminalFloor then
            return handlers.advanceAct(session, {})
        end
    end
    enterScreenDirty(session, "map", bitOr(DIRTY.MAP, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, "map"
end

function handlers.scrollMap(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    if payload.value ~= nil then
        return session:setMapScroll(payload.value, true)
    end
    if payload.delta ~= nil then
        return session:setMapScroll(payload.delta, false)
    end
    return false, "invalid_scroll"
end

function handlers.advanceAct(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run or isBusySettling(session) then
        return false, "no_active_run"
    end
    local run = session.run
    local okOrResult, nextAct = run:advanceAct()
    if run.phase == "victory" or (type(okOrResult) == "table" and okOrResult.outcome == "victory") then
        evaluateAchievements(session, "run_victory", { run = run })
        session.node = nil
        session.battle = nil
        return session:requestSettle(true)
    end
    session.node = nil
    session.battle = nil
    session.mapScroll = 0
    evaluateAchievements(session, "act_advance", { act = nextAct or run.act })
    enterScreenDirty(session, "map", bitOr(DIRTY.MAP, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, nextAct or run.act
end

function handlers.enterRoom(session, payload)
    if type(payload) ~= "table" or type(payload.kind) ~= "string" then
        return false, "invalid_room_kind"
    end
    if not session.run or isBusySettling(session) then
        return false, "no_active_run"
    end
    local kind = payload.kind
    local run = session.run
    if kind == "reward" then
        run.phase = "reward"
        session.node = createRewardNode(run, payload)
    elseif kind == "shop" then
        run.phase = "shop"
        session.node = createShopNode(run, payload)
    elseif kind == "camp" then
        run.phase = "camp"
        session.node = createCampNode(run, payload)
    elseif kind == "event" then
        run.phase = "event"
        session.node = createEventNode(run, payload)
    elseif kind == "treasure" then
        run.phase = "treasure"
        session.node = createTreasureNode(run, payload)
    else
        return false, "unsupported_room_kind"
    end
    session.battle = nil
    session.pauseOpen = false
    session.exitOpen = false
    enterScreenDirty(session, "node", bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, session.node
end

function handlers.openRewards(session, payload, deferFinalVictory)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run or isBusySettling(session) then
        return false, "no_active_run"
    end
    payload = payload or {}
    local run = session.run
    local prevBattle = session.battle
    local tier = payload.tier
    local allEscaped, stolenGold, eventRewards
    if prevBattle then
        tier = tier or prevBattle.tier
        local outcome = type(prevBattle.outcome) == "function" and prevBattle:outcome() or nil
        if outcome == "victory" and run.activeCombat == prevBattle then
            run:syncAfterBattle(prevBattle, { deferFinalVictory = deferFinalVictory })
            allEscaped = run.lastResult.allEnemiesEscaped
            stolenGold = prevBattle.stolenGoldReward
            eventRewards = prevBattle.eventRewards
        else
            syncRunFromBattle(session, prevBattle)
            run.activeCombat = nil
        end
        session.battle = nil
    end
    evaluateAchievements(session, "combat_victory", { tier = tier or "normal", combat = prevBattle })
    run.phase = "reward"
    session.node = createRewardNode(run, {
        tier = tier or "normal",
        gold = payload.gold,
        cards = payload.cards,
        relics = payload.relics,
        potions = payload.potions,
        includePotion = payload.includePotion,
        allEscaped = allEscaped,
        stolenGold = stolenGold,
        eventRewards = eventRewards,
    })
    enterScreenDirty(session, "node", bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, session.node
end

function handlers.finishBattle(session, payload)
    if not isTable(payload) then return false, "invalid_payload" end
    local run, battle = session.run, session.battle
    if session.screen ~= "battle" or not run or not battle or run.activeCombat ~= battle then
        return false, "not_in_battle"
    end
    if Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "input_blocked"
    end
    local outcome = battle:outcome()
    if outcome == "victory" then
        -- The final boss precedes the last room on the formal three-act route.
        return handlers.openRewards(session, {}, true)
    end
    if outcome == "defeat" or outcome == "escaped" then
        run:syncAfterBattle(battle)
        session.battle = nil
        if outcome == "escaped" then return leaveRoomToMap(session) end
        return session:requestSettle(false)
    end
    return false, "battle_unfinished"
end

function handlers.claimRewardGold(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "reward" then
        return false, "not_in_rewards"
    end
    if node.goldClaimed or (node.gold or 0) <= 0 then
        return false, "gold_already_claimed"
    end
    local ok, err = Rooms.claimGold(session.run, node)
    if not ok then
        return false, err or "claim_gold_failed"
    end
    session:markDirty(bitOr(DIRTY.NODE, DIRTY.HUD))
    return true, nil
end

function handlers.claimRewardCard(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local idx = payload.idx or payload.index
    if not isPositiveInt(idx) then
        return false, "invalid_card_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "reward" then
        return false, "not_in_rewards"
    end
    local bundleIdx = payload.bundleIdx or 1
    local ok, err = Rooms.claimCard(session.run, node, bundleIdx, idx)
    if not ok then
        return false, err or "claim_card_failed"
    end
    node.cardClaimed = true
    node.statusText = "已将卡牌加入牌组"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.DECK)))
    return true, nil
end

function handlers.skipRewardCard(session, payload)
    local node = session.node
    if type(payload) ~= "table" or not isPositiveInt(payload.bundleIdx) then
        return false, "invalid_reward_bundle"
    end
    if session.screen ~= "node" or not node or node.kind ~= "reward" or Session.hasModalOverlay(session) then
        return false, "not_in_rewards"
    end
    local ok, err = Rooms.skipCard(node, payload.bundleIdx)
    if not ok then return false, err end
    node.statusText = "已跳过这组选牌"
    session:markDirty(DIRTY.NODE)
    return true
end

function handlers.claimRewardRelic(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    payload = payload or {}
    local idx = payload.idx or payload.index or 1
    if not isPositiveInt(idx) then
        return false, "invalid_relic_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "reward" then
        return false, "not_in_rewards"
    end
    local entry = node.relics and node.relics[idx]
    if not entry or (type(entry) == "table" and entry.claimed) then
        return false, "relic_not_available"
    end
    local ok, err = Rooms.claimRelic(session.run, node, idx)
    if not ok then
        return false, err or "claim_relic_failed"
    end
    node.statusText = "已获得遗物"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.RELICS)))
    return true, nil
end

function handlers.claimRewardPotion(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    payload = payload or {}
    local idx = payload.idx or payload.index or 1
    if not isPositiveInt(idx) then
        return false, "invalid_potion_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "reward" then
        return false, "not_in_rewards"
    end
    if node.potion == nil then
        return false, "potion_not_available"
    end
    local ok, err = Rooms.claimPotion(session.run, node)
    if not ok then
        return false, err or "claim_potion_failed"
    end
    node.statusText = "已领取药水"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, nil
end

function handlers.skipRewards(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.node or session.node.kind ~= "reward" then
        return false, "not_in_rewards"
    end
    return leaveRoomToMap(session)
end

-- Shop handlers
function handlers.buyShopCard(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local idx = payload.idx or payload.index
    if not isPositiveInt(idx) then
        return false, "invalid_card_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "shop" then
        return false, "not_in_shop"
    end
    local item = node.cards and node.cards[idx]
    if not item or item.sold then
        return false, "item_unavailable"
    end
    if (session.run.gold or 0) < (item.price or 50) then
        return false, "insufficient_gold"
    end
    local ok, err = Rooms.buyShopCard(session.run, node, idx)
    if not ok then
        return false, err or "buy_card_failed"
    end
    node.statusText = "眼光不错。"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.DECK)))
    return true, nil
end

function handlers.buyShopRelic(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local idx = payload.idx or payload.index
    if not isPositiveInt(idx) then
        return false, "invalid_relic_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "shop" then
        return false, "not_in_shop"
    end
    local item = node.relics and node.relics[idx]
    if not item or item.sold then
        return false, "item_unavailable"
    end
    if (session.run.gold or 0) < (item.price or 150) then
        return false, "insufficient_gold"
    end
    local ok, err = Rooms.buyShopRelic(session.run, node, idx)
    if not ok then
        return false, err or "buy_relic_failed"
    end
    node.statusText = "眼光不错。"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.RELICS)))
    return true, nil
end

function handlers.buyShopPotion(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local idx = payload.idx or payload.index
    if not isPositiveInt(idx) then
        return false, "invalid_potion_index"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "shop" then
        return false, "not_in_shop"
    end
    local item = node.potions and node.potions[idx]
    if not item or item.sold then
        return false, "item_unavailable"
    end
    if (session.run.gold or 0) < (item.price or 50) then
        return false, "insufficient_gold"
    end
    local ok, err = Rooms.buyShopPotion(session.run, node, idx)
    if not ok then
        return false, err or "buy_potion_failed"
    end
    node.statusText = "眼光不错。"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.POTIONS)))
    return true, nil
end

function handlers.removeShopCard(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "shop" then
        return false, "not_in_shop"
    end
    if node.purgeUsed then
        return false, "purge_already_used"
    end
    local cost = node.purgePrice or node.purgeCost or 75
    if (session.run.gold or 0) < cost then
        return false, "insufficient_gold"
    end
    local idx, card = findDeckCardByPayload(session.run, payload)
    if not idx or not card then
        return false, "card_not_found"
    end
    local ok, err = Rooms.purgeShopCard(session.run, node, card.uid)
    if not ok then
        return false, err or "remove_card_failed"
    end
    node.statusText = "已移除一张卡牌"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.DECK)))
    return true, nil
end

function handlers.leaveShop(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.node or session.node.kind ~= "shop" then
        return false, "not_in_shop"
    end
    return leaveRoomToMap(session)
end

-- Campfire handlers
function handlers.campRest(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    if node.used or node.acted then
        return false, "camp_already_used"
    end
    if session.run:hasRelic("coffee_dripper") then
        return false, "blocked_by_coffee_dripper"
    end
    local ok, err = Rooms.campRest(session.run, node)
    if not ok then
        return false, err or "camp_rest_failed"
    end
    node.acted = true
    node.resultText = "你在营火旁休息片刻，回复了生命。"
    node.statusText = "已休息"
    session:markDirty(bitOr(DIRTY.NODE, DIRTY.HUD))
    return true, nil
end

function handlers.campSmith(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    if node.used or node.acted then
        return false, "camp_already_used"
    end
    if session.run:hasRelic("fusion_hammer") then
        return false, "blocked_by_fusion_hammer"
    end
    local idx, card = findDeckCardByPayload(session.run, payload)
    if not idx or not card then
        return false, "card_not_found"
    end
    local ok, err = Rooms.campSmith(session.run, node, card.uid)
    if not ok then
        return false, err or "camp_smith_failed"
    end
    node.acted = true
    node.resultText = "你借着炭火锻造强化了一张卡牌。"
    node.statusText = "锻造完成"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.DECK)))
    return true, nil
end

function handlers.campDig(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    if node.used or node.acted then
        return false, "camp_already_used"
    end
    if not session.run:hasRelic("shovel") then
        return false, "missing_shovel"
    end
    local ok, err = Rooms.campDig(session.run, node)
    if not ok then
        return false, err or "camp_dig_failed"
    end
    node.acted = true
    node.resultText = "你从泥土中挖出了一件遗物！"
    node.statusText = "挖掘完成"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.RELICS)))
    return true, nil
end

function handlers.campLift(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    if node.used or node.acted then
        return false, "camp_already_used"
    end
    if not session.run:hasRelic("girya") then
        return false, "missing_girya"
    end
    local lifts = (session.run.relicCounters and session.run.relicCounters.girya) or 0
    if lifts >= 3 then
        return false, "girya_maxed"
    end
    local ok, err = Rooms.campLift(session.run, node)
    if not ok then
        return false, err or "camp_lift_failed"
    end
    node.acted = true
    node.resultText = "你在营火旁锻炼体魄，战斗起始力量 +1！"
    node.statusText = "锻炼完成"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.RELICS)))
    return true, nil
end

function handlers.campToke(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    if node.used or node.acted then
        return false, "camp_already_used"
    end
    if not session.run:hasRelic("peace_pipe") then
        return false, "missing_peace_pipe"
    end
    local idx, card = findDeckCardByPayload(session.run, payload)
    if not idx or not card then
        return false, "card_not_found"
    end
    local ok, err = Rooms.campToke(session.run, node, card.uid)
    if not ok then
        return false, err or "camp_toke_failed"
    end
    node.acted = true
    node.resultText = "你在烟雾中舍弃了一张卡牌。"
    node.statusText = "移除完成"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.DECK)))
    return true, nil
end

function handlers.leaveCamp(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.node or session.node.kind ~= "camp" then
        return false, "not_in_camp"
    end
    return leaveRoomToMap(session)
end

-- Event handlers
function handlers.chooseEventOption(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "event" then
        return false, "not_in_event"
    end
    if node.resolved then
        return false, "event_already_resolved"
    end
    local optIdx = payload.optIdx or payload.optionIndex or payload.index
    if not isPositiveInt(optIdx) and type(payload.choiceId) == "string" then
        for i, o in ipairs(node.options or {}) do
            if o.id == payload.choiceId then
                optIdx = i
                break
            end
        end
    end
    if not isPositiveInt(optIdx) then
        return false, "invalid_option_index"
    end
    local opt = node.options and node.options[optIdx]
    if not opt or opt.enabled == false then
        return false, "option_unavailable"
    end

    local run = session.run
    local ok, res
    local domainEvent = run.activeEvent == node.eventState
    if domainEvent then
        ok, res = run:chooseEvent(opt.id, payload)
    else
        ok, res = Events.choose(run, node.eventState, opt.id, payload)
    end
    if not ok then
        return false, res or "event_option_failed"
    end
    if type(res) == "table" and res.startCombat then
        local combat = domainEvent and run.activeCombat or run:startBattle(res.startCombat, { eventRewards = res })
        return showBattle(session, combat)
    end
    node.resolved = node.eventState.completed == true
    node.resultText = (type(res) == "table" and res.text) or "你做出了抉择，继续前行。"
    node.statusText = node.resolved and "事件已结算" or "请继续选择"
    syncEventOptions(session.run, node)
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, bitOr(DIRTY.DECK, DIRTY.RELICS))))
    return true, nil
end

function handlers.leaveEvent(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.node or session.node.kind ~= "event" then
        return false, "not_in_event"
    end
    return leaveRoomToMap(session)
end

-- Treasure Chest handlers
function handlers.openChest(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    local node = session.node
    if not session.run or not node or node.kind ~= "treasure" then
        return false, "not_in_treasure"
    end
    if node.opened then
        return false, "chest_already_opened"
    end
    local ok, err = Rooms.openTreasure(session.run, node)
    if not ok then
        return false, err or "open_chest_failed"
    end
    if node.roomKind == "boss_treasure" then
        node.statusText = "请选择一件遗物，也可跳过。"
        session:markDirty(DIRTY.NODE)
        return true, nil
    end
    local gainedParts = {}
    if (node.gold or 0) > 0 and not node.goldClaimed then
        Rooms.claimTreasureGold(session.run, node)
        gainedParts[#gainedParts + 1] = tostring(node.gold) .. " 金币"
    end
    for i, entry in ipairs(node.relics or {}) do
        if type(entry) == "table" and not entry.claimed then
            Rooms.claimTreasureRelic(session.run, node, i)
            local rdef = Relics.lookup(session.run.relicCatalog, entry.id)
            gainedParts[#gainedParts + 1] = (rdef and rdef.name) or tostring(entry.id)
        end
    end
    node.resultText = #gainedParts > 0 and ("开启宝箱获得：" .. table.concat(gainedParts, "、")) or "宝箱空空如也。"
    node.statusText = "已开启"
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, bitOr(DIRTY.RELICS, DIRTY.DECK))))
    return true, nil
end

function handlers.claimBossTreasure(session, payload)
    if type(payload) ~= "table" or not isPositiveInt(payload.idx) then return false, "invalid_boss_relic_choice" end
    local run, node = session.run, session.node
    if session.screen ~= "node" or not run or not node or node.roomKind ~= "boss_treasure" or not node.opened then
        return false, "boss_chest_not_open"
    end
    local ok, err = Rooms.claimBossTreasure(run, node, payload.idx)
    if not ok then return false, err end
    local relic = Relics.lookup(run.relicCatalog, node.chosenRelic)
    node.statusText = "已领取遗物"
    node.resultText = (relic and relic.name) or node.chosenRelic
    session:markDirty(bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.RELICS)))
    return true, nil
end

function handlers.leaveChest(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.node or session.node.kind ~= "treasure" then
        return false, "not_in_treasure"
    end
    local node = session.node
    if node.roomKind == "boss_treasure" and not node.complete then
        local ok, err = Rooms.claimBossTreasure(session.run, node, 0)
        if not ok then return false, err end
    end
    return leaveRoomToMap(session)
end

-- =========================================================================
-- Phase 2 Deck Browser, Relic Gallery, Settings/Audio & Achievements
-- =========================================================================

local BATTLE_DECK_PILES = { draw = true, discard = true, exhaust = true }

function handlers.openDeck(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run or isBusySettling(session) then
        return false, "cannot_open_deck"
    end
    payload = payload or {}
    if payload.pile ~= nil then
        if session.screen ~= "battle" or not session.battle or not BATTLE_DECK_PILES[payload.pile]
            or Session.hasModalOverlay(session) or session:pendingBattleChoice() then
            return false, "battle_pile_unavailable"
        end
        local browser = session.deckBrowser
        session.battleDeckPile = { id = payload.pile, previousBrowser = browser }
        local sortMode = payload.pile == "draw" and "name" or "obtain"
        session.deckBrowser = { filter = "all", sortMode = sortMode, page = 1, pageSize = browser.pageSize }
    elseif payload.filter ~= nil or payload.sortMode ~= nil or payload.page ~= nil or payload.upgradePreview ~= nil then
        local ok, err = session:setDeckBrowser({
            filter = payload.filter,
            sortMode = payload.sortMode,
            page = payload.page,
            upgradePreview = payload.upgradePreview,
        })
        if not ok then
            return false, err
        end
    end
    if session.screen == "deck" then
        return true, "unchanged"
    end
    session.returnScreen = session.screen
    session:setScreen("deck", bitOr(DIRTY.OVERLAY, DIRTY.DECK))
    return true, nil
end

local ROOM_CARD_ACTIONS = {
    removeShopCard = { room = "shop", select = "remove" },
    campSmith = { room = "camp", select = "upgrade" },
    campToke = { room = "camp", select = "remove" },
    chooseEventOption = { room = "event" },
}

function handlers.openRoomDeckChoice(session, payload)
    local node = session.node
    local action = type(payload) == "table" and ROOM_CARD_ACTIONS[payload.action]
    if not action or not session.run or session.screen ~= "node" or not node
        or node.kind ~= action.room or Session.hasModalOverlay(session) or isBusySettling(session) then
        return false, "room_card_choice_unavailable"
    end
    local option = node.options and node.options[payload.optIdx]
    local selectKind = action.select or option and option.enabled and option.cardChoice
    if not selectKind then return false, "room_card_choice_unavailable" end
    local browser = session.deckBrowser
    session.roomDeckChoice = {
        action = payload.action, kind = selectKind, optIdx = payload.optIdx, node = node,
        previousBrowser = browser,
    }
    session.deckBrowser = {
        filter = "all", sortMode = "obtain", page = 1, pageSize = browser.pageSize,
        upgradePreview = selectKind == "upgrade",
    }
    return handlers.openDeck(session, {})
end

local function roomChoiceCard(session, payload)
    local choice = session.roomDeckChoice
    if not choice or choice.node ~= session.node or session.screen ~= "deck" or not session.run
        or Session.hasModalOverlay(session) or isBusySettling(session) then
        return nil, "room_card_choice_unavailable"
    end
    local uid = payload and payload.uid or choice.selectedUid
    local _, card = findDeckCardByPayload(session.run, { uid = uid })
    local catalog = session.run.cardCatalog
    local eligible = card and (choice.kind == "any"
        or choice.kind == "upgrade" and Cards.canUpgrade(catalog, card)
        or choice.kind == "remove" and Cards.isRemovable(catalog, card))
    if eligible and choice.action == "chooseEventOption" then
        eligible = Events.cardChoiceEligible(session.run, choice.node.eventState, card, choice.kind)
    end
    if not eligible then return nil, "invalid_room_card_choice" end
    return choice, card.uid
end

function handlers.selectRoomDeckCard(session, payload)
    if type(payload) ~= "table" or payload.uid == nil then return false, "invalid_room_card_choice" end
    local choice, uid = roomChoiceCard(session, payload)
    if not choice then return false, uid end
    choice.selectedUid = uid
    session:markDirty(DIRTY.DECK)
    return true
end

function handlers.confirmRoomDeckChoice(session)
    local choice, uid = roomChoiceCard(session)
    if not choice then return false, uid end
    local ok, err = handlers[choice.action](session, { uid = uid, cardUid = uid, optIdx = choice.optIdx })
    if ok and session.screen == "deck" then handlers.closeDeck(session, {}) end
    if not ok then
        choice.error = err
        session:markDirty(DIRTY.DECK)
    end
    return ok, err
end

function handlers.setDeckSort(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local mode = payload.mode or payload.sortMode
    if mode == "obtain" and session.battleDeckPile and session.battleDeckPile.id == "draw" then
        return false, "draw_order_hidden"
    end
    if mode == nil and payload.filter == nil and payload.upgradePreview == nil then
        return false, "invalid_deck_sort"
    end
    return session:setDeckBrowser({
        sortMode = mode,
        filter = payload.filter,
        upgradePreview = payload.upgradePreview,
        page = payload.page,
    })
end

function handlers.setDeckPage(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local cur = (session.deckBrowser and session.deckBrowser.page) or 1
    local target = payload.page
    if target == nil and type(payload.delta) == "number" then
        target = math.max(1, cur + math.floor(payload.delta))
    end
    if not isPositiveInt(target) then
        return false, "invalid_deck_page"
    end
    return session:setDeckBrowser({ page = target })
end

function handlers.closeDeck(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if session.screen ~= "deck" then
        return false, "deck_not_open"
    end
    local prev = session.returnScreen or (session.battle and "battle" or (session.node and "node" or "map"))
    session.returnScreen = nil
    session:setScreen(prev)
    return true, prev
end

function handlers.openMap(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run or isBusySettling(session) or Session.hasModalOverlay(session) or session:pendingBattleChoice() then
        return false, "cannot_open_map"
    end
    if session.screen == "map" then
        return true, "unchanged"
    end
    session.mapReturnScreen = session.screen
    session:setScreen("map", bitOr(DIRTY.MAP, DIRTY.HUD))
    return true, nil
end

function handlers.closeMap(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if session.screen ~= "map" or not session.mapReturnScreen then
        return false, "map_preview_not_open"
    end
    local prev = session.mapReturnScreen
    session.mapReturnScreen = nil
    session:setScreen(prev)
    return true, prev
end

function handlers.openRelics(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.run or isBusySettling(session) then
        return false, "cannot_open_relics"
    end
    if payload and payload.selectedIndex ~= nil then
        local ok, err = session:selectRelic(payload.selectedIndex)
        if not ok then
            return false, err
        end
    end
    session:setRelicsOpen(true)
    return true, nil
end

function handlers.selectRelic(session, payload)
    if type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    local idx = payload.index or payload.idx
    return session:selectRelic(idx)
end

function handlers.closeRelics(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.relicsOpen then
        return false, "relics_not_open"
    end
    session:setRelicsOpen(false)
    return true, nil
end

function handlers.openSettings(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if isBusySettling(session) then
        return false, "settlement_in_progress"
    end
    session:setSettingsOpen(true)
    return true, nil
end

function handlers.closeSettings(session, payload)
    if not isTable(payload) then
        return false, "invalid_payload"
    end
    if not session.settingsOpen then
        return false, "settings_not_open"
    end
    session:setSettingsOpen(false)
    return true, nil
end

function handlers.setAudioVolume(session, payload)
    if type(payload) ~= "table" or type(payload.kind) ~= "string" then
        return false, "invalid_audio_payload"
    end
    local val = payload.val
    if val == nil then
        val = payload.value
    end
    return session:setAudioVolume(payload.kind, val)
end

function handlers.unlockAchievement(session, payload)
    if type(payload) ~= "table" or type(payload.id) ~= "string" then
        return false, "invalid_achievement"
    end
    local pushed = session:pushAchievement(payload)
    return true, pushed and "unlocked" or "already_unlocked"
end

function handlers.retrySettlement(session)
    return session:retrySettlement()
end

function handlers.cancelSettlement(session)
    return session:cancelSettlement()
end

Commands.KNOWN = {}
for name in pairs(handlers) do
    Commands.KNOWN[name] = true
end

function Commands.validate(commandName, payload)
    if type(commandName) ~= "string" or not handlers[commandName] then
        return false, "unknown_command"
    end
    if payload ~= nil and type(payload) ~= "table" then
        return false, "invalid_payload"
    end
    return true, nil
end

function Commands.dispatch(session, commandName, payload)
    if type(session) ~= "table" then
        return false, "invalid_session"
    end
    local valid, err = Commands.validate(commandName, payload)
    if not valid then
        return false, err
    end
    return handlers[commandName](session, payload)
end

return Commands
