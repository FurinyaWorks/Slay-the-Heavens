local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Run=require('abyss_run')
local settlements=0
local host,root=F.fixture(nil,function()settlements=settlements+1;return true end,nil,{CursorDown='down',CursorUp='up'},nil,nil,{readNeowHistory=function()return {bossCount=0}end})
local function enterBattle()
    assert(F.start(host))
    for _,button in ipairs({'option1','option2','option1'})do
        assert(F.click(root,'nodePanel','eventView/'..button))
    end
    assert(host.mapUI:choose(F.Nodes.available(host.run,host.map)[1].id))
    return setmetatable({run=host.run,map=host.map,battle=host.run.combat},{__mode='v'})
end
local function retired(old,reason)
    if pcall(collectgarbage,'collect') then
        collectgarbage('collect')
        print(('AUD08 %s reachable run=%s map=%s battle=%s'):format(reason,tostring(old.run~=nil),
            tostring(old.map~=nil),tostring(old.battle~=nil)))
        assert(not old.run and not old.map and not old.battle,reason..' retained retired game objects')
    end
    assert(host.mapUI.observedMap~=old.map or old.map==nil)
    assert(host.nodeUI.renderRun~=old.run or old.run==nil)
    assert(host.nodeUI.renderMap~=old.map or old.map==nil)
end
local abandoned=enterBattle()
assert(host:openMenu() and host:returnToMainMenu())
assert(host:continueRun() and host.run==abandoned.run and host.map==abandoned.map)
assert(host.run.combat==abandoned.battle and host.battleUI.active)
local menuHit=root:GetChild('exitEntry'):GetChild('open'):GetChild('hit')
menuHit.listeners.down({touchId=73})
assert(host:openMenu() and host:requestNavigation('abandon'))
local panel=root:GetChild('mapPanel')
local hide=panel.SetVisible
local reentered,nested
function panel:SetVisible(value)
    hide(self,value)
    if not value and not reentered then
        reentered=true
        local confirm=root:GetChild('exitPanel'):GetChild('confirm'):GetChild('hit')
        confirm.listeners.down({touchId=74});confirm.listeners.up({touchId=74})
        nested=confirm.click({touchId=74})
        host:refresh()
        assert(not host.run and not host.map and not root:GetChild('battlePanel').visible,
            'native refresh republished the retired battle')
    end
end
assert(host:confirmNavigation())
assert(reentered and not nested and settlements==0,'native setter confirmed the same abandonment twice')
panel.SetVisible=hide
assert(host.run==nil and host.mode=='menu')
retired(abandoned,'abandon')
menuHit.listeners.up({touchId=73})
assert(not menuHit.click({touchId=73}) and not host.exitOpen,'retired press opened the title menu')

local ended=enterBattle()
for _=1,40 do
    if host.run.phase~='combat' then break end
    assert(Run.endTurn(host.run))
end
host:refresh()
assert(host.mode=='defeat' and F.start(host))
assert(host.mode=='node' and host.run~=ended.run)
retired(ended,'replacement')
print('AUD08_RUN_RETIREMENT_PASS')
