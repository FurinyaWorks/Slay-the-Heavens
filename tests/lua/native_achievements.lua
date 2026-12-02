local Events = require('abyss_events')
local Run = require('abyss_run')
local Nodes = require('abyss_nodes')
local Random = require('abyss_sts_random')
local Actors = require('abyss_actor')
local Data = require('abyss_data')
local name = 'abyss_achievements'
local count = 0
local failures = {}

local function test(label, fn)
    package.loaded[name] = nil
    local ok, failure = pcall(fn, require(name))
    if not ok then failures[#failures+1] = label..': '..failure; return end
    count = count + 1
    print('ok - '..label)
end

local function expect(calls, ...)
    assert(table.concat(calls, ',') == table.concat({...}, ','), 'unexpected awards: '..table.concat(calls, ','))
end

local function host(achievements, run, native, prior)
    local calls = {}
    local function record(serial) calls[#calls+1] = serial end
    local bridge = {awardAchievement=record}
    if native then
        bridge = {
            queryIfAchievementIsCompleted=function(serial) return prior and prior[serial] == true end,
            setAchievementProgressTally=function(serial, tally) assert(tally==1); record(serial) end,
        }
    end
    achievements.attach(run, bridge)
    return calls, bridge
end

local function runFor(class)
    return {character=class, seedSource='clock', act=1, encounterTier='boss',
        data={achievements=Data.achievements,cards={cards={{id='basic',rarity='basic'},{id='rare',rarity='rare'}}}}}
end

local function battle()
    return {player={id='player',hp=40,block=0,statuses={}},enemies={},turn=1,energy=3,
        hand={{},{},{},{}},draw={},discard={},exhaust={},events={},scoreStats={},
        orbs={slots=3,focus=0,balls={}}, cardRandomRng=Random.fromSeed('42')}
end

local function observe(achievements, state, kind, detail)
    achievements.observe(state, {frame=Events.frame(state),kind=kind,detail=detail or {}})
end

local function recordMilestones(achievements, state)
    state.player.block, state.player.statuses.strength, state.orbs.focus, state.energy = 999, 50, 25, 9
    state.hand[4] = nil
    for _=1,9 do observe(achievements,state,'orb_channel',{orb='plasma'}) end
end

local function won(class)
    local run = runFor(class)
    run.act,run.floor,run.phase,run.nodeFlow = 3,51,'victory',{result='normal_victory'}
    run.deck,run.relics,run.elapsedSeconds,run.ascension = {{cardId='basic'}},{'starter'},1199,14
    return run
end

test('catalog contains the exact 19 serials, scopes and class filters', function()
    local ids = {'first_victory_ironclad','first_victory_defect','dual_class_master','boss_act1_slayer',
        'perfect_boss','turn1_boss','barricaded','juggernaut_str','focused','neon','plasma_energy','purity',
        'minimalist','common_sense','one_relic','speed_climber','ascend_0','ascend_10','ascend_14'}
    local filters = {[1]='ironclad',[2]='defect',[9]='defect',[10]='defect'}
    assert(#Data.achievements==19)
    for index, entry in ipairs(Data.achievements) do
        local scope = index==3 and 'meta' or index>=4 and index<=12 and 'combat' or 'run_victory'
        assert(entry.id==ids[index] and entry.serial==100+index and entry.scope==scope)
        assert(entry.classFilter==filters[index] and #entry.name>0 and #entry.description>0)
    end
end)

test('every combat achievement survives cleared frames and deduplicates', function(achievements)
    local run, state = runFor('defect'), battle()
    local calls = host(achievements,run)
    recordMilestones(achievements,state)
    state.events, state.player.block, state.orbs.focus, state.energy = {}, 0, 0, 0
    achievements.finishCombat(run,state,'victory')
    achievements.finishCombat(run,state,'victory')
    expect(calls,104,105,106,107,108,109,110,111,112)
    local expected = Random.fromSeed('42')
    assert(state.cardRandomRng.counter==expected.counter)
    assert(Random.randomInt(state.cardRandomRng,999)==Random.randomInt(expected,999))
end)

test('combat thresholds, turn reset, HP loss and boss qualification', function(achievements)
    local run, state = runFor('defect'), battle()
    run.act = 2
    local calls = host(achievements,run)
    state.player.block,state.player.statuses.strength,state.orbs.focus,state.energy = 998,49,24,8
    for _=1,8 do observe(achievements,state,'orb_channel',{orb='plasma'}) end
    state.turn = 2
    observe(achievements,state,'orb_channel',{orb='plasma'})
    observe(achievements,state,'hp_loss',{target='player',amount=1})
    achievements.finishCombat(run,state,'victory')
    expect(calls)
    state.turn = 1
    achievements.finishCombat(run,state,'defeat')
    expect(calls)
    run.character='ironclad'
    recordMilestones(achievements,state)
    achievements.finishCombat(run,state,'defeat')
    expect(calls,107,108,111,112)
end)

test('Purity counts an ordinary card until it returns to a pile', function(achievements)
    local run, state = runFor('ironclad'), battle()
    local calls = host(achievements,run)
    state.catalog = {cards={strike={type='attack'}}}
    state.hand[4] = {uid=4,cardId='strike'}
    state.cardInUse = table.remove(state.hand)
    observe(achievements,state,'play')
    state.discard[1], state.cardInUse = state.cardInUse, nil
    observe(achievements,state,'action_end')
    achievements.finishCombat(run,state,'defeat')
    expect(calls)
    state.exhaust[1] = table.remove(state.discard)
    observe(achievements,state,'exhaust')
    achievements.finishCombat(run,state,'defeat')
    expect(calls,112)
end)

test('Purity excludes an in-flight Power that leaves the active piles', function(achievements)
    local run, state = runFor('ironclad'), battle()
    local calls = host(achievements,run)
    state.catalog = {cards={inflame={type='power'}}}
    state.hand[4] = {uid=4,cardId='inflame'}
    state.cardInUse = table.remove(state.hand)
    observe(achievements,state,'play')
    achievements.finishCombat(run,state,'defeat')
    expect(calls,112)
end)

test('every victory and meta trigger, native setter, persistent query and dedupe', function(achievements)
    local first, second = won('ironclad'), won('defect')
    local calls, bridge = host(achievements,first,true)
    achievements.finishActThree(first)
    achievements.finishActThree(first)
    expect(calls,101,113,114,115,116,117,118,119)
    achievements.attach(second,bridge)
    achievements.finishActThree(second)
    expect(calls,101,113,114,115,116,117,118,119,102,103)
    package.loaded[name] = nil
    local fresh = require(name)
    local persisted = host(fresh,second,true,{[101]=true,[102]=true,[113]=true,[114]=true,
        [115]=true,[116]=true,[117]=true,[118]=true,[119]=true})
    fresh.finishActThree(second)
    expect(persisted,103)
end)

test('victory boundaries and Ascension thresholds', function(achievements)
    local run=won('ironclad')
    local calls=host(achievements,run)
    run.deck={{cardId='rare'},{},{},{},{},{}}
    run.relics={'a','b'}
    run.elapsedSeconds=1200
    run.nodeFlow.result='ending_door'
    achievements.finishActThree(run)
    expect(calls)
    run.nodeFlow.result='normal_victory'
    run.ascension=15
    achievements.finishActThree(run)
    expect(calls,101)
    run.ascension=1
    achievements.finishActThree(run)
    expect(calls,101,117)
    run.ascension=10
    achievements.finishActThree(run)
    expect(calls,101,117,118)
    run.ascension=14
    achievements.finishActThree(run)
    expect(calls,101,117,118,119)
end)

test('custom seeds, unsupported classes and Act 4 cannot query or award', function(achievements)
    local state=battle()
    recordMilestones(achievements,state)
    local run=won('defect')
    achievements.attach(run,{
        awardAchievement=function() error('unexpected award') end,
        queryIfAchievementIsCompleted=function() count=-100; return true end,
    })
    run.seedSource='player'
    achievements.finishCombat(run,state,'victory')
    achievements.finishActThree(run)
    run.seedSource='clock'
    local calls=host(achievements,run)
    for _,class in ipairs({'silent','watcher'}) do
        run.character=class
        achievements.finishCombat(run,state,'victory')
        achievements.finishActThree(run)
    end
    run.character,run.act='defect',4
    achievements.finishCombat(run,state,'victory')
    achievements.finishActThree(run)
    expect(calls)
    run.act=3
    achievements.finishActThree(run)
    expect(calls,102,113,114,115,116,117,118,119)
end)

test('offline and other hosts cannot suppress native wins or grant native mastery', function(achievements)
    local offline = won('ironclad')
    achievements.finishActThree(offline)
    local offlineCalls, bridge = host(achievements,offline)
    achievements.finishActThree(offline)
    achievements.finishActThree(offline)
    expect(offlineCalls,101,113,114,115,116,117,118,119)
    local first, second = won('ironclad'), won('defect')
    local firstCalls = host(achievements,first,true)
    local secondCalls = host(achievements,second,true)
    achievements.finishActThree(first)
    achievements.finishActThree(second)
    expect(firstCalls,101,113,114,115,116,117,118,119)
    expect(secondCalls,102,113,114,115,116,117,118,119)
    local nativeCalls = {}
    bridge.setAchievementProgressTally = function(serial) nativeCalls[#nativeCalls+1] = serial end
    achievements.finishActThree(offline)
    expect(nativeCalls,101,113,114,115,116,117,118,119)
    expect(offlineCalls,101,113,114,115,116,117,118,119)
end)

test('native mastery waits for a successful retry after dispatch throws or returns false', function(achievements)
    local run = won('ironclad')
    local calls, attempts = {}, 0
    achievements.attach(run,{
        queryIfAchievementIsCompleted=function(serial) return serial ~= 101 and serial ~= 103 end,
        setAchievementProgressTally=function(serial)
            calls[#calls+1] = serial
            if serial ~= 101 then return end
            attempts = attempts + 1
            if attempts == 1 then error('host unavailable') end
            if attempts == 2 then return false end
        end,
    })
    achievements.finishActThree(run)
    expect(calls,101)
    achievements.finishActThree(run)
    expect(calls,101,101)
    achievements.finishActThree(run)
    achievements.finishActThree(run)
    expect(calls,101,101,101,103)
end)

test('empty and partial catalogs preserve committed victory without granting mastery', function(achievements)
    local run = won('ironclad')
    local calls = host(achievements,run,true,{[102]=true})
    run.data.achievements = {}
    achievements.finishActThree(run)
    expect(calls)
    run.data.achievements[1] = Data.achievements[1]
    achievements.finishActThree(run)
    expect(calls,101)
    run.data.achievements[2] = Data.achievements[2]
    achievements.finishActThree(run)
    expect(calls,101)
    assert(run.phase == 'victory')
end)

test('live combat settlement and floor 51 entry publish only committed outcomes', function(achievements)
    local run=Run.new(Data,'42',{campaign=true,experimental=true})
    local calls=host(achievements,run)
    run.floor=16
    assert(Run.startRoomCombat(run,'boss'))
    local state=run.combat
    assert(not Run.finishCombat(run))
    expect(calls)
    Actors.loseHp(state,state.enemies[1],state.enemies[1].hp)
    assert(Run.finishCombat(run))
    expect(calls,104,105,106)
    assert(not Run.finishCombat(run))
    run.act,run.floor,run.phase,run.elapsedSeconds=3,50,'map',10
    local map={floor=50,act=3,seed=run.runSeed,runSeed=run.runSeed,currentNodeId='boss',path={'boss'},nodes={
        {id='boss',floor=50,nextIds={'ending'}},
        {id='ending',floor=51,type='event',roomKind='ending'},
    }}
    run.nodeFlow={id='boss',floor=50,mapSeed=map.seed,type='boss',result='boss_victory',complete=true}
    assert(Nodes.enter(run,map,'ending'))
    expect(calls,104,105,106,101,114,115,116)
end)

test('lethal potion settlement honors explicit-seed provenance', function(achievements)
    local calls = {}
    local platform={awardAchievement=function(serial) calls[#calls+1]=serial end}
    for _,explicit in ipairs({true,false}) do
        local run=Run.new(Data,'42',{campaign=true,experimental=true})
        achievements.attach(run,platform,explicit)
        assert(run.seedSource==(explicit and 'player' or 'clock'))
        run.floor=16
        assert(Run.startRoomCombat(run,'boss'))
        run.combat.enemies[1].hp=5
        assert(Run.obtainPotion(run,'fire_potion'))
        assert(Run.usePotion(run,1,1))
        assert(run.phase=='reward' and run.potions[1]==nil)
        if explicit then expect(calls) else expect(calls,104,105,106) end
    end
end)

assert(#failures == 0, table.concat(failures, '\n'))
print('LUA_NATIVE_ACHIEVEMENTS_PASS '..count)
