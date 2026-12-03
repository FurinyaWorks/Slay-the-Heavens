-- End-to-end verification for the release-three-act profile (Acts 1-3, ironclad + defect, Act 4 off)
-- and Act 3 chapter battle scene dispatch without math.min(2, act) clamping.
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run, Nodes, Map = require('abyss_run'), require('abyss_nodes'), require('abyss_map')
local Acts, Combat = require('abyss_acts'), require('abyss_combat')
local Encounters = require('abyss_encounter_queue')
local Select = require('abyss_character_select')
local Admission = require('abyss_run_admission')
local EventPool = require('abyss_event_pool')
local EndingHistory = require('abyss_ending_history')
local ChapterScene = require('abyss_chapter_battle_scene')
local View = require('abyss_game_ui_view')
local Catalog = require('abyss_run_card_catalog')
local Original = require('abyss_original_v4_profiles')
local Seed = require('abyss_run_seed')
local Data, Presentation = F.Data, F.Presentation

local count = 0
local function check(name, fn)
    fn()
    count = count + 1
    print('PASS release-three-act ' .. count .. ' ' .. name)
end

local function awaitReady(host, maxTicks)
    for _ = 1, maxTicks or 80 do
        if not host.starting and not (host.prologue and host.prologue:covering())
            and not (host.pageReveal and host.pageReveal:covered()) then
            assert(not host.disabled)
            return
        end
        host:update(0.05)
    end
    error('host did not become ready')
end

local function makeHost(seed, ineffaCharacter)
    local canvas = F.control({ children = F.Layout })
    local root = F.Viewport.apply(canvas, 1280, 720)
    local signals = {}
    local historyCalls = 0
    local function forbiddenHistory()
        historyCalls = historyCalls + 1
        error('release-three-act must not consult platform history')
    end
    local host = F.GameUI.new(root, Data, Presentation, 'click', {
        seed = seed or '42',
        prologue = false,
        campaign = true,
        campaignProfile = 'release-three-act',
        characterProfile = 'release-three-act',
        ineffaCharacter = ineffaCharacter ~= false,
        imageSource = 'static',
        color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
        readNeowHistory = forbiddenHistory,
        settle = function(victory)
            signals[#signals + 1] = victory and 'ABYSS_WIN' or 'ABYSS_LOSE'
            return true
        end,
    })
    root.ui = host
    return host, root, signals, function() return historyCalls end
end

local function finishNeowOpening(host, root)
    awaitReady(host)
    assert(host.mode == 'node' and host.run.nodeFlow and host.run.nodeFlow.event.id == 'neow')
    assert(host.run.neowHistorySource == 'fresh-start')
    assert(F.click(root, 'nodePanel', 'eventView/option1'))
    awaitReady(host)
    assert(F.click(root, 'nodePanel', 'eventView/option2'))
    awaitReady(host)
    assert(F.click(root, 'nodePanel', 'eventView/option1'))
    awaitReady(host)
    assert(host.mode == 'map' and host.map.floor == 0 and host.run.neowStatus == 'complete')
end

local function playOneRealTurn(run)
    local battle = assert(run.combat)
    local played = 0
    for _ = 1, 3 do
        local choice
        for _, card in ipairs(battle.hand) do
            if Combat.canPlay(battle, card.uid, 1) then
                choice = { uid = card.uid, target = 1 }
                break
            elseif Combat.canPlay(battle, card.uid) then
                choice = { uid = card.uid }
                break
            end
        end
        if not choice then break end
        assert(Run.play(run, choice.uid, choice.target))
        played = played + 1
        if run.phase ~= 'combat' then return played end
    end
    assert(played >= 1, 'expected at least one real card play')
    assert(Run.endTurn(run))
    return played
end

local function enterAndWinRoom(host, root, floor, doRealTurn)
    awaitReady(host)
    local nextNode = assert(Map.available(host.map)[1])
    assert(nextNode.floor == floor, 'expected floor ' .. floor .. ' got ' .. tostring(nextNode.floor))
    local ok, state = host.mapUI:choose(nextNode.id)
    assert(ok and (state == 'selection_pending' or host.map.currentNodeId == nextNode.id))
    awaitReady(host, host.run.act == 1 and nextNode.type == 'boss' and 140 or 80)
    assert(host.map.currentNodeId == nextNode.id and host.mode == 'battle' and host.run.phase == 'combat')
    if doRealTurn then playOneRealTurn(host.run) end
    if host.run.phase == 'combat' then
        for _, enemy in ipairs(host.run.combat.enemies) do enemy.hp = 0 end
        assert(Run.finishCombat(host.run))
    end
    host:refresh()
    awaitReady(host)
    assert(host.run.phase == 'reward' and host.run.rewards.cards)
    if nextNode.type ~= 'boss' then
        F.click(root, 'battlePanel', 'continue')
        awaitReady(host)
        assert(host.mode == 'map' and host.run.nodeFlow.complete)
    end
end

local function advanceToBoss(host, bossFloor)
    local map, run = host.map, host.run
    while Map.available(map)[1].floor < bossFloor do
        assert(Map.choose(map, Map.available(map)[1].id))
    end
    run.floor, run.phase = map.floor, 'map'
    run.nodeFlow = {
        id = map.currentNodeId, floor = map.floor, type = 'combat', complete = true, result = 'victory',
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
    host:refresh()
    awaitReady(host)
    enterAndWinRoom(host, host.root, bossFloor, true)
    F.click(host.root, 'battlePanel', 'continue')
    awaitReady(host)
end

local function clearBossChestToNextAct(host, bossFloor, nextAct)
    advanceToBoss(host, bossFloor)
    local run, map = host.run, host.map
    assert(host.mode == 'node' and run.floor == bossFloor + 1 and run.nodeFlow.roomKind == 'boss_treasure')
    assert(host.nodeUI:press('treasureView/chest'))
    host.nodeUI:update(2)
    awaitReady(host)
    assert(host.nodeUI:press('back'))
    assert(run.phase == 'act_transition' and run.pendingAct == nextAct)
    assert(host.nodeUI:press('confirm'))
    awaitReady(host)
    assert(host.run == run and host.map == map and run.act == nextAct and host.mode == 'map')
end

check('profile admission admits ironclad by default, adds defect only with ineffaCharacter=true, and rejects all other roles before RNG', function()
    local geo = Run.new(Data, '42', { experimental = true, campaign = true, campaignProfile = 'release-three-act', character = 'ironclad' })
    assert(Acts.isThreeAct(geo) and Acts.isBounded(geo) and not Acts.isCompetition(geo) and Acts.maxAct(geo) == 3)
    assert(geo.campaignProfile == 'release-three-act' and geo.maxHp == 80)

    -- Default OFF (ineffaCharacter=false): defect is isolated and rejected before RNG/seed/adapters
    assert(Admission.allows('release-three-act', 'ironclad'))
    assert(not Admission.allows('release-three-act', 'defect'))
    do
        local normalize, prepare, origPrepare = Seed.normalize, Catalog.prepareSelected, Original.prepare
        local calls = 0
        Seed.normalize = function(...) calls = calls + 1; return normalize(...) end
        Catalog.prepareSelected = function(...) calls = calls + 1; return prepare(...) end
        Original.prepare = function(...) calls = calls + 1; return origPrepare(...) end
        local ok, why = pcall(Run.new, Data, '42', {
            experimental = true, campaign = true, campaignProfile = 'release-three-act', character = 'defect',
        })
        Seed.normalize, Catalog.prepareSelected, Original.prepare = normalize, prepare, origPrepare
        assert(not ok and tostring(why):find('competition_character_unavailable', 1, true), 'default OFF must deny defect')
        assert(calls == 0, 'default OFF rejected defect must not invoke seed or adapters')
    end
    local selOff = Select.new(Data, Presentation, 'release-three-act')
    assert(selOff:select('traveler') and selOff.info.id == 'ironclad' and selOff:canConfirm())
    assert(not selOff:selectElement('defect'))
    assert(Select.allowed('release-three-act', 'ironclad') and not Select.allowed('release-three-act', 'defect'))

    -- Explicit ON (ineffaCharacter=true): admits both ironclad and defect, denies all other roles
    local defect = Run.new(Data, '42', {
        experimental = true, campaign = true, campaignProfile = 'release-three-act', character = 'defect', ineffaCharacter = true,
    })
    assert(Acts.isThreeAct(defect) and defect.character == 'defect' and defect.maxHp == 75)
    assert(defect.relics[1] == 'cracked_core')

    assert(Admission.allows('release-three-act', 'ironclad', { ineffaCharacter = true }))
    assert(Admission.allows('release-three-act', 'defect', { ineffaCharacter = true }))
    for _, denied in ipairs({ 'silent', 'watcher', 'hutao', 'arlecchino', 'furina', 'raiden', 'HT', 'AR', 'FR', 'RD', 'unknown' }) do
        assert(not Admission.allows('release-three-act', denied, { ineffaCharacter = true }), 'must deny ' .. denied)
        local normalize, prepare, origPrepare = Seed.normalize, Catalog.prepareSelected, Original.prepare
        local calls = 0
        Seed.normalize = function(...) calls = calls + 1; return normalize(...) end
        Catalog.prepareSelected = function(...) calls = calls + 1; return prepare(...) end
        Original.prepare = function(...) calls = calls + 1; return origPrepare(...) end
        local ok, why = pcall(Run.new, Data, '42', {
            experimental = true, campaign = true, campaignProfile = 'release-three-act', character = denied, ineffaCharacter = true,
        })
        Seed.normalize, Catalog.prepareSelected, Original.prepare = normalize, prepare, origPrepare
        assert(not ok and tostring(why):find('competition_character_unavailable', 1, true), 'denied ' .. denied)
        assert(calls == 0, 'rejected role must not invoke seed or adapters: ' .. denied)
    end

    -- Contradictory prepared identity must fail closed
    local preparedDefect = Catalog.prepareSelected(Data, 'defect')
    assert(not Admission.accepts(preparedDefect, { campaignProfile = 'release-three-act', character = 'defect' }))
    assert(not Admission.accepts(preparedDefect, { campaignProfile = 'release-three-act', character = 'ironclad', ineffaCharacter = true }))
    assert(Admission.accepts(preparedDefect, { campaignProfile = 'release-three-act', character = 'defect', ineffaCharacter = true }))
    assert(Admission.accepts(preparedDefect, { campaignProfile = 'release-three-act', ineffaCharacter = true }))

    -- CharacterSelect with ineffaCharacter=true exposes Traveler with ironclad + defect only
    local sel = Select.new(Data, Presentation, 'release-three-act', nil, { ineffaCharacter = true })
    assert(sel:allowsCharacter('traveler'))
    for _, v4 in ipairs({ 'hutao', 'arlecchino', 'furina', 'raiden' }) do
        assert(not sel:allowsCharacter(v4) and not sel:select(v4))
    end
    assert(sel:select('traveler') and sel.info.id == 'ironclad' and sel:canConfirm())
    assert(sel:selectElement('defect') and sel.info.id == 'defect' and sel:canConfirm())
    assert(not sel:selectElement('silent') and not sel:selectElement('watcher'))
    assert(Select.allowed('release-three-act', 'ironclad', { ineffaCharacter = true })
        and Select.allowed('release-three-act', 'defect', { ineffaCharacter = true }))
    assert(not Select.allowed('release-three-act', 'silent', { ineffaCharacter = true })
        and not Select.allowed('release-three-act', 'watcher', { ineffaCharacter = true }))
end)

check('end-to-end 3-act continuous adventure reaches 51/51 normal_victory for BOTH ironclad and defect', function()
    for _, role in ipairs({ 'ironclad', 'defect' }) do
        local host, root, signals, historyCalls = makeHost(role == 'ironclad' and '42' or '77')
        assert(host:start(role))
        awaitReady(host)
        assert(host.characterSelection.info.id == role)
        assert(host:confirmCharacter())
        finishNeowOpening(host, root)

        local run = host.run
        assert(run.campaignProfile == 'release-three-act' and run.act == 1)
        assert(run.endingHistory.readStatus ~= 'disabled')
        assert(run.endingUnlocked == false and not host.map.emeraldSelection and historyCalls() == 0)

        -- Act 1: floor 1 combat -> Act 1 Boss (16) -> Boss Treasure (17) -> Act 2
        enterAndWinRoom(host, root, 1, true)
        if role == 'defect' then
            assert(run.character == 'defect' and run.relics[1] == 'cracked_core')
        end
        clearBossChestToNextAct(host, 16, 2)

        -- Act 2: floor 18 combat -> Act 2 Boss (33) -> Boss Treasure (34) -> Act 3 (NOT two_act_complete!)
        enterAndWinRoom(host, root, 18, true)
        clearBossChestToNextAct(host, 33, 3)

        -- Act 3: floor 35 combat -> Act 3 Boss (50) -> NO boss treasure -> floor 51 ending -> normal_victory
        enterAndWinRoom(host, root, 35, true)
        advanceToBoss(host, 50)
        assert(host.mode == 'map' and run.act == 3 and run.floor == 50)
        local endingNode = assert(Map.available(host.map)[1])
        assert(endingNode.floor == 51 and endingNode.roomKind == 'ending')
        assert(host.mapUI:choose(endingNode.id))
        awaitReady(host)

        assert(run.floor == 51 and host.map.floor == 51 and run.act == 3 and host.map.act == 3)
        assert(run.phase == 'victory' and host.mode == 'victory')
        assert(run.nodeFlow.result == 'normal_victory' and not run.pendingAct)
        assert(F.statValue(root, 'floor') == '51 / 51', role .. ' victory floor must be 51 / 51')
        assert(root:GetChild('menuPanel'):GetChild('title').text == '三幕冒险完成')
        local expectedSubtitle = role == 'defect' and '伊涅芙 · 三幕冒险已完成。本局挑战到此结束。' or '三幕冒险已完成。本局挑战到此结束。'
        assert(F.resultText(root, 'subtitle') == expectedSubtitle)
        assert(not host:advanceAct(), role .. ' cannot advance to Act 4')
        assert(host:settle() and signals[#signals] == 'ABYSS_WIN')
        assert(not host:settle() and historyCalls() == 0)
    end
end)

check('release-three-act defeat displays / 51 denominator and keeps Act 4 locked even with injected keys', function()
    local host, root, _, historyCalls = makeHost('42')
    assert(host:start('defect'))
    awaitReady(host)
    assert(host:confirmCharacter())
    finishNeowOpening(host, root)

    -- Defeat on floor 1 reports 1 / 51
    local first = assert(Map.available(host.map)[1])
    assert(host.mapUI:choose(first.id))
    awaitReady(host)
    host.run.combat.player.hp = 0
    assert(Run.finishCombat(host.run))
    host:refresh()
    awaitReady(host)
    assert(host.mode == 'defeat' and F.statValue(root, 'floor') == '1 / 51')

    -- Injected endingUnlocked + all 3 keys still resolve floor 51 to normal_victory and block Act 4
    local run = Run.new(Data, '42', {
        experimental = true, campaign = true, campaignProfile = 'release-three-act', character = 'defect', ineffaCharacter = true,
    })
    local history = EndingHistory.begin(EndingHistory.new({
        read = function() return { version = 1, wins = { ironclad = true, silent = true, defect = true } } end,
    }), run, { seedSet = false, isDailyRun = false, isTrial = false })
    assert(history.unlocked == false and history.readStatus == 'loaded', 'release-three-act keeps Act 4 locked even with all 3 wins')
    run.act = 3
    run.encounters = Encounters.new(run.runSeed, 3)
    run.endingUnlocked = true
    run.keys = { ruby = true, emerald = true, sapphire = true }
    local map = Map.generate(run.data, run.runSeed, 3)
    while Map.available(map)[1].floor <= 50 do assert(Map.choose(map, Map.available(map)[1].id)) end
    run.floor, run.phase = 50, 'map'
    run.nodeFlow = {
        id = map.currentNodeId, floor = 50, type = 'boss', complete = true, result = 'boss_victory',
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
    assert(Nodes.enter(run, map, Map.available(map)[1].id))
    assert(run.floor == 51 and run.phase == 'victory' and run.pendingAct == nil)
    assert(run.nodeFlow.result == 'normal_victory', 'Act 4 door must stay locked under release-three-act')
    assert(not Nodes.advanceAct(run, map))

    -- Entering an Act 4 node directly under release-three-act rejects with ending_unavailable
    run.act, run.floor, run.phase, run.nodeFlow = 4, 52, 'map', nil
    local act4Map = Map.generate(run.data, run.runSeed, 4)
    local ok, reason = Nodes.enter(run, act4Map, Map.available(act4Map)[1].id)
    assert(not ok and reason == 'ending_unavailable', 'expected ending_unavailable got ' .. tostring(reason))
    assert(historyCalls() == 0)
end)

check('seed 28 enters the Act 3 event route at 800 seconds', function()
    local run = Run.new(Data, '28', { experimental = true, campaign = true, campaignProfile = 'release-three-act', character = 'ironclad' })
    run.act, run.elapsedSeconds = 3, 800
    run.encounters = Encounters.new(run.runSeed, 3)
    EventPool.nextAct(run.unknown.pools, 3)
    local map = Map.generate(run.data, run.runSeed, 3)
    assert(Map.choose(map, 'f35_l2'))
    run.floor = 35
    run.nodeFlow = {
        id = map.currentNodeId, floor = 35, type = 'combat', complete = true, result = 'victory',
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
    local counter = run.eventRng.counter
    assert(Nodes.enter(run, map, 'f36_l2'))
    assert(run.floor == 36 and map.currentNodeId == 'f36_l2' and run.eventRng.counter == counter + 1)
    local event = assert(run.nodeFlow.event)
    assert(event.id and EventPool.contentId[event.originalId] == event.id)
end)

check('the Act 4 transition and Shield and Spear combat enforce the release profile cap', function()
    for _, profile in ipairs({ 'release-three-act', 'full-source' }) do
        local run = Run.new(Data, '42', { experimental = true, campaign = true, campaignProfile = profile, character = 'ironclad' })
        run.act, run.floor, run.endingUnlocked = 3, 51, true
        run.keys = { ruby = true, emerald = true, sapphire = true }
        run.encounters = Encounters.new(run.runSeed, 3)
        run.phase, run.pendingAct = 'act_transition', 4
        local map = Map.generate(run.data, run.runSeed, 3)
        while map.floor < 51 do assert(Map.choose(map, Map.available(map)[1].id)) end
        run.nodeFlow = {
            id = map.currentNodeId, floor = 51, type = 'event', roomKind = 'ending', complete = true,
            result = 'ending_door', mapSeed = map.seed, mapSignature = map.sourceSignature,
        }
        local advanced, reason = Nodes.advanceAct(run, map)
        if profile == 'release-three-act' then
            assert(not advanced and reason == 'ending_unavailable', 'release transition admitted Act 4')
            assert(run.act == 3 and run.floor == 51 and map.act == 3 and map.floor == 51)
            run.act, run.phase = 4, 'map'
            run.bossInitialization, run.encounters = Encounters.initializeBoss(Encounters.new(run.runSeed, 4), {})
        else
            assert(advanced, reason)
            assert(run.act == 4 and map.act == 4 and run.phase == 'map')
        end

        run.floor = 54
        local queue, generation = run.encounters, run.roomGeneration
        local started, why = Run.startRoomCombat(run, 'elite')
        if profile == 'release-three-act' then
            assert(not started and why == 'ending_unavailable', 'release combat admitted Shield and Spear')
            assert(run.phase == 'map' and not run.combat and run.encounters == queue and run.roomGeneration == generation)
        else
            assert(started, why)
            assert(run.phase == 'combat' and run.encounterSource == 'Shield and Spear')
        end
    end
end)

check('Act 3 bosses, elites, and all 7 Act 3 events resolve cleanly under release-three-act for ironclad and defect', function()
    local act3Events = { 'Falling', 'MindBloom', 'The Moai Head', 'Mysterious Sphere', 'SensoryStone', 'Tomb of Lord Red Mask', 'Winding Halls' }
    for _, name in ipairs(act3Events) do
        assert(EventPool.contentId[name], 'missing Act 3 event contentId: ' .. name)
    end
    for _, role in ipairs({ 'ironclad', 'defect' }) do
        -- All 3 Act 3 bosses
        for _, seen in ipairs({ {}, { CROW = true }, { CROW = true, DONUT = true } }) do
            local run = Run.new(Data, '42', {
                experimental = true, campaign = true, campaignProfile = 'release-three-act',
                character = role, ineffaCharacter = role == 'defect',
            })
            run.act, run.floor, run.encounters = 3, 50, Encounters.new(run.runSeed, 3)
            run.bossInitialization, run.encounters = Encounters.initializeBoss(run.encounters, seen)
            assert(Run.startRoomCombat(run, 'boss'))
            assert(run.phase == 'combat' and #run.combat.enemies >= 1)
            if role == 'defect' then
                assert(run.combat.orbs and run.combat.orbs.slots == 3 and #run.combat.orbs.balls >= 1 and run.combat.orbs.balls[1].kind == 'lightning',
                    'Defect Cracked Core channels Lightning in Act 3 boss')
            end
        end
        -- All 3 Act 3 elites
        local seenElites = {}
        for seed = 1, 40 do
            local run = Run.new(Data, tostring(seed), {
                experimental = true, campaign = true, campaignProfile = 'release-three-act',
                character = role, ineffaCharacter = role == 'defect',
            })
            run.act, run.floor, run.encounters = 3, 40, Encounters.new(run.runSeed, 3)
            assert(Run.startRoomCombat(run, 'elite'))
            seenElites[run.encounterSource] = true
            if seenElites['Giant Head'] and seenElites['Nemesis'] and seenElites['Reptomancer'] then break end
        end
        assert(seenElites['Giant Head'] and seenElites['Nemesis'] and seenElites['Reptomancer'], role .. ' missing Act 3 elite')

        -- All 7 Act 3 events can be entered explicitly under release-three-act
        for _, originalName in ipairs(act3Events) do
            local eventId = EventPool.contentId[originalName]
            local run = Run.new(Data, '42', {
                experimental = true, campaign = true, campaignProfile = 'release-three-act',
                character = role, ineffaCharacter = role == 'defect',
            })
            run.act, run.floor = 3, 40
            run.encounters = Encounters.new(run.runSeed, 3)
            EventPool.nextAct(run.unknown.pools, 3)
            local map = Map.generate(run.data, run.runSeed, 3)
            local first = assert(Map.available(map)[1])
            local targetNode
            for _, n in ipairs(map.nodes) do
                if n.id == first.id then targetNode = n; break end
            end
            assert(targetNode)
            targetNode.type, targetNode.eventId, targetNode.originalEventId = 'event', eventId, originalName
            assert(Nodes.enter(run, map, first.id), role .. ' failed to enter Act 3 event ' .. originalName)
            assert(run.phase == 'node' and run.nodeFlow.event.id == eventId)
        end
    end
end)

check('abyss_game_ui_view passes act=3 cleanly without math.min(2, act) clamp and falls back safely to Act 2', function()
    local received = {}
    local origBind = ChapterScene.bind
    ChapterScene.bind = function(hostControl)
        if not hostControl then return nil end
        return function(key)
            received[#received + 1] = key
            return true
        end
    end
    local battlePanel = { GetChild = function(_, name) return name == 'chapterBattleScene' and {} or nil end }
    local fakeRoot = { GetChild = function(_, name) return name == 'battlePanel' and battlePanel or nil end }
    local owner = { mode = 'battle' }
    local sync = View.syncOfficialBattleScene(fakeRoot, owner, {})
    ChapterScene.bind = origBind

    sync({ floor = 1 })
    sync({ floor = 20 })
    sync({ floor = 33, encounterId = 'act2_collector' })
    sync({ floor = 35 })
    sync({ floor = 50, encounterId = 'act3_awakened_one' })
    assert(received[1] == 1, 'Act 1 scene key')
    assert(received[2] == 2, 'Act 2 scene key')
    assert(received[3] == 'act2_collector', 'Act 2 Collector throne key')
    assert(received[4] == 3, 'Act 3 normal floor must pass act=3 without clamping to 2')
    assert(received[5] == 3, 'Act 3 boss floor must pass act=3 without clamping to 2')

    -- Direct ChapterBattleScene.bind fallback and Act 3 loading checks
    local platform = {
        imageSource = 1,
        imageTypes = { basic = 1, stretch = 2 },
        imageFillRight = 3,
        color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
    }
    local function makeSlot(img)
        local c = { visible = true, imageId = img }
        function c:SetImage(_, id) self.imageId = id end
        function c:SetVisible(v) self.visible = v end
        function c:SetFillUnused() self.fill = nil end
        function c:SetFillHorizontal(_, a) self.fill = a end
        for _, m in ipairs({ 'SetPivot', 'SetLocalScale', 'SetLocalRotation', 'SetSizeDelta', 'SetAnchoredPosition' }) do
            c[m] = function() end
        end
        return c
    end
    local function row(img) return { img, 0, 0, 10, 10, .5, .5, 1, 1, 0, 0, 10, 20, 30, 255 } end

    -- Case A: legacy 3-row data (rows[1]=Act1, rows[2]=Act2, rows[3]=Collector) without Act 3 asset
    local slotA = makeSlot(100001)
    local hostA = {
        visible = true,
        SetVisible = function(self, v) self.visible = v end,
        GetChild = function(_, k)
            assert(k == 'paintBatch1')
            return { GetChild = function(_, s) assert(s == 'paintSlot1'); return slotA end }
        end,
    }
    local legacyData = { slotCount = 1, batchSize = 1, rows = { { row(100001) }, { row(100002) }, { row(100003) } } }
    local swapA = assert(ChapterScene.bind(hostA, platform, function() return legacyData end))
    assert(swapA(3), 'Act 3 without asset must succeed via safe fallback')
    assert(slotA.imageId == 100002, 'Act 3 fallback must use Act 2 (100002), NEVER Collector throne (100003)')
    assert(swapA('act2_collector') and slotA.imageId == 100003, 'Collector throne must still resolve to rows[3]')
    assert(swapA(3) and slotA.imageId == 100002, 'Returning to Act 3 falls back to Act 2 cleanly')

    -- Case B: data WITH dedicated Act 3 asset (rows.act3)
    local slotB = makeSlot(100001)
    local hostB = {
        visible = true,
        SetVisible = function(self, v) self.visible = v end,
        GetChild = function(_, k)
            assert(k == 'paintBatch1')
            return { GetChild = function(_, s) assert(s == 'paintSlot1'); return slotB end }
        end,
    }
    local act3Data = {
        slotCount = 1, batchSize = 1,
        rows = { [1] = { row(100001) }, [2] = { row(100002) }, [3] = { row(100003) }, act3 = { row(100004) } },
    }
    local swapB = assert(ChapterScene.bind(hostB, platform, function() return act3Data end))
    assert(swapB(3) and slotB.imageId == 100004, 'Act 3 with loaded asset must render Act 3 scene (100004)')
    assert(swapB('act2_collector') and slotB.imageId == 100003, 'Collector throne remains isolated')
    assert(swapB(3) and slotB.imageId == 100004, 'Re-selecting Act 3 renders Act 3 scene')
end)

print('RELEASE_THREE_ACT_PROFILE_PASS ' .. count)
