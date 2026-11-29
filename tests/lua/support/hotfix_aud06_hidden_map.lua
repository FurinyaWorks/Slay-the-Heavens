local F=dofile('tests/lua/support/game_ui_fixture.lua')
local host,root=F.fixture()
assert(F.start(host) and host.mapUI.navigationEnabled)
local run,map=host.run,host.map
assert(host:openMenu())
assert(host:returnToMainMenu())
assert(host.sessionPaused and host.mode=='menu')
assert(not root:GetChild('mapPanel').visible and not host.mapUI.navigationEnabled)

local mapRenders=0
local render=host.mapUI.render
function host.mapUI:render()
    mapRenders=mapRenders+1
    return render(self)
end

assert(host:requestNavigation('abandon'))
assert(host.exitOpen and root:GetChild('exitPanel').visible)
assert(not root:GetChild('mapPanel').visible)
assert(host:closeExit())
assert(not host.exitOpen and not root:GetChild('mapPanel').visible)
local pausedRenders=mapRenders
host.mapUI:setNavigationEnabled(false)
local hiddenDisableRenders=mapRenders-pausedRenders
print(('AUD06 paused abandon/cancel mapRenders=%d hiddenDisableRenders=%d'):format(pausedRenders,hiddenDisableRenders))
assert(pausedRenders==0,'abandon confirmation and cancel must leave the hidden map projection alone')
assert(hiddenDisableRenders==0,'disabled hidden controller must defer paint')
assert(host.run==run and host.map==map and not host.mapUI.navigationEnabled)

assert(host:continueRun())
assert(root:GetChild('mapPanel').visible and host.mapUI.navigationEnabled and mapRenders>0)
assert(host.mapUI:choose(F.Nodes.available(run,map)[1].id))
assert(host.mode=='battle' and run.phase=='combat')
print('AUD06_HIDDEN_MAP_PASS')
