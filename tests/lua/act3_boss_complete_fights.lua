-- Controlled room/deck setup. Every turn, damage and reward uses production commands.
local Data=require('abyss_data')
local Run=require('abyss_run')
local Combat=require('abyss_combat')
local Encounters=require('abyss_encounter_queue')
local Map=require('abyss_map')
local Nodes=require('abyss_nodes')

local deck={
    'barricade','impervious','shrug_it_off','shrug_it_off','shrug_it_off',
    'power_through','power_through','entrench','entrench','body_slam','body_slam','body_slam',
    'offering','offering','flame_barrier','flame_barrier',
}

local function prepareDeck(run)
    for _,card in ipairs(Combat.copy(run.deck)) do assert(Run.removeCard(run,card.uid)) end
    for _,id in ipairs(deck) do assert(Run.obtainCard(run,id,{upgraded=true})) end
end

local function startBoss(seen)
    local run=Run.new(Data,'42',{experimental=true,campaign=true,campaignProfile='full-source',character='ironclad'})
    prepareDeck(run)
    run.act,run.floor,run.encounters=3,50,Encounters.new(run.runSeed,3)
    run.bossInitialization,run.encounters=Encounters.initializeBoss(run.encounters,seen)
    assert(Run.startRoomCombat(run,'boss'))
    return run
end

local cardScores={barricade=1000,offering=30,power_through=100,impervious=120,shrug_it_off=80,flame_barrier=75}
local function chooseCard(battle)
    local choice,rank=nil,0
    for _,card in ipairs(battle.hand) do
        if card.cardId=='body_slam' then
            for target,enemy in ipairs(battle.enemies) do
                local score=math.min(battle.player.block,enemy.hp+enemy.block)
                if score>rank and Combat.canPlay(battle,card.uid,target) then
                    choice,rank={uid=card.uid,target=target},score
                end
            end
        else
            local score=cardScores[card.cardId] or 0
            if card.cardId=='entrench' then score=battle.player.block>12 and 150 or 10 end
            if score>rank and Combat.canPlay(battle,card.uid) then choice,rank={uid=card.uid},score end
        end
    end
    return choice
end

local function eventOccurred(battle,kind,predicate)
    for _,event in ipairs(battle.events) do
        if event.kind==kind and predicate(event.detail,event.frame) then return true end
    end
    return false
end

local function playBattle(run)
    local battle=run.combat
    local oneTwinRemaining=false
    local plays,turnEnds=0,0
    for _=1,140 do
        if run.phase~='combat' then break end
        local choice=chooseCard(battle)
        if choice then
            assert(Run.play(run,choice.uid,choice.target))
            plays=plays+1
        else
            assert(Run.endTurn(run))
            turnEnds=turnEnds+1
        end
        if #battle.enemies==2 and battle.enemies[1].hp==0 and battle.enemies[2].hp>0 then
            assert(run.phase=='combat' and run.victories==0)
            oneTwinRemaining=true
        end
    end
    assert(run.phase=='reward' and run.victories==1 and Combat.outcome(battle)=='victory')
    assert(battle.turn>=3 and battle.player.hp>0)
    local rewards,gold=run.rewards,run.gold
    assert(not Run.endTurn(run) and rawequal(run.rewards,rewards) and run.gold==gold and run.victories==1)
    return battle,oneTwinRemaining,plays,turnEnds
end

local function awakenedOne()
    local run=startBoss({})
    assert(run.encounterSource=='Awakened One')
    local battle=playBattle(run)
    local boss=battle.enemies[3]
    assert(boss.definitionId=='awakened_one' and boss.awakenedForm==2 and boss.hp==0)
    assert(eventOccurred(battle,'status',function(d) return d.target==boss.id and d.status=='strength' and d.amount==1 end))
    assert(eventOccurred(battle,'heal',function(d) return d.target==boss.id and d.amount==300 end))
    assert(battle.enemies[1].escaped and battle.enemies[2].escaped,'living cultists escape after the final form')
end

local function donuDeca()
    local run=startBoss({CROW=true})
    assert(run.encounterSource=='Donu and Deca')
    local battle,oneTwinRemaining=playBattle(run)
    local deca,donu=battle.enemies[1],battle.enemies[2]
    assert(deca.definitionId=='deca' and donu.definitionId=='donu' and oneTwinRemaining)
    assert(eventOccurred(battle,'cards_created',function(d) return d.cardId=='dazed' and d.amount==2 and d.source==deca.id end))
    assert(eventOccurred(battle,'status',function(d) return d.target==deca.id and d.source==donu.id and d.status=='strength' and d.amount==3 end))
    assert(eventOccurred(battle,'block',function(d) return d.target==donu.id and d.amount==16 end))
end

local function timeEater()
    local run=startBoss({CROW=true,DONUT=true})
    assert(run.encounterSource=='Time Eater')
    local battle=playBattle(run)
    local boss=battle.enemies[1]
    assert(boss.definitionId=='time_eater' and boss.timeEaterUsedHaste and boss.hp==0)
    assert(eventOccurred(battle,'status',function(d) return d.target==boss.id and d.status=='time_warp' and d.amount==-11 end))
    assert(eventOccurred(battle,'status',function(d) return d.target==boss.id and d.status=='strength' and d.amount==2 end))
    assert(eventOccurred(battle,'heal',function(d,frame) return d.target==boss.id and d.amount>0 and frame.enemies[1].hp==228 end))
end

awakenedOne()
donuDeca()
timeEater()
print('ACT3_BOSS_COMPLETE_FIGHTS_PASS 3')

local F=dofile('tests/lua/support/game_ui_fixture.lua')

local function awaitReady(host)
    for _=1,160 do
        if not host.starting and not host.battleUI.busy and not (host.pageReveal and host.pageReveal:covered()) then
            assert(not host.disabled)
            return
        end
        host:update(.05)
    end
    error('host did not become ready')
end

local function advanceCursor(map,floor)
    while map.floor<floor do
        assert(Map.choose(map,assert(Map.available(map)[1]).id))
    end
    assert(map.floor==floor)
end

local function finishReleaseBoss(seen,historyLabel,bossName,enemyIds)
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local signals,historyCalls={},0
    local function forbiddenHistory()
        historyCalls=historyCalls+1
        error('release-three-act platform history is disabled')
    end
    local host=F.GameUI.new(root,Data,F.Presentation,'click',{
        seed='42',prologue=false,campaign=true,campaignProfile='release-three-act',
        characterProfile='release-three-act',imageSource='static',
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        readNeowHistory=forbiddenHistory,readEndingHistory=forbiddenHistory,writeEndingHistory=forbiddenHistory,
        settle=function(victory)
            signals[#signals+1]=victory and 'ABYSS_WIN' or 'ABYSS_LOSE'
            return true
        end,
    })
    root.ui=host
    assert(host:start('ironclad'))
    awaitReady(host)
    assert(host.characterSelection.info.id=='ironclad')
    assert(host:confirmCharacter())
    awaitReady(host)
    local run=host.run
    assert((run.character or run.data.characterId or 'ironclad')=='ironclad')
    assert(run.runSeed=='42' and run.campaignProfile=='release-three-act' and run.endingUnlocked==false)
    assert(run.endingHistory.source=='release-three-act-disabled')
    assert(not run.keys.ruby and not run.keys.emerald and not run.keys.sapphire)
    prepareDeck(run)

    -- Controlled Act 2 save point with a completed treasure and prior-boss flags.
    -- The real transition computes Act 3's boss and encounter queue.
    run.act,run.floor,run.phase,run.pendingAct=2,34,'act_transition',3
    run.bossHistory=seen
    run.encounters=Encounters.new(run.runSeed,2,run.encounters.monsterRng)
    require('abyss_event_pool').nextAct(run.unknown.pools,2)
    local actTwoMap=Map.generate(run.data,run.runSeed,2,assert(Run.freezeMapContext(run)))
    local map=host.map
    for key in pairs(map) do map[key]=nil end
    for key,value in pairs(actTwoMap) do map[key]=value end
    advanceCursor(map,34)
    run.nodeFlow={id=map.currentNodeId,floor=34,type='treasure',roomKind='boss_treasure',
        complete=true,result='boss_treasure_complete',mapSeed=map.seed,mapSignature=map.sourceSignature}
    local nextQueue=Encounters.new(run.runSeed,3,run.encounters.monsterRng)
    local expectedCounter=Encounters.snapshot(nextQueue).monsterRng.counter
    assert(Nodes.advanceAct(run,map))
    assert(run.act==3 and map.act==3 and run.floor==34 and run.phase=='map')
    local selected=assert(run.bossInitialization)
    assert(selected.profile=='source-history' and #selected.bossList==2)
    assert(selected.bossList[1]==bossName and selected.bossList[2]==bossName)
    assert(Encounters.snapshot(run.encounters).monsterRng.counter==expectedCounter)

    -- Position the generated map before the last rest site. From there, use
    -- room, battle, reward and settlement commands for all progression.
    advanceCursor(map,48)
    run.floor=map.floor
    local camp=assert(Nodes.available(run,map)[1])
    assert(camp.floor==49 and camp.type=='camp')
    assert(Nodes.enter(run,map,camp.id))
    assert(Nodes.rest(run))
    assert(run.nodeFlow.complete and run.floor==49)
    host:refresh()
    awaitReady(host)
    local boss=assert(Nodes.available(run,map)[1])
    assert(boss.floor==50 and boss.type=='boss')
    local ending=assert(boss.nextIds[1])
    assert(#boss.nextIds==1)
    local entered,why=Nodes.enter(run,map,ending)
    assert(not entered and why=='node_unavailable' and map.floor==49)
    assert(host.mapUI:choose(boss.id))
    awaitReady(host)
    assert(run.floor==50 and map.floor==50 and host.mode=='battle' and run.phase=='combat')
    assert(run.encounterSource==bossName and run.encounterTier=='boss' and not run.nodeFlow.complete)
    assert(#run.combat.enemies==#enemyIds)
    for index,id in ipairs(enemyIds) do assert(run.combat.enemies[index].definitionId==id) end
    entered,why=Nodes.enter(run,map,ending)
    assert(not entered and why=='node_pending' and map.floor==50)

    local battle,oneTwinRemaining,plays,turnEnds=playBattle(run)
    assert(plays>0 and turnEnds>0)
    if #enemyIds==2 then assert(oneTwinRemaining)
    else assert(battle.enemies[1].timeEaterUsedHaste) end
    assert(run.victories==1 and not run.nodeFlow.complete)
    local waited,reason=Nodes.completeCombat(run,map)
    assert(not waited and reason=='reward_pending')
    assert(not host:settle() and #signals==0)
    host:refresh()
    awaitReady(host)
    F.click(root,'battlePanel','continue')
    awaitReady(host)
    assert(host.mode=='map' and run.phase=='map' and run.floor==50 and run.victories==1)
    assert(run.nodeFlow.complete and run.nodeFlow.result=='boss_victory')
    local rooms=Nodes.available(run,map)
    assert(#rooms==1 and rooms[1].id==ending and rooms[1].floor==51 and rooms[1].roomKind=='ending')
    assert(host.mapUI:choose(ending))
    awaitReady(host)
    assert(run.act==3 and map.act==3 and run.floor==51 and map.floor==51 and run.pendingAct==nil)
    assert(run.phase=='victory' and host.mode=='victory' and run.nodeFlow.result=='normal_victory')
    assert(F.statValue(root,'floor')=='51 / 51' and #Nodes.available(run,map)==0)
    local advanced,blocked=Nodes.advanceAct(run,map)
    assert(not advanced and blocked=='ending_unavailable')
    assert(run.act==3 and map.act==3 and run.floor==51 and map.floor==51 and run.pendingAct==nil)
    assert(#signals==0 and F.click(root,'menuPanel','settle'))
    local repeated,duplicate=host:settle()
    assert(not repeated and duplicate=='settlement_already_requested')
    assert(#signals==1 and signals[1]=='ABYSS_WIN' and historyCalls==0 and run.victories==1)
    print(('TASK62_CONTROLLED_BOSS boss=%q history=%s selection=%s selection_rng_draws=0 seed=42 role=ironclad '
        ..'boss_floor=50 enemies=%s card_plays=%d end_turns=%d hp=%d boss_victories=1 '
        ..'settlement_floor=51 ending=%s act4=%s signal=%s signal_count=1 duplicate=%s platform_history_calls=0')
        :format(bossName,historyLabel,selected.profile,table.concat(enemyIds,','),plays,turnEnds,run.hp,
            run.nodeFlow.result,blocked,signals[1],duplicate))
end

finishReleaseBoss({CROW=true},'CROW','Donu and Deca',{'deca','donu'})
finishReleaseBoss({CROW=true,DONUT=true},'CROW,DONUT','Time Eater',{'time_eater'})
print('TASK62_CONTROLLED_BOSS_SETTLEMENTS_PASS 2')
