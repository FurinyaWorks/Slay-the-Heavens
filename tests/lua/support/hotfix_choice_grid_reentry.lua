local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Choice=require('abyss_choice_ui')
local Watcher=require('abyss_watcher_cards')
local Combat=F.Combat
local data=Watcher.withFoundationCards(F.Data)
local presentation={}
for key,value in pairs(F.Presentation)do presentation[key]=value end
presentation.third_eye={name='Third Eye',text='Scry.'}
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='endDrag'}
local stage
for _,layer in ipairs(F.Layout)do if layer.name=='stage' then stage=layer end end
local choiceSpec
for _,panel in ipairs(stage.children)do if panel.name=='choicePanel' then choiceSpec=panel end end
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
local function scry(generation)
    local battle=Combat.new(data,{seed=generation,enemies={'raven_adept'},deck={'third_eye','third_eye','third_eye',
        'third_eye','third_eye','defend','defend','defend','defend'},enableStances=true})
    local uid
    for _,card in ipairs(battle.hand)do if card.cardId=='third_eye' then uid=card.uid;break end end
    assert(uid and Combat.play(battle,uid))
    return {phase='combat',combat=battle,combatGeneration=generation}
end
local function exercise(name,inject,check)
    local root=F.control(choiceSpec)
    local grid=root:GetChild('cards')
    local platform={imageSource='static',cursorEvents=cursor,color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
    local ui=Choice.new(root,presentation,'click',platform,function()return false,'fixture'end)
    local refresh=grid.RefreshItems
    local injected=false
    grid.RefreshItems=function(self,count,receive)
        return refresh(self,count,function(cell,index)
            if count>1 and not injected then
                injected=true
                inject(ui,cell)
            end
            return receive(cell,index)
        end)
    end
    assert(ui:refresh(scry(51),true))
    ui:update();ui:update()
    assert(injected)
    check(ui,grid)
    print('CHOICE_GRID_REENTRY_PASS '..name)
end

local function reenterOnBind(cell,effect)
    local hit=cell:GetChild('hit')
    local bind=hit.AddCursorEventListener
    hit.AddCursorEventListener=function(self,event,callback)
        hit.AddCursorEventListener=bind
        effect()
        return bind(self,event,callback)
    end
end

exercise('bind-teardown',function(ui,cell)
    reenterOnBind(cell,function()ui:onEngineDestroy()end)
end,function(ui,grid)
    local hit=grid.items[0]:GetChild('hit')
    assert(ui.destroyed and hit.listeners.down and not hit.listeners.up and not hit.listeners.exit and not hit.click,
        'native listener registration continued after cell retirement')
end)

exercise('title-teardown',function(ui,cell)
    local face=cell:GetChild('face')
    local get=face.GetChild
    face.GetChild=function(self,key)
        local result=get(self,key)
        if key=='name' then
            ui:onEngineDestroy()
            face.GetChild=function()error('native choice face lookup after title teardown',0)end
        end
        return result
    end
end,function(ui)assert(ui.destroyed)end)

local nextRun=scry(52)
exercise('bind-replacement',function(ui,cell)
    reenterOnBind(cell,function()
        assert(ui:refresh(nextRun,true))
        ui:update();ui:update()
    end)
end,function(ui,grid)
    assert(ui.run==nextRun and ui:presentationReady(),'old registration displaced current choice')
    local hit=grid.items[0]:GetChild('hit')
    local touch={touchId=52}
    hit.listeners.down(touch);hit.listeners.up(touch)
    assert(hit.click(touch) and ui.selected[1]==ui.cards[1].uid,'replacement cell lost its current gesture')
end)

exercise('skin-frame-teardown',function(ui,cell)
    local face=cell:GetChild('face')
    local get=face.GetChild
    face.GetChild=function(self,key)
        local result=get(self,key)
        if key=='border' then
            ui:onEngineDestroy()
            face.GetChild=function()error('native choice face lookup after frame teardown',0)end
        end
        return result
    end
end,function(ui)assert(ui.destroyed)end)
