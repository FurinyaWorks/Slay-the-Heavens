local F=dofile('tests/lua/support/game_ui_fixture.lua')
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='endDrag'}
local function command(root,panel,name)
    return root:GetChild(panel):GetChild(name):GetChild('hit')
end
local function deliver(hit,event,touch)
    local listener=hit.listeners[event]
    if listener then return listener({touchId=touch}) end
end
local function tap(hit,touch)
    deliver(hit,'down',touch)
    deliver(hit,'up',touch)
    return deliver(hit,'click',touch)
end
local staleOpens=0
local function lateClick(host,hit,touch)
    if deliver(hit,'click',touch) then
        staleOpens=staleOpens+1
        assert(host.deckUI.visible and host:closeDeck())
    else
        assert(not host.deckUI.visible)
    end
end

local host,root=F.fixture(nil,nil,nil,cursor)
assert(F.start(host))
local entry=command(root,'deckEntry','open')
assert(entry.click({touchId=1}) and host.deckUI.visible,'click-only delivery must remain legal')
assert(host:closeDeck())

deliver(entry,'down',10)
assert(host.mapUI:choose(F.Nodes.available(host.run,host.map)[1].id) and host.mode=='battle')
deliver(entry,'up',10)
lateClick(host,entry,10)

deliver(entry,'down',11)
deliver(entry,'up',11)
assert(host:openMenu() and command(root,'runMenu','map').click())
assert(host.routeOpen and host.mode=='battle')
lateClick(host,entry,11)
assert(tap(entry,12) and host.deckUI.visible,'fresh touch on route preview must still open the deck')
assert(host:closeDeck())
assert(command(root,'mapPanel','previewBack').click() and not host.routeOpen)
assert(entry.click() and host:closeDeck(),'anonymous click-only delivery must survive the stale touch')

local function tapSurvivesForeignRelease()
    local foreign={touchId=14}
    deliver(entry,'down',13)
    deliver(entry,'up',14)
    assert(not entry.click(foreign),'foreign touch triggered or took ownership of the deck')
    deliver(entry,'up',13)
    assert(deliver(entry,'click',13) and host:closeDeck())
    assert(not deliver(entry,'click',13),'a consumed tap opened the deck twice')
    deliver(entry,'down',15)
    deliver(entry,'endDrag',15)
    deliver(entry,'up',15)
    assert(not deliver(entry,'click',15),'drag cancellation reopened the deck')
end

local neow,neowRoot=F.fixture(nil,nil,nil,cursor,false,nil,{
    readNeowHistory=function()return {bossCount=0}end,
})
assert(F.start(neow) and neow.mode=='node' and neow.run.nodeFlow.event.stage=='neow_intro')
entry=command(neowRoot,'deckEntry','open')
deliver(entry,'down',20)
deliver(entry,'up',20)
local option=neowRoot:GetChild('nodePanel'):GetChild('eventView'):GetChild('option1'):GetChild('hit')
assert(tap(option,21) and neow.mode=='node' and neow.run.nodeFlow.event.stage=='neow_blessing')
lateClick(neow,entry,20)
assert(tap(entry,22) and neow:closeDeck())

local clickOnly,clickRoot=F.fixture()
assert(F.start(clickOnly))
entry=command(clickRoot,'deckEntry','open')
assert(entry.click({touchId=30}) and clickOnly:closeDeck())
print(('AUD11 staleDeckOpens=%d across map-to-battle, battle-to-preview, and same-room stage'):format(staleOpens))
assert(staleOpens==0,'the deck HUD accepted a touch from an older page')
entry=command(root,'deckEntry','open')
tapSurvivesForeignRelease()
print('AUD11_DECK_INPUT_PASS')
