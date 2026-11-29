local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Factory=require('abyss_card_quality_factory')
local Roots=require('abyss_card_quality_roots')
local Skin=require('abyss_card_skin')
local stage=F.Viewport.apply(F.control({children=F.Layout}),1280,720)
local battle=stage:GetChild('battlePanel')
local face=battle:GetChild('card1')
local hit,art,cost=face:GetChild('hit'),face:GetChild('art'),face:GetChild('cost')
local made,removed,live,browserParts=0,0,0,0
local wrong,reject,afterAttach,wrongHistory,failSecond
local browserStage
local tierBinding=require('abyss_card_quality_binding')
local ids={}
for _,parts in pairs(tierBinding.tiers)do for _,part in ipairs(parts)do ids[part.templateIndex]=part.name end end
for _,parts in pairs(tierBinding.browser)do for _,part in ipairs(parts)do ids[part.templateIndex]=part.name end end
local function instantiate(id,parent,name)
    assert(ids[id]==name and #parent:GetChildren()==0)
    if browserStage and parent.parent and parent.parent.name:match('^card%d+$') then
        assert(#browserStage:GetChildren()==0,'battle hand allocated alongside the retired browser')
    end
    if wrongHistory and name=='AbyssCardQualityhistoryBack' then name='AbyssCardQualityABack' end
    if wrong and name=='AbyssCardQualityCChrome' then name='AbyssCardQualityAChrome' end
    local child=F.control(assert(F.Templates[name]),parent)
    local function nativeFill(c)
        c.SetFillUnused=function(self)self.fill=nil end
        c.SetFillHorizontal=function(self,dir,amount)self.fill={dir,amount} end
        c.SetPivot=function(self,x,y)self.pivot={x,y}end
        for _,node in ipairs(c:GetChildren())do nativeFill(node) end
    end
    nativeFill(child)
    parent.children[name]=child
    if name:match('^AbyssCardQuality') then made,live=made+1,live+1 else browserParts=browserParts+1 end
    if afterAttach then afterAttach=nil;error('bridge lost its handle') end
    return child
end
local function destroy(child)
    if failSecond and child.parent.parent.name=='card2' and child.parent.name=='stsReferenceChrome' then
        failSecond=nil
        error('native destroy threw after the back was retired')
    end
    if reject then return false end
    assert(child.parent.children[child.name]==child)
    child.parent.children[child.name]=nil
    removed,live=removed+1,live-1
    return true
end
wrongHistory=true
local ok=pcall(Factory.new,stage,instantiate,destroy)
assert(not ok and live==0 and not Roots.managed(face))
reject=true
local owned
local failed,reason=pcall(Factory.new,stage,instantiate,destroy,nil,function(f)owned=f end)
assert(not failed and reason.factory==owned and live==3 and Roots.managed(face))
reject=false
assert(owned.stop() and owned.release());owned.abandon()
assert(live==0 and not Roots.managed(face))
wrongHistory=nil
local factory=assert(Factory.new(stage,instantiate,destroy))
local panel=stage:GetChild('deckPanel')
local focus=panel:GetChild('cardFocus')
local detail=focus:GetChild('face')
for _,role in ipairs({'stsReferenceBack','stsReferenceChrome'})do
    assert(#detail:GetChild(role):GetChildren()==0,'closed detail still owns historical card material')
end
assert(factory.readback(nil) and live==3)
assert(factory.stop() and factory.release() and live==0)
afterAttach=true
assert(not factory.create('B') and live==0 and factory.release())
wrong=true
assert(factory.create('C') and not factory.readback('C'))
wrong=nil;reject=true
assert(not factory.release() and not factory.create('A') and live==3)
reject=false
local function choose(key)
    assert(factory.stop() and factory.release() and live==0)
    assert(factory.create(key) and factory.readback(key) and factory.resume() and live==3)
end
for _,key in ipairs({'A','B','C'})do
    choose(key)
    for i=1,10 do
        local box=battle:GetChild('card'..i)
        Roots.ensure(box)
        assert(Skin.referenceGeometry(box).cardFaceTier==key)
    end
    assert(live==30 and face:GetChild('hit')==hit and face:GetChild('art')==art and face:GetChild('cost')==cost)
end
local owner=require('abyss_visual_quality').new('pc',factory)
choose('A');owner.current='A'
Roots.ensure(battle:GetChild('card2'));failSecond=true
assert(owner:select('performance') and not owner:apply(true) and owner.status=='restored' and owner.current=='A')
assert(live==3,'rollback populated unrequested hand slots')
local second=battle:GetChild('card2')
Roots.ensure(second)
for _,part in ipairs(tierBinding.tiers.A) do assert(#second:GetChild(part.role):GetChildren()==1) end
choose('A')
browserStage=panel:GetChild('pileGrid')
local browserFactory=F.deckBrowser()
local destroyBrowser=browserFactory.destroy
local host,rejectBrowserDestroy,reentrantRetirement
browserFactory.destroy=function(control)
    if rejectBrowserDestroy then
        rejectBrowserDestroy=nil
        reentrantRetirement=host.deckUI:retireBrowserForBattle()
        return false
    end
    return destroyBrowser(control)
end
host=F.GameUI.new(stage,F.Data,F.Presentation,'click',{seed=1,deckBrowser=browserFactory,imageSource='static',
    visualQualityFactory=factory,imageFillRight='right',cursorEvents={CursorDown='down',CursorUp='up'},color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end})
assert(F.start(host))
assert(host.mapUI:choose(F.Nodes.available(host.run,host.map)[1].id))
local run=host.run
local hand=run.combat.hand
assert(live==3*#hand)
local identity,energy=hand[1].uid,run.combat.energy
local function openCoveredDeck(kind)
    if kind=='deck' then assert(host:openDeck()) else assert(host:openDeck(kind)) end
    for i=1,80 do host:update(1/60);if not host.deckUI.pendingGrid then break end end
    assert(live==0 and not host.deckUI.pendingGrid and not host.deckUI.prepareError,
        'covered hands must release every dynamic material before the browser is ready')
end
for _,kind in ipairs({'deck','draw','discard'})do
    openCoveredDeck(kind)
    assert(host:closeDeck())
    assert(#browserStage:GetChildren()==0,'live battle retained closed deck or pile roots')
    assert(live==3*#hand and identity==hand[1].uid and energy==run.combat.energy)
    assert(face:GetChild('hit')==hit and face:GetChild('art')==art and face:GetChild('cost')==cost)
end
assert(host:openMenu())
assert(live==3*#hand,'partial settings retained the underlying hand')
assert(host:closeExit())
local route=battle:GetChild('topBar'):GetChild('battleRoute'):GetChild('hit')
assert(route.click() and host.routeOpen and live==0,'full-screen route retained hand materials')
openCoveredDeck('deck')
local cells,created=browserStage:GetChildren(),browserParts
assert(#cells==10)
assert(host:closeDeck() and host.routeOpen and #browserStage:GetChildren()==10 and live==0)
openCoveredDeck('deck')
assert(browserParts==created,'route reopen replaced warm browser material')
for _,cell in ipairs(cells)do assert(cell.alive and cell.visible)end
local oldHit=cells[1]:GetChild('hit')
assert(host:closeDeck() and host.routeOpen)
rejectBrowserDestroy=true
assert(host:closeExit() and not host.routeOpen)
assert(reentrantRetirement==false,'a nested hand paint observed a half-retired pool')
assert(#browserStage:GetChildren()==1 and live==0 and not host.battleUI.active,
    'battle returned before the refused destroy could be retried')
assert(host:update(1/60) and #browserStage:GetChildren()==0)
assert(live==3*#hand and host.battleUI.active and hand[1].uid==identity and run.combat.energy==energy)
assert(not cells[1].alive and not oldHit.click())

local Display=require('abyss_card_display')
local detailArt,detailCost=detail:GetChild('art'),detail:GetChild('cost')
local noteHit=panel:GetChild('detailHit')
local input=panel:GetChild('close'):GetChild('hit')
local instance={cardId='body_slam',uid=2201,upgraded=false}
run.deck={instance}
local roomMount=F.control({name='roomMount',kind='container',size={150,210}})
local retiredPart
local retiredChrome
for _,key in ipairs({'A','B','C'})do
    choose(key)
    local active,parts=factory.readOnlyParts()
    assert(active==key and #parts==2)
    if retiredPart then assert(not pcall(factory.createReadOnlyPart,roomMount,retiredPart))end
    local roomMaterial=factory.createReadOnlyPart(roomMount,parts[1])
    assert(roomMaterial.name==parts[1].name and destroy(roomMaterial))
    retiredPart=parts[1]
    assert(host:openDeck())
    if key=='A' then
        afterAttach=true
        assert(not host.deckUI:showCardDetails(instance) and not focus.visible)
        assert(#detail:GetChild('stsReferenceBack'):GetChildren()==0,'failed detail attach leaked a backing')
        local fits,placed=Display.writeFocusedBody(detail:GetChild('label'),'正文',detail,function()return 14,false end)
        assert(not fits and not placed and #detail:GetChild('stsReferenceChrome'):GetChildren()==0,
            'rejected detail text leaked the first focus mount')
    end
    assert(host.deckUI:showCardDetails(instance))
    assert(focus.visible and Skin.referenceGeometry(detail).cardFaceTier==key)
    local chrome=Roots.get(detail,'stsReferenceChrome')
    assert(chrome~=retiredChrome,'detail reused a retired native chrome handle')
    retiredChrome=chrome
    assert(detailCost.text=='1' and detail:GetChild('label').text==host.deckUI.cardDetail.current.text)
    assert(host.deckUI:toggleUpgradePreview() and detailCost.text=='0' and not instance.upgraded)
    for _,part in ipairs(parts)do
        local children=detail:GetChild(part.role):GetChildren()
        assert(#children==1 and children[1].name==part.name)
    end
    assert(detail:GetChild('art')==detailArt and detail:GetChild('cost')==detailCost)
    assert(panel:GetChild('detailHit')==noteHit and panel:GetChild('close'):GetChild('hit')==input)
    if key=='B' then
        reject=true
        local _,released=Display.clearFocusedFace(detail)
        local label=detail:GetChild('label')
        local current=label.text
        local fits,painted=Display.writeFocusedBody(label,'不要写到已退役材质',detail)
        assert(not released and not fits and not painted and label.text==current,
            'detail read or painted through a cached chrome after native retirement failed')
        reject=false
    end
    assert(host:closeDeck() and not focus.visible)
    for _,part in ipairs(parts)do assert(#detail:GetChild(part.role):GetChildren()==0)end
end
assert(factory.stop() and factory.release() and live==0 and made==removed)
print('QUALITY_SLOT_PASS created='..made..' destroyed='..removed..' hand='..#hand)
