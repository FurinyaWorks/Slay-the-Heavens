local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Choice=require('abyss_choice_ui')
local Watcher=require('abyss_watcher_cards')
local Combat=F.Combat
local data=Watcher.withFoundationCards(F.Data)
local presentation={}
for key,value in pairs(F.Presentation)do presentation[key]=value end
presentation.third_eye={name='Third Eye',text='Scry.'}
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='endDrag'}
local function expectNoRetiredObjects(old,reason)
    if not pcall(collectgarbage,'collect') then return end
    collectgarbage('collect')
    if old.run or old.battle or old.pending or old.card then
        error(('AUD15 %s retained run=%s battle=%s pending=%s card=%s'):format(reason,tostring(old.run~=nil),
            tostring(old.battle~=nil),tostring(old.pending~=nil),tostring(old.card~=nil)))
    end
end
local stage
for _,layer in ipairs(F.Layout)do if layer.name=='stage' then stage=layer end end
local choiceSpec
for _,panel in ipairs(stage.children)do if panel.name=='choicePanel' then choiceSpec=panel end end
local staticChoiceSpec=choiceSpec
choiceSpec=Combat.copy(assert(choiceSpec))
local hasGrid=false
for _,control in ipairs(choiceSpec.children)do
    if control.name=='cards' then hasGrid=true end
end
if not hasGrid then
    for _,control in ipairs(choiceSpec.children)do
        if control.name=='card1' or control.name=='card2' then
            control.name=control.name:gsub('card','option')
        end
    end
    choiceSpec.children[#choiceSpec.children+1]={name='cards',kind='grid',visible=false,size={780,640},
        grid={columns=5,horizontal=false,itemSize={150,210},spacing={27,8},padding={4,4,24,24}},itemTemplate='AbyssDeckCard'}
end
local root=F.control(choiceSpec)
local grid=root:GetChild('cards')
local commits=0
local platform={imageSource='static',cursorEvents=cursor,color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
local onCommit=function() return false,'fixture' end
local ui=Choice.new(root,presentation,'click',platform,function(...)
    commits=commits+1
    return onCommit(...)
end)
local function scry(generation)
    local battle=Combat.new(data,{seed=generation,enemies={'raven_adept'},deck={'third_eye','third_eye','third_eye',
        'third_eye','third_eye','defend','defend','defend','defend'},enableStances=true})
    local uid
    for _,card in ipairs(battle.hand)do if card.cardId=='third_eye' then uid=card.uid;break end end
    assert(uid and Combat.play(battle,uid))
    return {phase='combat',combat=battle,combatGeneration=generation}
end
local function publish(generation)
    local run=scry(generation)
    assert(ui:refresh(run,true))
    ui:update();ui:update()
    assert(ui:presentationReady())
    return run
end
local function previous(generation,touch,delayed)
    local run=publish(generation)
    local hit=grid.items[0]:GetChild('hit')
    local event={touchId=touch}
    if delayed then hit.listeners.down(event);hit.listeners.up(event) end
    local old=setmetatable({run=run,battle=run.combat,pending=run.combat.pendingScry,card=ui.cards[1]},{__mode='v'})
    return old,hit,grid.refreshCallback
end
local function exercise(delayed)
    local previousRounds={}
    for round=1,10 do
        local generation=round*2-1
        local old,hit,oldRefresh=previous(generation,generation,delayed)
        previousRounds[round]={old,hit}
        local replacement=publish(generation+1)
        assert(hit==grid.items[0]:GetChild('hit'),'choice should reuse the physical cell')
        oldRefresh(grid.items[0],grid.indexBase)
        oldRefresh=nil
        expectNoRetiredObjects(old,'cross-battle replacement')
        if delayed then
            hit.listeners.up({touchId=generation})
            hit.listeners.exit({touchId=generation})
            assert(not hit.click({touchId=generation}) and #ui.selected==0 and ui.run==replacement)
        end
        local live={touchId=generation+1}
        hit.listeners.down(live)
        hit.listeners.up({touchId=generation})
        hit.listeners.exit({touchId=generation})
        hit.listeners.up(live)
        assert(hit.click(live) and #ui.selected==1)
        ui:close()
    end
    for _,previousRound in ipairs(previousRounds) do expectNoRetiredObjects(previousRound[1],'ten completed rounds') end
end
exercise(false)
print('AUD15_CHOICE_CONTROL_PASS rounds=10')
exercise(true)

publish(21)
local recycleHit=grid.items[0]:GetChild('hit')
local recycleTouch={touchId=21}
recycleHit.listeners.down(recycleTouch);recycleHit.listeners.up(recycleTouch)
assert(grid:recycle(0,grid.indexBase+1):GetChild('hit')==recycleHit)
assert(not recycleHit.click(recycleTouch) and #ui.selected==0)
recycleHit.listeners.down(recycleTouch);recycleHit.listeners.up(recycleTouch)
assert(recycleHit.click(recycleTouch) and ui.selected[1]==ui.cards[2].uid)
ui:close()

local run=publish(23)
local current=grid.items[0]
local face=current:GetChild('face')
local show,currentLookup=current.SetVisible,face.GetChild
local replacement=scry(24)
current.SetVisible=function(control,visible)
    show(control,visible)
    current.SetVisible=show
    assert(ui:refresh(replacement,true))
    face.GetChild=function()error('superseded cell painted after reentrant replacement')end
end
local received,receiveError=pcall(grid.recycle,grid,0,grid.indexBase)
face.GetChild=currentLookup
assert(received,receiveError)
assert(ui.run==replacement and ui.run~=run)
ui:update();ui:update()
assert(ui:presentationReady())
local showGrid=grid.SetVisible
local nextRun=scry(25)
grid.SetVisible=function(control,visible)
    showGrid(control,visible)
    if not visible then
        grid.SetVisible=showGrid
        assert(ui:refresh(nextRun,true))
        ui:update();ui:update()
    end
end
ui:close()
assert(ui.run==nextRun and ui.visible and root.visible,'superseded close hid the replacement view')
assert(grid.itemCount==#ui.cards and ui:presentationReady(),'superseded close cleared the replacement cells')
ui:close()

local function closeDuringRegistration()
    platform.presentationPage=nil
    ui:close()
end
platform.presentationPage=closeDuringRegistration
assert(pcall(ui.refresh,ui,scry(26),true) and not ui.visible)
publish(27)
platform.presentationPage=closeDuringRegistration
assert(pcall(grid.recycle,grid,0,grid.indexBase) and not ui.visible)
publish(28)
platform.presentationPage=closeDuringRegistration
assert(pcall(ui.setPresentation,ui,presentation) and not ui.visible)

local function repaintReentry(destroy)
    publish(29)
    local face=grid.items[0]:GetChild('face')
    local art=face:GetChild('art')
    local oldHit=grid.items[0]:GetChild('hit')
    local event={touchId=29}
    oldHit.listeners.down(event);oldHit.listeners.up(event)
    local successor=scry(30)
    local replaced=false
    local staleWrites=0
    local setImage,setSize,setPosition=art.SetImage,art.SetSizeDelta,art.SetAnchoredPosition
    art.SetSizeDelta=function(control,...)
        if replaced then staleWrites=staleWrites+1 end
        return setSize(control,...)
    end
    art.SetAnchoredPosition=function(control,...)
        if replaced then staleWrites=staleWrites+1 end
        return setPosition(control,...)
    end
    art.SetImage=function(control,...)
        setImage(control,...)
        art.SetImage=setImage
        grid.destroyOnRefresh=destroy
        assert(ui:refresh(successor,true))
        ui:update();ui:update()
        assert(ui.run==successor and ui:presentationReady())
        assert(face.alive~=destroy)
        replaced=true
    end
    local painted,why=pcall(grid.recycle,grid,0,grid.indexBase)
    assert(replaced and painted,why)
    assert(staleWrites==0,'superseded art paint wrote geometry after replacement')
    art.SetSizeDelta,art.SetAnchoredPosition=setSize,setPosition
    assert(not oldHit.click(event) and #ui.selected==0)
    local hit=grid.items[0]:GetChild('hit')
    local live={touchId=30}
    hit.listeners.down(live);hit.listeners.up(live)
    assert(hit.click(live) and ui.run==successor and ui.selected[1]==ui.cards[1].uid)
    grid.destroyOnRefresh=false
    ui:close()
end
repaintReentry(true)
repaintReentry(false)

local function bodyReentry(destroy)
    publish(35)
    local cell=grid.items[0]
    local label=cell:GetChild('face'):GetChild('label')
    local successor=scry(36)
    local replaced=false
    local staleWrites=0
    local setSize,setPosition=label.SetSizeDelta,label.SetAnchoredPosition
    label.SetAnchoredPosition=function(control,...)
        if replaced then staleWrites=staleWrites+1 end
        return setPosition(control,...)
    end
    label.SetSizeDelta=function(control,...)
        setSize(control,...)
        label.SetSizeDelta=setSize
        grid.destroyOnRefresh=destroy
        assert(ui:refresh(successor,true))
        ui:update();ui:update()
        assert(ui.run==successor and ui:presentationReady())
        assert(label.alive~=destroy)
        replaced=true
    end
    local painted,why=pcall(grid.recycle,grid,0,grid.indexBase)
    assert(replaced and painted,why)
    assert(staleWrites==0,'superseded body paint wrote geometry after replacement')
    label.SetAnchoredPosition=setPosition
    local hit=grid.items[0]:GetChild('hit')
    local event={touchId=36}
    hit.listeners.down(event);hit.listeners.up(event)
    assert(hit.click(event) and ui.run==successor and ui.selected[1]==ui.cards[1].uid)
    grid.destroyOnRefresh=false
    ui:close()
end
bodyReentry(true)
bodyReentry(false)

local function skinReentry(destroy)
    publish(37)
    local face=grid.items[0]:GetChild('face')
    local cost=face:GetChild('cost')
    local halo=face:GetChild('costHalo')
    local successor=scry(38)
    local replaced=false
    local staleWrites=0
    local setCost,setHalo=cost.SetVisible,halo.SetVisible
    halo.SetVisible=function(control,...)
        if replaced then staleWrites=staleWrites+1 end
        return setHalo(control,...)
    end
    cost.SetVisible=function(control,...)
        setCost(control,...)
        cost.SetVisible=setCost
        grid.destroyOnRefresh=destroy
        assert(ui:refresh(successor,true))
        ui:update();ui:update()
        assert(ui.run==successor and ui:presentationReady())
        assert(cost.alive~=destroy)
        replaced=true
    end
    local painted,why=pcall(grid.recycle,grid,0,grid.indexBase)
    assert(replaced and painted,why)
    assert(staleWrites==0,'superseded skin paint published its cost halo')
    halo.SetVisible=setHalo
    local hit=grid.items[0]:GetChild('hit')
    local event={touchId=38}
    hit.listeners.down(event);hit.listeners.up(event)
    assert(hit.click(event) and ui.run==successor and ui.selected[1]==ui.cards[1].uid)
    grid.destroyOnRefresh=false
    ui:close()
end
skinReentry(true)
skinReentry(false)

local function confirmReentry()

    local old=publish(31)
    local successor=scry(32)
    local successorPending=successor.combat.pendingScry
    onCommit=function(kind,uids,token,generation,battle)
        assert(kind=='scry' and battle==old.combat and generation==old.combatGeneration)
        assert(Combat.chooseScry(old.combat,uids,token))
        assert(ui:refresh(successor,true))
        ui:update();ui:update()
        return true
    end
    assert(ui:confirm())
    assert(not old.combat.pendingScry and successor.combat.pendingScry==successorPending and commits==1)
    assert(ui.run==successor and ui.visible and ui:presentationReady(),'old confirm closed replacement')
    local hit=grid.items[0]:GetChild('hit')
    local currentEvent={touchId=32}
    hit.listeners.down(currentEvent);hit.listeners.up(currentEvent)
    assert(hit.click(currentEvent) and ui.selected[1]==ui.cards[1].uid)
    onCommit=function(kind,uids,token,generation,battle)
        assert(kind=='scry' and battle==successor.combat and generation==successor.combatGeneration)
        assert(uids[1]==ui.cards[1].uid)
        return Combat.chooseScry(successor.combat,uids,token)
    end
    assert(ui:confirm())
    assert(not successor.combat.pendingScry and commits==2)
end
confirmReentry()

local function confirmPublicationReentry()
    local old=publish(33)
    local pending=old.combat.pendingScry
    local successor=scry(34)
    local successorPending=successor.combat.pendingScry
    platform.presentationPage=function()
        platform.presentationPage=nil
        assert(ui:refresh(successor,true))
        ui:update();ui:update()
    end
    local accepted,reason=ui:confirm()
    assert(not accepted and reason=='stale_choice' and commits==2,'superseded confirm submitted its callback')
    assert(old.combat.pendingScry==pending and successor.combat.pendingScry==successorPending)
    assert(ui.visible and ui.run==successor and ui:presentationReady())
    local hit=grid.items[0]:GetChild('hit')
    local currentEvent={touchId=34}
    hit.listeners.down(currentEvent);hit.listeners.up(currentEvent)
    assert(hit.click(currentEvent) and ui.selected[1]==ui.cards[1].uid)
    ui:close()
end
confirmPublicationReentry()

if not hasGrid then
    local panel=F.control(staticChoiceSpec)
    local static=Choice.new(panel,presentation,'click',platform,function()error('unexpected static commit')end)
    local first=panel:GetChild('card1')
    local show=first.SetVisible
    first.SetVisible=function(control,value)
        show(control,value)
        first.SetVisible=show
        static:close()
    end
    local ok,result=pcall(static.refresh,static,scry(39),true)
    assert(ok and not result and not static.visible and not panel.visible,'dismissed static choice kept painting')
    local successor=scry(40)
    assert(static:refresh(successor,true))
    local hit=first:GetChild('hit')
    local event={touchId=40}
    hit.listeners.down(event);hit.listeners.up(event)
    assert(hit.click(event) and static.run==successor and static.selected[1]==static.cards[1].uid)
end

do
    local option=root:GetChild('option1')
    local show=option.SetVisible
    option.SetVisible=function(control,value)
        show(control,value)
        option.SetVisible=show
        ui:close()
    end
    local ok,result=pcall(ui.refresh,ui,scry(41),true)
    assert(ok and not result and not ui.visible and not root.visible,'dismissed option kept painting')
end

local function invalid(control)
    rawset(control,'alive',false)
    for _,key in ipairs({'GetChild','SetVisible','RefreshItems','SetAsLastSibling'})do
        control[key]=function()error(key..' on invalid object')end
    end
end
local old,hit,lateRefresh=previous(22,22,true)
local oldCell=grid.items[0]
invalid(root);invalid(grid);invalid(oldCell);invalid(hit)
ui:onEngineDestroy()
expectNoRetiredObjects(old,'engine destroy with the old native refresh callback retained')
lateRefresh(oldCell,grid.indexBase)
hit.listeners.up({touchId=22})
hit.listeners.exit({touchId=22})
assert(not hit.click({touchId=22}))
assert(commits==2)
print('AUD15_CHOICE_RETIREMENT_PASS control=10 delayed=10')

local function freshChoice(display)
    local panel=F.control(choiceSpec)
    local choice=Choice.new(panel,display or presentation,'click',platform,function()return false,'fixture'end)
    return choice,panel,panel:GetChild('cards')
end
for _,name in ipairs({'hit','face','uid'})do
    local choice,panel,cells=freshChoice()
    local refresh,fired=cells.RefreshItems,false
    cells.RefreshItems=function(self,amount,callback)
        if amount<=1 or fired then return refresh(self,amount,callback) end
        return refresh(self,amount,function(control,index)
            if not fired then
                local getter=control.GetChild
                control.GetChild=function(cell,key)
                    local found=getter(cell,key)
                    if key==name and not fired then
                        fired=true
                        invalid(panel);invalid(cells);invalid(cell);invalid(found)
                        choice:onEngineDestroy()
                    end
                    return found
                end
            end
            return callback(control,index)
        end)
    end
    local ok,why=pcall(function()
        assert(choice:refresh(scry(51),true))
        choice:update();choice:update()
    end)
    assert(fired,'missing native cell lookup retirement: '..name)
    assert(ok,why)
    assert(choice.run==nil and not choice.visible,'retired lookup published a new binding')
end

do
    local Art=require('abyss_card_art_runtime')
    Art.configure({imageTemplateIndex=1,containerTemplateIndex=2,
        instantiate=function()return setmetatable({alive=true},{__index=function()return function()return true end end})end,
        destroy=function(control)control.alive=false end})
    local display={}
    for id,entry in pairs(presentation)do display[id]=Combat.copy(entry)end
    local choice,_,cells=freshChoice(display)
    assert(choice:refresh(scry(52),true));choice:update();choice:update()
    assert(choice:presentationReady())
    local cell=cells.items[0]
    local face=cell:GetChild('face')
    face.children.artSamples=F.control({name='artSamples',kind='container',size={144,64}},face)
    local pool=face:GetChild('artSamples')
    for id,entry in pairs(display)do
        entry.nativeArt={runtime=true,cardId=id,slots={{image=100001,imageType='stretch',size={1,1},position={0,0},
            anchorMin={.5,.5},anchorMax={.5,.5},pivot={.5,.5},scale={1,1},rotation={0,0,0},colour={255,255,255,255}}}}
    end
    choice:setPresentation(display);Art.update()
    assert(Art.status().livePools==1 and pool.visible,'real choice art lease was not created')
    local successor=scry(53)
    local getter,nested=face.GetChild,false
    face.GetChild=function(control,name)
        local child=getter(control,name)
        if name=='artSamples' then
            face.GetChild=getter
            assert(choice:refresh(successor,true));choice:update();choice:update();Art.update()
            assert(cells.items[0]==cell and choice:presentationReady(),'new choice did not reuse and publish its cell')
            assert(Art.status().livePools==1 and pool.visible,'new choice failed to acquire its art lease')
            nested=true
        end
        return child
    end
    choice:close()
    assert(nested and choice.run==successor and choice.visible and choice:presentationReady())
    assert(Art.status().livePools==1 and pool.visible,'old close destroyed the replacement native art lease')
    choice:close()
    assert(Art.status().livePools==0,'ordinary close retained the final choice art lease')
end
print('AUD15_CHOICE_NATIVE_BOUNDARIES_PASS')
