local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Store=require('abyss_save_store')
local Run=require('abyss_run')
local Map=require('abyss_map')
local slot='STH_RunResume_v1'

local function storage(payload)
    return {payload=payload,reads=0,writes=0,deletes=0}
end

local function store(account)
    return Store.new({
        readSlot=function(key)
            assert(key==slot)
            account.reads=account.reads+1
            return account.payload
        end,
        writeSlot=function(key,payload)
            assert(key==slot)
            account.writes=account.writes+1
            if account.rejectWrite then return false end
            account.payload=payload
            return true
        end,
        deleteSlot=function(key)
            assert(key==slot)
            account.deletes=account.deletes+1
            if account.rejectDelete then return false end
            account.payload=nil
            return true
        end,
    })
end

local function checkpoint(profile)
    local account=storage()
    local run=Run.new(F.Data,'15',{experimental=true,campaign=true,campaignProfile=profile,character='ironclad'})
    local map=Map.generate(run.data,run.runSeed,1,assert(Run.freezeMapContext(run)))
    assert(store(account).saveRunResume(run,map).ok)
    return assert(account.payload)
end

local function host(account,profile)
    local resumeStore=store(account)
    local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    local attempts={}
    local ui=F.GameUI.new(root,F.Data,F.Presentation,'click',{
        campaign=true,campaignProfile=profile,ineffaCharacter=profile=='release-three-act',runResumeStore=resumeStore,
        imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
        newSeed=function()return 42 end,
        onRunCheckpoint=function(reason,run,map)
            if reason=='started' or reason=='map' then
                local result=resumeStore.saveRunResume(run,map)
                attempts[#attempts+1]=result
                return result
            end
            return resumeStore.clearRunResume(run)
        end,
    })
    root.ui=ui
    return ui,root,attempts
end

local function startRelease(ui,root)
    assert(F.start(ui,'defect') and ui.run.nodeFlow.event.id=='neow')
    assert(F.click(root,'nodePanel','eventView/option1'))
    assert(F.click(root,'nodePanel','eventView/option2'))
    assert(F.click(root,'nodePanel','eventView/option1'))
    assert(ui.mode=='map' and ui.run.phase=='map')
end

local function openAbandon(ui,root)
    assert(ui:openMenu() and F.click(root,'runMenu','abandon'))
    assert(ui.navigationAction=='abandon')
end

local foreign=checkpoint('competition-two-act')
for _,rejectWrite in ipairs({true,false}) do
    local account=storage(foreign)
    account.rejectWrite=rejectWrite
    local ui,root,attempts=host(account,'release-three-act')
    assert(account.reads==1 and ui.run==nil)
    startRelease(ui,root)
    assert(#attempts>=1 and attempts[#attempts].reason=='resume_slot_unavailable')
    assert(account.payload==foreign and account.writes==0)
    openAbandon(ui,root)
    assert(F.click(root,'exitPanel','confirm') and ui.run==nil)
    assert(account.payload==foreign and account.deletes==0,'abandon erased the rejected competition checkpoint')
end

do
    local original='truncated checkpoint bytes'
    local account=storage(original)
    local ui,root,attempts=host(account,'release-three-act')
    assert(account.reads==1 and ui.run==nil)
    startRelease(ui,root)
    assert(#attempts>=1 and attempts[#attempts].reason=='resume_slot_unavailable')
    openAbandon(ui,root)
    assert(F.click(root,'exitPanel','confirm') and ui.run==nil)
    assert(account.payload==original and account.writes==0 and account.deletes==0)
end

do
    local account=storage()
    account.rejectWrite=true
    local ui,root,attempts=host(account,'release-three-act')
    startRelease(ui,root)
    assert(#attempts>=1 and attempts[#attempts].reason=='write_failed' and account.writes==1 and account.payload==nil)
    account.payload=foreign -- Another host filled the slot after the failed write.
    openAbandon(ui,root)
    assert(F.click(root,'exitPanel','confirm') and ui.run==nil)
    assert(account.payload==foreign and account.writes==1 and account.deletes==0)
end

do
    local original=checkpoint('release-three-act')
    local account=storage(original)
    local ui,root=host(account,'release-three-act')
    assert(account.reads==1 and ui.run and ui.sessionPaused)
    assert(F.click(root,'menuPanel','continueRun'))
    account.payload=foreign -- A different checkpoint replaced the admitted bytes.
    openAbandon(ui,root)
    assert(F.click(root,'exitPanel','confirm') and ui.run==nil)
    assert(account.payload==foreign and account.writes==0 and account.deletes==0)
end

do
    local account=storage()
    local ui,root,attempts=host(account,'release-three-act')
    startRelease(ui,root)
    assert(#attempts>=1 and attempts[#attempts].ok and account.writes==1)
    local original=assert(account.payload)
    openAbandon(ui,root)
    account.rejectDelete,account.rejectWrite=true,true
    assert(not F.click(root,'exitPanel','confirm') and ui.run and ui.exitOpen)
    assert(account.payload==original and account.deletes==1 and account.writes==2)
    account.rejectDelete,account.rejectWrite=false,false
    assert(F.click(root,'exitPanel','confirm') and ui.run==nil)
    assert(account.payload==nil and account.deletes==2 and account.writes==2)
    assert(not ui:confirmExit() and account.deletes==2)
end
print('TITLE_SAVE_OWNERSHIP_PASS')
