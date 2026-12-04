local CardSkin=require('abyss_card_skin')
local Nodes = require("abyss_nodes")
local CardDisplay = require('abyss_card_display')
local Act2Events = require('abyss_act2_events')
local reasons = {
    rest_blocked_by_relic='咖啡滤杯禁止在营地休息',upgrade_blocked_by_relic='聚变之锤禁止在营地升级卡牌',
    card_content_unavailable='这张卡牌的效果尚未接齐，本次未改变资源',
    relic_content_unavailable='这件遗物的效果尚未接齐，本次未改变资源',
    neow_insufficient_selectable_cards='没有足够的可选卡牌，本次未改变资源',
    insufficient_gold = "金币不足", item_unavailable = "商品已售出或不可购买",
    shop_content_unavailable = "商店补货状态异常，本次未付款，请离店或重新开始",
    removal_unavailable = "本店删牌服务已使用",
    invalid_card = "这张卡牌已不在牌组中",
    card_not_upgradeable = "这张卡牌无法继续升级", potion_slots_full = "药水槽已满", potions_blocked = "遗物效果禁止获得药水",
    camp_choice_made = "本次营地已选择升级或休息", no_pending_node = "此节点已经完成",
    wrong_node_type = "当前节点不支持此操作", relic_already_owned = "已持有这件遗物",
    event_obtain_content_unavailable = "当前遗物的获牌效果尚未接齐，本次未改变资源", event_damage_content_unavailable = "当前遗物的事件伤害尚未接齐，本次未改变资源", stale_event_health = "生命上限已变化，请重新查看事件", stale_event_card = "候选卡牌已变化，请重新查看事件", invalid_event_choice = "此事件选项不可用", event_unavailable = "当前没有满足条件的已实现事件", stale_action = "界面已变化，请重新选择",
    event_content_unavailable = "事件所需卡牌数据不可用", invalid_deck_uid = "卡牌编号异常，未领取奖励",
    event_reward_content_unavailable = "当前遗物的无色奖励效果尚未接齐，本次未改变资源",
    panel_hidden = "节点界面未打开", unavailable_action = "此选项当前不可用",
}
-- Keep legacy Act1 pointer ownership unchanged; only the new state machines join.
local addedStaged={dead_adventurer=true,designer=true,face_trader=true,knowing_skull=true,nloth=true}
local function stagedEvent(id)return addedStaged[id] or id=='match_game' or id=='neow' or id=='mysterious_sphere' or id=='mind_bloom' or id=='secret_portal' or Act2Events.ids[id]end
local M = {}
local roomMounts={'treasureMount','matchMount','shopMount','pickerMount','eventArtMount'}

-- Installs the lifecycle responsibility on one node UI instance.
function M.install(ctx)
    local function clearScenery(bestEffort)
        if ctx.scenery and ctx.root.alive~=false then ctx.scenery:clear(bestEffort) end
    end

    local function clearMaterials()
        if ctx.materials then ctx.materials:clear() end
        clearScenery()
    end

    function ctx.self:onEngineDestroy()
        if self.destroyed then return end
        self.destroyed,self.visible=true,false
        for _,name in ipairs(roomMounts)do if ctx[name] then ctx[name]:abandon() end end
        if ctx.shopMount then ctx.forgetShopShelf() end
        ctx.retireActions()
        ctx.retireFeedback()
        ctx.retireMatch()
        self.run,self.map,self.renderRun,self.renderMap=nil,nil,nil,nil
        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''
        self.pendingOwner,self.rareCampFlow,self.upgradeRows,self.removeRows,self.offerRows=nil,nil,nil,nil,nil
        self.merchantRun,self.merchantNode=nil,nil
        ctx.run,ctx.map,ctx.shopRun,ctx.shopMap,ctx.shopId=nil,nil,nil,nil,nil
        ctx.eventCards,ctx.inspectCards,ctx.shopNotification=nil,{},nil
        ctx.skinFaces,ctx.artFaces={},{}
        ctx.campUI:onEngineDestroy()
        ctx.roomMotion.active,self.presentationBusy=nil,nil
        ctx.retireShop()
        if ctx.materials then pcall(ctx.materials.clear,ctx.materials,true) end
        pcall(clearScenery,true)
        ctx.materials,ctx.scenery,ctx.materialFaces,ctx.roomProjectionPending=nil,nil,{},nil
    end

    local function stagedVisibleEvent(node)
        return node and node.type == 'event' and stagedEvent(node.event.id)
    end

    function ctx.self:resize(width, height)
        if not ctx.resetButtons() then return end
        ctx.shopSelection:clear()
        ctx.roomMotion:cancel()
        ctx.cancelShop(false)
        self.canvasWidth, self.canvasHeight = width, height
        ctx.cancelShop(false)
        local node = self.view and self.view.node
        local remount = ctx.materials or ctx.scenery
        if self.pendingOwner or node and (node.type=='shop' or ctx.options.enhancedRooms or remount or stagedVisibleEvent(node)) then
            self:render()
        end
    end

    function ctx.self.prepare(self,dt)
        if not ctx.nativeAlive() then return end
        -- Resource/skin work may run behind the publication cover. Match clocks,
        -- input holds and room/merchant timelines start only after publication.
        for _,name in ipairs(roomMounts)do
            if not ctx.nativeAlive() then return end
            if ctx[name] then ctx[name]:service(dt) end
        end
        if not ctx.nativeAlive() then return end
        if ctx.roomProjectionPending and not ctx.roomProjectionPending:pending() and self.visible then self:render() end
        if not ctx.nativeAlive() then return end
        ctx.campUI:update()
        ctx.prepareShop()
        for box in pairs(ctx.skinFaces)do CardSkin.tick(box,dt)end
    end

    function ctx.self:update(dt)
        if not ctx.nativeAlive() then return end
        self:prepare(dt)
        if not ctx.nativeAlive() then return end
        ctx.roomMotion:update(dt)
        ctx.updateShop(dt)
        ctx.rewardDetail:update(dt)
        if self.shopOpen then ctx.shopSelection:update(dt) end
        ctx.updateMatch(dt)
        if self.visible then ctx.merchant:update(dt) end
        local function observeActiveGestures()
            for _, input in pairs(ctx.buttonInputs) do
                for _, gesture in pairs(input.active) do
                    if gesture.action and gesture.action.observe and not ctx.observeAction(gesture.action) then gesture.action = nil end
                end
                local released = input.released
                if released and released.action and released.action.observe and not ctx.observeAction(released.action) then released.action = nil end
            end
        end
        observeActiveGestures()
        ctx.cardInspection:update(dt)

    end

    local function retireStagedActions(self)
        if not self.view or not stagedVisibleEvent(self.view.node) then return end
        for _, entry in pairs(self.actions) do
            if entry.observe then entry.observe() end
        end
    end

    local function refreshShownPage(self)
        if require('abyss_relic_pending').owner(self.run) then self:render();return end
        local node = self.view and self.view.node
        if not node then return end
        local remount = ctx.materials or ctx.scenery
        if ctx.options.enhancedRooms or remount or stagedVisibleEvent(node) or node.type == 'shop' then self:render() end
    end

    local function hidePage(retainPage,onlyActive)
        if not ctx.resetButtons(onlyActive) then return false end
        ctx.shopSelection:clear();ctx.roomMotion:cancel();ctx.cancelShop(false)
        if not retainPage then
            ctx.invalidateShopVisuals()
            ctx.campUI:hide()
            for box in pairs(ctx.artFaces)do CardDisplay.clearNativeArt(box)end;ctx.artFaces={}
            clearMaterials()
            ctx.syncTreasureMount(false)
            ctx.syncMatchMount(false,true)
            ctx.syncShopMount(false)
            ctx.syncPickerMount(false)
            ctx.syncEventArtwork(false)
            ctx.roomProjectionPending=nil
        end
        return ctx.nativeAlive()
    end

    local function skipUnchangedHiddenButtonPaint(self, retainPage, skipHiddenButtonPaint)
        return skipHiddenButtonPaint and not retainPage and self.visible == false and ctx.root.visible == false
    end

    function ctx.self:setVisible(value,retainPage,renderByHost,skipHiddenButtonPaint)
        assert(type(value) == "boolean", "node visibility must be boolean")
        if not ctx.nativeAlive() then self:onEngineDestroy();return false,'panel_hidden' end
        if value and not self.run then return false, "node_unbound" end
        if not value then
            local onlyActive = skipUnchangedHiddenButtonPaint(self, retainPage, skipHiddenButtonPaint)
            if not hidePage(retainPage,onlyActive) then return false,'panel_hidden' end
        end
        local wasVisible = self.visible
        if not value then self.pendingGeneration=(self.pendingGeneration or 0)+1 end
        -- Retaining the covered page must never keep its input controller live.
        self.visible = value
        if not value then
            -- Match retires its clock and keeps a failed pair available for retry.
            ctx.updateMatch(0)
            retireStagedActions(self)
        elseif not wasVisible and not renderByHost then
            refreshShownPage(self)
        end
        if not ctx.nativeAlive() then return false,'panel_hidden' end
        ctx.root:SetVisible(value or retainPage==true)
    end

    function ctx.self:retireRun()
        ctx.retireMatch()
        self.visible=false
        self.run,self.map,self.renderRun,self.renderMap=nil,nil,nil,nil
        self:setVisible(false)
        if self.destroyed then return end
        self.view,self.result,self.nodeId,self.actions,self.notice=nil,nil,nil,{},''
        self.pendingOwner,self.rareCampFlow,self.upgradeRows,self.removeRows=nil,nil,nil,nil
        ctx.eventCards,ctx.inspectCards,ctx.shopNotification=nil,{},nil
        self.merchantRun,self.merchantNode=nil,nil
        ctx.shopRun,ctx.shopMap,ctx.shopId=nil,nil,nil
        ctx.cancelShop(true)
    end

    local function currentPendingRelic(self)
        if self.renderRun ~= self.run or self.renderMap ~= self.map
            or require('abyss_relic_pending').owner(self.run) ~= self.pendingOwner then return false, 'stale_action' end
        return true, self.view
    end

    local function currentRoomView(self, flow)
        -- Room actions check the live node identity. Transactions check their live offers.
        local view = self.view
        if flow.id ~= self.nodeId or not view or not view.node or view.node.type ~= flow.type or view.phase ~= self.run.phase
            or view.node.complete ~= flow.complete then return false, 'stale_action' end
        return true, view
    end

    local function usesRoomSnapshot(self, flow)
        return ctx.hostRendersEvent(flow) or flow and self.run.phase ~= 'ending_proceed'
            and (flow.type == 'shop' or ctx.options.enhancedRooms and flow.type == 'camp')
    end

    function ctx.current()
        local self = ctx.self
        if not ctx.nativeAlive() then return false,'panel_hidden' end
        if not self.visible or ctx.options.inputCovered and ctx.options.inputCovered() then return false, "panel_hidden" end
        if self.busy or self.presentationBusy or self.shopBusy then return false, "unavailable_action" end
        if self.pendingOwner then return currentPendingRelic(self) end
        if self.renderRun ~= self.run or self.renderMap ~= self.map then return false, "stale_action" end
        local flow = self.run.nodeFlow
        if usesRoomSnapshot(self, flow) then return currentRoomView(self, flow) end
        local view = Nodes.view(self.run, self.map)
        if not view.node or view.node.id ~= self.nodeId then return false, "stale_action" end
        return true, view
    end

    function ctx.notify(ok, reason)
        if ctx.onChange then
            local node = ctx.self.view.node
            -- The host refresh immediately following a purchase may reuse this render.
            if node and node.type=='shop' then
                ctx.shopNotification = {actions=ctx.self.actions, visible=ctx.self.visible}
            end
            ctx.onChange(ok, reason, ctx.self)
            ctx.shopNotification=nil
        end
        return ok, reason
    end

    local function publishCommit(node, command, before, accepted, reason)
        -- The game host paints events inside its presentation frame or switches
        -- directly to the destination when the event completes.
        if not ctx.hostRendersEvent(node) and not (accepted and ctx.hostLeavesForMap()) then
            ctx.self:render()
            if accepted then ctx.roomMotion:start(command,before) end
            ctx.self.failed = false
        end
        local ok, detail = ctx.notify(accepted, reason)
        ctx.self.failed = false
        return ok, detail
    end

    ctx.commit = function(command, argument, describe, choice)
        local node = ctx.self.view.node
        local receipt=ctx.self.run.lastRelicObtain
        local before = { hp = ctx.self.run.hp, gold = ctx.self.run.gold,
            relicSequence=receipt and receipt.sequence or 0 }
        local sourceRun=ctx.self.run
        ctx.self.busy = true
        local called, accepted, reason = nil, nil, nil
        local function dispatchNodeCommand()
            called, accepted, reason = nil, nil, nil
            if command == "recall" then called, accepted, reason = pcall(Nodes.recall, ctx.self.run, ctx.self.map, argument)
            elseif command == 'proceedEnding' then called, accepted, reason = pcall(Nodes.proceedEnding,ctx.self.run,ctx.self.map,argument)
            elseif command == "chooseTreasure" then called, accepted, reason = pcall(Nodes.chooseTreasure, ctx.self.run, ctx.self.map, argument, choice)
            elseif command == "chooseEvent" then called, accepted, reason = pcall(Nodes.chooseEvent, ctx.self.run, argument, choice)
            else called, accepted, reason = pcall(Nodes[command], ctx.self.run, argument) end
        end
        dispatchNodeCommand()
        ctx.self.busy = false
        if not called then error(accepted) end
        if accepted then
            -- Sound confirms a committed action, never a preview or a refresh.
            local function playCommitSound()
                local cue
                local function commitSoundCue()
                    cue = ({upgrade="forge",openTreasure="treasure_open",upgradeEvent="reward",rest="rest"})[command]
                        or (command == "claimTreasure" or command == "claimBossTreasure" or command == "chooseTreasure" or command=="claimTreasureReward") and argument ~= 0 and "reward"
                        or (command == "removeCard" or command == "purifyEvent" or command == "purgeWing") and "card_remove"
                end
                commitSoundCue()
                if cue and ctx.options.sound and not (ctx.options.enhancedRooms and
                (command=='openTreasure' or command=='rest' or command=='upgrade')) then pcall(ctx.options.sound, cue) end
            end
            playCommitSound()
            local notice, hold = describe(before)
            local obtained=ctx.self.run.lastRelicObtain
            if ctx.self.run==sourceRun and obtained then
                notice=notice..require('abyss_relic_names').upgradeFeedback(sourceRun,before.relicSequence,
                    ctx.self.presentation,obtained.relicId)
            end
            local function reactToShopTransaction()
                if command == "buyCardSlot" or command == "buyRelic" or command == "buyPotion" or command == "removeCard" then
                    ctx.merchant:react("buy")
                elseif command == "leaveShop" then ctx.merchant:react("leave") end
            end
            reactToShopTransaction()
            ctx.self.notice, ctx.self.failed = notice, false
            if command == "removeCard" then ctx.self.mode, ctx.self.picker, ctx.self.selected = "main", nil, nil end
            local function holdCompletedResult()
                local flow = ctx.self.run.nodeFlow
                if hold and flow and flow.complete and (node.type == "camp" or node.type == "event" or node.type == "shop") then
                    hold.run, hold.map, hold.nodeId = ctx.self.run, ctx.self.map, flow.id
                    -- A shop farewell shows no shelf: only the merchant and 继续 remain.
                    hold.view = node.type == "event" and "eventView" or node.type == "shop" and "farewell"
                        or (hold.choice == "upgrade" and not ctx.options.enhancedRooms and "pickerView" or "campView")
                    hold.eventId = node.event and node.event.id
                    ctx.self.result = hold
                end
            end
            holdCompletedResult()

        else
            ctx.self.notice, ctx.self.failed = reasons[reason] or "操作未完成，请重新选择", true
        end
        return publishCommit(node, command, before, accepted, reason)
    end

    local function isUnaffordableShopPotion(entry, key)
        return entry.poor and entry.observe and key:match('^shopView/potion%d+$')
    end

    local function canPreviewUnaffordablePotion(potion, epoch)
        return potion and ctx.shopEpoch == epoch and ctx.nativeAlive()
    end

    function ctx.self:press(key)
        if key:match("^shopView/") and not ctx.shopGoodsVisible() then return false,"unavailable_action" end
        local ok, view = ctx.current()
        if not ok then
            local entry = self.actions[key]
            if entry and entry.retire then entry.retire() end
            return false, view
        end
        local entry = self.actions[key] or ctx.campUI:action(key)
        if not entry then return false, "unavailable_action" end
        if not entry.enabled then
            local potion, epoch
            if isUnaffordableShopPotion(entry, key) then
                if not ctx.observeAction(entry) then return false, 'stale_action' end
                potion = ctx.shopSelection:beginReadOnlyPotion(key)
                if not potion then return false, 'stale_action' end
                epoch = ctx.shopEpoch
            end
            if entry.poor then ctx.merchant:react("poor") end
            if entry.reason then
                self.notice, self.failed = entry.reason, true
                self:render()
                if canPreviewUnaffordablePotion(potion, epoch) then
                    ctx.shopSelection:previewUnaffordablePotion(potion)
                end
            end
            return false, "unavailable_action"
        end
        return entry.handler()
    end

    function ctx.self:setPage(page)
        local ok, reason = ctx.current() if not ok then return false, reason end
        if type(page) ~= "number" or page % 1 ~= 0 or page < 1 or page > (self.pageCount or 1) then return false, "invalid_page" end
        if self.pendingOwner then self.pendingPage=page
        elseif self.mode == "picker" then self.pickPage = page else self.page = page end
        self.notice = "" self:render() return true
    end
end
return M
