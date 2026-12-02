local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Map = require('abyss_map')
local Nodes = require('abyss_nodes')
local Run = require('abyss_run')
local EncounterQueue = require('abyss_encounter_queue')
local Acts = require('abyss_acts')
local SaveStore = require('abyss_save_store')

local function host(platform)
    platform.campaign = true
    platform.campaignProfile = 'full-source'
    platform.imageSource = 'static'
    platform.color = function(r,g,b,a) return {r=r,g=g,b=b,a=a} end
    local root = F.Viewport.apply(F.control({children=F.Layout}), 1280, 720)
    return F.GameUI.new(root,F.Data,F.Presentation,'click',platform), root
end

local function finishNeow(ui,root)
    assert(ui.run.phase=='node' and ui.run.nodeFlow.event.id=='neow')
    assert(F.click(root,'nodePanel','eventView/option1'))
    assert(F.click(root,'nodePanel','eventView/option2'))
    assert(F.click(root,'nodePanel','eventView/option1'))
    assert(ui.run.phase=='map' and ui.run.neowStatus=='complete')
end

local function finish(ui,singleRefresh)
    local run = ui.run
    run.act,run.floor,run.phase = 3,50,'map'
    run.encounters = EncounterQueue.new(run.runSeed,3)
    run.bossInitialization = {bossList={'Time Eater'}}
    assert(Run.startRoomCombat(run,'boss'))
    run.combat.enemies[1].hp = 0
    assert(Run.finishCombat(run))
    local map = Map.generate(run.data,run.runSeed,3,assert(Run.freezeMapContext(run)))
    for _=35,50 do assert(Map.choose(map,Map.available(map)[1].id)) end
    run.phase = 'map'
    run.nodeFlow = {type='boss',result='boss_victory',complete=true,id=map.currentNodeId,floor=50,
        mapSeed=map.seed,mapSignature=map.sourceSignature}
    assert(Nodes.enter(run,map,Map.available(map)[1].id))
    assert(run.phase=='victory')
    ui.map = map
    ui:refresh()
    if not singleRefresh then ui:refresh();ui:update(0.5) end
end

local calls = {checkpoint={},progress={},achievement={}}
local generated = 0
local ui,root
local failedVictory
ui,root = host({
    newSeed=function()
        generated=generated+1
        return 40+generated
    end,
    readNeowHistory=function() return {bossCount=0} end,
    onRunCheckpoint=function(reason,run,map)
        calls.checkpoint[#calls.checkpoint+1] = {reason=reason,run=run,map=map}
        if reason=='victory' and failedVictory~=run then
            failedVictory=run
            error('checkpoint provider unavailable')
        end
    end,
    onProgressUpdate=function(progress)
        calls.progress[#calls.progress+1] = progress
        error('progress provider unavailable')
    end,
    onAchievementEvent=function(event)
        calls.achievement[#calls.achievement+1] = event
        error('achievement provider unavailable')
    end,
})
assert(ui:start('ironclad'))
local selection = ui.characterSelection
assert(selection.ascension==0)
selection:setUnlockedAscension('ironclad',5)
selection:setAscension(15)
assert(selection.ascension==5)
assert(ui:selectElement('defect') and selection.ascension==0)
selection:stepAscension(1)
assert(selection.ascension==0)
selection:setUnlockedAscension('defect',15)
selection:setAscension(15)
assert(selection.ascension==14)
assert(ui:selectElement('ironclad') and selection.ascension==5)
selection:stepAscension(-10)
assert(selection.ascension==0)

assert(selection:setPlayerSeed('  ab12  '))
assert(not selection:setPlayerSeed('A-B') and selection.playerSeed=='AB12')
selection:setAscension(5)
assert(selection:confirm().seedSource=='player')
local expected = Acts.runSeed(nil,'AB12')
assert(ui:confirmCharacter())
assert(ui.runSeed==expected and ui.run.runSeed==expected and ui.map.runSeed==expected)
assert(ui.run.seedSource=='player' and ui.run.playerSeed=='AB12' and ui.run.ascension==5 and generated==0)
assert(#calls.checkpoint==0)
finishNeow(ui,root)
assert(#calls.checkpoint==1 and calls.checkpoint[1].reason=='started')
assert(calls.checkpoint[1].run==ui.run and calls.checkpoint[1].map==ui.map)
finish(ui)
ui:refresh()
assert(#calls.checkpoint==3 and calls.checkpoint[2].reason=='victory' and calls.checkpoint[3].reason=='victory')
assert(not ui.run.endingHistoryResult and #calls.progress==0 and #calls.achievement==0)

assert(ui:start('ironclad')==true) -- Terminal runs are replaced through Character Select.
selection:stepAscension(1)
assert(selection.ascension==5)
selection:setUnlockedAscension('ironclad',0)
assert(selection:setPlayerSeed('AB12'))
selection:clearPlayerSeed()
local confirmed = selection:confirm()
assert(confirmed.seedSource=='random' and confirmed.playerSeed==nil and confirmed.ascension==0)
assert(ui:confirmCharacter())
assert(ui.run.seedSource=='generated' and ui.runSeed=='41' and ui.run.runSeed=='41' and generated==1)
assert(ui.run.neowHistorySource=='platform-history')
assert(#calls.checkpoint==3)
finishNeow(ui,root)
assert(#calls.checkpoint==4 and calls.checkpoint[4].reason=='started')
finish(ui)
assert(ui.run.endingHistoryResult.wins.ironclad)
assert(#calls.checkpoint==6 and calls.checkpoint[5].reason=='victory' and calls.checkpoint[6].reason=='victory')
assert(#calls.progress==1 and #calls.achievement==1)
assert(calls.progress[1].character=='ironclad' and calls.progress[1].unlockedAscension==1)
assert(calls.achievement[1].type=='run_clear' and calls.achievement[1].character=='ironclad')
assert(ui:start('ironclad'))
selection:stepAscension(1)
assert(selection.ascension==1 and ui:confirmCharacter() and ui.run.ascension==1)

local legacy = host({seed=7})
assert(legacy:start('defect'))
legacy.characterSelection:setPlayerSeed('ab12')
assert(legacy:confirmCharacter() and legacy.runSeed==expected and legacy.seed==7)
finish(legacy)
assert(not legacy.run.endingHistoryResult)
assert(legacy:start('defect') and legacy:confirmCharacter())
assert(legacy.runSeed=='7' and legacy.seed==8)
finish(legacy)
assert(not legacy.run.endingHistoryResult)
local function finishDefeat(resultUI)
    local run=resultUI.run
    assert(resultUI.mapUI:choose(Nodes.available(run,resultUI.map)[1].id))
    for _=1,40 do
        if run.phase~='combat' then break end
        assert(Run.endTurn(run))
    end
    assert(run.phase=='defeat')
    resultUI:refresh()
end

local function settleAfterFailedCheckpoint(outcome,finishRun,failedDeletes)
    local bytes,deletes,clears,settled=nil,0,0,0
    local notifications={}
    local store=SaveStore.new({
        readSlot=function() return bytes end,
        writeSlot=function(_,payload)
            if deletes>0 then return false end -- Refuse fallback tombstones too.
            bytes=payload
            return true
        end,
        deleteSlot=function()
            deletes=deletes+1
            if deletes<=failedDeletes then return false end
            bytes=nil
            clears=clears+1
            return true
        end,
    })
    local deletesAtSettlement
    local resultUI=host({seed=42,onRunCheckpoint=function(reason,run,map)
        if reason=='started' then return store.saveRunResume(run,map) end
        if reason=='map' then return true end
        notifications[#notifications+1]=reason
        return store.clearRunResume()
    end,settle=function(victory)
        assert(victory==(outcome=='victory'))
        settled=settled+1
        deletesAtSettlement=deletes
        return true
    end})
    assert(F.start(resultUI,'defect'))
    local oldBytes=assert(bytes)
    finishRun(resultUI,true)
    assert(resultUI.mode==outcome and notifications[1]==outcome and deletes==1 and bytes==oldBytes)
    assert(resultUI:settle() and resultUI.settlementRequested and settled==1)
    assert(deletesAtSettlement==2,outcome..' pending checkpoint did not retry before platform settlement')
    assert(notifications[2]==outcome and #notifications==2)
    resultUI:refresh();resultUI:update(0.25)
    assert(deletes==2)
    if failedDeletes==2 then
        assert(bytes==oldBytes and clears==0)
        resultUI:update(0.25)
        assert(deletes==3 and notifications[3]==outcome)
    end
    assert(bytes==nil and clears==1)
    resultUI:refresh();resultUI:update(1)
    assert(#notifications==failedDeletes+1 and deletes==failedDeletes+1 and clears==1 and settled==1)
end

settleAfterFailedCheckpoint('victory',finish,1)
settleAfterFailedCheckpoint('defeat',finishDefeat,2)
print('ASCENSION_SEED_HOST_WIRING passed')
