local Run = require('abyss_run')
local Combat = require('abyss_combat')
local Cards = require('abyss_card_actions')
local Actors = require('abyss_actor')
local Snapshot = require('abyss_snapshot')
local Random = require('abyss_sts_random')
local Data = require('abyss_data')

local function captureEdges(root)
    local graph, tables, entries = {}, 0, 0
    local function visit(value)
        if type(value) ~= 'table' or graph[value] then return end
        local edges = {}
        graph[value] = edges
        tables = tables + 1
        for key, entry in next, value do
            edges[key] = entry
            entries = entries + 1
            visit(key)
            visit(entry)
        end
    end
    visit(root)
    return graph, tables, entries
end

local function verifyEdges(graph)
    for object, edges in next, graph do
        for key, expected in next, edges do
            assert(rawequal(rawget(object, key), expected), 'changed edge: ' .. tostring(key))
        end
        for key in next, object do
            assert(rawget(edges, key) ~= nil, 'new edge: ' .. tostring(key))
        end
    end
end

local function observe(command)
    local rows, original = {}, Snapshot.capture
    Snapshot.capture = function(root, target)
        local _, tables, entries = captureEdges(root)
        local restore, owner = original(root, target)
        rows[#rows + 1] = {root = root, tables = tables, entries = entries, owner = owner}
        return restore, owner
    end
    local called, result = pcall(command)
    Snapshot.capture = original
    if not called then error(result, 0) end
    return rows
end

local function fixture()
    local run = Run.new(Data, '42')
    run.deck = {
        {uid = 1, cardId = 'purity', upgraded = false},
        {uid = 2, cardId = 'defend', upgraded = false},
        {uid = 3, cardId = 'strike', upgraded = false},
    }
    run.nextDeckUid = 4
    assert(Run.startCombat(run, 'raven_adept_solo'))
    local state, purity, selected = run.combat
    for _, card in ipairs(state.hand) do
        if card.cardId == 'purity' then purity = card end
        if card.cardId == 'defend' then selected = card end
    end
    assert(Run.play(run, assert(purity).uid))
    local pending = assert(state.pendingChoice)
    assert(pending.op == 'colorless' and pending.item.effect.kind == 'purity')
    return run, state, pending, assert(selected)
end

local function checkedChoice(run, state, pending, label, uid)
    local rows = observe(function() assert(Run.chooseCard(run, pending.token, uid)) end)
    for _, row in ipairs(rows) do
        local name = row.root == run and 'run' or 'combat'
        print(('%s %s snapshot: %d tables, %d entries'):format(label, name, row.tables, row.entries))
    end
    return rows
end

local function testPurity()
    local run, state, pending, selected = fixture()
    local hand, exhaust, selectedList = state.hand, state.exhaust, pending.selected
    local rng, counter = state.cardRandomRng, Random.snapshot(state.cardRandomRng).counter
    local select = checkedChoice(run, state, pending, 'select', selected.uid)
    assert(state.pendingChoice == pending and pending.selected == selectedList and selectedList[1] == selected.uid)
    local unselect = checkedChoice(run, state, pending, 'unselect', selected.uid)
    assert(state.pendingChoice == pending and pending.selected == selectedList and #selectedList == 0)
    local confirm = checkedChoice(run, state, pending, 'empty confirm', 0)
    assert(state.pendingChoice == nil and state.hand == hand and state.exhaust == exhaust)
    assert(#hand == 2 and #exhaust == 1 and state.cardRandomRng == rng and Random.snapshot(rng).counter == counter)
    for _, rows in ipairs({select, unselect, confirm}) do
        assert(#rows == 1 and rows[1].root == run, 'Run.chooseCard must capture the graph exactly once')
        assert(rows[1].owner and Snapshot.ownedRestore(rows[1].owner, state) == nil)
    end
end

local function testRejectedChoice()
    local run, state, pending, selected = fixture()
    local graph = captureEdges(run)
    for _, request in ipairs({
        {pending.token + 1, selected.uid, 'stale_card_choice'},
        {pending.token, -1, 'invalid_card_choice'},
    }) do
        local rows = observe(function()
            local ok, why = Run.chooseCard(run, request[1], request[2])
            assert(not ok and why == request[3])
        end)
        assert(#rows == 1 and rows[1].owner and Snapshot.ownedRestore(rows[1].owner, state) == nil)
        verifyEdges(graph)
    end
end

local function testFault(standalone, fault)
    local run, state, pending, selected = fixture()
    local choose = standalone and Combat.chooseCard or Run.chooseCard
    local root = standalone and state or run
    assert(choose(root, pending.token, selected.uid))
    local graph = captureEdges(root)
    local counter = Random.snapshot(state.cardRandomRng).counter
    local original, marker = Cards.exhaust, {}
    Cards.exhaust = function(combat, battle, card, ...)
        assert(battle == state and state.pendingChoice == nil)
        original(combat, battle, card, ...)
        if card ~= selected then return end
        Combat.cardRandom(state, 7)
        assert(Random.snapshot(state.cardRandomRng).counter == counter + 1)
        state.events[1].frame.player.hp = -99
        state.failureMarker = true
        if fault == 'exhaust' then error(marker, 0) end
    end
    local flush, chooseCard = Actors.flushCurlUp, Cards.choose
    if fault == 'flush' then
        local resolved = false
        Cards.choose = function(...)
            local ok, why = chooseCard(...)
            resolved = ok
            return ok, why
        end
        Actors.flushCurlUp = function(...)
            flush(...)
            if resolved then error(marker, 0) end
        end
    end
    local called, err = pcall(choose, root, pending.token, 0)
    Cards.exhaust, Actors.flushCurlUp, Cards.choose = original, flush, chooseCard
    assert(not called and err == marker, 'preserve exact ' .. fault .. ' error: ' .. tostring(err))
    verifyEdges(graph)
    assert(choose(root, pending.token, 0))
    assert(state.pendingChoice == nil and #state.exhaust == 2)
    assert(state.exhaust[1] == selected or state.exhaust[2] == selected)
end

local function testFinishRefusal(throws)
    local run, state, pending, selected = fixture()
    assert(Run.chooseCard(run, pending.token, selected.uid))
    local graph = captureEdges(run)
    local enemy = state.enemies[1]
    local exhaust, finish, marker = Cards.exhaust, Run.finishCombat, {}
    Cards.exhaust = function(combat, battle, card, ...)
        exhaust(combat, battle, card, ...)
        if card == selected then
            Combat.cardRandom(state, 7)
            Combat.damage(state, state.player, enemy, enemy.hp + enemy.block, true)
        end
    end
    local completed = false
    Run.finishCombat = function(owner)
        assert(finish(owner))
        assert(run.phase == 'reward')
        completed = true
        if throws then error(marker, 0) end
        return false, 'late_card_choice_refusal'
    end
    local called, ok, reason = pcall(Run.chooseCard, run, pending.token, 0)
    Run.finishCombat = finish
    assert(completed)
    if throws then
        assert(not called and ok == marker)
    else
        assert(called and not ok and reason == 'late_card_choice_refusal')
    end
    verifyEdges(graph)
    local retried, detail = pcall(Run.chooseCard, run, pending.token, 0)
    Cards.exhaust = exhaust
    assert(retried and detail and run.phase == 'reward' and run.victories == 1)
end

local function testStandalone()
    local _, state, pending, selected = fixture()
    local rows = observe(function()
        assert(Combat.chooseCard(state, pending.token, selected.uid))
    end)
    assert(#rows == 1 and rows[1].root == state and rows[1].owner == nil)
end

testPurity()
testRejectedChoice()
testStandalone()
for _, standalone in ipairs({true, false}) do
    testFault(standalone, 'exhaust')
    testFault(standalone, 'flush')
end
testFinishRefusal(false)
testFinishRefusal(true)
print('PASS AUD-13 card choice snapshot ownership and rollback')
