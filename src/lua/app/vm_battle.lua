-- Pure read-only ViewModel for Battle.
-- Projects REAL domain/combat.lua (:view()), Cards, Potions, Orbs, and REAL content/data_art.lua
-- exact primitive keys & counts (hero battle portrait, chapter battle scene, 42 monsters, 75+75 card icons).
-- Never mutates session or domain state. Zero lazy require() calls.

local Session = require("app.session")
local Actor = require("domain.actor")
local Cards = require("domain.cards")
local EnemyAI = require("domain.enemy_ai")
local Potions = require("domain.potions")

local DataArt = require("content.data_art")
local DataRules = require("content.data_rules")
local DataEnemies = require("content.data_enemies")

local VmBattle = {}

local MAX_HAND = 10
local MAX_POTIONS = 3
local STATUS_BY_ID = {}
for _, status in ipairs(DataRules.statuses or {}) do STATUS_BY_ID[status.id] = status end

local INTENT_NAMES = {
    attack = "攻击", defend = "防御", buff = "强化", debuff = "削弱",
    strong_debuff = "强力削弱", defend_buff = "防御 · 强化",
    sleep = "沉睡", stunned = "眩晕", split = "分裂", escape = "逃离",
    charge = "蓄力", heal = "治疗", unknown = "未知行动",
}
local INTENT_FALLBACK_DESC = {
    sleep = "本回合正在沉睡，不会采取行动",
    stunned = "本回合被眩晕，无法采取行动",
    split = "即将分裂为两个较小的个体",
    escape = "即将逃离战斗",
    charge = "正在蓄力，准备发动强力攻击",
    unknown = "行动意图尚未明朗",
}
local SPECIAL_INTENT_KINDS = {
    sleep = true, stunned = true, split = true, escape = true, charge = true, unknown = true,
}
local STRONG_DEBUFF_STATUSES = {
    hex = true, confusion = true, constricted = true, entangled = true,
}
local STRONG_DEBUFF_OPS = {
    enemyStasis = "窃取牌堆中的一张牌直至被击败",
    writhingParasite = "向牌组永久加入寄生诅咒",
}
local DEBUFF_CARD_OPS = {
    makeTempCardInDiscard = "向弃牌堆加入状态牌",
    enemyDazedDraw = "向抽牌堆加入晕眩",
    awakenedVoid = "向抽牌堆加入虚空",
    enemyBurnBoth = "向抽牌堆与弃牌堆各加入灼伤",
}
local BUFF_UTILITY_OPS = {
    enemyStrengthAll = "全体敌人获得力量",
    enemyEncourage = "全体强化并获得格挡",
    enemyCleanse = "清除负面效果并强化自身",
    enemyCleanseDebuffs = "清除负面效果并强化自身",
    enemyBronzeSpawn = "即将召唤增援加入战斗",
    enemyTorchSpawn = "即将召唤增援加入战斗",
    enemyTorchRevive = "即将召唤增援加入战斗",
    enemyRally = "即将召唤增援加入战斗",
    timeEater = "清除自身负面效果并回复生命",
}

local function resolveAttackTier(totalDamage)
    local total = totalDamage or 0
    if total <= 4 then return 1 end
    if total <= 9 then return 2 end
    if total <= 14 then return 3 end
    if total <= 19 then return 4 end
    if total <= 29 then return 5 end
    return 6
end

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

local function statusEntry(id, stacks)
    local text = STATUS_BY_ID[id] or {}
    local rule = Actor.statusDef(id)
    if type(stacks) == "number" and stacks == math.floor(stacks) then
        stacks = (math.tointeger and math.tointeger(stacks)) or math.floor(stacks)
    end
    return {
        id = id,
        name = text.name or id,
        description = text.description or "",
        stacks = stacks,
        kind = (rule.debuff or (rule.signed and stacks < 0)) and "debuff" or text.kind or rule.kind,
        stackType = rule.stack,
    }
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
                out[#out + 1] = statusEntry(s.id or "unknown", s.stacks or s.amount)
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
                out[#out + 1] = statusEntry(k, v)
            else
                out[#out + 1] = statusEntry(v.id or k, v.stacks or v.amount)
            end
        end
    end
    return out
end

local function formatCardPreview(preview, def)
    if def and def.id == "ritual_dagger" and preview.damage then
        local growth = def.effects[1].value
        return "造成 " .. preview.damage .. " 点伤害。击杀非召唤敌人后，永久增加 " .. growth .. " 点伤害。消耗。"
    end
    if def and def.class == "colorless" and def.id ~= "mind_blast" and def.text then
        return def.text
    end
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

local function buildIntent(preview, move)
    local kind = preview.kind or "unknown"
    local damage, hits = preview.damage, preview.hits or 1
    local baseDamage = preview.baseDamage
    local totalDamage = damage ~= nil and (damage * hits) or 0
    local attackTier = damage ~= nil and resolveAttackTier(totalDamage) or 0
    local damageText = damage ~= nil and (hits > 1 and (tostring(damage) .. "×" .. tostring(hits)) or tostring(damage)) or ""
    local hasBlock, hasBuff, hasDebuff, hasHeal = false, false, false, false
    local hasVampire, hasSelfDestruct, strongDebuff = false, false, false
    local distinctDebuffs, distinctDebuffCount, statusCardCount = {}, 0, 0
    local otherEffects, seenEffects = {}, {}
    local function addEffect(line)
        if line and line ~= "" and not seenEffects[line] then
            seenEffects[line] = true
            otherEffects[#otherEffects + 1] = line
        end
    end

    for _, effect in ipairs(move and move.effects or {}) do
        local op = effect.op
        if op == "block" then
            hasBlock = true
            addEffect("获得格挡")
        elseif op == "enemyVampireDamage" then
            hasVampire = true
            hasBuff = true
        elseif op == "enemyHealAll" then
            hasHeal = true
            addEffect("为所有敌人回复生命")
        elseif op == "gainStatus" then
            hasBuff = true
            local statusId = effect.status or effect.statusId
            local status = statusId and STATUS_BY_ID[statusId]
            addEffect("获得" .. (status and status.name or "增益状态"))
        elseif op == "applyStatus" then
            hasDebuff = true
            local statusId = effect.status or effect.statusId
            local status = statusId and STATUS_BY_ID[statusId]
            local val = effect.value or 0
            if statusId and not distinctDebuffs[statusId] then
                distinctDebuffs[statusId] = true
                distinctDebuffCount = distinctDebuffCount + 1
            end
            if STRONG_DEBUFF_STATUSES[statusId] or ((statusId == "strength" or statusId == "dexterity") and val < 0) then
                strongDebuff = true
            end
            addEffect("施加" .. (status and status.name or "负面状态"))
        elseif STRONG_DEBUFF_OPS[op] then
            hasDebuff = true
            strongDebuff = true
            addEffect(STRONG_DEBUFF_OPS[op])
        elseif DEBUFF_CARD_OPS[op] then
            hasDebuff = true
            statusCardCount = statusCardCount + (effect.value or effect.count or 1)
            addEffect(DEBUFF_CARD_OPS[op])
        elseif op == "reptomancerSummon" then
            addEffect("即将召唤匕首加入战斗")
        elseif op == "daggerExpenditure" then
            hasSelfDestruct = true
        elseif BUFF_UTILITY_OPS[op] then
            hasBuff = true
            addEffect(BUFF_UTILITY_OPS[op])
        end
    end
    if distinctDebuffCount >= 2 or statusCardCount >= 3 then
        strongDebuff = true
    end

    local primary, secondary
    if damage ~= nil then
        primary = "attack"
        if hasBlock then
            secondary = "defend"
        elseif hasDebuff then
            secondary = "debuff"
        elseif hasBuff then
            secondary = "buff"
        end
    elseif SPECIAL_INTENT_KINDS[kind] then
        primary, secondary = kind, nil
    elseif hasHeal and not hasBlock and not hasDebuff then
        primary, secondary = "heal", nil
    elseif hasBlock and hasBuff then
        primary, secondary = "defend_buff", nil
    elseif hasBlock and hasDebuff then
        primary, secondary = "defend", "debuff"
    elseif hasDebuff and hasBuff then
        primary, secondary = "debuff", "buff"
    else
        primary, secondary = kind, nil
        if primary == "debuff" and strongDebuff then
            primary = "strong_debuff"
        end
    end

    local effects = {}
    if damage ~= nil then
        local dmgLine
        if hits > 1 then
            dmgLine = "预计造成 " .. damageText .. " 点伤害（共 " .. tostring(totalDamage) .. " 点）"
        else
            dmgLine = "预计造成 " .. damageText .. " 点伤害"
        end
        if hasVampire then
            dmgLine = dmgLine .. "，并回复等量生命"
        end
        effects[#effects + 1] = dmgLine
    end
    for i = 1, #otherEffects do
        effects[#effects + 1] = otherEffects[i]
    end
    if hasSelfDestruct then
        effects[#effects + 1] = "攻击后自毁"
    end

    local displayText = ""
    local label = ""
    if damage ~= nil then
        label = damageText
        if hits > 1 then
            displayText = tostring(damage) .. "<color=#FFD98A>×" .. tostring(hits) .. "</color>"
        else
            displayText = tostring(damage)
        end
    elseif primary == "sleep" then
        label = "Zzz"
        displayText = "Zzz"
    end

    local title = INTENT_NAMES[primary] or INTENT_NAMES.unknown
    if secondary and secondary ~= primary then
        title = title .. " · " .. (INTENT_NAMES[secondary] or INTENT_NAMES.unknown)
    end
    local fallbackDesc = INTENT_FALLBACK_DESC[primary] or title

    return {
        kind = primary,
        primary = primary,
        secondary = secondary,
        strongDebuff = strongDebuff,
        attackTier = attackTier,
        damage = damage or 0,
        baseDamage = baseDamage,
        hits = hits,
        totalDamage = totalDamage,
        damageText = damageText,
        displayText = displayText,
        label = label,
        title = title,
        description = #effects > 0 and table.concat(effects, "\n") or fallbackDesc,
    }
end

VmBattle.buildIntent = buildIntent

local function cardTypeLabel(cardType)
    if cardType == "attack" then return "攻击" end
    if cardType == "skill" then return "技能" end
    if cardType == "power" then return "能力" end
    if cardType == "status" then return "状态" end
    if cardType == "curse" then return "诅咒" end
    return "卡牌"
end

local CHOICE_TITLES = {
    discard_hand = "选择要弃置的牌",
    discard_redraw = "选择要弃置并重抽的牌",
    discard_to_draw = "选择返回抽牌堆的牌",
    discard_to_hand = "选择收回手牌的牌",
    discover_card = "选择一张新牌",
    draw_to_hand = "从抽牌堆选择",
    dual_wield = "选择要复制的牌",
    exhaust_hand = "选择要消耗的牌",
    hand_to_draw = "选择放回抽牌堆的牌",
    hand_to_draw_bottom = "选择放到抽牌堆底的牌",
    recover_exhaust = "从消耗堆收回",
-- @FEATURE_START:ineffaCharacter
    recycle_hand = "选择要回收的牌",
-- @FEATURE_END:ineffaCharacter
    upgrade_hand = "选择要升级的牌",
}

local function usesHandChoice(choice)
    return choice and choice.kind == "hand_to_draw" and choice.min == 1 and choice.max == 1
end

function VmBattle.usesChoicePage(session)
    local choice = session:pendingBattleChoice()
    return choice ~= nil and not usesHandChoice(choice)
end

local function buildChoice(session, battle, choice, characterId)
    local candidates = battle:choiceCandidates()
    local state = session.battleChoice
    local current = state and state.id == choice.id and state or nil
    local selected = current and current.selected or {}
    local count = 0
    for _ in pairs(selected) do count = count + 1 end

    local pageSize = Session.BATTLE_CHOICE_PAGE_SIZE
    local pages = math.max(1, math.ceil(#candidates / pageSize))
    local page = math.min(current and current.page or 1, pages)
    local cards = {}
    for i = (page - 1) * pageSize + 1, math.min(page * pageSize, #candidates) do
        local candidate = candidates[i]
        local instance = candidate.card or {
            cardId = candidate.cardId,
            costForTurn = choice.zeroCostForTurn and 0 or nil,
        }
        if choice.kind == "upgrade_hand" then
            local upgraded = {}
            for key, value in pairs(instance) do upgraded[key] = value end
            Cards.upgrade(battle.cardCatalog, upgraded)
            instance = upgraded
        end
        local preview = Cards.preview(battle, instance)
        local def = Cards.resolveDef(battle.cardCatalog, instance)
        local cost = preview.cost
        cards[#cards + 1] = {
            index = candidate.index,
            uid = candidate.uid,
            name = preview.name .. (preview.upgraded and "+" or ""),
            class = def.class,
            element = def.element,
            backdrop = def.backdrop,
            type = def.type,
            typeLabel = cardTypeLabel(def.type),
            rarity = def.rarity,
            hasCost = cost ~= nil,
            costText = cost == nil and "-" or (cost == -1 and "X" or tostring(cost)),
            previewText = formatCardPreview(preview, def),
            upgraded = preview.upgraded,
            iconKey = resolveCardArt(candidate.cardId, characterId),
            selected = selected[candidate.index] == true,
            playable = true,
        }
    end
    return {
        id = choice.id,
        title = CHOICE_TITLES[choice.kind] or "选择卡牌",
        cards = cards,
        count = count,
        min = choice.min,
        max = choice.max,
        page = page,
        pages = pages,
        canSkip = choice.min == 0,
        canConfirm = count >= choice.min and count <= choice.max,
    }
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

    local battleInputOpen = (session.screen == "battle")
        and not Session.hasModalOverlay(session)
        and (session.settlementState == "idle")
    local inputOpen = battleInputOpen and outcome == nil

    local choice = view and view.pendingChoice
    local returnChoice = inputOpen and usesHandChoice(choice)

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
            element = def and def.element,
            backdrop = def and def.backdrop,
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
    local hideEnemyIntents = battle.hasRelic and battle:hasRelic("runic_dome")
    local enemies = {}
    local sceneKey = "chapter_scene:" .. tostring(act)
    for i = 1, #rawEnemies do
        local e = rawEnemies[i]
        local defId = e.definitionId or e.id or "jaw_worm"
        if defId == "dagger" then defId = "snake_dagger" end
        local def = DataEnemies.byId[defId]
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
            intent = not hideEnemyIntents and buildIntent(intent, EnemyAI.currentIntent(battle.enemies and battle.enemies[i])) or nil,
            intentBaseY = (DataArt and DataArt.monsterIntentY and DataArt.monsterIntentY[defId]) or (defId == "collector" and 144 or 114),
            artKey = artKey,
            artPrimitives = artPrimitives,
            departure = def and def.departure or "fall",
            statuses = copyStatuses(e.statuses),
        }
    end

    -- The rack has three cells, while ascension may make only two slots available.
    local rawPotions = (view and view.potions) or battle.potions or (run and run.potions) or {}
    local potions = {}
    for i = 1, MAX_POTIONS do
        local p = rawPotions[i]
        if p then
            local pid = type(p) == "table" and p.id or p
            local pdef = Potions.lookup(battle.potionCatalog, pid)
            local targetMode = Potions.needsTarget(pdef) and "single" or "self"
            local usable = false
            if inputOpen and not choice then
                if targetMode == "single" then
                    for _, enemy in ipairs(enemies) do
                        if Potions.canUse(battle, i, enemy.index) then usable = true; break end
                    end
                else
                    usable = Potions.canUse(battle, i)
                end
            end
            potions[i] = {
                index = i,
                empty = false,
                id = pid,
                name = (type(p) == "table" and p.name) or (pdef and pdef.name) or tostring(pid),
                description = (pdef and pdef.description) or "",
                targetMode = targetMode,
                usable = usable,
                discardable = inputOpen and not choice,
            }
        else
            potions[i] = {
                index = i,
                empty = true,
                locked = i > (battle.potionSlots or MAX_POTIONS),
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

    local departures, played, drawn, recovered, exhausted = {}, {}, {}, {}, {}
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
            departures[ev.uid] = { kind = ev.kind, played = played[ev.uid], seq = ev.seq }
            if ev.kind == "card_exhausted" then exhausted[#exhausted + 1] = { uid = ev.uid, seq = ev.seq } end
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
        choice = inputOpen and choice and not returnChoice and buildChoice(session, battle, choice, charId) or nil,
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
        exhausted = exhausted,
        drawn = drawn,
        reshuffled = reshuffled,
        eventCount = #events,
        heroHealthInterrupt = heroHealthInterrupt,
        controls = {
            canEndTurn = inputOpen and not choice,
            canFinishBattle = battleInputOpen and outcome ~= nil,
            chooseDrawReturn = returnChoice == true,
            canOpenDeck = run ~= nil and not session.pauseOpen and not session.exitOpen,
            canPause = session.settlementState == "idle",
        },
    }
end

return VmBattle
