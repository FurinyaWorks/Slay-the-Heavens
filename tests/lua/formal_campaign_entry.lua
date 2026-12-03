-- Run the actual native entry and real Host/Nodes/Run with capability-guarded
-- engine doubles. Only combat completion and prior Boss progress are staged;
-- no keys or historical wins are granted. This is not a natural playthrough.
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Map,Run,Nodes=require('abyss_map'),require('abyss_run'),require('abyss_nodes')
local Theme=require('abyss_theme')
local function verifyBossBadge(host,root)
    assert(host.mapUI:scrollBy(10000))
    local name=host.run.bossInitialization.bossList[1]
    local nodes=host.map.nodes
    local boss=F.mapControl(root:GetChild('mapPanel'),'node'..(#nodes-1))
    local chest=F.mapControl(root:GetChild('mapPanel'),'node'..#nodes)
    local icon=boss:GetChild('icon')
    assert(boss.visible and icon.imageId==assert(Theme.icon.mapBoss[name]) and not chest.visible)
    local ratio=icon.sizeDeltaX/(Theme.layout.map.node*.6)
    assert(ratio>=2 and ratio<=2.5,'boss emblem size outside STS1 target')
    assert(host.mapUI:focusCurrent())
end
local function awaitNativePage(host,maxTicks)
    for _=1,maxTicks or 80 do
        if not host.starting and not(host.prologue and host.prologue:covering())
            and not(host.pageReveal and host.pageReveal:covered())then assert(not host.disabled);return end
        OnUpdate(0.05)
    end
    error('native page did not become ready')
end
local function fixture(experimental,bgm,campaignProfile,ineffaCharacter)
    local canvas=F.control({children=F.Layout})
    local host,signals
    local historyCalls=0
    signals={}
    local GameUI=require('abyss_game_ui')
    local new=GameUI.new
    GameUI.new=function(...)
        local args={...}
        assert(args[5].campaign==true and args[5].campaignProfile=='release-three-act',
            'formal native entry must default to release-three-act')
        assert(args[5].characterProfile=='competition-candidate')
        assert(args[5].ineffaCharacter==(ineffaCharacter==true),
            'formal native entry must forward uiProfile.ineffaCharacter accurately')
        local function unavailableHistory()historyCalls=historyCalls+1;error('formal entry must not consult unavailable saved history')end
        args[5].readNeowHistory=unavailableHistory
        if campaignProfile then
            args[5].campaignProfile=campaignProfile
            if campaignProfile=='competition-two-act' then
                args[5].readEndingHistory,args[5].writeEndingHistory=unavailableHistory,unavailableHistory
            end
        end
        host=new(table.unpack(args))
        host.historyCalls=function()return historyCalls end
        return host
    end
    script={object=canvas,EnableUpdate=function(self,value)self.updating=value end,
        GetParam=function(_,name)
            if name=='nativeBgmEnabled' then return bgm end
            assert(name=='experimentalCharacters','unexpected native parameter '..name)
            return experimental
        end}
    Enum={CursorEventType={CursorClick='click'},ImageSource={StaticReference='static'},
        Device={Controller='controller',MobileController='mobileController',Mobile='mobile'}}
    Color=setmetatable({FromRGB=function()end},{__call=function(_,r,g,b,a)return{r=r,g=g,b=b,a=a}end})
    local actors=F.monsterActors()
    package.loaded.abyss_monster_actor_binding={enabled=true,templateIndex=actors.templateIndex,
        containerTemplateIndex=actors.containerTemplateIndex,powerTemplateIndex=actors.powerTemplateIndex}
    local prevUiProfile=package.loaded.abyss_ui_profile
    package.loaded.abyss_ui_profile={schemaVersion=1,nativePageLifecycle=false,ineffaCharacter=ineffaCharacter==true}
    game={GetUICanvasSize=function()return 1280,720 end,IsTestPlay=function()return true end,
        GetCursorUIPos=function()return 0,0 end,GetDevice=function()return 'desktop'end,
        InstantiateClientUIControl=actors.instantiate,DestroyClientUIControl=actors.destroy,
        ServerSignal=function(name)return{SendSignal=function()signals[#signals+1]=name end}end}
    local ok,why=pcall(function()dofile('src/lua/abyss_ui.lua');OnStart();OnStart()end)
    package.loaded.abyss_ui_profile=prevUiProfile
    GameUI.new=new
    assert(ok,why);assert(host and script.updating,'formal startup failed')
    local activeProfile=campaignProfile or 'release-three-act'
    if activeProfile=='release-three-act' then
        if ineffaCharacter==true then
            assert(host.characterSelection:allows('ironclad') and host.characterSelection:allows('defect'),
                'release-three-act with ineffaCharacter=true exposes both Geo traveler and Ineffa')
        else
            assert(host.characterSelection:allows('ironclad') and not host.characterSelection:allows('defect'),
                'default release-three-act formal entry keeps unapproved Ineffa locked behind ineffaCharacter flag')
        end
        assert(not host.characterSelection:allows('silent') and not host.characterSelection:allows('watcher')
            and not host.characterSelection:allows('raiden'),
            'release-three-act formal entry refuses unapproved roles')
    elseif activeProfile=='competition-two-act' then
        assert(host.characterSelection:allows('ironclad') and not host.characterSelection:allows('defect')
            and not host.characterSelection:allows('raiden'),
            'explicit competition-two-act compatibility path exposes only Geo traveler')
    end
    -- Seed2 exposes an implemented Sozu in the second Boss chest. Other source
    -- rolls still include unimplemented relics (TASK-14.1); no pool/probability change.
    host.seed='2'
    host.root=canvas:GetChild('stage')
    return host,host.root,signals
end
local function opening(host,root,bossCount,expectedProfile)
    awaitNativePage(host)
    local run=host.run
    assert(run and run.campaignProfile==(expectedProfile or 'release-three-act') and host.map.floor==0)
    assert(not(host.prologue and host.prologue:covering()) and host.mode=='node')
    local first=assert(Map.available(host.map)[1]);local flow=run.nodeFlow
    local moved,reason=host.mapUI:choose(first.id)
    assert(not moved and reason=='navigation_disabled' and host.map.floor==0 and run.nodeFlow==flow,
        'the visible Neow opening must retain navigation ownership')
    local event=run.nodeFlow.event
    assert(event.id=='neow' and event.stage=='neow_intro' and event.neowBossCount==bossCount)
    assert(run.neowHistorySource==(bossCount==0 and 'fresh-start' or 'session-completed-run'))
    local baseMaxHp=run.maxHp
    assert(F.click(root,'nodePanel','eventView/option1'))
    event=run.nodeFlow.event
    assert(event.stage=='neow_blessing' and #event.rewards==(bossCount==0 and 2 or 4))
    local rows=require('abyss_neow').options(run,event)
    local eventView=root:GetChild('nodePanel'):GetChild('eventView')
    for i,row in ipairs(rows)do
        local box=eventView:GetChild('option'..i)
        local title,description=box:GetChild('title'),box:GetChild('description')
        assert(box.visible and description.visible,'complete Neow offer must be visible')
        assert(title.text=='［'..row.title..'］' and description.text==row.description and description.text~='','source reward and drawback preserved')
        assert(title.y-title.size[2]/2>=description.y+description.size[2]/2,'title and description do not overlap')
        assert(description.y-description.size[2]/2>=-box.size[2]/2,'description stays inside button')
        if i>1 then local above=eventView:GetChild('option'..(i-1));assert(above.y-above.size[2]/2>=box.y+box.size[2]/2,'offers do not overlap')end
    end
    -- Both source variants give category1 as the second offer. The fresh
    -- opening must choose its real +HP mini reward; a later session-qualified
    -- four-offer opening uses the real second offer, never fabricated history.
    if bossCount==0 then
        assert(event.rewards[2].type=='TEN_PERCENT_HP_BONUS' and event.rewards[2].drawback=='NONE')
    else assert(event.rewards[2].drawback=='NONE')end
    local rewardType,hpBonus=event.rewards[2].type,event.hpBonus
    assert(F.click(root,'nodePanel','eventView/option2'))
    awaitNativePage(host)
    event=run.nodeFlow.event
    if rewardType=='THREE_SMALL_POTIONS'then
        assert(event.stage=='neow_potions' and #event.potionOffers==3)
        assert(F.click(root,'nodePanel','eventView/option4')) -- source skip/continue, no bottle injection
        awaitNativePage(host)
        event=run.nodeFlow.event
    end
    assert(event.stage=='neow_result')
    if rewardType=='TEN_PERCENT_HP_BONUS'then assert(run.maxHp==baseMaxHp+hpBonus)end
    assert(F.click(root,'nodePanel','eventView/option1'))
    awaitNativePage(host)
    assert(host.run==run and host.mode=='map' and host.map.floor==0 and run.neowStatus=='complete')
    assert(host.mapUI.navigationEnabled and host.historyCalls()==0)
    return baseMaxHp
end
local function selectRole(host,root,role,profile,ineffaCharacter)
    role=role or 'ironclad'
    profile=profile or 'release-three-act'
    local panel=root:GetChild('characterPanel')
    awaitNativePage(host)
    assert(host.characterOpen and panel.visible)
    if profile=='competition-two-act' or (profile=='release-three-act' and not ineffaCharacter) then
        assert(role=='ironclad','single-class entry only exposes ironclad')
        assert(not panel:GetChild('elements').visible,'single-element entry must hide redundant selectors')
        if not host.characterSelection.info then
            assert(F.click(root,'characterPanel','traveler'))
            awaitNativePage(host)
        end
        if profile=='release-three-act' then
            assert(panel:GetChild('ascensionControl').visible and panel:GetChild('seedControl').visible,
                'release-three-act must expose ascension and seed controls')
        end
    else
        if host.characterSelection.character~='traveler' then
            assert(F.click(root,'characterPanel','traveler'))
            awaitNativePage(host)
        end
        local elements=panel:GetChild('elements')
        assert(elements.visible,'dual-class release-three-act entry with ineffaCharacter=true must expose element selector')
        assert(not elements:GetChild('element2').visible and not elements:GetChild('element4').visible,
            'unapproved silent/watcher elements must stay hidden')
        if role=='defect' then
            assert(F.click(root,'characterPanel','elements/element3'))
            awaitNativePage(host)
        elseif host.characterSelection.element~='ironclad' then
            local e1=elements:GetChild('element1')
            if e1 and e1.visible then assert(F.click(root,'characterPanel','elements/element1'))
            else assert(F.click(root,'characterPanel','traveler')) end
            awaitNativePage(host)
        end
        assert(panel:GetChild('ascensionControl').visible and panel:GetChild('seedControl').visible,
            'release-three-act must expose ascension and seed controls')
    end
    assert(host.characterSelection.character=='traveler' and host.characterSelection.element==role
        and host.characterSelection.info.id==role,'formal entry must select the approved loadout '..role)
    assert(panel:GetChild('confirm'):GetChild('hit').interactable,'actual formal confirmation must be enabled')
end
local function start(host,root,role,profile,ineffaCharacter)
    role=role or 'ironclad'
    profile=profile or 'release-three-act'
    awaitNativePage(host)
    F.click(root,'menuPanel','start')
    awaitNativePage(host)
    assert(host.characterOpen and not host.run)
    selectRole(host,root,role,profile,ineffaCharacter)
    assert(not host.run,'selection must not create a Run')
    F.click(root,'characterPanel','confirm')
    awaitNativePage(host)
    assert(host.run and not(host.prologue and host.prologue:covering()) and host.mode=='node','first confirmation completes the opening and opens the blessing')
    local baseMaxHp=opening(host,root,0,profile)
    -- The real entry has no history provider. Never synthesize qualification
    -- or mistake a seeded controlled route for a persisted natural victory.
    local history=host.run.endingHistory
    if profile=='competition-two-act' then
        assert(history.known==false and history.unlocked==false and history.source=='competition-disabled')
        assert(history.readStatus=='disabled' and history.persistence=='disabled')
    else
        assert(history.known==false and history.unlocked==false)
        assert(history.readStatus=='unavailable' and history.persistence=='unavailable')
    end
    assert(host.run.campaignProfile==profile and host.run.neowStatus=='complete')
    assert(not host.map.emeraldSelection and host.historyCalls()==0)
    assert(next(history.wins)==nil and host.run.endingUnlocked==false)
    for _,key in ipairs({'ruby','emerald','sapphire'})do assert(host.run.keys[key]==false)end
    return baseMaxHp
end
local function enterBattle(host,floor)
    awaitNativePage(host)
    local nextNode=Map.available(host.map)[1]
    assert(nextNode and nextNode.floor==floor)
    local accepted,state=host.mapUI:choose(nextNode.id)
    assert(accepted and state=='selection_pending' and host.mode=='map' and host.run.phase=='map')
    -- The Act 1 Guardian's narration and two scene fades take about six seconds.
    local guardianEntry=host.run.act==1 and nextNode.type=='boss'
    awaitNativePage(host,guardianEntry and 140 or nil)
    assert(host.map.currentNodeId==nextNode.id and host.mode=='battle' and host.run.phase=='combat')
    return nextNode
end
local function fight(host,root,floor)
    local nextNode=enterBattle(host,floor)
    -- Controlled final-damage boundary; encounter construction and rewards stay real.
    for _,enemy in ipairs(host.run.combat.enemies)do enemy.hp=0 end
    assert(Run.finishCombat(host.run));host:refresh()
    awaitNativePage(host)
    assert(host.run.phase=='reward' and host.run.rewards.cards)
    if nextNode.type~='boss' then
        F.click(root,'battlePanel','continue')
        assert(host.mode=='map' and host.run.nodeFlow.complete)
    end
end
local function bossComplete(host,bossFloor,skipCard)
    local map,run=host.map,host.run
    -- Skip the intervening played rooms, retaining the actual generated map,
    -- legal path and chapter owners. Do not fabricate a chest or ending reward.
    while Map.available(map)[1].floor<bossFloor do
        assert(Map.choose(map,Map.available(map)[1].id))
    end
    run.floor,run.phase=map.floor,'map'
    run.nodeFlow={id=map.currentNodeId,floor=map.floor,type='combat',complete=true,result='victory',
        mapSeed=map.seed,mapSignature=map.sourceSignature}
    host:refresh()
    local root=host.root
    fight(host,root,bossFloor)
    local rewards=run.rewards
    local signature, generation, deck=map.sourceSignature,run.roomGeneration,#run.deck
    assert(run.phase=='reward' and map.floor==bossFloor and #Nodes.available(run,map)==0)
    host:refresh()
    assert(run.rewards==rewards and run.roomGeneration==generation,'refresh skipped battle rewards')
    F.click(root,'battlePanel','goldReward')
    assert(rewards.goldClaimed)
    F.click(root,'battlePanel','cardReward')
    assert(host.battleUI.rewardScreen=='cards')
    if skipCard then
        F.click(root,'battlePanel','skip')
        assert(not rewards.cardResolved and #run.deck==deck)
    else
        F.click(root,'battlePanel','card1')
        assert(rewards.cardResolved and #run.deck==deck+1)
    end
    assert(run.phase=='reward' and map.floor==bossFloor and host.battleUI.rewardScreen=='list')
    awaitNativePage(host)
    if bossFloor==16 and not skipCard then
        local enter=Nodes.enter
        local tried=false
        Nodes.enter=function(r,m,id)
            assert(r==run and m==map and id==Map.available(map)[1].id)
            tried=true
            return false,'test_temporary_entry_failure'
        end
        local called,reason=pcall(F.click,root,'battlePanel','continue')
        Nodes.enter=enter
        assert(called,reason)
        assert(tried and run.phase=='reward' and run.rewards==rewards and map.floor==bossFloor)
        assert(run.roomGeneration==generation and not run.pendingCombatRewards)
        awaitNativePage(host)
    end
    local button=root:GetChild('battlePanel'):GetChild('continue')
    local proceed=button.click or button:GetChild('hit').click
    if bossFloor==50 then
        F.click(root,'battlePanel','continue')
        awaitNativePage(host)
        assert(host.mode=='map' and run.act==3 and run.floor==50)
        return
    end
    assert(button:GetChild('normal'):GetChild('label').text=='前往首领宝箱')
    F.click(root,'battlePanel','continue')
    awaitNativePage(host)
    assert(run.phase=='node' and host.mode=='node' and run.floor==bossFloor+1 and map.floor==run.floor)
    assert(run.roomGeneration==generation+1 and #map.path==bossFloor-(map.firstFloor or 1)+2)
    local chest=run.nodeFlow
    assert(chest.roomKind=='boss_treasure' and chest.id==map.currentNodeId and chest.mapSignature==signature)
    assert(run.pendingCombatRewards==nil and run.rewards==nil)
    proceed()
    host:refresh()
    assert(run.nodeFlow==chest and run.roomGeneration==generation+1,'repeat Proceed reentered the boss chest')
    awaitNativePage(host)
end
local function chest(host,bossFloor,nextAct)
    local run,map=host.run,host.map
    bossComplete(host,bossFloor)
    awaitNativePage(host)
    assert(host.nodeUI:press('treasureView/chest'))
    host.nodeUI:update(2)
    awaitNativePage(host)
    assert(host.nodeUI:press('back'))
    assert(run.phase=='act_transition',
        'FORMAL_CAMPAIGN_STOPPED floor='..run.floor..' phase='..run.phase..'; Boss chest must continue the campaign')
    assert(host.mode=='node' and run.act==nextAct-1)
    local uid,gold=run.deck[1].uid,run.gold
    awaitNativePage(host)
    assert(host.nodeUI:press('confirm'))
    awaitNativePage(host)
    assert(host.run==run and host.map==map and run.act==nextAct and host.mode=='map')
    assert(run.deck[1].uid==uid and run.gold==gold)
end
local function finishAct3Ending(host)
    bossComplete(host,50)
    local endingNode=assert(Map.available(host.map)[1])
    assert(endingNode.floor==51 and endingNode.roomKind=='ending')
    assert(host.mapUI:choose(endingNode.id))
    awaitNativePage(host)
end

-- 1. Formal default release-three-act route (Geo Traveler): 3 acts -> 51/51, A0-A14 bounds, restart, defeat & settlement
local host,root,signals=fixture(false,true)
assert(start(host,root,'ironclad','release-three-act')==80)
verifyBossBadge(host,root)
assert(not host.run.characterProfile and host.run.maxHp==88,'fresh HP mini reward changes the actual maximum')
assert(#signals==2 and signals[1]=='ABYSS_BGM_STOP' and signals[2]=='ABYSS_BGM_MAP')
fight(host,root,1)
-- Floor-9 treasure retains its preparation gate and offers no sapphire key on release-three-act.
assert(host.run.endingUnlocked==false)
while Map.available(host.map)[1].floor<9 do assert(Map.choose(host.map,Map.available(host.map)[1].id))end
host.run.floor,host.run.phase=host.map.floor,'map'
host.run.nodeFlow={id=host.map.currentNodeId,floor=host.map.floor,type='combat',complete=true,result='victory',
    mapSeed=host.map.seed,mapSignature=host.map.sourceSignature}
host:refresh();awaitNativePage(host)
local treasure=assert(Map.available(host.map)[1])
local previousFlow=host.run.nodeFlow
local treasureAccepted,treasureState=host.mapUI:choose(treasure.id)
assert(treasureAccepted and treasureState=='selection_pending' and host.run.nodeFlow==previousFlow)
assert(host.pageReveal:covered(),'treasure entry must retain its preparation gate')
local early,reason=host.nodeUI:press('treasureView/chest')
assert(not early and reason=='panel_hidden' and host.run.nodeFlow==previousFlow,
    'a treasure press during preparation must not change the room')
awaitNativePage(host)
assert(host.map.currentNodeId==treasure.id and not host.run.nodeFlow.chest.opened)
assert(host.nodeUI:press('treasureView/chest'));host.nodeUI:update(2)
awaitNativePage(host)
assert(not host.run.nodeFlow.reward.sapphireKey)
for _,item in ipairs(host.run.nodeFlow.reward.items)do assert(item.kind~='sapphire' and not item.linkedSlot)end
awaitNativePage(host)
local function noVisibleKeyPromise(control)
    if control.visible==false then return end
    assert(not (control.text and control.text:find('钥匙',1,true)),'bounded campaign chest advertised a key')
    for _,child in pairs(control.children)do noVisibleKeyPromise(child)end
end
noVisibleKeyPromise(root:GetChild('nodePanel'))
assert(host.nodeUI:press('back'))
chest(host,16,2)
verifyBossBadge(host,root)
fight(host,root,18)
chest(host,33,3)
fight(host,root,35)
finishAct3Ending(host)
assert(host.run.floor==51 and host.map.floor==51 and host.run.phase=='victory' and host.mode=='victory')
assert(host.run.nodeFlow.result=='normal_victory' and host.run.act==3 and host.map.act==3 and not host.run.pendingAct)
assert(not host:advanceAct() and not Run.advanceAct(host.run),'release-three-act cannot reach Act 4')
assert(F.statValue(root,'floor')=='51 / 51')
assert(root:GetChild('menuPanel'):GetChild('title').text=='三幕冒险完成')
assert(F.resultText(root,'subtitle')=='三幕冒险已完成。本局挑战到此结束。')
assert(host.characterSelection:unlockedAscension('ironclad')==0,'seeded run must not unlock ascension')
-- Restart means a new, ephemeral run; verify A0-A14 bounds on character selection, then defeat with /51 denominator.
local completed=host.run
awaitNativePage(host)
F.click(root,'menuPanel','start');awaitNativePage(host);selectRole(host,root,'ironclad','release-three-act')
assert(host.run==completed,'selection preview cannot create a new run')
assert(host.characterSelection:setUnlockedAscension('ironclad',14)==14)
assert(host.characterSelection:setAscension(14)==14 and host.characterSelection:setAscension(15)==14,'ascension clamps to A0-A14')
assert(host.characterSelection:setAscension(0)==0)
F.click(root,'characterPanel','confirm')
awaitNativePage(host)
assert(host.run~=completed and host.run.act==1 and host.map.floor==0)
assert(not(host.prologue and host.prologue:covering()),'new-run opening completed')
opening(host,root,1,'release-three-act')
assert(host.run.neowStatus=='complete' and not host.run.endingUnlocked)
assert(host.historyCalls()==0)
enterBattle(host,1)
host.run.combat.player.hp=0
assert(Run.finishCombat(host.run));host:refresh()
awaitNativePage(host)
assert(host.mode=='defeat' and F.statValue(root,'floor')=='1 / 51')
assert(host:settle())
assert(signals[#signals-1]=='ABYSS_LOSE' and signals[#signals]=='ABYSS_BGM_STOP')
local submitted=#signals;assert(not host:settle() and #signals==submitted)
print('PASS formal release-three-act ironclad route, A0-A14 bounds, new run, defeat and settlement')

-- 2. Candidate release-three-act route (Defect / Ineffa with ineffaCharacter=true): unseeded 3 acts -> 51/51, A0->A1 unlock & one-shot ABYSS_WIN settlement
local defectHost,defectRoot,defectSignals=fixture(false,false,nil,true)
defectHost.seed=nil
assert(start(defectHost,defectRoot,'defect','release-three-act',true)==75)
assert(defectHost.run.character=='defect' and defectHost.run.relics[1]=='cracked_core')
chest(defectHost,16,2)
chest(defectHost,33,3)
finishAct3Ending(defectHost)
assert(defectHost.run.floor==51 and defectHost.run.phase=='victory' and defectHost.run.nodeFlow.result=='normal_victory')
assert(F.statValue(defectRoot,'floor')=='51 / 51' and not defectHost.run.pendingAct)
assert(F.resultText(defectRoot,'subtitle')=='伊涅芙 · 三幕冒险已完成。本局挑战到此结束。')
assert(defectHost.characterSelection:unlockedAscension('defect')==1,'clearing A0 unlocks A1 for defect')
assert(defectHost:settle() and defectSignals[#defectSignals]=='ABYSS_WIN')
assert(not defectHost:settle() and not defectHost:advanceAct() and defectHost.historyCalls()==0)
print('PASS candidate release-three-act defect route (ineffaCharacter=true) and one-shot victory settlement')

-- 3. Formal default release-three-act entry (ineffaCharacter=false) refuses defect/unavailable roles and preserves in-memory menu/exit behavior
local ui,panel,sent=fixture(false,false)
awaitNativePage(ui)
F.click(panel,'menuPanel','start')
awaitNativePage(ui)
for index=1,4 do
    local box=panel:GetChild('characterPanel'):GetChild('character'..index)
    assert(not box.visible and not box:GetChild('hit').canControllerFocus)
    assert(not box:GetChild('hit').click() and not ui.run)
end
assert(ui:selectCharacter('traveler'))
awaitNativePage(ui)
assert(not ui:selectElement('defect') and not ui:selectElement('silent') and not ui:selectElement('watcher'))
assert(ui:confirmCharacter())
opening(ui,panel,0,'release-three-act')
assert(ui.run.campaignProfile=='release-three-act' and not ui.run.characterProfile)
assert(ui.run.campaign and ui.run.act==1 and #sent==0)
local active=ui.run
F.click(panel,'exitEntry','open')
assert(ui.menuOpen and ui.exitOpen and ui.run==active)
assert(not panel:GetChild('runMenu'):GetChild('help') and not ui:confirmExit())
F.click(panel,'runMenu','resume')
assert(not ui.exitOpen and ui.run==active,'resume means the same in-memory run, not persistence')
assert(ui:openExit())
local exit=panel:GetChild('exitPanel')
assert(exit:GetChild('message').text=='确认退出游戏？退出后本局结束，进度无法恢复。\n将进入平台结算，随后可选择离开。')
local why=exit:GetChild('whyText')
assert(why.visible and why.text=='本局仅在当前奇域会话中保留；退出奇域后无法继续。')
assert(not exit:GetChild('help') and not exit:GetChild('guide'))
assert(ui:closeExit() and ui.run==active and ui.run.phase=='map')
assert(ui:openExit() and ui:confirmExit())
assert(ui.run==active and ui.run.phase=='map' and sent[#sent]=='ABYSS_LOSE')
assert(ui.historyCalls()==0 and not ui.run.endingHistoryResult)
print('PASS formal release-three-act role guards and in-memory menu/exit')

-- 4. Explicit competition-two-act compatibility path retains single-character admission and two-act claim/skip endpoints
do
    local comp,compRoot=fixture(false,false,'competition-two-act')
    assert(start(comp,compRoot,'ironclad','competition-two-act')==80)
    -- Injected historical flags must not resurrect a source key offer at OPEN on competition-two-act.
    comp.run.endingUnlocked=true
    while Map.available(comp.map)[1].floor<9 do assert(Map.choose(comp.map,Map.available(comp.map)[1].id))end
    comp.run.floor,comp.run.phase=comp.map.floor,'map'
    comp.run.nodeFlow={id=comp.map.currentNodeId,floor=comp.map.floor,type='combat',complete=true,result='victory',
        mapSeed=comp.map.seed,mapSignature=comp.map.sourceSignature}
    comp:refresh();awaitNativePage(comp)
    assert(comp.mapUI:choose(assert(Map.available(comp.map)[1]).id))
    awaitNativePage(comp)
    assert(comp.nodeUI:press('treasureView/chest'));comp.nodeUI:update(2)
    awaitNativePage(comp)
    assert(not comp.run.nodeFlow.reward.sapphireKey)
    for _,item in ipairs(comp.run.nodeFlow.reward.items)do assert(item.kind~='sapphire' and not item.linkedSlot)end
    assert(comp.nodeUI:press('back'))
    chest(comp,16,2)
    bossComplete(comp,33)
    assert(comp.run.floor==34 and comp.run.phase=='node')
    awaitNativePage(comp)
    assert(comp.nodeUI:press('treasureView/chest'));comp.nodeUI:update(2)
    awaitNativePage(comp)
    local rewardKey
    for index,item in ipairs(comp.run.nodeFlow.reward.items)do
        if item.available then rewardKey='treasureView/rewardItem'..index;break end
    end
    assert(rewardKey,'seed must offer an implemented boss relic')
    awaitNativePage(comp)
    local stale=comp.nodeUI.actions[rewardKey].handler
    assert(comp.nodeUI:press(rewardKey))
    awaitNativePage(comp)
    assert(comp.run.floor==34 and comp.map.floor==34 and comp.run.phase=='victory' and comp.mode=='victory')
    assert(comp.run.nodeFlow.result=='boss_treasure_complete' and comp.run.ending=='two_act_complete')
    assert(comp.run.act==2 and comp.map.act==2 and not comp.run.pendingAct and not comp.run.endingHistoryResult)
    assert(not comp:advanceAct() and not Run.advanceAct(comp.run),'competition cannot reach Act3')
    assert(not stale(),'stale chest choice cannot claim twice after completion')
    assert(F.statValue(compRoot,'floor')=='34 / 34')
    assert(compRoot:GetChild('menuPanel'):GetChild('title').text=='双幕挑战完成')
    assert(F.resultText(compRoot,'subtitle')=='第一幕与第二幕已完成。本局挑战到此结束。')
    assert(comp.historyCalls()==0)

    local skipped,skipRoot,skipSignals=fixture(false,false,'competition-two-act')
    assert(start(skipped,skipRoot,'ironclad','competition-two-act')==80)
    chest(skipped,16,2);bossComplete(skipped,33,true)
    awaitNativePage(skipped)
    assert(skipped.nodeUI:press('back'))
    awaitNativePage(skipped)
    assert(skipped.run.phase=='victory' and skipped.run.ending=='two_act_complete' and skipped.run.floor==34)
    assert(F.statValue(skipRoot,'floor')=='34 / 34' and not skipped.run.pendingAct)
    assert(skipped:settle() and skipSignals[#skipSignals]=='ABYSS_WIN')
    assert(not skipped:settle() and not skipped:advanceAct() and skipped.historyCalls()==0)
end
print('PASS explicit competition-two-act compatibility path (claim & skip endpoints)')
print('FORMAL_CAMPAIGN_ENTRY_PASS 4; controlled room completions; native/natural NOT_RUN')
