local CardDisplay=require('abyss_card_display')
local CardSkin=require('abyss_card_skin')
local PageReveal=require('abyss_page_reveal')
local Theme=require('abyss_theme')

local typeNames={attack='攻击',skill='技能',power='能力',status='状态',curse='诅咒'}
local M={typeNames=typeNames,pileNames={draw='抽牌堆',discard='弃牌堆',exhaust='消耗堆'}}

function M.validPile(run,kind)
    local battle=run and run.combat
    return M.pileNames[kind] and battle and run.phase=='combat' and battle.phase=='player' and type(battle[kind])=='table'
end

function M.newOverlayPager(stage,binding,instantiate,destroy)
    if not binding then return end
    local Batches=require('abyss_title_material')
    local owner={closingPages={}}
    local function abandoned()return owner.dead end
    local function hidden(panel)
        local ok,visible=pcall(function()return panel.visible end)
        return owner.dead or ok and visible==false
    end
    local function settleHide(panel)
        if owner.hiding then return false end
        owner.hiding=true
        local confirmed=hidden(panel)
        if not confirmed then
            pcall(function()panel:SetVisible(false)end)
            confirmed=owner.dead or hidden(panel)
        end
        owner.hiding=nil
        return confirmed
    end
    function owner:release(page)
        if page and self.page~=page then return true end
        if self.closing and not settleHide(self.closing) then return false end
        self.page,self.ready,self.action,self.closing=nil,nil,nil,nil
        if self.busy then return false end
        if self.material and not self.material:release() then return false end
        self.material=nil
        return true
    end
    function owner:close(page,panel)
        if self.dead then return true end
        if self.page~=page then return panel:SetVisible(false) end
        self.closing,self.elapsed=panel,0
        return self:release(page)
    end
    function owner:guardClose(page,close)
        return function()
            if owner.dead or owner.closingPages[page] then return false end
            owner.closingPages[page]=true
            local ok,result=pcall(close)
            owner.closingPages[page]=nil
            if owner.dead then return false end
            if not ok then error(result,0) end
            return result
        end
    end
    local function advance(page)
        for _=1,8 do
            owner.material:step()
            if owner.dead or owner.page~=page then return false end
            local ready,reason,_,pending=owner.material:ready()
            if ready then owner.ready=true;return true end
            if reason then return false end
            if pending then return nil end
        end
        return false
    end
    local function attach(page)
        local batches=Batches.new(stage,{groups=binding[page]},instantiate,destroy,abandoned)
        if owner.dead or owner.page~=page then return false end
        owner.material=batches
        batches:request(true)
        return advance(page)
    end
    local function step(work,page)
        owner.busy=true
        local ok,ready=pcall(work,page)
        owner.busy=false
        if not ok or ready==false then owner:release();return false end
        return ready
    end
    local function start(page,request)
        if owner.dead or owner.busy or owner.page or owner.closingPages[page] or not owner:release() or owner.dead then return false end
        owner.page,owner.action=page,request
        return step(attach,page)
    end
    function owner:reclaim(page)
        if self.dead then return false end
        if self.closingPages[page] then self.repaint=true;return false end
        if self.page~=page then return true end
        if self.busy or self.hiding then self.repaint=true;return false end
        self.closing=nil
        if self.action then self:release(page) end
        return not self.dead
    end
    function owner:open(page)
        if self.closingPages[page] then return false end
        if self.page==page then return self.ready==true and not self.closing end
        local ready=start(page)
        if ready==nil then self:release(page) end
        return ready
    end
    local function publish(request)
        owner.action=nil
        local ok,accepted,reason=pcall(function()
            return request.current() and request.open()
        end)
        if owner.dead then return false end
        if not ok or not accepted then owner:release(request.page) end
        if not ok then error(accepted,0) end
        return accepted,reason
    end
    function owner:prepare(page,current,open)
        if self.action or self.page or self.busy or self.dead then return false end
        local request={page=page,current=current,open=open,elapsed=0}
        local ready=start(page,request)
        if ready==nil then return true end
        if ready then return publish(request) end
        self.action=nil
        return false
    end
    function owner:validate()
        local request=self.action
        if request and not request.current() then self:release(request.page) end
    end
    function owner:service(dt)
        if type(dt)~='number' or not (dt>=0 and dt<math.huge) then return end
        self:validate()
        local request=self.action
        if request then
            request.elapsed=request.elapsed+dt
            if request.elapsed>=1 then self:release(request.page)
            elseif step(advance,request.page) then publish(request) end
        elseif self.closing or not self.page and self.material then
            self.elapsed=(self.elapsed or 0)+dt
            if self.elapsed>=.25 then self.elapsed=0;self:release() end
        end
        local repaint=self.repaint
        self.repaint=nil
        return repaint and not self.dead
    end
    function owner:abandon()
        self.dead,self.page,self.action,self.closing,self.repaint=true,nil,nil,nil,nil
        if self.material then self.material:abandon();self.material=nil end
    end
    return owner
end

function M.reclaimDeck(deck,platform)
    local pager=platform.overlayPager
    return not deck.visible and (not pager or pager:reclaim('deckPanel')) and not deck.visible
end
function M.canOpenDeck(deck,platform,pool,choice)
    if not pool or choice~=nil then return M.reclaimDeck(deck,platform) end
    local pager=platform.overlayPager
    return not deck.visible and (not pager or pager:open('deckPanel'))
end
function M.guardClose(platform,page,close)
    local pager=platform.overlayPager
    return pager and pager:guardClose(page,close) or close
end
function M.closePager(platform,page,panel)
    local pager=platform.overlayPager
    if not pager then panel:SetVisible(false);return true end
    pager:close(page,panel)
    return not pager.dead
end
function M.releaseBrowser(platform,pool)
    if pool then pool:release() end
    local pager=platform.overlayPager
    if pager then pager:release() end
end

function M.textFitter(platform)
    if platform.deckBrowser or Theme.presentationProfile=='official-assets-first' then
        return CardDisplay.newTextFitter()
    end
end

function M.canPrepare(official,platform,grid)
    return official and not platform.deckBrowser and grid and grid.RefreshItems~=nil
end

function M.prepare(deck,grid,indexBases)
    if not deck.browserWarmupPending or deck.visible then return end
    deck.browserWarmupPending=false
    if indexBases[grid]~=nil then return end
    local generation=deck.generation
    local submitting,accepted=true,false
    local early={}
    local function remember(control,index)
        if deck.generation~=generation or deck.visible or indexBases[grid]~=nil
            or not control or control.alive==false or (index~=0 and index~=1) then return end
        pcall(control.SetVisible,control,false)
        if deck.generation==generation and not deck.visible then indexBases[grid]=index end
    end
    -- Hidden grids may defer callbacks. Opening the page supersedes the one-item probe.
    local ok,result=pcall(grid.RefreshItems,grid,1,function(control,index)
        if submitting then early.control,early.index=control,index
        elseif accepted then remember(control,index) end
    end)
    submitting,accepted=false,ok and result~=false
    if accepted then remember(early.control,early.index) end
    early.control,early.index=nil,nil
end

function M.paintPileHeading(root,deck,active,pileNames)
    if not deck.browserShell then return end
    local pileChrome=root:GetChild('pileChrome')
    local heading=pileChrome:GetChild('heading')
    local caption=active and pileNames[deck.pileKind]
    if caption and heading.text~=caption then heading.text=caption end
    heading:SetVisible(not not caption or deck.detailPages~=nil)
    for _,name in ipairs({'drawBadge','discardBadge'}) do
        local badge=pileChrome:GetChild(name)
        if badge and badge.visible then badge:SetVisible(false) end
    end
end

local function appearanceOf(deck,face,instance,display,definition,base,text)
    if not deck.browserShell or not CardSkin.referenceGeometry(face) then return end
    return {face,definition.id,definition.type,definition.rarity or false,definition.color or false,
        definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,
        definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,
        base or false,not not deck.pileView,text}
end

local function containsSelection(deck,instance)
    for _,uid in ipairs(deck.choiceSelected or {}) do if uid==instance.uid then return true end end
    return false
end

function M.cardLook(deck,face,instance,display,definition,catalog,text)
    local printed=catalog.cards[instance.cardId]
    local base=instance.upgraded and printed.upgrade and printed.upgrade.cost or printed.cost
    return base,containsSelection(deck,instance),appearanceOf(deck,face,instance,display,definition,base,text)
end

local function sameAppearance(previous,current)
    if not previous or not current then return false end
    for index,value in ipairs(current) do
        if previous[index]~=value then return false end
    end
    return true
end

local function paintText(face,instance,display,definition,text,bodyUnchanged,fit,platform)
    CardDisplay.writeTitle(face:GetChild('name'),display.name,instance.upgraded,
        definition.repeatable and (instance.upgrades or 1) or nil,face:GetChild('type'),typeNames[definition.type] or definition.type,fit)
    local label=face:GetChild('label')
    local accepted=true
    if not bodyUnchanged then
        local _,written=CardDisplay.writeBody(label,text,face,fit)
        accepted=written
    end
    local ink=Theme.cardSkin.text.body
    if ink then label.fontColor=platform.color(ink.r,ink.g,ink.b,ink.a) end
    face:GetChild('cost').text=definition.cost==-2 and '' or definition.costMode=='all_energy' and 'X' or tostring(definition.cost)
    return accepted
end

local function finishPaint(deck,platform,palette,control,face,definition,base,selected,accepted)
    palette(face,definition)
    CardSkin.apply(face,definition,platform,{cost=definition.cost,baseCost=base,selected=selected,
        surfaceScope=deck.pileView and 'battle' or 'deck',templateKind=deck.browserShell and 'attack' or nil,
        templateMaterials=deck.browserShell})
    if deck.browserShell then
        for _,name in ipairs({'nativePlayableRim','glow','costHalo'}) do
            accepted=face:GetChild(name):SetVisible(false)~=false and accepted
        end
    end
    control:GetChild('uid').text=selected and '已选择' or ''
    return accepted
end

local function refreshArt(platform,face,art,definition,nativeArt,uid,syncArt)
    if nativeArt then
        CardDisplay.writeNativeArt(face,definition,nativeArt,platform,art,uid)
        return true
    elseif syncArt then
        local _,clean=CardDisplay.clearNativeArt(face,art)
        return not clean
    end
    return false
end

function M.painter(deck,platform,picture,palette)
    return function(control,face,instance,display,definition,base,selected,text,binding,appearance,browserFit)
        local previous=binding and binding.appearance
        local matches=sameAppearance(previous,appearance)
        local art=face:GetChild('art')
        local syncArt=not matches or display.nativeArt or binding.nativeArt or art.visible~=true
        if syncArt then PageReveal.registerSource(platform,'deckPanel') end
        local accepted=true
        if not matches then
            if binding then binding.appearance=nil end
            local bodyUnchanged=previous and previous[1]==face and binding.bodyText==text
            local fit=deck.browserShell and browserFit or nil
            local textAccepted=paintText(face,instance,display,definition,text,bodyUnchanged,fit,platform)
            accepted=CardDisplay.writeArt(art,definition,picture,face)~=false and textAccepted~=false
        end
        local artPending=refreshArt(platform,face,art,definition,display.nativeArt,instance.uid,syncArt)
        if matches then return accepted,artPending end
        return finishPaint(deck,platform,palette,control,face,definition,base,selected,accepted),artPending
    end
end

local function show(control)
    return control.visible==true or control:SetVisible(true)~=false
end

function M.showHit(deck,generation,control)
    if deck.generation~=generation or control.alive==false then return end
    local hit=control:GetChild('hit')
    if show(hit) and deck.generation==generation then return hit end
end

function M.publish(deck,generation,control)
    return show(control) and deck.generation==generation
end

return M
