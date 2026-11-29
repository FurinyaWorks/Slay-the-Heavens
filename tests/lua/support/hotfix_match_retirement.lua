local H=dofile('tests/helpers/act2_event_ui.lua')
local Theme=require('abyss_theme')
local function resolvingMatch()
    local run,map=H.fixture('match_game')
    local ui,get,shown,click=H.setup(run,map)
    assert(click('eventView/option1'));assert(click('eventView/option1'))
    local slots={}
    local first,second
    for i,card in ipairs(run.nodeFlow.event.board)do
        local previous=slots[card.sourceCardId]
        if previous then first,second=previous,i;break end
        slots[card.sourceCardId]=i
    end
    assert(first and second)
    assert(click('pickerView/forgeGrid/card'..first));assert(click('pickerView/forgeGrid/card'..second))
    return run,map,ui,get,shown,click
end
local run,map,ui,get,shown,click=resolvingMatch()
local before=H.snapshot(run)
local original=H.Hooks.onObtainCard
local refused=0
H.Hooks.onObtainCard=function()refused=refused+1;return false,'match_late_refusal'end
ui:update(2)
H.Hooks.onObtainCard=original
H.eq(refused,1);H.same(run,before)
assert(shown('pickerView/matchRetry'),'a failed Match must expose its retry before retirement')
local weak=setmetatable({run=run,map=map},{__mode='v'})
ui:retireRun();run,map=nil,nil
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    assert(not weak.run and not weak.map,'failed Match retry retained retired game objects')
    print('MATCH_RETRY_NATIVE_GC_PASS')
end
assert(ui.run==nil and ui.map==nil and ui.actions['pickerView/matchRetry']==nil)

local replacement,replacementMap=H.fixture('duplicator',{{uid=7,cardId='strike'}})
ui.run,ui.map=replacement,replacementMap
ui:setVisible(true);ui:render()
assert(click('eventView/option1'));assert(click('pickerView/card1'))
assert(shown('pickerView/target') and get('pickerView/label').text:find('复制'))
local values=Theme.layout.nativeNode.picker.label
H.eq(get('pickerView/label').x,values[1]);H.eq(get('pickerView/label').y,values[2])
for i=1,12 do assert(not shown('pickerView/forgeGrid/card'..i..'/matchBack')) end
assert(not shown('pickerView/matchRetry'))
local reentered
run,map,ui,get=resolvingMatch()
weak=setmetatable({run=run,map=map},{__mode='v'})
local normal=get('pickerView/matchRetry'):GetChild('normal')
local show=normal.SetVisible
refused=0
H.Hooks.onObtainCard=function()refused=refused+1;return false,'match_late_refusal'end
function normal:SetVisible(visible)
    self.SetVisible=show
    show(self,visible)
    reentered=true
    ui:render();ui:update(2)
end
ui:retireRun();run,map=nil,nil
H.Hooks.onObtainCard=original
assert(reentered,'the native hide setter did not reenter retirement')
H.eq(refused,0)
if pcall(collectgarbage,'collect') then
    collectgarbage('collect')
    assert(not weak.run and not weak.map,'reentered Match retained retired game objects')
    print('MATCH_RETRY_REENTRANT_GC_PASS')
end
print('MATCH_RETRY_RETIREMENT_PASS')
