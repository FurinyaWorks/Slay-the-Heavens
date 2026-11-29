local H=dofile('tests/helpers/act2_event_ui.lua')
local function owner()
    local run,map=H.fixture('duplicator')
    local ui,get,_,_,_,panel=H.setup(run,map)
    return ui,get,panel,setmetatable({run=run,map=map,flow=run.nodeFlow},{__mode='v'})
end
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
