-- A view of an existing core selection. Only the confirm callback issues a command.
local Combat=require("abyss_combat")
local Theme=require("abyss_theme")
local layout=Theme.layout.combatChoice
local PAGE_SIZE=layout.columns*layout.rows
local CardDisplay=require("abyss_card_display")
local CardSkin=require("abyss_card_skin")
local M={}
local Pointer = require('abyss_pointer_input')
local types={attack="攻击",skill="技能",power="能力",status="状态",curse="诅咒"}
local states={"normal","hover","pressed","disabled"}
local fields={potion='pendingPotionChoice',discard="pendingDiscard",scry="pendingScry",hand="pendingHandChoice",pile='pendingPileChoice'}
local function pending(run)
    if not run or run.phase~="combat" or not run.combat or run.combat.phase~="player" then return end
    for _,kind in ipairs({"potion","discard","scry","hand","pile"}) do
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
    local grid=root:GetChild("cards")
    local list
    local gestures=setmetatable({}, {__mode='k'})
    local function invalidate()
        view.generation=view.generation+1
        for gesture in pairs(gestures) do
            gesture.held,gesture.released=nil,nil
            gestures[gesture]=nil
        end
    end
    local function alive()
        return not view.destroyed and root.alive~=false
    end
    local function child(name) return assert(root:GetChild(name),"missing choice control "..name) end
    local function caption(box,value,owns)
        for _,state in ipairs(states) do
            if owns and not owns() then return false end
            box:GetChild("hit"):GetChild(state):GetChild("label").text=value
        end
        return not owns or owns()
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
        CardDisplay.writeTitle(face:GetChild('name'),display.name,instance.upgraded,
            definition.repeatable and (instance.upgrades or 1) or nil,face:GetChild('type'),types[definition.type] or definition.type,nil,owns)
        if not owns() then return false end
        local titleColour=colour(Theme.cardSkin.text.title)
        if not owns() then return false end
        face:GetChild('name').fontColor=titleColour
        return owns()
    end
    local function paintCard(face,instance,owns)
        local battle=view.context.battle
        local definition=Combat.cardDefinition(battle,instance)
        local display=assert(presentation[instance.cardId],"missing choice presentation "..instance.cardId)
        if not paintTitle(face,display,definition,instance,owns) then return end
        if not paintBody(face,display,definition,instance,battle,owns) then return end
        face:GetChild('cost').text=definition.cost==-2 and '' or definition.costMode=='all_energy' and 'X' or tostring(definition.cost)
        if not paintArt(face,definition,display.nativeArt,instance.uid,owns) then return end
        local printed=battle.catalog.cards[instance.cardId]
        local base=instance.upgraded and printed.upgrade and printed.upgrade.cost or printed.cost
        return definition,base
    end
    local function paintSkin(face,definition,base,picked,owns)
        CardSkin.apply(face,definition,platform,{cost=definition.cost,baseCost=base,selected=picked,surfaceScope='choice',owns=owns})
    end
    local function faceOwner(face)
        local generation=view.generation
        return function()
            return view.generation==generation and alive() and face.alive~=false
        end
    end
    local function cellOwner(entry)
        local binding=entry.binding
        local faceCurrent=faceOwner(entry.face)
        return function() return entry.binding==binding and faceCurrent() end
    end
    local function paintCell(entry)
        local binding,owns=entry.binding,cellOwner(entry)
        require('abyss_page_reveal').registerSource(platform,'choicePanel')
        if not owns() then return false end
        local definition,base=paintCard(entry.face,binding.instance,owns)
        if not definition then return false end
        entry.definition,entry.base,entry.order=definition,base,nil
        return true
    end
    local function paintCellSelection(entry)
        local order=selected(entry.binding.instance.uid) or false
        if order~=entry.order then
            local owns=cellOwner(entry)
            paintSkin(entry.face,entry.definition,entry.base,order~=false,owns)
            if not owns() then return end
            entry.order=order
            entry.label.text=order and '已选 '..order or ''
        end
        entry.hit.raycastTarget=not view.confirming
    end
    local function show(control,value,owns)
        if not owns() or control.alive==false then return false end
        control:SetVisible(value)
        return owns() and control.alive~=false
    end
    local function buttonEnabled(box,enabled,owns)
        local hit=box:GetChild('hit')
        if not owns() or hit.alive==false then return false end
        hit.interactable=enabled
        if not owns() or hit.alive==false then return false end
        hit.raycastTarget=enabled
        return owns()
    end
    local function paintOptions(kind,owns)
        for slot=1,2 do
            local option=child('option'..slot)
            local card=kind=='potion' and view.cards[slot]
            if not show(option,not not card,owns) then return false end
            if not buttonEnabled(option,not not card and not view.confirming,owns) then return false end
            if card then
                local order=selected(card.id)
                local text=(order and '已选 '..order..' · ' or '')..card.name..'\n'..card.text
                if not caption(option,text,owns) then return false end
            end
        end
        return true
    end
    local function paintStaticFace(box,face,card,picked,isPotion,order,owns)
        if isPotion then
            return caption(box,(order and '已选 '..order..' · ' or '')..card.name..'\n'..card.text,owns)
        end
        local function faceCurrent() return owns() and face.alive~=false end
        local definition,base=paintCard(face,card,faceCurrent)
        if not definition then return false end
        paintSkin(face,definition,base,picked,faceCurrent)
        if not faceCurrent() then return false end
        -- Keep the native button's semantic caption; only the shared face is visible.
        return caption(box,face:GetChild('name').text..'\n'..face:GetChild('type').text
            ..' · 费用 '..face:GetChild('cost').text..'\n'..face:GetChild('label').text,faceCurrent)
    end
    local function paintStaticButton(box,isPotion,picked,owns)
        for _,state in ipairs(states) do
            local buttonState=box:GetChild("hit"):GetChild(state)
            for _,name in ipairs({'border','plate','label'})do
                if not show(buttonState:GetChild(name),isPotion,owns) then return false end
            end
            local border=buttonState:GetChild("border")
            if border then
                local borderColour=colour(picked and Theme.color.goldBright or Theme.color.goldDim)
                if not owns() or border.alive==false then return false end
                border.imageColor=borderColour
                if not owns() then return false end
            end
        end
        return true
    end
    local function paintStaticCard(box,card,isPotion,ownsRender)
        local function owns() return ownsRender() and box.alive~=false end
        if not show(box,card~=nil,owns) then return false end
        if not buttonEnabled(box,card~=nil and not view.confirming,owns) then return false end
        if not card then return true end
        local order=selected(isPotion and card.id or card.uid)
        local picked=order~=nil
        local face=assert(box:GetChild('face'),'missing choice card face')
        if not show(face,not isPotion,owns) then return false end
        local badge=not isPotion and picked
        if not show(box:GetChild('orderPlate'),badge,owns) then return false end
        local orderLabel=box:GetChild('order')
        if not show(orderLabel,badge,owns) then return false end
        orderLabel.text=order and '已选 '..order or ''
        if not owns() or not paintStaticFace(box,face,card,picked,isPotion,order,owns) then return false end
        return paintStaticButton(box,isPotion,picked,owns)
    end
    local function paintStaticCards(kind,owns)
        for slot=1,PAGE_SIZE do
            local box=child("card"..slot)
            local card=view.cards[(view.page-1)*PAGE_SIZE+slot]
            if not paintStaticCard(box,card,kind=='potion',owns) then return false end
        end
        return true
    end
    local function choiceTitle(kind)
        local titles={potion='姿态药水：选择姿态',scry='占卜',discard='选择弃牌'}
        local mode=view.context.mode
        if kind=='pile' then
            local piles={omniscience='全知：选择免费打出两次的牌',meditate='冥想：回收并保留',headbutt='回收至牌堆顶'}
            return piles[mode] or '回收至手牌'
        end
        return titles[kind] or (mode=='put_on_deck' and '放回抽牌堆顶' or '选择消耗')
    end
    local function choiceHint(kind)
        if kind=='potion' then return '选择一种姿态，必须完成选择。' end
        if kind=='pile' then
            local pileName=({draw='抽牌堆',discard='弃牌堆',exhaust='消耗堆'})[view.context.pending.source]
            return '从'..(pileName or '牌堆')..'选择 '..limit()..' 张牌。'
        end
        if kind=='scry' then return '按选择顺序弃置；可不弃置。首张为抽牌堆顶。' end
        if kind=='discard' then return '选择 '..limit()..' 张手牌弃置。' end
        return '选择 1 张手牌。'
    end
    local function paintHeading(kind,owns)
        child("title").text=choiceTitle(kind)
        if not owns() then return false end
        local hint=choiceHint(kind)
        child("hint").text=hint.." 已选 "..#view.selected..(kind=='potion'and ' 种。'or " 张。")
            ..(list and kind~='potion' and #view.cards>PAGE_SIZE and ' 上下滚动浏览。' or '')
        if not owns() then return false end
        child("status").text=view.error and "选择未提交，请重新确认。" or ""
        return owns()
    end
    local function paintPaging(owns)
        for _,name in ipairs({"before","after"}) do
            local box=root:GetChild(name)
            if box then
                if not show(box,#view.cards>PAGE_SIZE,owns) then return end
                local available=name=="before" and view.page>1 or name=="after" and view.page*PAGE_SIZE<#view.cards
                if not buttonEnabled(box,not view.confirming and available,owns) then return end
            end
        end
    end
    local function paintChoices(kind,owns)
        if not list then return paintStaticCards(kind,owns) end
        if not paintOptions(kind,owns) then return false end
        list:repaint()
        return owns()
    end
    local function render()
        if not alive() or not view.visible then return end
        local context=view.context
        local owns=faceOwner(root)
        require('abyss_page_reveal').registerSource(platform,'choicePanel')
        if not owns() then return end
        local kind=context.kind
        if not paintHeading(kind,owns) or not paintChoices(kind,owns) then return end
        local confirm=child("confirm")
        local text=kind=="scry" and (#view.selected==0 and "全部保留" or "确认弃置") or "确认选择"
        if not caption(confirm,text,owns) then return end
        if not buttonEnabled(confirm,countAllowed() and not view.confirming,owns) then return end
        if not list then paintPaging(owns) end
    end
    local function retire(self)
        invalidate()
        self.visible,self.enabled,self.confirming,self.run,self.context=false,false,false,nil,nil
        self.cards,self.selected,self.page,self.error={}, {},1,nil
    end
    function view:close()
        local visible=self.visible
        retire(self)
        if not alive() then
            if list then list:onEngineDestroy() end
            return visible
        end
        if list then list:close() end
        if alive() and not self.visible then root:SetVisible(false) end
        return visible
    end
    function view:onEngineDestroy()
        self.destroyed=true
        retire(self)
        if list then list:onEngineDestroy() end
    end
    local function ownsContext(context)
        return view.context==context and alive()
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
        return ownsContext(context)
    end
    local function showChoice()
        local context=view.context
        view.visible=true
        root:SetVisible(true)
        if not ownsContext(context) then return view.visible end
        root:SetAsLastSibling()
        if ownsContext(context) then render() end
        return view.visible
    end
    function view:refresh(run,enabled)
        if not alive() then self:onEngineDestroy();return false end
        local kind,choice=pending(run)
        if enabled~=true or not choice then self:close();return false end
        local cards=candidates(run,kind,choice)
        if not cards or #cards==0 then self:close();return false,"stale_choice_candidates" end
        if not list and #cards>PAGE_SIZE and (not root:GetChild("before") or not root:GetChild("after")) then
            self:close();return false,"choice_page_controls_missing"
        end
        local old=self.context
        self.enabled=true
        if not old or self.run~=run or old.pending~=choice or not fresh(true) then
            if not publishContext(run,kind,choice,cards) then return self.visible end
        end
        return showChoice()
    end
    function view:update()
        if not alive() or not list or not self.visible or root.active==false then return end
        list:update()
    end
    function view.presentationReady(_)
        if not list then return true end
        return list:ready(layout.rows)
    end
    function view.resize(_)
        invalidate()
        return view.visible
    end
    function view.setPresentation(_,value)
        assert(type(value)=="table","invalid choice presentation")
        presentation=value;invalidate()
        if list then list:repaint(true)end
        render()
    end
    function view:select(slot)
        if not fresh() then return false,"stale_choice" end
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
        if list and not self:presentationReady() then return false,"choice_preparing" end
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
    local function bind(hit,action,current)
        local gesture={}
        local function clear()
            gestures[gesture]=nil
            gesture.held,gesture.released=nil,nil
        end
        local function valid(token)
            if not fresh() or hit.alive==false or hit.raycastTarget==false then return false end
            local binding=current and current()
            if current and (not binding or binding.context~=view.context) then return false end
            if not token then return true end
            return token.generation==view.generation
                and (not current or token.binding==binding and token.progress==list:progress())
        end
        local function touch(event) return event and event.touchId end
        local function cancel(pointer)
            local owner=gesture.held or gesture.released
            if not pointer or owner and owner.touch==touch(pointer) then clear() end
        end
        if cursor.CursorDown and cursor.CursorUp then
            hit:AddCursorEventListener(cursor.CursorDown,function(event)
                pointerObserved=true
                local held=gesture.held
                if held and valid(held) and held.touch~=touch(event) then return false end
                clear()
                if valid() then
                    gesture.held={generation=view.generation,touch=touch(event),
                        binding=current and current(),progress=current and list:progress()}
                    gestures[gesture]=true
                end
            end)
            hit:AddCursorEventListener(cursor.CursorUp,function(event)
                local held=gesture.held
                if not held or held.touch~=touch(event) then return false end
                clear()
                if valid(held) then
                    gesture.released=held
                    gestures[gesture]=true
                end
            end)
            for _,event in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do
                if event then hit:AddCursorEventListener(event,cancel) end
            end
        end
        hit:AddCursorEventListener(clickEvent,function(event)
            if not alive() or hit.alive==false or Pointer.blocked(platform)
                or current and Pointer.dragged(event,Theme.layout.cardDrag.threshold) then
                cancel(event)
                return false
            end
            if pointerObserved or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then
                local token=gesture.released
                if not token or token.touch~=touch(event) then return false end
                clear()
                if not valid(token) then return false end
            elseif not valid() then return false end
            return action()
        end)
        return clear
    end
    local function bindSlot(prefix,slot)
        bind(child(prefix..slot):GetChild('hit'),function()return view:select(slot)end)
    end
    if grid then
        list=require('abyss_choice_grid').new(grid,layout.columns,function(hit,current)
            return bind(hit,function()
                local binding=current()
                if not binding or binding.context~=view.context then return false end
                return view:select(binding.index)
            end,current)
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
