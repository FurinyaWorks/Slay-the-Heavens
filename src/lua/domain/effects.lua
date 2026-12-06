-- Declarative effect primitive interpreter for Geo Traveler (Ironclad), Ineffa (Defect),
-- Colorless/Status/Curse cards, potions, and enemy intents.

local Rng = require("domain.rng")
local Actor = require("domain.actor")
-- @FEATURE_START:ineffaCharacter
local Orbs = require("domain.orbs")
-- @FEATURE_END:ineffaCharacter
local Cards = require("domain.cards")

local Effects = {}

local floor = math.floor
local max = math.max
local min = math.min

local function livingEnemies(ctx)
    local out = {}
    for _, enemy in ipairs(ctx.enemies or {}) do
        if Actor.isActive(enemy) then
            out[#out + 1] = enemy
        end
    end
    return out
end

local function randomLivingEnemy(ctx)
    local enemies = livingEnemies(ctx)
    if #enemies == 0 then
        return nil
    end
    local rng = ctx.cardRandomRng or ctx.rng
    local idx = rng and (Rng.randomInt(rng, #enemies - 1) + 1) or 1
    return enemies[idx]
end

local function isAttackIntent(enemy)
    if not enemy or not enemy.intents then
        return false
    end
    local intent = enemy.intents[enemy.intentIndex or 1]
    if not intent then
        return false
    end
    if intent.kind == "attack" or intent.kind == "attack_debuff" or intent.kind == "attack_buff" or intent.kind == "attack_defend" then
        return true
    end
    for _, eff in ipairs(intent.effects or {}) do
        if eff.op == "damage" or eff.op == "damageAll" then
            return true
        end
    end
    return false
end

local function countStrikes(ctx)
    local total = 0
    for _, pile in ipairs({ ctx.hand, ctx.draw, ctx.discard }) do
        for _, c in ipairs(pile or {}) do
            local def = Cards.resolveDef(ctx.cardCatalog, c)
            if Cards.isStrike(def) then
                total = total + 1
            end
        end
    end
    return total
end

local function cardBaseDamage(ctx, eff, card)
    local val = (eff.value or 0) + (card and card.damageBonus or 0)
    local cid = card and (card.cardId or card.id) or nil
    if cid == "claw" or eff.op == "claw" then
        val = val + (ctx.clawBonus or 0)
    elseif cid == "perfected_strike" or eff.op == "perfectedStrike" then
        local per = eff.perStrike or (card and card.upgraded and 3 or 2)
        val = val + per * countStrikes(ctx)
    elseif cid == "mind_blast" then
        val = val + #(ctx.draw or {})
    end
    return val
end

local function damageOpts(ctx, eff, card)
    local cid = card and (card.cardId or card.id) or nil
    local strMult = eff.strengthMultiplier or (cid == "heavy_blade" and (card.upgraded and 5 or 3)) or 1
    local isStrike = false
    if card then
        local def = Cards.resolveDef(ctx and ctx.cardCatalog, card)
        isStrike = Cards.isStrike(def)
    end
    return { strengthMultiplier = strMult, isStrike = isStrike, card = card, feedbackSource = eff.feedbackSource }
end

local function makeTempCard(ctx, cardId, pileName, count, opts)
    opts = opts or {}
    count = count or 1
    for _ = 1, count do
        local inst = ctx:createCard(cardId, opts)
        if pileName == "hand" then
            if #ctx.hand < ctx.maxHand then
                ctx.hand[#ctx.hand + 1] = inst
            else
                ctx.discard[#ctx.discard + 1] = inst
            end
        elseif pileName == "draw" then
            if #ctx.draw == 0 then
                ctx.draw[1] = inst
            else
                local rng = ctx.cardRandomRng or ctx.shuffleRng or ctx.rng
                local pos = rng and (Rng.randomInt(rng, #ctx.draw - 1) + 1) or (#ctx.draw + 1)
                table.insert(ctx.draw, pos, inst)
            end
        elseif pileName == "draw_top" then
            ctx.draw[#ctx.draw + 1] = inst
        else
            ctx.discard[#ctx.discard + 1] = inst
        end
    end
    ctx:emit("cards_created", { cardId = cardId, amount = count, pile = pileName })
end

-- Op handlers: fn(ctx, eff, source, target, card, xValue)
local HANDLERS = {}

local function resolveTimes(eff, xValue)
    if eff.times == "X" or eff.times == "x" then
        return xValue or 0
    end
    return eff.times or 1
end

-- Damage primitives
HANDLERS.damage = function(ctx, eff, source, target, card, xValue)
    local times = resolveTimes(eff, xValue)
    local base = cardBaseDamage(ctx, eff, card)
    local opts = damageOpts(ctx, eff, card)
    local dealt = 0
    for _ = 1, times do
        if not Actor.isActive(source) or not Actor.isActive(target) then
            break
        end
        local lost = Actor.dealDamage(ctx, source, target, base, eff.fixed == true, opts)
        dealt = dealt + lost
    end
    return dealt
end

HANDLERS.heavyBlade = HANDLERS.damage
HANDLERS.perfectedStrike = HANDLERS.damage

HANDLERS.damageAll = function(ctx, eff, source, _, card, xValue)
    local times = resolveTimes(eff, xValue)
    local base = cardBaseDamage(ctx, eff, card)
    local opts = damageOpts(ctx, eff, card)
    local targets = (source == ctx.player) and livingEnemies(ctx) or { ctx.player }
    local dealt = 0
    for _ = 1, times do
        if not Actor.isActive(source) then
            break
        end
        for _, t in ipairs(targets) do
            if Actor.isActive(t) then
                dealt = dealt + Actor.dealDamage(ctx, source, t, base, eff.fixed == true, opts)
            end
        end
    end
    return dealt
end
HANDLERS.damage_all = HANDLERS.damageAll

HANDLERS.damageRandom = function(ctx, eff, source, _, card, xValue)
    local times = resolveTimes(eff, xValue)
    local base = cardBaseDamage(ctx, eff, card)
    local opts = damageOpts(ctx, eff, card)
    local dealt = 0
    for _ = 1, times do
        if not Actor.isActive(source) then
            break
        end
        local t = (source == ctx.player) and randomLivingEnemy(ctx) or ctx.player
        if Actor.isActive(t) then
            dealt = dealt + Actor.dealDamage(ctx, source, t, base, eff.fixed == true, opts)
        end
    end
    return dealt
end
HANDLERS.damage_random = HANDLERS.damageRandom
HANDLERS.ripAndTear = HANDLERS.damageRandom

HANDLERS.damageEqualToBlock = function(ctx, _, source, target, card)
    if not Actor.isActive(source) or not Actor.isActive(target) then
        return 0
    end
    return Actor.dealDamage(ctx, source, target, source.block or 0, false, { card = card })
end

HANDLERS.reaper = function(ctx, eff, source, _, card)
    local dealt = HANDLERS.damageAll(ctx, eff, source, nil, card)
    if dealt > 0 and Actor.isActive(source) then
        Actor.heal(ctx, source, dealt, "reaper")
    end
    return dealt
end
HANDLERS.reaperDamage = HANDLERS.reaper

HANDLERS.feed = function(ctx, eff, source, target, card)
    local wasAlive = Actor.isActive(target) and not target.minion
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    if wasAlive and target.hp <= 0 and Actor.isActive(source) then
        local gain = eff.maxHpGain or (card and card.upgraded and 4 or 3)
        source.maxHp = source.maxHp + gain
        Actor.heal(ctx, source, gain, "feed")
        ctx:emit("max_hp_changed", { target = source.id, delta = gain, maxHp = source.maxHp })
    end
    return dealt
end

HANDLERS.fiendFire = function(ctx, eff, source, target, card)
    local count = #ctx.hand
    while #ctx.hand > 0 do
        ctx:exhaustCard(ctx.hand[1], ctx.hand)
    end
    local base = cardBaseDamage(ctx, eff, card)
    local dealt = 0
    for _ = 1, count do
        if not Actor.isActive(source) or not Actor.isActive(target) then
            break
        end
        dealt = dealt + Actor.dealDamage(ctx, source, target, base, false, { card = card })
    end
    return dealt
end

HANDLERS.whirlwind = function(ctx, eff, source, _, card, xValue)
    local hits = (xValue or 0) + (eff.bonusHits or 0)
    if hits <= 0 then
        return 0
    end
    return HANDLERS.damageAll(ctx, { op = "damageAll", value = eff.value or 5, times = hits, fixed = eff.fixed }, source, nil, card)
end

HANDLERS.increaseDamageThisCombat = function(_, eff, _, _, card)
    if card then
        card.damageBonus = (card.damageBonus or 0) + (eff.value or 0)
    end
end

HANDLERS.melter = function(ctx, eff, source, target, card)
    if Actor.isActive(target) and target.block > 0 then
        target.block = 0
        ctx:emit("block_reset", { target = target.id })
    end
    return HANDLERS.damage(ctx, eff, source, target, card)
end

HANDLERS.sunder = function(ctx, eff, source, target, card)
    local wasAlive = Actor.isActive(target)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    if wasAlive and target.hp <= 0 and Actor.isActive(source) then
        ctx:gainEnergy(eff.energyOnKill or 3, "sunder")
    end
    return dealt
end

HANDLERS.claw = function(ctx, eff, source, target, card)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    ctx.clawBonus = (ctx.clawBonus or 0) + (eff.bonus or 2)
    return dealt
end

HANDLERS.ftl = function(ctx, eff, source, target, card)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    local threshold = eff.threshold or (card and card.upgraded and 4 or 3)
    if (ctx.cardsPlayedThisTurn or 0) <= threshold then
        ctx:drawCards(eff.draw or 1)
    end
    return dealt
end

HANDLERS.streamline = function(ctx, eff, source, target, card)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    if card and card.cost and card.cost > 0 then
        card.cost = max(0, card.cost - (eff.costReduction or 1))
    end
    return dealt
end

HANDLERS.blizzard = function(ctx, eff, source, _, card)
    local frost = ctx.orbs and ctx.orbs.channeledCounts and ctx.orbs.channeledCounts.frost or 0
    local mult = eff.value or (card and card.upgraded and 3 or 2)
    if frost <= 0 then
        return 0
    end
    return HANDLERS.damageAll(ctx, { op = "damageAll", value = frost * mult, fixed = false }, source, nil, card)
end

HANDLERS.thunderStrike = function(ctx, eff, source, _, card)
    local lightning = ctx.orbs and ctx.orbs.channeledCounts and ctx.orbs.channeledCounts.lightning or 0
    if lightning <= 0 then
        return 0
    end
    return HANDLERS.damageRandom(ctx, { op = "damageRandom", value = eff.value or 7, times = lightning, fixed = false }, source, nil, card)
end

HANDLERS.barrage = function(ctx, eff, source, target, card)
    local count = ctx.orbs and #ctx.orbs.balls or 0
    if count <= 0 then
        return 0
    end
    return HANDLERS.damage(ctx, { op = "damage", value = eff.value or 4, times = count, fixed = false }, source, target, card)
end

-- Block primitives
HANDLERS.block = function(ctx, eff, source)
    if eff.target == "random_ally" then
        local allies = {}
        for _, e in ipairs(livingEnemies(ctx)) do
            if e ~= source then
                allies[#allies + 1] = e
            end
        end
        local recipient = source
        if #allies > 0 then
            local rng = ctx.aiRng or ctx.rng
            local idx = rng and (Rng.randomInt(rng, #allies - 1) + 1) or 1
            recipient = allies[idx]
        end
        return Actor.gainBlock(ctx, recipient, eff.value or 0, eff.fixed == true)
    elseif eff.target == "all_allies" then
        local total = 0
        for _, e in ipairs(livingEnemies(ctx)) do
            total = total + Actor.gainBlock(ctx, e, eff.value or 0, eff.fixed == true)
        end
        return total
    end
    return Actor.gainBlock(ctx, source, eff.value or 0, eff.fixed == true)
end

HANDLERS.doubleBlock = function(ctx, _, source)
    if source.block > 0 then
        Actor.gainBlock(ctx, source, source.block, true)
    end
end
HANDLERS.double_block = HANDLERS.doubleBlock

HANDLERS.secondWind = function(ctx, eff, source)
    local exhausted = 0
    for i = #ctx.hand, 1, -1 do
        local def = Cards.resolveDef(ctx.cardCatalog, ctx.hand[i])
        if def.type ~= "attack" then
            ctx:exhaustCard(ctx.hand[i], ctx.hand)
            exhausted = exhausted + 1
        end
    end
    for _ = 1, exhausted do
        Actor.gainBlock(ctx, source, eff.value or 5, false)
    end
end

HANDLERS.stack = function(ctx, eff, source, _, card)
    local bonus = eff.bonus or (card and card.upgraded and 3 or 0)
    Actor.gainBlock(ctx, source, #ctx.discard + bonus, false)
end

HANDLERS.autoShields = function(ctx, eff, source)
    if (source.block or 0) == 0 then
        Actor.gainBlock(ctx, source, eff.value or 11, false)
    end
end

HANDLERS.reinforcedBody = function(ctx, eff, source, _, _, xValue)
    local times = xValue or 0
    for _ = 1, times do
        Actor.gainBlock(ctx, source, eff.value or 7, false)
    end
end

-- Draw / Discard / Exhaust / Pile manipulation
HANDLERS.draw = function(ctx, eff)
    return ctx:drawCards(eff.value or 1)
end

-- @FEATURE_START:ineffaCharacter
HANDLERS.compileDriver = function(ctx)
    local n = Orbs.distinctKinds(ctx)
    if n > 0 then
        ctx:drawCards(n)
    end
end
-- @FEATURE_END:ineffaCharacter

HANDLERS.scrape = function(ctx, eff, source, target, card)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    local count = eff.draw or (card and card.upgraded and 5 or 4)
    local beforeLen = #ctx.hand
    ctx:drawCards(count)
    for i = #ctx.hand, beforeLen + 1, -1 do
        local drawn = ctx.hand[i]
        local def = Cards.resolveDef(ctx.cardCatalog, drawn)
        local c = Cards.effectiveCost(ctx, drawn, def)
        if c ~= 0 then
            ctx:discardCard(drawn, ctx.hand)
        end
    end
    return dealt
end

HANDLERS.reboot = function(ctx, eff)
    while #ctx.hand > 0 do
        ctx.draw[#ctx.draw + 1] = table.remove(ctx.hand)
    end
    while #ctx.discard > 0 do
        ctx.draw[#ctx.draw + 1] = table.remove(ctx.discard)
    end
    Rng.shuffle(ctx.shuffleRng or ctx.rng, ctx.draw)
    ctx:emit("reshuffle", {})
    ctx:drawCards(eff.value or 4)
end

HANDLERS.allForOne = function(ctx, eff, source, target, card)
    local dealt = HANDLERS.damage(ctx, eff, source, target, card)
    for i = #ctx.discard, 1, -1 do
        if #ctx.hand >= ctx.maxHand then
            break
        end
        local c = ctx.discard[i]
        local def = Cards.resolveDef(ctx.cardCatalog, c)
        if Cards.effectiveCost(ctx, c, def) == 0 then
            table.remove(ctx.discard, i)
            ctx.hand[#ctx.hand + 1] = c
        end
    end
    return dealt
end

HANDLERS.exhaustRandom = function(ctx, eff)
    local count = eff.value or 1
    for _ = 1, count do
        if #ctx.hand == 0 then
            break
        end
        local rng = ctx.cardRandomRng or ctx.rng
        local idx = rng and (Rng.randomInt(rng, #ctx.hand - 1) + 1) or 1
        ctx:exhaustCard(ctx.hand[idx], ctx.hand)
    end
end

HANDLERS.exhaustNonAttacks = function(ctx)
    for i = #ctx.hand, 1, -1 do
        local def = Cards.resolveDef(ctx.cardCatalog, ctx.hand[i])
        if def.type ~= "attack" then
            ctx:exhaustCard(ctx.hand[i], ctx.hand)
        end
    end
end

HANDLERS.exhaustHand = function(ctx, eff)
    if eff.uid then
        for i, c in ipairs(ctx.hand) do
            if c.uid == eff.uid then
                ctx:exhaustCard(c, ctx.hand)
                return
            end
        end
    end
end

HANDLERS.exhaustChoose = function(ctx, eff)
    if #ctx.hand == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.hand)
    if #ctx.hand <= count and not eff.optional then
        for _ = 1, count do
            ctx:exhaustCard(ctx.hand[1], ctx.hand)
        end
        return
    end
    ctx:suspendForChoice({
        kind = "exhaust_hand",
        pile = "hand",
        min = eff.optional and 0 or count,
        max = count,
    })
end
HANDLERS.exhaust = HANDLERS.exhaustChoose

HANDLERS.exhaustMany = function(ctx)
    if #ctx.hand == 0 then
        return
    end
    ctx:suspendForChoice({
        kind = "exhaust_hand",
        pile = "hand",
        min = 0,
        max = #ctx.hand,
    })
end

HANDLERS.requestDiscard = function(ctx, eff)
    if #ctx.hand == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.hand)
    if #ctx.hand <= count then
        while #ctx.hand > 0 do
            ctx:discardCard(ctx.hand[1], ctx.hand)
        end
        return
    end
    ctx:suspendForChoice({
        kind = "discard_hand",
        pile = "hand",
        min = count,
        max = count,
    })
end
HANDLERS.discard = HANDLERS.requestDiscard

HANDLERS.discardRedraw = function(ctx)
    if #ctx.hand == 0 then
        return
    end
    ctx:suspendForChoice({
        kind = "discard_redraw",
        pile = "hand",
        min = 0,
        max = #ctx.hand,
    })
end

HANDLERS.upgradeHand = function(ctx, eff)
    if eff.all then
        for _, c in ipairs(ctx.hand) do
            if Cards.upgrade(ctx.cardCatalog, c) then
                ctx:emit("card_upgraded", { uid = c.uid, cardId = c.cardId })
            end
        end
        return
    end
    local eligible = {}
    for i, c in ipairs(ctx.hand) do
        if Cards.canUpgrade(ctx.cardCatalog, c) then
            eligible[#eligible + 1] = i
        end
    end
    if #eligible == 0 then
        return
    end
    if #eligible == 1 then
        local c = ctx.hand[eligible[1]]
        Cards.upgrade(ctx.cardCatalog, c)
        ctx:emit("card_upgraded", { uid = c.uid, cardId = c.cardId })
        return
    end
    ctx:suspendForChoice({
        kind = "upgrade_hand",
        pile = "hand",
        min = 1,
        max = 1,
        eligibleIndices = eligible,
    })
end
HANDLERS.upgrade_hand = HANDLERS.upgradeHand

HANDLERS.handToDraw = function(ctx, eff)
    if #ctx.hand == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.hand)
    if #ctx.hand <= count then
        while #ctx.hand > 0 do
            ctx:putOnDrawPile("hand", 1)
        end
        return
    end
    ctx:suspendForChoice({
        kind = "hand_to_draw",
        pile = "hand",
        min = count,
        max = count,
    })
end

HANDLERS.discardToDraw = function(ctx, eff)
    if #ctx.discard == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.discard)
    if #ctx.discard <= count then
        while #ctx.discard > 0 do
            ctx:putOnDrawPile("discard", 1)
        end
        return
    end
    ctx:suspendForChoice({
        kind = "discard_to_draw",
        pile = "discard",
        min = count,
        max = count,
    })
end

HANDLERS.discardToHand = function(ctx, eff)
    if #ctx.discard == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.discard)
    if #ctx.discard <= count then
        for _ = 1, count do
            local c = table.remove(ctx.discard, 1)
            if eff.zeroCostForTurn then
                c.costForTurn = 0
            end
            if #ctx.hand < ctx.maxHand then
                ctx.hand[#ctx.hand + 1] = c
            else
                ctx.discard[#ctx.discard + 1] = c
            end
        end
        return
    end
    ctx:suspendForChoice({
        kind = "discard_to_hand",
        pile = "discard",
        min = count,
        max = count,
        zeroCostForTurn = eff.zeroCostForTurn == true,
    })
end
HANDLERS.hologram = HANDLERS.discardToHand

HANDLERS.recoverExhaust = function(ctx, eff)
    local eligible = {}
    for i, c in ipairs(ctx.exhaust) do
        if (c.cardId or c.id) ~= "exhume" then
            eligible[#eligible + 1] = i
        end
    end
    if #eligible == 0 then
        return
    end
    if #eligible == 1 then
        local c = table.remove(ctx.exhaust, eligible[1])
        if #ctx.hand < ctx.maxHand then
            ctx.hand[#ctx.hand + 1] = c
        else
            ctx.discard[#ctx.discard + 1] = c
        end
        return
    end
    ctx:suspendForChoice({
        kind = "recover_exhaust",
        pile = "exhaust",
        min = 1,
        max = min(eff.value or 1, #eligible),
        eligibleIndices = eligible,
    })
end

HANDLERS.seek = function(ctx, eff)
    if #ctx.draw == 0 then
        return
    end
    local count = min(eff.value or 1, #ctx.draw)
    ctx:suspendForChoice({
        kind = "draw_to_hand",
        pile = "draw",
        min = 1,
        max = count,
    })
end

HANDLERS.dualWield = function(ctx, eff)
    local eligible = {}
    for i, c in ipairs(ctx.hand) do
        local def = Cards.resolveDef(ctx.cardCatalog, c)
        if def.type == "attack" or def.type == "power" then
            eligible[#eligible + 1] = i
        end
    end
    if #eligible == 0 then
        return
    end
    local copies = eff.value or 1
    if #eligible == 1 then
        local base = ctx.hand[eligible[1]]
        for _ = 1, copies do
            if #ctx.hand < ctx.maxHand then
                ctx.hand[#ctx.hand + 1] = ctx:cloneCard(base)
            end
        end
        return
    end
    ctx:suspendForChoice({
        kind = "dual_wield",
        pile = "hand",
        min = 1,
        max = 1,
        copies = copies,
        eligibleIndices = eligible,
    })
end

HANDLERS.playTop = function(ctx, eff)
    local count = eff.value or 1
    if count <= 0 or ctx.forceEndPlayerTurn then return end
    if #ctx.draw == 0 and #ctx.discard > 0 then
        ctx:reshuffleDiscardIntoDraw()
    end
    local top = table.remove(ctx.draw)
    if not top then
        return
    end
    ctx:playCardInstance(top, randomLivingEnemy(ctx), {
        free = true,
        exhaustOverride = eff.exhaust == true,
        fromAutoPlay = true,
    })
    local remaining = count - 1
    if remaining > 0 then
        ctx:enqueueBottom({ op = "playTop", value = remaining, exhaust = eff.exhaust })
    end
end
HANDLERS.playTopCards = HANDLERS.playTop

-- Temp card creation
HANDLERS.addCardToDiscard = function(ctx, eff, _, _, card)
    local cid = eff.card or (card and card.cardId)
    if cid then
        makeTempCard(ctx, cid, "discard", eff.value or 1, { upgraded = eff.upgraded or (card and card.upgraded) })
    end
end

HANDLERS.makeTempCardInDiscard = function(ctx, eff)
    makeTempCard(ctx, eff.card or "burn", "discard", eff.value or 1, { upgraded = eff.upgraded == true })
end

HANDLERS.makeTempCardInDraw = function(ctx, eff)
    makeTempCard(ctx, eff.card or "dazed", "draw", eff.value or 1, { upgraded = eff.upgraded == true })
end

HANDLERS.makeTempCardInHand = function(ctx, eff)
    makeTempCard(ctx, eff.card or "strike", "hand", eff.value or 1, {
        upgraded = eff.upgraded == true,
        costForTurn = eff.zeroCostForTurn and 0 or nil,
    })
end

HANDLERS.add_card = function(ctx, eff)
    makeTempCard(ctx, eff.card, eff.pile or "discard", eff.value or 1, { upgraded = eff.upgraded == true })
end

HANDLERS.generateAttack = function(ctx, eff)
    local pool = ctx:cardPoolByType(eff.kind or "attack")
    if #pool == 0 then
        return
    end
    local rng = ctx.cardRandomRng or ctx.rng
    local chosen = pool[Rng.randomInt(rng, #pool - 1) + 1]
    makeTempCard(ctx, chosen, "hand", eff.value or 1, { costForTurn = 0 })
end

HANDLERS.discover = function(ctx, eff)
    local pool = ctx:cardPoolByType(eff.kind or "any", false, eff.exclude)
    if #pool == 0 then
        return
    end
    local rng = ctx.cardRandomRng or ctx.rng
    local options = {}
    local used = {}
    local picks = min(3, #pool)
    while #options < picks do
        local cid = pool[Rng.randomInt(rng, #pool - 1) + 1]
        if not used[cid] then
            used[cid] = true
            options[#options + 1] = cid
        end
    end
    ctx:suspendForChoice({
        kind = "discover_card",
        min = 1,
        max = 1,
        options = options,
        copies = eff.value or 1,
        zeroCostForTurn = true,
    })
end

-- Energy / HP / Gold / Escape
HANDLERS.energy = function(ctx, eff)
    ctx:gainEnergy(eff.value or 0, "effect")
end
HANDLERS.gain_energy = HANDLERS.energy

HANDLERS.loseHp = function(ctx, eff, source)
    Actor.loseHp(ctx, source, eff.value or 0, source, "card")
end
HANDLERS.lose_hp = HANDLERS.loseHp

HANDLERS.heal = function(ctx, eff, source)
    Actor.heal(ctx, source, eff.value or 0, "effect")
end

HANDLERS.healPercent = function(ctx, eff, source)
    local amt = floor(source.maxHp * (eff.value or 20) / 100.0 + 0.5)
    Actor.heal(ctx, source, max(1, amt), "potion")
end

HANDLERS.increaseMaxHp = function(ctx, eff, source)
    local gain = eff.value or 0
    if gain > 0 then
        source.maxHp = source.maxHp + gain
        Actor.heal(ctx, source, gain, "max_hp_gain")
        ctx:emit("max_hp_changed", { target = source.id, delta = gain, maxHp = source.maxHp })
    end
end

HANDLERS.stealGold = function(ctx, eff, source, target)
    local amt = eff.value or Actor.getStatus(source, "thievery")
    if amt <= 0 or not target then
        return 0
    end
    local stolen = min(target.gold or 0, amt)
    target.gold = (target.gold or 0) - stolen
    source.stolenGold = (source.stolenGold or 0) + stolen
    ctx:emit("gold_stolen", { source = source.id, target = target.id, amount = stolen })
    return stolen
end
HANDLERS.steal_gold = HANDLERS.stealGold

HANDLERS.escape = function(ctx, _, source)
    if source == ctx.player then
        ctx.smoked = true
        ctx.phase = "escaped"
        ctx:emit("player_escaped", {})
    else
        source.escaped = true
        source.hp = 0
        ctx:emit("enemy_escaped", { enemy = source.id })
    end
end

-- Status / Power primitives
HANDLERS.applyStatus = function(ctx, eff, source, target)
    if not Actor.isActive(target) then
        return false
    end
    local ok = Actor.applyStatus(ctx, target, eff.status, eff.value or 0, source, source ~= ctx.player)
    if ok and eff.status == "corruption" and target == ctx.player and ctx.applyCorruptionToPiles then
        ctx:applyCorruptionToPiles()
    end
    return ok
end
HANDLERS.apply_status = HANDLERS.applyStatus

HANDLERS.applyStatusAll = function(ctx, eff, source)
    local targets = (source == ctx.player) and livingEnemies(ctx) or { ctx.player }
    for _, t in ipairs(targets) do
        if Actor.isActive(t) then
            Actor.applyStatus(ctx, t, eff.status, eff.value or 0, source, source ~= ctx.player)
        end
    end
end
HANDLERS.apply_status_all = HANDLERS.applyStatusAll

HANDLERS.gainStatus = function(ctx, eff, source)
    local ok = Actor.applyStatus(ctx, source, eff.status, eff.value or 0, source, source ~= ctx.player)
    if ok and eff.status == "corruption" and source == ctx.player and ctx.applyCorruptionToPiles then
        ctx:applyCorruptionToPiles()
    end
    return ok
end
HANDLERS.gain_status = HANDLERS.gainStatus

HANDLERS.gainTemporaryStrength = function(ctx, eff, source)
    return Actor.addTemporaryStrength(ctx, source, eff.value or 0)
end

HANDLERS.gainTemporaryDexterity = function(ctx, eff, source)
    return Actor.addTemporaryDexterity(ctx, source, eff.value or 0)
end

HANDLERS.doubleStrength = function(ctx, _, source)
    local str = Actor.getStatus(source, "strength")
    if str ~= 0 then
        Actor.applyStatus(ctx, source, "strength", str, source)
    end
end

HANDLERS.noDrawThisTurn = function(ctx, _, source)
    Actor.applyStatus(ctx, source, "no_draw", 1, source)
end

HANDLERS.spotWeakness = function(ctx, eff, source, target)
    if isAttackIntent(target) then
        Actor.applyStatus(ctx, source, "strength", eff.value or 3, source)
    end
end

HANDLERS.applyBias = function(ctx, eff, source)
    Actor.applyStatus(ctx, source, "bias", eff.value or 1, source)
end

-- @FEATURE_START:ineffaCharacter
-- Orb primitives (Ineffa / Defect)
HANDLERS.channelOrb = function(ctx, eff)
    local count = eff.value or 1
    local kind = eff.orb or "lightning"
    for _ = 1, count do
        if kind == "random" then
            local rng = ctx.cardRandomRng or ctx.rng
            local idx = rng and (Rng.randomInt(rng, 3) + 1) or 1
            Orbs.channel(ctx, Orbs.ORDERED_KINDS[idx])
        else
            Orbs.channel(ctx, kind)
        end
    end
end
HANDLERS.channel_orb = HANDLERS.channelOrb

HANDLERS.evokeOrb = function(ctx, eff)
    local count = eff.value or 1
    for _ = 1, count do
        Orbs.evoke(ctx, true)
    end
end
HANDLERS.evoke_orb = HANDLERS.evokeOrb

HANDLERS.dualcastOrb = function(ctx)
    Orbs.dualcast(ctx)
end
HANDLERS.dualcast_orb = HANDLERS.dualcastOrb

HANDLERS.multicastOrb = function(ctx, eff, _, _, _, xValue)
    local times = (xValue or 0) + (eff.bonus or 0)
    Orbs.multicast(ctx, times)
end

HANDLERS.darkImpulseOrb = function(ctx)
    Orbs.darkImpulse(ctx)
end

HANDLERS.gainOrbSlots = function(ctx, eff)
    Orbs.increaseSlots(ctx, eff.value or 1)
end
HANDLERS.gain_orb_slot = HANDLERS.gainOrbSlots

HANDLERS.loseOrbSlots = function(ctx, eff)
    Orbs.decreaseSlots(ctx, eff.value or 1)
end
HANDLERS.lose_orb_slot = HANDLERS.loseOrbSlots

HANDLERS.gainFocus = function(ctx, eff, source)
    Actor.applyStatus(ctx, source, "focus", eff.value or 0, source)
end
HANDLERS.gain_focus = HANDLERS.gainFocus

HANDLERS.tempest = function(ctx, eff, _, _, _, xValue)
    local count = (xValue or 0) + (eff.bonus or 0)
    for _ = 1, count do
        Orbs.channel(ctx, "lightning")
    end
end

HANDLERS.rainbow = function(ctx)
    Orbs.channel(ctx, "lightning")
    Orbs.channel(ctx, "frost")
    Orbs.channel(ctx, "dark")
end

HANDLERS.chaos = function(ctx, eff)
    HANDLERS.channelOrb(ctx, { orb = "random", value = eff.value or 1 })
end

HANDLERS.recursion = function(ctx)
    local o = Orbs.ensure(ctx)
    if #o.balls == 0 then
        return
    end
    local preserved = { kind = o.balls[1].kind, stored = o.balls[1].stored }
    Orbs.evoke(ctx, true)
    Orbs.channel(ctx, preserved.kind, preserved)
end

HANDLERS.fission = function(ctx, eff)
    local o = Orbs.ensure(ctx)
    local count = #o.balls
    if count == 0 then
        return
    end
    if eff.evoke then
        for _ = 1, count do
            Orbs.evoke(ctx, true)
        end
    else
        o.balls = {}
    end
    ctx:gainEnergy(count, "fission")
    ctx:drawCards(count)
end

HANDLERS.orbImpulse = function(ctx)
    Orbs.impulse(ctx)
end

HANDLERS.compileDriverDraw = function(ctx, eff)
    local o = ctx.orbs
    if not o or not o.balls or #o.balls == 0 then
        return
    end
    local seen = {}
    local unique = 0
    for _, b in ipairs(o.balls) do
        if b.kind and not seen[b.kind] then
            seen[b.kind] = true
            unique = unique + 1
        end
    end
    if unique > 0 then
        ctx:drawCards(unique * (eff.value or 1))
    end
end
-- @FEATURE_END:ineffaCharacter

HANDLERS.randomizeHandCost = function(ctx)
    local rng = ctx.cardRandomRng or ctx.rng
    for _, c in ipairs(ctx.hand) do
        local def = Cards.resolveDef(ctx.cardCatalog, c)
        if not Cards.isUnplayable(def) and def.cost ~= nil and def.cost >= 0 then
            local newCost = rng and Rng.randomInt(rng, 3) or 1
            c.cost = newCost
            c.costForTurn = newCost
        end
    end
end

-- @FEATURE_START:ineffaCharacter
HANDLERS.channelDarkAllSlots = function(ctx, eff)
    local o = Orbs.ensure(ctx)
    local total = (o.slots or 0) * (eff.value or 1)
    for _ = 1, total do
        Orbs.channel(ctx, "dark")
    end
end
HANDLERS.essenceOfDarkness = HANDLERS.channelDarkAllSlots

-- Compiled Ineffa (Defect) card ops (24 ops from data_cards.lua)
HANDLERS.aggregateEnergy = function(ctx, eff)
    local divisor = max(1, eff.value or 4)
    local gain = floor(#(ctx.draw or {}) / divisor)
    if gain > 0 then ctx:gainEnergy(gain, "aggregate") end
end

HANDLERS.barrageDamage = function(ctx, eff, source, target, card, xValue)
    local orbCount = ctx.orbs and #(ctx.orbs.balls or {}) or 0
    if orbCount > 0 then
        HANDLERS.damage(ctx, { value = eff.value or 4, times = orbCount }, source, target, card, xValue)
    end
end

HANDLERS.blizzardDamage = function(ctx, eff, source, _, card)
    local frost = ctx.orbs and ctx.orbs.channeledCounts and ctx.orbs.channeledCounts.frost or 0
    local dmg = frost * (eff.perOrb or eff.value or 2)
    if dmg > 0 then
        HANDLERS.damageAll(ctx, { value = dmg }, source, nil, card, 0)
    end
end

HANDLERS.chaosOrbs = HANDLERS.chaos
HANDLERS.multiCastOrb = HANDLERS.multicastOrb
HANDLERS.randomEngineAttack = HANDLERS.damageRandom
HANDLERS.tempestOrbs = HANDLERS.tempest

HANDLERS.nextEnergy = function(ctx, eff, source)
    Actor.applyStatus(ctx, source, eff.status or "energized_blue", eff.value or 1, source)
end

HANDLERS.chillOrbs = function(ctx, eff)
    local enemies = livingEnemies(ctx)
    for _ = 1, #enemies * (eff.value or 1) do
        Orbs.channel(ctx, "frost")
    end
end

HANDLERS.growClaws = function(ctx, eff)
    ctx.clawBonus = (ctx.clawBonus or 0) + (eff.value or 2)
end

HANDLERS.doubleEnergy = function(ctx)
    local cur = ctx.energy or 0
    if cur > 0 then ctx:gainEnergy(cur, "double_energy") end
end

HANDLERS.gainOrbPower = function(ctx, eff, source)
    Actor.applyStatus(ctx, source, eff.status, eff.value or 1, source)
end

HANDLERS.gainCardTriggerPower = function(ctx, eff, source)
    local st = eff.status == "heat_sinks" and "heatsinks" or eff.status
    Actor.applyStatus(ctx, source, st, eff.value or 1, source)
end

HANDLERS.ftlDamage = function(ctx, eff, source, target, card, xValue)
    local dealt = HANDLERS.damage(ctx, { value = eff.value or 5 }, source, target, card, xValue)
    if (ctx.cardsPlayedThisTurn or 0) < (eff.threshold or 3) then
        ctx:drawCards(1)
    end
    return dealt
end

HANDLERS.weakIfAttacking = function(ctx, eff, source, target)
    if target and isAttackIntent(target) then
        Actor.applyStatus(ctx, target, "weak", eff.value or 1, source, false)
    end
end

HANDLERS.applyLockOn = function(ctx, eff, source, target)
    if target then
        Actor.applyStatus(ctx, target, "lock_on", eff.value or 2, source, false)
    end
end

HANDLERS.removeBlock = function(_, _, _, target)
    if target and target.block and target.block > 0 then
        target.block = 0
    end
end

HANDLERS.xBlock = function(ctx, eff, source, _, _, xValue)
    for _ = 1, max(0, xValue or 0) do
        Actor.gainBlock(ctx, source, eff.value or 7, false)
    end
end

HANDLERS.stackBlock = function(ctx, eff, source)
    local base = #(ctx.discard or {}) + (eff.value or 0)
    Actor.gainBlock(ctx, source, base, false)
end

HANDLERS.loseSteamBlock = function(_, eff, _, _, card)
    if card then
        card.steamLoss = (card.steamLoss or 0) + (eff.value or 1)
    end
end

HANDLERS.reduceStreamlineCost = function(_, eff, _, _, card)
    if card and type(card.cost) == "number" and card.cost > 0 then
        card.cost = max(0, card.cost - (eff.value or 1))
    end
end

HANDLERS.sunderDamage = function(ctx, eff, source, target, card, xValue)
    local before = target and target.hp or 0
    local dealt = HANDLERS.damage(ctx, { value = eff.value or 24 }, source, target, card, xValue)
    if before > 0 and target and target.hp <= 0 then
        ctx:gainEnergy(3, "sunder")
    end
    return dealt
end

HANDLERS.pileChoice = function(ctx, eff)
    local count = eff.value or 1
    local srcPile = (eff.mode == "seek") and ctx.draw or ctx.discard
    for _ = 1, count do
        if #(srcPile or {}) == 0 or #ctx.hand >= (ctx.maxHand or 10) then break end
        ctx.hand[#ctx.hand + 1] = table.remove(srcPile)
    end
end

HANDLERS.defectFinal = function(ctx, eff, source, _, card)
    local action = eff.action
    local val = eff.value or 1
    if action == "power" then
        local st = eff.status == "self_repair" and "repair" or eff.status
        Actor.applyStatus(ctx, source, st, val, source)
    elseif action == "generate" then
        local pool = {}
        for _, id in ipairs(Cards.poolIds(ctx.cardCatalog, ctx.character or "defect", eff.rarity, eff.cardType)) do
            if not Cards.lookup(ctx.cardCatalog, id).healing then pool[#pool + 1] = id end
        end
        if #pool == 0 then return end
        for _ = 1, val do
            local id = pool[Rng.randomInt(ctx.cardRandomRng, #pool - 1) + 1]
            makeTempCard(ctx, id, "hand", 1)
        end
    elseif action == "all_for_one" then
        for i = #(ctx.discard or {}), 1, -1 do
            if #ctx.hand >= (ctx.maxHand or 10) then break end
            local c = ctx.discard[i]
            local d = Cards.resolveDef(ctx.cardCatalog, c)
            local cost = Cards.effectiveCost(ctx, c, d)
            if cost == 0 then
                ctx.hand[#ctx.hand + 1] = table.remove(ctx.discard, i)
            end
        end
    elseif action == "fission" then
        HANDLERS.fission(ctx, { evoke = (card and card.upgraded) == true })
    elseif action == "genetic" then
        local bonus = (card and card.blockBonus) or 0
        Actor.gainBlock(ctx, source, 1 + bonus, false)
        if card then ctx:growPermanentCard(card, "blockBonus", val) end
    elseif action == "reboot" then
        while #(ctx.hand or {}) > 0 do
            ctx.draw[#ctx.draw + 1] = table.remove(ctx.hand)
        end
        while #(ctx.discard or {}) > 0 do
            ctx.draw[#ctx.draw + 1] = table.remove(ctx.discard)
        end
        Rng.shuffle(ctx.shuffleRng or ctx.rng, ctx.draw)
        ctx:drawCards(max(1, val))
    elseif action == "recursion" then
        HANDLERS.recursion(ctx)
    elseif action == "recycle" then
        if #ctx.hand == 1 then
            ctx:recycleCard(ctx.hand[1])
        elseif #ctx.hand > 1 then
            ctx:suspendForChoice({ kind = "recycle_hand", pile = "hand", min = 1, max = 1 })
        end
    elseif action == "scrape" then
        local before = #(ctx.hand or {})
        ctx:drawCards(max(1, val))
        for i = #(ctx.hand or {}), before + 1, -1 do
            local c = ctx.hand[i]
            local d = Cards.resolveDef(ctx.cardCatalog, c)
            local cost = Cards.effectiveCost(ctx, c, d)
            if cost == nil or cost ~= 0 then
                table.remove(ctx.hand, i)
                ctx:discardCard(c, "hand")
            end
        end
    elseif action == "white_noise" then
        local pool = ctx.cardPoolByType and ctx:cardPoolByType("power") or { "defragment" }
        if #pool == 0 then pool = { "defragment" } end
        local rng = ctx.cardRandomRng or ctx.rng
        local pick = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
        makeTempCard(ctx, pick, "hand", 1, { costForTurn = 0 })
    end
end
-- @FEATURE_END:ineffaCharacter

local function defeatedForReward(target, before)
    return target and before > 0 and target.hp <= 0 and not target.escaped and not target.halfDead
        and not target.minion and Actor.getStatus(target, "minion") == 0
end

HANDLERS.ritualDagger = function(ctx, eff, source, target, card)
    local base = (eff.value or 15) + (card and card.damageBonus or 0)
    local before = target and target.hp or 0
    local lost = Actor.dealDamage(ctx, source, target, base, false, { card = card })
    if card and defeatedForReward(target, before) then
        local bonus = eff.bonus or (card and card.upgraded and 5 or 3)
        ctx:growPermanentCard(card, "damageBonus", bonus)
    end
    return lost
end

HANDLERS.reduceRandomHandCostZero = function(ctx)
    local candidates = {}
    for _, c in ipairs(ctx.hand or {}) do
        local def = Cards.resolveDef(ctx.cardCatalog, c)
        local effCost = Cards.effectiveCost(ctx, c, def)
        if effCost ~= nil and effCost > 0 then
            candidates[#candidates + 1] = c
        end
    end
    if #candidates == 0 then
        return
    end
    local rng = ctx.cardRandomRng or ctx.rng
    local idx = rng and (Rng.randomInt(rng, #candidates - 1) + 1) or 1
    local picked = candidates[idx]
    picked.cost = 0
    picked.costForTurn = 0
end

HANDLERS.fatalRevive = function()
    -- Passive potion effect handled by Potions.tryFairyRevive on fatal damage.
end

-- Unified handler for compiled colorless cards (`op = "colorless"`, dispatched by `eff.kind`).
HANDLERS.colorless = function(ctx, eff, source, target, card, xValue)
    local kind = eff.kind
    local val = eff.value or 0
    local rng = ctx.cardRandomRng or ctx.rng
    local cid = card and (card.cardId or card.id) or nil

    if kind == "apotheosis" then
        for _, pile in ipairs({ ctx.hand, ctx.draw, ctx.discard, ctx.exhaust }) do
            for _, c in ipairs(pile or {}) do
                Cards.upgrade(ctx.cardCatalog, c)
            end
        end
    elseif kind == "generateDraw" then
        local cardType = (cid == "chrysalis") and "skill" or "attack"
        local pool = ctx.cardPoolByType and ctx:cardPoolByType(cardType) or { "strike" }
        if #pool == 0 then pool = { "strike" } end
        for _ = 1, max(1, val) do
            local pick = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
            makeTempCard(ctx, pick, "draw", 1, { cost = 0 })
        end
    elseif kind == "shackles" then
        if target and Actor.isActive(target) then
            local applied = Actor.applyStatus(ctx, target, "strength", -val, source, false)
            if applied then
                target.shiftingGainBack = (target.shiftingGainBack or 0) + val
            end
        end
    elseif kind == "deepBreath" then
        if ctx.reshuffleDiscardIntoDraw then
            ctx:reshuffleDiscardIntoDraw()
        end
    elseif kind == "discovery" then
        HANDLERS.discover(ctx, { kind = "any", value = 1, exclude = cid }, source, target, card, xValue)
    elseif kind == "enlightenment" then
        for _, c in ipairs(ctx.hand or {}) do
            local def = Cards.resolveDef(ctx.cardCatalog, c)
            local effCost = Cards.effectiveCost(ctx, c, def)
            if effCost ~= nil and effCost > 1 then
                c.costForTurn = 1
                if card and card.upgraded then
                    c.cost = 1
                end
            end
        end
    elseif kind == "forethought" then
        local count = #ctx.hand
        if count == 1 and val == 0 then
            ctx:putOnDrawPile("hand", 1, true)
        elseif count > 0 then
            ctx:suspendForChoice({
                kind = "hand_to_draw_bottom",
                pile = "hand",
                min = val == 0 and 1 or 0,
                max = val == 0 and 1 or count,
            })
        end
    elseif kind == "greed" then
        local before = target and target.hp or 0
        local dealt = Actor.dealDamage(ctx, source, target, val + (card and card.damageBonus or 0), false, { card = card })
        if defeatedForReward(target, before) then
            local goldGain = eff.gold or (card and card.upgraded and 25 or 20)
            if not (ctx.hasRelic and ctx:hasRelic("ectoplasm")) then
                ctx.player.gold = (ctx.player.gold or 0) + goldGain
            end
        end
        return dealt
    elseif kind == "impatience" then
        local hasAttack = false
        for _, c in ipairs(ctx.hand or {}) do
            local d = Cards.resolveDef(ctx.cardCatalog, c)
            if d and d.type == "attack" then hasAttack = true; break end
        end
        if not hasAttack then
            ctx:drawCards(max(1, val))
        end
    elseif kind == "generateColorless" then
        local pool = ctx:cardPoolByType("colorless", true)
        if #pool == 0 then return end
        for _ = 1, max(1, val) do
            local pick = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
            makeTempCard(ctx, pick, "hand", 1)
        end
    elseif kind == "madness" then
        HANDLERS.reduceRandomHandCostZero(ctx)
    elseif kind == "panache" then
        if Actor.getStatus(source, "panache") == 0 then
            Actor.applyStatus(ctx, source, "panache", ctx.PANACHE_INTERVAL, source)
        end
        source.panacheDamage = (source.panacheDamage or 0) + val
    elseif kind == "purity" then
        HANDLERS.exhaustChoose(ctx, { value = val, optional = true })
    elseif kind == "ritual" then
        return HANDLERS.ritualDagger(ctx, { value = eff.damage or 15, bonus = val > 0 and val or 3 }, source, target, card)
    elseif kind == "secret" then
        local eligible = {}
        for i = #(ctx.draw or {}), 1, -1 do
            if Cards.resolveDef(ctx.cardCatalog, ctx.draw[i]).type == eff.cardType then
                eligible[#eligible + 1] = i
            end
        end
        if #eligible > 0 then
            ctx:suspendForChoice({ kind = "draw_to_hand", pile = "draw", min = 1, max = 1, eligibleIndices = eligible })
        end
    elseif kind == "bomb" then
        ctx.pendingBombs = ctx.pendingBombs or {}
        ctx.pendingBombs[#ctx.pendingBombs + 1] = { turns = 3, damage = val }
        if Actor.getStatus(source, "colorless_bomb") == 0 then
            Actor.applyStatus(ctx, source, "colorless_bomb", 3, source)
        end
    elseif kind == "transmutation" then
        local pool = ctx:cardPoolByType("colorless", true)
        if #pool == 0 then return end
        for _ = 1, max(0, xValue or 0) do
            local pick = pool[rng and (Rng.randomInt(rng, #pool - 1) + 1) or 1]
            makeTempCard(ctx, pick, "hand", 1, { costForTurn = 0, upgraded = card and card.upgraded == true })
        end
    elseif kind == "violence" then
        local attacks = {}
        for i = #(ctx.draw or {}), 1, -1 do
            if Cards.resolveDef(ctx.cardCatalog, ctx.draw[i]).type == "attack" then
                attacks[#attacks + 1] = ctx.draw[i]
            end
        end
        for _ = 1, min(val, #attacks, ctx.maxHand - #ctx.hand) do
            local index = Rng.randomInt(rng, #attacks - 1) + 1
            local chosen = table.remove(attacks, index)
            for i, c in ipairs(ctx.draw) do
                if c == chosen then
                    ctx.hand[#ctx.hand + 1] = table.remove(ctx.draw, i)
                    break
                end
            end
        end
    end
end

-- Enemy-specific utility ops
HANDLERS.resolveCurlUp = function(ctx, eff)
    local target = eff.target
    if Actor.isActive(ctx.player) and Actor.isActive(target) then
        Actor.gainBlock(ctx, target, eff.value or 0, true)
        Actor.removeStatus(ctx, target, "curl_up")
    end
end

HANDLERS.enemyHealAll = function(ctx, eff)
    for _, e in ipairs(livingEnemies(ctx)) do
        Actor.heal(ctx, e, eff.value or 0, "enemy_heal")
    end
end

HANDLERS.enemyHealLowestAlly = function(ctx, eff)
    local best = nil
    local bestMissing = -1
    for _, e in ipairs(livingEnemies(ctx)) do
        local missing = (e.maxHp or 0) - (e.hp or 0)
        if missing > bestMissing then
            best = e
            bestMissing = missing
        end
    end
    if best then
        Actor.heal(ctx, best, eff.value or 0, "enemy_heal")
    end
end

HANDLERS.enemyBlockAll = function(ctx, eff)
    for _, e in ipairs(livingEnemies(ctx)) do
        Actor.gainBlock(ctx, e, eff.value or 0, true)
    end
end

HANDLERS.enemyBlockRandomAlly = function(ctx, eff, source)
    local allies = {}
    for _, e in ipairs(livingEnemies(ctx)) do
        if e ~= source then
            allies[#allies + 1] = e
        end
    end
    local target = source
    if #allies > 0 then
        local rng = ctx.aiRng or ctx.rng
        target = allies[rng and (Rng.randomInt(rng, #allies - 1) + 1) or 1]
    end
    if target then
        Actor.gainBlock(ctx, target, eff.value or 0, true)
    end
end

HANDLERS.enemyStrengthAll = function(ctx, eff, source)
    for _, e in ipairs(livingEnemies(ctx)) do
        Actor.applyStatus(ctx, e, "strength", eff.value or 0, source, true)
    end
end

HANDLERS.enemyStatusAll = function(ctx, eff, source)
    for _, e in ipairs(livingEnemies(ctx)) do
        Actor.applyStatus(ctx, e, eff.status, eff.value or 0, source, true)
    end
end

HANDLERS.enemyCleanseDebuffs = function(ctx, _, source)
    Actor.clearDebuffs(ctx, source)
end

HANDLERS.enemyVampireDamage = function(ctx, eff, source, target)
    local dealt = Actor.dealDamage(ctx, source, target or ctx.player, eff.value or 0, eff.fixed == true)
    if dealt > 0 and Actor.isActive(source) then
        Actor.heal(ctx, source, dealt, "vampire")
    end
    return dealt
end

HANDLERS.enemySummon = function(ctx, eff, source)
    if ctx.summonEnemy then
        local count = eff.count or 1
        for _ = 1, count do
            local enemyId = eff.enemyId
            if type(eff.pool) == "table" and #eff.pool > 0 then
                local rng = ctx.aiRng or ctx.rng
                enemyId = eff.pool[rng and (Rng.randomInt(rng, #eff.pool - 1) + 1) or 1]
            end
            if enemyId then
                ctx:summonEnemy(enemyId, { minion = eff.minion ~= false, maxEnemies = eff.maxEnemies or 5, owner = source })
            end
        end
    end
end

HANDLERS.enemyStealCard = function(ctx, _, source)
    -- Bronze Orb Stasis: steal highest-rarity card from draw (or discard if draw empty).
    local sourcePile = #(ctx.draw or {}) > 0 and ctx.draw or ctx.discard
    if not sourcePile or #sourcePile == 0 then
        return
    end
    local rank = { rare = 3, uncommon = 2, common = 1, basic = 0, special = 0, curse = 0 }
    local bestIdx = 1
    local bestRank = -1
    for i, c in ipairs(sourcePile) do
        local def = Cards.lookup(ctx.cardCatalog, c.cardId or c.id)
        local r = (def and rank[def.rarity]) or 0
        if r > bestRank then
            bestRank = r
            bestIdx = i
        end
    end
    local stolen = table.remove(sourcePile, bestIdx)
    if stolen and source then
        source.stasisCard = stolen
        Actor.applyStatus(ctx, source, "stasis", 1, source, true)
        ctx:emit("card_stasis", { enemy = source.id, cardId = stolen.cardId or stolen.id })
    end
end

HANDLERS.enemyExplode = function(ctx, eff, source)
    local dmg = eff.value or 30
    if Actor.isActive(source) and Actor.isActive(ctx.player) then
        Actor.dealDamage(ctx, source, ctx.player, dmg, true, { allowDeadSource = true, reason = "explode" })
    end
    if source then
        source.hp = 0
        ctx:emit("enemy_exploded", { enemy = source.id, damage = dmg })
    end
end

HANDLERS.enemyMakeTempCard = function(ctx, eff)
    makeTempCard(ctx, eff.cardId or "dazed", eff.pile or "discard", eff.value or 1, { upgraded = eff.upgraded == true })
end

HANDLERS.enemyAddCurse = function(ctx, eff)
    local cardId = eff.cardId or "parasite"
    ctx.addedPermanentCards = ctx.addedPermanentCards or {}
    ctx.addedPermanentCards[#ctx.addedPermanentCards + 1] = cardId
    ctx:emit("permanent_curse_added", { cardId = cardId })
end

-- Compiled data_enemies.lua Act 2 & Act 3 enemy ops
HANDLERS.awakenedVoid = function(ctx, eff)
    makeTempCard(ctx, "void", "draw", eff.value or 1)
end

HANDLERS.daggerExpenditure = function(ctx, _, source)
    if source then
        source.hp = 0
        ctx:emit("enemy_exploded", { enemy = source.id, damage = 0 })
    end
end

HANDLERS.enemyBronzeSpawn = function(ctx, eff, source)
    HANDLERS.enemySummon(ctx, { enemyId = "bronze_orb", count = eff.value or 2, maxEnemies = 3 }, source)
end

HANDLERS.enemyCleanse = HANDLERS.enemyCleanseDebuffs

HANDLERS.enemyEncourage = function(ctx, eff, source)
    HANDLERS.enemyStrengthAll(ctx, { value = eff.strength or eff.value or 3 }, source)
    HANDLERS.enemyBlockAll(ctx, { value = eff.block or 6 }, source)
end

HANDLERS.enemyRally = function(ctx, eff, source)
    HANDLERS.enemySummon(ctx, {
        pool = { "mad_gremlin", "sneaky_gremlin", "fat_gremlin", "shield_gremlin", "wizard_gremlin" },
        count = eff.value or 2,
        maxEnemies = 3,
    }, source)
end

HANDLERS.enemyStasis = HANDLERS.enemyStealCard

HANDLERS.enemyTorchSpawn = function(ctx, eff, source)
    HANDLERS.enemySummon(ctx, { enemyId = "torch_head", count = eff.value or 2, maxEnemies = 3 }, source)
end

HANDLERS.enemyTorchRevive = function(ctx, eff, source)
    HANDLERS.enemySummon(ctx, { enemyId = "torch_head", count = eff.value or 2, maxEnemies = 3 }, source)
end

HANDLERS.reptomancerSummon = function(ctx, eff, source)
    HANDLERS.enemySummon(ctx, { enemyId = "snake_dagger", count = eff.value or 1, maxEnemies = 5 }, source)
end

HANDLERS.timeEater = function(ctx, _, source)
    if source then
        Actor.clearDebuffs(ctx, source)
        local targetHp = floor((source.maxHp or 456) / 2)
        if source.hp < targetHp then
            Actor.heal(ctx, source, targetHp - source.hp, "haste")
        end
    end
end

HANDLERS.writhingParasite = function(ctx)
    HANDLERS.enemyAddCurse(ctx, { cardId = "parasite" })
end

HANDLERS.enemyBurnBoth = function(ctx, eff)
    makeTempCard(ctx, "burn", "discard", eff.value or 1, { upgraded = eff.upgraded == true })
    makeTempCard(ctx, "burn", "draw", eff.value or 1, { upgraded = eff.upgraded == true })
end

HANDLERS.enemyDazedDraw = function(ctx, eff)
    makeTempCard(ctx, "dazed", "draw", eff.value or 2)
end

HANDLERS.split = function(ctx, _, source)
    if ctx.splitEnemy then
        ctx:splitEnemy(source)
    end
end

-- Conditional wrapper
HANDLERS.conditional = function(ctx, eff, source, target, card, xValue)
    local cond = eff["if"] or eff.condition
    local ok = false
    if cond == "target_vulnerable" then
        ok = target ~= nil and Actor.getStatus(target, "vulnerable") > 0
    elseif cond == "target_intends_attack" then
        ok = isAttackIntent(target)
    elseif cond == "player_no_block" then
        ok = (ctx.player.block or 0) == 0
    elseif cond == "cards_played_le" then
        ok = (ctx.cardsPlayedThisTurn or 0) <= (eff.threshold or 3)
    end
    local branch = ok and eff["then"] or eff["else"]
    if type(branch) == "table" then
        for _, sub in ipairs(branch) do
            Effects.applyOne(ctx, sub, source, target, card, xValue)
        end
    end
end

function Effects.register(op, handler)
    assert(type(op) == "string" and type(handler) == "function", "invalid effect handler")
    HANDLERS[op] = handler
end

function Effects.supports(op)
    return HANDLERS[op] ~= nil
end

function Effects.applyOne(ctx, eff, source, target, card, xValue)
    assert(type(eff) == "table" and type(eff.op) == "string", "invalid effect entry")
    local handler = HANDLERS[eff.op]
    assert(handler, "unsupported effect op: " .. tostring(eff.op))
    return handler(ctx, eff, source, target, card, xValue)
end

function Effects.applyList(ctx, effects, source, target, card, xValue)
    local totalDealt = 0
    for _, eff in ipairs(effects or {}) do
        if ctx.queue and ctx.queue:isSuspended() then
            break
        end
        local res = Effects.applyOne(ctx, eff, source, target, card, xValue)
        if type(res) == "number" then
            totalDealt = totalDealt + res
        end
    end
    return totalDealt
end

return Effects
