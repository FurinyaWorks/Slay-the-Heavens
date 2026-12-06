-- Act 1-3 Map UI View for Project Reborn.
-- Dirty-checked projector for PageMap using pooled MapNode & MapEdge templates
-- batched in ArtGroup60 containers (<= 50 direct children per container, respecting
-- Miliastra's <= 60 direct-children rule) via ResourceMgr.
-- All map slots are scoped to pageId = "PageMap" and cleanly destroyed on page exit.
-- NEVER mutates domain state directly; submits user input only via dispatchFn.
-- Zero lazy require() calls.

local Session = require("app.session")

local DIRTY = Session.DIRTY
local bitHas = Session.bitHas

local ViewMap = {}
ViewMap.__index = ViewMap

local BATCH_SIZE = 50

local COLOR_EDGE_TAKEN = { r = 1.0, g = 0.85, b = 0.54, a = 0.95 }
local COLOR_EDGE_AVAIL = { r = 0.93, g = 0.90, b = 0.85, a = 0.85 }
local COLOR_EDGE_LOCKED = { r = 0.47, g = 0.44, b = 0.48, a = 0.55 }

local COLOR_NODE_CURRENT = { r = 1.0, g = 0.98, b = 0.93, a = 1.0 }
local COLOR_NODE_REACHABLE = { r = 0.93, g = 0.90, b = 0.85, a = 1.0 }
local COLOR_NODE_VISITED = { r = 0.56, g = 0.45, b = 0.28, a = 0.9 }
local COLOR_NODE_LOCKED = { r = 0.29, g = 0.31, b = 0.39, a = 0.85 }

local COLOR_WHITE = { r = 1, g = 1, b = 1, a = 1 }
local COLOR_EMPTY_POTION = { r = 0.66, g = 0.65, b = 0.58, a = 0.45 }

function ViewMap.new(stageRoot, projector, resourceMgr, dispatchFn)
    assert(stageRoot ~= nil, "ViewMap.new requires stageRoot")
    assert(type(projector) == "table", "ViewMap.new requires projector")
    assert(type(resourceMgr) == "table", "ViewMap.new requires resourceMgr")
    assert(type(dispatchFn) == "function", "ViewMap.new requires dispatchFn")
    return setmetatable({
        stageRoot = stageRoot,
        projector = projector,
        resourceMgr = resourceMgr,
        dispatch = dispatchFn,
        _bound = setmetatable({}, { __mode = "k" }),
        _nodeEntries = {},
        _edgeIds = {},
        _batchIds = {},
        _canAdvanceAct = false,
    }, ViewMap)
end

function ViewMap:_bindClick(ctrl, handler)
    if not ctrl or self._bound[ctrl] then
        return
    end
    local api = self.projector.nativeApi
    if api and type(api.addCursorListener) == "function" then
        api.addCursorListener(ctrl, "click", handler)
        self._bound[ctrl] = true
    end
end

function ViewMap:mountMapPage(vm)
    local rm = self.resourceMgr
    local p = self.projector
    local page = assert(rm:mount({
        id = "PageMap",
        scope = "page",
        pageId = "PageMap",
        confirmDestroy = true,
        templateId = "PageMap",
        parent = self.stageRoot,
    }))

    self._nodeEntries = {}
    self._edgeIds = {}
    self._batchIds = {}
    self._canAdvanceAct = vm and vm.canAdvanceAct == true or false
    self._previewReturn = vm and vm.previewReturn == true or false

    self:_bindClick(p:child(page, "topBar/btnDeck/hit"), function() self.dispatch("openDeck", {}) end)
    self:_bindClick(p:child(page, "topBar/btnRelics/hit"), function() self.dispatch("openRelics", {}) end)
    self:_bindClick(p:child(page, "topBar/btnPause/hit"), function() self.dispatch("togglePause", {}) end)
    self:_bindClick(p:child(page, "btnScrollUp/hit"), function() self.dispatch("scrollMap", { delta = 120 }) end)
    self:_bindClick(p:child(page, "btnScrollDown/hit"), function() self.dispatch("scrollMap", { delta = -120 }) end)
    self:_bindClick(p:child(page, "btnReturn/hit"), function()
        if self._previewReturn then
            self.dispatch("closeMap", {})
        elseif self._canAdvanceAct then
            self.dispatch("advanceAct", {})
        else
            self.dispatch("scrollMap", { value = 0 })
        end
    end)

    return page
end

function ViewMap:_ensureBatch(layerCtrl, prefix, batchIdx, keepBatches)
    local batchId = prefix .. "_batch_" .. tostring(batchIdx)
    keepBatches[batchId] = true
    local rm = self.resourceMgr
    local ctrl = rm:get(batchId)
    if not ctrl then
        ctrl = assert(rm:mount({
            id = batchId,
            scope = "page",
            pageId = "PageMap",
            group = prefix .. "_batches",
            confirmDestroy = true,
            templateId = "ArtGroup60",
            parent = layerCtrl,
        }))
        self._batchIds[batchId] = true
        self.projector:setVisible(ctrl, true)
    end
    return ctrl
end

function ViewMap:_projectHud(page, vm)
    local p = self.projector
    local hud = vm.hud
    if not hud then
        return
    end
    local hpStr = tostring(hud.hp) .. "/" .. tostring(hud.maxHp)
    p:setText(p:child(page, "topBar/heroName"), hud.heroName)
    p:setText(p:child(page, "topBar/hpText"), hpStr)
    p:setText(p:child(page, "topBar/goldText"), tostring(hud.gold))
    local floorLabel = tostring(vm.actTitle or ("第 " .. tostring(hud.act) .. " 幕"))
        .. " · " .. tostring(hud.floor) .. " 层"
    if (hud.ascension or 0) > 0 then
        floorLabel = floorLabel .. " · A" .. tostring(hud.ascension)
    end
    if hud.activeToast then
        floorLabel = "成就解锁：" .. tostring(hud.activeToast.name)
    end
    p:setText(p:child(page, "topBar/floorText"), floorLabel)
    p:setText(p:child(page, "topBar/btnRelics/label"), "遗物 " .. tostring(hud.relicCount or 0))
    p:setText(p:child(page, "topBar/btnDeck/label"), "牌组 " .. tostring(hud.deckCount or 0))

    p:setInteractable(p:child(page, "topBar/btnDeck/hit"), vm.controls.canOpenDeck)
    p:setInteractable(p:child(page, "topBar/btnRelics/hit"), vm.controls.canOpenRelics)
    p:setInteractable(p:child(page, "topBar/btnPause/hit"), vm.controls.canPause)

    for i = 1, 3 do
        local potion = hud.potions and hud.potions[i]
        local icon = p:child(page, "topBar/potionSlot" .. tostring(i) .. "/icon")
        if icon and potion then
            p:setImageColor(icon, potion.empty and COLOR_EMPTY_POTION or COLOR_WHITE)
        end
    end
end

function ViewMap:_projectEdges(page, vm, keepBatches)
    local rm = self.resourceMgr
    local p = self.projector
    local edgeLayer = p:child(page, "mapViewport/edgeLayer") or page
    local edges = vm.edges or {}
    local keep = {}

    for i = 1, #edges do
        local e = edges[i]
        local slotId = "MapEdge_" .. tostring(i)
        keep[slotId] = true

        local batchIdx = math.floor((i - 1) / BATCH_SIZE) + 1
        local parentCtrl = self:_ensureBatch(edgeLayer, "MapEdge", batchIdx, keepBatches)

        local ctrl = rm:get(slotId)
        if not ctrl then
            ctrl = assert(rm:mount({
                id = slotId,
                scope = "page",
                pageId = "PageMap",
                group = "map_edges",
                confirmDestroy = true,
                templateId = "MapEdge",
                parent = parentCtrl,
            }))
            self._edgeIds[slotId] = true
        end

        local col = COLOR_EDGE_LOCKED
        if e.state == "taken" then
            col = COLOR_EDGE_TAKEN
        elseif e.state == "available" then
            col = COLOR_EDGE_AVAIL
        end

        p:setVisible(ctrl, e.inView ~= false)
        p:setPos(ctrl, e.midX, e.midY)
        p:setSize(ctrl, math.max(4, e.length), 3)
        p:setRotZ(ctrl, e.angleDeg)
        p:setImageColor(ctrl, col)
    end

    for slotId in pairs(self._edgeIds) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._edgeIds[slotId] = nil
        end
    end
end

function ViewMap:_projectNodes(page, vm, keepBatches)
    local rm = self.resourceMgr
    local p = self.projector
    local nodeLayer = p:child(page, "mapViewport/nodeLayer") or page
    local nodes = vm.nodes or {}
    local keep = {}

    for i = 1, #nodes do
        local n = nodes[i]
        local slotId = "MapNode_" .. tostring(i)
        keep[slotId] = true

        local batchIdx = math.floor((i - 1) / BATCH_SIZE) + 1
        local parentCtrl = self:_ensureBatch(nodeLayer, "MapNode", batchIdx, keepBatches)

        local ctrl = rm:get(slotId)
        local entry = self._nodeEntries[slotId]
        if not ctrl then
            ctrl = assert(rm:mount({
                id = slotId,
                scope = "page",
                pageId = "PageMap",
                group = "map_nodes",
                confirmDestroy = true,
                templateId = "MapNode",
                parent = parentCtrl,
            }))
            entry = { nodeId = n.id }
            self._nodeEntries[slotId] = entry
            local hit = p:child(ctrl, "hit") or ctrl
            self:_bindClick(hit, function()
                if entry.nodeId then
                    self.dispatch("chooseMapNode", { nodeId = entry.nodeId })
                end
            end)
        elseif entry then
            entry.nodeId = n.id
        end

        local plateCol = COLOR_NODE_LOCKED
        if n.state == "current" then
            plateCol = COLOR_NODE_CURRENT
        elseif n.state == "reachable" then
            plateCol = COLOR_NODE_REACHABLE
        elseif n.state == "visited" then
            plateCol = COLOR_NODE_VISITED
        end

        p:setVisible(ctrl, n.inView ~= false)
        p:setPos(ctrl, n.x, n.y)
        p:setImageColor(p:child(ctrl, "plate"), plateCol)
        if n.iconId then
            p:setImage(p:child(ctrl, "icon"), n.iconId)
        end
        local showRing = (n.state == "reachable" or n.state == "current")
        p:setVisible(p:child(ctrl, "ring"), showRing)
        local badge = p:child(ctrl, "badge")
        if badge then
            local showBadge = (n.type == "boss" or n.state == "current")
            p:setVisible(badge, showBadge)
            if showBadge then
                p:setText(badge, n.type == "boss" and (vm.boss and vm.boss.name or "首领") or "当前")
            end
        end
        p:setInteractable(p:child(ctrl, "hit") or ctrl, n.clickable == true)
    end

    for slotId in pairs(self._nodeEntries) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._nodeEntries[slotId] = nil
        end
    end
end

function ViewMap:_retireUnusedBatches(keepBatches)
    local rm = self.resourceMgr
    for batchId in pairs(self._batchIds) do
        if not keepBatches[batchId] then
            rm:retire(batchId)
            self._batchIds[batchId] = nil
        end
    end
end

function ViewMap:_projectControls(page, vm)
    local p = self.projector
    self._canAdvanceAct = vm.canAdvanceAct == true
    self._previewReturn = vm.previewReturn == true
    p:setText(p:child(page, "legendPanel/title"), vm.actTitle or "地图图例")
    p:setInteractable(p:child(page, "btnScrollUp/hit"), vm.controls.canScrollUp)
    p:setInteractable(p:child(page, "btnScrollDown/hit"), vm.controls.canScrollDown)
    local btnRet = p:child(page, "btnReturn")
    if btnRet then
        local showBtn = vm.previewReturn or vm.canAdvanceAct or (vm.scrollOffset or 0) > 0
        p:setVisible(btnRet, showBtn)
        local label = vm.previewReturn and (vm.returnToBattle and "返回战斗" or "返回当前")
            or (vm.canAdvanceAct and "进入下一幕" or "回到起点")
        p:setText(p:child(btnRet, "label"), label)
        p:setInteractable(p:child(btnRet, "hit"), showBtn)
    end
end

function ViewMap:render(vm, dirtyMask)
    if not vm or not vm.active then
        return
    end
    local page = self.resourceMgr:get("PageMap")
    if not page then
        return
    end
    local mask = dirtyMask or DIRTY.ALL
    if bitHas(mask, DIRTY.HUD) or bitHas(mask, DIRTY.POTIONS) or bitHas(mask, DIRTY.ACHIEVEMENTS) or bitHas(mask, DIRTY.MAP) then
        self:_projectHud(page, vm)
    end
    if bitHas(mask, DIRTY.MAP) then
        local keepBatches = {}
        self:_projectEdges(page, vm, keepBatches)
        self:_projectNodes(page, vm, keepBatches)
        self:_retireUnusedBatches(keepBatches)
        self:_projectControls(page, vm)
    end
end

return ViewMap
