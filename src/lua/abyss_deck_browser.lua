-- Read-only card roots belong to the browser, with a lifetime independent of pages.
local Pointer = require('abyss_pointer_input')
local CardDisplay = require('abyss_card_display')
local CardSkin = require('abyss_card_skin')
local Combat = require('abyss_combat')
local Theme = require('abyss_theme')
local RoundedButton = require('abyss_rounded_button')
local M = {pageSize=10}
local columns, stepX, stepY = 5, 177, 237

local function hide(entry)
    entry.version=entry.version+1
    entry.held,entry.released,entry.instance=nil,nil,nil
    if entry.root.alive==false then return end
    if entry.hit.alive~=false and entry.hit.raycastTarget~=false then entry.hit.raycastTarget=false end
    if entry.root.visible~=false then entry.root:SetVisible(false) end
    if entry.nativeArt then
        CardDisplay.clearNativeArt(entry.face,entry.art)
        entry.nativeArt=nil
    end
end

local function current(entry,token,job)
    return token and job and job.ready and entry.root.alive~=false and entry.hit.alive~=false
        and entry.instance and token.job==job and token.version==entry.version and token.uid==entry.instance.uid
end

local function bind(pool,entry)
    local hit,cursor=entry.hit,pool.cursor
    local function available()
        return pool.job and pool.job.ready and entry.instance~=nil and entry.root.alive~=false and hit.alive~=false
    end
    local function pick()
        if not available() then return false end
        return pool.pick(entry.instance)
    end
    local preview=pool.preview
    if preview and cursor.CursorEnter then
        hit:AddCursorEventListener(cursor.CursorEnter,function()preview.enter(entry,available)end)
    end
    if cursor.CursorDown and cursor.CursorUp then
        hit:AddCursorEventListener(cursor.CursorDown,function(event)
            entry.observed=true
            if not available() or Pointer.blocked(pool) then return end
            local touch=event and event.touchId
            if entry.held and entry.held.touch~=touch then return end
            entry.released=nil
            entry.held={job=pool.job,version=entry.version,uid=entry.instance.uid,touch=touch}
        end)
        hit:AddCursorEventListener(cursor.CursorUp,function(event)
            local held=entry.held
            if held and held.touch==(event and event.touchId) then
                entry.held=nil
                if current(entry,held,pool.job) then entry.released=held end
            end
        end)
        local function cancel(event)
            if preview then preview.exit(hit,event) end
            local touch=event and event.touchId
            if entry.held and (not event or entry.held.touch==touch) then entry.held=nil end
            if entry.released and (not event or entry.released.touch==touch) then entry.released=nil end
        end
        if cursor.CursorExit then hit:AddCursorEventListener(cursor.CursorExit,cancel) end
        if cursor.CursorEndDrag then hit:AddCursorEventListener(cursor.CursorEndDrag,cancel) end
    elseif preview and cursor.CursorExit then
        hit:AddCursorEventListener(cursor.CursorExit,function(event)preview.exit(hit,event)end)
    end
    hit:AddCursorEventListener(pool.click,function(event)
        if entry.observed or cursor.CursorDown and cursor.CursorUp and event and event.touchId~=nil then
            local token=entry.released
            if not token or token.touch~=(event and event.touchId) then return false end
            entry.released=nil
            if not current(entry,token,pool.job) then return false end
        end
        if Pointer.blocked(pool) or Pointer.dragged(event,Theme.layout.cardDrag.threshold) then return false end
        return pick()
    end)
end

local function live(pool,job)
    return pool.job==job and not pool.dead and pool.container.alive~=false
end

local function entryAlive(entry)
    if entry.root.alive==false or entry.face.alive==false or entry.art.alive==false or entry.hit.alive==false then return false end
    for _,part in pairs(entry.parts)do if part.alive==false then return false end end
    return true
end

local function titleRootRetired(pool,root)
    if pool.dead then return true end
    local ok,alive=pcall(function()return root.alive end)
    return pool.dead or ok and alive==false
end

local function remove(pool,entry,engineDestroyed)
    if entry.titleRetiring then
        if titleRootRetired(pool,entry.root) then return true end
        pcall(pool.factory.destroy,entry.root)
        return titleRootRetired(pool,entry.root)
    end
    return engineDestroyed or entry.root.alive==false or pool.factory.destroy(entry.root)~=false
end

local function retire(pool,entry)
    entry.model=nil
    local ok,removed=pcall(remove,pool,entry,pool.dead)
    if not ok or not removed then pool.retired[#pool.retired+1]=entry end
end

local function nativeKey(control)
    local ok,id=pcall(function()return control.id end)
    return ok and id or control
end

local function recoverShell(pool)
    if pool.dead or pool.container.alive==false then return end
    local occupied={}
    for _,list in ipairs({pool.entries,pool.retired})do
        for _,entry in ipairs(list)do occupied[nativeKey(entry.root)]=true end
    end
    for _,root in ipairs(pool.container:GetChildren())do
        if not occupied[nativeKey(root)] then retire(pool,{root=root}) end
    end
end

local function create(pool,job)
    pool.creating=true
    local root=assert(pool.factory.create(pool.container),'deck browser template creation failed')
    pool.creating=nil
    if not live(pool,job) then
        retire(pool,{root=root})
        return
    end
    local entry={root=root,version=0,parts={},nextPart=1}
    -- B/C browser chunks are authored with attack images and transforms.
    if job.tier and job.tier~='history' then entry.authoredQualityKind='attack' end
    -- Track the allocation before child discovery so a failed bind can clean up.
    pool.incomplete=entry
    root:SetVisible(false)
    entry.face=assert(root:GetChild('face'),'missing browser face')
    if job.tier then CardSkin.bindBrowserTier(entry.face,job.tier) end
    entry.art=assert(entry.face:GetChild('art'),'missing browser artwork')
    entry.hit=assert(root:GetChild('hit'),'missing browser hit area')
    entry.hit.raycastTarget=false
    bind(pool,entry)
    if pool.incomplete==entry then
        pool.incomplete=nil
        if live(pool,job) then
            pool.entries[#pool.entries+1]=entry
            return entry
        end
        retire(pool,entry)
    end
end

local function mountPart(pool,entry,part,job)
    local mount=entry.root
    for _,name in ipairs(part.path)do mount=assert(mount:GetChild(name),'missing deck browser mount '..name) end
    local createPart=job.tier and pool.quality.createBrowserPart or pool.factory.create
    entry.mounting=true
    entry.parts[part.role or part.name]=assert(createPart(mount,part),'deck browser chunk creation failed')
    entry.mounting=nil
    entry.nextPart=entry.nextPart+1
end

local function match(entries,models,job)
    local used={}
    for i,model in ipairs(models) do
        for _,entry in ipairs(entries) do
            if not used[entry] and M.sameLook(entry.look,model.look) then
                job.slots[i],used[entry]=entry,true
                break
            end
        end
    end
    for i=1,#models do
        if not job.slots[i] then
            for _,entry in ipairs(entries) do
                if not used[entry] then
                    job.slots[i],used[entry]=entry,true
                    break
                end
            end
        end
    end
end

function M.sameLook(a,b)
    if not a or not b then return false end
    for i=1,#b do
        if a[i]~=b[i] then return false end
    end
    return true
end

-- Models compare detached card and definition snapshots, even when a catalog is edited in place.
local function sameSnapshot(a,b,seen)
    if a==b then return true end
    if type(a)~='table' or type(b)~='table' then return false end
    seen=seen or {}
    if seen[a] then return seen[a]==b end
    seen[a]=b
    for key,value in pairs(a)do if not sameSnapshot(value,b[key],seen)then return false end end
    for key in pairs(b)do if a[key]==nil then return false end end
    return true
end

local function copyInput(display)
    return {display.name,display.text or false,display.upgradeText or false,
        display.combatText or false,display.upgradeCombatText or false}
end

local function matchesModel(previous,display,catalogEntry,copy,instance,shell)
    return previous and previous.display==display and previous.browserShell==shell
        and M.sameLook(previous.copyInput,copy) and sameSnapshot(previous.instance,instance)
        and sameSnapshot(previous.printed,catalogEntry)
end

local function modelLook(definition,instance,display,base,pile,text)
    return {definition.id,definition.type,definition.rarity or false,definition.color or false,
        definition.originalV4 and definition.originalV4.role or false,display.name,not not instance.upgraded,
        definition.repeatable and (instance.upgrades or 1) or false,definition.cost,definition.costMode or false,
        base or false,not not pile,text}
end

function M.model(deck,presentation,instance,previous,printedField,cardBody)
    local battle=deck.pileKind and deck.battle
    local permanent=not deck.pileKind and not deck.previewInfo
    local display=assert(presentation[instance.cardId],'missing browser presentation')
    local printed=deck.catalog.cards[instance.cardId]
    local copy=permanent and copyInput(display)
    if permanent and matchesModel(previous,display,printed,copy,instance,deck.browserShell) then return previous end
    local definition=Combat.cardDefinition(battle or {catalog=deck.catalog},instance)
    local base=printedField(printed,instance,'cost')
    local text=cardBody(display,definition,instance,battle)
    return {definition=definition,display=display,instance=instance,text=text,base=base,
        permanent=permanent,printed=permanent and Combat.copy(printed),copyInput=copy,browserShell=deck.browserShell,
        look=modelLook(definition,instance,display,base,deck.pileView,text)}
end

local function rememberModel(entry,model)
    entry.model=model.permanent and model or nil
end

local function discardModels(entries)
    for _,entry in ipairs(entries)do entry.model=nil end
end

local function showHit(hit)
    if hit.visible~=true then
        assert(hit:SetVisible(true)~=false,'deck browser hit visibility rejected')
    end
end

local function prepare(pool,job)
    local i=job.next
    if not job.assigned then
        if i<=#job.cards then
            local instance=job.cards[i]
            job.models[i]=pool.model(instance,job.priorModels[instance.uid])
            job.next=i+1
            return
        end
        match(pool.entries,job.models,job)
        job.assigned,job.next,job.priorModels=true,1,nil
        return
    end
    if i>#job.cards then
        assert(pool.container:SetVisible(true)~=false,'deck browser container visibility rejected')
        if not live(pool,job) then return end
        job.ready=true
        return
    end
    local entry=job.slots[i]
    if not entry then
        assert(#pool.entries+#pool.retired<M.pageSize,'deck browser still owns retired native controls')
        job.slots[i]=create(pool,job)
        return -- Template creation is an independent budgeted operation.
    end
    assert(entryAlive(entry),'deck browser entry was destroyed')
    local part=job.parts and job.parts[entry.nextPart]
    if part then
        mountPart(pool,entry,part,job)
        return
    end
    local model=job.models[i]
    local unchanged=M.sameLook(entry.look,model.look)
    entry.look,entry.model=nil,nil
    pool.paint(entry,model,unchanged,function()return live(pool,job) and entryAlive(entry) end)
    if not live(pool,job) then return end
    assert(entryAlive(entry),'deck browser entry was destroyed while painting')
    local x,y=((i-1)%columns-2)*stepX,pool.startY-math.floor((i-1)/columns)*stepY
    if entry.position~=i then assert(entry.root:SetAnchoredPosition(x,y)~=false,'deck browser position rejected') end
    if not live(pool,job) then return end
    entry.position,entry.look,entry.instance=i,model.look,job.cards[i]
    entry.hit.raycastTarget=true
    if not live(pool,job) then return end
    showHit(entry.hit)
    if not live(pool,job) then return end
    assert(entry.root:SetVisible(true)~=false,'deck browser entry visibility rejected')
    if not live(pool,job) then
        if entry.root.alive~=false then hide(entry) end
        return
    end
    rememberModel(entry,model)
    job.next=i+1
end

function M.new(container,factory,platform,click,startY,model,paint,pick)
    local pool={container=container,factory=factory,quality=platform.visualQualityFactory,pointerBlocked=platform.pointerBlocked,
        cursor=platform.cursorEvents or {},click=click,startY=startY,model=model,paint=paint,pick=pick,entries={},retired={},revision=0,changing=0}
    function pool:cancel()
        self.revision=self.revision+1
        local revision=self.revision
        self.job=nil
        self.changing=self.changing+1
        local ok,reason=pcall(function()
            if self.container.alive~=false and self.container.visible~=false then self.container:SetVisible(false) end
            for _,entry in ipairs(self.entries) do
                if self.revision~=revision then break end
                hide(entry)
            end
        end)
        self.changing=self.changing-1
        assert(ok,reason)
        return revision
    end
    local function retryRetired()
        local retired=pool.retired
        pool.retired={}
        for _,entry in ipairs(retired) do retire(pool,entry) end
    end
    local function titleDebt()
        if pool.titleBusy then return true end
        for _,entry in ipairs(pool.retired)do if entry.titleRetiring then return true end end
        return false
    end
    local function keepTitleUntilDead(entries)
        for _,entry in ipairs(entries)do entry.titleRetiring=true end
    end
    function pool:release(engineDestroyed,atTitle)
        if engineDestroyed then self.job=nil;self.dead=true
        elseif not atTitle then self:cancel() end
        local entries,incomplete=self.entries,self.incomplete
        self.entries,self.incomplete={},nil
        if atTitle then
            keepTitleUntilDead(entries)
            keepTitleUntilDead(self.retired)
            if incomplete then incomplete.titleRetiring=true end
        end
        retryRetired()
        if incomplete then retire(self,incomplete) end
        for _,entry in ipairs(entries) do retire(self,entry) end
    end
    function pool:releaseForTitle()
        if self.dead or self.job or self.titleBusy or self.stepping or self.changing>0 then return false end
        self.titleBusy=true
        local ok,reason=pcall(self.release,self,false,true)
        self.titleBusy=false
        if not ok then error(reason,0) end
        return true
    end
    function pool:serviceTitleRetirement(dt)
        if self.dead or self.titleBusy or not titleDebt() then return end
        if type(dt)~='number' or not (dt>=0 and dt<math.huge) then return end
        self.titleElapsed=(self.titleElapsed or 0)+dt
        if self.titleElapsed<.25 then return end
        self.titleElapsed,self.titleBusy=0,true
        retryRetired()
        self.titleBusy=false
    end
    local function syncQuality()
        local quality=pool.quality
        if not quality or not quality.browserParts then return end
        local parts,tier=quality.browserParts()
        if pool.qualityParts~=parts then
            pool:release()
            pool.qualityParts=parts
        end
        return parts,tier
    end
    function pool:request(cards)
        if self.dead then return end
        if titleDebt() then self.job={waitingForTitle=cards};return end
        local parts,tier=syncQuality()
        local revision=self:cancel()
        if self.revision~=revision or self.dead then return end
        retryRetired()
        if self.revision~=revision or self.dead then return end
        for i=#self.entries,1,-1 do
            if not entryAlive(self.entries[i]) then
                retire(self,table.remove(self.entries,i))
                if self.revision~=revision or self.dead then return end
            end
        end
        local priorModels={}
        for _,entry in ipairs(self.entries)do
            local prior=entry.model
            if prior and prior.instance.uid~=nil then priorModels[prior.instance.uid]=prior end
        end
        self.job={parts=parts or self.factory.parts,tier=tier,cards=cards,models={},priorModels=priorModels,slots={},next=1,yielded=false,ready=#cards==0}
    end
    local function nextJob(self)
        local job=self.job
        if self.stepping or self.changing>0 or not job or job.ready or job.error then return end
        if not job.waitingForTitle then return job end
        if not titleDebt() then self:request(job.waitingForTitle) end
    end
    function pool:step()
        local job=nextJob(self)
        if not job then return end
        if not job.yielded then job.yielded=true;return end
        local clock=self.factory.clock or os.clock
        local start=clock()
        self.stepping=true
        repeat
            local ok,reason=pcall(prepare,self,job)
            if not ok and self.creating then
                self.creating=nil
                recoverShell(self)
            end
            if not ok and self.incomplete then
                local incomplete=self.incomplete
                self.incomplete=nil
                retire(self,incomplete)
            end
            if not ok and job.assigned then
                local entry=job.slots[job.next]
                if entry and entry.mounting then
                    -- A failed bridge can leave an attached child even when it
                    -- returned no handle. The owned root retires that subtree.
                    for i,owned in ipairs(self.entries)do
                        if owned==entry then retire(self,table.remove(self.entries,i));break end
                    end
                end
            end
            if not live(self,job) then break end
            if not ok then
                discardModels(self.entries)
                job.priorModels=nil
                local revision=self:cancel()
                if self.revision==revision and not self.dead then self.job=job;job.error=tostring(reason) end
                break
            end
        until job.ready or clock()-start>=(self.factory.budget or .004)
        self.stepping=false
    end
    return pool
end

function M.titleResidency(pool,deck)
    local released
    return function(_,host,dt)
        if not pool then return end
        pool:serviceTitleRetirement(dt)
        if not (host.sessionPaused and host.mode=='menu') then released=false
        elseif not released and not deck.visible then released=pool:releaseForTitle() end
    end
end

function M.bindPileReturn(deck, button, platform, cursor, clickEvent, revision)
    local hit,art=button:GetChild('hit'),button:GetChild('art')
    local chrome=art:GetChild('roundedButton')
    local palette=Theme.officialAssets.pileReturnPalette
    local held,released,observed,hovered
    local painted='normal'
    local function available()
        return deck.visible and deck.browserShell and not deck.choiceToken and not deck.detailOnly
    end
    local function currentReturnToken(token)
        return token and available() and token.generation==deck.generation and token.run==deck.run
            and token.revision==revision()
    end
    local function paint(state)
        if painted==state then return end
        painted=state
        RoundedButton.paint(chrome,palette[state],platform.color)
        local scale=state=='pressed' and Theme.layout.deckView.pressedScale or 1
        art:SetLocalScale(scale,scale,1)
    end
    local function reset()
        held,released,hovered=nil,nil,nil
        paint('normal')
    end
    local function touch(event) return event and event.touchId end
    if cursor.CursorEnter then
        hit:AddCursorEventListener(cursor.CursorEnter,function()
            if not available() or Pointer.blocked(platform) then return end
            hovered=true
            if not held then paint('hover') end
        end)
    end
    for _,kind in pairs({cursor.CursorExit,cursor.CursorEndDrag})do
        hit:AddCursorEventListener(kind,function(event)
            local owner=held or released
            if not owner or not event or owner.touch==touch(event) then reset() end
        end)
    end
    if cursor.CursorDown and cursor.CursorUp then
        hit:AddCursorEventListener(cursor.CursorDown,function(event)
            if currentReturnToken(held) and held.touch~=touch(event) then return end
            observed,held,released=true,nil,nil
            if not available() or Pointer.blocked(platform) then reset();return end
            if touch(event)~=nil then hovered=nil end
            held={generation=deck.generation,run=deck.run,revision=revision(),touch=touch(event)}
            paint('pressed')
        end)
        hit:AddCursorEventListener(cursor.CursorUp,function(event)
            if not held or held.touch~=touch(event) then return end
            released,held=currentReturnToken(held) and held or nil,nil
            paint(released and hovered and 'hover' or 'normal')
        end)
    end
    hit:AddCursorEventListener(clickEvent,function(event)
        if not available() or Pointer.blocked(platform) then return false end
        if observed or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then
            if not currentReturnToken(released) or released.touch~=touch(event) then return false end
            released=nil
        end
        return deck:back()
    end)
    return reset
end

return M
