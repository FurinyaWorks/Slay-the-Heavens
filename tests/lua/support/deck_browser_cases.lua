local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Gate=require('abyss_page_reveal')
local Run=require('abyss_run')
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local cursor={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='end'}
local host
local factory=F.deckBrowser()
local nativeCreate,nativeDestroy=factory.create,factory.destroy
local created,destroyed,chunks,fail=0,0,0,false
local hitShows,rejectedHit=0,nil
function factory.create(parent,part)
    if fail then fail=false;return nil end
    if part then chunks=chunks+1 else created=created+1 end
    local control=nativeCreate(parent,part)
    if not part then
        local hit=control:GetChild('hit')
        local setVisible=hit.SetVisible
        function hit:SetVisible(visible)
            if visible then hitShows=hitShows+1 end
            if visible and self==rejectedHit then return false end
            return setVisible(self,visible)
        end
    end
    return control
end
function factory.destroy(control)
    destroyed=destroyed+1;return nativeDestroy(control)
end
local function readReady(intent)
    if intent.page~='deckPanel' then return true end
    local deck=host.deckUI
    if deck.prepareError then return false,deck.prepareError end
    return not (deck.pending or deck.pendingGrid or deck.calibrating)
end
host=F.GameUI.new(root,F.Data,F.Presentation,'click',{seed=1,imageSource='static',cursorEvents=cursor,
    deckBrowser=factory,presentationReady=readReady,
    keyEvents={KeyboardCraftspersonKey38Down='left',KeyboardCraftspersonKey39Down='right'},
    color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end})
local panel=root:GetChild('deckPanel')
local pool=panel:GetChild('pileGrid')
local deck=host.deckUI
local legacySortReads,legacySortWrites=0,0
for _,mode in ipairs({'original','type','cost'})do
    local control=panel:GetChild('sort'..mode)
    assert(not control.visible)
    local child,setVisible=control.GetChild,control.SetVisible
    function control:GetChild(name)
        legacySortReads=legacySortReads+1
        return child(self,name)
    end
    function control:SetVisible(visible)
        legacySortWrites=legacySortWrites+1
        return setVisible(self,visible)
    end
end
local function tick()
    host:update(1/60)
    local changed,repaint=host.pageReveal:step(Gate.intent(host),1/60)
    if changed and repaint~=false then host:refresh() end
    host.pageReveal:paint(true)
end
local function settle()
    for _=1,80 do
        if not host.pageReveal:covered() then return end
        tick()
    end
    error(host.pageReveal.error or 'page never settled')
end
local function tap(hit,id)
    local event={touchId=id}
    if hit.listeners.down then hit.listeners.down(event) end
    if hit.listeners.up then hit.listeners.up(event) end
    return hit.click(event)
end
local function cells()
    local byPosition,count={},0
    for _,card in ipairs(pool:GetChildren()) do
        local hit=card:GetChild('hit')
        if card.visible then
            assert(hit.raycastTarget);count=count+1
            local x,y=card.x,card.y
            assert(x%177==0 and x>=-354 and x<=354)
            assert(y==155.5 or y==-81.5)
            local slot=(y==155.5 and 0 or 5)+x/177+3
            assert(not byPosition[slot]);byPosition[slot]=card
        else assert(hit.raycastTarget==false and not hit.click({touchId=999})) end
    end
    return byPosition,count
end
local function roster(size)
    local ids={'demon_form','bash','defend','burn','heavy_blade','inflame','strike'}
    local cards={}
    for i=1,size do cards[i]={uid=1000+i,cardId=ids[(i-1)%#ids+1],upgraded=i%3==0} end
    return cards
end
settle();assert(host:start());settle();assert(F.confirmStart(host));settle()
local run=host.run
run.deck=roster(11)
local nextHit=panel:GetChild('next'):GetChild('hit')
local previousHit=panel:GetChild('previous'):GetChild('hit')
local back=panel:GetChild('pileReturn'):GetChild('hit')
local page=panel:GetChild('pageHint')
assert(host:openDeck())
assert(created==0 and page.text=='第 1/2 页 · 11 张' and deck.pendingGrid and nextHit.interactable)
assert(not previousHit.interactable and not previousHit.raycastTarget and not panel:GetChild('grid').visible)
assert(tap(back,1) and not deck.visible and created==0)
settle();assert(host:openDeck());settle()
local shown,count=cells()
assert(count==10 and created==10 and chunks==50)
assert(legacySortReads==0 and legacySortWrites==0,'official browsing repainted hidden legacy sorting chrome')
assert(hitShows==count,'new browser hits were not enabled exactly once')

local function trackHostRefresh()
    local refresh,count=host.refresh,0
    function host:refresh(...)
        count=count+1
        return refresh(self,...)
    end
    return function()
        host.refresh=refresh
        return count
    end
end

local function verifyWarmModels()
    local openRefreshes=trackHostRefresh()
    local original,definitions=F.Combat.cardDefinition,0
    F.Combat.cardDefinition=function(...)
        definitions=definitions+1
        return original(...)
    end
    local stale=shown[1]:GetChild('hit')
    stale.listeners.down({touchId=30})
    for _=1,10 do
        assert(host:closeDeck());settle()
        assert(host:openDeck());settle()
        assert(select(2,cells())==10)
    end
    assert(definitions==0,'warm permanent pages recomputed card definitions')
    assert(openRefreshes()==20,'uncovering a prepared deck repainted the Host')
    stale.listeners.up({touchId=30})
    assert(not stale.click({touchId=30}) and not deck.cardDetail)

    assert(host:closeDeck());settle()
    run.deck[1].upgraded=true
    assert(host:openDeck());settle()
    assert(definitions==1 and cells()[1]:GetChild('face'):GetChild('name').text:find('＋',1,true))
    assert(host:closeDeck());settle()
    run.deck[1].upgraded=false
    assert(host:openDeck());settle()
    assert(definitions==2)
    assert(host:closeDeck());settle()
    local printed
    for _,card in ipairs(run.data.cards.cards)do
        if card.id==run.deck[1].cardId then printed=card;break end
    end
    local cost=printed.cost
    printed.cost=cost+1
    assert(host:openDeck());settle()
    assert(definitions==4 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost+1))
    assert(host:closeDeck());settle()
    printed.cost=cost
    assert(host:openDeck());settle()
    assert(definitions==6 and cells()[1]:GetChild('face'):GetChild('cost').text==tostring(cost))
    F.Combat.cardDefinition=original
    print('DECK_WARM_MODEL_PASS',definitions)
end
verifyWarmModels()

local held=shown[1]:GetChild('hit')
local initialShows=hitShows
assert(host:closeDeck());settle()
held:SetVisible(false)
rejectedHit=held
assert(host:openDeck())
for _=1,80 do
    tick()
    if host.pageReveal.state=='failed' then break end
end
assert(deck.prepareError:find('deck browser hit visibility rejected',1,true) and hitShows==initialShows+1)
assert(not held.visible and not held.raycastTarget and not tap(held,5),'failed hit became actionable')
assert(host:recoverPage());settle()
rejectedHit=nil
local definition,recovered=F.Combat.cardDefinition,0
F.Combat.cardDefinition=function(...)
    recovered=recovered+1
    return definition(...)
end
assert(host:openDeck());settle()
F.Combat.cardDefinition=definition
assert(recovered==10,'recovering a failed native page retained its cached models')
assert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')
held.listeners.down({touchId=7})
assert(tap(nextHit,8));settle()
held.listeners.up({touchId=7})
assert(not held.click({touchId=7}) and not deck.detailPages)
shown,count=cells()
assert(count==1 and deck.pageIndex==2 and not nextHit.interactable and not nextHit.raycastTarget)
local valid=shown[1]:GetChild('hit')
assert(tap(valid,9))
assert(deck.cardDetail.instance.uid==1011)
settle();assert(deck:back());settle()
assert(deck.pageIndex==2)
local validPress={touchId=32}
valid.listeners.down(validPress)
assert(panel.keyListeners.left());settle()
valid.listeners.up(validPress)
assert(not valid.click(validPress) and deck.pageIndex==1)
assert(panel.keyListeners.right());settle()
assert(host:closeDeck());settle();assert(host:openDeck() and deck.pageIndex==2);settle()
assert(deck:setSort('type') and deck.pageIndex==1);settle()
assert(deck.setFilter==nil and page.text=='第 1/2 页 · 11 张')
assert(panel:GetChild('deckSort').visible and panel:GetChild('browserDescription').text=='这些牌将会出现在每一场战斗中。')
assert(host:closeDeck());settle()
for _,amount in ipairs({10,75})do
    run.deck=roster(amount)
    assert(host:openDeck());settle()
    local pages=math.ceil(amount/10)
    assert(deck.pageCount==pages and deck.pageIndex==1)
    for _=2,pages do assert(tap(nextHit,8));settle() end
    local _,last=cells()
    assert(last==amount-(pages-1)*10 and not nextHit.interactable)
    assert(host:closeDeck());settle()
end

assert(Run.startCombat(run,'raven_adept_solo'))
run.relics={'frozen_eye'}
run.combat.draw=roster(20)
run.combat.draw[20].costForTurn=0
run.combat.discard=roster(7)
run.combat.discard[1].cardId,run.combat.discard[1].costForTurn='body_slam',2
run.combat.player.block=6
run.combat.exhaust={}
host:refresh();settle()
local drawOpenRefreshes=trackHostRefresh()
assert(host:openDeck('draw'));settle()
assert(drawOpenRefreshes()==1,'uncovering a prepared combat pile repainted the Host')
assert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)
assert(not panel:GetChild('deckSort').visible and not panel:GetChild('rarityTip').visible)
local chrome=panel:GetChild('pileChrome')
local heading=chrome:GetChild('heading')
assert(heading.visible and heading.text=='抽牌堆' and not heading.listeners)
assert(not chrome:GetChild('drawBadge') and not chrome:GetChild('discardBadge'))
local top=cells()[1]:GetChild('face')
assert(top:GetChild('cost').text=='0' and not top:GetChild('costHalo').visible)
assert(deck:stepPage(1));settle()
assert(heading.visible and heading.text=='抽牌堆' and page.text=='第 2/2 页 · 20 张')
assert(host:closeDeck());settle();assert(host:openDeck('draw') and deck.pageIndex==2)
settle();assert(host:closeDeck());settle()
assert(host:openDeck('discard') and deck.pageIndex==1);settle()
assert(heading.visible and heading.text=='弃牌堆' and not panel:GetChild('deckSort').visible)
assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)
local face=cells()[1]:GetChild('face')
assert(face:GetChild('cost').text=='2' and face:GetChild('label').text:find('（当前 6 点）',1,true))
assert(host:closeDeck());settle()
run.combat.player.block=11
run.combat.discard[1].costForTurn=1
assert(host:openDeck('discard'));settle()
face=cells()[1]:GetChild('face')
assert(face:GetChild('cost').text=='1' and face:GetChild('label').text:find('（当前 11 点）',1,true))
assert(host:closeDeck());settle()
assert(host:openDeck('exhaust') and deck.pageCount==0);settle()
assert(heading.visible and heading.text=='消耗堆' and chrome:GetChild('empty').visible)
assert(page.text=='第 0/0 页 · 0 张' and select(2,cells())==0)
assert(not nextHit.raycastTarget and not previousHit.raycastTarget)
assert(panel:GetChild('browserDescription').text=='在这场战斗中被 消耗 的牌。')
assert(host:closeDeck());settle()
assert(created==10 and chunks==50 and destroyed==0 and #pool:GetChildren()==10)
local replacement=Run.new(F.Data,2)
host.run=replacement;host:refresh();settle()
assert(destroyed==10 and #pool:GetChildren()==0)
-- A real preparation budget may yield before reaching the failing native create.
local previousClock=factory.clock
local budgetClock=0
factory.clock=function()budgetClock=budgetClock+.005;return budgetClock end
fail=true;assert(host:openDeck());tick();tick()
assert(host.pageReveal:covered() and deck.pendingGrid and not deck.prepareError,
    'budgeted preparation must remain pending before native creation')
for _=3,80 do
    if host.pageReveal.state=='failed' then break end
    tick()
end
factory.clock=previousClock
assert(host.pageReveal.state=='failed' and deck.prepareError)
assert(host:recoverPage() and not deck.visible)
settle();assert(host:openDeck());settle()
assert(not deck.prepareError and deck.pageIndex==1)
local beforeDestroy=destroyed
host:onEngineDestroy()
assert(destroyed==beforeDestroy,'engine teardown owns destruction')

-- Use a fresh Host so the battle deck really allocates its first page here.
do
    local Lifecycle=require('abyss_node_ui_lifecycle')
    local install,nodeContext=Lifecycle.install,nil
    Lifecycle.install=function(ctx)
        nodeContext=ctx
        return install(ctx)
    end
    local battleRoot=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
    host=F.GameUI.new(battleRoot,F.Data,F.Presentation,'click',{seed=1,imageSource='static',
        cursorEvents=cursor,deckBrowser=F.deckBrowser(),presentationReady=readReady,
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end})
    Lifecycle.install=install
    settle();assert(host:start());settle();assert(F.confirmStart(host));settle()
    local node=battleRoot:GetChild('nodePanel')
    local footer=node:GetChild('back')
    -- Leave a rendered button look on a sibling page, as after departing a room.
    nodeContext.state(footer,true,false,false)
    assert(Run.startCombat(host.run,'raven_adept_solo'))
    host:refresh();settle()

    local writes,clears=0,0
    local scale,clear=footer.SetLocalScale,nodeContext.shopSelection.clear
    function footer:SetLocalScale(...)
        writes=writes+1
        return scale(self,...)
    end
    function nodeContext.shopSelection:clear()
        clears=clears+1
        return clear(self)
    end
    local function open(repaint)
        assert(host.mode=='battle' and not host.nodeUI.visible and node.visible==repaint)
        local priorWrites,priorClears,generation=writes,clears,host.nodeUI.pendingGeneration
        assert(host:openDeck());settle()
        assert(not node.visible and host.deckUI.visible,'battle deck did not fully hide the node page')
        assert(clears>priorClears and host.nodeUI.pendingGeneration>generation,'hidden node cleanup did not run')
        if repaint then
            assert(writes>priorWrites,'a still-visible native node skipped button repaint')
        else
            assert(writes==priorWrites,'battle deck repainted an already-hidden node button')
        end
        assert(host:closeDeck());settle()
    end
    open(false)
    open(false)
    node:SetVisible(true)
    open(true)
end

print('DECK_PAGES_PASS')
