local H=dofile('tests/helpers/act2_event_ui.lua')
local function owner()
    local run,map=H.fixture('duplicator')
    local ui,get,_,_,_,panel=H.setup(run,map)
    return ui,get,panel,setmetatable({run=run,map=map,flow=run.nodeFlow},{__mode='v'})
end
local function invalid(control)
    rawset(control,'alive',false)
    for _,key in ipairs({'GetChild','SetVisible','SetLocalScale','GetChildren'})do
        control[key]=function()error(key..' on invalid object')end
    end
end
local raised={}
local stale={}
for round=1,10 do
    local ui,get,root,old=owner()
    local eventView=root:GetChild('eventView')
    local box=get('eventView/option1')
    local hit=box:GetChild('hit')
    local replay=ui.actions['eventView/option1'].handler
    stale[round]={replay,hit,old}
    hit:emit('down',round)
    invalid(eventView);invalid(box);invalid(hit)
    for _,name in ipairs({'up','exit','click'})do
        local ok,result=pcall(hit.emit,hit,name,round)
        if not ok then raised[#raised+1]=name..': '..tostring(result) end
        assert(not ok or not result,'dead native gesture committed')
    end
    local ok,result=pcall(replay)
    if not ok then raised[#raised+1]='action: '..tostring(result) end
    assert(not ok or not result,'dead native action committed')
    invalid(root)
    if ui.onEngineDestroy then ui:onEngineDestroy() end
end
assert(#raised==0,table.concat(raised,'\n'))
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    for _,entry in ipairs(stale) do
        local old=entry[3]
        assert(not old.run and not old.map and not old.flow,'destroyed node action retained retired owner')
    end
end
for round,entry in ipairs(stale) do
    local replay,hit=entry[1],entry[2]
    assert(not replay())
    assert(pcall(hit.emit,hit,'up',round))
    assert(pcall(hit.emit,hit,'exit',round))
    assert(not hit:emit('click',round))
end
print('AUD15_NODE_RETIREMENT_PASS native destruction=10')

do
    local ui,get,root=owner()
    local box=get('eventView/option1')
    local hit,normal=box:GetChild('hit'),box:GetChild('normal')
    hit:emit('enter',1)
    local show=normal.SetVisible
    normal.SetVisible=function(control,visible)
        show(control,visible)
        invalid(root);invalid(box);invalid(hit);invalid(normal)
        ui:onEngineDestroy()
    end
    local ok,why=pcall(hit.emit,hit,'exit',1)
    assert(ok,why)
end

do
    local F=dofile('tests/lua/support/game_ui_fixture.lua')
    local Run,Map,Nodes=require('abyss_run'),require('abyss_map'),require('abyss_nodes')
    local spec
    for _,layer in ipairs(F.Layout)do
        for _,panel in ipairs(layer.children or {})do
            if panel.name=='nodePanel' then spec=panel end
        end
    end
    local run,map=Run.new(F.Data,42),Map.generate(F.Data,42)
    local first=Map.available(map)[1]
    for _,node in ipairs(map.nodes)do if node.id==first.id then node.type='camp' end end
    assert(Nodes.enter(run,map,first.id))
    local panel=F.control(assert(spec))
    local ui=H.UI.new(panel,run,map,F.Presentation,'click',nil,
        {enhancedRooms=true,imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end})
    assert(ui:press('campView/forge'))
    local picker=panel:GetChild('pickerView')
    local grid=picker:GetChild('forgeFit')
    if not grid.itemCount or grid.itemCount<=1 then grid=picker:GetChild('forgeScroll') end
    assert(grid.itemCount>1,'expected full camp-grid request')
    local lateRefresh,cell=grid.refreshCallback,grid.items[0]
    invalid(panel);invalid(grid);invalid(cell)
    ui:onEngineDestroy()
    local ok,why=pcall(lateRefresh,cell,grid.indexBase)
    assert(ok,why)
end
print('AUD15_NODE_REENTRY_PASS')

do
    local ui,get,root=owner()
    local box=get('eventView/option1')
    local hit=box:GetChild('hit')
    hit:emit('enter',1)
    local getter,count,fired=box.GetChild,0,false
    box.GetChild=function(control,name)
        local found=getter(control,name)
        if name=='hover' then
            count=count+1
            if count==2 then
                fired=true
                invalid(root);invalid(box);invalid(hit);invalid(found)
                ui:onEngineDestroy()
            end
        end
        return found
    end
    local ok,why=pcall(hit.emit,hit,'exit',1)
    assert(fired,'frame lookup did not reach the retirement callback')
    assert(ok,why)
end

do
    local ui,get=owner()
    local box=get('eventView/option1')
    local hit=box:GetChild('hit')
    hit:emit('enter',1)
    local getter=box.GetChild
    box.GetChild=function()error('real native lookup failure')end
    local ok,why=pcall(hit.emit,hit,'exit',1)
    assert(not ok and tostring(why):find('real native lookup failure',1,true),'native errors were hidden')
    box.GetChild=getter
    hit:emit('enter',2)
    ui:retireRun()
end

local function retireFailedMatch()
    local run,map=H.fixture('match_game')
    local ui,get,shown,click=H.setup(run,map)
    assert(click('eventView/option1'));assert(click('eventView/option1'))
    local seen,pair={},nil
    for index,card in ipairs(run.nodeFlow.event.board)do
        if seen[card.cardId] then pair={seen[card.cardId],index};break end
        seen[card.cardId]=index
    end
    assert(pair,'Match has no pair')
    assert(click('pickerView/forgeGrid/card'..pair[1]))
    assert(click('pickerView/forgeGrid/card'..pair[2]))
    local original=H.Hooks.onObtainCard
    H.Hooks.onObtainCard=function()return false,'controlled Match failure'end
    ui:update(2)
    H.Hooks.onObtainCard=original
    assert(shown('pickerView/matchRetry'),'failed Match retry was not reached')
    ui:setVisible(false);ui:setVisible(true)
    assert(shown('pickerView/matchRetry'),'temporary cover lost the failed pair')
    local retry=ui.actions['pickerView/matchRetry'].handler
    local weak=setmetatable({run=run,map=map,flow=run.nodeFlow},{__mode='v'})
    ui:retireRun()
    assert(ui.run==nil and ui.map==nil and ui.view==nil)
    assert(not retry(),'retired Match retry committed')
    return ui,weak,retry
end
local retiredMatch,matchOwner,oldRetry=retireFailedMatch()
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    assert(next(matchOwner)==nil,'failed Match retry retained its retired Run, Map or flow')
end
assert(retiredMatch.run==nil and not oldRetry())
print('AUD15_FAILED_MATCH_RETIREMENT_PASS')

do
    local run,map=H.fixture('match_game')
    local ui,get,shown,click=H.setup(run,map)
    assert(click('eventView/option1'));assert(click('eventView/option1'))
    assert(shown('pickerView/forgeGrid/card1/matchBack'))
    assert(not get('pickerView/forgeGrid/card1/name').visible)
    ui:retireRun()
    local nextRun,nextMap=H.fixture('match_game')
    ui.run,ui.map=nextRun,nextMap
    ui:setVisible(true);ui:render()
    assert(click('eventView/option1'));assert(click('eventView/option1'))
    assert(shown('pickerView/forgeGrid/card1/matchBack'))
    assert(click('pickerView/forgeGrid/card1'))
    assert(not shown('pickerView/forgeGrid/card1/matchBack'))
    for _,name in ipairs({'name','description'})do
        local path='pickerView/forgeGrid/card1/'..name
        assert(shown(path),'new Match inherited concealed '..name..' from retired Match')
        assert(get(path).text~='','new Match revealed an empty '..name)
    end
    ui:retireRun()
end
print('AUD15_MATCH_HOST_REUSE_PASS')

do
    local ui,get,root=owner()
    local box=get('eventView/option1')
    local hit,hover=box:GetChild('hit'),box:GetChild('hover')
    hit:emit('enter',10)
    hit:emit('down',10)
    ui:retireRun()
    ui.run,ui.map=H.fixture('duplicator')
    ui:setVisible(true)
    ui:render()
    assert(get('eventView/option1')==box and box:GetChild('hit')==hit)
    hit:emit('enter',20)
    assert(hover.visible,'replacement pointer did not hover the reused control')

    -- Every native liveness walk starts at the root. Count it as a read,
    -- even if the callback returns before reaching the first GetChild.
    local reads,writes=0,0
    setmetatable(root,{__index=function(_,name)
        if name=='alive' then reads=reads+1 end
    end})
    local scale=box.SetLocalScale
    box.SetLocalScale=function(control,...)
        writes=writes+1
        return scale(control,...)
    end
    hit:emit('up',10)
    hit:emit('exit',10)
    assert(reads==0 and writes==0 and hover.visible,
        ('retired pointer reached replacement UI: %d reads, %d writes, hover=%s'):format(reads,writes,tostring(hover.visible)))
    hit:emit('exit',20)
    assert(reads>0 and writes>0 and not hover.visible,'current pointer could not exit')
    hit:emit('enter',10)
    assert(hover.visible,'replacement could not reuse a retired touch ID')
    hit:emit('exit',10)
    assert(not hover.visible,'replacement reused-ID hover could not exit')

    hit:emit('enter',10)
    hit:emit('down',10)
    hit:emit('enter',20)
    hit:emit('exit',20)
    assert(box:GetChild('pressed').visible,'secondary Exit cancelled the current press')
    hit:emit('up',10)
    assert(hover.visible,'secondary Exit stole hover from the pressed pointer')
    hit:emit('exit',10)
    assert(not hover.visible,'current pointer left its hover stuck after release')
end
print('AUD15_REUSED_NODE_POINTER_PASS')

do
    local run,map=H.fixture('duplicator')
    local ui,get,_,click=H.setup(run,map)
    assert(click('eventView/option1') and ui.pageCount>=2)
    local from,to=get('pickerView/card3/hit'),get('pickerView/card1/hit')
    from.listeners.down({touchId=14,GetUIPos=function()return 300,0 end})
    to.listeners.up({touchId=14,GetUIPos=function()return 100,0 end})
    assert(ui.pickPage==2,'current cross-cell swipe did not reach the next picker page')
    assert(not to:emit('click',14) and not ui.selected,'swipe became a card selection')
    to.listeners.down({touchId=15,GetUIPos=function()return 100,0 end})
    to:emit('exit',15)
    from.listeners.up({touchId=15,GetUIPos=function()return 300,0 end})
    assert(ui.pickPage==1,'leaving the source cell cancelled the active row swipe')
    assert(not from:emit('click',15) and not ui.selected,'cross-cell release selected a card')
end
print('AUD15_CURRENT_CROSS_CELL_SWIPE_PASS')
