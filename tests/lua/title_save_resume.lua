local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Store=require('abyss_save_store')
local Codec=require('abyss_run_codec')
local Wire=require('abyss_save_wire')
local Map=require('abyss_map')
local Run=require('abyss_run')
local slot='STH_RunResume_v1'
local bytes,reads,writes,deletes=nil,0,0,0
local refuseClear=false
local checkpoints={}

-- Each GameUI gets a new store and adapter. Only serialized bytes survive between hosts.
local function store()
    return Store.new({
        readSlot=function(key)
            assert(key==slot)
            reads=reads+1
            return bytes
        end,
        writeSlot=function(key,value)
            assert(key==slot and type(value)=='string')
            writes=writes+1
            if refuseClear then return false end
            bytes=value
            return true
        end,
        deleteSlot=function(key)
            assert(key==slot)
            deletes=deletes+1
            if refuseClear then return false end
            bytes=nil
            return true
        end,
    })
end

local function checkpointObserver(resumeStore)
    return function(reason,run,map)
        checkpoints[#checkpoints+1]=reason
        if reason=='started' or reason=='map' then return resumeStore.saveRunResume(run,map) end
        -- Deliberately model a consumer that would delete on abandonment if it
        -- received the legacy notification. Confirmed navigation owns deletion.
        if reason=='abandoned' then return resumeStore.clearRunResume(run) end
    end
end

local function host(options)
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    if options.campaign==nil then options.campaign=true end
    options.imageSource='static'
    options.color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end
    options.runResumeStore=store()
    options.onRunCheckpoint=checkpointObserver(options.runResumeStore)
    local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',options)
    root.ui=ui
    return ui,root
end

local function resumeVisible(root)
    local control=root:GetChild('menuPanel'):GetChild('continueRun')
    while control do
        if not control.visible then return false end
        control=control.parent
    end
    return true
end

local function unexpectedSeed()
    error('loading or continuing a run must not generate a seed')
end

local first,firstRoot=host({newSeed=function()return 1 end})
assert(reads==1 and not resumeVisible(firstRoot) and first.run==nil)
assert(F.start(first,'defect') and first.mode=='map' and first.run.character=='defect')
-- Stage the route to a real shop. The save codec deliberately rejects the
-- map checkpoint immediately after combat while room rewards can reopen.
local routes=dofile('tests/lua/support/map_routes.lua')
local path=routes.to(first.map,function(node)return node.type=='shop' end)
for i=1,#path-1 do assert(Map.choose(first.map,path[i])) end
first.run.floor=first.map.floor
assert(first.mapUI:choose(path[#path]) and first.mode=='node')
assert(F.click(firstRoot,'nodePanel','back'))
assert(first.mode=='map' and first.run.nodeFlow.complete and #first.map.path==#path)
local expected=Wire.encode(assert(Codec.capture(first.run,first.map)))
assert(first.run.endingWinEligible==true)
assert(reads==3 and writes==2 and table.concat(checkpoints,',')=='started,map')
local checkpoint=bytes
first:onEngineDestroy()

local settlements=0
local second,secondRoot=host({newSeed=unexpectedSeed,settle=function(victory)
    assert(not victory)
    settlements=settlements+1
    return true
end})
assert(reads==4 and writes==2 and deletes==0 and bytes==checkpoint)
assert(second.mode=='menu' and resumeVisible(secondRoot) and not second.mapUI.navigationEnabled)
assert(second.run~=first.run and second.map~=first.map)
assert(Wire.encode(assert(Codec.capture(second.run,second.map)))==expected)
second:update(10)
second:refresh()
assert(reads==4 and writes==2)
assert(F.click(secondRoot,'menuPanel','titleQuit'))
assert(secondRoot:GetChild('exitPanel'):GetChild('message').text:find('已保存的进度将保留',1,true))
assert(F.click(secondRoot,'exitPanel','confirm') and second.settlementRequested and settlements==1)
second:onEngineDestroy()
assert(bytes==checkpoint and deletes==0 and writes==2)

local third,thirdRoot=host({newSeed=unexpectedSeed})
assert(reads==5 and resumeVisible(thirdRoot))
local run,map=third.run,third.map
assert(F.click(thirdRoot,'menuPanel','continueRun'))
assert(third.mode=='map' and third.mapUI.navigationEnabled,'continued map must accept navigation')
assert(not resumeVisible(thirdRoot),'the title resume action must be hidden on the map')
assert(third.run==run and third.map==map and third.mapUI.map==map and third.nodeUI.run==run)
assert(Wire.encode(assert(Codec.capture(run,map)))==expected)
assert(reads==5 and writes==2 and deletes==0 and bytes==checkpoint)
local nextNode=assert(F.Nodes.available(run,map)[1])
assert(third.mapUI:choose(nextNode.id) and map.currentNodeId==nextNode.id)
assert(third:openMenu() and F.click(thirdRoot,'runMenu','abandon'))
assert(third.navigationAction=='abandon')
assert(F.click(thirdRoot,'exitPanel','cancel') and third.run==run)
assert(bytes==checkpoint and deletes==0)

assert(third:openMenu() and F.click(thirdRoot,'runMenu','abandon'))
refuseClear=true
assert(not F.click(thirdRoot,'exitPanel','confirm'))
assert(third.run==run and third.navigationAction=='abandon' and third.exitOpen)
assert(bytes==checkpoint and deletes==1 and writes==3)
refuseClear=false
assert(F.click(thirdRoot,'exitPanel','confirm'))
assert(third.run==nil and third.map==nil and third.mode=='menu' and not resumeVisible(thirdRoot))
assert(bytes==nil and deletes==2 and writes==3 and settlements==1)
assert(table.concat(checkpoints,',')=='started,map','retirement must never reach the deleting observer')
local fourth,fourthRoot=host({newSeed=unexpectedSeed})
assert(reads==8 and fourth.run==nil and fourth.mode=='menu' and not resumeVisible(fourthRoot))

bytes=checkpoint:sub(1,20)
local corrupt,corruptRoot=host({newSeed=unexpectedSeed})
assert(reads==9 and corrupt.run==nil and corrupt.mode=='menu' and not resumeVisible(corruptRoot))
assert(writes==3 and deletes==2)
print('TITLE_SAVE_RESUME_STORE_OBSERVER_PASS')

bytes=checkpoint
for _,options in ipairs({
    {campaignProfile='competition-two-act'},
    {campaignProfile='release-three-act'},
    {characterProfile='production'},
    {campaign=false},
    {isDailyRun=true},
    {isTrial=true},
}) do
    local readsBefore=reads
    local mayRead=options.campaign~=false and not options.isDailyRun and not options.isTrial
    options.newSeed=unexpectedSeed
    local denied,root=host(options)
    assert(denied.run==nil and denied.map==nil and denied.mode=='menu' and not resumeVisible(root))
    assert(reads==readsBefore+(mayRead and 1 or 0))
    assert(bytes==checkpoint and writes==3 and deletes==2)
end
print('TITLE_SAVE_RESUME_ADMISSION_PASS')

-- Enter the actual ending from a controlled Act III boundary, as in the
-- ending-history host test. Earlier rooms are not part of this witness.
local function finish(ui)
    local run=ui.run
    while run.act<3 do
        local floor=run.act*17
        run.phase,run.pendingAct,run.floor='act_transition',run.act+1,floor
        run.nodeFlow={floor=floor,complete=true,roomKind='boss_treasure',result='boss_treasure_complete'}
        assert(Run.advanceAct(run))
    end
    local map=Map.generate(run.data,run.runSeed,3,assert(Run.mapContext(run)))
    while Map.available(map)[1].floor<51 do assert(Map.choose(map,Map.available(map)[1].id)) end
    run.floor,run.phase,run.encounterTier,run.encounterId=50,'map','boss','controlled_third_boss'
    run.lastResult={outcome='victory',encounterId=run.encounterId}
    run.nodeFlow={id=map.currentNodeId,floor=50,type='boss',complete=true,result='boss_victory',
        mapSeed=map.seed,mapSignature=map.sourceSignature}
    assert(F.Nodes.restoreMap(run,map))
    assert(F.Nodes.enter(run,map,Map.available(map)[1].id))
    assert(run.phase=='victory' and run.nodeFlow.result=='normal_victory')
    ui.map=map
    ui:refresh()
    ui:refresh()
end

local function restoredForEnding()
    local history={ironclad=true,silent=true,defect=false}
    local sent={read=0,write=0,progress=0,event=0,queried={},awarded={}}
    local ui,root=host({
        newSeed=unexpectedSeed,
        readEndingHistory=function()
            sent.read=sent.read+1
            return {version=1,wins=history}
        end,
        writeEndingHistory=function(delta)
            sent.write=sent.write+1
            assert(delta.version==1 and delta.wins.defect==true)
            assert(delta.wins.ironclad==nil and delta.wins.silent==nil)
            return true
        end,
        onProgressUpdate=function(progress)
            assert(progress.character=='defect' and progress.unlockedAscension==1)
            sent.progress=sent.progress+1
        end,
        onAchievementEvent=function(event)
            assert(event.type=='run_clear' and event.character=='defect')
            sent.event=sent.event+1
        end,
        queryIfAchievementIsCompleted=function(serial)
            sent.queried[serial]=(sent.queried[serial] or 0)+1
            return false
        end,
        setAchievementProgressTally=function(serial,count)
            assert(count==1)
            sent.awarded[serial]=(sent.awarded[serial] or 0)+1
            return true
        end,
    })
    assert(ui.run.endingHistory.wins.ironclad and ui.run.endingHistory.wins.silent)
    assert(not ui.run.endingHistory.wins.defect and not ui.run.endingUnlocked)
    assert(F.click(root,'menuPanel','continueRun'))
    finish(ui)
    assert(sent.read==1 and history.ironclad and history.silent and not history.defect)
    return ui.run,sent
end

local finished,sent=restoredForEnding()
local serial
for _,award in ipairs(finished.data.achievements) do
    if award.id=='first_victory_defect' then serial=award.serial end
end
assert(serial and sent.queried[serial]==1 and sent.awarded[serial]==1)
assert(sent.write==1 and sent.progress==1 and sent.event==1)
assert(finished.endingHistoryResult.wins.ironclad and finished.endingHistoryResult.wins.silent)
assert(finished.endingHistoryResult.wins.defect and not finished.endingUnlocked)

-- The old V1 schema can restore without inventing eligibility for a permanent
-- win. An explicit seed also remains ineligible for a native award.
local source=store()
local legacy=source.restoreRunResume(F.Data)
assert(legacy.ok)
legacy.run.endingWinEligible=nil
assert(source.saveRunResume(legacy.run,legacy.map).ok)
local old,oldSent=restoredForEnding()
assert(not old.endingHistoryResult and oldSent.write==0 and oldSent.progress==0 and oldSent.event==0)
legacy.run.seedSource,legacy.run.endingWinEligible='player',false
assert(source.saveRunResume(legacy.run,legacy.map).ok)
local seeded,seededSent=restoredForEnding()
assert(seeded.seedSource=='player' and not seeded.endingHistoryResult and seededSent.write==0)
assert(next(seededSent.queried)==nil and next(seededSent.awarded)==nil)
print('TITLE_SAVE_RESUME_HISTORY_PASS')

-- Use the same run seed for all launch paths so the saved source alone cannot
-- identify a hand-entered code. A fresh title host gets only the V1 bytes.
local sharedSeed=require('abyss_run_seed').player('AB12')
local function seedRoundTrip(label,source,playerSeed,options,history)
    bytes=nil
    local opening=host(options)
    assert(opening:start('defect'))
    if playerSeed then assert(opening.characterSelection:setPlayerSeed('  ab12  ')) end
    assert(opening:confirmCharacter() and opening.mode=='map')
    assert(opening.run.runSeed==sharedSeed and opening.run.seedSource==source)
    assert(opening.run.playerSeed==playerSeed,label..': launch playerSeed')
    local saved=Wire.decode(assert(bytes))
    assert(saved.schemaVersion==1 and saved.seedSource==source and saved.seed==sharedSeed)
    assert(saved.playerSeed==playerSeed,label..': stored playerSeed')
    opening:onEngineDestroy()

    local fresh=false
    local continued,root=host({newSeed=function()
        assert(fresh,'resume must not generate a seed')
        return 1
    end})
    assert(F.click(root,'menuPanel','continueRun') and continued.mode=='map')
    assert(continued.run.runSeed==sharedSeed and continued.run.seedSource==source)
    assert(continued.run.playerSeed==playerSeed,label..': restored playerSeed')
    assert(continued:openMenu() and F.click(root,'runMenu','abandon'))
    assert(F.click(root,'exitPanel','confirm') and bytes==nil)
    fresh=true
    assert(F.start(continued,'defect'))
    assert(continued.run.neowHistorySource==history,label..': Neow history after abandon')
    assert(continued.mode==(history and 'node' or 'map'))
    print('PASS title seed '..label)
end
seedRoundTrip('manual','player','AB12',{newSeed=unexpectedSeed},nil)
seedRoundTrip('platform V1','player',nil,{seed=sharedSeed,newSeed=unexpectedSeed},'session-completed-run')
seedRoundTrip('random','generated',nil,{newSeed=function()return sharedSeed end},'session-completed-run')
print('TITLE_SAVE_RESUME_SEED_PASS')
print('TITLE_SAVE_RESUME_PASS')
