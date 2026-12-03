-- Comprehensive STS1 SecretPortal (Act 3) integration & security test suite.
local Run = require('abyss_run')
local Map = require('abyss_map')
local Nodes = require('abyss_nodes')
local Pool = require('abyss_event_pool')
local Unknown = require('abyss_unknown')
local Random = require('abyss_sts_random')
local Encounters = require('abyss_encounter_queue')
local RareRelics = require('abyss_rare_relics')
local Codec = require('abyss_run_codec')
local Wire = require('abyss_save_wire')
local EmeraldRewards = require('abyss_emerald_rewards')
local Combat = require('abyss_combat')
local Data = require('abyss_data')

local passed = 0
local function eq(a, b, msg)
    assert(a == b, (msg and (msg .. ': ') or '') .. tostring(a) .. ' ~= ' .. tostring(b))
end
local function test(name, fn)
    fn()
    passed = passed + 1
    print('PASS secret_portal ' .. passed .. ' - ' .. name)
end

local function contains(list, value)
    for _, item in ipairs(list) do
        if item == value then return true end
    end
    return false
end

local function setupAct3(seed, opts)
    opts = opts or {}
    local run = Run.new(Data, seed or '42', {
        experimental = true,
        campaign = true,
        campaignProfile = opts.profile or 'full-source',
        character = opts.character or 'ironclad',
    })
    run.act = 3
    run.floor = 34
    run.elapsedSeconds = opts.elapsedSeconds or 900
    if opts.endingUnlocked then
        run.endingUnlocked = true
        run.keys = { ruby = true, emerald = true, sapphire = true }
    end
    local queue = Encounters.new(run.runSeed, 3)
    run.bossInitialization, run.encounters = Encounters.initializeBoss(queue, run.bossHistory)
    run.unknown.pools = Pool.new('full', false, 3)
    run.mapBirthAct, run.mapBirthContext = nil, nil
    local birthCtx = assert(EmeraldRewards.freezeMapContext(run))
    local map = Map.generate(Data, run.runSeed, 3, birthCtx)
    return run, map
end

local function findPathToEvent(map, minFloor)
    local function dfs(currentMap)
        for _, node in ipairs(Map.available(currentMap)) do
            if node.type == 'event' and node.floor >= minFloor and node.floor < 49 then
                return currentMap.path, node
            end
        end
        for _, node in ipairs(Map.available(currentMap)) do
            if node.floor < 48 then
                local nextMap = Combat.copy(currentMap)
                assert(Map.choose(nextMap, node.id))
                local path, found = dfs(nextMap)
                if found then return path, found end
            end
        end
    end
    return dfs(Combat.copy(map))
end

local function walkToRealEvent(run, map)
    local prefixPath, eventNode = findPathToEvent(map, 36)
    assert(eventNode, 'expected real Act 3 event room on map')
    for _, nodeId in ipairs(prefixPath) do
        assert(Map.choose(map, nodeId))
    end
    local lastId = map.currentNodeId
    local lastNode
    for _, n in ipairs(map.nodes) do
        if n.id == lastId then lastNode = n; break end
    end
    run.floor = map.floor
    run.phase = 'map'
    run.nodeFlow = {
        id = lastNode.id, floor = lastNode.floor, type = lastNode.type, complete = true, result = 'victory',
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
    return eventNode
end

local function findPortalCounter(seed, run, dest)
    for counter = 0, 511 do
        local rng = Random.atCounter(seed, counter)
        local chances = Combat.copy(run.unknown.chances)
        if Unknown.advancePc(chances, Random.randomFloat(rng), { previousRoom = run.nodeFlow and run.nodeFlow.type }) == 'event' then
            local sel = Random.atCounter(seed, counter + 1)
            local drawn = Pool.draw(Combat.copy(run.unknown.pools), {
                act = 3, floor = dest.floor, row = dest.floor - 35, mapRows = 15,
                gold = run.gold, hp = run.hp, maxHp = run.maxHp,
                hasGoldenIdol = false, relicCount = #run.relics, elapsedSeconds = 800, cursed = false,
            }, sel)
            if drawn == 'SecretPortal' then return counter end
        end
    end
    error('expected deterministic counter drawing SecretPortal')
end

local function enterSecretPortalNaturally(run, map)
    local dest = walkToRealEvent(run, map)
    local counter = findPortalCounter(run.eventSeed, run, dest)
    run.eventRng = Random.atCounter(run.eventSeed, counter)
    local ok, why = Nodes.enter(run, map, dest.id)
    assert(ok, tostring(why))
    eq(run.nodeFlow.event.originalId, 'SecretPortal')
    eq(run.nodeFlow.event.id, 'secret_portal')
    return dest
end

local function killBoss(run)
    for _ = 1, 20 do
        if run.phase ~= 'combat' then break end
        local anyAlive = false
        for _, enemy in ipairs(run.combat.enemies or {}) do
            if enemy.hp and enemy.hp > 0 then
                enemy.hp = 1
                enemy.block = 0
                anyAlive = true
            end
        end
        if anyAlive then
            local ok, slot = Run.obtainPotion(run, 'explosive_potion')
            assert(ok, tostring(slot))
            assert(Run.usePotion(run, slot))
        else
            assert(Run.endTurn(run))
        end
    end
    if run.phase == 'reward' then
        local rewards = run.rewards
        if rewards and rewards.goldClaimed == false then assert(Run.claimGoldReward(run)) end
        if rewards and rewards.potion and not rewards.potion.resolved then assert(Run.skipPotionReward(run)) end
        if rewards and rewards.cards and not rewards.cardResolved then assert(Run.claimCardReward(run, 0)) end
        assert(Run.leaveCombatRewards(run))
        run.pendingCombatRewards = nil
    end
    eq(run.phase, 'map', 'boss battle must return to map phase')
    eq(run.lastResult.outcome, 'victory', 'boss battle must end in victory')
end

test('eligibility requires Act 3 and elapsedSeconds >= 800, and natural draw respects boundary', function()
    eq(Pool.contentId.SecretPortal, 'secret_portal')
    assert(not Pool.isEligible('SecretPortal', { act = 1, elapsedSeconds = 1000 }))
    assert(not Pool.isEligible('SecretPortal', { act = 2, elapsedSeconds = 1000 }))
    assert(not Pool.isEligible('SecretPortal', { act = 3, elapsedSeconds = 799 }))
    assert(Pool.isEligible('SecretPortal', { act = 3, elapsedSeconds = 800 }))

    -- At 799s: SecretPortal must NOT be drawn and stays in once pool.
    local rShort, mShort = setupAct3('42', { elapsedSeconds = 799 })
    local destShort = walkToRealEvent(rShort, mShort)
    local foundCounter = findPortalCounter(rShort.eventSeed, rShort, destShort)
    rShort.eventRng = Random.atCounter(rShort.eventSeed, foundCounter)
    local okShort, whyShort = Nodes.enter(rShort, mShort, destShort.id)
    assert(okShort, tostring(whyShort))
    assert(rShort.nodeFlow.event.originalId ~= 'SecretPortal', 'must not draw SecretPortal at 799s')
    assert(contains(rShort.unknown.pools.once, 'SecretPortal'), 'SecretPortal must remain in once pool at 799s')

    -- At 800s: SecretPortal MUST be drawn naturally on real Act 3 ? room and removed from once pool.
    local rOk, mOk = setupAct3('42', { elapsedSeconds = 800 })
    local destOk = walkToRealEvent(rOk, mOk)
    rOk.eventRng = Random.atCounter(rOk.eventSeed, foundCounter)
    local okDraw, whyDraw = Nodes.enter(rOk, mOk, destOk.id)
    assert(okDraw, tostring(whyDraw))
    eq(rOk.nodeFlow.event.originalId, 'SecretPortal')
    eq(rOk.nodeFlow.event.id, 'secret_portal')
    assert(not contains(rOk.unknown.pools.once, 'SecretPortal'), 'SecretPortal must be removed from once pool')
end)

test('leave route rejects malformed choices and returns to normal map navigation', function()
    local r, m = setupAct3('42')
    local dest = enterSecretPortalNaturally(r, m)
    eq(r.nodeFlow.event.stage, 'intro')

    local opts = Nodes.view(r, m).node.event.options
    eq(#opts, 2)
    eq(opts[1].choice, 'portal')
    eq(opts[1].enabled, true)
    eq(opts[2].choice, 'leave')
    eq(opts[2].enabled, true)

    -- Reject non-nil uid and out-of-stage choices without mutating state.
    local ok, why = Nodes.chooseEvent(r, 'portal', 1)
    eq(ok, false); eq(why, 'invalid_event_choice')
    ok, why = Nodes.chooseEvent(r, 'enter_boss')
    eq(ok, false); eq(why, 'invalid_event_choice')

    -- Reject non-Act 3 execution directly.
    local act2Run = Combat.copy(r, { [r.data] = r.data })
    act2Run.act = 2
    ok, why = Nodes.chooseEvent(act2Run, 'portal')
    eq(ok, false); eq(why, 'invalid_event_choice')

    -- Choose leave -> leave completes without arming portal.
    assert(Nodes.chooseEvent(r, 'leave'))
    eq(r.nodeFlow.event.stage, 'leave')
    local leaveOpts = Nodes.view(r, m).node.event.options
    eq(#leaveOpts, 1); eq(leaveOpts[1].choice, 'leave')
    assert(Nodes.chooseEvent(r, 'leave'))
    eq(r.phase, 'map')
    eq(r.secretPortal, nil)
    local nextNodes = Nodes.available(r, m)
    assert(#nextNodes >= 1)
    for _, node in ipairs(nextNodes) do
        eq(node.floor, dest.floor + 1, 'leave route must keep ordinary next-floor nodes')
    end
end)

test('taking portal exclusively unlocks f50_l4, preserves Winged Greaves charges, saves/restores, and clears Act 3', function()
    local r, m = setupAct3('42', { profile = 'release-three-act' })
    assert(Run.obtainRelic(r, 'winged_greaves'))
    eq(r.relicCounters.winged_greaves, 3)
    assert(RareRelics.canWingedTravel(r))

    enterSecretPortalNaturally(r, m)
    local expectedJumpStep = #m.path + 1

    -- Step 1: intro -> accept
    assert(Nodes.chooseEvent(r, 'portal'))
    eq(r.nodeFlow.event.stage, 'accept')
    local acceptOpts = Nodes.view(r, m).node.event.options
    eq(#acceptOpts, 1); eq(acceptOpts[1].choice, 'enter_boss')
    -- Cannot leave after accepting portal.
    local ok, why = Nodes.chooseEvent(r, 'leave')
    eq(ok, false); eq(why, 'invalid_event_choice')

    -- Step 2: accept -> enter_boss arms run.secretPortal and returns to map.
    local ok2, status = Nodes.chooseEvent(r, 'enter_boss')
    eq(ok2, true); eq(status, 'secret_portal')
    eq(r.phase, 'map')
    eq(r.secretPortal, 'armed')
    eq(r.nodeFlow.event.stage, 'portal')
    eq(r.nodeFlow.event.portalTaken, true)
    eq(r.nodeFlow.result, 'secret_portal')

    -- Exclusive boss availability even with Winged Greaves active.
    local avail = Nodes.available(r, m)
    eq(#avail, 1)
    eq(avail[1].id, 'f50_l4')
    eq(avail[1].type, 'boss')
    eq(avail[1].floor, 50)

    local view = Nodes.view(r, m)
    local availCount, bossAvail = 0, false
    for _, node in ipairs(view.map.nodes) do
        if node.available then
            availCount = availCount + 1
            if node.id == 'f50_l4' then bossAvail = true end
        end
    end
    eq(availCount, 1); eq(bossAvail, true)

    -- Cannot fall back to ordinary next-floor room.
    local ordinaryNext = Map.available(m)[1]
    assert(ordinaryNext and ordinaryNext.id ~= 'f50_l4')
    local badEnter, badReason = Nodes.enter(r, m, ordinaryNext.id)
    eq(badEnter, false); eq(badReason, 'node_unavailable')

    -- Capture & restore while armed (round-tripped through save wire).
    local armedPayload = assert(Codec.capture(r, m))
    assert(Codec.valid(armedPayload))
    eq(armedPayload.continuation.secretPortal, 'armed')
    eq(armedPayload.mapState.portalJump, nil)
    local armedDecoded = Wire.decode(Wire.encode(armedPayload))
    assert(Codec.valid(armedDecoded))
    local rArmed, mArmed = Codec.restore(Data, armedDecoded)
    eq(rArmed.secretPortal, 'armed')
    local armedAvail = Nodes.available(rArmed, mArmed)
    eq(#armedAvail, 1); eq(armedAvail[1].id, 'f50_l4')

    -- Enter Act 3 Boss via SecretPortal: consumes portal, NOT Winged Greaves.
    local bossOk, bossWhy = Nodes.enter(r, m, 'f50_l4')
    assert(bossOk, tostring(bossWhy))
    eq(r.phase, 'combat')
    eq(r.floor, 50)
    eq(m.floor, 50)
    eq(m.currentNodeId, 'f50_l4')
    eq(r.secretPortal, 'used')
    eq(m.portalJump, expectedJumpStep)
    eq(m.wingedJumps, nil)
    eq(r.relicCounters.winged_greaves, 3)

    -- Defeat Act 3 Boss and complete combat.
    killBoss(r)
    assert(Nodes.completeCombat(r, m))
    eq(r.phase, 'map')
    eq(r.nodeFlow.result, 'boss_victory')

    -- Nodes.restoreMap accepts legitimate portalJump when run.secretPortal == 'used'.
    local restoredMap, restoreErr = Nodes.restoreMap(r, m)
    assert(restoredMap, tostring(restoreErr))
    eq(restoredMap.portalJump, expectedJumpStep)
    eq(restoredMap.currentNodeId, 'f50_l4')

    -- Capture & restore after boss victory with used portalJump.
    local usedPayload = assert(Codec.capture(r, m))
    assert(Codec.valid(usedPayload))
    eq(usedPayload.continuation.secretPortal, 'used')
    eq(usedPayload.mapState.portalJump, expectedJumpStep)
    local usedDecoded = Wire.decode(Wire.encode(usedPayload))
    assert(Codec.valid(usedDecoded))
    local rUsed, mUsed = Codec.restore(Data, usedDecoded)
    eq(rUsed.secretPortal, 'used')
    eq(mUsed.portalJump, expectedJumpStep)
    eq(mUsed.currentNodeId, 'f50_l4')

    -- Enter terminal floor 51 -> normal Act 3 victory.
    local afterBoss = Nodes.available(r, m)
    eq(#afterBoss, 1); eq(afterBoss[1].id, 'f51_l4'); eq(afterBoss[1].roomKind, 'ending')
    local endOk, endWhy = Nodes.enter(r, m, 'f51_l4')
    assert(endOk, tostring(endWhy))
    eq(r.phase, 'victory')
    eq(r.nodeFlow.result, 'normal_victory')
end)

test('forged portalJump and secretPortal states are strictly rejected across Map, Nodes, and Codec', function()
    local r, m = setupAct3('42')
    enterSecretPortalNaturally(r, m)
    assert(Nodes.chooseEvent(r, 'portal'))
    assert(Nodes.chooseEvent(r, 'enter_boss'))
    assert(Nodes.enter(r, m, 'f50_l4'))
    killBoss(r)
    assert(Nodes.completeCombat(r, m))
    local jumpStep = m.portalJump

    -- 1. Nodes.restoreMap rejects portalJump if run.secretPortal is nil or still 'armed'.
    local rNoPortal = Combat.copy(r, { [r.data] = r.data })
    rNoPortal.secretPortal = nil
    local res, why = Nodes.restoreMap(rNoPortal, m)
    eq(res, nil); eq(why, 'secret_portal_required')

    local rStillArmed = Combat.copy(r, { [r.data] = r.data })
    rStillArmed.secretPortal = 'armed'
    res, why = Nodes.restoreMap(rStillArmed, m)
    eq(res, nil); eq(why, 'secret_portal_required')

    -- 2. Map.restore rejects invalid portalJump shapes/steps/collisions.
    local badStep1 = Combat.copy(m); badStep1.portalJump = 1
    res, why = Map.restore(Data, badStep1, r.mapBirthContext)
    eq(res, nil); eq(why, 'invalid_portal_path')

    local badOob = Combat.copy(m); badOob.portalJump = #m.path + 1
    res, why = Map.restore(Data, badOob, r.mapBirthContext)
    eq(res, nil); eq(why, 'invalid_portal_path')

    local badNonBoss = Combat.copy(m); badNonBoss.portalJump = 2
    res, why = Map.restore(Data, badNonBoss, r.mapBirthContext)
    eq(res, nil); eq(why, 'invalid_portal_path')

    local badCollide = Combat.copy(m); badCollide.wingedJumps = { jumpStep }
    res, why = Map.restore(Data, badCollide, r.mapBirthContext)
    eq(res, nil); eq(why, 'invalid_portal_path')

    local act2Map = Map.generate(Data, '42', 2)
    assert(Map.choose(act2Map, Map.available(act2Map)[1].id))
    assert(Map.choose(act2Map, Map.available(act2Map)[1].id))
    act2Map.portalJump = 2
    res, why = Map.restore(Data, act2Map)
    eq(res, nil); eq(why, 'invalid_portal_path')

    -- Forged portalJump on a normal connected camp->boss transition is rejected.
    local normalMap = Map.generate(Data, '42', 3, r.mapBirthContext)
    while normalMap.floor < 50 do
        assert(Map.choose(normalMap, Map.available(normalMap)[1].id))
    end
    normalMap.portalJump = #normalMap.path
    res, why = Map.restore(Data, normalMap, r.mapBirthContext)
    eq(res, nil); eq(why, 'invalid_snapshot')

    -- 3. Codec.valid and Codec.restore reject forged portalJump / secretPortal.
    local payload = assert(Codec.capture(r, m))

    local pNoFlag = Combat.copy(payload); pNoFlag.continuation.secretPortal = nil
    eq(Codec.valid(pNoFlag), false)
    assert(not pcall(Codec.restore, Data, pNoFlag))

    local pArmedWithJump = Combat.copy(payload); pArmedWithJump.continuation.secretPortal = 'armed'
    eq(Codec.valid(pArmedWithJump), false)
    assert(not pcall(Codec.restore, Data, pArmedWithJump))

    local pWrongAct = Combat.copy(payload); pWrongAct.act = 2
    eq(Codec.valid(pWrongAct), false)

    local pBadValue = Combat.copy(payload); pBadValue.continuation.secretPortal = 'hacked'
    eq(Codec.valid(pBadValue), false)
    assert(not pcall(Codec.restore, Data, pBadValue))

    local pWingCollide = Combat.copy(payload); pWingCollide.mapState.wingedJumps = { jumpStep }
    eq(Codec.valid(pWingCollide), false)
    assert(not pcall(Codec.restore, Data, pWingCollide))

    local pBadWingType = Combat.copy(payload); pBadWingType.mapState.wingedJumps = 'malformed'
    eq(Codec.valid(pBadWingType), false)

    -- 4. Map.choose with winged=true and portal=true outside Act 3 must record wingedJumps, never portalJump.
    local act2Wing = Map.generate(Data, '42', 2)
    assert(Map.choose(act2Wing, Map.available(act2Wing)[1].id))
    local connectedSet = {}
    for _, n in ipairs(Map.available(act2Wing)) do connectedSet[n.id] = true end
    local offPathNode
    for _, n in ipairs(Map.available(act2Wing, true, true)) do
        if not connectedSet[n.id] then offPathNode = n; break end
    end
    assert(offPathNode, 'expected off-path node in Act 2 winged travel')
    assert(Map.choose(act2Wing, offPathNode.id, true, true))
    eq(act2Wing.portalJump, nil)
    eq(act2Wing.wingedJumps and act2Wing.wingedJumps[1], 2)
end)

test('advancing from Act 3 to Act 4 via ending door clears run.secretPortal', function()
    local r, m = setupAct3('42', { profile = 'full-source', endingUnlocked = true })
    enterSecretPortalNaturally(r, m)
    assert(Nodes.chooseEvent(r, 'portal'))
    assert(Nodes.chooseEvent(r, 'enter_boss'))
    assert(Nodes.enter(r, m, 'f50_l4'))
    killBoss(r)
    assert(Nodes.completeCombat(r, m))
    assert(Nodes.enter(r, m, 'f51_l4'))
    eq(r.phase, 'act_transition')
    eq(r.pendingAct, 4)
    eq(r.secretPortal, 'used')

    assert(Nodes.advanceAct(r, m))
    eq(r.act, 4)
    eq(m.act, 4)
    eq(r.secretPortal, nil)
    eq(m.portalJump, nil)
end)

print('SECRET_PORTAL_EVENT_PASS ' .. passed)
