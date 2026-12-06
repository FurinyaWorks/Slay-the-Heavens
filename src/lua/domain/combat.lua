-- Single-protocol Combat State Machine.
-- Orchestrates RNG, EventBus, ActionQueue, Actor, Orbs, Cards, Effects, EnemyAI, Relics, and Potions
-- in a strict acyclic DAG with zero UI/platform dependencies.

local Rng = require("domain.rng")
local EventBus = require("domain.event_bus")
local ActionQueue = require("domain.action_queue")
local Actor = require("domain.actor")
-- @FEATURE_START:ineffaCharacter
local Orbs = require("domain.orbs")
-- @FEATURE_END:ineffaCharacter
local Cards = require("domain.cards")
local Effects = require("domain.effects")
local EnemyAI = require("domain.enemy_ai")
local Relics = require("domain.relics")
local Potions = require("domain.potions")

local Combat = {}
Combat.__index = Combat

Combat.MAX_HAND = 10
Combat.PANACHE_INTERVAL = 5

local max = math.max
local min = math.min

local function copyShallow(t)
    if type(t) ~= "table" then
        return t
    end
    local out = {}
    for k, v in pairs(t) do
        out[k] = v
    end
    return out
end

local function normalizePlayer(cfg)
    local p = cfg.player or {}
    if p.isPlayer and p.statuses then
        return p
    end
    return Actor.new({
        id = p.id or "player",
        name = p.name or "Player",
        isPlayer = true,
        hp = p.hp or p.maxHp or 80,
        maxHp = p.maxHp or p.hp or 80,
        block = p.block or 0,
        gold = p.gold or 0,
        statuses = p.statuses,
    })
end

local function buildEnemy(self, raw, i, monsterHpRng)
    if raw and raw._prebuilt then
        raw.id = raw.id or ((raw.definitionId or "enemy") .. "_" .. tostring(i))
        return raw
    end
    local hp = raw.hp
    if raw.hpRange and monsterHpRng then
        hp = Rng.randomIntBetween(monsterHpRng, raw.hpRange.min, raw.hpRange.max)
    end
    local enemy = Actor.new({
        id = raw.instanceId or ((raw.id or "enemy") .. "_" .. tostring(i)),
        definitionId = raw.definitionId or raw.id,
        name = raw.name or raw.id or ("Enemy " .. tostring(i)),
        isPlayer = false,
        tier = raw.tier,
        hp = hp or raw.maxHp or 20,
        maxHp = raw.maxHp or hp or 20,
        block = raw.block or 0,
        statuses = raw.statuses,
        intents = raw.intents,
        intentIndex = raw.intentIndex or 1,
        ai = raw.ai,
        minion = raw.minion,
    })
    EnemyAI.prepare(self, enemy)
    return enemy
end

function Combat.constructEnemy(enemyCatalog, enemyId, index, monsterHpRng, ascension, hardMode)
    local raw = EnemyAI.resolveDef(enemyCatalog, enemyId, ascension or 0)
    if hardMode and raw.ai then
        local copy = {}
        for k, v in pairs(raw) do copy[k] = v end
        local aiCopy = {}
        for k, v in pairs(raw.ai) do aiCopy[k] = v end
        aiCopy.hardMode = true
        copy.ai = aiCopy
        raw = copy
    end
    local hp = raw.hp
    if raw.hpRange and monsterHpRng then
        hp = Rng.randomIntBetween(monsterHpRng, raw.hpRange.min, raw.hpRange.max)
    end
    local enemy = Actor.new({
        id = (raw.id or enemyId) .. "_" .. tostring(index),
        definitionId = raw.definitionId or raw.id or enemyId,
        name = raw.name or enemyId,
        isPlayer = false,
        tier = raw.tier,
        hp = hp or raw.maxHp or 20,
        maxHp = raw.maxHp or hp or 20,
        block = raw.block or 0,
        statuses = raw.statuses,
        intents = raw.intents,
        intentIndex = raw.intentIndex or 1,
        ai = raw.ai,
        minion = raw.minion,
    })
    EnemyAI.prepare({ monsterHpRng = monsterHpRng, rng = monsterHpRng, ascension = ascension or 0 }, enemy)
    enemy._prebuilt = true
    return enemy
end

function Combat.new(config)
    config = config or {}
    local streams = config.streams
    local baseRng = config.rng or (streams and streams.shuffleRng) or Rng.new(config.seed or 1)
    local shuffleRng = (streams and streams.shuffleRng) or baseRng
    local cardRandomRng = (streams and streams.cardRandomRng) or baseRng
    local aiRng = (streams and streams.aiRng) or baseRng
    local monsterHpRng = (streams and streams.monsterHpRng) or baseRng
    local potionRng = (streams and streams.potionRng) or baseRng
    local miscRng = (streams and streams.miscRng) or baseRng

    local player = normalizePlayer(config)
    local enemies = {}
    local catalogs = config.catalogs or {}

    local self = setmetatable({
        phase = "init", -- "init" | "player" | "enemy" | "victory" | "defeat" | "escaped"
        turn = 0,
        ascension = config.ascension or 0,
        tier = config.tier or "normal",
        rules = config.rules or {
            vulnerablePercent = 150,
            weakPercent = 75,
            frailPercent = 75,
        },
        maxHand = config.maxHand or Combat.MAX_HAND,
        energyPerTurn = config.energyPerTurn or 3,
        drawPerTurn = config.drawPerTurn or 5,
        energy = 0,
        maxEnergy = config.energyPerTurn or 3,

        player = player,
        enemies = enemies,
        draw = {},
        hand = {},
        discard = {},
        exhaust = {},
        nextUid = config.nextUid or 1,

        relics = copyShallow(config.relics or {}),
        relicCounters = copyShallow(config.relicCounters or {}),
        potions = copyShallow(config.potions or {}),
        potionSlots = config.potionSlots or 3,

        cardCatalog = catalogs.cards or config.cardCatalog,
        enemyCatalog = catalogs.enemies or config.enemyCatalog,
        relicCatalog = catalogs.relics or config.relicCatalog,
        potionCatalog = catalogs.potions or config.potionCatalog,

        rng = baseRng,
        shuffleRng = shuffleRng,
        cardRandomRng = cardRandomRng,
        aiRng = aiRng,
        monsterHpRng = monsterHpRng,
        potionRng = potionRng,
        miscRng = miscRng,

        bus = EventBus.new(),
        queue = ActionQueue.new(),
        events = {},
        _eventSeq = 0,

        cardsPlayedThisTurn = 0,
        cardsPlayedThisCombat = 0,
        powersPlayedThisCombat = 0,
        damagedThisCombat = 0,
        clawBonus = 0,
        stolenGoldReward = 0,
        smoked = false,
        _started = false,
        _settled = false,
    }, Combat)

-- @FEATURE_START:ineffaCharacter
    if config.orbSlots ~= nil or config.enableOrbs then
        Orbs.init(self, config.orbSlots or 0)
    end
-- @FEATURE_END:ineffaCharacter

    -- Construct enemies in encounter order: each enemy rolls HP then runs EnemyAI.prepare (e.g. Louse Bite).
    for i, raw in ipairs(config.enemies or {}) do
        self.enemies[i] = buildEnemy(self, raw, i, monsterHpRng)
    end

    -- Instantiate deck into draw pile
    for _, entry in ipairs(config.deck or {}) do
        local inst
        if type(entry) == "string" then
            inst = self:createCard(entry)
        else
            local uid = entry.uid
            if not uid or uid <= 0 then
                uid = self:allocUid()
            elseif uid >= self.nextUid then
                self.nextUid = uid + 1
            end
            inst = Cards.newInstance(entry.cardId or entry.id, {
                catalog = self.cardCatalog,
                uid = uid,
                upgraded = entry.upgraded,
                upgrades = entry.upgrades,
                cost = entry.cost,
                damageBonus = entry.damageBonus,
                blockBonus = entry.blockBonus,
            })
        end
        self.draw[#self.draw + 1] = inst
    end

    self.milestones = {
        maxBlock = 0,
        maxStrength = 0,
        maxFocus = 0,
        maxEnergy = 0,
        maxPlasmaPerTurn = 0,
        plasmaThisTurn = 0,
        minPilesCount = 999,
        tookDamage = false,
    }

    -- Core internal bus listeners:
    -- 1. Fairy in a Bottle passive revive (priority 10, before Lizard Tail priority 20)
    --    and enemy half-dead/rebirth interception (Awakened One, Darkling Life Link).
    self.bus:on("on_fatal_damage", function(payload)
        if not payload.revived and payload.target == self.player then
            if Potions.tryFairyRevive(self) then
                payload.revived = true
            end
        elseif not payload.revived and payload.target and not payload.target.isPlayer then
            if EnemyAI.onEnemyFatal(self, payload.target) then
                payload.revived = true
            end
        end
    end, { priority = 10, owner = "core:fairy" })

    -- 2. Enemy AI damage reaction hook (Slime split, Guardian Mode Shift, Lagavulin wake, Writhing Mass, Byrd, Shelled Parasite)
    self.bus:on("after_damage", function(payload)
        if payload.target and not payload.target.isPlayer then
            EnemyAI.hpLost(self, payload.target, payload.before, payload.damageCall)
        end
    end, { priority = 5, owner = "core:enemy_ai" })

    -- 3. Enemy death hook (Bronze Orb stasis return, minion flee on leader death)
    self.bus:on("actor_died", function(payload)
        if payload.actor and not payload.actor.isPlayer then
            self:emit("enemy_died", { enemy = payload.actor.id })
            EnemyAI.onEnemyDied(self, payload.actor)
        end
    end, { priority = 5, owner = "core:enemy_death" })

    -- 4. Achievement milestone tracking (pure counters, zero gameplay side effects)
    self.bus:on("hp_lost", function(payload)
        if payload.target == self.player and payload.amount > 0 then
            self.milestones.tookDamage = true
        end
    end, { priority = 50, owner = "core:milestones" })

    self.bus:on("after_apply_status", function(payload)
        if payload.target == self.player then
            if payload.status == "strength" and (payload.total or 0) > self.milestones.maxStrength then
                self.milestones.maxStrength = payload.total
            elseif payload.status == "focus" and (payload.total or 0) > self.milestones.maxFocus then
                self.milestones.maxFocus = payload.total
            end
        end
    end, { priority = 50, owner = "core:milestones" })

    -- Attach owned relics to EventBus
    Relics.attachAll(self)

    return self
end

function Combat:allocUid()
    local uid = self.nextUid
    self.nextUid = uid + 1
    return uid
end

function Combat:createCard(cardId, opts)
    opts = opts or {}
    return Cards.newInstance(cardId, {
        catalog = self.cardCatalog,
        uid = opts.uid or self:allocUid(),
        upgraded = opts.upgraded,
        upgrades = opts.upgrades,
        cost = opts.cost,
        costForTurn = opts.costForTurn,
        freeToPlayOnce = opts.freeToPlayOnce,
        temporary = opts.temporary ~= false,
    })
end

function Combat:cloneCard(instance)
    return Cards.newInstance(instance.cardId or instance.id, {
        catalog = self.cardCatalog,
        uid = self:allocUid(),
        upgraded = instance.upgraded,
        upgrades = instance.upgrades,
        cost = instance.cost,
        costForTurn = instance.costForTurn,
        damageBonus = instance.damageBonus,
        blockBonus = instance.blockBonus,
        temporary = true,
    })
end

function Combat:growPermanentCard(card, field, bonus)
    card[field] = (card[field] or 0) + bonus
    if not card.temporary then
        self.permanentCardGrowth = self.permanentCardGrowth or {}
        local growth = self.permanentCardGrowth[card.uid] or {}
        growth[field] = card[field]
        self.permanentCardGrowth[card.uid] = growth
    end
end

-- @FEATURE_START:ineffaCharacter
function Combat:recycleCard(card)
    local cost = Cards.effectiveCost(self, card)
    local energy = cost == -1 and self.energy or (cost or 0)
    self:gainEnergy(energy, "recycle")
    self:exhaustCard(card, self.hand)
end
-- @FEATURE_END:ineffaCharacter

function Combat:emit(kind, detail)
    self._eventSeq = self._eventSeq + 1
    local ev = copyShallow(detail or {})
    ev.seq = self._eventSeq
    ev.kind = kind
    self.events[#self.events + 1] = ev
    return ev
end

function Combat:hasRelic(relicId)
    return Relics.owns(self, relicId)
end

function Combat:gainEnergy(amount, source)
    if amount == 0 then
        return
    end
    self.energy = max(0, self.energy + amount)
    self:emit("energy", { amount = amount, total = self.energy, source = source })
end

-- STS1 CorruptionPower constructor semantics: reduce combat cost of all Skill cards across
-- hand/draw/discard/exhaust by 9 (clamped >= 0) and set turn cost to 0.
function Combat:applyCorruptionToPiles()
    for _, pile in ipairs({ self.hand, self.draw, self.discard, self.exhaust }) do
        for _, inst in ipairs(pile) do
            local def = Cards.resolveDef(self.cardCatalog, inst)
            if def.type == "skill" and def.costMode ~= "all_energy" and not Cards.isUnplayable(def) then
                local base = inst.cost ~= nil and inst.cost or def.cost
                if type(base) == "number" and base >= 0 then
                    local reduced = max(0, base - 9)
                    inst.cost = reduced
                    inst.costForTurn = reduced
                end
            end
        end
    end
end

function Combat:enqueueBottom(action)
    return self.queue:pushBottom(action)
end

function Combat:enqueueTop(action)
    return self.queue:pushTop(action)
end

function Combat:suspendForChoice(choiceSpec)
    choiceSpec.id = self._eventSeq + 1
    self:emit("choice_requested", choiceSpec)
    return self.queue:suspendForChoice(choiceSpec)
end

function Combat:choiceCandidates()
    local choice = self.queue:getPendingChoice()
    local candidates = {}
    if not choice then
        return candidates
    end
    for index, cardId in ipairs(choice.options or {}) do
        candidates[#candidates + 1] = { index = index, cardId = cardId }
    end
    local pile = choice.pile and self[choice.pile] or {}
    if choice.eligibleIndices then
        for _, index in ipairs(choice.eligibleIndices) do
            local card = pile[index]
            candidates[#candidates + 1] = { index = index, cardId = card.cardId, uid = card.uid, card = card }
        end
    else
        for index, card in ipairs(pile) do
            candidates[#candidates + 1] = { index = index, cardId = card.cardId, uid = card.uid, card = card }
        end
    end
    return candidates
end

function Combat:cardPoolByType(kind, excludeHealing, excludeId)
    local out = {}
    local src = self.cardCatalog or Cards.defaultCatalog()
    local list = src and (src.cards or src.byId) or {}
    local function consider(def)
        if type(def) ~= "table" or not def.id or def.id == excludeId then
            return
        end
        if def.type == "status" or def.type == "curse" or def.rarity == "basic" or def.rarity == "special" then
            return
        end
        if excludeHealing and def.healing then
            return
        end
        if kind == "any" or kind == nil then
            out[#out + 1] = def.id
        elseif kind == "colorless" then
            if def.color == "colorless" then
                out[#out + 1] = def.id
            end
        elseif def.type == kind then
            out[#out + 1] = def.id
        end
    end
    if type(list) == "table" then
        if #list > 0 then
            for _, def in ipairs(list) do
                consider(def)
            end
        else
            for _, def in pairs(list) do
                consider(def)
            end
        end
    end
    table.sort(out)
    if #out == 0 and not excludeHealing then
        out[1] = kind == "skill" and "defend" or "strike"
    end
    return out
end

function Combat:outcome()
    if self.smoked or self.phase == "escaped" then
        return "escaped"
    end
    if not Actor.isActive(self.player) then
        return "defeat"
    end
    local anyPresent = false
    for _, enemy in ipairs(self.enemies) do
        if Actor.isPresent(enemy) or enemy.halfDead then
            anyPresent = true
            break
        end
    end
    if not anyPresent then
        return "victory"
    end
    return nil
end

function Combat:_checkSettlement()
    local res = self:outcome()
    if not res or self._settled then
        return res
    end
    self._settled = true
    self.phase = res
    if res == "victory" then
        -- Clear non-damage/block post-combat actions and fire victory hooks (Burning Blood, Meat on the Bone, Repair).
        self.queue:clear()
        local repair = Actor.getStatus(self.player, "repair")
        if repair > 0 then
            Actor.heal(self, self.player, repair, "repair")
        end
        self.bus:emit("on_victory", { combat = self })
    elseif res == "defeat" then
        self.queue:clear()
        self.bus:emit("on_defeat", { combat = self })
    end
    self:emit("combat_end", { outcome = res, turn = self.turn })
    return res
end

function Combat:reshuffleDiscardIntoDraw()
    if #self.discard == 0 then
        return false
    end
    for i = 1, #self.discard do
        self.draw[#self.draw + 1] = self.discard[i]
    end
    self.discard = {}
    Rng.shuffle(self.shuffleRng, self.draw)
    self:emit("reshuffle", { drawCount = #self.draw })
    self.bus:emit("on_shuffle", { combat = self })
    return true
end

function Combat:drawCards(count)
    if count <= 0 or self.player.noDraw or Actor.getStatus(self.player, "no_draw") > 0 then
        return 0
    end
    local drawn = 0
    for _ = 1, count do
        if #self.hand >= self.maxHand then
            self:emit("hand_full", {})
            break
        end
        if #self.draw == 0 then
            if not self:reshuffleDiscardIntoDraw() then
                break
            end
        end
        local card = table.remove(self.draw)
        self.hand[#self.hand + 1] = card
        drawn = drawn + 1
        local def = Cards.resolveDef(self.cardCatalog, card)
        -- Confusion (Snecko / Snecko Eye): randomize playable non-X card cost to 0..3 on draw.
        if Actor.getStatus(self.player, "confusion") > 0 and not Cards.isUnplayable(def)
            and def.cost ~= nil and def.cost >= 0 and def.costMode ~= "all_energy" then
            local newCost = Rng.randomInt(self.cardRandomRng or self.rng, 3)
            card.cost = newCost
            card.costForTurn = newCost
        end
        self:emit("card_drawn", { uid = card.uid, cardId = card.cardId })

        -- Void loses 1 energy when drawn.
        if def.onDrawLoseEnergy and def.onDrawLoseEnergy > 0 then
            self:gainEnergy(-def.onDrawLoseEnergy, "void")
        end
        -- Evolve: draw cards whenever a Status card is drawn.
        if def.type == "status" then
            local evolve = Actor.getStatus(self.player, "evolve")
            if evolve > 0 then
                self:enqueueBottom({ op = "draw", value = evolve, source = self.player })
            end
        end
        -- Fire Breathing: deal fixed damage to all enemies whenever a Status or Curse is drawn.
        if def.type == "status" or def.type == "curse" then
            local fb = Actor.getStatus(self.player, "fire_breathing")
            if fb > 0 then
                self:enqueueBottom({ op = "damageAll", value = fb, fixed = true, source = self.player, feedbackSource = "fire_breathing" })
            end
        end
    end
    return drawn
end

function Combat:putOnDrawPile(pileName, index, atBottom)
    local card = table.remove(self[pileName], index)
    if atBottom then
        local definition = Cards.resolveDef(self.cardCatalog, card)
        if (card.cost or definition.cost or 0) > 0 then
            card.freeToPlayOnce = true
        end
        table.insert(self.draw, 1, card)
    else
        self.draw[#self.draw + 1] = card
    end
    self:emit("card_returned_to_draw", { uid = card.uid, cardId = card.cardId, from = pileName })
end

local function removeFromPile(pile, card)
    for i = 1, #pile do
        if pile[i] == card then
            table.remove(pile, i)
            return true
        end
    end
    return false
end

function Combat:discardCard(card, fromPile)
    if fromPile then
        removeFromPile(fromPile, card)
    end
    card.costForTurn = nil
    card.retain = false
    self.discard[#self.discard + 1] = card
    self:emit("card_discarded", { uid = card.uid, cardId = card.cardId })
    self.bus:emit("on_card_discarded", { card = card })
end

function Combat:exhaustCard(card, fromPile)
    if fromPile then
        removeFromPile(fromPile, card)
    end
    self.exhaust[#self.exhaust + 1] = card
    self:emit("card_exhausted", { uid = card.uid, cardId = card.cardId })
    local def = Cards.resolveDef(self.cardCatalog, card)
    -- Sentinel: gain energy when exhausted.
    if (card.cardId or card.id) == "sentinel" then
        self:gainEnergy(card.upgraded and 3 or 2, "sentinel")
    end
    -- Dark Embrace: draw cards when a card is exhausted.
    local de = Actor.getStatus(self.player, "dark_embrace")
    if de > 0 then
        self:enqueueBottom({ op = "draw", value = de, source = self.player })
    end
    -- Feel No Pain: gain fixed block when a card is exhausted.
    local fnp = Actor.getStatus(self.player, "feel_no_pain")
    if fnp > 0 then
        Actor.gainBlock(self, self.player, fnp, true)
    end
    self.bus:emit("on_card_exhausted", { card = card, def = def })
end

-- Split large slimes / Slime Boss into child slimes inheriting current HP.
function Combat:splitEnemy(parent)
    local ai = parent.ai or {}
    local childIds = ai.splitEnemies
    if not childIds then
        if ai.splitEnemy then
            childIds = { ai.splitEnemy, ai.splitEnemy }
        elseif ai.kind == "acid_slime_l" then
            childIds = { "acid_slime_m", "acid_slime_m" }
        elseif ai.kind == "spike_slime_l" then
            childIds = { "spike_slime_m", "spike_slime_m" }
        else
            childIds = { "spike_slime_l", "acid_slime_l" }
        end
    end
    local position = #self.enemies
    for i, e in ipairs(self.enemies) do
        if e == parent then
            position = i
            break
        end
    end
    local childHp = max(1, parent.hp)
    parent.hp = 0
    local spawned = {}
    for idx, cid in ipairs(childIds) do
        local def = EnemyAI.resolveDef(self.enemyCatalog, cid, self.ascension)
        local child = Actor.new({
            id = cid .. "_split_" .. tostring(#self.enemies + idx),
            definitionId = cid,
            name = (def and def.name) or cid,
            isPlayer = false,
            hp = childHp,
            maxHp = childHp,
            intents = def and def.intents or { { id = "tackle", kind = "attack", effects = { { op = "damage", value = 10 } } } },
            ai = def and def.ai or nil,
        })
        if self:hasRelic("philosophers_stone") then
            child.statuses.strength = (child.statuses.strength or 0) + 1
        end
        EnemyAI.preBattle(self, child)
        EnemyAI.initialize(self, child)
        table.insert(self.enemies, position + (idx - 1) * 2, child)
        spawned[#spawned + 1] = child.id
    end
    self:emit("enemy_split", { parent = parent.id, children = spawned, hp = childHp })
end

-- Summon a minion enemy during combat (Gremlin Leader, Automaton, Collector, Reptomancer).
function Combat:summonEnemy(enemyId, opts)
    opts = opts or {}
    local activeCount = 0
    for _, e in ipairs(self.enemies) do
        if Actor.isPresent(e) then
            activeCount = activeCount + 1
        end
    end
    if opts.maxEnemies and activeCount >= opts.maxEnemies then
        return nil
    end
    local def = EnemyAI.resolveDef(self.enemyCatalog, enemyId, self.ascension)
    local hp = def.hp or 30
    if def.hpRange then
        hp = Rng.randomIntBetween(self.monsterHpRng or self.rng, def.hpRange.min, def.hpRange.max)
    end
    local child = Actor.new({
        id = enemyId .. "_summon_" .. tostring(#self.enemies + 1),
        definitionId = enemyId,
        name = def.name or enemyId,
        isPlayer = false,
        hp = hp,
        maxHp = hp,
        intents = def.intents,
        ai = def.ai,
    })
    self.enemies[#self.enemies + 1] = child
    EnemyAI.prepare(self, child)
    EnemyAI.preBattle(self, child)
    if opts.minion ~= false then
        Actor.applyStatus(self, child, "minion", 1, child, true)
    end
    EnemyAI.initialize(self, child)
    self:emit("enemy_summoned", { enemy = child.id, definitionId = enemyId, hp = hp })
    return child
end

function Combat:_sampleMilestones()
    local m = self.milestones
    if not m then
        return
    end
    if (self.player.block or 0) > m.maxBlock then
        m.maxBlock = self.player.block
    end
    if (self.energy or 0) > m.maxEnergy then
        m.maxEnergy = self.energy
    end
    local str = Actor.getStatus(self.player, "strength")
    if str > m.maxStrength then
        m.maxStrength = str
    end
    local foc = Actor.getStatus(self.player, "focus")
    if foc > m.maxFocus then
        m.maxFocus = foc
    end
    local piles = #(self.hand or {}) + #(self.draw or {}) + #(self.discard or {})
    if piles < m.minPilesCount then
        m.minPilesCount = piles
    end
    if self.orbs and self.orbs.channeledCounts then
        local totalPlasma = self.orbs.channeledCounts.plasma or 0
        local delta = totalPlasma - (self._plasmaStartOfTurn or 0)
        if delta > m.maxPlasmaPerTurn then
            m.maxPlasmaPerTurn = delta
        end
    end
end

function Combat:_executeQueueAction(action)
    if self:outcome() then
        return
    end
    if action.kind == "card_cleanup" then
        self:_finishCardDisposal(action)
        return
    end
    if action.kind == "replay_card" then
        self:_executeCardEffects(action.card, action.def, action.target, action.xValue, true)
        return
    end
    if action.kind == "enemy_flush" then
        EnemyAI.flush(self, action.source)
        return
    end
    local source = action._source or action.source or self.player
    local target = action._target or action.target
    Effects.applyOne(self, action, source, target, action._card, action.xValue)
    EnemyAI.flush(self, source)
    self:_sampleMilestones()
end

function Combat:_drainQueue()
    if self.queue:isDraining() then
        return
    end
    self.queue:drain(function(action)
        self:_executeQueueAction(action)
    end, function()
        return self:outcome() ~= nil
    end)
    self:_sampleMilestones()
    self:_checkSettlement()
    if self.forceEndPlayerTurn and self.phase == "player" and not self.queue:isSuspended() then
        self.forceEndPlayerTurn = false
        self:endTurn()
    end
end

function Combat:_tickBombs()
    local remaining = {}
    for _, bomb in ipairs(self.pendingBombs or {}) do
        bomb.turns = bomb.turns - 1
        if bomb.turns > 0 then
            remaining[#remaining + 1] = bomb
        else
            self:enqueueBottom({ op = "damageAll", value = bomb.damage, fixed = true, feedbackSource = "the_bomb" })
        end
    end
    self.pendingBombs = remaining
    local before = Actor.getStatus(self.player, "colorless_bomb")
    local after = remaining[1] and remaining[1].turns or 0
    if after ~= before then
        Actor.applyStatus(self, self.player, "colorless_bomb", after - before, self.player)
    end
end

function Combat:_startPlayerTurn()
    self.turn = self.turn + 1
    local turn = self.turn
    self.phase = "player"
    self.cardsPlayedThisTurn = 0
    self.echoFormUsedThisTurn = 0
    self.necronomiconUsedThisTurn = false
    self.forceEndPlayerTurn = false
    self._plasmaStartOfTurn = (self.orbs and self.orbs.channeledCounts and self.orbs.channeledCounts.plasma) or 0

    -- Energy reset (base + passive boss relics; Ice Cream conserves unspent energy)
    self.maxEnergy = self.energyPerTurn + Relics.passiveEnergyBonus(self)
    if self.turn > 1 and self:hasRelic("ice_cream") then
        self.energy = (self.energy or 0) + self.maxEnergy
    else
        self.energy = self.maxEnergy
    end

    -- Block reset & start-of-turn actor ticks (Turn 1 preserves battle_start block such as Anchor)
    if self.turn > 1 then
        Actor.resetBlockAtTurnStart(self, self.player)
    end
    Actor.tickTurnStart(self, self.player)
    local panache = Actor.getStatus(self.player, "panache")
    if panache > 0 and panache ~= Combat.PANACHE_INTERVAL then
        Actor.applyStatus(self, self.player, "panache", Combat.PANACHE_INTERVAL - panache, self.player)
    end
    if self:_checkSettlement() then
        return
    end

-- @FEATURE_START:ineffaCharacter
    if self.orbs then
        Orbs.startOfTurnPassives(self)
    end
-- @FEATURE_END:ineffaCharacter

    -- Relics at turn start (Lantern, Horn Cleat, Captain's Wheel, Happy Flower, Art of War, Emotion Chip, Inserter, Runic Capacitor)
    self.bus:emit("player_turn_start", { combat = self, turn = self.turn })
    self:_drainQueue()
    if self:outcome() then
        return
    end

    -- Draw hand (base + Machine Learning + Snecko Eye - Draw Reduction)
    local drawCount = self.drawPerTurn + Actor.getStatus(self.player, "machine_learning")
    if self:hasRelic("snecko_eye") then
        drawCount = drawCount + 2
    end
    if Actor.getStatus(self.player, "draw_reduction") > 0 then
        drawCount = max(0, drawCount - 1)
    end
    self:drawCards(drawCount)

    -- Post-draw hooks (Bag of Preparation, Pocketwatch, Warped Tongs, Enchiridion, Toolbox)
    self.bus:emit("player_turn_start_post_draw", { combat = self, turn = self.turn })
-- @FEATURE_START:ineffaCharacter
    local helloWorld = Actor.getStatus(self.player, "hello_world")
    if helloWorld > 0 then
        self:enqueueBottom({ op = "defectFinal", action = "generate", rarity = "common", value = helloWorld })
    end
    local creativeAi = Actor.getStatus(self.player, "creative_ai")
    if creativeAi > 0 then
        self:enqueueBottom({ op = "defectFinal", action = "generate", cardType = "power", value = creativeAi })
    end
-- @FEATURE_END:ineffaCharacter
    local magnetism = Actor.getStatus(self.player, "magnetism")
    if magnetism > 0 then
        self:enqueueBottom({ op = "colorless", kind = "generateColorless", value = magnetism })
    end
    local mayhem = Actor.getStatus(self.player, "mayhem")
    if mayhem > 0 then
        self:enqueueBottom({ op = "playTop", value = mayhem })
    end
    self:_drainQueue()
    if self.turn ~= turn or self:outcome() then
        return
    end
    self:_sampleMilestones()

    self:emit("turn_start", { turn = self.turn, energy = self.energy, handSize = #self.hand })
end

-- Start combat: initialize enemies, shuffle draw pile (with Innate on top), fire battle_start, start turn 1.
function Combat:start()
    if self._started then
        return self
    end
    self._started = true

    -- Initialize enemy intents first (MonsterGroup.init), then shuffle deck, then run EnemyAI.preBattle (usePreBattleAction).
    for _, enemy in ipairs(self.enemies) do
        EnemyAI.initialize(self, enemy)
    end

    -- Shuffle draw pile and float Innate cards to the top (end of draw array = next drawn).
    Rng.shuffle(self.shuffleRng, self.draw)
    local normal, innate = {}, {}
    for _, card in ipairs(self.draw) do
        local def = Cards.resolveDef(self.cardCatalog, card)
        if def.innate then
            innate[#innate + 1] = card
        else
            normal[#normal + 1] = card
        end
    end
    self.draw = normal
    for _, card in ipairs(innate) do
        self.draw[#self.draw + 1] = card
    end

    for _, enemy in ipairs(self.enemies) do
        EnemyAI.preBattle(self, enemy)
    end
    self.bus:emit("pre_battle", { combat = self })

    self:emit("battle_start", { turn = 0, enemies = #self.enemies })
    self.bus:emit("battle_start", { combat = self })
    self:_drainQueue()
    if not self:outcome() then
        self:_startPlayerTurn()
    end
    return self
end

function Combat:_executeCardEffects(card, def, target, xValue, isReplay)
    -- Push each effect to bottom of queue in declared order (or top if replay).
    local effects = def.effects or {}
    local batch = {}
    for _, eff in ipairs(effects) do
        local act = copyShallow(eff)
        act._source = self.player
        act._target = target
        act._card = card
        act.xValue = xValue
        batch[#batch + 1] = act
    end
    if isReplay then
        self.queue:pushTopBatch(batch)
    else
        for _, act in ipairs(batch) do
            self.queue:pushBottom(act)
        end
    end
end

function Combat:_finishCardDisposal(action)
    local card, def = action.card, action.def
    -- Clear Vigor after an Attack card finishes.
    if def.type == "attack" and Actor.getStatus(self.player, "vigor") > 0 then
        Actor.removeStatus(self, self.player, "vigor")
    end
    -- Notify after_card_played (Pen Nib consume/arm, etc.)
    self.bus:emit("after_card_played", { card = card, def = def })
    EnemyAI.flush(self, self.player)

    -- Card destination: Power -> removed; Exhaust or Corruption-on-Skill -> exhaust pile; else -> discard pile.
    local shouldExhaust = action.exhaustOverride == true or def.exhaust == true
        or (def.type == "skill" and Actor.getStatus(self.player, "corruption") > 0)
        or (def.type == "status" and self:hasRelic("medical_kit"))
        or (def.type == "curse" and self:hasRelic("blue_candle"))
    if shouldExhaust and def.type ~= "power" and self:hasRelic("strange_spoon") then
        if Rng.randomBoolean(self.cardRandomRng or self.rng) then
            shouldExhaust = false
        end
    end
    if def.type == "power" then
        self:emit("power_played", { uid = card.uid, cardId = card.cardId })
    elseif shouldExhaust then
        self:exhaustCard(card)
-- @FEATURE_START:ineffaCharacter
    elseif action.rebound then
        self.draw[#self.draw + 1] = card
        self:emit("card_returned_to_draw", { uid = card.uid, cardId = card.cardId, from = "hand" })
-- @FEATURE_END:ineffaCharacter
    else
        self:discardCard(card)
    end
    self:_sampleMilestones()
end

function Combat:_countPanache()
    local remaining = Actor.getStatus(self.player, "panache")
    if remaining > 1 then
        Actor.reduceStatus(self, self.player, "panache", 1)
    elseif remaining == 1 then
        Actor.applyStatus(self, self.player, "panache", Combat.PANACHE_INTERVAL - 1, self.player)
        return self.player.panacheDamage
    end
end

-- Play an already-removed card instance (used by playCard and auto-play effects like Havoc/Distilled Chaos).
function Combat:playCardInstance(card, target, opts)
    opts = opts or {}
    local def = Cards.resolveDef(self.cardCatalog, card)
    local cost = Cards.effectiveCost(self, card, def)
    local xValue = 0

    if not opts.free then
        if cost == -1 then
            xValue = self.energy
            if not card.freeToPlayOnce then
                self.energy = 0
            end
        elseif cost and cost > 0 then
            self.energy = self.energy - cost
        end
    else
        if cost == -1 then
            xValue = self.energy
        end
    end
    if cost == -1 and self:hasRelic("chemical_x") then
        xValue = xValue + 2
    end
    card.freeToPlayOnce = false

    -- Blue Candle deals 1 HP loss when playing a Curse.
    if def.type == "curse" and self:hasRelic("blue_candle") then
        Actor.loseHp(self, self.player, 1, self.player, "blue_candle")
    end

    self.cardsPlayedThisTurn = self.cardsPlayedThisTurn + 1
    self.cardsPlayedThisCombat = self.cardsPlayedThisCombat + 1
    if def.type == "power" then
        self.powersPlayedThisCombat = self.powersPlayedThisCombat + 1
    end

    self:emit("card_played", {
        uid = card.uid,
        cardId = card.cardId,
        type = def.type,
        target = target and target.id or nil,
        energy = self.energy,
    })

    -- Pain curse in hand: lose 1 HP on every card played.
    for _, h in ipairs(self.hand) do
        if (h.cardId or h.id) == "pain" then
            Actor.loseHp(self, self.player, 1, self.player, "pain")
        end
    end

    -- Enemy card-play reactions (Gremlin Nob Enrage, Guardian Sharp Hide, Awakened One Curiosity, Giant Head Slow, Time Eater Time Warp).
    EnemyAI.onCardPlayed(self, def)

    -- Player powers triggered on card play (Rage, Storm, Heatsinks, Hex).
    if def.type == "attack" then
        local rage = Actor.getStatus(self.player, "rage")
        if rage > 0 then
            Actor.gainBlock(self, self.player, rage, true)
        end
    elseif def.type == "power" then
-- @FEATURE_START:ineffaCharacter
        local storm = Actor.getStatus(self.player, "storm")
        if storm > 0 then
            for _ = 1, storm do
                Orbs.channel(self, "lightning")
            end
        end
-- @FEATURE_END:ineffaCharacter
        local heatsinks = Actor.getStatus(self.player, "heatsinks")
        if heatsinks > 0 then
            self:enqueueBottom({ op = "draw", value = heatsinks, source = self.player })
        end
    end
    if def.type ~= "attack" then
        local hex = Actor.getStatus(self.player, "hex")
        if hex > 0 then
            self:enqueueBottom({ op = "makeTempCardInDraw", card = "dazed", value = hex, source = self.player })
        end
    end

    -- Relics on_card_played (Pen Nib, Nunchaku, Shuriken, Kunai, Fan, Letter Opener, Ink Bottle, Art of War, Mummified Hand, Bird-Faced Urn, Orange Pellets)
    self.bus:emit("on_card_played", { card = card, def = def, target = target })

    -- Queue card's effects
    local panacheDamage = self:_countPanache()
    self:_executeCardEffects(card, def, target, xValue, false)
    if panacheDamage then
        self:enqueueBottom({ op = "damageAll", value = panacheDamage, fixed = true, feedbackSource = "panache" })
    end

    -- Check replay triggers (Double Tap / Amplify / Duplication / Necronomicon)
    local replay = false
    if not opts.isReplay then
        if def.type == "attack" and Actor.getStatus(self.player, "double_tap") > 0 then
            Actor.reduceStatus(self, self.player, "double_tap", 1)
            replay = true
        elseif def.type == "power" and Actor.getStatus(self.player, "amplify") > 0 then
            Actor.reduceStatus(self, self.player, "amplify", 1)
            replay = true
        elseif Actor.getStatus(self.player, "duplication") > 0 then
            Actor.reduceStatus(self, self.player, "duplication", 1)
            replay = true
-- @FEATURE_START:ineffaCharacter
        elseif Actor.getStatus(self.player, "echo_form") > (self.echoFormUsedThisTurn or 0) then
            self.echoFormUsedThisTurn = (self.echoFormUsedThisTurn or 0) + 1
            replay = true
-- @FEATURE_END:ineffaCharacter
        elseif def.type == "attack" and self:hasRelic("necronomicon") and not self.necronomiconUsedThisTurn
            and ((cost ~= nil and cost >= 2) or (cost == -1 and xValue >= 2)) then
            self.necronomiconUsedThisTurn = true
            replay = true
        end
    end
    if replay then
        self:enqueueBottom({ kind = "replay_card", card = card, def = def, target = target, xValue = xValue })
    end

    -- Queue card disposal after all effects & choices resolve
    local cleanup = { kind = "card_cleanup", card = card, def = def, exhaustOverride = opts.exhaustOverride }
-- @FEATURE_START:ineffaCharacter
    if Actor.getStatus(self.player, "rebound") > 0 then
        Actor.reduceStatus(self, self.player, "rebound", 1)
        cleanup.rebound = true
    end
-- @FEATURE_END:ineffaCharacter
    self:enqueueBottom(cleanup)
    self:_drainQueue()
end

-- Player action: play card at handIdx (1-indexed), optionally targeting enemy at targetIdx (1-indexed).
function Combat:playCard(handIdx, targetIdx)
    if self.phase ~= "player" then
        return false, "not_player_turn"
    end
    if self.queue:isSuspended() then
        return false, "choice_pending"
    end
    if type(handIdx) ~= "number" or handIdx % 1 ~= 0 or handIdx < 1 or handIdx > #self.hand then
        return false, "invalid_hand_index"
    end
    local card = self.hand[handIdx]
    local def = Cards.resolveDef(self.cardCatalog, card)
    local target = nil
    if Cards.needsTarget(def) then
        if targetIdx == nil then
            -- Auto-select if exactly one living enemy exists? No: enforce explicit target if multiple, or pick sole enemy?
            -- Match strict target contract: require targetIdx when multiple living enemies; auto-pick if omitted and only 1 alive.
            local aliveIdx, aliveCount = nil, 0
            for i, e in ipairs(self.enemies) do
                if Actor.isActive(e) then
                    aliveIdx = i
                    aliveCount = aliveCount + 1
                end
            end
            if aliveCount == 1 then
                targetIdx = aliveIdx
            else
                return false, "target_required"
            end
        end
    end
    local ok, reason = Cards.canPlay(self, card, targetIdx)
    if not ok then
        return false, reason
    end
    target = targetIdx and self.enemies[targetIdx] or nil
    table.remove(self.hand, handIdx)
    self:playCardInstance(card, target)
    return true
end

-- Player action: use potion at slotIdx (1-indexed), optionally targeting enemy at targetIdx.
function Combat:usePotion(slotIdx, targetIdx)
    if self.phase ~= "player" then
        return false, "not_player_turn"
    end
    if self.queue:isSuspended() then
        return false, "choice_pending"
    end
    local ok, reason = Potions.use(self, slotIdx, targetIdx)
    if not ok then
        return false, reason
    end
    self:_drainQueue()
    return true
end

-- Player action: discard potion from slotIdx.
function Combat:discardPotion(slotIdx)
    if self.queue:isSuspended() then
        return false, "choice_pending"
    end
    if type(slotIdx) ~= "number" or slotIdx % 1 ~= 0 or slotIdx < 1 or slotIdx > self.potionSlots then
        return false, "invalid_potion_slot"
    end
    if not self.potions[slotIdx] then
        return false, "empty_potion_slot"
    end
    local removed = self.potions[slotIdx]
    self.potions[slotIdx] = nil
    self:emit("potion_discarded", { slot = slotIdx, id = removed })
    return true
end

-- Resolve a suspended choice (e.g. exhaust_hand, discard_hand, upgrade_hand, discard_to_draw, discover_card, etc.).
-- `selection` may be a single index, array of indices, or `{ indices = { ... } }`.
function Combat:resolveChoice(selection)
    local ok, reason = self.queue:resolveChoice(selection, function(choice, sel)
        local indices = {}
        if type(sel) == "number" then
            indices = { sel }
        elseif type(sel) == "table" then
            local src = sel.indices or sel
            for i = 1, #src do
                indices[i] = src[i]
            end
        end

        if choice.kind == "discover_card" then
            local idx = indices[1]
            if #indices ~= 1 or type(idx) ~= "number" or idx % 1 ~= 0 or idx < 1 or idx > #choice.options then
                return false, "invalid_discover_index"
            end
            local chosenId = choice.options[idx]
            for _ = 1, (choice.copies or 1) do
                local inst = self:createCard(chosenId, { costForTurn = choice.zeroCostForTurn and 0 or nil })
                if #self.hand < self.maxHand then
                    self.hand[#self.hand + 1] = inst
                else
                    self.discard[#self.discard + 1] = inst
                end
            end
            self:emit("choice_resolved", { kind = choice.kind, cardId = chosenId })
            return true
        end

        -- Validate selection count & unique pile indices
        local pile = choice.pile == "hand" and self.hand
            or (choice.pile == "discard" and self.discard)
            or (choice.pile == "draw" and self.draw)
            or (choice.pile == "exhaust" and self.exhaust)
        if not pile then
            return false, "invalid_choice_pile"
        end
        if #indices < (choice.min or 0) or #indices > (choice.max or #pile) then
            return false, "invalid_selection_count"
        end
        local seen = {}
        local eligibleSet = nil
        if choice.eligibleIndices then
            eligibleSet = {}
            for _, ei in ipairs(choice.eligibleIndices) do
                eligibleSet[ei] = true
            end
        end
        for _, idx in ipairs(indices) do
            if type(idx) ~= "number" or idx % 1 ~= 0 or idx < 1 or idx > #pile or seen[idx] then
                return false, "invalid_selection_index"
            end
            if eligibleSet and not eligibleSet[idx] then
                return false, "ineligible_selection_index"
            end
            seen[idx] = true
        end

        -- Sort descending so removals don't shift earlier indices.
        table.sort(indices, function(a, b)
            return a > b
        end)

        if choice.kind == "exhaust_hand" then
            for _, idx in ipairs(indices) do
                self:exhaustCard(self.hand[idx], self.hand)
            end
-- @FEATURE_START:ineffaCharacter
        elseif choice.kind == "recycle_hand" then
            self:recycleCard(self.hand[indices[1]])
-- @FEATURE_END:ineffaCharacter
        elseif choice.kind == "discard_hand" then
            for _, idx in ipairs(indices) do
                self:discardCard(self.hand[idx], self.hand)
            end
        elseif choice.kind == "discard_redraw" then
            local n = #indices
            for _, idx in ipairs(indices) do
                self:discardCard(self.hand[idx], self.hand)
            end
            if n > 0 then
                self:drawCards(n)
            end
        elseif choice.kind == "upgrade_hand" then
            for _, idx in ipairs(indices) do
                local c = self.hand[idx]
                Cards.upgrade(self.cardCatalog, c)
                self:emit("card_upgraded", { uid = c.uid, cardId = c.cardId })
            end
        elseif choice.kind == "hand_to_draw" or choice.kind == "hand_to_draw_bottom" then
            for _, idx in ipairs(indices) do
                self:putOnDrawPile("hand", idx, choice.kind == "hand_to_draw_bottom")
            end
        elseif choice.kind == "discard_to_draw" then
            for _, idx in ipairs(indices) do
                self:putOnDrawPile("discard", idx)
            end
        elseif choice.kind == "discard_to_hand" then
            for _, idx in ipairs(indices) do
                local c = table.remove(self.discard, idx)
                if choice.zeroCostForTurn then
                    c.costForTurn = 0
                end
                if #self.hand < self.maxHand then
                    self.hand[#self.hand + 1] = c
                else
                    self.discard[#self.discard + 1] = c
                end
            end
        elseif choice.kind == "draw_to_hand" then
            for _, idx in ipairs(indices) do
                local c = table.remove(self.draw, idx)
                if #self.hand < self.maxHand then
                    self.hand[#self.hand + 1] = c
                else
                    self.discard[#self.discard + 1] = c
                end
            end
        elseif choice.kind == "recover_exhaust" then
            for _, idx in ipairs(indices) do
                local c = table.remove(self.exhaust, idx)
                if #self.hand < self.maxHand then
                    self.hand[#self.hand + 1] = c
                else
                    self.discard[#self.discard + 1] = c
                end
            end
        elseif choice.kind == "dual_wield" then
            local base = self.hand[indices[1]]
            for _ = 1, (choice.copies or 1) do
                if #self.hand < self.maxHand then
                    self.hand[#self.hand + 1] = self:cloneCard(base)
                end
            end
        end

        self:emit("choice_resolved", { kind = choice.kind, count = #indices })
        return true
    end)
    if ok then
        self:_drainQueue()
    end
    return ok, reason
end

-- End player turn -> end-of-turn orb/card/status phase -> enemy turns -> round end -> next player turn.
function Combat:endTurn()
    if self.phase ~= "player" then
        return false, "not_player_turn"
    end
    if self.queue:isSuspended() then
        return false, "choice_pending"
    end

    self:emit("player_end_turn", { turn = self.turn })

-- @FEATURE_START:ineffaCharacter
    if self.orbs then
        Orbs.endOfTurnPassives(self)
    end
-- @FEATURE_END:ineffaCharacter
    if self:_checkSettlement() then
        return true
    end

    -- 2. Relics at player end of turn (Orichalcum, Frozen Core, etc.)
    self.bus:emit("player_end_turn", { combat = self })
    self:_drainQueue()
    if self:outcome() then
        return true
    end

    -- 3. End-of-turn hand cards (Burn, Decay, Doubt, Shame, Regret)
    local handSizeSnapshot = #self.hand
    local endTurnSnapshot = {}
    for i = 1, #self.hand do
        endTurnSnapshot[i] = self.hand[i]
    end
    for _, card in ipairs(endTurnSnapshot) do
        if self:outcome() then
            break
        end
        local def = Cards.resolveDef(self.cardCatalog, card)
        local cid = card.cardId or def.id
        if cid == "burn" then
            local dmg = def.burnDamage or def.endTurnDamage or (card.upgraded and 4 or 2)
            Actor.dealDamage(self, self.player, self.player, dmg, true, { reason = "burn" })
        elseif cid == "decay" then
            Actor.dealDamage(self, self.player, self.player, def.endTurnDamage or 2, true, { reason = "decay" })
        elseif cid == "doubt" then
            Actor.applyStatus(self, self.player, "weak", def.endTurnStatusAmount or 1, self.player, true)
        elseif cid == "shame" then
            Actor.applyStatus(self, self.player, "frail", def.endTurnStatusAmount or 1, self.player, true)
        elseif cid == "regret" or def.regret then
            Actor.loseHp(self, self.player, handSizeSnapshot, self.player, "regret")
        end
    end
    if self:_checkSettlement() then
        return true
    end

    -- 4. Clear No Draw before ethereal exhaust (so Dark Embrace can draw), separate retained,
    --    exhaust Ethereal cards, discard remaining hand from top/right (STS1 DiscardAtEndOfTurnAction), restore retained.
    if Actor.getStatus(self.player, "no_draw") > 0 then
        Actor.removeStatus(self, self.player, "no_draw")
    end
    self.player.noDraw = false

    local retainAll = Actor.getStatus(self.player, "equilibrium") > 0 or self:hasRelic("runic_pyramid")
    local retained, remaining = {}, {}
    for _, card in ipairs(self.hand) do
        local def = Cards.resolveDef(self.cardCatalog, card)
        if (retainAll or def.selfRetain or card.retain) and not def.ethereal then
            card.costForTurn = nil
            card.retain = false
            retained[#retained + 1] = card
        else
            remaining[#remaining + 1] = card
        end
    end
    self.hand = remaining

    -- Exhaust Ethereal cards in hand order (draining queue so Dark Embrace draws before discardEndHand).
    local ethereals = {}
    for _, card in ipairs(self.hand) do
        local def = Cards.resolveDef(self.cardCatalog, card)
        if def.ethereal then
            ethereals[#ethereals + 1] = card
        end
    end
    for _, card in ipairs(ethereals) do
        self:exhaustCard(card, self.hand)
        self:_drainQueue()
        if self:outcome() then
            return true
        end
    end

    -- Discard remaining non-retained hand cards from end of hand (STS1 table.remove(hand) order).
    while #self.hand > 0 do
        local card = table.remove(self.hand)
        self:discardCard(card)
    end
    self.hand = retained
    self:_drainQueue()
    if self:outcome() then
        return true
    end

    -- 5. Player turn-end status ticks (Metallicize, Plated Armor, Combust, Regen, Temp Str/Dex, Entangled, etc.)
    Actor.tickTurnEnd(self, self.player)
    if not self:outcome() and self.pendingBombs then
        self:_tickBombs()
    end
    self:_drainQueue()
    if self:_checkSettlement() then
        return true
    end

    -- 6. Enemy Turn Phase
    self.phase = "enemy"
    self:emit("enemy_turn_start", { turn = self.turn })

    -- Snapshot current enemy list so enemies spawned by Split do not act on the same turn they split.
    local actingEnemies = {}
    for i = 1, #self.enemies do
        actingEnemies[i] = self.enemies[i]
    end
    -- STS1 MonsterGroup.applyPreTurnLogic: clear every active monster's old Block before any move executes,
    -- so ally-granted Block (e.g. Deca Square of Protection, Shield Gremlin, Centurion) survives teammates' turns.
    for _, enemy in ipairs(actingEnemies) do
        if Actor.isActive(enemy) then
            Actor.resetBlockAtTurnStart(self, enemy)
        end
    end
    for _, enemy in ipairs(actingEnemies) do
        if self:outcome() then
            break
        end
        if Actor.isActive(enemy) then
            Actor.tickTurnStart(self, enemy)
            self:_drainQueue()
        end
    end
    for _, enemy in ipairs(actingEnemies) do
        if self:outcome() then
            break
        end
        if Actor.isActive(enemy) or enemy.halfDead then
            if (Actor.isActive(enemy) or enemy.halfDead) and not self:outcome() then
                local intent = EnemyAI.currentIntent(enemy)
                if intent then
                    self:emit("enemy_action", { enemy = enemy.id, intent = intent.id, kind = intent.kind })
                    EnemyAI.beforeAction(self, enemy, intent)
                    if intent.kind == "split" then
                        self:splitEnemy(enemy)
                    elseif intent.kind == "escape" and #(intent.effects or {}) == 0 then
                        enemy.escaped = true
                        self:emit("enemy_escaped", { enemy = enemy.id })
                    else
                        for _, eff in ipairs(intent.effects or {}) do
                            local act = copyShallow(eff)
                            act._source = enemy
                            act._target = self.player
                            self:enqueueBottom(act)
                        end
                        self:_drainQueue()
                    end
                    if not self:outcome() then
                        EnemyAI.afterEffects(self, enemy, intent)
                        EnemyAI.afterAction(self, enemy, intent)
                        EnemyAI.flush(self, enemy)
                    end
                end
            end
            if Actor.isActive(enemy) and not self:outcome() then
                Actor.tickTurnEnd(self, enemy)
                self:_drainQueue()
            end
        end
    end

    if self:_checkSettlement() then
        return true
    end

    -- 7. Round-end ticks (Enemy Ritual, Weak/Vulnerable/Frail/Intangible/Lock-On decay)
    EnemyAI.endRound(self)
    Actor.tickRoundEnd(self, self.player)
    for _, enemy in ipairs(self.enemies) do
        if Actor.isActive(enemy) then
            Actor.tickRoundEnd(self, enemy)
        end
    end
    if self:_checkSettlement() then
        return true
    end

    -- 8. Next Player Turn
    self:_startPlayerTurn()
    return true
end

-- Read-only UI projection view of current combat state.
function Combat:view()
    local enemiesView = {}
    for i, enemy in ipairs(self.enemies) do
        local intent = EnemyAI.currentIntent(enemy)
        local intentDmg, intentBaseDmg, intentHits = nil, nil, 1
        if intent and Actor.isActive(enemy) then
            for _, eff in ipairs(intent.effects or {}) do
                if eff.op == "damage" or eff.op == "damageAll" or eff.op == "enemyVampireDamage" then
                    intentBaseDmg = eff.value or 0
                    intentDmg = Actor.calcAttackDamage(self, enemy, self.player, intentBaseDmg, eff.fixed)
                    intentHits = eff.times or 1
                    break
                end
            end
        end
        enemiesView[i] = {
            id = enemy.id,
            definitionId = enemy.definitionId,
            name = enemy.name,
            hp = enemy.hp,
            maxHp = enemy.maxHp,
            block = enemy.block,
            alive = Actor.isActive(enemy),
            statuses = copyShallow(enemy.statuses),
            intent = intent and {
                id = intent.id,
                kind = intent.kind,
                damage = intentDmg,
                baseDamage = intentBaseDmg,
                hits = intentHits,
            } or nil,
        }
    end

    local handView = {}
    for i, card in ipairs(self.hand) do
        handView[i] = Cards.preview(self, card)
    end

    local potionsView = {}
    for s = 1, self.potionSlots do
        local pid = self.potions[s]
        if pid then
            local pdef = Potions.lookup(self.potionCatalog, pid)
            potionsView[s] = {
                slot = s,
                id = pid,
                name = pdef and pdef.name or pid,
                needsTarget = Potions.needsTarget(pdef),
                canUse = (Potions.canUse(self, s, 1) or Potions.canUse(self, s)) and true or false,
            }
        end
    end

    local orbsView = nil
-- @FEATURE_START:ineffaCharacter
    if self.orbs then
        orbsView = Orbs.view(self)
    end
-- @FEATURE_END:ineffaCharacter

    return {
        phase = self.phase,
        turn = self.turn,
        energy = self.energy,
        maxEnergy = self.maxEnergy,
        player = {
            id = self.player.id,
            name = self.player.name,
            hp = self.player.hp,
            maxHp = self.player.maxHp,
            block = self.player.block,
            gold = self.player.gold,
            statuses = copyShallow(self.player.statuses),
        },
        enemies = enemiesView,
        hand = handView,
        drawCount = #self.draw,
        discardCount = #self.discard,
        exhaustCount = #self.exhaust,
        orbs = orbsView,
        potions = potionsView,
        pendingChoice = self.queue:getPendingChoice(),
    }
end

return Combat
