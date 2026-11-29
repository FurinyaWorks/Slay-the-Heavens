local spec=require('quality_specs')
local source=require('abyss_ui_templates')
for name,part in pairs(spec.byName)do source[name]=part end
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Deck=require('abyss_deck_ui')
local Theme=require('abyss_theme')
local factory=F.deckBrowser()
local tier='A'
local callback
local shells,parts=0,0
local quality={}
function quality.browserParts()return tier,tier and spec.partsByTier[tier]end
function quality.onBrowserRelease(fn)callback=fn end
local function methods(node)
    if node.kind=='image' then
        function node:SetFillUnused()self.fillType='none' end
        function node:SetFillHorizontal(dir,v)assert(dir=='right'and v==.5);self.fillType='half'end
    end
    for _,child in ipairs(node:GetChildren())do methods(child)end
end
local nativeCreate=factory.create
factory.create=function(parent,part)
    local control=nativeCreate(parent,part)
    if not part then shells=shells+1 end
    return control
end
function quality.createBrowserPart(parent,part)
    local chunk=factory.create(parent,part)
    methods(chunk);parts=parts+1
    return chunk
end
local root=F.Viewport.apply(F.control({children=F.Layout}),1280,720):GetChild('deckPanel')
local stage=root:GetChild('pileGrid')
local api={color=function(r,g,b,a)return {r=r,g=g,b=b,a=a} end,imageSource='static',imageFillRight='right',
    cursorEvents={CursorDown='down',CursorUp='up',CursorExit='exit',CursorEndDrag='end'},deckBrowser=factory,visualQualityFactory=quality}
local view=Deck.new(root,F.Presentation,'click',api,function()end)
local ids={'strike','defend','inflame'}
local run={data=F.Data,deck={},relics={}}
for i=1,11 do run.deck[i]={uid=i+100,cardId=ids[(i-1)%3+1],upgraded=i%2==0}end
local function count(n)local total=1;for _,p in ipairs(n:GetChildren())do total=total+count(p)end;return total end
local function settle()
    for _=1,500 do view:update(.016);if not view.pendingGrid then assert(not view.prepareError,view.prepareError);return end end
    error('deck browser did not finish')
end
local function visible()
    local cards={}
    for _,c in ipairs(stage:GetChildren())do if c.visible then cards[#cards+1]=c end end
    return cards
end
local function topRow(column)
    for _,cell in ipairs(visible())do
        if cell.x==(column-3)*177 and cell.y==Theme.layout.deckView.pileViewport[4]/2-123 then return cell end
    end
end
local clock=0
factory.clock=function()clock=clock+.01;return clock end
assert(view:open(run))
view:update(.016)
assert(shells==0 and parts==0 and not stage.visible)
for _=1,25 do
    if shells>0 then break end
    view:update(.016)
end
local first=stage:GetChildren()[1]
assert(first and parts==0 and not first.visible and not first:GetChild('hit').raycastTarget)
for step=1,5 do
    view:update(.016)
    assert(parts==step and shells==1 and not stage.visible)
    assert(not first.visible and not first:GetChild('hit').raycastTarget)
end
factory.clock=nil
settle()
assert(#visible()==10 and shells==10 and parts==50)
assert(count(visible()[1])==spec.counts.A)
local samePosition=topRow(3)
local moved=topRow(5)
local sort=root:GetChild('deckSort'):GetChild('original'):GetChild('hit')
assert(sort.click());settle()
assert(sort.click());settle()
assert(samePosition and topRow(3)==samePosition and topRow(1)==moved)
assert(shells==10 and parts==50 and view.cards[1].uid==111 and run.deck[1].uid==101)
local warmHit=assert(topRow(1)):GetChild('hit')
warmHit.listeners.down({touchId=5});warmHit.listeners.up({touchId=5});assert(warmHit.click({touchId=5}))
assert(view.cardDetail.instance.uid==111)
assert(view:back());settle()
assert(sort.click());settle()
assert(view:stepPage(1));settle()
local cell=visible()[1]
local uid=view.cards[11].uid
local title=cell:GetChild('face'):GetChild('name').text
local price=cell:GetChild('face'):GetChild('cost').text
assert(view.pageIndex==2 and uid==111)
for _,key in ipairs({'B','C','A'})do
    local hit=cell:GetChild('hit');hit.listeners.down({touchId=7})
    assert(callback() and #stage:GetChildren()==0 and not cell.alive)
    tier=key
    settle()
    assert(view.pageIndex==2 and #visible()==1)
    cell=visible()[1]
    assert(count(cell)==spec.counts[key])
    assert(cell:GetChild('face'):GetChild('name').text==title and cell:GetChild('face'):GetChild('cost').text==price)
    hit.listeners.up({touchId=7});assert(not hit.click({touchId=7}));assert(not view.cardDetail)
    assert(view.cards[11].uid==uid)
end
assert(view:close());assert(getmetatable(view.savedPage).__mode=='v')
assert(callback() and #stage:GetChildren()==0);tier='C'
assert(view:open(run));settle()
assert(view.pageIndex==2 and #visible()==1 and count(visible()[1])==spec.counts.C)
local destroy=factory.destroy
factory.destroy=function()return false end
assert(not callback() and #stage:GetChildren()==1)
factory.destroy=destroy
assert(callback() and #stage:GetChildren()==0)
tier=nil;settle()
assert(#visible()==1 and count(visible()[1])>spec.counts.A)
assert(run.deck[11].uid==uid and run.deck[11].cardId=='defend')
assert(view:close());assert(callback())
run.combat=F.Combat.new(F.Data,{seed=42,deck={'strike','defend','inflame'},enemies={'raven_adept'}})
run.relics={'frozen_eye'}
run.phase='combat'
local live={uid=222,cardId='body_slam',costForTurn=0}
run.combat.player.block=7
run.combat.draw={{uid=221,cardId='strike'},live}
run.combat.discard={live}
run.combat.exhaust={}
for _,pair in ipairs({{'draw','B'},{'discard','C'},{'exhaust','A'}})do
    local kind,key=pair[1],pair[2]
    tier=key
    assert(view:openPile(run,kind));settle()
    if kind=='exhaust' then
        assert(view.pageCount==0 and #visible()==0)
    else
        assert(view.cards[1].uid==222)
        local found=topRow(1)
        assert(found and count(found)==spec.counts[key])
        local face=found:GetChild('face')
        assert(face:GetChild('cost').text=='0' and face:GetChild('label').text:find('7',1,true))
        local returnHit=root:GetChild('pileReturn'):GetChild('hit')
        returnHit.listeners.down({touchId=6})
        local h=found:GetChild('hit')
        h.listeners.down({touchId=9});h.listeners.up({touchId=9});assert(h.click({touchId=9}))
        assert(view.cardDetail.instance.uid==222 and view.cardDetail.combat)
        returnHit.listeners.up({touchId=6});assert(not returnHit.click({touchId=6}))
        returnHit.listeners.down({touchId=6});returnHit.listeners.up({touchId=6});assert(returnHit.click({touchId=6}))
        settle();assert(view.pageIndex==1)
    end
    assert(view:close());assert(callback())
end
assert(run.combat.draw[1].uid==221 and run.combat.draw[2]==live and live.costForTurn==0 and run.combat.player.block==7)

-- A native bridge can attach a material before failing to return its handle.
-- Retire the incomplete card and let the same page recover on reopen.
tier='C'
local mount=quality.createBrowserPart
quality.createBrowserPart=function(parent,part)
    mount(parent,part)
    return false
end
assert(view:open(run))
for _=1,500 do view:update(.016);if not view.pendingGrid then break end end
assert(view.prepareError and view.prepareError:find('deck browser chunk creation failed',1,true))
assert(not stage.visible and #stage:GetChildren()==0)
assert(root:GetChild('pageHint').text=='卡牌加载失败，返回后可重试')
assert(view:close())
quality.createBrowserPart=mount
assert(view:open(run));settle()
assert(view.pageIndex==1 and #visible()==10 and not view.prepareError)
assert(visible()[1]:GetChild('hit').raycastTarget)
print('QUALITY_DECK_BROWSER_VERIFIED',shells,parts)
