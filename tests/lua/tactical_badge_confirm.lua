local Run = require('abyss_run')
local Combat = require('abyss_combat')
local Actors = require('abyss_actor')
local Discard = require('abyss_discard')
local Snapshot = require('abyss_snapshot')
local Random = require('abyss_sts_random')
local Data = require('abyss_data')

local passed, failed = 0, 0
local function test(name, fn)
    local ok, why = pcall(fn)
    if ok then
        passed = passed + 1
        print('PASS tactical_badge_confirm ' .. name)
    else
        failed = failed + 1
        print('FAIL tactical_badge_confirm ' .. name .. ': ' .. tostring(why))
    end
end

local function captureEdges(root)
    local graph = {}
    local function visit(value)
        if type(value) ~= 'table' or graph[value] then return end
        local edges = {}
        graph[value] = edges
        for k, v in next, value do
            edges[k] = v
            visit(k)
            visit(v)
        end
    end
    visit(root)
    return graph
end

local function verifyEdges(graph)
    for object, edges in next, graph do
        for k, expected in next, edges do
            assert(rawequal(rawget(object, k), expected), 'changed edge: ' .. tostring(k))
        end
        for k in next, object do
            assert(rawget(edges, k) ~= nil, 'new edge: ' .. tostring(k))
        end
    end
end

local function hasUid(pile, uid)
    for _, card in ipairs(pile) do
        if card.uid == uid then return true end
    end
    return false
end

local function hasEvent(state, kind, predicate)
    for _, entry in ipairs(state.events or {}) do
        if entry.kind == kind and (not predicate or predicate(entry)) then return true end
    end
    return false
end

local function startBattle(character, extraCards)
    local options = character == 'ironclad' and nil or {character = character, experimental = true}
    local run = Run.new(Data, 42, options)
    assert(Run.obtainRelic(run, 'Tactical Badge'))
    if extraCards then
        run.deck = {}
        for i, cardId in ipairs(extraCards) do
            run.deck[i] = {uid = i, cardId = cardId, upgraded = false}
        end
        run.nextDeckUid = #extraCards + 1
    end
    assert(Run.startCombat(run, 'raven_adept_solo'))
    local state = run.combat
    local pending = assert(state.pendingChoice, 'missing Tactical Badge pendingChoice')
    assert(pending.op == 'rareTacticalBadge' and pending.multiple and pending.allowEmpty)
    return run, state, pending
end

test('chooseCard toggles cards and confirms uid==0 in native combat', function()
    local run, state, p = startBattle('ironclad')
    local openingSize = #state.hand
    local cardA, cardB = state.hand[1], state.hand[2]

    assert(Run.chooseCard(run, p.token, cardA.uid))
    assert(state.pendingChoice == p and #p.selected == 1 and p.selected[1] == cardA.uid)

    assert(Run.chooseCard(run, p.token, cardB.uid))
    assert(state.pendingChoice == p and #p.selected == 2 and p.selected[2] == cardB.uid)

    assert(Run.chooseCard(run, p.token, cardA.uid))
    assert(state.pendingChoice == p and #p.selected == 1 and p.selected[1] == cardB.uid)

    local confirmToken = p.token
    assert(Run.chooseCard(run, confirmToken, 0))
    assert(state.pendingChoice == nil)
    assert(#state.hand == openingSize)
    assert(hasUid(state.hand, cardA.uid), 'unselected cardA must remain in hand')
    assert(not hasUid(state.hand, cardB.uid), 'selected cardB must leave hand')
    assert(hasUid(state.discard, cardB.uid), 'selected cardB must move to discard')
    assert(hasEvent(state, 'manual_discard', function(e) return e.detail and e.detail.uid == cardB.uid end))

    local saved = captureEdges(run)
    local ok, why = Run.chooseCard(run, confirmToken, 0)
    assert(not ok and why == 'stale_card_choice')
    verifyEdges(saved)
end)

test('chooseCard confirms empty selection uid==0 in native combat without touching piles', function()
    local run, state, p = startBattle('ironclad')
    local handBefore = {}
    for i, c in ipairs(state.hand) do handBefore[i] = c.uid end
    local drawBefore = #state.draw

    assert(Run.chooseCard(run, p.token, 0))
    assert(state.pendingChoice == nil)
    assert(#state.discard == 0 and #state.draw == drawBefore and #state.hand == #handBefore)
    for i, uid in ipairs(handBefore) do assert(state.hand[i].uid == uid) end
    assert(Combat.canPlay(state, state.hand[1].uid, 1) or state.phase == 'player')
end)

test('chooseCard confirms empty selection uid==0 under actionQueue and finishes opening turn', function()
    local run, state, p = startBattle('silent')
    assert(state.actionQueue ~= nil and state.startTurnPending == true)

    assert(Run.chooseCard(run, p.token, 0))
    assert(state.pendingChoice == nil)
    assert(state.actionQueue == nil and state.startTurnPending == nil)
    assert(hasEvent(state, 'player_turn', function(e) return e.detail == 1 end))
    assert(Run.play(run, state.hand[1].uid, 1))
end)

test('chooseCard confirms Tactician discard uid==0 under actionQueue with manual discard trigger', function()
    local run, state, p = startBattle('silent', {
        'tactician', 'tactician', 'tactician', 'tactician', 'tactician',
        'strike', 'defend', 'defend',
    })
    assert(state.actionQueue ~= nil and state.startTurnPending == true)
    local energyBefore = state.energy
    local openingSize = #state.hand
    local drawBefore = #state.draw
    local chosen
    for _, card in ipairs(state.hand) do
        if card.cardId == 'tactician' then chosen = card; break end
    end
    assert(chosen, 'expected tactician in opening hand')

    assert(Run.chooseCard(run, p.token, chosen.uid))
    assert(Run.chooseCard(run, p.token, 0))
    assert(state.pendingChoice == nil and state.actionQueue == nil and state.startTurnPending == nil)
    assert(hasUid(state.discard, chosen.uid) and not hasUid(state.hand, chosen.uid))
    -- 1 discarded + 1 drawn by Tactical Badge + 2 drawn by Silent's Ring of the Snake.
    assert(#state.hand == openingSize + 2 and #state.draw == drawBefore - 3)
    assert(state.energy == energyBefore + 1, 'Tactician manual discard trigger must grant +1 energy')
end)

test('invalid tokens and invalid UIDs reject atomically without mutating state', function()
    local run, state, p = startBattle('ironclad')
    local card = state.hand[1]
    assert(Run.chooseCard(run, p.token, card.uid))
    local graph = captureEdges(run)
    local counter = Random.snapshot(state.cardRandomRng).counter

    local ok, why = Run.chooseCard(run, p.token + 99, 0)
    assert(not ok and why == 'stale_choice')
    verifyEdges(graph)

    ok, why = Run.chooseCard(run, p.token + 99, card.uid)
    assert(not ok and why == 'stale_card_choice')
    verifyEdges(graph)

    for _, badUid in ipairs({-1, 999999}) do
        ok, why = Run.chooseCard(run, p.token, badUid)
        assert(not ok and why == 'invalid_card_choice')
        verifyEdges(graph)
    end
    assert(Random.snapshot(state.cardRandomRng).counter == counter)

    -- A selected card that left hand before confirm must reject with stale_choice.
    table.remove(state.hand, 1)
    local staleGraph = captureEdges(run)
    ok, why = Run.chooseCard(run, p.token, 0)
    assert(not ok and why == 'stale_choice')
    verifyEdges(staleGraph)
end)

test('chooseDiscard preserves direct multi-discard, empty confirm, and validation contracts', function()
    local run, state, p = startBattle('silent')
    assert(state.actionQueue ~= nil)
    local u1, u2 = state.hand[1].uid, state.hand[2].uid
    local openingSize = #state.hand
    local drawBefore = #state.draw

    local ok, why = Combat.chooseDiscard(state, {u1, u1}, p.token)
    assert(not ok and why == 'invalid_choice' and state.pendingChoice == p)

    ok, why = Combat.chooseDiscard(state, {u1}, p.token + 1)
    assert(not ok and why == 'stale_choice' and state.pendingChoice == p)

    assert(Run.chooseDiscard(run, {u1, u2}, p.token, run.combatGeneration))
    assert(state.pendingChoice == nil and state.actionQueue == nil and state.startTurnPending == nil)
    -- 2 discarded + 2 drawn by Tactical Badge + 2 drawn by Silent's Ring of the Snake.
    assert(#state.hand == openingSize + 2 and #state.draw == drawBefore - 4)
    assert(hasUid(state.discard, u1) and hasUid(state.discard, u2))
    assert(not Run.chooseDiscard(run, {}, p.token, run.combatGeneration))
end)

test('uid==0 confirm shares one Run snapshot and rolls back cleanly on discard or flushCurlUp fault', function()
    for _, standalone in ipairs({true, false}) do
        for _, fault in ipairs({'discard', 'flush'}) do
            local run, state, p = startBattle('ironclad')
            local choose = standalone and Combat.chooseCard or Run.chooseCard
            local root = standalone and state or run
            local target = state.hand[1]

            local captures, origCapture = {}, Snapshot.capture
            Snapshot.capture = function(capturedRoot, capturedTarget)
                local restore, owner = origCapture(capturedRoot, capturedTarget)
                captures[#captures + 1] = {root = capturedRoot, owner = owner}
                return restore, owner
            end
            local calledToggle, okToggle = pcall(choose, root, p.token, target.uid)
            Snapshot.capture = origCapture
            assert(calledToggle and okToggle)
            assert(#captures == 1 and captures[1].root == root)

            local graph = captureEdges(root)
            local marker = {}
            local origDiscard, origFlush = Discard.discardSpecific, Actors.flushCurlUp
            if fault == 'discard' then
                Discard.discardSpecific = function(s, uid, inc, combat)
                    origDiscard(s, uid, inc, combat)
                    s.failureMarker = true
                    error(marker, 0)
                end
            else
                Actors.flushCurlUp = function(s)
                    origFlush(s)
                    if s.pendingChoice == nil then
                        s.failureMarker = true
                        error(marker, 0)
                    end
                end
            end

            local called, err = pcall(choose, root, p.token, 0)
            Discard.discardSpecific, Actors.flushCurlUp = origDiscard, origFlush
            assert(not called and err == marker, 'must preserve exact ' .. fault .. ' error')
            verifyEdges(graph)

            assert(choose(root, p.token, 0))
            assert(state.pendingChoice == nil and hasUid(state.discard, target.uid))
        end
    end
end)

assert(failed == 0, tostring(failed) .. ' tactical_badge_confirm failures')
print('TACTICAL_BADGE_CONFIRM_PASS ' .. passed)
