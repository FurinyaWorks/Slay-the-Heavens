local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Map=require('abyss_map')
local routes=dofile('tests/lua/support/map_routes.lua')
local advanceShop=dofile('tests/lua/support/shop_timeline.lua')
local function enterShop(host)
    local path=routes.to(host.map,function(n)return n.type=='shop'end)
    for i=1,#path-1 do assert(Map.choose(host.map,path[i])) end
    host.run.floor=host.map.floor
    host.run.gold=10000
    assert(host.mapUI:choose(path[#path]))
end
-- Fengari has no collector controls. Inspect the actual shelf owners on that
-- runtime so preparation and quote retirement remain enforced in portable CI.
local function upvalue(fn,wanted)
    local i=1
    while true do
        local name,value=debug.getupvalue(fn,i)
        if not name or name==wanted then return value end
        i=i+1
    end
end
local function runCase(fullyOpen,paintRelic)
    local host,root=F.fixture()
    assert(F.start(host));enterShop(host)
    local ui=host.nodeUI
    host:update(1/30)
    local old=setmetatable({run=host.run,map=host.map,view=ui.view,flow=host.run.nodeFlow,
        offer=host.run.nodeFlow.cards[1]},{__mode='v'})
    local ctx=assert(upvalue(ui.retireRun,'ctx'))
    do
        local bound=upvalue(ctx.shopQuoteCurrent,'bound')
        assert(bound and bound.flow==old.flow and bound.view==old.view)
    end
    assert(next(ctx.shopSelection.entries),'the staged card has no quote')
    local oldSelect=assert(ui.actions['shopView/card1']).handler
    local oldConfirm
    if fullyOpen then
        assert(root:GetChild('nodePanel'):GetChild('merchant'):GetChild('talk'):GetChild('hit').click())
        advanceShop(host)
        assert(host:openMenu() and host:returnToMainMenu() and host:continueRun())
        local key=paintRelic and 'shopView/relic1' or 'shopView/card1'
        assert(ui.shopOpen and ui:press(key),'returning to the same shop lost the active shelf')
        if paintRelic then
            ctx.shopSelection:paint(1)
            local quote=assert(ctx.shopSelection.entries[key])
            assert(ctx.shopSelection.paintedDetailIdentity==quote.identity,
                'painted shop details must retain only the quote identity')
        end
        oldConfirm=assert(ui.actions.confirm.handler)
    end
    assert(host:openMenu() and host:requestNavigation('abandon') and host:confirmNavigation())
    assert(F.start(host));assert(host.run.nodeFlow==nil or host.run.nodeFlow.type~='shop')
    local gold=host.run.gold
    assert(not oldSelect() and (not oldConfirm or not oldConfirm()) and host.run.gold==gold)
    if pcall(collectgarbage,'collect') then
        collectgarbage('collect')
        for _,key in ipairs({'run','map','view','flow','offer'})do
            print(('AUD08 shop full=%s %s reachable=%s'):format(tostring(fullyOpen),key,tostring(old[key]~=nil)))
        end
        assert(next(old)==nil,'previous shop still owns a retired domain object')
    else
        local bound=upvalue(ctx.shopQuoteCurrent,'bound')
        local warming=upvalue(ctx.prepareShop,'warming')
        local quote=next(ctx.shopSelection.entries)
        print(('AUD08 portable shop full=%s bound=%s warming=%s quotes=%s'):format(tostring(fullyOpen),
            tostring(bound~=nil),tostring(warming~=nil),tostring(quote~=nil)))
        assert(not bound and not warming,'retired shop preparation remained bound')
        assert(not quote,'retired quotes remained in the shelf')
    end
    assert(ui.merchantRun==nil,'new run retained the previous merchant before visiting a shop')
end
runCase(false)
runCase(true)
runCase(true,true)
print('AUD08_SHOP_RETIREMENT_PASS')
