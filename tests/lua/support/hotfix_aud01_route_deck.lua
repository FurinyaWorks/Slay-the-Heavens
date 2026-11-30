local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Reveal=require('abyss_page_reveal')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local host
local browser=F.deckBrowser()
local nativeCreate=browser.create
local cardsCreated=0
function browser.create(parent,part)
    if not part then cardsCreated=cardsCreated+1 end
    return nativeCreate(parent,part)
end
host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
    seed=1,imageSource='static',deckBrowser=browser,
    presentationReady=function(intent)
        return intent.page~='deckPanel' or not host.deckUI.pendingGrid
    end,
    color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,
})

local function settle()
    for frame=0,40 do
        if not host.pageReveal:covered() then return frame end
        assert(host:update(1/60))
        local changed,repaint=host.pageReveal:step(Reveal.intent(host),1/60)
        if changed and repaint~=false then host:refresh() end
        host.pageReveal:paint(true)
    end
    return nil
end
local function hit(panel,command)
    return root:GetChild(panel):GetChild(command):GetChild('hit')
end

assert(settle())
assert(F.start(host))
assert(settle())
assert(host.mapUI:choose(F.Nodes.available(host.run,host.map)[1].id))
assert(settle())
local run,battle=host.run,host.run.combat
assert(host.mode=='battle' and battle and host.battleUI.active)

assert(host:openMenu())
assert(hit('runMenu','map').click())
assert(settle() and host.routeOpen and host.exitOpen and not host.menuOpen)
assert(root:GetChild('mapPanel').visible and not host.mapUI.navigationEnabled and not host.battleUI.active)

local battleUpdates=0
local battleUpdate=host.battleUI.update
function host.battleUI:update(dt)
    battleUpdates=battleUpdates+1
    return battleUpdate(self,dt)
end
local elapsed=run.elapsedSeconds
assert(hit('deckEntry','open').click())
assert(host.deckUI.pendingGrid and host.pageReveal:covered() and cardsCreated==0,'fixture must use a cold paged deck')
local frames=settle()
print(('AUD01 route frames=%s deckFaces=%d battleUpdates=%d elapsedDelta=%.6f'):format(
    tostring(frames),cardsCreated,battleUpdates,run.elapsedSeconds-elapsed))
assert(frames and cardsCreated==10 and not host.deckUI.pendingGrid,'cold deck must finish preparing over route preview')
assert(run.elapsedSeconds==elapsed and battleUpdates==0 and not host.battleUI.active)
assert(root:GetChild('deckPanel').visible and host.deckUI.visible and host.routeOpen)
assert(not host.mapUI:choose('f1_l1'),'covered route accepted a room command')

assert(hit('deckPanel','close').click())
assert(settle())
assert(not host.deckUI.visible and host.routeOpen and host.exitOpen and root:GetChild('mapPanel').visible)
assert(run.elapsedSeconds==elapsed and battleUpdates==0 and not host.battleUI.active)
assert(hit('mapPanel','previewBack').click())
assert(settle())
assert(not host.routeOpen and not host.exitOpen and not host.menuOpen)
assert(not root:GetChild('mapPanel').visible and host.mode=='battle' and host.battleUI.active)
assert(host.run==run and host.run.combat==battle)
local resumedElapsed,resumedUpdates=run.elapsedSeconds,battleUpdates
assert(host:update(0.25))
assert(run.elapsedSeconds==resumedElapsed+0.25 and battleUpdates==resumedUpdates+1,'battle did not resume on return')
print('AUD01_ROUTE_DECK_PASS')
