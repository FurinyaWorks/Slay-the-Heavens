-- Native node UI composition root. Nodes retains all gameplay transactions.
-- Each factory gets one private context; ctx.self is the public adapter whose
-- run/map may be replaced by the host. Modules always read ctx.self for live state.
-- Install all services before the first render; input tokens keep their original
-- action identity across refreshes, visibility changes and native reentry.
local Nodes = require("abyss_nodes")
local Run = require("abyss_run")
local Theme = require("abyss_theme")
local M = {}
local CardDisplay = require('abyss_card_display')
local EndingUI=require('abyss_node_ui_ending')
local EventUI=require('abyss_node_ui_events')
local RelicView=require('abyss_relic_view_ui')
local MatchUI=require('abyss_match_event_ui')
local RunHud=require('abyss_run_hud')
local C = Theme.color
local kinds = { camp = "营地", shop = "商店", event = "未知事件", treasure = "宝箱",ending_proceed='真结局' }
local layout = Theme.layout.nativeNode
local OPTIONS = #layout.event.options.rows
local function nodeHeaderTitle(node, runFloor)
    if Theme.presentationProfile == 'official-assets-first' then
        return tostring(node and node.floor or runFloor or 0)
    end
    if not node then return '路线' end
    local room = node.roomKind == 'neow' and '七天神像'
        or node.roomKind == 'boss_treasure' and '首领宝箱'
        or kinds[node.type] or '节点'
    return '第 ' .. node.floor .. ' 层 · ' .. room
end
local function repeatedEventNotice(ctx,node,message)
    return layout.event.reference and node and node.type=='event' and not ctx.self.failed
        and (ctx.self.notice=='' or message==ctx.child('eventView'):GetChild('body').text)
end
local function positionNotice(control,screen,top)
    -- The old position was hidden by the taller mobile chrome. Room notes
    -- now sit in the content area, clear of the role-specific heading or choices.
    if screen=='treasureView' then
        control:SetAnchoredPosition(-366,top-36)
        control:SetSizeDelta(460,64)
    elseif screen=='eventView' then
        control:SetAnchoredPosition(-365,-225)
        control:SetSizeDelta(400,52)
    elseif screen=='campView' then
        control:SetAnchoredPosition(0,-305)
        control:SetSizeDelta(760,52)
    else
        control:SetAnchoredPosition(0,top-30)
        control:SetSizeDelta(760,52)
    end
end
local function snapshotDeck(deck)
    local result = {}
    for _, card in ipairs(deck) do result[#result + 1] = { uid = card.uid, cardId = card.cardId, upgraded = card.upgraded } end
    return result
end
local function iconId(entry) return type(entry) == "table" and entry.id or entry end

local function merchantVisible(ctx, node, active)
    if not node or node.type ~= 'shop' or ctx.self.mode ~= 'main' or not (active or node.complete) then return false end
    return true
end

local function refreshMerchant(ctx, node, active)
    if node and node.type == "shop" and (ctx.self.merchantNode ~= node.id or ctx.self.merchantRun ~= ctx.self.run) then
        ctx.self.merchantNode, ctx.self.merchantRun = node.id, ctx.self.run
        ctx.merchant:enter(ctx.self.run)
    end
    ctx.merchant:setVisible(merchantVisible(ctx, node, active))
end

local function installMaterials(ctx)
    function ctx.syncScenery()
        if not ctx.nativeAlive() then return end
        if ctx.treasureMount and ctx.treasureMount.sync then
            local ready,reason=ctx.treasureMount:sync()
            assert(ready,reason or 'treasure scenery pending')
        end
        if not ctx.scenery then return end
        if not pcall(ctx.scenery.sync,ctx.scenery) and ctx.nativeAlive() then
            ctx.scenery:clear()
            ctx.scenery=nil
        end
    end
    function ctx.syncEventArtwork(eventId)
        ctx.eventArtUnavailable=nil
        local mount=ctx.eventArtMount
        if not mount then return true end
        local art=Theme.lowCostArt and Theme.lowCostArt.event
        if not eventId or not art or not art.assets[eventId] then
            mount:release()
            return ctx.nativeAlive()
        end
        local ready,pending=mount:prepare()
        if not ctx.nativeAlive() then return false end
        if ready then return true end
        if not pending then
            ctx.eventArtUnavailable=true
            return true
        end
        ctx.roomProjectionPending=mount
        return false
    end
    -- The opt-in host supplies factories for its imported template bindings.
    function ctx.self.bindMaterials(_,ports)
        if ports.nodeCardMaterials and not ctx.materials then ctx.bindCardMaterials(ports.nodeCardMaterials) end
        if ports.nodeRoomScenery and not ctx.scenery then
            local ok,scenery=pcall(ports.nodeRoomScenery,ctx.root)
            if ok then
                ctx.scenery=scenery
                ctx.treasureMount,ctx.matchMount,ctx.shopMount,ctx.pickerMount=scenery.treasure,scenery.match,scenery.shop,scenery.picker
                ctx.eventArtMount=scenery.eventArt
            elseif ctx.treasureDeferred or ctx.matchDeferred or ctx.shopDeferred or ctx.pickerDeferred then error(scenery,0) end
        end
    end
end

local function roomMount(ctx,name,deferred,beforeRelease)
    local bound=false
    return function(wanted,preserve)
        local mount=ctx[name..'Mount']
        if not mount then return not wanted or not deferred end
        if not wanted then
            if bound then
                if beforeRelease then beforeRelease(preserve) end
                ctx.retireRoomTargets(name)
                bound=false
            end
            return mount:release()
        end
        if bound then return true end
        local ready,reason,pending=mount:prepare()
        if not ready then return false,reason,pending and mount or nil end
        local ok,failure=pcall(function()
            if name=='shop' then ctx.bindShopShelf() end
            ctx.bindRoomTargets(name)
        end)
        if not ok then
            ctx.retireRoomTargets(name)
            if name=='shop' then ctx.forgetShopShelf() end
            mount:release()
            error(failure,0)
        end
        bound=true
        return true
    end
end

function M.new(root, run, map, presentation, clickEvent, onChange, options)
    local ctx = {root=root,clickEvent=clickEvent,onChange=onChange,options=options}
    ctx.options = ctx.options or {}

    ctx.rootParent = ctx.root.parent

    ctx.self = { root = ctx.root, run = run, map = map, presentation = presentation or {},
        visible = run ~= nil and map ~= nil, page = 1, relicPage = 1, mode = "main", actions = {}, notice = "" }

    function ctx.nativeAlive(control)
        if ctx.self.destroyed or ctx.root.alive==false then return false end
        while control do
            if control.alive==false then return false end
            control=control.parent
        end
        return true
    end

    function ctx.child(name) return assert(ctx.root:GetChild(name), "missing node UI control " .. name) end

    function ctx.path(key)
        local control = ctx.root
        local product = key:match('^shopView/([^/]+)$')
        if product then return assert(ctx.shopControl(product), key) end
        for part in key:gmatch("[^/]+") do control = assert(control:GetChild(part), "missing node UI control " .. key) end
        return control
    end

    function ctx.show(control, value) control:SetVisible(value ~= nil and value ~= false) end

    function ctx.tint(control, colour)
        if ctx.options.color then control.imageColor = ctx.options.color(colour.r, colour.g, colour.b, colour.a) end
    end

    function ctx.ink(control, colour)
        if ctx.options.color then control.fontColor = ctx.options.color(colour.r, colour.g, colour.b, colour.a) end
    end

    function ctx.picture(control, id)
        if ctx.options.imageSource and id then control:SetImage(ctx.options.imageSource, iconId(id)) end
    end
    function ctx.relicPicture(control,id,size,fallback)
        RelicView.paint(control,id,size,ctx.options,ctx.self.run,fallback)
    end

    ctx.treasureDeferred=not ctx.child('treasureView'):GetChild('chest')
    ctx.matchDeferred=not ctx.child('pickerView'):GetChild('forgeGrid'):GetChild('card1')
    ctx.shopDeferred=Theme.qualityMaterials and not ctx.child('shopView'):GetChild('card1')
    ctx.pickerDeferred=Theme.qualityMaterials and not ctx.child('pickerView'):GetChild('card1')
    installMaterials(ctx)
    ctx.syncTreasureMount=roomMount(ctx,'treasure',ctx.treasureDeferred,function()ctx.roomMotion:cancel()end)
    ctx.syncMatchMount=roomMount(ctx,'match',ctx.matchDeferred,function(preserve)ctx.resetMatch(preserve)end)
    ctx.syncShopMount=roomMount(ctx,'shop',ctx.shopDeferred,function()ctx.retireShopShelf()end)
    ctx.syncPickerMount=roomMount(ctx,'picker',ctx.pickerDeferred)
    require("abyss_node_ui_feedback").install(ctx)

    require("abyss_node_ui_faces").install(ctx)
    ctx.self:bindMaterials(ctx.options)

    function ctx.action(key, enabled, handler, reason, poor, observe)
        ctx.self.actions[key] = { enabled = enabled == true, handler = handler, reason = reason, poor = poor == true, observe = observe }
        return enabled == true
    end

    require("abyss_node_ui_event_ownership").install(ctx)

    ctx.commit = nil

    function ctx.pageArrows(view, prefix, page, count)
        local previous = view:GetChild(prefix == "" and "previous" or prefix .. "Previous")
        local next = view:GetChild(prefix == "" and "next" or prefix .. "Next")
        ctx.show(previous, count > 1) ctx.show(next, count > 1)
        ctx.state(previous, page > 1) ctx.state(next, page < count)
        -- Paging is secondary to the goods: keep the arrows' frames quiet.
        if page > 1 then ctx.tint(previous:GetChild("border"), C.goldDim) end
        if page < count then ctx.tint(next:GetChild("border"), C.goldDim) end
    end

    function ctx.renderTopBar(node)
        EndingUI.header(ctx.self,ctx.child,node and node.type=='ending_proceed')
        if layout.referenceIdentity then
            local identity = ctx.child('v25Identity')
            identity.text = layout.referenceIdentity[ctx.self.run.character or 'ironclad'] or ctx.self.run.character or '旅行者'
            identity:SetVisible(not node or node.type ~= 'ending_proceed')
        end
        ctx.child("title").text = nodeHeaderTitle(node, ctx.self.run.floor)
        local hp,gold=RunHud.resourceText(ctx.self.run)
        ctx.child("hp").text=hp
        ctx.child("gold").text=gold
        ctx.child("deck").text = tostring(#ctx.self.run.deck)
        -- TASK-4.7: the shared top-bar disc row and 遗物 N button carry this now.
        ctx.child("relics").text = ""
        ctx.child("potions").text = "药水 " .. Run.potionCount(ctx.self.run) .. "/" .. Run.potionCapacity(ctx.self.run)
    end

    require("abyss_node_ui_shop").install(ctx)

    require("abyss_node_ui_camp_actions").install(ctx)

    require("abyss_node_ui_rewards").install(ctx)

    EventUI.install(ctx)

    MatchUI.install(ctx)

    require("abyss_node_ui_treasure").install(ctx)

    function ctx.self:holding()
        local result = self.result
        return result ~= nil and result.run == self.run and result.map == self.map and
        self.run.nodeFlow ~= nil and self.run.nodeFlow.id == result.nodeId and self.run.nodeFlow.complete == true
    end

    function ctx.hostRendersEvent(node)
        return ctx.options.hostRendersEvents and node and node.type == "event"
    end

    function ctx.hostLeavesForMap()
        local self,owner=ctx.self,ctx.self.run
        return ctx.options.hostRendersMap and ctx.onChange and owner and owner.phase=='map'
            and owner.nodeFlow and owner.nodeFlow.complete and not self:holding()
            and not require('abyss_relic_pending').owner(owner)
    end

    function ctx.syncNodeIdentity(node)
        if ctx.self.renderRun ~= ctx.self.run or ctx.self.renderMap ~= ctx.self.map or ctx.self.nodeId ~= (node and node.id) then
            ctx.self.page, ctx.self.relicPage, ctx.self.pickPage, ctx.self.mode, ctx.self.picker = 1, 1, 1, "main", nil
            ctx.self.selected, ctx.self.opened, ctx.self.notice, ctx.self.result, ctx.self.treasureChoice = nil, false, "", nil, 1
            ctx.self.upgradeRows = node and node.upgradeCards or {}
            ctx.self.removeRows = snapshotDeck(node and node.purgeCards or {})
        end
    end

    require('abyss_node_ui_event_cards').install(ctx)

    function ctx.nodeScreen(_view,node,result,active)
        local grid,gridHint=ctx.eventGridScreen(node,active)
        if grid then return grid,gridHint end
        if node and node.type=='ending_proceed' then return 'eventView','确认继续后进入真结局。' end
        local screen, hint = nil, node and "请完成当前节点。" or "请在路线中选择下一个节点。"
        if node and node.complete then hint = "本节点已完成，可以返回路线。" end
        if active and ctx.self.mode == "picker" then screen = "pickerView"
        elseif active then screen = node.type .. "View"
        elseif result then screen = result.view end
        if active and node.type == "camp" and node.campChoice == "upgrade" then ctx.self.mode, ctx.self.picker, screen = "picker", "upgrade", "pickerView" end
        return screen,hint
    end

    local function prepareNodePage(screen, node, active, matchBoard)
        if screen ~= 'pickerView' or not ctx.enhancedForge(node) then
            ctx.campUI:hide(active and node.type == 'camp')
        end
        for _, name in ipairs({ "campView", "pickerView", "eventView", "treasureView" }) do ctx.show(ctx.child(name), name == screen) end
        -- Reset shared card faces before the ordinary picker/camp renderer writes them.
        if not matchBoard then ctx.resetMatch() end
    end

    local mounts={treasureView=ctx.syncTreasureMount,matchBoard=ctx.syncMatchMount,shopView=ctx.syncShopMount,pickerView=ctx.syncPickerMount}
    local function syncRoomContent(screen,matchBoard,eventId)
        local desired=matchBoard and 'matchBoard' or screen
        -- Both decks use the picker shell, so never publish one while native
        -- controls from the other still own an unacknowledged attachment.
        if desired=='matchBoard' and not ctx.syncPickerMount(false) then
            ctx.roomProjectionPending=ctx.pickerMount
            return false
        end
        if desired=='pickerView' and not ctx.syncMatchMount(false) then
            ctx.roomProjectionPending=ctx.matchMount
            return false
        end
        -- Old room roots are hidden before mounting a new projection. Their
        -- native acknowledgement may arrive after the new result is visible.
        for scope,mount in pairs(mounts)do if scope~=desired then mount(false) end end
        local mount=mounts[desired]
        ctx.roomProjectionPending=nil
        if not ctx.syncEventArtwork(desired=='eventView' and eventId) then return false end
        if not mount then return true end
        local ready,reason,pending=mount(true)
        ctx.roomProjectionPending=pending
        if ready then return true end
        if pending then return false end
        error(reason or 'room content mount failed',0)
    end

    local function roomEventId(node,result)
        return node and node.event and node.event.id or result and result.eventId
    end

    function ctx.renderNodePage(view,node,result,active)
        local screen,hint=ctx.nodeScreen(view,node,result,active)
        local recallSource,treasureSource
        local matchBoard = active and MatchUI.isBoard(node.event)
        if ctx.materials then ctx.materials:switch(matchBoard and 'matchBoard' or screen) end
        if not syncRoomContent(screen,matchBoard,roomEventId(node,result)) then return end
        prepareNodePage(screen,node,active,matchBoard)
        if matchBoard then hint=ctx.renderMatch(view,node)
        elseif screen == "shopView" then hint = ctx.renderShop(view, node)
        elseif screen == "campView" then hint, recallSource = ctx.renderCamp(view, node, result)
        elseif screen == "pickerView" then
            if ctx.eventCardsActive(node)then hint=ctx.renderEventCards(view,node)
            else hint = ctx.renderPicker(view, node, result)end
        elseif screen == "eventView" then
            if node.type=='ending_proceed' then
                local event=ctx.child('eventView')
                EventUI.resetArt(event)
                hint=EndingUI.render(event,OPTIONS)
            else hint = ctx.renderEvent(view, node, result) end
        elseif screen == "treasureView" then hint, treasureSource = ctx.renderTreasure(view, node) end
        return screen,hint,recallSource,treasureSource
    end

    local function setRoomNoticePosition(notice,screen)
        if ctx.options.mobileRunHud then positionNotice(notice,screen,ctx.options.mobileRunHud.contentTop) end
    end
    function ctx.refreshNodeNotice(node,active,hint,screen)
        -- The merchant speaks in his own dialogue box; the notice keeps only shop facts.
        refreshMerchant(ctx, node, active)
        local message=ctx.self.notice ~= "" and ctx.self.notice or hint or ""
        local notice=ctx.child("notice")
        setRoomNoticePosition(notice,screen)
        if screen == "pickerView" and not ctx.enhancedForge(node) and not MatchUI.isBoard(node.event) then
            -- Keep prompts and errors in the same coordinate space as the paged cards.
            notice.text = ""
            notice = ctx.child("pickerView"):GetChild("empty")
            ctx.show(notice, message ~= "")
            notice.text = message
            ctx.ink(notice, ctx.self.failed and C.danger or C.text)
            return
        end
        if repeatedEventNotice(ctx,node,message)then message=''end
        notice.text = message
        ctx.ink(notice, ctx.self.failed and ctx.self.notice ~= "" and C.danger or C.text)

    end

    function ctx.completedFooter(view)
        local confirmLabel,confirmOk,confirmFn
        confirmLabel, confirmOk = view.phase == 'act_transition' and "前往下一幕" or "返回路线", true
        confirmFn = function() if ctx.onChange then ctx.onChange(true, "complete", ctx.self) end return true, "complete" end
        return nil,confirmLabel,confirmOk,confirmFn,nil,nil
    end

    function ctx.resultFooter(node)
        local confirmLabel,confirmOk,confirmFn
        confirmLabel, confirmOk = "继续", true
        confirmFn = function()
            ctx.self.result, ctx.self.notice = nil, ""
            if not ctx.hostRendersEvent(node) and not ctx.hostLeavesForMap() then ctx.self:render() end
            if ctx.onChange then ctx.onChange(true, "continue", ctx.self) end
            return true, "continue"
        end
        return nil,confirmLabel,confirmOk,confirmFn,nil,nil
    end

    function ctx.chooseFooter(result,node,view,screen,recallSource,treasureSource,confirm)
        local backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve
        if view.phase=='ending_proceed' and node and node.type=='ending_proceed' then
            return EndingUI.footer(ctx.self,confirm,ctx.commit)
        elseif result then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.resultFooter(node)
        elseif node and node.complete then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.completedFooter(view)
        elseif screen == "shopView" then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.shopFooter()
        elseif screen == "campView" then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.campFooter(node,recallSource,confirm)
        elseif screen == "treasureView" and treasureSource then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.treasureFooter(treasureSource, confirm)
        elseif screen == "pickerView" then
            backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.eventGridFooter(node)
        end
        return backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve
    end

    function ctx.bindFooter(back,confirm,backLabel,confirmLabel,confirmOk,skipRestReward)
        local position = ctx.shopSelection.selected and layout.shop.cancel or ctx.shopBackPosition()
        back:SetAnchoredPosition(position[1],position[2])
        local purchase = ctx.shopSelection.selected and layout.shop.confirm or layout.confirm
        confirm:SetAnchoredPosition(purchase[1],purchase[2])
        ctx.show(back, backLabel ~= nil) ctx.show(confirm, confirmLabel ~= nil)
        if backLabel then back:GetChild("label").text = backLabel ctx.state(back, true) end
        if confirmLabel then confirm:GetChild("label").text = confirmLabel ctx.state(confirm, confirmOk, false, true) end
        ctx.action("back", backLabel ~= nil and not ctx.shopBackRetiring(), function()
            if ctx.self.view.node and ctx.self.view.node.type=='shop' and ctx.self.mode=='main' and not ctx.shopSelection.selected then return ctx.closeShop() end
            if ctx.shopSelection:cancel() then return true end
            if ctx.options.enhancedRooms and ctx.self.picker=='upgrade' and ctx.self.selected then
                ctx.self.selected=nil;ctx.self:render();return true
            end
            if skipRestReward then return skipRestReward() end
            ctx.self.mode, ctx.self.picker, ctx.self.selected, ctx.self.notice = "main", nil, nil, "" ctx.self:render() return true
        end)
    end

    function ctx.clearUnusedNativeArt(previous)
        for box in pairs(previous)do if not ctx.artFaces[box]then CardDisplay.clearNativeArt(box)end end
        if ctx.materials then ctx.materials:finishRender() end
    end

    local function reuseShopRender(self)
        local done = ctx.shopNotification
        if not done or done.actions ~= self.actions or done.visible ~= self.visible
            or self.renderRun ~= self.run or self.renderMap ~= self.map then return false end
        ctx.shopNotification = nil
        return true
    end

    local function activeNode(view)
        local node = view.node
        return node and kinds[node.type] and not node.complete and view.phase == "node"
    end

    local function projectNode(self)
        local flow=self.run.nodeFlow
        if ctx.hostRendersEvent(flow) or ctx.options.enhancedRooms and flow and self.run.phase=='node'
            and (flow.type=='camp' or flow.type=='shop') then
            return Nodes.roomView(self.run,self.map)
        end
        return Nodes.view(self.run,self.map)
    end

    local function beginNodeRender(self)
        local sourceRun,sourceMap=self.run,self.map
        if not ctx.resetButtons() then return false,'panel_hidden' end
        if self.run~=sourceRun or self.map~=sourceMap then return false,'stale_action' end
        if ctx.materials then ctx.materials:beginRender() end
        local previousArt=ctx.artFaces
        ctx.artFaces,ctx.inspectCards={},{}
        return previousArt
    end

    local function showPendingRelic(previousArt)
        if not ctx.renderRelicPending() then return false end
        ctx.roomProjectionPending=nil
        if ctx.materials then ctx.materials:switch('eventView') end
        ctx.syncTreasureMount(false)
        ctx.syncMatchMount(false)
        ctx.syncShopMount(false)
        ctx.syncPickerMount(false)
        ctx.syncEventArtwork(false)
        ctx.campUI:hide()
        ctx.clearUnusedNativeArt(previousArt)
        ctx.syncScenery()
        return true
    end

    local function prepareRoomView(self,view)
        local node = view.node
        ctx.syncNodeIdentity(node)
        ctx.syncShop()
        self.renderRun, self.renderMap, self.nodeId = self.run, self.map, node and node.id
        ctx.retireActions()
        self.view, self.actions = view, {}
        local result = self:holding() and self.result or nil
        local active = activeNode(view)
        if active then self.removeRows=snapshotDeck(node.purgeCards) end
        ctx.syncNodePicker(node,active)
        ctx.syncEventCards(node,active)
        if not active or node.type ~= 'shop' or self.mode ~= 'main' then ctx.shopSelection:clear() end
        ctx.renderTopBar(node)
        return node,result,active
    end

    function ctx.self:render()
        if not ctx.nativeAlive() then return false,'panel_hidden' end
        if not self.run then ctx.root:SetVisible(false);return false, "node_unbound" end
        if reuseShopRender(self) then return end
        local previousArt,why=beginNodeRender(self)
        if not previousArt then return false,why end
        if showPendingRelic(previousArt) then return true end
        local view = projectNode(self)
        local node,result,active = prepareRoomView(self,view)
        local screen,hint,recallSource,treasureSource=ctx.renderNodePage(view,node,result,active)
        if not ctx.nativeAlive() then return false,'panel_hidden' end
        if ctx.roomProjectionPending then return false,'room_content_pending' end
        ctx.refreshNodeNotice(node,active,hint,screen)
        local back, confirm = ctx.child("back"), ctx.child("confirm")
        local backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve
        backLabel,confirmLabel,confirmOk,confirmFn,skipRestReward,recallObserve=ctx.chooseFooter(result,node,view,screen,recallSource,treasureSource,confirm)
        ctx.bindFooter(back,confirm,backLabel,confirmLabel,confirmOk,skipRestReward)
        ctx.bindTreasureBack(back,node,active)
        ctx.action("confirm", confirmOk, confirmFn, screen == "pickerView" and "请先选择一张卡牌" or nil, nil, recallObserve)
        ctx.bindStagedEventActions(node);ctx.clearUnusedNativeArt(previousArt)
        self.failed = false
        ctx.roomMotion:paint()
        ctx.paintShop()
    end

    function ctx.self:presentationReady() return not ctx.roomProjectionPending end

    require('abyss_relic_pending_ui').install(ctx,Run)

    require("abyss_node_ui_lifecycle").install(ctx)

    require("abyss_node_ui_input").install(ctx)

    ctx.self:render()

    return ctx.self
end
return M
