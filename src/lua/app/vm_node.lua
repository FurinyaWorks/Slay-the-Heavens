-- Pure read-only ViewModel for Unified Room/Node Screen (Reward, Shop, Camp, Event, Treasure),
-- Deck Browser (paginated, sortable by obtain/type/cost/name, upgrade preview),
-- Relic Gallery (owned relics + tooltips), Settings (quality tier A/B/C, BGM/SFX volume),
-- and Achievement notifications.
-- Never mutates session or domain state. Zero lazy require() calls.

local Session = require("app.session")
local Cards = require("domain.cards")
local Events = require("domain.events")
local Relics = require("domain.relics")
local Potions = require("domain.potions")

local DataRules = require("content.data_rules")
local ICONS = DataRules.theme.icon

local VmNode = {}

local MAX_POTIONS = 3
local DEFAULT_PAGE_SIZE = 10

local CARD_TYPE_LABELS = {
    attack = "攻击",
    skill = "技能",
    power = "能力",
    status = "状态",
    curse = "诅咒",
}

local CARD_TYPE_ORDER = {
    attack = 1,
    skill = 2,
    power = 3,
    status = 4,
    curse = 5,
}

local RARITY_LABELS = {
    starter = "初始",
    basic = "基础",
    common = "普通",
    uncommon = "罕见",
    rare = "稀有",
    boss = "首领",
    shop = "商店",
    special = "特殊",
    curse = "诅咒",
}

local SORT_LABELS = {
    obtain = "获取顺序",
    type = "卡牌类型",
    cost = "费用高低",
    name = "名称排序",
}

local FILTER_LABELS = {
    all = "全部",
    attack = "攻击",
    skill = "技能",
    power = "能力",
    status = "状态",
    curse = "诅咒",
    upgraded = "已升级",
}

local PILE_LABELS = { draw = "抽牌堆", discard = "弃牌堆", exhaust = "消耗堆" }

local ROOM_BADGES = {
    reward = "战利品",
    shop = "神秘商店",
    camp = "休息营地",
    event = "未知事件",
    treasure = "遗迹宝箱",
}

local function formatCardCost(cost, unplayable)
    if unplayable or cost == nil or cost == -2 then
        return "-"
    end
    if cost == -1 then
        return "X"
    end
    return tostring(cost)
end

local function formatCardDesc(def)
    if not def then
        return ""
    end
    if type(def.text) == "string" and #def.text > 0 then
        return def.text
    end
    if type(def.description) == "string" and #def.description > 0 then
        return def.description
    end
    local parts = {}
    for _, eff in ipairs(def.effects or {}) do
        if eff.op == "damage" and eff.value then
            parts[#parts + 1] = "造成 " .. tostring(eff.value) .. " 伤害"
        elseif eff.op == "block" and eff.value then
            parts[#parts + 1] = "获得 " .. tostring(eff.value) .. " 格挡"
        elseif eff.op == "draw" and eff.value then
            parts[#parts + 1] = "抽 " .. tostring(eff.value) .. " 张牌"
        elseif eff.op == "applyStatus" and eff.status and eff.value then
            parts[#parts + 1] = "施加 " .. tostring(eff.value) .. " 层 " .. tostring(eff.status)
        end
    end
    return table.concat(parts, "，")
end

local function buildCardEntry(catalog, rawCard, deckIndex, includeUpgradePreview)
    local cardId = type(rawCard) == "table" and (rawCard.cardId or rawCard.id) or rawCard
    local upgraded = type(rawCard) == "table" and rawCard.upgraded == true or false
    local upgrades = type(rawCard) == "table" and (rawCard.upgrades or (upgraded and 1 or 0)) or 0
    local uid = type(rawCard) == "table" and rawCard.uid or deckIndex
    local probe = { cardId = cardId, upgraded = upgraded, upgrades = upgrades }
    local def = Cards.lookup(catalog, cardId)
    local resolved = def and Cards.resolveDef(catalog, probe) or { id = cardId, name = tostring(cardId), type = "attack", rarity = "common", cost = 1 }
    local unplayable = Cards.isUnplayable(resolved)
    local cost = (type(rawCard) == "table" and rawCard.cost ~= nil) and rawCard.cost or resolved.cost
    local suffix = upgrades > 1 and ("+" .. tostring(upgrades)) or (upgraded and "+" or "")
    local canUpgrade = def ~= nil and Cards.canUpgrade(catalog, probe)

    local preview = nil
    if includeUpgradePreview and canUpgrade then
        local nextProbe = { cardId = cardId, upgraded = true, upgrades = upgrades + 1 }
        local nextDef = Cards.resolveDef(catalog, nextProbe)
        local nextSuffix = (upgrades + 1) > 1 and ("+" .. tostring(upgrades + 1)) or "+"
        preview = {
            name = (nextDef.name or cardId) .. nextSuffix,
            cost = nextDef.cost,
            costText = formatCardCost(nextDef.cost, Cards.isUnplayable(nextDef)),
            desc = formatCardDesc(nextDef),
        }
    end

    local cardType = resolved.type or "attack"
    return {
        deckIndex = deckIndex,
        uid = uid,
        id = cardId,
        class = resolved.class or (def and def.class),
        element = resolved.element or (def and def.element),
        backdrop = resolved.backdrop or (def and def.backdrop),
        hasCost = not unplayable and resolved.cost ~= -2,
        name = (resolved.name or tostring(cardId)) .. suffix,
        baseName = resolved.name or tostring(cardId),
        cost = unplayable and 99 or (cost or 0),
        costText = formatCardCost(cost, unplayable),
        type = cardType,
        typeLabel = CARD_TYPE_LABELS[cardType] or "卡牌",
        rarity = resolved.rarity or "common",
        rarityLabel = RARITY_LABELS[resolved.rarity or "common"] or "普通",
        upgraded = upgraded,
        upgrades = upgrades,
        canUpgrade = canUpgrade,
        desc = formatCardDesc(resolved),
        upgradePreview = preview,
    }
end

local function resolveRelicIcon(relicId)
    local icons = DataRules and DataRules.theme and DataRules.theme.icon and DataRules.theme.icon.relic
    if type(icons) == "table" then
        local entry = icons[relicId]
        if type(entry) == "number" then
            return entry
        elseif type(entry) == "table" and type(entry.id) == "number" then
            return entry.id
        end
    end
    return 105071
end

local function buildPotionsHud(run)
    local rawPotions = (run and run.potions) or {}
    local potionCatalog = run and run.potionCatalog or nil
    local maxSlots = (run and run.potionSlots) or MAX_POTIONS
    local out = {}
    for i = 1, MAX_POTIONS do
        local pid = rawPotions[i]
        if pid then
            local idStr = type(pid) == "table" and pid.id or pid
            local pdef = Potions.lookup(potionCatalog, idStr)
            out[i] = {
                index = i,
                empty = false,
                locked = i > maxSlots,
                id = idStr,
                name = (pdef and pdef.name) or tostring(idStr),
                description = (pdef and pdef.description) or "",
            }
        else
            out[i] = {
                index = i,
                empty = true,
                locked = i > maxSlots,
                id = nil,
                name = "",
                description = "",
            }
        end
    end
    return out
end

local function buildHud(session)
    local run = session.run
    local rawChar = (run and (run.character or run.characterId)) or session.selectedCharacter or "geo_traveler"
    local charId = Session.fromDomainCharacter(rawChar)
    local charSpec = Session.CHARACTERS[charId] or Session.CHARACTERS.geo_traveler
    local toast = session.achievements and session.achievements.activeToast
    return {
        characterId = charId,
        heroName = charSpec.name,
        hp = (run and run.hp) or charSpec.maxHp,
        maxHp = (run and run.maxHp) or charSpec.maxHp,
        gold = (run and run.gold) or 0,
        act = (run and run.act) or 1,
        floor = (run and run.floor) or 1,
        ascension = (run and run.ascension) or session.ascension or 0,
        deckCount = (run and run.deck) and #run.deck or 0,
        relicCount = (run and run.relics) and #run.relics or 0,
        potions = buildPotionsHud(run),
        activeToast = toast and {
            id = toast.id,
            name = toast.name,
            description = toast.description,
        } or nil,
    }
end

local function buildDeckVm(session)
    local run = session.run
    local db = session.deckBrowser or { filter = "all", sortMode = "obtain", page = 1, pageSize = DEFAULT_PAGE_SIZE, upgradePreview = false }
    local filter = db.filter or "all"
    local sortMode = db.sortMode or "obtain"
    local pageSize = db.pageSize or DEFAULT_PAGE_SIZE
    local upgradePreview = db.upgradePreview == true
    local pile = session.screen == "deck" and session.battleDeckPile
    local battle = pile and session.battle
    local rawDeck = (battle and battle[pile.id]) or (run and run.deck) or {}
    local catalog = run and run.cardCatalog or nil
    local choice = session.screen == "deck" and session.roomDeckChoice
    local selectedCard = nil

    local filtered = {}
    for i = 1, #rawDeck do
        local entry = buildCardEntry(catalog, rawDeck[i], i, upgradePreview)
        local keep = false
        if filter == "all" then
            keep = true
        elseif filter == "upgraded" then
            keep = entry.upgraded == true
        else
            keep = entry.type == filter
        end
        if choice then
            if choice.action == "chooseEventOption" then
                keep = Events.cardChoiceEligible(run, choice.node.eventState, rawDeck[i], choice.kind)
            elseif choice.kind == "upgrade" then
                keep = entry.canUpgrade
            else
                keep = Cards.isRemovable(catalog, rawDeck[i])
            end
            entry.selected = keep and entry.uid == choice.selectedUid
            if entry.selected then selectedCard = entry.name end
        end
        if keep then
            filtered[#filtered + 1] = entry
        end
    end

    if sortMode == "type" then
        table.sort(filtered, function(a, b)
            local oa = CARD_TYPE_ORDER[a.type] or 9
            local ob = CARD_TYPE_ORDER[b.type] or 9
            if oa ~= ob then return oa < ob end
            if a.cost ~= b.cost then return a.cost < b.cost end
            return a.deckIndex < b.deckIndex
        end)
    elseif sortMode == "cost" then
        table.sort(filtered, function(a, b)
            if a.cost ~= b.cost then return a.cost < b.cost end
            if a.name ~= b.name then return a.name < b.name end
            return a.deckIndex < b.deckIndex
        end)
    elseif sortMode == "name" then
        table.sort(filtered, function(a, b)
            if a.baseName ~= b.baseName then return a.baseName < b.baseName end
            return a.deckIndex < b.deckIndex
        end)
    end

    local totalPages = math.max(1, math.ceil(#filtered / pageSize))
    local page = math.max(1, math.min(totalPages, db.page or 1))
    local startIdx = (page - 1) * pageSize + 1
    local endIdx = math.min(#filtered, startIdx + pageSize - 1)
    local pageCards = {}
    for i = startIdx, endIdx do
        pageCards[#pageCards + 1] = filtered[i]
    end

    return {
        visible = session.screen == "deck",
        filter = filter,
        filterLabel = FILTER_LABELS[filter] or filter,
        sortMode = sortMode,
        sortLabel = SORT_LABELS[sortMode] or sortMode,
        upgradePreview = upgradePreview,
        totalCount = #rawDeck,
        filteredCount = #filtered,
        page = page,
        totalPages = totalPages,
        pageSize = pageSize,
        canPrev = page > 1,
        canNext = page < totalPages,
        cards = pageCards,
        pileLabel = pile and PILE_LABELS[pile.id] or nil,
        roomChoice = choice and {
            kind = choice.kind, selectedCard = selectedCard, error = choice.error,
        } or nil,
    }
end

local function buildRelicsVm(session)
    local run = session.run
    local rawRelics = (run and run.relics) or {}
    local catalog = run and run.relicCatalog or nil
    local counters = (run and run.relicCounters) or {}
    local selectedIdx = (session.relicGallery and session.relicGallery.selectedIndex) or 1
    if #rawRelics == 0 then
        selectedIdx = 0
    elseif selectedIdx > #rawRelics then
        selectedIdx = #rawRelics
    elseif selectedIdx < 1 then
        selectedIdx = 1
    end

    local items = {}
    for i = 1, #rawRelics do
        local r = rawRelics[i]
        local rid = type(r) == "table" and r.id or r
        local def = Relics.lookup(catalog, rid)
        local rarity = (def and def.rarity) or "common"
        items[i] = {
            index = i,
            id = rid,
            name = (def and def.name) or tostring(rid),
            rarity = rarity,
            rarityLabel = RARITY_LABELS[rarity] or rarity,
            description = (def and def.description) or "",
            counter = counters[rid],
            iconId = resolveRelicIcon(rid),
            selected = (i == selectedIdx),
        }
    end

    return {
        visible = session.relicsOpen == true,
        count = #items,
        selectedIndex = selectedIdx,
        selected = selectedIdx >= 1 and items[selectedIdx] or nil,
        items = items,
    }
end

local function buildSettingsVm(session)
    local audio = session.audio or { bgmVolume = 1.0, sfxVolume = 1.0, muted = false }
    return {
        visible = (session.pauseOpen == true) and (session.settingsOpen == true),
        qualityTier = session.qualityTier or "A",
        bgmVolume = audio.bgmVolume or 0,
        bgmPercent = math.floor((audio.bgmVolume or 0) * 100 + 0.5),
        sfxVolume = audio.sfxVolume or 0,
        sfxPercent = math.floor((audio.sfxVolume or 0) * 100 + 0.5),
        muted = audio.muted == true,
    }
end

local function buildAchievementVm(session)
    local ach = session.achievements or { unlocked = {}, activeToast = nil }
    local count = 0
    for _ in pairs(ach.unlocked or {}) do
        count = count + 1
    end
    local toast = ach.activeToast
    return {
        visible = toast ~= nil,
        unlockedCount = count,
        toast = toast and {
            id = toast.id,
            name = toast.name,
            description = toast.description,
        } or nil,
    }
end

local function buildRoomVm(session)
    local node = session.node
    local run = session.run
    if not node or not run then
        return {
            active = false,
            kind = nil,
            badge = "",
            title = "",
            body = "",
            statusText = "",
            canSkip = false,
            skipLabel = "跳过",
            canProceed = false,
            proceedLabel = "继续前进",
            actions = {},
            cards = {},
            detail = nil,
        }
    end

    local kind = node.kind or "event"
    local catalog = run.cardCatalog
    local relicCatalog = run.relicCatalog
    local potionCatalog = run.potionCatalog
    local gold = run.gold or 0
    local potionFull = true
    for i = 1, run.potionSlots or MAX_POTIONS do
        if not run.potions[i] then potionFull = false; break end
    end
    local inputOpen = (session.screen == "node")
        and (not session.pauseOpen)
        and (not session.exitOpen)
        and (not session.relicsOpen)
        and (session.settlementState == "idle")

    local badge = ROOM_BADGES[kind] or "房间"
    local title = node.title or badge
    local body = node.body or ""
    local statusText = node.statusText or ""
    local actions = {}
    local cards = {}
    local detail = {}
    local canSkip = false
    local skipLabel = "跳过"
    local canProceed = inputOpen
    local proceedLabel = "继续前进"

    if kind == "reward" then
        title = node.title or "战斗胜利 · 战利品"
        body = node.body or "点击领取战利品，或直接继续攀登高塔。"
        proceedLabel = "离开奖励"
        local rewardGold = node.gold or 0
        local goldClaimed = node.goldClaimed == true or rewardGold <= 0
        detail.gold = { amount = rewardGold, claimed = goldClaimed }
        if rewardGold > 0 then
            actions[#actions + 1] = {
                id = "reward_gold",
                command = "claimRewardGold",
                payload = {},
                label = "金币 +" .. tostring(rewardGold),
                icon = ICONS.gold,
                sublabel = goldClaimed and "已领取" or "领取",
                enabled = inputOpen and not goldClaimed,
            }
        end

        detail.relics = {}
        for i, entry in ipairs(node.relics or {}) do
            local rid = type(entry) == "table" and entry.id or entry
            local claimed = type(entry) == "table" and entry.claimed == true
            local rdef = Relics.lookup(relicCatalog, rid)
            local rname = (rdef and rdef.name) or tostring(rid)
            detail.relics[i] = {
                index = i,
                id = rid,
                name = rname,
                description = (rdef and rdef.description) or "",
                claimed = claimed,
            }
            actions[#actions + 1] = {
                id = "reward_relic_" .. tostring(i),
                command = "claimRewardRelic",
                payload = { idx = i },
                label = rname,
                icon = resolveRelicIcon(rid),
                sublabel = claimed and "已领取" or "领取遗物",
                enabled = inputOpen and not claimed,
            }
        end

        local rawPotions = node.potions
        if (not rawPotions or #rawPotions == 0) and node.potion then
            local potion = node.potion
            local id = type(potion) == "table" and potion.id or potion
            rawPotions = { { id = id, claimed = node.potionClaimed == true } }
        end
        detail.potions = {}
        for i, entry in ipairs(rawPotions or {}) do
            local pid = type(entry) == "table" and entry.id or entry
            local claimed = type(entry) == "table" and entry.claimed == true
            local pdef = Potions.lookup(potionCatalog, pid)
            local pname = (pdef and pdef.name) or tostring(pid)
            detail.potions[i] = {
                index = i,
                id = pid,
                name = pname,
                description = (pdef and pdef.description) or "",
                claimed = claimed,
            }
            local blocked = run:hasRelic("sozu")
            actions[#actions + 1] = {
                id = "reward_potion_" .. tostring(i),
                command = "claimRewardPotion",
                payload = { idx = i },
                label = pname,
                icon = ICONS.potion[pid] or ICONS.potion.skill_potion,
                sublabel = claimed and "已领取" or blocked and "无法领取" or potionFull and "药水已满" or "领取药水",
                enabled = inputOpen and not claimed and not blocked and not potionFull,
            }
        end

        local activeBundle, activeIndex
        if type(node.cardBundles) == "table" then
            for i, b in ipairs(node.cardBundles) do
                if b and not b.claimed and not b.skipped then
                    activeBundle, activeIndex = b, i
                    break
                end
            end
        end
        local rawRewardCards = (activeBundle and activeBundle.cards) or node.cards or {}
        detail.cardClaimed = activeBundle == nil and (type(node.cardBundles) == "table" or node.cardClaimed == true)
        detail.bundleIdx = activeIndex
        detail.cards = {}
        if not detail.cardClaimed then
            for i, c in ipairs(rawRewardCards) do
                local cardVm = buildCardEntry(catalog, c, i, false)
                cardVm.index = i
                cardVm.command = "claimRewardCard"
                cardVm.payload = { idx = i, bundleIdx = activeIndex }
                cardVm.enabled = inputOpen
                detail.cards[i] = cardVm
                cards[#cards + 1] = cardVm
            end
            canSkip = inputOpen and #cards > 0
            skipLabel = "跳过选牌"
        end
    elseif kind == "shop" then
        title = node.title or "神秘商人"
        body = node.body or "「路不好走吧？来看看有没有用得上的。」"
        proceedLabel = "离开商店"
        detail.cards = {}
        for i, item in ipairs(node.cards or {}) do
            local cardVm = buildCardEntry(catalog, item, i, false)
            local price = item.price or 50
            local sold = item.sold == true
            local affordable = (not sold) and not item.unavailable and (gold >= price)
            cardVm.index = i
            cardVm.price = price
            cardVm.onSale = item.onSale == true
            cardVm.sold = sold
            cardVm.affordable = affordable
            cardVm.command = "buyShopCard"
            cardVm.payload = { idx = i }
            cardVm.enabled = inputOpen and affordable
            detail.cards[i] = cardVm
            cards[#cards + 1] = cardVm
        end

        detail.relics = {}
        for i, item in ipairs(node.relics or {}) do
            local rid = item.relicId or item.id
            local rdef = Relics.lookup(relicCatalog, rid)
            local rname = (rdef and rdef.name) or tostring(rid)
            local price = item.price or 150
            local sold = item.sold == true
            local affordable = (not sold) and not item.unavailable and (gold >= price)
            detail.relics[i] = {
                index = i,
                id = rid,
                name = rname,
                description = (rdef and rdef.description) or "",
                price = price,
                sold = sold,
                affordable = affordable,
            }
            actions[#actions + 1] = {
                id = "shop_relic_" .. tostring(i),
                command = "buyShopRelic",
                payload = { idx = i },
                label = rname,
                icon = resolveRelicIcon(rid),
                sublabel = sold and "已售" or tostring(price) .. " 金",
                enabled = inputOpen and affordable,
            }
        end

        detail.potions = {}
        for i, item in ipairs(node.potions or {}) do
            local pid = item.potionId or item.id
            local pdef = Potions.lookup(potionCatalog, pid)
            local pname = (pdef and pdef.name) or tostring(pid)
            local price = item.price or 50
            local sold = item.sold == true
            local blocked = run:hasRelic("sozu")
            local affordable = (not sold) and not item.unavailable and not potionFull and not blocked and (gold >= price)
            detail.potions[i] = {
                index = i,
                id = pid,
                name = pname,
                description = (pdef and pdef.description) or "",
                price = price,
                sold = sold,
                affordable = affordable,
            }
            actions[#actions + 1] = {
                id = "shop_potion_" .. tostring(i),
                command = "buyShopPotion",
                payload = { idx = i },
                label = pname,
                icon = ICONS.potion[pid] or ICONS.potion.skill_potion,
                sublabel = sold and "已售" or blocked and "无法购买" or potionFull and "药水已满" or tostring(price) .. " 金",
                enabled = inputOpen and affordable,
            }
        end

        local purgeCost = node.purgePrice or node.purgeCost or 75
        local purgeUsed = node.purgeUsed == true
        local hasRemovable = false
        for _, card in ipairs(run.deck or {}) do
            if Cards.isRemovable(catalog, card) then hasRemovable = true; break end
        end
        local canPurge = (not purgeUsed) and (gold >= purgeCost) and hasRemovable
        detail.purge = {
            cost = purgeCost,
            used = purgeUsed,
            affordable = gold >= purgeCost,
            canPurge = canPurge,
        }
        actions[#actions + 1] = {
            id = "shop_purge",
            command = "openRoomDeckChoice",
            payload = { action = "removeShopCard" },
            label = "移除卡牌",
            icon = ICONS.remove,
            sublabel = purgeUsed and "已使用" or tostring(purgeCost) .. " 金",
            enabled = inputOpen and canPurge,
        }
    elseif kind == "camp" then
        title = node.title or "营火休整"
        local acted = (node.used == true) or (node.acted == true)
        body = node.body or (acted and (node.resultText or "休整完毕，整装再出发。") or "火光摇曳。你可以休息回复生命，或锻造强化一张卡牌。")
        proceedLabel = "离开营地"
        detail.acted = acted
        detail.options = {}

        local healAmt = node.restHeal or math.floor((run.maxHp or 80) * 0.30 + 0.5)
        if not node.restHeal and run:hasRelic("regal_pillow") then
            healAmt = healAmt + 15
        end
        local canRest = (not acted) and (node.canRest ~= false) and (not run:hasRelic("coffee_dripper"))
        detail.options[#detail.options + 1] = {
            id = "rest",
            label = "休息（回复 " .. tostring(healAmt) .. " 生命）",
            enabled = inputOpen and canRest,
            command = "campRest",
            payload = {},
        }

        local firstUpIdx = nil
        for i, c in ipairs(run.deck or {}) do
            if Cards.canUpgrade(catalog, c) then
                firstUpIdx = i
                break
            end
        end
        local canSmith = (not acted) and (not run:hasRelic("fusion_hammer")) and (firstUpIdx ~= nil)
        detail.options[#detail.options + 1] = {
            id = "smith",
            label = "锻造（升级一张卡牌）",
            enabled = inputOpen and canSmith,
            command = "openRoomDeckChoice",
            payload = { action = "campSmith" },
        }

        if run:hasRelic("shovel") then
            detail.options[#detail.options + 1] = {
                id = "dig",
                label = "挖掘（寻找一件遗物）",
                enabled = inputOpen and (not acted),
                command = "campDig",
                payload = {},
            }
        end

        if run:hasRelic("girya") then
            local lifts = (run.relicCounters and run.relicCounters.girya) or 0
            detail.options[#detail.options + 1] = {
                id = "lift",
                label = "锻炼（力量 +1，" .. tostring(lifts) .. "/3）",
                enabled = inputOpen and (not acted) and (lifts < 3),
                command = "campLift",
                payload = {},
            }
        end

        if run:hasRelic("peace_pipe") then
            detail.options[#detail.options + 1] = {
                id = "toke",
                label = "熏烟（移除一张卡牌）",
                enabled = inputOpen and (not acted) and (#(run.deck or {}) > 0),
                command = "openRoomDeckChoice",
                payload = { action = "campToke" },
            }
        end

        for i = 1, #detail.options do
            local opt = detail.options[i]
            actions[#actions + 1] = {
                id = "camp_" .. opt.id,
                command = opt.command,
                payload = opt.payload,
                label = opt.label,
                icon = opt.id == "rest" and ICONS.hp or opt.id == "smith" and ICONS.upgrade or ICONS.info,
                enabled = opt.enabled,
            }
        end
    elseif kind == "event" then
        title = node.title or "未知事件"
        body = (node.resolved and node.resultText) or node.body or ""
        proceedLabel = "离开事件"
        local resolved = node.resolved == true
        detail.id = node.eventId or node.id
        detail.resolved = resolved
        detail.resultText = node.resultText
        detail.options = {}
        local hasAvailableOption = false
        if not resolved then
            for i, opt in ipairs(node.options or {}) do
                local enabled = inputOpen and (opt.enabled ~= false)
                hasAvailableOption = hasAvailableOption or opt.enabled ~= false
                local entry = {
                    index = i,
                    id = opt.id or ("opt_" .. tostring(i)),
                    label = opt.label or tostring(opt.id or i),
                    desc = opt.desc or "",
                    enabled = enabled,
                    reason = opt.reason,
                }
                detail.options[i] = entry
                actions[#actions + 1] = {
                    id = "event_opt_" .. tostring(i),
                    command = opt.cardChoice and "openRoomDeckChoice" or "chooseEventOption",
                    payload = opt.cardChoice and { action = "chooseEventOption", optIdx = i } or { optIdx = i },
                    label = entry.label,
                    sublabel = entry.reason or "",
                    enabled = enabled,
                }
            end
            if not hasAvailableOption then body = "当前没有可选操作，可以离开。" end
        end
        canProceed = inputOpen and (resolved or not hasAvailableOption)
    elseif kind == "treasure" then
        local bossChest = node.roomKind == "boss_treasure"
        title = node.title or ((bossChest or node.isBossChest) and "首领宝箱" or "遗迹宝箱")
        local opened = node.opened == true
        body = opened and (node.resultText or "宝箱已开启，收获已收入囊中。") or "前方矗立着一只古老的宝箱，散发着微光。"
        proceedLabel = "继续前进"
        detail.opened = opened
        detail.isBossChest = bossChest or node.isBossChest == true
        detail.gold = node.gold or 0
        detail.relics = node.relics or {}
        detail.canOpen = inputOpen and (not opened)
        detail.canLeave = inputOpen
        if not opened then
            actions[#actions + 1] = {
                id = "chest_open",
                command = "openChest",
                payload = {},
                label = "开启宝箱",
                shortLabel = "开",
                enabled = inputOpen,
            }
        elseif bossChest and not node.complete then
            body = "从下列遗物中选择一件。"
            for i, item in ipairs(node.reward.items) do
                local relic = Relics.lookup(relicCatalog, item.id)
                actions[#actions + 1] = {
                    id = "boss_treasure_" .. tostring(i),
                    command = "claimBossTreasure",
                    payload = { idx = i },
                    label = relic and relic.name or tostring(item.id),
                    desc = relic and relic.description or "",
                    shortLabel = "遗",
                    enabled = inputOpen and item.available ~= false,
                }
            end
        end
        if bossChest and not node.complete then proceedLabel = "跳过遗物" end
    end

    return {
        active = session.screen == "node",
        kind = kind,
        badge = badge,
        title = title,
        body = body,
        statusText = statusText,
        canSkip = canSkip,
        skipLabel = skipLabel,
        canProceed = canProceed,
        proceedLabel = proceedLabel,
        actions = actions,
        cards = cards,
        detail = detail,
    }
end

function VmNode.build(session)
    assert(type(session) == "table", "VmNode.build requires session")
    return {
        version = session.version,
        screen = session.screen,
        hud = buildHud(session),
        room = buildRoomVm(session),
        deck = buildDeckVm(session),
        relics = buildRelicsVm(session),
        settings = buildSettingsVm(session),
        achievement = buildAchievementVm(session),
    }
end

return VmNode
