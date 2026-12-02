local testStart=dofile('tests/lua/support/game_ui_fixture.lua').start
package.path = "src/lua/?.lua;build/lua/?.lua;" .. package.path
local F = dofile("tests/lua/support/game_ui_fixture.lua")
local Run = require("abyss_run")
local function setup(deck, enemies, pointer, useConstructorPositions)
    local host, root = F.fixture(nil,nil,nil,{CursorDown="down",CursorDrag="drag",CursorUp="up",
        CursorEndDrag="endDrag",CursorEnter="enter",CursorExit="exit"},nil,nil,pointer)
    assert(testStart(host))
    assert(Run.startCombat(host.run,"raven_adept_solo"))
    host.run.combat=F.Combat.new(F.Data,{deck=deck or {"defend","defend"},enemies=enemies or {"raven_adept"}})
    -- Disjoint synthetic positions let gesture scenarios address each actor.
    if not useConstructorPositions and #host.run.combat.enemies>1 then
        local step=math.min(320,900/(#host.run.combat.enemies-1))
        local first=220-step*(#host.run.combat.enemies-1)
        for i,actor in ipairs(host.run.combat.enemies) do
            if not actor.sourcePosition then actor.sourcePosition={x=first+(i-1)*step,y=0} end
        end
    end
    host:resize(1280,720); host:refresh()
    local ui, panel = host.battleUI, root:GetChild("battlePanel")
    local function event(name, kind, touch, x, y)
        local box=F.actorControl(panel,name)
        local hit=box.listeners and box or box:GetChild("hit")
        local callback=assert(hit.listeners and hit.listeners[kind], name.."/"..kind)
        local k=math.min(ui.canvasWidth/1280,ui.canvasHeight/720)
        local dx,dy=0,0
        if hit~=box and type(name)=="string" and name:match("^enemy%d+$") then dx,dy=hit.x or 0,hit.y or 0 end
        x,y=x or (box.x or 0)+dx,y or (box.y or 0)+dy
        return callback({touchId=touch,GetUIPos=function() return ui.canvasWidth/2+x*k,ui.canvasHeight/2+y*k end})
    end
    local function tap(name,touch)
        event(name,"down",touch)
        local box=F.actorControl(panel,name)
        local hit=box.listeners and box or box:GetChild("hit")
        -- Physical Up is a no-op on controls without an Up listener.
        if hit.listeners and hit.listeners.up then event(name,"up",touch) end
        event(name,"click",touch)
    end
    local function drain()
        for _=1,400 do if not ui.busy and not host.motion.deathReveal then return end; host:update(0.05) end
        assert(not ui.busy and not host.motion.deathReveal,"feedback remained stuck")
    end
    local function openCloseDeck()
        assert(root:GetChild("deckEntry"):GetChild("open"):GetChild("hit").click({touchId=8}))
        assert(host.deckUI.visible and ui.gesture==nil)
        assert(root:GetChild("deckPanel"):GetChild("close"):GetChild("hit").click({touchId=8}))
        assert(not host.deckUI.visible and ui.active)
    end
    return host,ui,panel,event,tap,drain,openCloseDeck,root
end

local function setupAtConstructorPositions(deck, enemies, pointer)
    return setup(deck, enemies, pointer, true)
end

return {F=F,Run=Run,setup=setup,setupAtConstructorPositions=setupAtConstructorPositions}
