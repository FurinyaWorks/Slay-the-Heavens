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
local chrome=panel:GetChild('pileChrome')
local heading=chrome:GetChild('heading')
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
assert(not heading.visible and panel:GetChild('deckSort').visible)
assert(not previousHit.interactable and not previousHit.raycastTarget and not panel:GetChild('grid').visible)
assert(tap(back,1) and not deck.visible and created==0)
settle();assert(host:openDeck());settle()
local shown,count=cells()
assert(count==10 and created==10 and chunks==50)
assert(legacySortReads==0 and legacySortWrites==0,'official browsing repainted hidden legacy sorting chrome')
assert(hitShows==count,'new browser hits were not enabled exactly once')
local function verifyWarmReopens()
    local observe=dofile('scripts/runtime-baseline/observer.lua')
    local counts={nativeCalls=0,propertyWrites=0}
    local hits={}
    for i,card in ipairs(shown)do hits[i]=card:GetChild('hit') end
    local function instrument(control)
        observe(control,counts,true)
        for _,child in pairs(control.children)do instrument(child) end
    end
    instrument(panel)
    local read,definitions=F.Combat.cardDefinition,0
    local refresh,refreshes=host.refresh,0
    function F.Combat.cardDefinition(...)
        definitions=definitions+1
        return read(...)
    end
    function host:refresh(...)
        refreshes=refreshes+1
        return refresh(self,...)
    end
    local stalePress={touchId=30}
    hits[1].listeners.down(stalePress)
    for _=1,10 do
        assert(host:closeDeck());settle();assert(host:openDeck());settle()
        for i,card in ipairs(shown)do
            assert(card.visible and hits[i].raycastTarget and deck.cards[i].uid==1000+i)
        end
    end
    host.refresh,F.Combat.cardDefinition=refresh,read
    local reads=counts.methods.GetChild or 0
    print('DECK_WARM_OPENS',definitions,refreshes,counts.nativeCalls,reads,counts.methods.SetVisible,counts.propertyWrites)
    hits[1].listeners.up(stalePress)
    assert(not hits[1].click(stalePress) and not deck.cardDetail,'warm reopen revived an old press')
    assert(definitions==0,'unchanged permanent page resolved card definitions again')
    assert(refreshes==20,'publishing the prepared page repeated the Host refresh')
    assert(counts.methods.SetVisible<=240 and reads==0 and counts.propertyWrites<=460,
        'unchanged permanent page repeated native chrome or face writes')
    assert(created==10 and chunks==50,'warm reopen allocated a new native face')
end
verifyWarmReopens()
local cardDefinition,pageDefinitions=F.Combat.cardDefinition,0
function F.Combat.cardDefinition(...)
    pageDefinitions=pageDefinitions+1
    return cardDefinition(...)
end
assert(tap(nextHit,32));settle();assert(pageDefinitions==1)
assert(tap(previousHit,33));settle()
F.Combat.cardDefinition=cardDefinition
assert(pageDefinitions==2,'returning from the short last page discarded unchanged retained models')
local poolVisibility=pool.SetVisible
function pool:SetVisible(visible)
    if visible then return poolVisibility(self,visible) end
end
assert(host:closeDeck());settle()
assert(pool.visible,'fixture did not simulate a no-op native hide')
for _,card in ipairs(shown)do
    assert(not card.visible and not card:GetChild('hit').raycastTarget,'no-op parent hide left a card visible or clickable')
end
pool.SetVisible=poolVisibility
assert(host:openDeck());settle()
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
assert(host:openDeck());settle()
assert(held.visible and held.raycastTarget and hitShows==initialShows+2,'visible browser hits were unnecessarily republished or a hidden hit did not recover')
held.listeners.down({touchId=7})
assert(tap(nextHit,8));settle()
held.listeners.up({touchId=7})
assert(not held.click({touchId=7}) and not deck.detailPages and not deck.cardDetail)
shown,count=cells()
assert(count==1 and deck.pageIndex==2 and not nextHit.interactable and not nextHit.raycastTarget)
local valid=shown[1]:GetChild('hit')
assert(tap(valid,9))
assert(deck.cardDetail.instance.uid==1011 and panel:GetChild('cardFocus').visible)
assert(not heading.visible and not panel:GetChild('title').visible)
assert(not panel.keyListeners.left() and deck.pageIndex==2,'hidden pager cannot replace enlarged details')
settle();assert(tap(back,10));settle()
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
run.combat.exhaust={}
host:refresh();settle()
assert(host:openDeck('draw'));settle()
assert(deck.cards[1].uid==1020 and run.combat.draw[1].uid==1001)
assert(not panel:GetChild('deckSort').visible and not panel:GetChild('rarityTip').visible)
assert(heading.visible and heading.text=='抽牌堆' and not heading.listeners)
assert(not chrome:GetChild('drawBadge') and not chrome:GetChild('discardBadge'))
local top=cells()[1]:GetChild('face')
assert(top:GetChild('cost').text=='0' and not top:GetChild('costHalo').visible)
assert(tap(nextHit,8));settle()
assert(heading.visible and heading.text=='抽牌堆' and page.text=='第 2/2 页 · 20 张')
assert(tap(cells()[1]:GetChild('hit'),9));settle()
assert(deck.cardDetail and not heading.visible and not page.visible)
assert(tap(back,10));settle()
assert(heading.visible and heading.text=='抽牌堆' and page.text=='第 2/2 页 · 20 张')
assert(host:closeDeck());settle();assert(host:openDeck('draw') and deck.pageIndex==2)
settle();assert(host:closeDeck());settle()
run.relics={}
assert(host:openDeck('draw'));settle()
assert(heading.visible and heading.text=='抽牌堆' and panel:GetChild('rarityTip').visible)
assert(tap(previousHit,8));settle()
assert(page.text=='第 1/2 页 · 20 张')
assert(tap(back,10) and not deck.visible);settle()
assert(host:openDeck('discard') and deck.pageIndex==1);settle()
assert(heading.visible and heading.text=='弃牌堆' and not panel:GetChild('deckSort').visible)
assert(page.text=='第 1/1 页 · 7 张' and not nextHit.raycastTarget and not previousHit.raycastTarget)
assert(deck:showText('卡牌说明','示例正文'))
assert(heading.visible and heading.text=='卡牌说明 · 1/1')
assert(tap(back,10));settle()
assert(heading.visible and heading.text=='弃牌堆' and page.text=='第 1/1 页 · 7 张')
assert(host:closeDeck());settle()
run.combat.exhaust=roster(1)
assert(host:openDeck('exhaust'));settle()
assert(heading.visible and heading.text=='消耗堆' and not chrome:GetChild('empty').visible)
assert(page.text=='第 1/1 页 · 1 张' and select(2,cells())==1)
assert(tap(back,10));settle()
run.combat.exhaust={}
assert(host:openDeck('exhaust') and deck.pageCount==0);settle()
assert(heading.visible and heading.text=='消耗堆' and chrome:GetChild('empty').visible)
assert(page.text=='第 0/0 页 · 0 张' and select(2,cells())==0)
assert(not nextHit.raycastTarget and not previousHit.raycastTarget)
assert(panel:GetChild('browserDescription').text=='在这场战斗中被 消耗 的牌。')
assert(host:closeDeck());settle()

local function verifyChangedCards()
    local function openFace(kind,amount)
        assert(host:openDeck(kind));settle()
        local cards,count=cells()
        assert(count==amount)
        return cards[1]:GetChild('face'),cards[1]:GetChild('hit')
    end
    local function close()
        assert(host:closeDeck());settle()
    end
    local instance={cardId='body_slam',uid=2201,upgraded=false}
    run.deck={instance}
    local face,hit=openFace(nil,1)
    local printed=face:GetChild('label').text
    assert(face:GetChild('cost').text=='1' and not printed:find('（当前 ',1,true))
    assert(tap(hit,40) and deck.cardDetail.instance.uid==instance.uid and not deck.cardDetail.combat)
    assert(deck:toggleUpgradePreview() and deck.cardDetail.preview and deck.cardDetail.upgraded.definition.cost==0)
    assert(panel:GetChild('cardFocus'):GetChild('face'):GetChild('cost').text=='0' and not instance.upgraded)
    close()

    run.deck[2]={cardId='defend',uid=2202}
    openFace(nil,2)
    close()
    table.remove(run.deck,2)
    assert(F.Combat.upgrade(run.combat,instance))
    face=openFace(nil,1)
    assert(face:GetChild('cost').text=='0' and face:GetChild('name').text:find('＋',1,true))
    close()

    local live=F.Combat.copy(instance)
    live.costForTurn=2
    run.combat.discard={live}
    run.combat.player.block=6
    face=openFace('discard',1)
    assert(face:GetChild('cost').text=='2' and face:GetChild('label').text==printed..'（当前 6 点）')
    close()

    run.combat.player.block=11
    face=openFace('discard',1)
    assert(face:GetChild('cost').text=='2' and face:GetChild('label').text==printed..'（当前 11 点）')
    close()
    live.costForTurn=1
    face=openFace('discard',1)
    assert(face:GetChild('cost').text=='1' and face:GetChild('label').text==printed..'（当前 11 点）')
    close()

    face,hit=openFace(nil,1)
    assert(face:GetChild('cost').text=='0' and face:GetChild('label').text==printed)
    assert(tap(hit,41) and not deck.cardDetail.combat and deck.cardDetail.instance.uid==instance.uid)
    close()
end
verifyChangedCards()

assert(host:openDeck());settle()
assert(not heading.visible and panel:GetChild('deckSort').visible)
assert(host:closeDeck());settle()
assert(created==10 and chunks==50 and destroyed==0 and #pool:GetChildren()==10)
local replacement=Run.new(F.Data,2)
host.run=replacement;host:refresh();settle()
assert(destroyed==10 and #pool:GetChildren()==0)
fail=true;assert(host:openDeck())
for _=1,80 do
    tick()
    if host.pageReveal.state=='failed' then break end
end
assert(host.pageReveal.state=='failed' and deck.prepareError)
assert(host:recoverPage() and not deck.visible)
settle();assert(host:openDeck());settle()
assert(not deck.prepareError and deck.pageIndex==1)
local beforeDestroy=destroyed
host:onEngineDestroy()
assert(destroyed==beforeDestroy,'engine teardown owns destruction')
print('DECK_PAGES_PASS')
