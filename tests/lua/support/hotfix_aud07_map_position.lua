local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Layout=require('abyss_map_layout')
local host,root=F.fixture()
assert(F.start(host))
local map=host.map
local pan=320
local function setPan()
    assert(host.mapUI:setScroll(pan))
    assert(host.mapUI.scroll==pan)
end
setPan()
host:refresh()
local refreshed=host.mapUI.scroll

setPan()
assert(host:openMenu() and host:closeExit())
local afterMenu=host.mapUI.scroll

setPan()
assert(host:openMenu() and host:returnToMainMenu() and host:continueRun())
local afterTitle=host.mapUI.scroll

setPan()
assert(host:openDeck() and host:closeDeck())
local afterDeck=host.mapUI.scroll

setPan()
local room=F.Nodes.available(host.run,map)[1]
assert(host.mapUI:choose(room.id) and map.currentNodeId==room.id and host.mode=='battle')
F.win(host,root)
if host.run.rewards.goldClaimed==false then F.click(root,'battlePanel','goldReward') end
F.click(root,'battlePanel','continue')
assert(host.mode=='map')
local afterRoom=host.mapUI.scroll
local roomFocus=math.max(0,math.min(Layout.maxScroll,Layout.firstY+(room.floor-1)*F.Theme.layout.map.floorGap-Layout.focusY))
assert(afterRoom==roomFocus and afterRoom~=pan and host.mapUI.navigationEnabled)
local currentVisible=false
for slot,nodeId in pairs(host.mapUI.slots) do
    if nodeId==room.id then
        local ring=F.mapControl(root:GetChild('mapPanel'),'node'..slot):GetChild('ring')
        local ink=ring:GetChild('outline').imageColor
        local currentInk=F.Theme.color.mapCanvas.currentRing
        currentVisible=ring.visible and ink.r==currentInk.r and ink.g==currentInk.g and ink.b==currentInk.b
    end
end
assert(currentVisible,'real room advance must show the current-position circle')

local nextRoom=F.Nodes.available(host.run,map)[1]
assert(host.mapUI:choose(nextRoom.id) and host.mode~='map')
assert(host:openMenu() and root:GetChild('runMenu'):GetChild('map'):GetChild('hit').click())
assert(host.routeOpen and not host.mapUI.navigationEnabled)
setPan()
host:refresh()
local afterPreviewRefresh=host.mapUI.scroll

print(('AUD07 pan=%d refresh=%d runMenu=%d title=%d deck=%d roomFocus=%d previewRefresh=%d'):format(
    pan,refreshed,afterMenu,afterTitle,afterDeck,afterRoom,afterPreviewRefresh))
assert(refreshed==pan,'ordinary map refresh lost its pan')
assert(afterMenu==pan and afterTitle==pan,'map menu round-trip lost its pan')
assert(afterDeck==pan,'return from deck lost its pan')
assert(afterPreviewRefresh==pan,'refreshing the same route preview lost its pan')
print('AUD07_MAP_POSITION_PASS')
