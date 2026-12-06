-- Unified Room/Node, Deck Browser, Relic Gallery, and Pause-Settings UI View.
-- Dirty-checked projector for:
--   1. PageNode (Reward / Shop / Camp / Event / Treasure) — cleanly destroyed on page exit.
--   2. PageDeck overlay (OverlayDeck, paginated, sortable, upgrade preview) — ZERO retention on close.
--   3. OverlayRelics (owned relics grid + detail tooltip) — ZERO retention on close.
--   4. Settings panel projected inside OverlayPause (quality tier A/B/C, BGM/SFX volume).
-- NEVER mutates domain state directly; submits user input only via dispatchFn.
-- Zero lazy require() calls.

local Session = require("app.session")
local EnergyCore = require("ui.energy_core")
local THEME = require("content.data_rules").theme
local ICONS = THEME.icon

local DIRTY = Session.DIRTY
local bitHas = Session.bitHas

local ViewNode = {}
ViewNode.__index = ViewNode

local COLOR_WHITE = { r = 1, g = 1, b = 1, a = 1 }
local COLOR_EMPTY_POTION = { r = 0.66, g = 0.65, b = 0.58, a = 0.45 }
local COLOR_ENABLED = { r = 0.24, g = 0.32, b = 0.42, a = 1 }
local COLOR_DISABLED = { r = 0.22, g = 0.22, b = 0.25, a = 0.65 }
local RELICS_PER_PAGE = 48
local COLOR_SELECTED = { r = 0.85, g = 0.65, b = 0.25, a = 1 }
local COLOR_NORMAL = { r = 0.18, g = 0.20, b = 0.26, a = 1 }
local COLOR_TITLE_NORMAL = { r = 1.00, g = 0.98, b = 0.94, a = 1 }
local COLOR_TITLE_UPGRADED = { r = 0.56, g = 0.98, b = 0.48, a = 1 }

local LEAVE_COMMAND_BY_KIND = {
    reward = "skipRewards",
    shop = "leaveShop",
    camp = "leaveCamp",
    event = "leaveEvent",
    treasure = "leaveChest",
}

function ViewNode.new(stageRoot, projector, resourceMgr, dispatchFn)
    assert(stageRoot ~= nil, "ViewNode.new requires stageRoot")
    assert(type(projector) == "table", "ViewNode.new requires projector")
    assert(type(resourceMgr) == "table", "ViewNode.new requires resourceMgr")
    assert(type(dispatchFn) == "function", "ViewNode.new requires dispatchFn")
    return setmetatable({
        stageRoot = stageRoot,
        projector = projector,
        resourceMgr = resourceMgr,
        dispatch = dispatchFn,
        _bound = setmetatable({}, { __mode = "k" }),
        _framePaint = setmetatable({}, { __mode = "k" }),
        _roomKind = nil,
        _activeCharId = "geo_traveler",
        _actionEntries = {},
        _cardEntries = {},
        _deckCardIds = {},
        _relicEntries = {},
    }, ViewNode)
end

function ViewNode:_paintCardFrame(ctrl, card)
    local palette = THEME.cardFrame or {}
    local classes, rarities = palette.classes or {}, palette.rarities or {}
    local backdrops = palette.backdrops or {}
    local kind = card.type == "attack" and "attack" or card.type == "power" and "power" or "skill"
    local class = classes[card.class] or classes.ironclad
    local rarity = rarities[card.rarity] or rarities.common
    local backdrop = (card.backdrop and backdrops[card.backdrop])
        or backdrops[kind == "attack" and "attack" or kind == "power" and "power_buff" or "block"]
    local hasCost = card.hasCost ~= false
    local element = EnergyCore.resolveCardElement(card, self._activeCharId)
    local previous = self._framePaint[ctrl]
    if previous and previous.class == class and previous.rarity == rarity and previous.kind == kind
        and previous.backdrop == backdrop and previous.hasCost == hasCost
        and previous.element == element then return end
    local tones = {
        portrait = (backdrop and backdrop.well) or (class and class.artWells and class.artWells[kind]),
        portraitGlow = backdrop and backdrop.glow,
    }
    if kind == "power" and backdrop and backdrop.rim then
        tones.frameShadow = backdrop.rim
    end
    local glowAlpha = (backdrop and backdrop.glowAlpha) or (kind == "power" and 0.36 or 0.40)
    for _, part in ipairs(ctrl:GetChildren()) do
        local role = part.name:match("^cp1_(%a+)_")
        if role and role:sub(1, 4) ~= "cost" then
            local hex = tones[role] or (class and class[role]) or (rarity and rarity[role])
            if hex then
                local alpha = role == "portraitGlow" and glowAlpha or 1
                self.projector:setImageColor(part, tonumber(hex:sub(2, 3), 16) / 255,
                    tonumber(hex:sub(4, 5), 16) / 255, tonumber(hex:sub(6, 7), 16) / 255, alpha)
            end
        end
    end
    EnergyCore.applyCardCost(self.projector, ctrl, element, hasCost)
    self._framePaint[ctrl] = {
        class = class, rarity = rarity, kind = kind, backdrop = backdrop,
        hasCost = hasCost, element = element,
    }
end

function ViewNode:_syncCardAccessory(cardCtrl, slotId, templateId, wanted, scope, pageId, group)
    if not slotId or not cardCtrl then return nil, false end
    local rm, p = self.resourceMgr, self.projector
    if wanted then
        local existing = rm:get(slotId)
        if existing then
            p:setVisible(existing, true)
            return existing, false
        end
        local ctrl = rm:mount({
            id = slotId,
            scope = scope,
            pageId = pageId,
            group = group,
            confirmDestroy = true,
            templateId = templateId,
            parent = cardCtrl,
        })
        if ctrl then p:setVisible(ctrl, true) end
        return ctrl, ctrl ~= nil
    elseif rm:getSlot(slotId) then
        p:setVisible(rm:get(slotId), false)
        rm:retire(slotId)
    end
    return nil, false
end

function ViewNode:_bindClick(ctrl, handler)
    if not ctrl or self._bound[ctrl] then
        return
    end
    local api = self.projector.nativeApi
    if api and type(api.addCursorListener) == "function" then
        api.addCursorListener(ctrl, "click", handler)
        self._bound[ctrl] = true
    end
end

function ViewNode:mountNodePage(vm)
    local rm = self.resourceMgr
    local p = self.projector
    local page = assert(rm:mount({
        id = "PageNode",
        scope = "page",
        pageId = "PageNode",
        confirmDestroy = true,
        templateId = "PageNode",
        parent = self.stageRoot,
    }))

    self._roomKind = vm and vm.room and vm.room.kind or nil
    self._actionEntries = {}
    self._cardEntries = {}
    self._roomPotion = nil

    self:_bindClick(p:child(page, "topBar/btnDeck/hit"), function() self.dispatch("openDeck", {}) end)
    self:_bindClick(p:child(page, "topBar/btnRelics/hit"), function() self.dispatch("openRelics", {}) end)
    self:_bindClick(p:child(page, "topBar/btnPause/hit"), function() self.dispatch("togglePause", {}) end)
    self:_bindClick(p:child(page, "contentPanel/btnSkip/hit"), function()
        if self._rewardBundle then self.dispatch("skipRewardCard", { bundleIdx = self._rewardBundle }) end
    end)
    self:_bindClick(p:child(page, "contentPanel/btnProceed/hit"), function()
        local cmd = LEAVE_COMMAND_BY_KIND[self._roomKind] or "leaveEvent"
        self.dispatch(cmd, {})
    end)
    for i = 1, 3 do
        local index = i
        self:_bindClick(p:child(page, "topBar/potionSlot" .. i .. "/hit"), function() self:_inspectRoomPotion(index) end)
    end

    return page
end

function ViewNode:_closeRoomPotion()
    self._roomPotion = nil
    local rm = self.resourceMgr
    self.projector:setVisible(rm:get("RoomPotionDetail_btnDiscard"), false)
    rm:retire("RoomPotionDetail_btnDiscard")
    self.projector:setVisible(rm:get("RoomPotionDetail"), false)
    rm:retire("RoomPotionDetail")
end

function ViewNode:_inspectRoomPotion(index)
    local potion = self._potionSlots and self._potionSlots[index]
    local rm, p = self.resourceMgr, self.projector
    if not potion or potion.empty or rm:activePage() ~= "PageNode" then return end
    local panel = rm:get("RoomPotionDetail") or rm:mount({
        id = "RoomPotionDetail", scope = "page", pageId = "PageNode", templateId = "BattleDetail",
        confirmDestroy = true, parent = rm:get("PageNode"),
    })
    if not panel then return end
    self._roomPotion = { index = index, id = potion.id }
    p:setPos(panel, -183, 214)
    p:setText(p:child(panel, "title"), potion.name)
    p:setText(p:child(panel, "body"), potion.description)
    self:_bindClick(p:child(panel, "btnClose/hit"), function() self:_closeRoomPotion() end)
    local btnDiscard = rm:get("RoomPotionDetail_btnDiscard") or rm:mount({
        id = "RoomPotionDetail_btnDiscard", scope = "page", pageId = "PageNode", templateId = "btnDiscard",
        confirmDestroy = true, parent = panel,
    })
    if btnDiscard then
        p:setVisible(btnDiscard, true)
        p:setText(p:child(btnDiscard, "label"), "丢弃药水")
        self:_bindClick(p:child(btnDiscard, "hit"), function()
            local current = self._roomPotion
            if not current then return end
            if not current.confirm then
                current.confirm = true
                p:setText(p:child(btnDiscard, "label"), "确认丢弃")
                p:setText(p:child(panel, "body"), "确认丢弃这瓶药水？")
                return
            end
            local slot = self._potionSlots and self._potionSlots[current.index]
            self:_closeRoomPotion()
            if slot and slot.id == current.id then self.dispatch("discardPotion", { slotIndex = current.index }) end
        end)
    end
end

function ViewNode:_projectTopBar(page, hud)
    if not hud then
        return
    end
    local p = self.projector
    p:setText(p:child(page, "topBar/heroName"), hud.heroName)
    p:setText(p:child(page, "topBar/hpText"), tostring(hud.hp) .. "/" .. tostring(hud.maxHp))
    p:setText(p:child(page, "topBar/goldText"), tostring(hud.gold))
    local floorText = "第 " .. tostring(hud.act) .. " 幕 · " .. tostring(hud.floor) .. " 层"
    if hud.activeToast then
        floorText = "成就解锁：" .. tostring(hud.activeToast.name)
    end
    p:setText(p:child(page, "topBar/floorText"), floorText)
    p:setText(p:child(page, "topBar/btnRelics/label"), "遗物 " .. tostring(hud.relicCount or 0))
    p:setText(p:child(page, "topBar/btnDeck/label"), "牌组 " .. tostring(hud.deckCount or 0))
    self._potionSlots = hud.potions
    local inspected = self._roomPotion
    if inspected and self._potionSlots[inspected.index].id ~= inspected.id then self:_closeRoomPotion() end
    for i = 1, 3 do
        local potion = hud.potions and hud.potions[i]
        local slot = p:child(page, "topBar/potionSlot" .. i)
        local icon = p:child(slot, "icon")
        if icon and potion then
            local sprite = ICONS.potion[potion.id] or ICONS.potion.skill_potion
            p:setImage(icon, type(sprite) == "table" and sprite.id or sprite)
            p:setImageColor(icon, potion.empty and COLOR_EMPTY_POTION or COLOR_WHITE)
            p:setVisible(slot, not potion.locked)
            p:setInteractable(p:child(slot, "hit"), not potion.empty)
        end
    end
end

function ViewNode:_projectRoomActions(page, room)
    local rm = self.resourceMgr
    local p = self.projector
    local host = p:child(page, "contentPanel/choiceListHost") or page
    local actions = room.actions or {}
    local keep = {}

    p:setVisible(host, #actions > 0)
    for i = 1, #actions do
        local act = actions[i]
        local slotId = "NodeAction_" .. tostring(i)
        keep[slotId] = true

        local ctrl = rm:get(slotId)
        local entry = self._actionEntries[slotId]
        if not ctrl then
            ctrl = assert(rm:mount({
                id = slotId,
                scope = "page",
                pageId = "PageNode",
                group = "node_actions",
                confirmDestroy = true,
                templateId = "NodeRowSlot",
                parent = host,
            }))
            entry = { command = act.command, payload = act.payload }
            self._actionEntries[slotId] = entry
            local hit = p:child(ctrl, "hit") or ctrl
            self:_bindClick(hit, function()
                if entry.enabled and entry.command then
                    self.dispatch(entry.command, entry.payload or {})
                end
            end)
        elseif entry then
            entry.command = act.command
            entry.payload = act.payload
        end

        entry.enabled = act.enabled == true
        local cols = room.kind == "shop" and 3 or 2
        local col = (i - 1) % cols
        local row = math.floor((i - 1) / cols)
        local firstY = room.kind == "shop" and -91 or room.kind == "reward" and 115 or 52
        local sublabel = act.sublabel or ""
        p:setVisible(ctrl, true)
        p:setPos(ctrl, (col - (cols - 1) / 2) * 358, firstY - row * 46)
        p:setImageColor(p:child(ctrl, "plate"), act.enabled and COLOR_ENABLED or COLOR_DISABLED)
        local entryIcon = act.icon or ICONS.info
        p:setImage(p:child(ctrl, "icon"), type(entryIcon) == "table" and entryIcon.id or entryIcon)
        local label = p:child(ctrl, "label")
        p:setText(label, act.label or "")
        p:setSize(label, sublabel ~= "" and 186 or 274, 38)
        p:setPos(label, sublabel ~= "" and -39 or 5, 0)
        p:setText(p:child(ctrl, "sublabel"), sublabel)
        p:setInteractable(p:child(ctrl, "hit") or ctrl, act.enabled == true)
    end

    for slotId in pairs(self._actionEntries) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._actionEntries[slotId] = nil
        end
    end
end

function ViewNode:_projectRoomCards(page, room)
    local rm = self.resourceMgr
    local p = self.projector
    local host = p:child(page, "contentPanel/cardGridHost") or page
    local cards = room.cards or {}
    local keep = {}

    p:setVisible(host, #cards > 0)
    local isShop = room.kind == "shop"
    local limit = math.min(#cards, isShop and 7 or 5)
    for i = 1, limit do
        local c = cards[i]
        local slotId = "NodeCard_" .. tostring(i)
        keep[slotId] = true

        local ctrl = rm:get(slotId)
        local entry = self._cardEntries[slotId]
        if not ctrl then
            ctrl = assert(rm:mount({
                id = slotId,
                scope = "page",
                pageId = "PageNode",
                group = "node_cards",
                confirmDestroy = true,
                templateId = "BattleCardTierC",
                parent = host,
            }))
            entry = { command = c.command, payload = c.payload }
            self._cardEntries[slotId] = entry
            local hit = p:child(ctrl, "hit") or ctrl
            self:_bindClick(hit, function()
                if entry.enabled and entry.command then
                    self.dispatch(entry.command, entry.payload or {})
                end
            end)
        elseif entry then
            entry.command = c.command
            entry.payload = c.payload
        end

        entry.enabled = c.enabled == true
        local offset = i - (limit + 1) / 2
        p:setVisible(ctrl, true)
        p:setPos(ctrl, offset * 156, isShop and 39 or -71)
        local title = c.name or ""
        if c.sold then title = title .. " · 已售"
        elseif c.price then title = title .. " · " .. tostring(c.price) .. "金" end
        local titleCtrl = p:child(ctrl, "titleText")
        p:setText(titleCtrl, title)
        p:setFontColor(titleCtrl, c.upgraded and COLOR_TITLE_UPGRADED or COLOR_TITLE_NORMAL)
        p:setText(p:child(ctrl, "typeText"), c.typeLabel or "")
        p:setText(p:child(ctrl, "costText"), c.costText or "0")
        p:setVisible(p:child(ctrl, "costText"), c.hasCost ~= false)
        p:setText(p:child(ctrl, "descText"), c.desc or "")
        self:_paintCardFrame(ctrl, c)
        local _, mountedVeil = self:_syncCardAccessory(ctrl, slotId .. "_veil", "CardBlockedVeil",
            not c.enabled, "page", "PageNode", "node_cards")
        if mountedVeil then
            EnergyCore.raiseCardCostAboveVeil(p, ctrl)
        end
        self:_syncCardAccessory(ctrl, slotId .. "_upg", "CardUpgradePip",
            c.upgraded == true, "page", "PageNode", "node_cards")
        p:setInteractable(p:child(ctrl, "hit") or ctrl, c.enabled == true)
    end

    for slotId in pairs(self._cardEntries) do
        if not keep[slotId] then
            rm:retire(slotId .. "_upg")
            rm:retire(slotId .. "_veil")
            rm:retire(slotId)
            self._cardEntries[slotId] = nil
        end
    end
end

function ViewNode:_projectRoomPage(vm)
    local page = self.resourceMgr:get("PageNode")
    if not page or not vm.room or not vm.room.active then
        return
    end
    local p = self.projector
    local room = vm.room
    self._roomKind = room.kind
    self._rewardBundle = room.detail and room.detail.bundleIdx

    p:setVisible(page, true)
    self:_projectTopBar(page, vm.hud)

    local panel = p:child(page, "contentPanel")
    local shop = room.kind == "shop"
    local paneWidth = shop and 1148 or 760
    p:setPos(panel, 0, -24)
    p:setSize(panel, paneWidth, 558)
    p:setSize(p:child(panel, "border"), paneWidth, 558)
    p:setSize(p:child(panel, "plate"), paneWidth - 6, 552)
    p:setPos(p:child(panel, "roomBadge"), 118 - paneWidth / 2, 236)
    p:setSize(p:child(panel, "roomTitle"), paneWidth - 60, 40)
    p:setSize(p:child(panel, "headerRule"), paneWidth - 60, 2)
    local shortBody = shop or room.kind == "reward"
    p:setSize(p:child(panel, "roomBody"), paneWidth - 60, shortBody and 30 or 96)
    p:setPos(p:child(panel, "roomBody"), 0, shortBody and 155 or 114)
    p:setPos(p:child(panel, "statusText"), 0, -216)
    p:setPos(p:child(panel, "btnSkip"), -150, -252)
    p:setPos(p:child(panel, "btnProceed"), 150, -252)

    p:setText(p:child(page, "contentPanel/roomBadge"), room.badge)
    p:setText(p:child(page, "contentPanel/roomTitle"), room.title)
    p:setText(p:child(page, "contentPanel/roomBody"), room.body)
    p:setText(p:child(page, "contentPanel/statusText"), room.statusText)

    local btnSkip = p:child(page, "contentPanel/btnSkip")
    if btnSkip then
        p:setVisible(btnSkip, room.canSkip == true)
        p:setText(p:child(btnSkip, "label"), room.skipLabel or "跳过")
        p:setInteractable(p:child(btnSkip, "hit"), room.canSkip == true)
    end

    local btnProceed = p:child(page, "contentPanel/btnProceed")
    if btnProceed then
        p:setVisible(btnProceed, true)
        p:setText(p:child(btnProceed, "label"), room.proceedLabel or "继续前进")
        p:setInteractable(p:child(btnProceed, "hit"), room.canProceed == true)
    end

    self:_projectRoomActions(page, room)
    self:_projectRoomCards(page, room)
end

-- Paginated, sortable Deck Browser overlay with upgrade preview; ZERO retention on close.
function ViewNode:projectDeck(deck)
    local rm = self.resourceMgr
    local p = self.projector

    if not deck or not deck.visible then
        if rm:owned("OverlayDeck") > 0 then
            rm:closeOverlay("OverlayDeck")
            self._deckCardIds = {}
        end
        return
    end

    local page = rm:get("PageDeck")
    local overlay = page or rm:get("OverlayDeck") or rm:openOverlay("OverlayDeck", "PageDeck", self.stageRoot)
    if not overlay then return end
    if not self._bound[p:child(overlay, "btnClose/hit")] then
        self._deckCardIds = {}
        self._deckChoiceItems = {}
        self:_bindClick(p:child(overlay, "btnClose/hit"), function() self.dispatch("closeDeck", {}) end)
        self:_bindClick(p:child(overlay, "dismissHit"), function() self.dispatch("closeDeck", {}) end)
        self:_bindClick(p:child(overlay, "btnPrev/hit"), function() self.dispatch("setDeckPage", { delta = -1 }) end)
        self:_bindClick(p:child(overlay, "btnNext/hit"), function() self.dispatch("setDeckPage", { delta = 1 }) end)
        self:_bindClick(p:child(overlay, "sortBar/btnSortObtained/hit"), function() self.dispatch("setDeckSort", { mode = "obtain" }) end)
        self:_bindClick(p:child(overlay, "sortBar/btnSortType/hit"), function() self.dispatch("setDeckSort", { mode = "type" }) end)
        self:_bindClick(p:child(overlay, "sortBar/btnSortCost/hit"), function() self.dispatch("setDeckSort", { mode = "cost" }) end)
        self:_bindClick(p:child(overlay, "sortBar/btnSortRarity/hit"), function() self.dispatch("setDeckSort", { mode = "name" }) end)
        self:_bindClick(p:child(overlay, "btnUpgradeToggle/hit"), function()
            self.dispatch("setDeckSort", { upgradePreview = not self._deckUpgradePreview })
        end)
        self:_bindClick(p:child(overlay, "btnConfirmChoice/hit"), function()
            self.dispatch("confirmRoomDeckChoice", {})
        end)
    end
    self._deckUpgradePreview = deck.upgradePreview == true
    self._deckSelecting = deck.roomChoice ~= nil

    p:setVisible(overlay, true)
    local titleStr = (deck.pileLabel or "牌组一览") .. " · " .. tostring(deck.sortLabel or "获取顺序")
    if deck.filter and deck.filter ~= "all" then
        titleStr = titleStr .. " [" .. tostring(deck.filterLabel) .. "]"
    end
    if deck.upgradePreview then
        titleStr = titleStr .. " · 升级预览"
    end
    local choice = deck.roomChoice
    if choice then
        titleStr = choice.kind == "upgrade" and "选择要升级的牌" or choice.kind == "remove" and "选择要处理的牌" or "选择一张牌"
    end
    p:setText(p:child(overlay, "title"), titleStr)
    p:setVisible(p:child(overlay, "sortBar"), not choice)
    p:setVisible(p:child(overlay, "sortBar/btnSortObtained"), deck.pileLabel ~= "抽牌堆")
    p:setVisible(p:child(overlay, "emptyText"), deck.filteredCount == 0)
    p:setVisible(p:child(overlay, "btnUpgradeToggle"), not choice or choice.kind == "upgrade")
    p:setText(p:child(overlay, "btnClose/label"), choice and "取消" or "关闭")
    p:setVisible(p:child(overlay, "btnConfirmChoice"), choice ~= nil)
    p:setInteractable(p:child(overlay, "btnConfirmChoice/hit"), choice and choice.selectedCard ~= nil or false)
    p:setVisible(p:child(overlay, "choiceText"), choice ~= nil)
    if choice then
        local selected = choice.selectedCard and "已选：" .. choice.selectedCard or "点击一张牌"
        p:setText(p:child(overlay, "choiceText"), choice.error and "此牌当前无法选择" or selected)
    end
    p:setText(p:child(overlay, "countText"), "共 " .. tostring(deck.filteredCount or 0) .. " 张")
    p:setText(p:child(overlay, "pageText"), tostring(deck.page or 1) .. " / " .. tostring(deck.totalPages or 1))
    p:setInteractable(p:child(overlay, "btnPrev/hit"), deck.canPrev == true)
    p:setInteractable(p:child(overlay, "btnNext/hit"), deck.canNext == true)

    local gridHost = p:child(overlay, "gridHost") or overlay
    local cards = deck.cards or {}
    local keep = {}
    local limit = math.min(#cards, 10)

    for i = 1, limit do
        local c = cards[i]
        local slotId = "OverlayDeck_card_" .. tostring(i)
        keep[slotId] = true
        local cardSlot = rm:get(slotId)
        if not cardSlot then
            local err
            cardSlot, err = rm:mount({
                id = slotId,
                pageId = page and "PageDeck" or nil,
                scope = page and "page" or "overlay",
                group = "OverlayDeck",
                confirmDestroy = true,
                templateId = "BattleCardTierC",
                parent = gridHost,
            })
            if page then assert(cardSlot, err) end
            self._deckCardIds[slotId] = true
            self:_bindClick(p:child(cardSlot, "hit"), function()
                local uid = self._deckChoiceItems[slotId]
                if self._deckSelecting and uid then self.dispatch("selectRoomDeckCard", { uid = uid }) end
            end)
        end
        if cardSlot then
            local col = (i - 1) % 5
            local row = math.floor((i - 1) / 5)
            local usePreview = deck.upgradePreview and c.upgradePreview ~= nil
            local displayName = usePreview and c.upgradePreview.name or c.name
            local displayCost = usePreview and c.upgradePreview.costText or c.costText
            local displayDesc = usePreview and c.upgradePreview.desc or c.desc
            p:setVisible(cardSlot, true)
            p:setPos(cardSlot, (col - 2) * 184, row == 0 and 106 or -106)
            local titleCtrl = p:child(cardSlot, "titleText")
            p:setText(titleCtrl, displayName or "")
            p:setFontColor(titleCtrl, (c.upgraded or usePreview) and COLOR_TITLE_UPGRADED or COLOR_TITLE_NORMAL)
            p:setText(p:child(cardSlot, "typeText"), c.typeLabel or "")
            p:setText(p:child(cardSlot, "costText"), displayCost or "0")
            p:setVisible(p:child(cardSlot, "costText"), c.hasCost ~= false)
            p:setText(p:child(cardSlot, "descText"), displayDesc or "")
            self:_paintCardFrame(cardSlot, c)
            self:_syncCardAccessory(cardSlot, slotId .. "_upg", "CardUpgradePip",
                c.upgraded == true or usePreview, page and "page" or "overlay", page and "PageDeck" or nil, "OverlayDeck")
            self._deckChoiceItems[slotId] = c.uid
            p:setVisible(p:child(cardSlot, "readyRim"), c.selected == true)
            p:setInteractable(p:child(cardSlot, "hit"), self._deckSelecting)
        end
    end

    for slotId in pairs(self._deckCardIds) do
        if not keep[slotId] then
            rm:retire(slotId .. "_upg")
            rm:retire(slotId)
            self._deckCardIds[slotId] = nil
            self._deckChoiceItems[slotId] = nil
        end
    end
end

-- Relic Gallery overlay (owned relics + tooltips); ZERO retention on close.
function ViewNode:projectRelics(relics)
    local rm = self.resourceMgr
    local p = self.projector

    self.waitingRelicItems = false
    if not relics or not relics.visible then
        if rm:owned("OverlayRelics") > 0 then
            rm:closeOverlay("OverlayRelics")
            self._relicEntries = {}
        end
        return
    end

    local page = rm:get("PageRelics")
    local overlay = page or rm:get("OverlayRelics") or rm:openOverlay("OverlayRelics", "OverlayRelics", self.stageRoot)
    if not overlay then return end
    local close = p:child(overlay, "btnClose/hit")
    if not self._bound[close] then
        self._relicEntries = {}
        self:_bindClick(close, function() self.dispatch("closeRelics", {}) end)
        self:_bindClick(p:child(overlay, "blocker"), function() self.dispatch("closeRelics", {}) end)
        self:_bindClick(p:child(overlay, "btnPrevPage/hit"), function()
            self.dispatch("selectRelic", { index = self._relicPageStart - RELICS_PER_PAGE })
        end)
        self:_bindClick(p:child(overlay, "btnNextPage/hit"), function()
            self.dispatch("selectRelic", { index = self._relicPageStart + RELICS_PER_PAGE })
        end)
    end
    local pageNumber = math.floor((math.max(1, relics.selectedIndex) - 1) / RELICS_PER_PAGE) + 1
    local pageCount = math.max(1, math.ceil(relics.count / RELICS_PER_PAGE))
    self._relicPageStart = (pageNumber - 1) * RELICS_PER_PAGE + 1
    p:setVisible(overlay, true)
    p:setText(p:child(overlay, "countText"), "共 " .. tostring(relics.count) .. " 件")
    p:setVisible(p:child(overlay, "emptyText"), relics.count == 0)
    p:setVisible(p:child(overlay, "btnPrevPage"), pageNumber > 1)
    p:setVisible(p:child(overlay, "btnNextPage"), pageNumber < pageCount)
    p:setVisible(p:child(overlay, "pageText"), pageCount > 1)
    if pageCount > 1 then p:setText(p:child(overlay, "pageText"), pageNumber .. " / " .. pageCount) end

    local gridHost = p:child(overlay, "relicGridHost") or overlay
    local items = relics.items or {}
    local keep = {}
    local limit = math.min(#items - self._relicPageStart + 1, RELICS_PER_PAGE)

    for i = 1, limit do
        local item = items[self._relicPageStart + i - 1]
        local slotId = "OverlayRelics_item_" .. tostring(i)
        keep[slotId] = true
        local chip = rm:get(slotId)
        local entry = self._relicEntries[slotId]
        if not chip then
            local err
            chip, err = rm:mount({
                id = slotId,
                pageId = page and "PageRelics" or nil,
                scope = page and "page" or "overlay",
                group = "OverlayRelics",
                confirmDestroy = true,
                templateId = "PowerChip",
                parent = gridHost,
            })
            if not chip and rm:getSlot(slotId) then
                self.waitingRelicItems = true
            elseif page then
                assert(chip, err)
            end
            entry = { index = item.index }
            self._relicEntries[slotId] = entry
            if chip then
                local hit = p:child(chip, "hit") or chip
                self:_bindClick(hit, function()
                    self.dispatch("selectRelic", { index = entry.index })
                end)
            end
        elseif entry then
            entry.index = item.index
        end
        if chip then
            local col = (i - 1) % 12
            local row = math.floor((i - 1) / 12)
            p:setVisible(chip, true)
            p:setPos(chip, (col - 5.5) * 60, 88 - row * 56)
            p:setImageColor(p:child(chip, "bg"), item.selected and COLOR_SELECTED or COLOR_NORMAL)
            if item.iconId then
                p:setImage(p:child(chip, "icon"), item.iconId)
            end
            p:setText(p:child(chip, "stack"), item.counter ~= nil and tostring(item.counter) or "")
        end
    end

    for slotId in pairs(self._relicEntries) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._relicEntries[slotId] = nil
        end
    end

    local sel = relics.selected
    if sel then
        if sel.iconId then
            p:setImage(p:child(overlay, "detailIcon"), sel.iconId)
        end
        p:setText(p:child(overlay, "detailName"), sel.name or "")
        p:setText(p:child(overlay, "detailRarity"), sel.rarityLabel or "")
        p:setText(p:child(overlay, "detailDesc"), sel.description or "")
    else
        p:setText(p:child(overlay, "detailName"), "暂无遗物")
        p:setText(p:child(overlay, "detailRarity"), "")
        p:setText(p:child(overlay, "detailDesc"), "")
    end
end

-- Settings projected inside existing OverlayPause (zero extra controls, zero retention).
function ViewNode:_projectSettingsInPause(settings)
    if not settings or not settings.visible then
        return
    end
    local overlay = self.resourceMgr:get("OverlayPause")
    if not overlay then
        return
    end
    local p = self.projector
    local muteTag = settings.muted and "（已静音）" or ""
    p:setText(p:child(overlay, "title"), "系统设置 · 画质 " .. tostring(settings.qualityTier) .. muteTag)
    local btnBgmLbl = p:child(overlay, "btnBgm/label")
    local btnSfxLbl = p:child(overlay, "btnSfx/label")
    if btnBgmLbl then
        p:setText(btnBgmLbl, "音乐：" .. tostring(settings.bgmPercent) .. "%")
    end
    if btnSfxLbl then
        p:setText(btnSfxLbl, "音效：" .. tostring(settings.sfxPercent) .. "%")
    end
    local btnAudioLbl = p:child(overlay, "btnAudio/label")
    if btnAudioLbl then
        p:setText(btnAudioLbl, "音乐 " .. tostring(settings.bgmPercent) .. "% / 音效 " .. tostring(settings.sfxPercent) .. "%")
    end
    for _, tier in ipairs({ "A", "B", "C" }) do
        local plate = p:child(overlay, "btnTier" .. tier .. "/plate")
        if plate then
            p:setImageColor(plate, settings.qualityTier == tier and COLOR_SELECTED or COLOR_NORMAL)
        end
    end
end

function ViewNode:render(vm, dirtyMask)
    if not vm then
        return
    end
    if vm.hud and vm.hud.characterId then
        self._activeCharId = vm.hud.characterId
    end
    local mask = dirtyMask or DIRTY.ALL
    if vm.room and vm.room.active then
        if bitHas(mask, DIRTY.NODE) or bitHas(mask, DIRTY.HUD) or bitHas(mask, DIRTY.POTIONS) or bitHas(mask, DIRTY.ACHIEVEMENTS) then
            self:_projectRoomPage(vm)
        end
    end
    if bitHas(mask, DIRTY.OVERLAY) or bitHas(mask, DIRTY.DECK) then
        self:projectDeck(vm.deck)
    end
    if bitHas(mask, DIRTY.OVERLAY) or bitHas(mask, DIRTY.RELICS) then
        self:projectRelics(vm.relics)
    end
    if bitHas(mask, DIRTY.OVERLAY) or bitHas(mask, DIRTY.SETTINGS) then
        self:_projectSettingsInPause(vm.settings)
    end
end

return ViewNode
