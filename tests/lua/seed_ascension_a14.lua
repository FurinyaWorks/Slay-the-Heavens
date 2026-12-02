local Data = require('abyss_data')
local Run = require('abyss_run')
local Acts = require('abyss_acts')
local Combat = require('abyss_combat')
local Map = require('abyss_map')
local Rooms = require('abyss_map_rooms')
local History = require('abyss_ending_history')
local Nodes = require('abyss_nodes')
local Gold = require('abyss_gold_rewards')
local Pool = require('abyss_card_pool')
local Random = require('abyss_sts_random')
local EncounterQueue = require('abyss_encounter_queue')
local function start(level, role, seedText)
    return Run.new(Data, '42', {experimental=true, campaign=true, character=role,
        ascension=level, playerSeed=seedText})
end

local function hp(level, role, current, maximum)
    local run = start(level, role)
    assert(run.hp == current and run.maxHp == maximum, role..' A'..level..' HP')
end
local function testStartingHp()
    hp(0, 'ironclad', 80, 80)
    hp(6, 'ironclad', 72, 80)
    hp(6, 'defect', 68, 75)
    hp(14, 'ironclad', 68, 75)
    hp(14, 'defect', 64, 71)
    assert(start(15, 'defect').ascension == Acts.MAX_ASCENSION)
end
testStartingHp()
local function testSeedSources()
    local a, b = start(0, 'ironclad', '  ab12  '), start(0, 'defect', 'AB12')
    assert(a.seedSource == 'player' and a.playerSeed == 'AB12' and a.runSeed == b.runSeed)
    assert(start(0, 'ironclad').seedSource == 'generated')
    assert(not pcall(start, 0, 'ironclad', 'A-B'))
end
testSeedSources()

local base, hard = start(0, 'ironclad'), start(14, 'ironclad')
local function testRunPenalties()
    assert(base.seed == hard.seed and base.runSeed == hard.runSeed)
    assert(#base.deck+1 == #hard.deck and hard.deck[#hard.deck].cardId=='ascenders_bane')
    local bane = Combat.new(hard.data,{enemies={'jaw_worm'},deck={hard.deck[#hard.deck]}})
    assert(bane.catalog.cards.ascenders_bane.ethereal and bane.catalog.cards.ascenders_bane.cost==-2)
    assert(Combat.endTurn(bane))
    assert(bane.exhaust[1] and bane.exhaust[1].cardId=='ascenders_bane')
    assert((base.potionSlots or base.data.rules.player.potionSlots)==3 and hard.potionSlots==2)
    assert(#start(9,'ironclad').deck==#base.deck)
    assert(not start(10,'ironclad').potionSlots)
end
testRunPenalties()

local function testEliteMaps()
    for act=1,3 do
        local function roomSource(ratio) return Rooms.generateWithEliteRatio(base.runSeed,act,ratio) end
        local ordinary, advanced = roomSource(1), roomSource(1.6)
        assert(advanced.quotas.elite == math.floor(ordinary.quotaCount*.128+.5))
        assert(advanced.quotas.elite > ordinary.quotas.elite)
        local first, second = Map.generate(base.data,base.runSeed,act), Map.generate(hard.data,hard.runSeed,act)
        assert(first.sourceSignature~=second.sourceSignature and Map.restore(hard.data,second))
        assert(not Map.restore(base.data,second))
    end
end
testEliteMaps()

-- Each row exercises the actor constructor at the exact damage/HP thresholds.
local enemies={
    {'jaw_worm',2,7,'jaw_worm_1',11,12,42,46},
    {'gremlin_nob',3,8,'gremlin_nob_3',14,16,85,90},
    {'guardian',4,9,'guardian_2',32,36,250,250},
    {'centurion',2,7,'slash',12,14,78,83},
    {'book_of_stabbing',3,8,'big_stab',21,24,168,172},
    {'champ',4,9,'heavy_slash',16,18,440,440},
    {'orb_walker',2,7,'laser',10,11,92,102},
    {'nemesis',3,8,'fire',6,7,200,200},
    {'reptomancer',3,8,'snake_strike',13,16,190,200},
    {'time_eater',4,9,'head_slam',26,32,480,480},
    {'donu',4,9,'beam',10,12,265,265},
    {'deca',4,9,'beam',10,12,265,265},
}
local function battle(level,id)
    local data={}; for key,value in pairs(base.data) do data[key]=value end
    data.rules=Combat.copy(data.rules)
    data.rules.ascension=level
    return assert(Combat.new(data,{enemies={id},deck={'defend'},hp=80,maxHp=80}))
end
local function value(enemy,id)
    for _,move in ipairs(enemy.intents) do if move.id==id then return move.effects[1].value end end
end
local function testEnemyThresholds()
    for _,entry in ipairs(enemies) do
        local id,damageLevel,hpLevel,move,old,new,min,max=table.unpack(entry)
        assert(value(battle(damageLevel-1,id).enemies[1],move)==old,id..' damage before threshold')
        local attack=battle(damageLevel,id).enemies[1]
        assert(value(attack,move)==new,id..' ascended damage')
        local enemy=battle(hpLevel,id).enemies[1]
        if min~=max then assert(enemy.hpRange.min==min and enemy.hpRange.max==max,id..' HP range') end
        assert(enemy.hp>=min and enemy.hp<=max and enemy.hp==enemy.maxHp,id..' sampled HP')
    end
end
testEnemyThresholds()
local function testSpecialEnemies()
    local awakened=battle(9,'awakened_one').enemies[1]
    assert(awakened.hp==320 and awakened.statuses.strength==2)
    assert(not battle(3,'awakened_one').enemies[1].statuses.strength)
    assert(battle(8,'giant_head').enemies[1].hp==520)
    local head=battle(3,'giant_head')
    for _=1,4 do assert(Combat.endTurn(head)) end
    assert(value(head.enemies[1],'it_is_time')==40)
end
testSpecialEnemies()

local function testActHealing()
    for _,level in ipairs({4,5}) do
        local run=start(level,'ironclad')
        for act=1,2 do
            run.hp,run.floor,run.phase,run.pendingAct=40,Acts.get(act).last,'act_transition',act+1
            run.nodeFlow={floor=run.floor,complete=true,roomKind='boss_treasure',result='boss_treasure_complete'}
            assert(Run.advanceAct(run))
            assert(run.hp==(level==4 and 80 or 70))
        end
    end
end
testActHealing()

local function testRewardRarity()
    local chance = Random.randomBooleanChance
    local rewardRun=start(12,'ironclad')
    for act=1,3 do
        for _,level in ipairs({11,12}) do
            rewardRun.act,rewardRun.encounterTier,rewardRun.ascension=act,'normal',level
            local expected=({0,.25,.5})[act]*(level==12 and .5 or 1)
            local rolls=0
            Random.randomBooleanChance=function(rng,amount)
                assert(amount==expected)
                rolls=rolls+1
                return chance(rng,amount)
            end
            Pool.prepareRewards(rewardRun)
            Random.randomBooleanChance=chance
            assert(rolls>0)
        end
    end
end
testRewardRarity()

local function finalBoss(run, takeDoor)
    run.act,run.floor=3,50
    run.encounters=EncounterQueue.new(run.runSeed,3)
    run.bossInitialization={bossList={'Time Eater'}}
    assert(Run.startRoomCombat(run,'boss'))
    local expected=Gold.prepare('boss',{miscRng=run.combat.miscRng})
    run.combat.enemies[1].hp=0
    assert(Run.finishCombat(run))
    assert(run.rewards.gold==(run.ascension>=13 and math.floor(expected*.75+.5) or expected))
    local map=Map.generate(run.data,run.runSeed,3)
    for _=35,50 do assert(Map.choose(map,Map.available(map)[1].id)) end
    run.phase='map'
    run.nodeFlow={type='boss',result='boss_victory',complete=true,id=map.currentNodeId,floor=50,
        mapSeed=map.seed,mapSignature=map.sourceSignature}
    local terminal=Map.available(map)[1]
    if takeDoor then
        run.endingUnlocked=true
        run.keys={ruby=true,emerald=true,sapphire=true}
    end
    assert(Nodes.enter(run,map,terminal.id))
    assert(run.floor==51)
    return map
end

local function normalVictory(run)
    local map=finalBoss(run)
    assert(run.phase=='victory' and run.nodeFlow.result=='normal_victory')
    return map
end

local flags={seedSet=false,isDailyRun=false,isTrial=false}
local function testVictoryHistory()
    local writes=0
    local history=History.new({write=function() writes=writes+1;return true end})
    for _,role in ipairs({'ironclad','defect'}) do
        local seeded=start(0,role,'ABC')
        assert(History.begin(history,seeded,flags))
        assert(not History.finish(history,seeded,normalVictory(seeded)))
        assert(History.unlockedAscension(history,role)==0 and not History.read(history).wins[role])
        local generated=start(0,role)
        assert(History.begin(history,generated,flags))
        local map=normalVictory(generated)
        generated.floor=50
        assert(not History.finish(history,generated,map))
        generated.floor=51
        assert(History.finish(history,generated,map))
        assert(History.unlockedAscension(history,role)==1 and History.read(history).wins[role])
        assert(not History.finish(history,generated,map))
    end
    assert(writes==2)
    for _,level in ipairs({12,13,14}) do
        local run=start(level,'ironclad')
        history.ascension.ironclad=level
        assert(History.begin(history,run,flags))
        assert(History.finish(history,run,normalVictory(run)))
        assert(History.unlockedAscension(history,'ironclad')==math.min(14,level+1))
    end
    assert(History.unlockedAscension(history,'defect')==1 and writes==2)
end
testVictoryHistory()

local function testEndingDoor(seedText, expectedLevel)
    local owner=History.new({read=function() return {version=1,wins={ironclad=true,silent=true,defect=true}} end})
    local run=start(0,'ironclad',seedText)
    assert(History.begin(owner,run,flags).unlocked)
    local map=finalBoss(run,true)
    assert(run.phase=='act_transition' and run.pendingAct==4 and run.nodeFlow.result=='ending_door')
    local credited,reason=History.finish(owner,run,map)
    assert(credited==(expectedLevel==1),reason)
    assert(History.unlockedAscension(owner,'ironclad')==expectedLevel,'Act 4 door Ascension unlock')
    assert(not History.finish(owner,run,map),'Act 4 door credited twice')
end

testEndingDoor(nil,1)
testEndingDoor('ABC',0)

local function testShieldGremlin(level, expectedBlock)
    local combat=battle(level,'shield_gremlin')
    assert(Combat.endTurn(combat))
    assert(combat.enemies[1].block==expectedBlock,'Shield Gremlin Protect at A'..level)
end

testShieldGremlin(6,7)
testShieldGremlin(7,8)
testShieldGremlin(14,8)
print('SEED_ASCENSION_A14 passed')
