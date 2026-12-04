-- A view of an existing core selection. Only the confirm callback issues a command.
local Combat=require("abyss_combat")
local Theme=require("abyss_theme")
local layout=Theme.layout.combatChoice
local PAGE_SIZE=layout.columns*layout.rows
local CardDisplay=require("abyss_card_display")
local BrowsePreview=require('abyss_card_browse_preview')
local Keywords=require("abyss_card_keywords")
local CardSkin=require("abyss_card_skin")
local M={}
local Pointer = require('abyss_pointer_input')
local types={attack="攻击",skill="技能",power="能力",status="状态",curse="诅咒"}
local states={"normal","hover","pressed","disabled"}
local kinds={"potion","discard","scry","hand","pile"}
local fields={potion='pendingPotionChoice',discard="pendingDiscard",scry="pendingScry",hand="pendingHandChoice",pile='pendingPileChoice'}
local function pending(run)
    if not run or run.phase~="combat" or not run.combat or run.combat.phase~="player" then return end
    for _,kind in ipairs(kinds) do
        local choice=run.combat[fields[kind]]
        if choice then return kind,choice end
    end
end
local function index(pile)
    local result={}
    for _,card in ipairs(pile or {}) do result[card.uid]=card end
    return result
end
local function candidates(run,kind,choice)
    local battle=run.combat
    if choice.turn~=battle.turn then return end
    if kind=='potion'then
        local view=require('abyss_potion_stance').view(battle,run.combatGeneration)
        return view and view.options
    end
    if kind=='pile' then
        local view=require('abyss_pile_choice').view(battle)
        if not view or view.generation~=run.combatGeneration then return end
        local source=index(battle[view.source]);local result={}
        for i,uid in ipairs(view.candidateUids) do result[i]=source[uid];if not result[i] then return end end
        return result
    end
    local source=kind=="scry" and index(battle.draw) or index(battle.hand)
    local uids=kind=="scry" and choice.candidateUids or choice.handUids
    if type(uids)~="table" then return end
    if kind=="scry" then
        if choice.drawSize~=#battle.draw or #uids>#battle.draw then return end
    elseif #uids~=#battle.hand then return end
    local cards,seen={},{}
    for i,uid in ipairs(uids) do
        local card=source[uid]
        if not card or seen[uid] then return end
        if kind=="scry" then
            if battle.draw[#battle.draw-i+1]~=card then return end
        elseif battle.hand[i]~=card
            or choice.cardIds and choice.cardIds[i]~=card.cardId
            or choice.upgraded and choice.upgraded[i]~=(card.upgraded==true) then return end
        seen[uid]=true;cards[i]=card
    end
    return cards
end
local function facts(cards,kind)
    local result={}
    for i,card in ipairs(cards) do
        result[i]=kind=='potion'and {option=card,id=card.id,name=card.name,text=card.text}
            or {card=card,uid=card.uid,id=card.cardId,upgraded=card.upgraded==true}
    end
    return result
end
local function matches(cards,saved,kind)
    if not cards or #cards~=#saved then return false end
    for i,card in ipairs(cards) do
        local old=saved[i]
        if kind=='potion'then
            if old.option~=card or old.id~=card.id or old.name~=card.name or old.text~=card.text then return false end
        elseif old.card~=card or old.uid~=card.uid or old.id~=card.cardId or old.upgraded~=(card.upgraded==true) then return false end
    end
    return true
end
function M.new(root,presentation,clickEvent,platform,onConfirm)
    assert(type(onConfirm)=="function","missing choice command callback")
    local view={root=root,visible=false,generation=0,selected={},page=1}
    local cursor=platform.cursorEvents or {}
    local pointerObserved=false
    local preview=platform.cardBrowsePreview or BrowsePreview.disabled
    local grid=root:GetChild("cards")
    local list
    local material=platform.choiceMaterial
    local function actionReady()
        if not material then return true end
        return material:ready()
    end
    local gestures=setmetatable({}, {__mode='k'})
    local function alive() return not view.destroyed and root.alive~=false end
    local function invalidate()
        view.generation=view.generation+1
        for gesture in pairs(gestures) do
            gesture.held,gesture.released=nil,nil
            gestures[gesture]=nil
        end
    end
    local function renderOwner()
        local generation=view.generation
        return function()return alive() and view.generation==generation end
    end
    local function child(name) return assert(root:GetChild(name),"missing choice control "..name) end
    local function caption(box,value)
        for _,state in ipairs(states) do box:GetChild("hit"):GetChild(state):GetChild("label").text=value end
    end
    local function colour(c) return platform.color(c.r,c.g,c.b,c.a) end
    local function openForInput(duringConfirm)
        return alive() and view.visible and view.enabled and (not view.confirming or duringConfirm)
    end
    local function fresh(duringConfirm)
        local c=view.context
        if not openForInput(duringConfirm) or not c or view.run~=c.run
            or c.run.phase~="combat" or c.run.combat~=c.battle or c.battle.phase~="player"
            or c.run.combatGeneration~=c.combatGeneration or c.battle.turn~=c.turn then return false end
        local kind,choice=pending(c.run)
        return kind==c.kind and choice==c.pending and choice.token==c.token and choice.turn==c.pendingTurn
            and choice.count==c.count and choice.mode==c.mode
            and #c.battle.hand==c.handSize and #c.battle.draw==c.drawSize
            and matches(candidates(c.run,kind,choice),c.cards,kind)
    end
    function view:ownsRecovery(context)
        return context~=nil and self.context==context and fresh()
            and context.battle.combatGeneration==context.combatGeneration
    end
    local function limit() return view.context.kind=="scry" and #view.cards or view.context.count or 1 end
    local function countAllowed()
        return view.context.kind=="scry" or #view.selected==limit()
    end
    local function selected(uid)
        for i,value in ipairs(view.selected) do if value==uid then return i end end
    end
    local function paintArt(face,definition,nativeArt,uid,owns)
        if not owns() then return false end
        local art=face:GetChild('art')
        local function ownsArt() return owns() and art.alive~=false end
        if not ownsArt() then return false end
        CardDisplay.writeArt(art,definition,function(control,id)control:SetImage(platform.imageSource,id)end,face,ownsArt)
        if not ownsArt() then return false end
        CardDisplay.writeNativeArt(face,definition,nativeArt,platform,art,uid)
        return owns()
    end
    local function paintBody(face,display,definition,instance,battle,owns)
        if not owns() then return false end
        local label=face:GetChild('label')
        local function ownsLabel() return owns() and label.alive~=false end
        if not ownsLabel() then return false end
        local text=CardDisplay.combatText(display,definition,instance,Combat.cardPreview(battle,instance),battle)
        CardDisplay.writeBody(label,text,face,nil,nil,ownsLabel)
        return ownsLabel()
    end
    local function paintTitle(face,display,definition,instance,owns)
        local title=face:GetChild('name')
        if not owns() then return false end
        local cardType=face:GetChild('type')
        if not owns() then return false end
        CardDisplay.writeTitle(title,display.name,instance.upgraded,
            definition.repeatable and (instance.upgrades or 1) or nil,cardType,types[definition.type] or definition.type,nil,owns)
        if not owns() then return false end
        local titleColour=colour(Theme.cardSkin.text.title)
        if not owns() or title.alive==false then return false end
        title.fontColor=titleColour
        return owns()
    end
    local function paintCard(face,instance,owns)
        local battle=view.context.battle
        local definition=Combat.cardDefinition(battle,instance)
        local display=assert(presentation[instance.cardId],"missing choice presentation "..instance.cardId)
        if not paintTitle(face,display,definition,instance,owns) then return end
        if not paintBody(face,display,definition,instance,battle,owns) then return end
        local cost=face:GetChild('cost')
        if not owns() or cost.alive==false then return end
        cost.text=definition.cost==-2 and '' or definition.costMode=='all_energy' and 'X' or tostring(definition.cost)
        if not paintArt(face,definition,display.nativeArt,instance.uid,owns) then return end
        local printed=battle.catalog.cards[instance.cardId]
        local base=instance.upgraded and printed.upgrade and printed.upgrade.cost or printed.cost
        return definition,base
    end
    local function paintSkin(face,definition,base,picked,owns)
        CardSkin.apply(face,definition,platform,{cost=definition.cost,baseCost=base,selected=picked,surfaceScope='choice',owns=owns})
    end
    local function cellOwner(entry)
        local binding=entry.binding
        local current=renderOwner()
        return function()return current() and entry.binding==binding and entry.face.alive~=false end
    end
    local function paintCell(entry)
        local instance,owns=entry.binding.instance,cellOwner(entry)
        require('abyss_page_reveal').registerSource(platform,'choicePanel')
        if not owns() then return false end
        local definition,base=paintCard(entry.face,instance,owns)
        if not definition or not owns() then return false end
        entry.definition,entry.base,entry.order=definition,base,nil
        return true
    end
    local function paintCellSelection(entry)
        local order=selected(entry.binding.instance.uid) or false
        if order~=entry.order then
            local owns=cellOwner(entry)
            paintSkin(entry.face,entry.definition,entry.base,order~=false,owns)
            if not owns() or entry.label.alive==false then return end
            entry.order=order
            entry.label.text=order and '已选 '..order or ''
            if not owns() then return end
        end
        if entry.hit.alive~=false then entry.hit.raycastTarget=not view.confirming end
    end
    local function paintOptions(kind,owns)
        for slot=1,2 do
            local option=child('option'..slot)
            local card=kind=='potion' and view.cards[slot]
            option:SetVisible(not not card)
            if not owns() then return end
            local hit=option:GetChild('hit')
            hit.interactable=not not card and not view.confirming;hit.raycastTarget=hit.interactable
            if card then
                local order=selected(card.id)
                caption(option,(order and '已选 '..order..' · ' or '')..card.name..'\n'..card.text)
            end
        end
    end
    local function paintChoiceStates(box,kind,picked)
        for _,state in ipairs(states) do
            local buttonState=box:GetChild("hit"):GetChild(state)
            for _,name in ipairs({'border','plate','label'})do
                buttonState:GetChild(name):SetVisible(kind=='potion')
            end
            local border=buttonState:GetChild("border")
            if border then border.imageColor=colour(picked and Theme.color.goldBright or Theme.color.goldDim) end
        end
    end
    local function paintChoiceCardFace(box,face,card,kind,order,picked,owns)
        if kind=='potion' then
            caption(box,(order and '已选 '..order..' · ' or '')..card.name..'\n'..card.text)
            return owns()
        end
        local definition,base=paintCard(face,card,owns)
        if not definition or not owns() then return false end
        paintSkin(face,definition,base,picked,owns)
        if not owns() then return false end
        -- Preserve the shared face's semantic caption for its native hit area.
        caption(box,face:GetChild('name').text..'\n'..face:GetChild('type').text
            ..' · 费用 '..face:GetChild('cost').text..'\n'..face:GetChild('label').text)
        return owns()
    end
    local function paintChoiceSlot(slot,kind,current)
        local box=child("card"..slot)
        local function owns()return current() and box.alive~=false end
        local card=view.cards[(view.page-1)*PAGE_SIZE+slot]
        box:SetVisible(card~=nil)
        if not owns() then return end
        local hit=box:GetChild("hit");hit.interactable=card~=nil and not view.confirming;hit.raycastTarget=hit.interactable
        if card then
            local order=selected(kind=='potion'and card.id or card.uid)
            local picked=order~=nil
            local face=assert(box:GetChild('face'),'missing choice card face')
            face:SetVisible(kind~='potion')
            box:GetChild('orderPlate'):SetVisible(kind~='potion' and picked)
            box:GetChild('order'):SetVisible(kind~='potion' and picked)
            box:GetChild('order').text=order and '已选 '..order or ''
            if not paintChoiceCardFace(box,face,card,kind,order,picked,owns) then return end
            paintChoiceStates(box,kind,picked)
        end
    end
    local function pileTitle()
        return view.context.mode=='omniscience' and '全知：选择免费打出两次的牌' or view.context.mode=='meditate' and '冥想：回收并保留' or view.context.mode=='headbutt' and '回收至牌堆顶' or '回收至手牌'
    end
    local function paintChoiceTitle(kind)
        child("title").text=kind=='potion'and '姿态药水：选择姿态'or kind=='pile' and pileTitle()
            or kind=="scry" and "占卜" or kind=="discard" and "选择弃牌"
            or view.context.mode=="put_on_deck" and "放回抽牌堆顶" or "选择消耗"
    end
    local function choiceInstructions(kind)
        local pileName=({draw='抽牌堆',discard='弃牌堆',exhaust='消耗堆'})[view.context.pending.source]
        return kind=='potion'and '选择一种姿态，必须完成选择。'or kind=='pile' and ('从'..(pileName or '牌堆')..'选择 '..limit()..' 张牌。')
            or kind=="scry" and "按选择顺序弃置；可不弃置。首张为抽牌堆顶。"
            or kind=="discard" and "选择 "..limit().." 张手牌弃置。" or "选择 1 张手牌。"
    end
    local function paintChoiceHint(kind)
        child("hint").text=choiceInstructions(kind).." 已选 "..#view.selected..(kind=='potion'and ' 种。'or " 张。")
            ..(list and kind~='potion' and #view.cards>PAGE_SIZE and ' 上下滚动浏览。' or '')
        child("status").text=view.error and "选择未提交，请重新确认。" or ""
    end
    local function paintChoiceNavigation(kind)
        local confirm=child("confirm")
        caption(confirm,kind=="scry" and (#view.selected==0 and "全部保留" or "确认弃置") or "确认选择")
        local confirmHit=confirm:GetChild("hit");confirmHit.interactable=countAllowed() and not view.confirming;confirmHit.raycastTarget=confirmHit.interactable
        if list then return end
        for _,name in ipairs({"before","after"}) do
            local box=root:GetChild(name)
            if box then
                box:SetVisible(#view.cards>PAGE_SIZE)
                local hit=box:GetChild("hit");hit.interactable=not view.confirming and (name=="before" and view.page>1 or name=="after" and view.page*PAGE_SIZE<#view.cards);hit.raycastTarget=hit.interactable
            end
        end
    end
    local function render()
        if not alive() or not view.visible then return end
        local owns=renderOwner()
        require('abyss_page_reveal').registerSource(platform,'choicePanel')
        if not owns() then return end
        local kind=view.context.kind
        paintChoiceTitle(kind)
        paintChoiceHint(kind)
        if list then
            paintOptions(kind,owns)
            if owns() then list:repaint() end
        else
            for slot=1,PAGE_SIZE do
                if not owns() then return end
                paintChoiceSlot(slot,kind,owns)
            end
        end
        if owns() then paintChoiceNavigation(kind) end
    end
    local function retire(self)
        invalidate()
        self.visible,self.enabled,self.confirming,self.run,self.context=false,false,false,nil,nil
        self.cards,self.selected,self.page,self.error={}, {},1,nil
    end
    function view:onEngineDestroy()
        if self.destroyed then return end
        self.destroyed=true
        retire(self)
        if material then material:abandon() end
        if list then list:onEngineDestroy() end
        preview.clear(self)
    end
    function view:close()
        local visible=self.visible
        retire(self)
        if not alive() then self:onEngineDestroy();return visible end
        local owns=renderOwner()
        preview.clear(self)
        if not owns() then return visible end
        if list then list:close() end
        if owns() and not self.visible then root:SetVisible(false) end
        if material and owns() then material:release() end
        return visible
    end
    local function publishContext(run,kind,choice,cards)
        invalidate()
        view.run,view.cards,view.selected,view.page,view.error=run,cards,{},1,nil
        local battle=run.combat
        local context={run=run,battle=battle,turn=battle.turn,combatGeneration=run.combatGeneration,
            kind=kind,pending=choice,token=choice.token,pendingTurn=choice.turn,count=choice.count,mode=choice.mode,
            cards=facts(cards,kind),handSize=#battle.hand,drawSize=#battle.draw}
        view.context,view.confirming=context,false
        if list then
            if kind=='potion' then list:close() else list:open(context,cards) end
        end
        return alive() and view.context==context
    end
    local function showChoice()
        local owns=renderOwner()
        view.visible=true
        if material then material:request(view.context.kind) end
        root:SetVisible(true)
        if not owns() then return view.visible end
        root:SetAsLastSibling()
        if owns() then render() end
        return view.visible
    end
    local function canPage(cards)
        return list or #cards<=PAGE_SIZE or root:GetChild('before') and root:GetChild('after')
    end
    function view:refresh(run,enabled)
        if not alive() then self:onEngineDestroy();return false end
        local kind,choice=pending(run)
        if enabled~=true or not choice then self:close();return false end
        local cards=candidates(run,kind,choice)
        if not cards or #cards==0 then self:close();return false,"stale_choice_candidates" end
        if not canPage(cards) then
            self:close();return false,"choice_page_controls_missing"
        end
        local old=self.context
        self.enabled=true
        local owns=renderOwner()
        preview.clear(self)
        if not owns() then return self.visible end
        if not old or self.run~=run or old.pending~=choice or not fresh(true) then
            if not publishContext(run,kind,choice,cards) then return self.visible end
        end
        return showChoice()
    end
    function view:update(dt)
        if not alive() then return end
        if material then material:step() end
        if not alive() then return end
        if list and self.visible and root.active~=false then list:update() end
        if alive() then preview.update(self,dt) end
    end
    function view.presentationReady(_)
        local ready,reason,count=actionReady()
        if not ready then return false,reason,count end
        if not list then return true end
        return list:ready(layout.rows)
    end
    function view:resize()
        invalidate()
        preview.clear(self)
        return self.visible
    end
    function view.setPresentation(_,value)
        assert(type(value)=="table","invalid choice presentation")
        presentation=value;invalidate()
        local owns=renderOwner()
        if list then list:repaint(true)end
        if owns() then render() end
    end
    function view:select(slot)
        if not fresh() then return false,"stale_choice" end
        if not actionReady() then return false,"choice_preparing" end
        local maxSlot=list and #self.cards or PAGE_SIZE
        if type(slot)~="number" or slot%1~=0 or slot<1 or slot>maxSlot then return false,"invalid_choice_slot" end
        local card=self.cards[(self.page-1)*PAGE_SIZE+slot]
        if not card then return false,"invalid_choice_slot" end
        local key=self.context.kind=='potion'and card.id or card.uid
        local at=selected(key)
        if at then table.remove(self.selected,at)
        elseif limit()==1 then self.selected={key}
        elseif #self.selected<limit() then self.selected[#self.selected+1]=key
        else return false,"too_many_choices" end
        invalidate();self.error=nil;render();return true
    end
    local function ownsContext(context)
        return alive() and view.context==context
    end
    local function beginConfirm(context)
        view.confirming=true
        invalidate()
        local generation=view.generation
        render()
        if not ownsContext(context) then return false end
        if view.generation==generation and fresh(true) then return true end
        view.confirming=false
        view:refresh(context.run,true)
        return false
    end
    local function finishConfirm(context,ok,reason)
        if not ownsContext(context) then return end
        view.confirming=false
        if ok then
            view:refresh(context.run,true)
        else
            view.error=reason or "choice_rejected"
            render()
        end
    end
    function view:confirm()
        if not fresh() then return false,"stale_choice" end
        if not self:presentationReady() then return false,"choice_preparing" end
        if not countAllowed() then return false,"invalid_choice_count" end
        local context=self.context
        local uids={};for i,uid in ipairs(self.selected) do uids[i]=uid end
        if not beginConfirm(context) then return false,"stale_choice" end
        local called,ok,reason=pcall(onConfirm,context.kind,uids,context.token,context.combatGeneration,context.battle)
        if not called then reason,ok=ok,false end
        finishConfirm(context,ok,reason)
        if not ok then return false,reason end
        return true,reason
    end
    local function bind(hit,action,current,cardSlot,liveCell)
        local listeners={}
        local function listen(event,callback)
            listeners[#listeners+1]={event,callback}
        end
        local function install()
            for _,listener in ipairs(listeners) do
                if liveCell and not liveCell() then return end
                hit:AddCursorEventListener(listener[1],listener[2])
            end
        end
        local function enabled()
            local binding=current and current()
            return alive() and hit.alive~=false and view.visible and not view.confirming and hit.raycastTarget~=false
                and actionReady()
                and (not current or binding and binding.context==view.context)
        end
        local gesture={}
        local function clear()
            gesture.held,gesture.released=nil,nil
            gestures[gesture]=nil
        end
        local function valid(token)
            if not enabled() or not fresh() then return false end
            if not token then return true end
            return token.generation==view.generation and token.context==view.context
                and (not current or token.binding==current() and token.progress==list:progress())
        end
        local function capture()
            local c=view.context
            if not c or (c.kind~='scry' and c.kind~='pile') or not valid() then return end
            local binding=current and current()
            local instance=binding and binding.instance or view.cards[(view.page-1)*PAGE_SIZE+cardSlot]
            local generation,progress,upgraded,id=view.generation,binding and list:progress(),instance.upgraded,instance.cardId
            local function sameCard()
                local kind,choice=pending(c.run)
                return enabled() and view.context==c and view.generation==generation and kind==c.kind
                    and choice==c.pending and choice.token==c.token and c.battle.turn==c.turn
                    and c.run.combatGeneration==c.combatGeneration and c.run.combat==c.battle
                    and instance.upgraded==upgraded and instance.cardId==id
                    and (not binding or binding==current() and list:progress()==progress)
            end
            local function rows()
                local definition=Combat.cardDefinition(c.battle,instance)
                local text=hit.parent:GetChild('face'):GetChild('label').text
                return Keywords.cardTips(c.battle.catalog.statuses,definition,instance.upgraded,text)
            end
            return sameCard,rows,layout.confirm[2]+layout.confirm[4]/2
        end
        local canPreview=platform.cardBrowsePreview and (current or cardSlot)
        if canPreview and cursor.CursorEnter then
            listen(cursor.CursorEnter,function()preview.enter(view,hit,capture)end)
        end
        local function touch(event) return event and event.touchId end
        if cursor.CursorDown and cursor.CursorUp then
            listen(cursor.CursorDown,function(event)
                pointerObserved=true
                local held=gesture.held
                if held and not valid(held) then clear();held=nil end
                if held and held.touch~=touch(event) then return false end
                clear()
                if not alive() or hit.alive==false then return false end
                if canPreview then preview.down(view,hit,capture,event) end
                if valid() then
                    gesture.held={generation=view.generation,context=view.context,touch=touch(event),
                        binding=current and current(),progress=current and list:progress()}
                    gestures[gesture]=true
                end
            end)
            if canPreview and cursor.CursorDrag then
                listen(cursor.CursorDrag,function(event)
                    if alive() and preview.drag(hit,event) then clear() end
                end)
            end
            listen(cursor.CursorUp,function(event)
                local held=gesture.held
                if not held or held.touch~=touch(event) then return false end
                if canPreview and alive() then preview.up(hit,event) end
                if gesture.held~=held then return end
                clear()
                if valid(held) then gesture.released=held;gestures[gesture]=true end
            end)
            for _,event in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do
                if event then listen(event,function(pointer)
                    if canPreview and alive() then preview.exit(hit,pointer) end
                    local owner=gesture.held or gesture.released
                    if not pointer or owner and owner.touch==touch(pointer) then clear() end
                end) end
            end
        elseif canPreview and cursor.CursorExit then
            listen(cursor.CursorExit,function(event)preview.exit(hit,event)end)
        end
        local function previewConsumed(event)
            if not preview.consume(hit,event) then return false end
            local owner=gesture.held or gesture.released
            if owner and owner.touch==touch(event) then clear() end
            return true
        end
        local function clickBlocked(event)
            return not alive() or hit.alive==false or previewConsumed(event) or Pointer.blocked(platform)
        end
        listen(clickEvent,function(event)
            if clickBlocked(event)then return false end
            if current and Pointer.dragged(event,Theme.layout.cardDrag.threshold)then
                local owner=gesture.held or gesture.released
                if owner and owner.touch==touch(event)then clear() end
                return false
            end
            if pointerObserved or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then
                local token=gesture.released
                if not token or token.touch~=touch(event) or not valid(token) then return false end
                clear()
            elseif not valid() then return false end
            return action()
        end)
        if liveCell then return clear,install end
        install()
        return clear
    end
    local function bindSlot(prefix,slot)
        bind(child(prefix..slot):GetChild('hit'),function()return view:select(slot)end,nil,prefix=='card' and slot or nil)
    end
    if grid then
        list=require('abyss_choice_grid').new(grid,layout.columns,function(hit,current,liveCell)
            return bind(hit,function()
                local binding=current()
                if not binding or binding.context~=view.context then return false end
                return view:select(binding.index)
            end,current,nil,liveCell)
        end,paintCell,paintCellSelection)
        for slot=1,2 do bindSlot('option',slot)end
    else
        for slot=1,PAGE_SIZE do bindSlot('card',slot)end
    end
    bind(child("confirm"):GetChild('hit'),function()return view:confirm()end)
    for _,name in ipairs({"before","after"}) do
        local box=root:GetChild(name)
        if box and list then
            box:SetVisible(false)
            local hit=box:GetChild('hit')
            hit.interactable=false;hit.raycastTarget=false
        elseif box then
            local delta=name=="before" and -1 or 1
            bind(box:GetChild('hit'),function()
                if not fresh() then return false,"stale_choice" end
                local page=view.page+delta
                if page<1 or (page-1)*PAGE_SIZE>=#view.cards then return false,"invalid_choice_page" end
                view.page=page;invalidate();render();return true
            end)
        end
    end
    root.disableCursorEventPassthrough=true
    child("blocker"):AddCursorEventListener(clickEvent,function() return true end)
    root:SetVisible(false)
    return view
end
return M
