-- Pure read-only ViewModel for Battle.
-- Projects REAL domain/combat.lua (:view()), Cards, Potions, Orbs, and REAL content/data_art.lua
-- exact primitive keys & counts (hero battle portrait, chapter battle scene, 42 monsters, 75+75 card icons).
-- Never mutates session or domain state. Zero lazy require() calls.

local Session = require("app.session")
local Cards = require("domain.cards")
local Potions = require("domain.potions")

local DataArt = require("content.data_art")

local VmBattle = {}

local MAX_HAND = 10
local MAX_POTIONS = 3

-- @FEATURE_START:ineffaCharacter
local DEFECT_CARD_ART_ALIAS = {
    strike_b = "strike_blue",
    defend_b = "defend_blue",
    strike = "strike_blue",
    defend = "defend_blue",
}
-- @FEATURE_END:ineffaCharacter

local function resolveCardArt(cardId, charId)
    local icons = DataArt and DataArt.cardIcons
    if not icons then
        return nil, 0
    end
-- @FEATURE_START:ineffaCharacter
    local isIneffa = (charId == "ineffa" or charId == "defect")
    if isIneffa and icons.defect and icons.defect.cards then
        local aliased = DEFECT_CARD_ART_ALIAS[cardId] or cardId
        local entry = icons.defect.cards[aliased] or icons.defect.cards[cardId]
        if entry then
            return "card_defect:" .. (icons.defect.cards[aliased] and aliased or cardId), entry.count or 0
        end
    end
-- @FEATURE_END:ineffaCharacter
    if icons.traveler and icons.traveler.cards then
        local entry = icons.traveler.cards[cardId]
        if entry then
            return "card_traveler:" .. cardId, entry.count or 0
        end
    end
-- @FEATURE_START:ineffaCharacter
    if icons.defect and icons.defect.cards then
        local aliased = DEFECT_CARD_ART_ALIAS[cardId] or cardId
        local entry = icons.defect.cards[aliased] or icons.defect.cards[cardId]
        if entry then
            return "card_defect:" .. (icons.defect.cards[aliased] and aliased or cardId), entry.count or 0
        end
    end
-- @FEATURE_END:ineffaCharacter
    return nil, 0
end

local function resolveMonsterArt(defId)
    if DataArt and DataArt.monsters and defId and DataArt.monsters[defId] then
        return "monster:" .. defId, DataArt.monsters[defId].count or 0
    end
    return nil, 0
end

local function copyStatuses(rawStatuses)
    local out = {}
    if type(rawStatuses) ~= "table" then
        return out
    end
    if #rawStatuses > 0 then
        for i = 1, #rawStatuses do
            local s = rawStatuses[i]
            if type(s) == "table" and (s.stacks or s.amount or 0) ~= 0 then
                out[#out + 1] = {
                    id = s.id or "unknown",
                    name = s.name or s.id or "",
                    stacks = s.stacks or s.amount or 0,
                    kind = s.kind or "buff",
                }
            end
        end
    else
        local keys = {}
        for k, v in pairs(rawStatuses) do
            if type(v) == "number" and v ~= 0 then
                keys[#keys + 1] = k
            elseif type(v) == "table" and (v.stacks or v.amount or 0) ~= 0 then
                keys[#keys + 1] = k
            end
        end
        table.sort(keys)
        for i = 1, #keys do
            local k = keys[i]
            local v = rawStatuses[k]
            if type(v) == "number" then
                out[#out + 1] = { id = k, name = k, stacks = v, kind = v > 0 and "buff" or "debuff" }
            else
                out[#out + 1] = {
                    id = v.id or k,
                    name = v.name or k,
                    stacks = v.stacks or v.amount or 0,
                    kind = v.kind or "buff",
                }
            end
        end
    end
    return out
end

local function formatCardPreview(preview, def)
    local parts = {}
    if type(preview.damage) == "number" and preview.damage > 0 then
        if type(preview.hits) == "string" or (type(preview.hits) == "number" and preview.hits > 1) then
            parts[#parts + 1] = "造成 " .. tostring(preview.damage) .. "x" .. tostring(preview.hits) .. " 伤害"
        else
            parts[#parts + 1] = "造成 " .. tostring(preview.damage) .. " 点伤害"
        end
    end
    if type(preview.block) == "number" and preview.block > 0 then
        parts[#parts + 1] = "获得 " .. tostring(preview.block) .. " 点格挡"
    end
    if #parts > 0 then
        return table.concat(parts, "，")
    end
    return (def and (def.text or def.description)) or ""
end

local function formatIntentLabel(intent)
    if type(intent) ~= "table" then
        return "待机"
    end
    local kind = intent.kind or "unknown"
    if intent.damage and intent.damage > 0 then
        local hits = intent.hits or 1
        if hits > 1 then
            return tostring(intent.damage) .. "x" .. tostring(hits)
        end
        return tostring(intent.damage)
    elseif kind == "defend" or (intent.block and intent.block > 0) then
        return "格挡"
    elseif kind == "buff" then
        return "强化"
    elseif kind == "debuff" then
        return "削弱"
    end
    return kind
end

local function cardTypeLabel(cardType)
    if cardType == "attack" then return "攻击" end
    if cardType == "skill" then return "技能" end
    if cardType == "power" then return "能力" end
    if cardType == "status" then return "状态" end
    if cardType == "curse" then return "诅咒" end
    return "卡牌"
end

function VmBattle.build(session, afterEvent)
    assert(type(session) == "table", "VmBattle.build requires session")
    local battle = session.battle
    local run = session.run
    local rawChar = (run and (run.character or run.characterId)) or session.selectedCharacter or "geo_traveler"
    local charId = Session.fromDomainCharacter(rawChar)
    local charSpec = Session.CHARACTERS[charId] or Session.CHARACTERS.geo_traveler

    if not battle then
        return {
            version = session.version,
            active = false,
            qualityTier = session.qualityTier,
            characterId = charId,
            hero = nil,
            orbs = { enabled = false, maxSlots = 0, slots = {} },
            hand = {},
            enemies = {},
            potions = {},
            piles = { drawCount = 0, discardCount = 0, exhaustCount = 0 },
            vfxCues = {},
            controls = { canEndTurn = false, canOpenDeck = false, canPause = true },
        }
    end

    local view = (type(battle.view) == "function") and battle:view() or nil
    local outcome = battle.outcome
    if type(outcome) == "function" then outcome = battle:outcome() end
    local player = (view and view.player) or battle.player or {}
    local heroStatuses = copyStatuses(player.statuses)
    local energy = (view and view.energy) or player.energy or battle.energy or 0
    local maxEnergy = (view and view.maxEnergy) or player.maxEnergy or battle.maxEnergy or 3
    local act = (run and run.act) or 1
    local floorNum = (run and run.floor) or 1

    local inputOpen = (session.screen == "battle")
        and not Session.hasModalOverlay(session)
        and (outcome == nil)
        and (session.settlementState == "idle")

    local choice = view and view.pendingChoice
    local returnChoice = inputOpen and choice and choice.kind == "hand_to_draw"
        and choice.min == 1 and choice.max == 1

    local hero = {
        id = charId,
        name = charSpec.name,
        hp = player.hp or (run and run.hp) or charSpec.maxHp,
        maxHp = player.maxHp or (run and run.maxHp) or charSpec.maxHp,
        block = player.block or 0,
        energy = energy,
        maxEnergy = maxEnergy,
        gold = player.gold or (run and run.gold) or 0,
        portraitKey = charSpec.battlePortrait,
        portraitPrimitives = charSpec.battlePrimitives,
        statuses = heroStatuses,
    }

    -- Orbs (Ineffa / Defect)
    local orbsView = view and view.orbs or nil
    local maxOrbSlots = (orbsView and orbsView.slots) or (battle.orbs and battle.orbs.slots) or charSpec.orbSlots or 0
    local orbBalls = (orbsView and orbsView.balls) or (battle.orbs and battle.orbs.balls) or {}
    local orbSlots = {}
    for i = 1, maxOrbSlots do
        local orb = orbBalls[i]
        if orb then
            orbSlots[i] = {
                index = i,
                empty = false,
                kind = orb.kind or "lightning",
                passive = orb.passive or 0,
                evoke = orb.evoke or 0,
            }
        else
            orbSlots[i] = {
                index = i,
                empty = true,
                kind = nil,
                passive = 0,
                evoke = 0,
            }
        end
    end

    -- Hand (capped at 10 cards)
    local rawHand = (view and view.hand) or battle.hand or {}
    local hand = {}
    local handLimit = math.min(#rawHand, MAX_HAND)
    for i = 1, handLimit do
        local entry = rawHand[i]
        local cid = entry.cardId or entry.id or "strike"
        local def = Cards.lookup(battle.cardCatalog, cid)
        local cost = entry.cost
        local unplayable = (cost == nil) or (entry.unplayable == true)
        local playable = inputOpen and (entry.playable == true)
        local cardType = entry.type or (def and def.type) or "attack"
        local iconKey, iconPrimitives = resolveCardArt(cid, charId)
        if not iconKey and DataArt.cardFallback then
            local kind = (cardType == "attack" or cardType == "power") and cardType or "skill"
            iconKey, iconPrimitives = "card_fallback:" .. kind, 1
        end
        local targetPreview = {}
        if entry.needsTarget and battle.hand and battle.hand[i] then
            for j, enemy in ipairs(battle.enemies or {}) do
                if (enemy.hp or 0) > 0 then
                    local aimed = Cards.preview(battle, battle.hand[i], enemy)
                    if aimed.damage then
                        targetPreview[j] = tostring(aimed.damage) .. ((aimed.hits or 1) ~= 1 and "×" .. tostring(aimed.hits) or "") .. " 伤害"
                    end
                end
            end
        end
        hand[i] = {
            index = i,
            uid = entry.uid or ("hand_" .. tostring(i)),
            id = cid,
            class = def and def.class,
            hasCost = not def or def.cost ~= -2,
            name = (entry.name or (def and def.name) or cid) .. (entry.upgraded and "+" or ""),
            cost = cost or 0,
            costText = unplayable and "-" or (cost == -1 and "X" or tostring(cost)),
            type = cardType,
            typeLabel = cardTypeLabel(cardType),
            rarity = entry.rarity or (def and def.rarity) or "basic",
            upgraded = entry.upgraded == true,
            playable = playable,
            unplayableReason = entry.reason,
            targetPreview = targetPreview,
            hint = entry.exhaust and "消耗 · 本场战斗中移出牌组" or entry.retain and "保留 · 回合结束后留在手中"
                or entry.ethereal and "虚无 · 回合结束时消耗" or nil,
            targetMode = entry.needsTarget and "single" or "self",
            previewText = formatCardPreview(entry, def),
            iconKey = iconKey,
            iconPrimitives = iconPrimitives,
            tier = session.qualityTier,
        }
    end

    -- Enemies
    local rawEnemies = (view and view.enemies) or battle.enemies or {}
    local enemies = {}
    local sceneKey = "chapter_scene:" .. tostring(act)
    for i = 1, #rawEnemies do
        local e = rawEnemies[i]
        local defId = e.definitionId or e.id or "jaw_worm"
        if defId == "collector" then sceneKey = "chapter_scene:collector" end
        if defId == "hexaghost" then sceneKey = "chapter_scene:hexaghost" end
        local artKey, artPrimitives = resolveMonsterArt(defId)
        local intent = e.intent or {}
        local alive = (e.alive ~= false) and ((e.hp or 0) > 0)
        enemies[i] = {
            index = i,
            uid = e.id or e.uid or ("enemy_" .. tostring(i)),
            id = defId,
            name = e.name or defId,
            hp = e.hp or 0,
            maxHp = e.maxHp or 1,
            block = e.block or 0,
            alive = alive,
            intent = {
                kind = intent.kind or "unknown",
                damage = intent.damage or 0,
                hits = intent.hits or 1,
                block = intent.block or 0,
                label = formatIntentLabel(intent),
            },
            artKey = artKey,
            artPrimitives = artPrimitives,
            statuses = copyStatuses(e.statuses),
        }
    end

    -- Fixed 3 potion slots
    local rawPotions = (view and view.potions) or battle.potions or (run and run.potions) or {}
    local potions = {}
    for i = 1, MAX_POTIONS do
        local p = rawPotions[i]
        if p then
            local pid = type(p) == "table" and p.id or p
            local pdef = Potions.lookup(battle.potionCatalog, pid)
            potions[i] = {
                index = i,
                empty = false,
                id = pid,
                name = (type(p) == "table" and p.name) or (pdef and pdef.name) or tostring(pid),
                description = (pdef and pdef.description) or "",
                targetMode = Potions.needsTarget(pdef) and "single" or "self",
                usable = inputOpen and ((type(p) == "table" and p.canUse ~= nil) and p.canUse or (pid ~= "fairy_in_a_bottle" and not (pdef and pdef.passiveOnly))),
                discardable = inputOpen,
            }
        else
            potions[i] = {
                index = i,
                empty = true,
                id = nil,
                name = "",
                description = "",
                targetMode = nil,
                usable = false,
                discardable = false,
            }
        end
    end

    -- Snapshot pending VFX cues (read-only copy)
    local cues = {}
    for i = 1, #session.vfxQueue do
        local c = session.vfxQueue[i]
        cues[i] = {
            id = c.id,
            kind = c.kind,
            targetId = c.targetId,
            amount = c.amount,
            duration = c.duration,
        }
    end

    local departures, played, drawn, recovered = {}, {}, {}, {}
    local reshuffled, heroHealthInterrupt = false, false
    local playerId = battle.player and battle.player.id or "player"
    local events = battle.events or {}
    for i = (afterEvent or 0) + 1, #events do
        local ev = events[i]
        if ev.target == playerId and (ev.amount or 0) > 0 and
            (ev.kind == "heal" or ev.kind == "hp_loss" or ev.kind == "status_damage") then
            heroHealthInterrupt = true
        end
        if ev.kind == "reshuffle" then reshuffled = true
        elseif ev.kind == "card_drawn" then drawn[ev.uid] = true
        elseif ev.kind == "card_returned_to_draw" then
            if ev.from == "hand" then departures[ev.uid] = { kind = ev.kind }
            else recovered[#recovered + 1] = ev.uid end
        elseif ev.kind == "card_played" then played[ev.uid] = true
        elseif ev.kind == "card_discarded" or ev.kind == "card_exhausted" or ev.kind == "power_played" then
            departures[ev.uid] = { kind = ev.kind, played = played[ev.uid] }
        end
    end

    local relicIds = {}
    for index, relic in ipairs((run and run.relics) or {}) do
        if index > 7 then break end
        relicIds[index] = type(relic) == "table" and relic.id or relic
    end
    local sceneSlots = (DataArt and DataArt.chapterBattleScene and DataArt.chapterBattleScene.slotCount) or 250

    return {
        version = session.version,
        active = session.screen == "battle",
        turn = (view and view.turn) or battle.turn or 1,
        phase = (view and view.phase) or battle.phase or "player",
        outcome = outcome,
        act = act,
        floor = floorNum,
        qualityTier = session.qualityTier,
        characterId = charId,
        chapterKey = "act" .. tostring(act),
        sceneKey = sceneKey,
        scenePrimitives = sceneSlots,
        relicIds = relicIds,
        relicCount = (run and run.relics) and #run.relics or 0,
        deckCount = (run and run.deck) and #run.deck or 0,
        hero = hero,
        orbs = {
            enabled = maxOrbSlots > 0,
            maxSlots = maxOrbSlots,
            slots = orbSlots,
        },
        hand = hand,
        enemies = enemies,
        potions = potions,
        piles = {
            drawCount = (view and view.drawCount) or (battle.draw and #battle.draw) or 0,
            discardCount = (view and view.discardCount) or (battle.discard and #battle.discard) or 0,
            exhaustCount = (view and view.exhaustCount) or (battle.exhaust and #battle.exhaust) or 0,
        },
        vfxCues = cues,
        departures = departures,
        played = played,
        recovered = recovered,
        drawn = drawn,
        reshuffled = reshuffled,
        eventCount = #events,
        heroHealthInterrupt = heroHealthInterrupt,
        controls = {
            canEndTurn = inputOpen and not returnChoice,
            chooseDrawReturn = returnChoice == true,
            canOpenDeck = run ~= nil and not session.pauseOpen and not session.exitOpen,
            canPause = session.settlementState == "idle",
        },
    }
end

return VmBattle
