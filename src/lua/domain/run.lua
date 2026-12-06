-- Run session domain model: deterministic multi-stream RNG seeding, Phase 1 character
-- profiles (Geo Traveler / Ironclad & Ineffa / Defect), exact STS1 Act 1–3 map generator,
-- battle creation, post-battle sync, and victory/defeat/abandon result calculation.

local Rng = require("domain.rng")
local Cards = require("domain.cards")
local Relics = require("domain.relics")
local Potions = require("domain.potions")
local EnemyAI = require("domain.enemy_ai")
local Combat = require("domain.combat")
local Rooms = require("domain.rooms")
local Events = require("domain.events")
local Achievements = require("domain.achievements")

-- Optional top-level content catalogs (strict acyclic DAG; zero lazy requires).
local DataCards = require("content.data_cards")
local DataEnemies = require("content.data_enemies")
local DataRelics = require("content.data_relics")
local DataPotions = require("content.data_potions")

local Run = {}
Run.__index = Run

local floor = math.floor
local max = math.max
local min = math.min

Run.MAX_ACT = 3
Run.MAX_ASCENSION = 14

-- Active characters: Geo Traveler (ironclad) + flag-gated secondary hero.
Run.CHARACTERS = {
    ironclad = {
        id = "ironclad",
        name = "岩主",
        color = "red",
        maxHp = 80,
        energyPerTurn = 3,
        drawPerTurn = 5,
        startingGold = 99,
        startingRelics = { "burning_blood" },
        startingOrbSlots = 0,
        starterDeck = {
            "strike", "strike", "strike", "strike", "strike",
            "defend", "defend", "defend", "defend",
            "bash",
        },
    },
-- @FEATURE_START:ineffaCharacter
    defect = {
        id = "defect",
        name = "伊涅芙",
        color = "blue",
        maxHp = 75,
        energyPerTurn = 3,
        drawPerTurn = 5,
        startingGold = 99,
        startingRelics = { "cracked_core" },
        startingOrbSlots = 3,
        starterDeck = {
            "strike_blue", "strike_blue", "strike_blue", "strike_blue",
            "defend_blue", "defend_blue", "defend_blue", "defend_blue",
            "zap", "dualcast",
        },
    },
-- @FEATURE_END:ineffaCharacter
}

-- Act 1–3 chapter coordinates matching abyss_acts.lua exactly.
Run.ACTS = {
    [1] = { act = 1, id = "Exordium", name = "第一幕", first = 1, last = 17, rows = 15, boss = 16, treasure = 9, camp = 15, seedOffset = 1, upgradeChance = 0 },
    [2] = { act = 2, id = "TheCity", name = "第二幕", first = 18, last = 34, rows = 15, boss = 33, treasure = 26, camp = 32, seedOffset = 200, upgradeChance = 0.25 },
    [3] = { act = 3, id = "TheBeyond", name = "第三幕", first = 35, last = 51, rows = 15, boss = 50, treasure = 43, camp = 49, seedOffset = 600, upgradeChance = 0.5 },
}

-- =========================================================================
-- Exact STS1 Act Map Generator (bit-for-bit parity with abyss_map_topology + abyss_map_rooms)
-- =========================================================================

local function nodeId(floorNum, lane)
    return string.format("f%d_l%d", floorNum, lane)
end

local function extremeParent(parents, maximum)
    local result = parents[1]
    for i = 2, #parents do
        if (maximum and parents[i].x > result.x) or (not maximum and parents[i].x < result.x) then
            result = parents[i]
        end
    end
    return result
end

local function commonAncestor(first, second, depth)
    local left, right
    -- Exact STS1 parity: compare first.x < second.y (matches abyss_map_topology.lua).
    if first.x < second.y then
        left, right = first, second
    else
        left, right = second, first
    end
    for _ = first.y, max(0, first.y - depth), -1 do
        if #left.parents == 0 or #right.parents == 0 then
            return nil
        end
        left = extremeParent(left.parents, true)
        right = extremeParent(right.parents, false)
        if left == right then
            return left
        end
    end
    return nil
end

local function addGridEdge(node, x, y)
    for _, edge in ipairs(node.edges) do
        if edge.dst_x == x and edge.dst_y == y then
            return
        end
    end
    node.edges[#node.edges + 1] = { src_x = node.x, src_y = node.y, dst_x = x, dst_y = y }
    table.sort(node.edges, function(a, b)
        return a.dst_x < b.dst_x or (a.dst_x == b.dst_x and a.dst_y < b.dst_y)
    end)
end

local function roundedQuota(count, chance)
    local value = count * chance
    if value == 0 then
        return 0
    end
    local scaled, unit = value, 1.0
    while scaled >= 2 do
        scaled, unit = scaled / 2, unit * 2
    end
    while scaled < 1 do
        scaled, unit = scaled * 2, unit / 2
    end
    local significand = scaled * 8388608.0
    local base = floor(significand)
    local remainder = significand - base
    if remainder > 0.5 or (remainder == 0.5 and base % 2 == 1) then
        base = base + 1
    end
    return floor(base * (unit / 8388608.0) + 0.5)
end

local PARENT_RESTRICTED = { camp = true, treasure = true, shop = true, elite = true }
local SIBLING_RESTRICTED = { camp = true, combat = true, event = true, elite = true, shop = true }

local function selectRoom(grid, node, pool)
    for index, kind in ipairs(pool) do
        local rowAllowed = not ((node.y <= 4 and (kind == "camp" or kind == "elite"))
            or (node.y >= 13 and kind == "camp"))
        if rowAllowed then
            local matches = false
            for _, parent in ipairs(node.parents) do
                if PARENT_RESTRICTED[kind] and parent.type == kind then
                    matches = true
                end
                if SIBLING_RESTRICTED[kind] then
                    for _, edge in ipairs(parent.edges) do
                        local sibling = grid[edge.dst_y + 1][edge.dst_x + 1]
                        if sibling ~= node and sibling.type == kind then
                            matches = true
                        end
                    end
                end
            end
            if not matches or node.y == 0 then
                return index
            end
        end
    end
    return nil
end

function Run.generateActMap(runSeed, act, ascension)
    act = act or 1
    local chapter = assert(Run.ACTS[act], "invalid act (supported: 1..3)")
    local normalizedSeed = Rng.normalizeSeed(runSeed)
    local mapSeed = Rng.seedAdd(normalizedSeed, chapter.seedOffset)
    local rng = Rng.new(mapSeed)
    local height, width, density = 15, 7, 6

    local function randRange(lo, hi)
        return lo + Rng.randomInt(rng, hi - lo)
    end

    local grid = {}
    for y = 0, height - 1 do
        grid[y + 1] = {}
        for x = 0, width - 1 do
            grid[y + 1][x + 1] = { x = x, y = y, edges = {}, parents = {} }
        end
    end
    local function cell(x, y)
        return grid[y + 1][x + 1]
    end

    local function tracePath(x, y)
        local current = cell(x, y)
        if y + 1 >= height then
            addGridEdge(current, 3, y + 2)
            return
        end
        local lo, hi = -1, 1
        if x == 0 then
            lo = 0
        elseif x == width - 1 then
            hi = 0
        end
        local nextX, nextY = x + randRange(lo, hi), y + 1
        local target = cell(nextX, nextY)
        local parents = target.parents
        for _, parent in ipairs(parents) do
            if parent ~= current then
                local ancestor = commonAncestor(parent, current, 5)
                if ancestor and nextY - ancestor.y < 3 then
                    if target.x > x then
                        nextX = x + randRange(-1, 0)
                        if nextX < 0 then nextX = x end
                    elseif target.x == x then
                        nextX = x + randRange(-1, 1)
                        if nextX > width - 1 then nextX = x - 1 elseif nextX < 0 then nextX = x + 1 end
                    else
                        nextX = x + randRange(0, 1)
                        if nextX > width - 1 then nextX = x end
                    end
                    target = cell(nextX, nextY)
                end
            end
        end
        if x > 0 then
            local leftEdges = cell(x - 1, y).edges
            if #leftEdges > 0 then
                nextX = max(nextX, leftEdges[#leftEdges].dst_x)
            end
        end
        if x < width - 1 then
            local rightEdges = cell(x + 1, y).edges
            if #rightEdges > 0 then
                nextX = min(nextX, rightEdges[1].dst_x)
            end
        end
        target = cell(nextX, nextY)
        addGridEdge(current, nextX, nextY)
        target.parents[#target.parents + 1] = current
        tracePath(nextX, nextY)
    end

    local firstStart
    for i = 1, density do
        local start = randRange(0, width - 1)
        if i == 1 then
            firstStart = start
        end
        while i == 2 and start == firstStart do
            start = randRange(0, width - 1)
        end
        tracePath(start, 0)
    end

    -- Filter duplicate first-row destinations without rewriting parent lists.
    local seen = {}
    for _, current in ipairs(grid[1]) do
        local retained = {}
        for _, edge in ipairs(current.edges) do
            local key = edge.dst_x .. "," .. edge.dst_y
            if not seen[key] then
                retained[#retained + 1] = edge
            end
            seen[key] = true
        end
        current.edges = retained
    end

    -- Compute room quotas (exact STS1 binary32 literals).
    local quotaCount = 0
    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 and n.y ~= 13 then
                quotaCount = quotaCount + 1
            end
        end
    end
    local eliteRatio = ((ascension or 0) >= 1) and 1.6 or 1.0
    local quotas = {
        shop = roundedQuota(quotaCount, 0.05000000074505806),
        camp = roundedQuota(quotaCount, 0.11999999731779099),
        elite = roundedQuota(quotaCount, eliteRatio == 1.6 and 0.12800000607967377 or 0.07999999821186066),
        event = roundedQuota(quotaCount, 0.2199999988079071),
    }

    local pool = {}
    for _, kind in ipairs({ "shop", "camp", "elite", "event" }) do
        for _ = 1, quotas[kind] do
            pool[#pool + 1] = kind
        end
    end

    -- Fixed rows: row 1 combat, row 9 treasure, row 15 camp.
    for rowIdx, kind in pairs({ [1] = "combat", [9] = "treasure", [15] = "camp" }) do
        for _, n in ipairs(grid[rowIdx]) do
            n.type = kind
        end
    end

    local unassigned = 0
    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 and n.type == nil then
                unassigned = unassigned + 1
            end
        end
    end
    while #pool < unassigned do
        pool[#pool + 1] = "combat"
    end

    -- Shuffle room pool using raw RandomXS128.nextInt (matches abyss_map_rooms.lua).
    for length = #pool, 2, -1 do
        local idx = Rng.nextIntRaw(rng, length) + 1
        pool[length], pool[idx] = pool[idx], pool[length]
    end

    -- Assign rooms then fallback remaining to combat.
    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 and n.type == nil then
                local idx = selectRoom(grid, n, pool)
                if idx then
                    n.type = table.remove(pool, idx)
                end
            end
        end
    end
    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 and n.type == nil then
                n.type = "combat"
            end
        end
    end

    -- Project into clean node list + Boss (floor 16) + Terminal (floor 17).
    local offset = chapter.first - 1
    local nodes, byId = {}, {}
    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 then
                local id = nodeId(offset + n.y + 1, n.x + 1)
                local entry = {
                    id = id,
                    floor = offset + n.y + 1,
                    localFloor = n.y + 1,
                    lane = n.x + 1,
                    type = n.type,
                    nextIds = {},
                }
                nodes[#nodes + 1] = entry
                byId[id] = entry
            end
        end
    end

    local bossId = nodeId(chapter.boss, 4)
    local termId = nodeId(chapter.last, 4)
    local bossNode = { id = bossId, floor = chapter.boss, localFloor = 16, lane = 4, type = "boss", nextIds = { termId } }
    local termNode = { id = termId, floor = chapter.last, localFloor = 17, lane = 4, type = act == 3 and "event" or "treasure", nextIds = {} }
    nodes[#nodes + 1] = bossNode
    nodes[#nodes + 1] = termNode
    byId[bossId] = bossNode
    byId[termId] = termNode

    for _, row in ipairs(grid) do
        for _, n in ipairs(row) do
            if #n.edges > 0 then
                local src = byId[nodeId(offset + n.y + 1, n.x + 1)]
                if src.floor == chapter.camp then
                    src.nextIds = { bossId }
                else
                    for _, edge in ipairs(n.edges) do
                        if edge.dst_y < height then
                            src.nextIds[#src.nextIds + 1] = nodeId(offset + edge.dst_y + 1, edge.dst_x + 1)
                        end
                    end
                end
            end
        end
    end

    return {
        act = act,
        chapterId = chapter.id,
        seed = normalizedSeed,
        mapSeed = mapSeed,
        firstFloor = chapter.first,
        terminalFloor = chapter.last,
        floor = offset,
        currentNodeId = nil,
        path = {},
        nodes = nodes,
        byId = byId,
    }
end

-- =========================================================================
-- Run Session Lifecycle
-- =========================================================================

function Run.new(opts)
    opts = opts or {}
    local charId = opts.character or "ironclad"
    local profile = Run.CHARACTERS[charId]
    assert(profile, "unsupported character: " .. tostring(charId))

    local ascension = max(0, min(Run.MAX_ASCENSION, floor(opts.ascension or 0)))
    local normalizedSeed = Rng.normalizeSeed(opts.seed or 1)
    local streams = Rng.forkStreams(normalizedSeed)

    local maxHp = profile.maxHp
    if ascension >= 14 then
        maxHp = maxHp - (charId == "ironclad" and 5 or 4)
    end
    local hp = ascension >= 6 and floor(maxHp * 0.9 + 0.5) or maxHp
    local potionSlots = ascension >= 11 and 2 or 3

    local catalogs = opts.catalogs or {}
    local cardCatalog = catalogs.cards or DataCards
    local enemyCatalog = catalogs.enemies or DataEnemies
    local relicCatalog = catalogs.relics or DataRelics
    local potionCatalog = catalogs.potions or DataPotions

    local saveEnabled = opts.saveEnabled == true or (opts.features and opts.features.saveEnabled == true) or false
    local self = setmetatable({
        seed = normalizedSeed,
        character = charId,
        profile = profile,
        ascension = ascension,
        features = opts.features or {},
        saveEnabled = saveEnabled,
        streams = streams,
        rng = streams.miscRng,

        act = 1,
        floor = 1,
        phase = "map", -- "map" | "combat" | "reward" | "camp" | "shop" | "treasure" | "event" | "victory" | "defeat" | "abandoned"
        hp = hp,
        maxHp = maxHp,
        gold = profile.startingGold,
        energyPerTurn = profile.energyPerTurn,
        drawPerTurn = profile.drawPerTurn,
        startingOrbSlots = profile.startingOrbSlots,

        deck = {},
        nextUid = 1,
        relics = {},
        relicCounters = {},
        potions = {},
        potionSlots = potionSlots,

        cardCatalog = cardCatalog,
        enemyCatalog = enemyCatalog,
        relicCatalog = relicCatalog,
        potionCatalog = potionCatalog,

        map = Run.generateActMap(normalizedSeed, 1, ascension),
        activeCombat = nil,
        activeRoom = nil,
        activeEvent = nil,
        nodeFlow = nil,
        pendingAct = nil,
        neowStatus = nil,
        campaign = opts.campaign == true,
        campaignProfile = opts.campaignProfile,
        encounterId = nil,
        rewards = nil,
        lastResult = nil,

        -- Progression & room economy state (STS1 cardBlizzRandomizer starts at +5)
        cardRarityOffset = 5,
        potionChance = 40,
        potionChanceModifier = 0,
        purgeCount = 0,
        actCombats = 0,
        unknownCount = 0,
        seenEvents = {},
        relicPool = Relics.newPool(normalizedSeed, relicCatalog, charId),
        encounters = nil,
        achievements = opts.achievements or Achievements.newTracker(nil, opts.features),

        stats = {
            combatsWon = 0,
            elitesKilled = 0,
            bossesKilled = 0,
            goldEarned = profile.startingGold,
            cardsObtained = 0,
            maxFloor = 0,
            elapsedSeconds = 0,
        },
        result = nil,
    }, Run)

    self.encounters = Run._newEncounterQueue(normalizedSeed, 1)

    for _, cardId in ipairs(profile.starterDeck) do
        self:obtainCard(cardId, false, true)
    end
    if ascension >= 10 then
        self:obtainCard("ascenders_bane", false, true)
    end
    for _, relicId in ipairs(profile.startingRelics) do
        self:obtainRelic(relicId, true)
    end

    return self
end

function Run:hasRelic(relicId)
    for _, r in ipairs(self.relics) do
        if r == relicId then
            return true
        end
    end
    return false
end

function Run:hasMarkOfBloom()
    return self:hasRelic("mark_of_bloom") or self:hasRelic("mark_of_the_bloom")
end

function Run:heal(amount)
    amount = max(0, floor(amount or 0))
    if amount <= 0 or self:hasMarkOfBloom() then
        return 0
    end
    local before = self.hp
    self.hp = min(self.maxHp, self.hp + amount)
    return self.hp - before
end

function Run:gainMaxHp(amount, alsoHeal)
    amount = max(0, floor(amount or 0))
    if amount <= 0 then
        return 0
    end
    self.maxHp = self.maxHp + amount
    if alsoHeal ~= false and not self:hasMarkOfBloom() then
        self.hp = min(self.maxHp, self.hp + amount)
    end
    return amount
end

function Run:gainGold(amount)
    amount = max(0, floor(amount or 0))
    if amount <= 0 or self:hasRelic("ectoplasm") then
        return 0
    end
    self.gold = self.gold + amount
    self.stats.goldEarned = (self.stats.goldEarned or 0) + amount
    Relics.notifyRun(self, "onGoldGain", amount)
    return amount
end

function Run:obtainCard(cardId, upgraded, isStarter)
    local def = Cards.lookup(self.cardCatalog, cardId)
    -- Omamori negates non-starter curses (Ascender's Bane bypasses Omamori).
    if not isStarter and def and Cards.isCurse(def) and cardId ~= "ascenders_bane"
        and self:hasRelic("omamori") and (self.relicCounters.omamori or 0) > 0 then
        self.relicCounters.omamori = self.relicCounters.omamori - 1
        return nil, "negated_by_omamori"
    end
    local autoUpgrade = upgraded == true
    if not isStarter and not autoUpgrade and def then
        if def.type == "attack" and self:hasRelic("molten_egg") then autoUpgrade = true
        elseif def.type == "skill" and self:hasRelic("toxic_egg") then autoUpgrade = true
        elseif def.type == "power" and self:hasRelic("frozen_egg") then autoUpgrade = true
        end
    end
    local uid = self.nextUid
    self.nextUid = uid + 1
    local inst = Cards.newInstance(cardId, {
        catalog = self.cardCatalog,
        uid = uid,
        upgraded = autoUpgrade,
    })
    self.deck[#self.deck + 1] = inst
    self.stats.cardsObtained = self.stats.cardsObtained + 1
    if not isStarter then
        Relics.notifyRun(self, "onCardObtain", inst, def)
    end
    return inst
end

function Run:removeCard(uid)
    for i, c in ipairs(self.deck) do
        if c.uid == uid then
            local cid = c.cardId or c.id
            table.remove(self.deck, i)
            if cid == "parasite" then
                self.maxHp = max(1, self.maxHp - 3)
                self.hp = min(self.hp, self.maxHp)
            end
            return true
        end
    end
    return false
end

function Run:upgradeCard(uid)
    for _, c in ipairs(self.deck) do
        if c.uid == uid then
            return Cards.upgrade(self.cardCatalog, c)
        end
    end
    return false
end

function Run:upgradeRandomCards(count, typeFilter)
    local rng = self.streams.miscRng or self.rng
    local cands = {}
    for _, c in ipairs(self.deck) do
        if Cards.canUpgrade(self.cardCatalog, c) then
            local def = Cards.lookup(self.cardCatalog, c.cardId or c.id)
            if not typeFilter or (def and def.type == typeFilter) then
                cands[#cands + 1] = c
            end
        end
    end
    local upgraded = 0
    for _ = 1, (count or 1) do
        if #cands == 0 then break end
        local idx = Rng.randomInt(rng, #cands - 1) + 1
        local pick = table.remove(cands, idx)
        if Cards.upgrade(self.cardCatalog, pick) then
            upgraded = upgraded + 1
        end
    end
    return upgraded
end

function Run:removeRandomCards(count)
    local rng = self.streams.miscRng or self.rng
    local removed = 0
    for _ = 1, (count or 1) do
        local cands = {}
        for _, c in ipairs(self.deck) do
            if Cards.isRemovable(self.cardCatalog, c) then
                cands[#cands + 1] = c
            end
        end
        if #cands == 0 then break end
        local pick = cands[Rng.randomInt(rng, #cands - 1) + 1]
        if self:removeCard(pick.uid) then removed = removed + 1 end
    end
    return removed
end

function Run:transformRandomCards(count, upgraded)
    local rng = self.streams.miscRng or self.rng
    local pool = Cards.poolIds(self.cardCatalog, self.character or "ironclad")
    if #pool == 0 then pool = { "strike" } end
    local transformed = 0
    for _ = 1, (count or 1) do
        local cands = {}
        for _, c in ipairs(self.deck) do
            if Cards.isRemovable(self.cardCatalog, c) then
                cands[#cands + 1] = c
            end
        end
        if #cands == 0 then break end
        local pick = cands[Rng.randomInt(rng, #cands - 1) + 1]
        self:removeCard(pick.uid)
        local newId = pool[Rng.randomInt(rng, #pool - 1) + 1]
        self:obtainCard(newId, upgraded == true)
        transformed = transformed + 1
    end
    return transformed
end

function Run:transformStarterCards()
    local rng = self.streams.miscRng or self.rng
    local pool = Cards.poolIds(self.cardCatalog, self.character or "ironclad")
    if #pool == 0 then pool = { "strike" } end
    local toReplace = {}
    for _, c in ipairs(self.deck) do
        local id = c.cardId or c.id
        local isStarter = (id == "strike" or id == "defend")
-- @FEATURE_START:ineffaCharacter
        isStarter = isStarter or id == "strike_blue" or id == "defend_blue" or id == "strike_b" or id == "defend_b"
-- @FEATURE_END:ineffaCharacter
        if isStarter then
            toReplace[#toReplace + 1] = c.uid
        end
    end
    for _, uid in ipairs(toReplace) do
        self:removeCard(uid)
        local newId = pool[Rng.randomInt(rng, #pool - 1) + 1]
        self:obtainCard(newId, false)
    end
    return #toReplace
end

function Run:grantRandomRelic(rarity)
    local rng = self.streams.relicRng or self.rng
    local rid = Relics.rollFromPool(rng, rarity or "common", self.relics, self.relicCatalog, self.character)
    self:obtainRelic(rid)
    return rid
end

function Run:grantRandomPotions(count)
    local rng = self.streams.potionRng or self.rng
    local gained = 0
    for _ = 1, (count or 1) do
        local pid = Potions.rollRandom(rng, self.potionCatalog, self.character)
        if self:obtainPotion(pid) then
            gained = gained + 1
        end
    end
    return gained
end

function Run:obtainRelic(relicId, isStarter)
    if relicId == "circlet" then
        self.relicCounters.circlet = (self.relicCounters.circlet or 0) + 1
        if not self:hasRelic("circlet") then
            self.relics[#self.relics + 1] = "circlet"
        end
        return true
    end
    if self:hasRelic(relicId) then
        return false, "already_owned"
    end
    self.relics[#self.relics + 1] = relicId
    if relicId == "neows_lament" then
        self.relicCounters.neows_lament = 3
    end
    if not isStarter then
        Relics.onObtain(self, relicId)
    end
    return true
end

function Run:obtainPotion(potionId)
    if self:hasRelic("sozu") then
        return false, "blocked_by_sozu"
    end
    for s = 1, self.potionSlots do
        if not self.potions[s] then
            self.potions[s] = potionId
            return true, s
        end
    end
    return false, "potion_slots_full"
end

function Run:discardPotion(slotIdx)
    if type(slotIdx) ~= "number" or slotIdx < 1 or slotIdx > self.potionSlots then
        return false, "invalid_potion_slot"
    end
    if not self.potions[slotIdx] then
        return false, "empty_potion_slot"
    end
    self.potions[slotIdx] = nil
    return true
end

function Run:usePotionOutsideCombat(slotIdx)
    if self.phase == "combat" then
        return false, "in_combat"
    end
    return Potions.useOutsideCombat(self, slotIdx)
end

-- Map Navigation (Winged Greaves allows jumping to any node on the next floor up to 3 times)
function Run:availableNodes()
    local m = self.map
    if not m or m.floor >= m.terminalFloor or (self.nodeFlow and not self.nodeFlow.complete) then
        return {}
    end
    local out = {}
    if m.floor == m.firstFloor - 1 then
        for _, node in ipairs(m.nodes) do
            if node.floor == m.firstFloor then
                out[#out + 1] = node
            end
        end
    else
        local cur = m.byId[m.currentNodeId]
        local seen = {}
        for _, nid in ipairs(cur and cur.nextIds or {}) do
            if m.byId[nid] then
                out[#out + 1] = m.byId[nid]
                seen[nid] = true
            end
        end
        if self:hasRelic("winged_greaves") and (self.relicCounters.winged_greaves or 0) > 0 then
            local nextFloor = m.floor + 1
            for _, node in ipairs(m.nodes) do
                if node.floor == nextFloor and not seen[node.id] then
                    out[#out + 1] = node
                end
            end
        end
    end
    return out
end

function Run:chooseNode(nodeIdStr)
    if self.phase ~= "map" then
        return false, "not_on_map"
    end
    local cur = self.map.currentNodeId and self.map.byId[self.map.currentNodeId] or nil
    for _, node in ipairs(self:availableNodes()) do
        if node.id == nodeIdStr then
            -- Consume Winged Greaves charge if node was not directly connected.
            if cur then
                local connected = false
                for _, nid in ipairs(cur.nextIds or {}) do
                    if nid == node.id then connected = true; break end
                end
                if not connected and self:hasRelic("winged_greaves") and (self.relicCounters.winged_greaves or 0) > 0 then
                    self.relicCounters.winged_greaves = self.relicCounters.winged_greaves - 1
                end
            end
            self.map.floor = node.floor
            self.map.currentNodeId = node.id
            self.map.path[#self.map.path + 1] = node.id
            self.floor = node.floor
            if self.floor > self.stats.maxFloor then
                self.stats.maxFloor = self.floor
            end
            return true, node
        end
    end
    return false, "node_unavailable"
end

-- =========================================================================
-- Exact STS1 Encounter Queue & Dynamic Formations (Acts 1-3)
-- Matches baseline abyss_encounter_queue.lua, abyss_room_encounters.lua,
-- and abyss_encounter_formation.lua bit-for-bit.
-- =========================================================================

local f32 = Rng.float32

local ENCOUNTER_RULES = {
    [1] = {
        weak = { { "Raven Adept", 2 }, { "Jaw Worm", 2 }, { "2 Louse", 2 }, { "Small Slimes", 2 } },
        strong = {
            { "Blue Guard", 2 }, { "Gremlin Gang", 1 }, { "Looter", 2 }, { "Large Slime", 2 },
            { "Lots of Slimes", 1 }, { "Exordium Thugs", 1.5 }, { "Exordium Wildlife", 1.5 },
            { "Red Guard", 1 }, { "3 Louse", 2 }, { "2 Fungi Beasts", 2 },
        },
        elite = { { "Gremlin Nob", 1 }, { "Lagavulin", 1 }, { "3 Sentries", 1 } },
        exclusions = {
            Looter = { "Exordium Thugs" },
            ["Blue Guard"] = { "Red Guard", "Exordium Thugs" },
            ["2 Louse"] = { "3 Louse" },
            ["Small Slimes"] = { "Large Slime", "Lots of Slimes" },
        },
        weakCount = 3,
        boss = "The Guardian",
    },
    [2] = {
        weak = { { "Spheric Guardian", 2 }, { "Chosen", 2 }, { "Shell Parasite", 2 }, { "3 Byrds", 2 }, { "2 Thieves", 2 } },
        strong = {
            { "Chosen and Byrds", 2 }, { "Sentry and Sphere", 2 }, { "Snake Plant", 6 }, { "Snecko", 4 },
            { "Centurion and Healer", 6 }, { "Raven Adept and Chosen", 3 }, { "3 Raven Adepts", 3 }, { "Shelled Parasite and Fungi", 3 },
        },
        elite = { { "Gremlin Leader", 1 }, { "Arena Guards", 1 }, { "Book of Stabbing", 1 } },
        exclusions = {
            ["Spheric Guardian"] = { "Sentry and Sphere" },
            ["3 Byrds"] = { "Chosen and Byrds" },
            Chosen = { "Chosen and Byrds", "Raven Adept and Chosen" },
        },
        weakCount = 2,
        boss = "Champ",
    },
    [3] = {
        weak = { { "3 Darklings", 2 }, { "Orb Walker", 2 }, { "3 Shapes", 2 } },
        strong = {
            { "Spire Growth", 1 }, { "Transient", 1 }, { "4 Shapes", 1 }, { "Maw", 1 },
            { "Sphere and 2 Shapes", 1 }, { "Jaw Worm Horde", 1 }, { "3 Darklings", 1 }, { "Writhing Mass", 1 },
        },
        elite = { { "Giant Head", 2 }, { "Nemesis", 2 }, { "Reptomancer", 2 } },
        exclusions = {
            ["3 Darklings"] = { "3 Darklings" },
            ["Orb Walker"] = { "Orb Walker" },
            ["3 Shapes"] = { "4 Shapes" },
        },
        weakCount = 2,
        boss = "Awakened One",
    },
}

local function normalizeWeights(items)
    local sorted = {}
    for _, item in ipairs(items) do
        local at = #sorted + 1
        while at > 1 and item[2] < sorted[at - 1][2] do
            sorted[at] = sorted[at - 1]
            at = at - 1
        end
        sorted[at] = { item[1], item[2] }
    end
    local total = 0
    for _, item in ipairs(sorted) do
        total = f32(total + item[2])
    end
    for _, item in ipairs(sorted) do
        item[2] = f32(item[2] / total)
    end
    return sorted
end

local function rollWeightedPool(rng, pool)
    local value = Rng.randomFloat(rng)
    local threshold = 0
    for _, item in ipairs(pool) do
        threshold = f32(threshold + item[2])
        if value < threshold then
            return item[1]
        end
    end
    return pool[#pool][1]
end

local function listHas(list, val)
    for _, v in ipairs(list or {}) do
        if v == val then return true end
    end
    return false
end

local function populateQueue(rng, list, pool, count, window)
    local accepted = 0
    while accepted < count do
        local name = rollWeightedPool(rng, pool)
        local repeated = false
        for i = max(1, #list - window + 1), #list do
            if list[i] == name then repeated = true end
        end
        if not repeated then
            list[#list + 1] = name
            accepted = accepted + 1
        end
    end
end

function Run._newEncounterQueue(rawSeed, act, existingMonsterRng)
    act = act or 1
    local rules = assert(ENCOUNTER_RULES[act], "invalid encounter act: " .. tostring(act))
    local weakPool = normalizeWeights(rules.weak)
    local strongPool = normalizeWeights(rules.strong)
    local elitePool = normalizeWeights(rules.elite)
    local monsterRng = existingMonsterRng and Rng.clone(existingMonsterRng) or Rng.new(rawSeed)
    local normal, elite = {}, {}
    populateQueue(monsterRng, normal, weakPool, rules.weakCount, 2)
    local forbidden = rules.exclusions[normal[#normal]]
    local firstStrong = rollWeightedPool(monsterRng, strongPool)
    while listHas(forbidden, firstStrong) do
        firstStrong = rollWeightedPool(monsterRng, strongPool)
    end
    normal[#normal + 1] = firstStrong
    populateQueue(monsterRng, normal, strongPool, 12, 2)
    populateQueue(monsterRng, elite, elitePool, 10, 1)
    return {
        act = act,
        rawSeed = rawSeed,
        normal = normal,
        elite = elite,
        monsterRng = monsterRng,
    }
end

local FIXED_ACT1_ENCOUNTERS = {
    ["Raven Adept"] = { "raven_adept_solo", "raven_adept" },
    ["Jaw Worm"] = { "jaw_solo", "jaw_worm" },
    ["Blue Guard"] = { "blue_guard_solo", "blue_guard" },
    ["Looter"] = { "looter_solo", "looter" },
    ["Red Guard"] = { "red_guard_solo", "red_guard" },
    ["2 Fungi Beasts"] = { "fungi_pair", "fungi_beast", "fungi_beast" },
    ["Gremlin Nob"] = { "elite_nob", "gremlin_nob" },
    ["Lagavulin"] = { "elite_lagavulin", "lagavulin" },
    ["3 Sentries"] = { "elite_sentries", "sentry", "sentry", "sentry" },
}

local DYNAMIC_ACT1_ENCOUNTERS = {
    ["Small Slimes"] = "small_slimes",
    ["Gremlin Gang"] = "gremlin_gang",
    ["2 Louse"] = "louse_pair",
    ["3 Louse"] = "louse_trio",
    ["Large Slime"] = "large_slime",
    ["Lots of Slimes"] = "lots_of_slimes",
    ["Exordium Thugs"] = "exordium_thugs",
    ["Exordium Wildlife"] = "wildlife",
}

local ENCOUNTER_SOURCE_IDS = {
    ["Raven Adept and Chosen"] = "act2_raven_adept_chosen",
    ["3 Raven Adepts"] = "act2_raven_adepts",
    ["Arena Guards"] = "act2_arena_guards",
}

local function resolveSourceEncounter(catalog, sourceName, tier)
    if DYNAMIC_ACT1_ENCOUNTERS[sourceName] then
        return {
            id = DYNAMIC_ACT1_ENCOUNTERS[sourceName],
            tier = tier,
            source = sourceName,
            sourceEncounter = sourceName,
        }
    end
    local fixed = FIXED_ACT1_ENCOUNTERS[sourceName]
    if fixed then
        local enemies = {}
        for i = 2, #fixed do enemies[#enemies + 1] = fixed[i] end
        return { id = fixed[1], tier = tier, source = sourceName, enemies = enemies }
    end
    local resolved = EnemyAI.resolveEncounter(catalog, ENCOUNTER_SOURCE_IDS[sourceName] or sourceName)
    if resolved then
        return resolved
    end
    return { id = sourceName, tier = tier, source = sourceName, enemies = { "jaw_worm" } }
end

-- Exact STS1 MonsterHelper eager formation assembly (consumes monsterHpRng & miscRng in source order).
local function assembleSourceFormation(self, sourceName, roomStreams, scaleAsc)
    local misc = roomStreams.miscRng
    local hpRng = roomStreams.monsterHpRng
    local visual = roomStreams.visualRng
    local nextIndex = 0
    local function make(id)
        nextIndex = nextIndex + 1
        return Combat.constructEnemy(self.enemyCatalog, id, nextIndex, hpRng, scaleAsc, sourceName == "Jaw Worm Horde")
    end
    local function bool()
        return Rng.randomBoolean(misc)
    end
    local function pickIdx(maximum)
        return Rng.randomIntBetween(misc, 0, maximum) + 1
    end
    local function offset()
        if visual then Rng.randomFloat(visual, -20, 20) end
    end
    local function louse()
        return make(bool() and "red_louse" or "green_louse")
    end
    local function weak()
        local c = { louse(), make("spike_slime_m"), make("acid_slime_m") }
        return c[pickIdx(2)]
    end
    local function humanoid()
        local c = { make("raven_adept"), make(bool() and "red_guard" or "blue_guard"), make("looter") }
        return c[pickIdx(2)]
    end
    local function strongWildlife()
        local c = { make("fungi_beast"), make("jaw_worm") }
        return c[pickIdx(1)]
    end

    local result = {}
    if sourceName == "Small Slimes" then
        if bool() then
            result[1], result[2] = make("spike_slime_s"), make("acid_slime_m")
        else
            result[1], result[2] = make("acid_slime_s"), make("spike_slime_m")
        end
    elseif sourceName == "Large Slime" then
        result[1] = make(bool() and "acid_slime_l" or "spike_slime_l")
    elseif sourceName == "Lots of Slimes" then
        local pool = { "spike_slime_s", "spike_slime_s", "spike_slime_s", "acid_slime_s", "acid_slime_s" }
        for i = 1, 5 do
            result[i] = make(table.remove(pool, pickIdx(#pool - 1)))
        end
    elseif sourceName == "2 Louse" or sourceName == "3 Louse" then
        local count = sourceName == "2 Louse" and 2 or 3
        for i = 1, count do result[i] = louse() end
    elseif sourceName == "Gremlin Gang" then
        local pool = { "mad_gremlin", "mad_gremlin", "sneaky_gremlin", "sneaky_gremlin", "fat_gremlin", "fat_gremlin", "shield_gremlin", "wizard_gremlin" }
        for i = 1, 4 do
            result[i] = make(table.remove(pool, pickIdx(#pool - 1)))
        end
    elseif sourceName == "Exordium Thugs" then
        offset(); offset()
        result[1] = weak()
        offset(); offset()
        result[2] = humanoid()
    elseif sourceName == "Exordium Wildlife" then
        offset(); offset()
        result[1] = strongWildlife()
        offset(); offset()
        result[2] = weak()
    elseif sourceName == "3 Shapes" or sourceName == "4 Shapes" then
        local pool = { "repulsor", "repulsor", "exploder", "exploder", "spiker", "spiker" }
        local count = sourceName == "3 Shapes" and 3 or 4
        for i = 1, count do
            result[i] = make(table.remove(pool, pickIdx(#pool - 1)))
        end
    elseif sourceName == "Sphere and 2 Shapes" then
        local pool = { "spiker", "repulsor", "exploder" }
        result[1] = make(pool[pickIdx(2)])
        result[2] = make(pool[pickIdx(2)])
        result[3] = make("spheric_guardian")
    elseif sourceName == "Gremlin Leader" then
        local pool = { "mad_gremlin", "mad_gremlin", "sneaky_gremlin", "sneaky_gremlin", "fat_gremlin", "fat_gremlin", "shield_gremlin", "wizard_gremlin" }
        result[1] = make(pool[pickIdx(7)])
        result[2] = make(pool[pickIdx(7)])
        result[3] = make("gremlin_leader")
    else
        return nil
    end
    for i, e in ipairs(result) do
        e.id = (e.definitionId or "enemy") .. "_" .. tostring(i)
    end
    return result
end

function Run:pickEncounter(tier)
    local normTier = (tier == "combat" or tier == "normal") and "normal" or tier
    local act = self.act or 1
    if normTier == "boss" then
        local rules = ENCOUNTER_RULES[act] or ENCOUNTER_RULES[1]
        return resolveSourceEncounter(self.enemyCatalog, rules.boss, "boss")
    end
    if not self.encounters or (self.encounters.act or 1) ~= act then
        self.encounters = Run._newEncounterQueue(self.seed, act, self.encounters and self.encounters.monsterRng)
    end
    local q = self.encounters[normTier]
    if not q or #q == 0 then
        local rules = ENCOUNTER_RULES[act] or ENCOUNTER_RULES[1]
        local pool = normalizeWeights(normTier == "elite" and rules.elite or rules.strong)
        q = {}
        populateQueue(self.encounters.monsterRng, q, pool, 10, normTier == "elite" and 1 or 2)
        self.encounters[normTier] = q
    end
    local sourceName = table.remove(q, 1)
    return resolveSourceEncounter(self.enemyCatalog, sourceName, normTier)
end

-- Enter a map node and transition into Combat / Shop / Campfire / Treasure / Event room.
function Run:enterNode(nodeIdStr, opts)
    opts = opts or {}
    if self.nodeFlow and not self.nodeFlow.complete then
        return false, "node_pending"
    end
    local ok, nodeOrErr = self:chooseNode(nodeIdStr)
    if not ok then
        return false, nodeOrErr
    end
    local node = nodeOrErr
    local roomType = node.type

    -- STS1 AbstractDungeon.nextRoomTransition reseeds miscRng with (runSeed + floorNum) on every room entry.
    local floorMisc = Rng.new(Rng.seedAdd(self.seed, node.floor))
    self.streams.miscRng = floorMisc
    self.rng = floorMisc

    -- Fire room-entry relics (Maw Bank, Ssserpent Head)
    Relics.notifyRun(self, "onEnterRoom", roomType)

    -- Resolve ? (event) room special relics (Tiny Chest every 4th ? room -> Treasure)
    if roomType == "event" and not opts.eventId and not node.eventId then
        self.unknownCount = (self.unknownCount or 0) + 1
        if self:hasRelic("tiny_chest") and self.unknownCount % 4 == 0 then
            roomType = "treasure"
        end
    end

    if roomType == "combat" or roomType == "elite" or roomType == "boss" then
        local tier = roomType == "combat" and "normal" or roomType
        local enc = opts.encounter or self:pickEncounter(tier)
        if roomType == "combat" then
            self.actCombats = (self.actCombats or 0) + 1
        end
        self.nodeFlow = {
            id = node.id,
            floor = node.floor,
            type = roomType,
            roomKind = false,
            encounterId = enc.id,
            complete = false,
            result = false,
        }
        local combat = self:startBattle(enc, { tier = tier, sourceRoom = true })
        return true, { roomType = roomType, combat = combat }
    elseif roomType == "shop" then
        local shop = Rooms.createShop(self, { floor = node.floor })
        shop.id = node.id
        self.activeRoom = shop
        self.nodeFlow = shop
        self.phase = "node"
        return true, { roomType = "shop", room = shop }
    elseif roomType == "camp" then
        local camp = Rooms.createCampfire(self)
        camp.id = node.id
        camp.floor = node.floor
        self.activeRoom = camp
        self.nodeFlow = camp
        self.phase = "node"
        return true, { roomType = "camp", room = camp }
    elseif roomType == "treasure" then
        if node.floor == self.map.terminalFloor and self.act < Run.MAX_ACT then
            self:openBossTreasureBoundary(node.floor)
            return true, { roomType = "treasure", room = self.nodeFlow }
        end
        local chest = Rooms.createTreasure(self, opts.chestTier)
        chest.id = node.id
        chest.floor = node.floor
        self.activeRoom = chest
        self.nodeFlow = chest
        self.phase = "node"
        return true, { roomType = "treasure", room = chest }
    else
        local evId = opts.eventId or node.eventId or Events.pickForAct(self)
        local ev = Events.create(self, evId)
        self.activeEvent = ev
        self.nodeFlow = {
            id = node.id,
            floor = node.floor,
            type = "event",
            roomKind = false,
            complete = false,
            result = false,
            eventChoice = false,
            event = ev,
        }
        self.phase = "node"
        return true, { roomType = "event", event = ev }
    end
end

-- =========================================================================
-- Neow, Event, Reward, Shop, Campfire, Treasure & Boss Treasure Transactions
-- =========================================================================

function Run:beginNeow(bossCount)
    if self.phase ~= "map" or self.nodeFlow ~= nil then
        return false, "neow_opening_unavailable"
    end
    local ev = Events.createNeow(self, bossCount or 0)
    self.activeEvent = ev
    self.floor = 0
    self.phase = "node"
    self.neowStatus = "available"
    self.nodeFlow = {
        type = "event",
        roomKind = "neow",
        floor = 0,
        complete = false,
        result = false,
        eventChoice = false,
        event = ev,
    }
    return true
end

function Run:openNeow(bossCount)
    self:beginNeow(bossCount)
    return self.activeEvent
end

function Run:chooseEvent(choiceId, payload)
    local flow = self.nodeFlow
    local ev = (flow and flow.type == "event" and flow.event) or self.activeEvent
    if not ev or (flow and flow.complete) then
        return false, "not_in_event"
    end
    local ok, res = Events.choose(self, ev, choiceId, payload)
    if not ok then
        return false, res
    end
    if ev.id == "neow" and ev.selectedType then
        self.neowSelectedRewardType = ev.selectedType
    end
    if res.done then
        self.activeEvent = nil
        if flow then
            flow.complete = true
            flow.eventChoice = choiceId
            flow.result = "complete"
            if flow.roomKind == "neow" then
                self.neowStatus = "complete"
            end
        end
        if res.startCombat then
            local enc = EnemyAI.resolveEncounter(self.enemyCatalog, res.startCombat) or { id = res.startCombat, tier = "normal", enemies = { res.startCombat } }
            self:startBattle(enc, { tier = enc.tier or "normal", eventRewards = res })
            return true, res
        end
        self.phase = "map"
    end
    return true, res
end

function Run:openCombatRewards(tier, opts)
    opts = opts or {}
    opts.tier = tier or opts.tier or "normal"
    self.rewards = Rooms.createCombatRewards(self, opts)
    self.activeRoom = self.rewards
    self.phase = "reward"
    return self.rewards
end

function Run:claimGoldReward()
    if self.phase ~= "reward" or not self.rewards then return false, "no_rewards" end
    return Rooms.claimGold(self, self.rewards)
end

function Run:claimCardReward(choice)
    if self.phase ~= "reward" or not self.rewards then return false, "no_rewards" end
    return Rooms.claimCard(self, self.rewards, 1, choice)
end

function Run:claimPotionReward()
    if self.phase ~= "reward" or not self.rewards then return false, "no_rewards" end
    return Rooms.claimPotion(self, self.rewards)
end

function Run:claimRelicReward(index)
    if self.phase ~= "reward" or not self.rewards then return false, "no_rewards" end
    return Rooms.claimRelic(self, self.rewards, index)
end

function Run:leaveCombatRewards()
    if self.phase ~= "reward" then return false, "not_in_rewards" end
    self.rewards = nil
    self.activeRoom = nil
    self.phase = "map"
    return true
end

function Run:completeCombat()
    local flow = self.nodeFlow
    if not flow or flow.complete then return false, "no_pending_node" end
    if self.phase == "reward" then return false, "reward_pending" end
    if self.phase ~= "map" then return false, "battle_unfinished" end
    flow.complete = true
    flow.result = flow.type == "boss" and "boss_victory" or "victory"
    return true, flow.result
end

function Run:buyShopCardSlot(slot)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "shop" or flow.complete then return false, "not_in_shop" end
    return Rooms.buyShopCard(self, flow, slot)
end

function Run:buyShopRelicById(id)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "shop" or flow.complete then return false, "not_in_shop" end
    return Rooms.buyShopRelic(self, flow, id)
end

function Run:buyShopPotionSlot(slot)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "shop" or flow.complete then return false, "not_in_shop" end
    return Rooms.buyShopPotion(self, flow, slot)
end

function Run:removeShopCard(uid)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "shop" or flow.complete then return false, "not_in_shop" end
    return Rooms.purgeShopCard(self, flow, uid)
end

function Run:leaveShop()
    local flow = self.nodeFlow
    if not flow or flow.type ~= "shop" or flow.complete then return false, "not_in_shop" end
    flow.complete = true
    flow.result = "complete"
    self.activeRoom = nil
    self.phase = "map"
    return true
end

function Run:campRest()
    local flow = self.nodeFlow
    if not flow or flow.type ~= "camp" or flow.complete then return false, "not_in_camp" end
    local ok, res = Rooms.campRest(self, flow)
    if ok and flow.complete then
        self.activeRoom = nil
        self.phase = "map"
    end
    return ok, res
end

function Run:campUpgrade(uid)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "camp" or flow.complete then return false, "not_in_camp" end
    local ok, res = Rooms.campSmith(self, flow, uid)
    if ok and flow.complete then
        self.activeRoom = nil
        self.phase = "map"
    end
    return ok, res
end

function Run:openTreasure()
    local flow = self.nodeFlow
    if not flow or flow.type ~= "treasure" or flow.complete then return false, "not_in_treasure" end
    return Rooms.openTreasure(self, flow)
end

function Run:claimTreasureReward(slot)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "treasure" or flow.complete then return false, "not_in_treasure" end
    local ok, res = Rooms.claimTreasureSlot(self, flow, slot)
    if ok and flow.complete then
        self.activeRoom = nil
        self.phase = "map"
    end
    return ok, res
end

function Run:openBossTreasureBoundary(floorNum)
    local flow = Rooms.createBossTreasure(self, floorNum or self.floor)
    flow.id = self.map and self.map.currentNodeId or nil
    self.nodeFlow = flow
    self.activeRoom = flow
    self.phase = "node"
    local choices = {}
    for i, item in ipairs((flow.reward and flow.reward.items) or {}) do
        choices[i] = Relics.localId(item.id, self.relicCatalog)
    end
    return choices
end

function Run:claimBossTreasure(choice)
    local flow = self.nodeFlow
    if not flow or flow.type ~= "treasure" or flow.roomKind ~= "boss_treasure" or flow.complete then
        return false, "wrong_node_type"
    end
    local ok, res = Rooms.claimBossTreasure(self, flow, choice)
    if not ok then return false, res end
    self.activeRoom = nil
    if self.campaign then
        self.phase = "act_transition"
        self.pendingAct = (self.act or 1) + 1
    else
        self.phase = "victory"
    end
    return true, res
end

function Run:leaveRoom()
    local wasBossReward = self.rewards and self.rewards.tier == "boss"
    self.activeRoom = nil
    self.rewards = nil
    self.activeEvent = nil
    if self.nodeFlow and not self.nodeFlow.complete then
        self.nodeFlow.complete = true
        self.nodeFlow.result = self.nodeFlow.result or "complete"
    end
    if wasBossReward then
        return self:advanceAct()
    end
    if self.phase ~= "victory" and self.phase ~= "defeat" and self.phase ~= "abandoned" then
        self.phase = "map"
    end
    return true
end

-- =========================================================================
-- Battle Construction & Post-Battle Synchronization
-- =========================================================================

local function lookupEnemyDef(catalog, enemyId, ascension)
    return EnemyAI.resolveDef(catalog, enemyId, ascension)
end

local function resolveEncounterEnemies(run, encounter)
    local enemies = encounter.enemies
    if encounter.enemiesOnTrue then
        local rng = Rng.clone(run.streams.miscRng)
        if Rng.randomBoolean(rng) then
            enemies = encounter.enemiesOnTrue
        end
        run.streams.miscRng = rng
        run.rng = rng
    elseif encounter.lousePool then
        local rng = Rng.clone(run.streams.miscRng)
        enemies = {}
        for slot = 1, (encounter.louseCount or 2) do
            enemies[slot] = encounter.lousePool[Rng.randomBoolean(rng) and 1 or 2]
        end
        run.streams.miscRng = rng
        run.rng = rng
    elseif encounter.gremlinPool then
        local rng = Rng.clone(run.streams.miscRng)
        local pool = {}
        for i = 1, #encounter.gremlinPool do pool[i] = encounter.gremlinPool[i] end
        enemies = {}
        for slot = 1, (encounter.gremlinCount or 4) do
            enemies[slot] = table.remove(pool, Rng.randomInt(rng, #pool - 1) + 1)
        end
        run.streams.miscRng = rng
        run.rng = rng
    elseif encounter.shapePool then
        local rng = Rng.clone(run.streams.miscRng)
        enemies = {}
        for slot = 1, (encounter.shapeCount or 3) do
            enemies[slot] = encounter.shapePool[Rng.randomInt(rng, #encounter.shapePool - 1) + 1]
        end
        run.streams.miscRng = rng
        run.rng = rng
    end
    return enemies or {}
end

-- Create and start a Combat instance from an encounter table or list of enemy IDs/defs.
function Run:startBattle(encounterOrEnemies, opts)
    opts = opts or {}
    local enemySpecs = {}
    local tier = opts.tier or "normal"
    local encounterId = opts.encounterId
    local scaleAsc = opts.explicitReplay and 0 or self.ascension

    if type(encounterOrEnemies) == "string" then
        encounterOrEnemies = EnemyAI.resolveEncounter(self.enemyCatalog, encounterOrEnemies)
            or { id = encounterOrEnemies, tier = tier, enemies = { encounterOrEnemies } }
    end

    local battleStreams
    if opts.explicitReplay then
        local floorSeed = Rng.seedAdd(self.seed, self.floor)
        local legacyEnemyRng = Rng.newLegacy(self.seed)
        local cardRngSeed = floorSeed
-- @FEATURE_START:ineffaCharacter
        if self.character == "defect" then
            cardRngSeed = self.seed
        end
-- @FEATURE_END:ineffaCharacter
        battleStreams = {
            seed = self.seed,
            floorSeed = floorSeed,
            monsterHpRng = legacyEnemyRng,
            aiRng = legacyEnemyRng,
            shuffleRng = Rng.new(floorSeed),
            cardRandomRng = Rng.new(cardRngSeed),
            potionRng = Rng.new(self.seed),
            miscRng = self.streams.miscRng,
        }
    else
        local floorSeed = Rng.seedAdd(self.seed, self.floor)
        battleStreams = {
            seed = self.seed,
            floorSeed = floorSeed,
            monsterHpRng = Rng.new(floorSeed),
            aiRng = Rng.new(floorSeed),
            shuffleRng = Rng.new(floorSeed),
            cardRandomRng = Rng.new(floorSeed),
            miscRng = Rng.new(floorSeed),
            visualRng = Rng.new(floorSeed),
            potionRng = self.streams.potionRng,
        }
    end

    if type(encounterOrEnemies) == "table" and encounterOrEnemies.sourceEncounter and opts.sourceRoom then
        tier = encounterOrEnemies.tier or tier
        encounterId = encounterId or encounterOrEnemies.id
        local assembled = assembleSourceFormation(self, encounterOrEnemies.sourceEncounter, battleStreams, scaleAsc)
        if assembled then
            enemySpecs = assembled
        end
        self.streams.miscRng = battleStreams.miscRng
        self.rng = battleStreams.miscRng
    elseif type(encounterOrEnemies) == "table" and (encounterOrEnemies.enemies or encounterOrEnemies.lousePool or encounterOrEnemies.gremlinPool or encounterOrEnemies.enemiesOnTrue or encounterOrEnemies.shapePool) then
        tier = encounterOrEnemies.tier or tier
        encounterId = encounterId or encounterOrEnemies.id
        local resolved = resolveEncounterEnemies(self, encounterOrEnemies)
        for _, eid in ipairs(resolved) do
            local def = lookupEnemyDef(self.enemyCatalog, eid, scaleAsc)
            if encounterOrEnemies.hardMode and def.ai then
                local copy = {}
                for k, v in pairs(def) do copy[k] = v end
                local aiCopy = {}
                for k, v in pairs(def.ai) do aiCopy[k] = v end
                aiCopy.hardMode = true
                copy.ai = aiCopy
                def = copy
            end
            enemySpecs[#enemySpecs + 1] = def
        end
        if opts.sourceRoom then
            self.streams.miscRng = battleStreams.miscRng
            self.rng = battleStreams.miscRng
        end
    else
        for _, entry in ipairs(encounterOrEnemies or {}) do
            enemySpecs[#enemySpecs + 1] = lookupEnemyDef(self.enemyCatalog, entry, scaleAsc)
        end
    end

    local combat = Combat.new({
        player = {
            id = "player",
            name = self.profile.name,
            hp = self.hp,
            maxHp = self.maxHp,
            gold = self.gold,
        },
        enemies = enemySpecs,
        deck = self.deck,
        nextUid = self.nextUid,
        relics = self.relics,
        relicCounters = self.relicCounters,
        potions = self.potions,
        potionSlots = self.potionSlots,
        streams = battleStreams,
        ascension = self.ascension,
        tier = tier,
        orbSlots = self.startingOrbSlots,
        enableOrbs = self.startingOrbSlots > 0,
        energyPerTurn = self.energyPerTurn,
        drawPerTurn = self.drawPerTurn,
        catalogs = {
            cards = self.cardCatalog,
            enemies = self.enemyCatalog,
            relics = self.relicCatalog,
            potions = self.potionCatalog,
        },
    })
    combat.character = self.character
    combat.eventRewards = opts.eventRewards
    combat:start()
    self.activeCombat = combat
    self.encounterId = encounterId
    self.rewards = nil
    self.phase = "combat"
    return combat
end

-- Synchronize player HP, maxHP, gold, potions, relicCounters, achievements, and outcome after combat concludes.
function Run:syncAfterBattle(combat, opts)
    combat = combat or self.activeCombat
    opts = opts or {}
    assert(combat, "no combat to sync")
    local outcome = combat:outcome()
    assert(outcome ~= nil, "combat has not ended")

    self.hp = combat.player.hp
    self.maxHp = combat.player.maxHp
    self.gold = combat.player.gold + (combat.stolenGoldReward or 0)
    self.potions = {}
    for s = 1, self.potionSlots do
        self.potions[s] = combat.potions[s]
    end
    for k, v in pairs(combat.relicCounters or {}) do
        self.relicCounters[k] = v
    end
    if combat.miscRng then
        self.streams.miscRng = Rng.clone(combat.miscRng)
        self.rng = self.streams.miscRng
    end
    if combat.permanentCardGrowth then
        for _, card in ipairs(self.deck) do
            local growth = combat.permanentCardGrowth[card.uid]
            if growth then
                card.damageBonus = growth.damageBonus or card.damageBonus
                card.blockBonus = growth.blockBonus or card.blockBonus
            end
        end
    end
    -- Sync permanent cards added in combat (e.g. Writhing Mass Parasite).
    for _, cid in ipairs(combat.addedPermanentCards or {}) do
        self:obtainCard(cid)
    end

    local allEscaped = true
    for _, e in ipairs(combat.enemies or {}) do
        if not e.escaped then
            allEscaped = false
            break
        end
    end

    local newlyAchievements = {}
    if outcome == "victory" and self.achievements then
        newlyAchievements = Achievements.evaluateCombat(self.achievements, self, combat)
    end

    self.lastResult = {
        outcome = outcome,
        turn = combat.turn,
        encounterId = self.encounterId,
        allEnemiesEscaped = allEscaped,
        achievementsUnlocked = newlyAchievements,
    }
    self.activeCombat = nil

    if outcome == "defeat" then
        self.rewards = nil
        return self:finish("defeat")
    end

    if outcome == "victory" then
        self.stats.combatsWon = self.stats.combatsWon + 1
        if combat.tier == "elite" then
            self.stats.elitesKilled = self.stats.elitesKilled + 1
        elseif combat.tier == "boss" then
            self.stats.bossesKilled = self.stats.bossesKilled + 1
            if self.act >= Run.MAX_ACT and not opts.deferFinalVictory and not combat.eventRewards then
                return self:finish("victory")
            end
        end
        if opts.openRewards then
            self:openCombatRewards(combat.tier, {
                allEscaped = allEscaped,
                stolenGold = combat.stolenGoldReward or 0,
                eventRewards = combat.eventRewards,
            })
            return outcome
        end
    end

    self.phase = "map"
    return outcome
end

-- Advance from Act 1 -> Act 2 -> Act 3 (exact STS1 cardRng padding, encounter queue, boss heal & map generation).
function Run:advanceAct()
    if self.act >= Run.MAX_ACT then
        return self:finish("victory")
    end
    -- Pad cardRng counter to next multiple of 250 (STS1 AbstractDungeon.transitionToNextAct)
    local cardRng = self.streams.cardRng
    if cardRng then
        local c = cardRng.counter or 0
        local target = (c > 0 and c < 250) and 250 or (c > 250 and c < 500) and 500 or (c > 500 and c < 750) and 750 or c
        for _ = c + 1, target do
            Rng.randomBoolean(cardRng)
        end
    end
    -- Boss transition healing (A0..A4 full heal; A5+ 75% missing HP).
    if not self:hasMarkOfBloom() then
        if self.ascension < 5 then
            self.hp = self.maxHp
        else
            local heal = floor((self.maxHp - self.hp) * 0.75 + 0.5)
            self.hp = min(self.maxHp, self.hp + heal)
        end
    end
    self.act = self.act + 1
    self.actCombats = 0
    self.encounters = Run._newEncounterQueue(self.seed, self.act, self.encounters and self.encounters.monsterRng)
    self.map = Run.generateActMap(self.seed, self.act, self.ascension)
    self.floor = self.map.firstFloor - 1
    self.nodeFlow = nil
    self.pendingAct = nil
    self.rewards = nil
    self.activeRoom = nil
    self.activeEvent = nil
    self.lastResult = nil
    self.potionChanceModifier = 0
    self.potionChance = 40
    self.phase = "map"
    return true, self.act
end

function Run:calculateScore(outcome)
    local score = max(self.floor or 0, self.stats.maxFloor or 0) * 5
        + self.stats.elitesKilled * 10
        + self.stats.bossesKilled * 50
    if outcome == "victory" then
        score = score + 100
    end
    if self:hasRelic("spirit_poop") then
        score = score - 1
    end
    if self.ascension > 0 then
        score = floor(score * (1 + 0.05 * self.ascension) + 0.5)
    end
    return score
end

-- STS1 A0 result score breakdown matching baseline abyss_run_scoring + abyss_run_score.
function Run:resultScore()
    if self.phase ~= "victory" and self.phase ~= "defeat" then
        return nil, "score_unavailable"
    end
    local victory = self.phase == "victory"
    local normalWins = max(0, (self.stats.combatsWon or 0) - (self.stats.elitesKilled or 0) - (self.stats.bossesKilled or 0))
    local bosses = self.stats.bossesKilled or 0
    local base = 5 * (self.floor or 0)
        + 2 * normalWins
        + 10 * (self.stats.elitesKilled or 0)
        + 25 * bosses * (bosses + 1)
    local bonuses = 0
    if #self.relics >= 25 then bonuses = bonuses + 50 end
    if #self.deck >= 50 then bonuses = bonuses + 50
    elseif #self.deck >= 35 then bonuses = bonuses + 25 end
    if self:hasRelic("spirit_poop") then bonuses = bonuses - 1 end
    return {
        base = base,
        bonuses = bonuses,
        total = base + bonuses,
        victory = victory,
    }
end

-- Session-local Neow history commitment matching baseline abyss_neow_history.lua.
function Run.newNeowHistory()
    return {
        entries = {},
        finished = setmetatable({}, { __mode = "k" }),
    }
end

function Run.commitNeowHistory(owner, run, outcome)
    if not owner or not run or owner.finished[run] then
        return false
    end
    if outcome == "victory" or outcome == "defeat" then
        if run.phase ~= outcome then
            return false
        end
    elseif outcome ~= "abandon" then
        return false
    end
    if type(run.floor) ~= "number" or run.floor % 1 ~= 0 or run.floor < 0 or run.floor > 55 then
        return false
    end
    local role = run.character or "ironclad"
    owner.entries[role] = {
        bossCount = (outcome == "victory" or run.floor >= 16) and 1 or 0,
        source = "session-completed-run",
    }
    owner.finished[run] = true
    return true
end

function Run.readNeowHistory(owner, character)
    local role = character or "ironclad"
    local entry = owner and owner.entries and owner.entries[role]
    if not entry then
        return nil, "neow_history_unavailable"
    end
    return {
        bossCount = entry.bossCount,
        source = entry.source,
    }
end

function Run:finish(outcome)
    assert(outcome == "victory" or outcome == "defeat" or outcome == "abandoned", "invalid run outcome")
    self.phase = outcome
    self.activeCombat = nil
    local runAch = {}
    if outcome == "victory" and self.achievements then
        runAch = Achievements.evaluateRunVictory(self.achievements, self, function(cid)
            return Cards.lookup(self.cardCatalog, cid)
        end)
    end
    self.result = {
        outcome = outcome,
        seed = self.seed,
        character = self.character,
        ascension = self.ascension,
        act = self.act,
        floor = self.floor,
        score = self:calculateScore(outcome),
        stats = self.stats,
        achievementsUnlocked = runAch,
    }
    return self.result
end

-- Voluntary exit / abandon run cleanly.
function Run:abandon()
    return self:finish("abandoned")
end

-- =========================================================================
-- TASK-53 Opt-in Run Persistence Codec (strictly gated behind saveEnabled)
-- =========================================================================

local function fnv1a32Hex(str)
    local hash = 2166136261.0
    for i = 1, #str do
        local byte = string.byte(str, i)
        local hi = floor(hash / 256.0)
        local lo = math.tointeger(hash - hi * 256.0)
        hash = hi * 256.0 + (lo ~ byte)
        local lo16 = hash % 65536.0
        local hi16 = floor(hash / 65536.0) + 0.0
        local prodLo = lo16 * 16777619.0
        local prodHi = (hi16 * 16777619.0) % 65536.0
        hash = (prodLo + prodHi * 65536.0) % 4294967296.0
    end
    local hi16 = math.tointeger(floor(hash / 65536.0))
    local lo16 = math.tointeger(hash - hi16 * 65536.0)
    return string.format("%04x%04x", hi16, lo16)
end

local function canonicalDigestInput(snap)
    local parts = {
        "v=" .. tostring(snap.schemaVersion or 1),
        "seed=" .. tostring(snap.seed),
        "char=" .. tostring(snap.character),
        "asc=" .. tostring(snap.ascension),
        "act=" .. tostring(snap.act),
        "floor=" .. tostring(snap.floor),
        "phase=" .. tostring(snap.phase),
        "hp=" .. tostring(snap.hp) .. "/" .. tostring(snap.maxHp),
        "gold=" .. tostring(snap.gold),
        "node=" .. tostring(snap.mapCurrentNodeId or ""),
    }
    local deckParts = {}
    for _, c in ipairs(snap.deck or {}) do
        deckParts[#deckParts + 1] = tostring(c.uid) .. ":" .. tostring(c.cardId) .. ":" .. (c.upgraded and "1" or "0") .. ":" .. tostring(c.damageBonus or 0)
    end
    parts[#parts + 1] = "deck=" .. table.concat(deckParts, ",")
    parts[#parts + 1] = "relics=" .. table.concat(snap.relics or {}, ",")
    local potParts = {}
    for s = 1, (snap.potionSlots or 3) do
        potParts[s] = tostring((snap.potions and snap.potions[s]) or "")
    end
    parts[#parts + 1] = "potions=" .. table.concat(potParts, ",")
    return table.concat(parts, "|")
end

function Run.checkpointFingerprint(snapshot)
    assert(type(snapshot) == "table", "invalid snapshot")
    return fnv1a32Hex(canonicalDigestInput(snapshot))
end

local STREAM_NAMES = {
    "monsterRng", "mapRng", "eventRng", "merchantRng", "cardRng",
    "treasureRng", "relicRng", "potionRng", "monsterHpRng", "aiRng",
    "shuffleRng", "cardRandomRng", "miscRng", "neowRng",
}

function Run.serializeRun(run)
    if not run or not run.saveEnabled then
        return nil, "save_disabled"
    end
    local deckOut = {}
    for i, c in ipairs(run.deck or {}) do
        deckOut[i] = {
            uid = c.uid,
            cardId = c.cardId or c.id,
            upgraded = c.upgraded == true,
            upgrades = c.upgrades or 0,
            cost = c.cost,
            damageBonus = c.damageBonus or 0,
            blockBonus = c.blockBonus,
        }
    end
    local relicsOut = {}
    for i, r in ipairs(run.relics or {}) do relicsOut[i] = r end
    local countersOut = {}
    for k, v in pairs(run.relicCounters or {}) do countersOut[k] = v end
    local potionsOut = {}
    for s = 1, (run.potionSlots or 3) do potionsOut[s] = run.potions[s] end
    local pathOut = {}
    for i, nid in ipairs((run.map and run.map.path) or {}) do pathOut[i] = nid end
    local seenOut = {}
    for k, v in pairs(run.seenEvents or {}) do if v then seenOut[#seenOut + 1] = k end end
    table.sort(seenOut)
    local streamStates = {}
    for _, name in ipairs(STREAM_NAMES) do
        local st = run.streams and run.streams[name]
        if st and st.lo ~= nil and st.hi ~= nil then
            streamStates[name] = { lo = st.lo, hi = st.hi, counter = st.counter or 0 }
        end
    end
    local statsOut = {}
    for k, v in pairs(run.stats or {}) do statsOut[k] = v end

    local snapshot = {
        schemaVersion = 1,
        seed = run.seed,
        character = run.character,
        ascension = run.ascension,
        act = run.act,
        floor = run.floor,
        phase = run.phase == "combat" and "map" or run.phase,
        hp = run.hp,
        maxHp = run.maxHp,
        gold = run.gold,
        nextUid = run.nextUid,
        potionSlots = run.potionSlots,
        deck = deckOut,
        relics = relicsOut,
        relicCounters = countersOut,
        potions = potionsOut,
        mapFloor = run.map and run.map.floor or 0,
        mapCurrentNodeId = run.map and run.map.currentNodeId or nil,
        mapPath = pathOut,
        cardRarityOffset = run.cardRarityOffset,
        potionChance = run.potionChance,
        purgeCount = run.purgeCount,
        actCombats = run.actCombats,
        unknownCount = run.unknownCount,
        seenEvents = seenOut,
        stats = statsOut,
        streamStates = streamStates,
    }
    snapshot.fingerprint = Run.checkpointFingerprint(snapshot)
    return snapshot
end

function Run.deserializeRun(snapshot, opts)
    opts = opts or {}
    local saveEnabled = opts.saveEnabled == true or (opts.features and opts.features.saveEnabled == true) or false
    if not saveEnabled then
        return nil, "save_disabled"
    end
    if type(snapshot) ~= "table" or snapshot.schemaVersion ~= 1 then
        return nil, "invalid_snapshot_schema"
    end
    local expectedFp = Run.checkpointFingerprint(snapshot)
    if snapshot.fingerprint ~= expectedFp then
        return nil, "checkpoint_fingerprint_mismatch"
    end

    local run = Run.new({
        seed = snapshot.seed,
        character = snapshot.character,
        ascension = snapshot.ascension,
        features = opts.features,
        saveEnabled = true,
        catalogs = opts.catalogs,
        achievements = opts.achievements,
    })
    run.act = snapshot.act or 1
    run.floor = snapshot.floor or 1
    run.phase = snapshot.phase or "map"
    run.hp = snapshot.hp
    run.maxHp = snapshot.maxHp
    run.gold = snapshot.gold
    run.nextUid = snapshot.nextUid or 1
    run.potionSlots = snapshot.potionSlots or run.potionSlots
    run.cardRarityOffset = snapshot.cardRarityOffset ~= nil and snapshot.cardRarityOffset or -5
    run.potionChance = snapshot.potionChance ~= nil and snapshot.potionChance or 40
    run.purgeCount = snapshot.purgeCount or 0
    run.actCombats = snapshot.actCombats or 0
    run.unknownCount = snapshot.unknownCount or 0

    run.deck = {}
    for i, c in ipairs(snapshot.deck or {}) do
        run.deck[i] = Cards.newInstance(c.cardId, {
            catalog = run.cardCatalog,
            uid = c.uid,
            upgraded = c.upgraded,
            upgrades = c.upgrades,
            cost = c.cost,
            damageBonus = c.damageBonus,
            blockBonus = c.blockBonus,
        })
    end
    run.relics = {}
    for i, r in ipairs(snapshot.relics or {}) do run.relics[i] = r end
    run.relicCounters = {}
    for k, v in pairs(snapshot.relicCounters or {}) do run.relicCounters[k] = v end
    run.potions = {}
    for s = 1, run.potionSlots do run.potions[s] = snapshot.potions and snapshot.potions[s] or nil end
    run.seenEvents = {}
    for _, eid in ipairs(snapshot.seenEvents or {}) do run.seenEvents[eid] = true end
    for k, v in pairs(snapshot.stats or {}) do run.stats[k] = v end

    run.map = Run.generateActMap(run.seed, run.act, run.ascension)
    run.map.floor = snapshot.mapFloor or run.map.floor
    run.map.currentNodeId = snapshot.mapCurrentNodeId
    run.map.path = {}
    for i, nid in ipairs(snapshot.mapPath or {}) do run.map.path[i] = nid end

    for _, name in ipairs(STREAM_NAMES) do
        local st = snapshot.streamStates and snapshot.streamStates[name]
        if st and run.streams[name] then
            run.streams[name].lo = st.lo
            run.streams[name].hi = st.hi
            run.streams[name].counter = st.counter or 0
        end
    end
    run.rng = run.streams.miscRng

    return run
end

return Run
