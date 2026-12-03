-- Wave 1-A: STS1 AbstractDungeon.getEvent / getShrine natural eligibility parity
-- Covers The Moai Head, Beggar, Colosseum, all other gated events, and end-to-end
-- Nodes.enter upstream context propagation (maxHp, hasGoldenIdol, row, mapRows).
package.path = 'src/lua/?.lua;build/lua/?.lua;' .. package.path

local Data = require('abyss_data')
local Run = require('abyss_run')
local Map = require('abyss_map')
local Nodes = require('abyss_nodes')
local Pool = require('abyss_event_pool')
local R = require('abyss_sts_random')
local Unknown = require('abyss_unknown')
local Encounters = require('abyss_encounter_queue')

local passed = 0
local function test(name, fn)
    fn()
    passed = passed + 1
    print('PASS wave1_event_natural_eligibility ' .. passed .. ' - ' .. name)
end

local function contains(list, target)
    for _, v in ipairs(list) do
        if v == target then return true end
    end
    return false
end

local function walkToFloor(map, targetFloor)
    while map.floor < targetFloor do
        local choices = Map.available(map)
        assert(#choices > 0, 'no path to floor ' .. targetFloor)
        assert(Map.choose(map, choices[1].id))
    end
end

local function findEventCounter(seed, checkFn)
    for counter = 0, 511 do
        local rng = R.atCounter(seed, counter)
        local nextRng = R.cloneState(rng)
        if Unknown.advancePc(Unknown.newPc(), R.randomFloat(nextRng), {}) == 'event' then
            local sel = R.atCounter(seed, nextRng.counter)
            if checkFn(sel) then return counter end
        end
    end
    error('could not find event stream counter')
end

test('The Moai Head unit eligibility boundaries (HP<=50%, Golden Idol, missing maxHp fail-closed)', function()
    -- Full HP without Golden Idol: rejected
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 80, maxHp = 80, hasGoldenIdol = false }))
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 41, maxHp = 80, hasGoldenIdol = false }))
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 38, maxHp = 75, hasGoldenIdol = false }))
    -- Exact 50% or lower without Golden Idol: allowed
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 40, maxHp = 80, hasGoldenIdol = false }))
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 37, maxHp = 75, hasGoldenIdol = false }))
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 1, maxHp = 80, hasGoldenIdol = false }))
    -- Full HP with Golden Idol (via flag or relics list): allowed
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 80, maxHp = 80, hasGoldenIdol = true }))
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 80, maxHp = 80, relics = { 'burning_blood', 'golden_idol' } }))
    assert(Pool.isEligible('The Moai Head', { act = 3, hp = 80, maxHp = 80, relics = { 'Golden Idol' } }))
    -- Explicit hasGoldenIdol=false must not be silently overridden by relics
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 80, maxHp = 80, hasGoldenIdol = false, relics = { 'golden_idol' } }))
    -- Missing or invalid maxHp without Golden Idol must fail closed (never silently allow)
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 10 }))
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 10, maxHp = 0 }))
    assert(not Pool.isEligible('The Moai Head', { act = 3, hp = 10, maxHp = -10 }))
    assert(not Pool.isEligible('The Moai Head', { act = 3, maxHp = 80 }))
end)

test('Beggar unit eligibility boundaries (74 gold rejected, 75 gold allowed, nil fail-closed)', function()
    assert(not Pool.isEligible('Beggar', { act = 2, floor = 18, gold = 0 }))
    assert(not Pool.isEligible('Beggar', { act = 2, floor = 18, gold = 74 }))
    assert(Pool.isEligible('Beggar', { act = 2, floor = 18, gold = 75 }))
    assert(Pool.isEligible('Beggar', { act = 2, floor = 27, gold = 150 }))
    assert(not Pool.isEligible('Beggar', { act = 2, floor = 18 }))
end)

test('Colosseum unit eligibility boundaries (Act 2 second half: 0-based row >= 8 / floor >= 26)', function()
    -- Floors 18..25 (0-based row 0..7 on 15-row map) must all be ineligible
    for floor = 18, 25 do
        local row = floor - 18
        assert(not Pool.isEligible('Colosseum', { act = 2, floor = floor, row = row, mapRows = 15 }),
            'Colosseum must be ineligible at floor ' .. floor)
        assert(not Pool.isEligible('Colosseum', { act = 2, floor = floor }),
            'Colosseum fallback from floor must reject floor ' .. floor)
    end
    -- Floors 26..32 (0-based row 8..14 on 15-row map) must all be eligible
    for floor = 26, 32 do
        local row = floor - 18
        assert(Pool.isEligible('Colosseum', { act = 2, floor = floor, row = row, mapRows = 15 }),
            'Colosseum must be eligible at floor ' .. floor)
        assert(Pool.isEligible('Colosseum', { act = 2, floor = floor }),
            'Colosseum fallback from floor must allow floor ' .. floor)
    end
    -- Non-Act 2 rejected even with row >= 8
    assert(not Pool.isEligible('Colosseum', { act = 1, floor = 9, row = 8, mapRows = 15 }))
    assert(not Pool.isEligible('Colosseum', { act = 3, floor = 43, row = 8, mapRows = 15 }))
    -- Custom mapRows respects Java integer division y > floor(mapRows / 2)
    assert(not Pool.isEligible('Colosseum', { act = 2, row = 8, mapRows = 16 }))
    assert(Pool.isEligible('Colosseum', { act = 2, row = 9, mapRows = 16 }))
    assert(not Pool.isEligible('Colosseum', { act = 2, row = 8, mapRows = 0 }))
    -- Missing both row and floor fails closed
    assert(not Pool.isEligible('Colosseum', { act = 2 }))
end)

test('All other STS1 AbstractDungeon.getEvent / getShrine conditions remain exact', function()
    assert(not Pool.isEligible('The Cleric', { gold = 34 }))
    assert(Pool.isEligible('The Cleric', { gold = 35 }))
    assert(not Pool.isEligible('Dead Adventurer', { floor = 6 }))
    assert(Pool.isEligible('Dead Adventurer', { floor = 7 }))
    assert(not Pool.isEligible('Mushrooms', { floor = 6 }))
    assert(Pool.isEligible('Mushrooms', { floor = 7 }))
    assert(not Pool.isEligible('Fountain of Cleansing', { cursed = false }))
    assert(Pool.isEligible('Fountain of Cleansing', { cursed = true }))
    assert(not Pool.isEligible('Designer', { act = 1, gold = 100 }))
    assert(not Pool.isEligible('Designer', { act = 2, gold = 74 }))
    assert(Pool.isEligible('Designer', { act = 2, gold = 75 }))
    assert(Pool.isEligible('Designer', { act = 3, gold = 75 }))
    assert(not Pool.isEligible('Duplicator', { act = 1 }))
    assert(Pool.isEligible('Duplicator', { act = 2 }))
    assert(Pool.isEligible('Duplicator', { act = 3 }))
    assert(Pool.isEligible('FaceTrader', { act = 1 }))
    assert(Pool.isEligible('FaceTrader', { act = 2 }))
    assert(not Pool.isEligible('FaceTrader', { act = 3 }))
    assert(not Pool.isEligible('Knowing Skull', { act = 1, hp = 80 }))
    assert(not Pool.isEligible('Knowing Skull', { act = 2, hp = 12 }))
    assert(Pool.isEligible('Knowing Skull', { act = 2, hp = 13 }))
    assert(not Pool.isEligible('Knowing Skull', { act = 3, hp = 80 }))
    assert(not Pool.isEligible("N'loth", { act = 1, relicCount = 3 }))
    assert(not Pool.isEligible("N'loth", { act = 2, relicCount = 1 }))
    assert(Pool.isEligible("N'loth", { act = 2, relicCount = 2 }))
    assert(not Pool.isEligible("N'loth", { act = 3, relicCount = 3 }))
    assert(not Pool.isEligible('The Joust', { act = 1, gold = 100 }))
    assert(not Pool.isEligible('The Joust', { act = 2, gold = 49 }))
    assert(Pool.isEligible('The Joust', { act = 2, gold = 50 }))
    assert(not Pool.isEligible('The Joust', { act = 3, gold = 100 }))
    assert(not Pool.isEligible('The Woman in Blue', { gold = 49 }))
    assert(Pool.isEligible('The Woman in Blue', { gold = 50 }))
    assert(not Pool.isEligible('SecretPortal', { act = 2, elapsedSeconds = 1000 }))
    assert(not Pool.isEligible('SecretPortal', { act = 3, elapsedSeconds = 799 }))
    assert(Pool.isEligible('SecretPortal', { act = 3, elapsedSeconds = 800 }))
    -- SecretPortal is implemented and enters Act 3 playable rare pool only when elapsedSeconds>=800
    local p3 = Pool.new('full', false, 3)
    local raw = Pool.eligible(p3, { act = 3, floor = 36, row = 1, mapRows = 15, gold = 100, hp = 80, maxHp = 80, elapsedSeconds = 800 }, false)
    local playable = Pool.eligible(p3, { act = 3, floor = 36, row = 1, mapRows = 15, gold = 100, hp = 80, maxHp = 80, elapsedSeconds = 800 }, true)
    local shortPlayable = Pool.eligible(p3, { act = 3, floor = 36, row = 1, mapRows = 15, gold = 100, hp = 80, maxHp = 80, elapsedSeconds = 799 }, true)
    assert(contains(raw.rare, 'SecretPortal'))
    assert(contains(playable.rare, 'SecretPortal'))
    assert(not contains(shortPlayable.rare, 'SecretPortal'))
end)

test('Nodes.enter natural Act 3 draw enforces The Moai Head HP<=50% or Golden Idol', function()
    local function setupAct3(hp, hasIdol)
        local r = Run.new(Data, '32', { experimental = true, campaign = true })
        r.act, r.floor = 3, 34
        r.hp = hp
        if hasIdol then r.relics[#r.relics + 1] = 'golden_idol' end
        r.encounters = Encounters.new(r.runSeed, 3)
        r.unknown.pools = Pool.new('full', false, 3)
        local m = Map.generate(Data, '32', 3)
        local first = Map.available(m)[1]
        for _, n in ipairs(m.nodes) do
            if n.id == first.id then n.type, n.eventId = 'event', nil end
        end
        return r, m, first.id
    end

    -- 80/80 without Golden Idol: excluded
    local r1, m1, id1 = setupAct3(80, false)
    assert(Nodes.enter(r1, m1, id1))
    assert(r1.nodeFlow.event.originalId ~= 'The Moai Head')
    assert(contains(r1.unknown.pools.act, 'The Moai Head'))

    -- 41/80 without Golden Idol: excluded
    local r2, m2, id2 = setupAct3(41, false)
    assert(Nodes.enter(r2, m2, id2))
    assert(r2.nodeFlow.event.originalId ~= 'The Moai Head')
    assert(contains(r2.unknown.pools.act, 'The Moai Head'))

    -- 40/80 without Golden Idol: allowed and drawn on seed 32
    local r3, m3, id3 = setupAct3(40, false)
    assert(Nodes.enter(r3, m3, id3))
    assert(r3.nodeFlow.event.originalId == 'The Moai Head' and r3.nodeFlow.event.id == 'moai_head')

    -- 80/80 with Golden Idol: allowed and drawn on seed 32
    local r4, m4, id4 = setupAct3(80, true)
    assert(Nodes.enter(r4, m4, id4))
    assert(r4.nodeFlow.event.originalId == 'The Moai Head' and r4.nodeFlow.event.id == 'moai_head')
end)

test('Nodes.enter natural Act 2 draw enforces Beggar gold>=75 boundary', function()
    local counter = findEventCounter('42', function(sel)
        local p = Pool.new('full', false, 2)
        local id = Pool.draw(p, { act = 2, floor = 18, row = 0, mapRows = 15, gold = 75, hp = 80, maxHp = 80, hasGoldenIdol = false, relicCount = 1, elapsedSeconds = 0, cursed = false }, sel)
        return id == 'Beggar'
    end)

    local function setupAct2(gold)
        local r = Run.new(Data, '42', { experimental = true, campaign = true })
        r.act, r.floor, r.gold = 2, 17, gold
        r.encounters = Encounters.new(r.runSeed, 2)
        r.unknown.pools = Pool.new('full', false, 2)
        r.eventRng = R.atCounter(r.eventSeed, counter)
        local m = Map.generate(Data, '42', 2)
        local first = Map.available(m)[1]
        for _, n in ipairs(m.nodes) do
            if n.id == first.id then n.type, n.eventId = 'event', nil end
        end
        return r, m, first.id
    end

    local r74, m74, id74 = setupAct2(74)
    assert(Nodes.enter(r74, m74, id74))
    assert(r74.nodeFlow.event.originalId ~= 'Beggar')
    assert(contains(r74.unknown.pools.act, 'Beggar'))

    local r75, m75, id75 = setupAct2(75)
    assert(Nodes.enter(r75, m75, id75))
    assert(r75.nodeFlow.event.originalId == 'Beggar' and r75.nodeFlow.event.id == 'beggar')
end)

test('Nodes.enter natural Act 2 draw enforces Colosseum second-half map boundary (row<=7 vs row>=8)', function()
    -- Find a counter that draws Colosseum when Colosseum is eligible (second half of Act 2)
    local counter = findEventCounter('42', function(sel)
        local p = Pool.new('full', false, 2)
        local id = Pool.draw(p, { act = 2, floor = 27, row = 9, mapRows = 15, gold = 100, hp = 80, maxHp = 80, hasGoldenIdol = false, relicCount = 1, elapsedSeconds = 0, cursed = false }, sel)
        return id == 'Colosseum'
    end)

    local function enterAtTargetFloor(destFloor)
        local r = Run.new(Data, '42', { experimental = true, campaign = true })
        r.act, r.gold = 2, 100
        r.encounters = Encounters.new(r.runSeed, 2)
        r.unknown.pools = Pool.new('full', false, 2)
        r.eventRng = R.atCounter(r.eventSeed, counter)
        local m = Map.generate(Data, '42', 2)
        walkToFloor(m, destFloor - 1)
        r.floor = m.floor
        local dest = assert(Map.available(m)[1])
        assert(dest.floor == destFloor)
        for _, n in ipairs(m.nodes) do
            if n.id == dest.id then n.type, n.eventId = 'event', nil end
        end
        assert(Nodes.enter(r, m, dest.id))
        return r
    end

    -- Floor 25 (0-based row 7, last row of first half): Colosseum MUST NOT be drawn
    local early = enterAtTargetFloor(25)
    assert(early.nodeFlow.event.originalId ~= 'Colosseum')
    assert(contains(early.unknown.pools.act, 'Colosseum'))

    -- Floor 26 (0-based row 8, first row of second half): Colosseum MUST be drawn
    local mid = enterAtTargetFloor(26)
    assert(mid.nodeFlow.event.originalId == 'Colosseum' and mid.nodeFlow.event.id == 'colosseum')

    -- Floor 27 (0-based row 9, normal second-half row): Colosseum MUST be drawn
    local late = enterAtTargetFloor(27)
    assert(late.nodeFlow.event.originalId == 'Colosseum' and late.nodeFlow.event.id == 'colosseum')
end)

print('WAVE1_EVENT_NATURAL_ELIGIBILITY_PASS ' .. passed)
