-- Presentation state from ShopScreen's hover and touchscreen-confirm paths.
-- Offers remain owned by the current run; this module never changes inventory.
local Theme = require('abyss_theme')
local Pointer = require('abyss_pointer_input')
local L = Theme.layout.nativeNode.shop
local M = {}
local integer=require('abyss_numbers').integer

local function bindOutside(state, owner, hit, clickEvent, cursor, platform, current)
    local active,foreground,released,observed={},{},nil,false
    local relicTouches,relicFlow={},nil
    local noTouch={}
    local function key(event) return event and event.touchId or noTouch end
    local function ready(token)
        return token and not owner.busy and not owner.presentationBusy and not owner.shopBusy and not Pointer.blocked(platform)
            and state.selected==token.selection and current(token.selection)
    end
    local function matches(token,event) return token and token.touch==(event and event.touchId) end
    local function sameRelicShop()
        return relicFlow and owner.run and owner.run.nodeFlow==relicFlow and not relicFlow.complete
    end
    local function cancel(event)
        active[key(event)]=nil
        if matches(released,event) then released=nil end
        return true
    end
    state.resetOutside=function()
        active,foreground,released={},{},nil
        if relicFlow and not sameRelicShop() then relicTouches,relicFlow={},nil end
    end
    state.ownsOutsideRelicTouch=function(event)
        local touch=event and event.touchId
        return touch~=nil and sameRelicShop() and relicTouches[touch]==true
    end
    state.foregroundDown=function(event)
        observed=true
        relicTouches[key(event)]=nil
        foreground[key(event)]=true;cancel(event)
    end
    state.foregroundUp=function(event)
        if foreground[key(event)] then foreground[key(event)]=false end
    end
    state.foregroundClick=function(event)
        if event and event.touchId~=nil then foreground[key(event)]=nil;return end
        for touch,down in pairs(foreground)do if not down then foreground[touch]=nil end end
    end
    state.foregroundCancel=function(event) foreground[key(event)]=nil;cancel(event) end
    local function foregroundActive()
        for _,down in pairs(foreground)do if down then return true end end
        return false
    end
    if cursor and cursor.CursorDown and cursor.CursorUp then
        hit:AddCursorEventListener(cursor.CursorDown,function(event)
            observed=true
            relicTouches[key(event)]=nil
            if foreground[key(event)] then return true end
            foreground[key(event)]=nil;released=nil
            local token={selection=state.selected,touch=event and event.touchId}
            if not ready(token) then token.selection=nil
            elseif token.touch~=nil and token.selection.category=='relics' then
                -- Quote changes, cancellation and read-only covers still belong to this shop.
                if not sameRelicShop() then relicTouches,relicFlow={},token.selection.flow end
                relicTouches[token.touch]=true
            end
            active[key(event)]=token
            return true
        end)
        hit:AddCursorEventListener(cursor.CursorUp,function(event)
            local held=active[key(event)];active[key(event)]=nil
            if held then released=ready(held) and held or nil end
            return true
        end)
        for _,kind in ipairs({'CursorDrag','CursorExit','CursorEndDrag'}) do
            if cursor[kind] then hit:AddCursorEventListener(cursor[kind],cancel) end
        end
    end
    hit:AddCursorEventListener(clickEvent,function(event)
        local token=released
        if observed then
            local touch=event and event.touchId
            if not token or touch~=nil and token.touch~=touch or touch==nil and next(active)~=nil then return true end
            released=nil
        else token={selection=state.selected} end
        if Pointer.blocked(platform) or foregroundActive() then return true end
        if ready(token) then state:cancel() end
        -- This surface never dispatches to purchase, leave, or another page.
        return true
    end)
end

function M.new(owner, root, options, refreshSelection)
    local state = { entries = {}, scales = {}, revision = 0 }
    local retry = {}
    local function mobile() return options.touchScreen and options.touchScreen() == true end
    local function refresh(previous)
        if mobile() and refreshSelection then refreshSelection(previous)
        else owner:render() end
    end
    local function current(q)
        if not q or not owner.visible or owner.run ~= q.run or owner.map ~= q.map
            or owner.mode ~= 'main' or owner.run.phase ~= 'node' or owner.run.nodeFlow ~= q.flow
            or q.flow.complete then return false end
        local offer = q.flow[q.category] and q.flow[q.category][q.slot]
        return offer == q.offer and not offer.sold and not offer.unavailable
            and offer.id == q.id and offer.price == q.price and offer.upgraded == q.upgraded
    end
    local function observe(q)
        if not q or q.retired then return false end
        if not current(q) then q.retired=true;return false end
        return true
    end
    function state:bindOutside(hit,clickEvent,cursor,platform)
        bindOutside(self,owner,hit,clickEvent,cursor,platform,current)
    end
    function state:clear()
        if self.resetOutside then self.resetOutside() end
        local repaint=self.selected~=nil or self.focus~=nil or self.readOnlyPotion~=nil or self.dirty
        self.selected, self.focus, self.readOnlyPotion = nil, nil, nil
        if repaint then self.dirty=true;self:paint(1) end
    end
    function state:retire()
        self.revision=self.revision+1
        self.entries={}
        self:clear()
    end
    function state:begin()
        self.revision=self.revision+1
        if self.resetOutside then self.resetOutside() end
        self.dirty,self.repaint=true,true
        self.entries = {}
        self.focus, self.readOnlyPotion = nil, nil
        if self.selected and (not observe(self.selected) or self.selected.purchasable and owner.run.gold < self.selected.price) then self.selected = nil end
    end
    function state.inspectable(_self,category,offer)
        return mobile() and category=='relics' and not offer.sold and not offer.unavailable
    end
    function state.tracksReadOnlyPotion(_self,category,poor)
        return poor and category=='potions' and mobile()
    end
    local function callbacks(key,identity)
        local revision=state.revision
        local function ownsQuote()
            local quote=state.entries[key]
            return revision==state.revision and quote and quote.identity==identity and observe(quote)
        end
        return function()
            if not ownsQuote() then return false, 'stale_action' end
            local q=state.entries[key]
            if q.purchasable and owner.run.gold<q.price then return false,'insufficient_gold' end
            if q.category=='potions' and not mobile() then
                state.selected = nil
                return q.handler()
            end
            local previous=state.selected
            if q.category~='potions' and previous and previous.key==key then
                state.selected = nil
            else
                state.selected = q
            end
            owner.notice=not q.purchasable and q.reason or ''
            refresh(previous)
            return true
        end, ownsQuote
    end
    function state:bind(key, category, slot, handler, name, description, enabled, reason)
        local flow = owner.run.nodeFlow
        local offer = flow[category][slot]
        local identity={}
        self.entries[key]={key=key,category=category,slot=slot,offer=offer,id=offer.id,price=offer.price,
            upgraded=offer.upgraded,run=owner.run,map=owner.map,flow=flow,
            handler=handler,name=name,description=description,purchasable=enabled,reason=reason,identity=identity}
        return callbacks(key,identity)
    end
    function state:refresh(action)
        if self.resetOutside then self.resetOutside() end
        self.revision=self.revision+1
        self.focus,self.readOnlyPotion,self.dirty=nil,nil,true
        for key,quote in pairs(self.entries) do
            local prior=owner.actions[key]
            local invoke,ownsQuote=callbacks(key,quote.identity)
            action(key,prior.enabled,invoke,prior.reason,prior.poor,prior.observe and ownsQuote)
        end
        self:paint(0)
    end
    function state:footer()
        local selected = self.selected
        if not selected or not observe(selected) then self.selected = nil; return end
        local q = self.entries[selected.key]
        if not q or q.offer ~= selected.offer or q.price ~= selected.price then self.selected = nil; return end
        local revision,key,identity=self.revision,selected.key,selected.identity
        local function ownsSelection()
            local choice=self.selected
            return revision==self.revision and choice and choice.identity==identity and observe(choice)
        end
        local function buy()
            if not ownsSelection() then return false,'stale_action' end
            local quote=self.entries[key]
            if not quote.purchasable then return false,'unavailable_action' end
            self.selected = nil
            return quote.handler()
        end
        return '取消选择', q.purchasable and ('购买 · ' .. integer(selected.price)) or '暂不可购买', q.purchasable, buy, nil, ownsSelection
    end
    function state:cancel()
        local previous=self.selected
        if not previous then return false end
        self:clear(); refresh(previous); return true
    end
    function state:enter(key)
        if mobile() or not owner.visible or owner.shopBusy or owner.shopOpen==false or owner.mode ~= 'main' then return end
        local q = self.entries[key]
        -- Insufficient funds must not prevent reading a card or item.
        if q and not q.offer.sold and not q.offer.unavailable then self.focus = key;self.dirty=true end
    end
    local function readOnlyQuote(key)
        local quote = state.entries[key]
        if mobile() and owner.shopOpen and quote and quote.category=='potions' and not quote.purchasable
            and observe(quote) and owner.run.gold < quote.price then return quote end
    end
    function state:beginReadOnlyPotion(key)
        local quote = readOnlyQuote(key)
        if not quote then return end
        self.selected = nil -- the warning render will clear the previous confirmation
        return quote
    end
    function state:previewUnaffordablePotion(pressed)
        -- Rendering rebinds the slot. The original offer, id and price must still own it.
        if not observe(pressed) then return end
        local quote = readOnlyQuote(pressed.key)
        if not quote then return end
        self.readOnlyPotion, self.dirty = quote, true
        self:paint(0)
    end
    function state:exit(key) if self.focus == key then self.focus = nil;self.dirty=true end end
    function state:isSelected(key) return self.selected and self.selected.key == key end
    local function paintGeometry(box,i,x,scale,repaint)
        -- Counter-scale its hit area so animation never churns pointer focus.
        local hit=box:GetChild('hit')
        local cardAnchor,hitAnchor
        if repaint then
            cardAnchor=box:SetAnchoredPosition(x,L.cardRows[i])
            hitAnchor=hit:SetAnchoredPosition(0,0)
        end
        local cardScale=box:SetLocalScale(scale,scale,1)
        local hitScale=hit:SetLocalScale(1/scale,1/scale,1)
        local price=root:GetChild('price'..i):SetAnchoredPosition(x,L.priceRows[i]-(scale-1)*Theme.layout.card.size[2]/2)
        return cardAnchor~=false and hitAnchor~=false and cardScale~=false and hitScale~=false and price~=false
    end
    local function submitCard(i,x,scale,hot,geometryChanged,glowChanged,repaint)
        local box=root:GetChild('card'..i)
        local geometry,glow
        retry[i]=true
        if geometryChanged then geometry=paintGeometry(box,i,x,scale,repaint) end
        if glowChanged then glow=box:GetChild('glow'):SetVisible(hot) end
        retry[i]=geometry==false or glow==false
    end
    local function paintCard(i,x,focused,amount,repaint)
        repaint=repaint or retry[i]
        local key='shopView/card'..i
        local hot=focused==key
        local target=hot and L.hoverScale or 1
        local old=state.scales[i] or 1
        local scale=old+(target-old)*amount
        local moving=math.abs(scale-target)>=.001
        if not moving then scale=target end
        local geometryChanged=repaint or scale~=old
        local glowChanged=repaint or hot~=(state.paintedFocus==key)
        if geometryChanged or glowChanged then
            submitCard(i,x,scale,hot,geometryChanged,glowChanged,repaint)
        end
        state.scales[i]=scale
        return moving or retry[i]
    end
    local function paintDetail(q)
        local detail=root:GetChild('detail')
        local visible=detail:SetVisible(q~=nil)
        if q then
            detail:GetChild('name').text=q.name
            detail:GetChild('description').text=q.description
        end
        return visible~=false
    end
    local function paintSelectedDetail(self,focused)
        local q = focused and self.entries[focused] or self.readOnlyPotion
        local detail=q and q.category~='cards' and q or nil
        -- The paint cache tracks the quote identity without owning its run.
        local identity=detail and detail.identity
        if self.repaint or self.retryDetail or identity~=self.paintedDetailIdentity then
            self.retryDetail=not paintDetail(detail)
            self.paintedDetailIdentity=identity
        end
    end
    function state:paint(dt)
        if not self.dirty then return end
        local focused = self.selected and self.selected.key or self.focus
        local amount = math.min(1, math.max(0, dt) / L.hoverDuration)
        local moving=false
        for i, x in ipairs(L.columns) do
            moving=paintCard(i,x,focused,amount,self.repaint) or moving
        end
        paintSelectedDetail(self,focused)
        self.paintedFocus=focused
        self.dirty,self.repaint=moving or self.retryDetail,nil
    end
    function state:update(dt)
        if self.selected and (not observe(self.selected) or self.selected.purchasable and owner.run.gold < self.selected.price) then
            self:clear(); owner:render(); return
        end
        if not owner.visible or owner.mode ~= 'main' or not owner.run.nodeFlow
            or owner.run.nodeFlow.type ~= 'shop' then self:clear();return end
        if self.focus and not current(self.entries[self.focus]) then self.focus = nil;self.dirty=true end
        local potion = self.readOnlyPotion
        if potion and (not mobile() or not current(potion) or owner.run.gold >= potion.price) then
            self.readOnlyPotion, self.dirty = nil, true
        end
        self:paint(dt)
    end
    return state
end
return M
