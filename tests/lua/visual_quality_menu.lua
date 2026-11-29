local F=dofile('tests/lua/support/game_ui_fixture.lua')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
F.legacyPileGrid(root:GetChild('deckPanel'))
local key,calls=nil,0
local factory={
 stop=function()calls=calls+1;return true end,
 release=function()key=nil;return true end,
 create=function(value)key=value;return true end,
 readback=function(value)return value==key end,
 resume=function()return true end,
}
local host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
 seed=1,imageSource='static',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
 visualQualityDevice='mobile',visualQualityFactory=factory,
})
root.ui=host
assert(host.visualQuality.current=='B' and calls==1)
assert(F.start(host))
local run=host.run
local map=require('abyss_map')
assert(host.mapUI:choose(map.available(host.map)[1].id));host:refresh()
assert(run.phase=='combat' and host.mode=='battle')
assert(host:openMenu())
local panel=root:GetChild('runMenu')
local quality=assert(panel:GetChild('qualityPreference'))
local balanced,performance=quality:GetChild('balanced'),quality:GetChild('performance')
local function selected(option)return option:GetChild('art'):GetChild('selected').visible end
local hit=performance:GetChild('hit')
assert(balanced:GetChild('art'):GetChild('label').text=='均衡画质')
assert(performance:GetChild('art'):GetChild('label').text=='性能优先')
assert(selected(balanced) and not selected(performance))
assert(hit.click() and hit.click(),'selecting the same segment twice must remain available')
assert(host.visualQuality.current=='B' and host.visualQuality.preference=='performance' and calls==1)
assert(panel:GetChild('qualityStatus').text=='当前均衡画质，回主菜单应用')
assert(not selected(balanced) and selected(performance))
assert(host:closeExit() and not hit.click() and host.run==run and run.phase=='combat')
assert(host:openMenu() and panel:GetChild('mainMenu'):GetChild('hit').click())
assert(host.sessionPaused and host.mode=='menu' and host.run==run and run.phase=='combat')
assert(host.visualQuality.current=='C' and calls==2 and host:continueRun())
assert(host.run==run and host.mode=='battle' and calls==2)
print('VISUAL_QUALITY_MENU_PASS')
