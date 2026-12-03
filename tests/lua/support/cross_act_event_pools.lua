-- Controlled campaign boundaries. The maps, Boss chest, switches and ? draws
-- use production entry points. The fixture supplies preceding room victories.
local Data = require('abyss_data')
local Map = require('abyss_map')
local Nodes = require('abyss_nodes')
local Pool = require('abyss_event_pool')
local Random = require('abyss_sts_random')
local Run = require('abyss_run')

local seed = '5'
local consumed = 'Bonfire Elementals'
local actTwoOnly = {'Knowing Skull', "N'loth", 'The Joust'}
local expectedOrdinary = {
    [2] = {'TravelingMerchant', 'Back to Basics', 'Beggar', 'Colosseum', 'Cursed Tome',
        'Augmenter', 'Forgotten Altar', 'Ghosts', 'Masked Bandits', 'Nest', 'The Library',
        'The Mausoleum', 'Vampires'},
    [3] = {'Falling', 'MindBloom', 'The Moai Head', 'Mysterious Sphere', 'SensoryStone',
        'Tomb of Lord Red Mask', 'Winding Halls'},
}
local expectedShrines = {'Match and Keep!', 'Wheel of Change', 'Golden Shrine',
    'Transmorgrifier', 'Purifier', 'Upgrade Shrine'}

local function contains(list, id)
    for _, entry in ipairs(list) do
        if entry == id then return true end
    end
    return false
end

local function sameList(actual, expected, label)
    assert(#actual == #expected, label .. ' count')
    for index, item in ipairs(expected) do
        assert(actual[index] == item, label .. ' item ' .. index .. ': ' .. tostring(actual[index]))
    end
end

local function sameRng(actual, expected, label)
    assert(actual.counter == expected.counter, label .. ' counter')
    sameList(actual.words, expected.words, label .. ' words')
end

local function stageVictory(run, map, kind, result)
    run.floor, run.phase = map.floor, 'map'
    run.nodeFlow = {
        id = map.currentNodeId, floor = map.floor, type = kind, result = result, complete = true,
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
end

local function crossChest(run, map, bossFloor, nextAct)
    while map.floor < bossFloor do
        assert(Map.choose(map, assert(Map.available(map)[1]).id))
    end
    stageVictory(run, map, 'boss', 'boss_victory')
    local chest = assert(Nodes.available(run, map)[1])
    assert(chest.floor == bossFloor + 1 and chest.roomKind == 'boss_treasure')
    assert(Nodes.enter(run, map, chest.id))
    assert(Nodes.claimBossTreasure(run, 0))
    assert(run.phase == 'act_transition' and run.pendingAct == nextAct)
    local before = Random.snapshot(run.eventRng)
    assert(Nodes.advanceAct(run, map))
    assert(run.act == nextAct and map.act == nextAct and run.phase == 'map')
    assert(run.floor == chest.floor and map.floor == chest.floor and #map.path == 0)
    sameRng(Random.snapshot(run.eventRng), before, 'crossing event RNG')
end

local function availableNode(run, map, id)
    for _, node in ipairs(Nodes.available(run, map)) do
        if node.id == id then return node end
    end
    error('expected available node ' .. id)
end

local function firstEvent(run, map, firstId, eventId, expectedRng)
    local first = availableNode(run, map, firstId)
    assert(first.floor == map.floor + 1 and first.type == 'combat')
    assert(Map.choose(map, firstId))
    stageVictory(run, map, 'combat', 'victory')
    local event = availableNode(run, map, eventId)
    assert(event.floor == first.floor + 1 and event.type == 'event' and event.eventId == nil)

    local before = Random.snapshot(expectedRng)
    sameRng(Random.snapshot(run.eventRng), before, 'pre-entry event RNG')
    Random.randomFloat(expectedRng)
    local expectedAfter = Random.snapshot(expectedRng)
    local candidatePool, context, candidates, calls
    local eligible = Pool.eligible
    Pool.eligible = function(pools, conditions, requireContent)
        assert(requireContent == true, 'gameplay draw must require a content mapping')
        assert(not calls, 'event candidates evaluated more than once')
        calls = true
        candidatePool = {act = {table.unpack(pools.act)}, shrine = {table.unpack(pools.shrine)},
            once = {table.unpack(pools.once)}}
        context = conditions
        candidates = eligible(pools, conditions, requireContent)
        return candidates
    end
    local called, entered, reason = pcall(Nodes.enter, run, map, event.id)
    Pool.eligible = eligible
    assert(called, entered)
    assert(entered, reason)
    assert(calls and run.floor == event.floor and map.currentNodeId == event.id)
    assert(run.nodeFlow.sourceType == 'event' and run.nodeFlow.type == 'event')
    assert(context.floor == event.floor and context.act == run.act)
    sameRng(Random.snapshot(run.eventRng), expectedAfter, 'post-entry event RNG')

    local selection = Random.atCounter(seed, expectedAfter.counter)
    local rare = Random.randomFloatRange(selection, 1.0) < .25
    local options = rare and candidates.rare or candidates.act
    local drawn = options[Random.randomInt(selection, #options - 1) + 1]
    assert(run.nodeFlow.event.originalId == drawn and run.nodeFlow.event.id == Pool.contentId[drawn])
    sameRng(run.nodeFlow.selectionRng, Random.snapshot(selection), 'selection fork RNG')
    assert(not contains(run.unknown.pools.act, drawn) and not contains(run.unknown.pools.shrine, drawn)
        and not contains(run.unknown.pools.once, drawn), 'drawn event must be removed')
    return candidatePool, candidates, context, drawn, before, expectedAfter
end

local function checkCandidates(run, map, firstId, eventId, expectedRng)
    local keptOnce = {table.unpack(run.unknown.pools.once)}
    local pools, candidates, context, drawn, before, after = firstEvent(run, map, firstId, eventId, expectedRng)
    sameList(pools.once, keptOnce, 'once pool at draw')
    assert(not contains(pools.once, consumed) and not contains(candidates.rare, consumed))
    sameList(pools.act, expectedOrdinary[run.act], 'chapter ordinary pool')
    local expectedEligible = {}
    for _, id in ipairs(expectedOrdinary[run.act]) do
        if not (run.act == 2 and id == 'Colosseum') and not (run.act == 3 and id == 'The Moai Head') then
            expectedEligible[#expectedEligible + 1] = id
        end
    end
    sameList(candidates.act, expectedEligible, 'eligible chapter ordinary pool')
    sameList(pools.shrine, expectedShrines, 'reset shrine pool')

    assert(context.hp > 12 and context.maxHp == run.maxHp and context.hasGoldenIdol == false
        and context.row == 1 and context.mapRows == 15
        and context.gold >= 75 and context.relicCount >= 2 and context.elapsedSeconds == 800)
    for _, id in ipairs(actTwoOnly) do
        assert(contains(pools.once, id), id .. ' must still be in the raw once pool')
        assert(contains(candidates.rare, id) == (run.act == 2), id .. ' must qualify only in Act 2')
    end
    assert(contains(candidates.rare, 'FaceTrader') == (run.act == 2))
    assert(contains(candidates.rare, 'Designer') and contains(candidates.rare, 'Duplicator'))
    assert(contains(candidates.rare, 'SecretPortal') == (run.act == 3))
    if run.act == 3 then
        local shortCtx = {}
        for k, v in pairs(context) do shortCtx[k] = v end
        shortCtx.elapsedSeconds = 799
        assert(not contains(Pool.eligible(pools, shortCtx, true).rare, 'SecretPortal'))
    end

    print(string.format('%s switch=%d->%d draw=%s:%s eventRng=%d[%s]->%d[%s] hp=%d gold=%d relics=%d elapsed=%d',
        run.character, run.act - 1, run.act, eventId, drawn, before.counter, table.concat(before.words, ','),
        after.counter, table.concat(after.words, ','), context.hp, context.gold, context.relicCount,
        context.elapsedSeconds))
    print('ordinary=' .. table.concat(candidates.act, '|'))
    print('rare=' .. table.concat(candidates.rare, '|'))
    print('once=' .. table.concat(pools.once, '|'))
end

for _, role in ipairs({'ironclad', 'defect'}) do
    local run = Run.new(Data, seed, {
        campaign = true, experimental = true, campaignProfile = 'release-three-act', character = role,
    })
    assert(run.character == role and run.campaignProfile == 'release-three-act')
    local map = Map.generate(run.data, seed, 1)
    local expectedRng = Random.fromSeed(seed)
    run.gold, run.elapsedSeconds = 100, 800
    run.relics[#run.relics + 1] = 'anchor'
    local _, _, _, drawn = firstEvent(run, map, 'f1_l5', 'f2_l6', expectedRng)
    assert(drawn == consumed and not contains(run.unknown.pools.once, consumed))
    print(role .. ' consumed in Act 1: ' .. drawn)

    crossChest(run, map, 16, 2)
    checkCandidates(run, map, 'f18_l3', 'f19_l3', expectedRng)
    crossChest(run, map, 33, 3)
    checkCandidates(run, map, 'f35_l7', 'f36_l7', expectedRng)
end
print('CROSS_ACT_EVENT_POOLS_PASS 4')
