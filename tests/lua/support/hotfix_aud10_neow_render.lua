local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Reveal=require('abyss_page_reveal')
local Run=require('abyss_run')
local Map=require('abyss_map')
local EventFixture=dofile('tests/helpers/act2_event_ui.lua')
local function controls()
    return F.Viewport.apply(F.control({children=F.Layout}),1280,720)
end
local function color(r,g,b,a)return {r=r,g=g,b=b,a=a}end
local root=controls()
local host
local readyChecks=0
host=F.GameUI.new(root,F.Data,F.Presentation,'click',{
    seed=42,imageSource='static',color=color,
    readNeowHistory=function()return {bossCount=0}end,
    presentationReady=function(intent)
        if intent.page~='nodePanel' then return true end
        readyChecks=readyChecks+1
        return host.nodeUI.renderRun==intent.run and host.nodeUI.nodeId==intent.nodeId
            and host.nodeUI.actions['eventView/option1']~=nil
    end,
})
local function settle()
    for _=1,25 do
        if not host.pageReveal:covered() then return true end
        assert(host:update(1/60))
        local changed,repaint=host.pageReveal:step(Reveal.intent(host),1/60)
        if changed and repaint~=false then host:refresh() end
        host.pageReveal:paint(true)
    end
    return false
end
local function countRenders(controller)
    local calls,render=0,controller.render
    function controller:render()
        calls=calls+1
        return render(self)
    end
    return function()return calls end
end

assert(settle())
local countHost=countRenders(host.nodeUI)
assert(F.start(host))
local entryRenders=countHost()
assert(host.mode=='node' and host.run.nodeFlow.event.stage=='neow_intro' and host.openingPrepared==6)
assert(settle() and readyChecks>0 and root:GetChild('nodePanel').visible)
local beforeResize=countHost()
host:resize(1440,810)
local resizeRenders=countHost()-beforeResize
assert(host.nodeUI.canvasWidth==1440 and host.nodeUI.canvasHeight==810)
assert(F.click(root,'nodePanel','eventView/option1') and host.run.nodeFlow.event.stage=='neow_blessing')

local run,map=Run.new(F.Data,42),Map.generate(F.Data,42)
assert(F.Nodes.beginNeow(run,map,{bossCount=0}))
local standalone,_,_,click=EventFixture.setup(run,map)
assert(standalone.renderRun==run and standalone.actions['eventView/option1'],'standalone constructor did not initialize')
local countStandalone=countRenders(standalone)
standalone:resize(1600,900)
local standaloneResize=countStandalone()
assert(click('eventView/option1') and run.nodeFlow.event.stage=='neow_blessing')
print(('AUD10 neow entry=%d throughPublication=%d hostResize=%d standaloneResize=%d readinessChecks=%d'):format(
    entryRenders,beforeResize,resizeRenders,standaloneResize,readyChecks))
assert(entryRenders==1 and beforeResize==2,'Neow entry rendered before the Host publication')
assert(resizeRenders==1,'enhanced staged room rendered twice in one resize')
assert(standaloneResize==1 and countStandalone()==2,'standalone room must render once on resize and once after its own command')
print('AUD10_NEOW_RENDER_PASS')
