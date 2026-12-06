-- Single Unified Lifecycle & Resource Manager for Project Reborn.
-- Replaces all legacy fragmented owners with one declarative slot owner.
-- Guarantees:
--   1. Single-Active-Page: retire(pageA) -> confirmDestroy (0.25s retry; blocks mount
--      until owned(pageA) == 0) -> mount(pageB) -> reveal().
--   2. Ineffa Selection Foreground Unload: char_select scope reaches owned == 0
--      BEFORE battle portrait/cards mount.
--   3. REAL compiled content/data_art.lua 2D primitive instantiation via ArtGroup60 +
--      ArtPrimitive{Rect,Circle,Triangle} strictly respecting Miliastra's <= 60 direct
--      children rule (ZERO faked/shrunk primitive counts).
--   4. Atomic 3-Tier Quality Switching (A/B/C) with strict error surfacing & rollback.
--   5. Zero Pause/Deck Retention overlays + Dynamic Active-Only VFX (0 at rest).
-- Strictly adheres to ui -> content DAG (zero platform/ imports, zero lazy require).

local CardFlight = require("ui.card_flight")
local DataArt = require("content.data_art")

local ResourceMgr = {}
ResourceMgr.__index = ResourceMgr

ResourceMgr.SCOPES = {
    global = true,
    page = true,
    char_select = true,
    battle = true,
    overlay = true,
    vfx = true,
}

ResourceMgr.QUALITY_TIERS = {
    A = true,
    B = true,
    C = true,
}

ResourceMgr.RETRY_INTERVAL = 0.25
ResourceMgr.MAX_BATCH_CHILDREN = 60
ResourceMgr.MAX_DESTROY_RETRIES = 40

local SHAPE_TEMPLATES = {
    [1] = "ArtPrimitiveRect",
    [2] = "ArtPrimitiveCircle",
    [3] = "ArtPrimitiveTriangle",
    [4] = "ArtSceneHalfTriangle",
}

local function isControlAlive(ctrl)
    local t = type(ctrl)
    if t ~= "table" and t ~= "userdata" then
        return false
    end
    local ok, alive = pcall(function()
        return ctrl.alive
    end)
    if not ok then
        return true
    end
    return alive ~= false
end

local function sortedSlotIds(slots)
    local ids = {}
    for id in pairs(slots) do
        ids[#ids + 1] = id
    end
    table.sort(ids)
    return ids
end

local function resolveArtAsset(artKey)
    if not DataArt or type(artKey) ~= "string" then
        return nil
    end
    if artKey == "title_bg" then
        return DataArt.titleArt and DataArt.titleArt.background
    elseif artKey == "title_logo" then
        return DataArt.titleArt and DataArt.titleArt.logo
    elseif artKey == "lumine_selection" then
        return DataArt.lumine and DataArt.lumine.selection
    elseif artKey == "lumine_battle" then
        return DataArt.lumine and DataArt.lumine.battle133
    elseif artKey == "lumine_slot" then
        return DataArt.lumine and DataArt.lumine.slot
-- @FEATURE_START:ineffaCharacter
    elseif artKey == "ineffa_battle" then
        return DataArt.ineffa and DataArt.ineffa.battle133
    elseif artKey == "ineffa_selection" then
        return DataArt.ineffa and DataArt.ineffa.selection
    elseif artKey == "ineffa_slot" then
        return DataArt.ineffa and DataArt.ineffa.slot
-- @FEATURE_END:ineffaCharacter
    elseif artKey == "chapter_scene" or artKey:sub(1, 14) == "chapter_scene:" then
        local scene = DataArt.chapterBattleScene
        if not scene then
            return nil
        end
        local actNum = tonumber(artKey:sub(15)) or 1
        local actRows = artKey == "chapter_scene:collector" and scene.collector
            or artKey == "chapter_scene:hexaghost" and scene.hexaghost
            or scene.acts and (scene.acts[actNum] or scene.acts[1])
        if not actRows then
            return nil
        end
        return {
            count = #actRows,
            rows = actRows,
            isScene = true,
        }
    elseif artKey:sub(1, 14) == "card_fallback:" then
        return DataArt.cardFallback and DataArt.cardFallback[artKey:sub(15)]
    elseif artKey:sub(1, 8) == "monster:" then
        local enemyId = artKey:sub(9)
        return DataArt.monsters and DataArt.monsters[enemyId]
    elseif artKey:sub(1, 14) == "card_traveler:" then
        local cardId = artKey:sub(15)
        return DataArt.cardIcons and DataArt.cardIcons.traveler and DataArt.cardIcons.traveler.cards
            and DataArt.cardIcons.traveler.cards[cardId]
-- @FEATURE_START:ineffaCharacter
    elseif artKey:sub(1, 12) == "card_defect:" then
        local cardId = artKey:sub(13)
        return DataArt.cardIcons and DataArt.cardIcons.defect and DataArt.cardIcons.defect.cards
            and DataArt.cardIcons.defect.cards[cardId]
-- @FEATURE_END:ineffaCharacter
    end
    return nil
end

ResourceMgr.resolveArtAsset = resolveArtAsset

function ResourceMgr.new(nativeApi, projector)
    assert(type(nativeApi) == "table", "ResourceMgr.new requires nativeApi")
    local self = setmetatable({
        nativeApi = nativeApi,
        projector = projector,
        _slots = {},
        _retiring = {},
        _retiringCount = 0,
        _vfxCount = 0,
        _activePageId = nil,
        _activeQualityTier = "A",
        _qualityCardSpecs = {},
        _pendingTransition = nil,
        _pendingQualitySwitch = nil,
        _retryCount = 0,
        _lastError = nil,
        _destroyErrors = {},
        _orphanSeq = 0,
    }, ResourceMgr)
    self.cardFlight = CardFlight.new(self, projector)
    return self
end

function ResourceMgr:get(id)
    local slot = self._slots[id]
    if not slot or slot.state ~= "live" then
        return nil
    end
    if not isControlAlive(slot.control) then
        return nil
    end
    return slot.control
end

function ResourceMgr:getSlot(id)
    return self._slots[id]
end

-- Transfer both records atomically. Physical parentage preserves the original CP1 subtree.
function ResourceMgr:transferCard(entry, group)
    local face, art = self._slots[entry.id], self._slots[entry.artId]
    if not face or face.state ~= "live" or face.group ~= "battle_cards"
        or (entry.artKey and (not art or art.state ~= "live" or art.group ~= "battle_cards"))
        or self:owned(group) ~= 0 then return nil end
    local function move(slot, suffix)
        self._slots[slot.id] = nil
        slot.id, slot.group = group .. suffix, group
        self._slots[slot.id] = slot
    end
    local foot = self._slots[entry.id .. "_foot"]
    if foot and foot.state ~= "live" then return nil end
    local upg = self._slots[entry.id .. "_upg"]
    if upg and upg.state ~= "live" then return nil end
    local veil = self._slots[entry.id .. "_veil"]
    if veil and veil.state ~= "live" then return nil end
    move(face, "_face")
    if foot then move(foot, "_foot") end
    if art then move(art, "_art") end
    if upg then move(upg, "_upg") end
    if veil then
        self.projector:setVisible(veil.control, false)
        move(veil, "_veil")
    end
    return face.control
end

function ResourceMgr:activePage()
    return self._activePageId
end

function ResourceMgr:activeQualityTier()
    return self._activeQualityTier
end

function ResourceMgr:retryCount()
    return self._retryCount
end

function ResourceMgr:lastError()
    return self._lastError
end

function ResourceMgr:destroyErrors()
    return self._destroyErrors
end

function ResourceMgr:qualitySwitchPending()
    return self._pendingQualitySwitch ~= nil
end

function ResourceMgr:setQualityCardSpecs(specs)
    self._qualityCardSpecs = specs or {}
end

-- Counts live OR retiring slots matching a scope name, pageId, group, or exact slot id.
function ResourceMgr:owned(scopeOrKey)
    local count = 0
    for id, slot in pairs(self._slots) do
        if slot.state == "live" or slot.state == "retiring" then
            if scopeOrKey == nil
                or slot.scope == scopeOrKey
                or slot.pageId == scopeOrKey
                or slot.group == scopeOrKey
                or id == scopeOrKey
            then
                count = count + 1
            end
        end
    end
    return count
end

function ResourceMgr:totalOwned()
    return self:owned(nil)
end

function ResourceMgr:hasPendingTransition()
    return self._pendingTransition ~= nil or self._pendingQualitySwitch ~= nil
end

function ResourceMgr:hasPendingWork()
    return self.cardFlight:active() or self._retiringCount > 0
        or self._vfxCount > 0
        or self._pendingTransition ~= nil
        or self._pendingQualitySwitch ~= nil
end

-- Declaratively mounts a UI template slot.
function ResourceMgr:mount(spec)
    assert(type(spec) == "table", "ResourceMgr:mount requires spec table")
    assert(type(spec.id) == "string" and #spec.id > 0, "slot.id must be a non-empty string")
    local scope = spec.scope or "page"
    assert(ResourceMgr.SCOPES[scope], "invalid slot scope: " .. tostring(scope))
    assert(spec.templateId ~= nil, "slot.templateId is required for " .. spec.id)
    assert(spec.parent ~= nil, "slot.parent is required for " .. spec.id)

    local existing = self._slots[spec.id]
    if existing then
        if existing.state == "live"
            and existing.templateId == spec.templateId
            and existing.parent == spec.parent
            and isControlAlive(existing.control)
        then
            existing.meta = spec.meta or existing.meta
            return existing.control, nil
        end
        local retired = self:retire(spec.id)
        if not retired then
            return nil, "slot_retiring_pending:" .. spec.id
        end
    end

    -- Never swallow allocation errors: surface them directly to caller/rollback handler.
    local ok, ctrlOrErr = pcall(self.nativeApi.instantiate, spec.templateId, spec.parent)
    if not ok then
        return nil, tostring(ctrlOrErr)
    end
    if not ctrlOrErr then
        return nil, "instantiate_returned_nil:" .. spec.id
    end

    local slot = {
        id = spec.id,
        scope = scope,
        pageId = spec.pageId,
        group = spec.group,
        confirmDestroy = spec.confirmDestroy ~= false,
        templateId = spec.templateId,
        artKey = spec.artKey,
        parent = spec.parent,
        control = ctrlOrErr,
        state = "live",
        retryElapsed = 0,
        duration = spec.duration,
        elapsed = 0,
        meta = spec.meta or {},
    }
    self._slots[spec.id] = slot
    if scope == "vfx" then
        self._vfxCount = self._vfxCount + 1
    end
    return ctrlOrErr, nil
end

-- Instantiates a REAL compiled 2D art asset from content/data_art.lua using
-- ArtGroup60 batching (<= 60 direct children per container) and ArtPrimitive{Rect,Circle,Triangle}.
local function emitArtRow(api, proj, container, row)
    local ok, prim = pcall(api.instantiate, SHAPE_TEMPLATES[row[1]] or "ArtPrimitiveRect", container)
    if not ok or not prim then return nil, tostring(prim or "art_primitive_failed") end
    if row[12] and row[12] ~= 0 then
        if proj then proj:setImage(prim, row[12]) else api.setImage(prim, row[12]) end
    end
    local sx, sy = row[15] or 1, row[11] or 1
    if sx ~= 1 or sy ~= 1 then
        if proj then proj:setScale(prim, sx, sy, 1) else api.setLocalScale(prim, sx, sy, 1) end
    end
    local rx, ry, rz = row[13] or 0, row[14] or 0, row[6] or 0
    if rx ~= 0 or ry ~= 0 or rz ~= 0 then
        if proj then proj:setRotation(prim, rx, ry, rz) else api.setLocalRotation(prim, rx, ry, rz) end
    end
    if proj then
        proj:setPos(prim, row[2] or 0, row[3] or 0)
        proj:setSize(prim, row[4] or 1, row[5] or 1)
        proj:setImageColor(prim, (row[7] or 255) / 255, (row[8] or 255) / 255, (row[9] or 255) / 255, (row[10] or 255) / 255)
        proj:setVisible(prim, true)
    else
        api.setAnchoredPosition(prim, row[2] or 0, row[3] or 0)
        api.setSizeDelta(prim, row[4] or 1, row[5] or 1)
        prim.imageColor = api.color((row[7] or 255) / 255, (row[8] or 255) / 255, (row[9] or 255) / 255, (row[10] or 255) / 255)
        api.setVisible(prim, true)
    end
    return prim
end

-- Retain the projected center and both oriented half-extent vectors, including
-- the native Z-X-Y projection and the original bottom-pivot half triangles.
local function projectedFacet(row)
    local rz, rx, ry = math.rad(row[6]), math.rad(row[13] or 0), math.rad(row[14] or 0)
    local cz, sz, cx, sx, cy, sy = math.cos(rz), math.sin(rz), math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry)
    local a, b = (cy * cz + sy * sx * sz) * (row[15] or 1), cx * sz * (row[15] or 1)
    local c, d = (-cy * sz + sy * sx * cz) * (row[11] or 1), cx * cz * (row[11] or 1)
    local w, h = row[4] / 2, row[5] / 2
    local x, y = row[2], row[3]
    if row[1] == 4 then x, y = x + a * w / 2 + c * h, y + b * w / 2 + d * h; w = w / 2 end
    return { x = x, y = y + 37.5, ax = a*w, ay = b*w, bx = c*h, by = d*h }
end

local function occluded(facet, cover)
    if type(cover) ~= "table" then return cover == -math.huge end
    local c, s = cover.c, cover.s
    local x = cover.x + c * facet.x - s * facet.y
    local y = cover.y + s * facet.x + c * facet.y
    local w = math.abs(c * facet.ax - s * facet.ay) + math.abs(c * facet.bx - s * facet.by)
    local h = math.abs(s * facet.ax + c * facet.ay) + math.abs(s * facet.bx + c * facet.by)
    return math.abs(x) + w < 69 and math.abs(y) + h < 99
end

local function sameCover(a, b)
    if a == b then return true end
    return type(a) == "table" and type(b) == "table"
        and a.x == b.x and a.y == b.y and a.c == b.c and a.s == b.s
end

local facetBoundsCache = setmetatable({}, { __mode = "k" })
local function facetBounds(rows)
    if not facetBoundsCache[rows] then
        local bounds = {}
        for i, row in ipairs(rows) do bounds[i] = projectedFacet(row) end
        facetBoundsCache[rows] = bounds
    end
    return facetBoundsCache[rows]
end

function ResourceMgr:setCardArtClip(id, cover)
    local slot = self._slots[id]
    if not slot or slot.state ~= "live" or not slot.pieces or sameCover(slot.clip, cover) then return true end
    local order, complete = false, true
    for i, row in ipairs(slot.rows) do
        local ctrl = slot.pieces[i]
        local pending = slot.pendingRows and slot.pendingRows[i]
        if pending and not self:getSlot(pending) then
            slot.pendingRows[i], slot.pieces[i], ctrl, pending = nil, nil, nil, nil
        end
        local hidden = occluded(slot.bounds[i], cover)
        if pending then complete = false
        elseif hidden and ctrl then
            local ok, result = pcall(self.nativeApi.destroy, ctrl)
            if ok and result ~= false and not isControlAlive(ctrl) then
                slot.pieces[i] = nil
            else
                slot.pendingRows = slot.pendingRows or {}
                slot.pendingRows[i] = self:_enqueueOrphanRetire(ctrl, "card_art_clip", not ok and tostring(result) or nil)
                complete = false
            end
        elseif not hidden and (not ctrl or not isControlAlive(ctrl)) then
            slot.pieces[i] = assert(emitArtRow(self.nativeApi, self.projector, slot.control, row))
            order = true
        end
    end
    if order then
        for i = 1, #slot.rows do
            local ctrl = slot.pieces[i]
            if ctrl and isControlAlive(ctrl) then self.nativeApi.setAsLastSibling(ctrl) end
        end
    end
    if not complete then self.clipRetry = true end
    slot.clip = complete and cover or nil
    return complete
end

function ResourceMgr:_instantiateArtTree(artKey, parent, cover)
    local asset = resolveArtAsset(artKey)
    if not asset then
        return nil, "art_asset_unavailable:" .. tostring(artKey)
    end
    local rows = asset.rows or {}
    local total = asset.count or #rows
    local api = self.nativeApi
    local proj = self.projector

    local okRoot, rootGroup = pcall(api.instantiate, "ArtGroup60", parent)
    if not okRoot or not rootGroup then
        return nil, tostring(rootGroup or ("art_root_failed:" .. tostring(artKey)))
    end

    local function failCleanup(err)
        local okDestroy, resOrErr = pcall(api.destroy, rootGroup)
        local destroyed = okDestroy and resOrErr ~= false and not isControlAlive(rootGroup)
        if not destroyed then
            local errMsg = (not okDestroy) and tostring(resOrErr) or "partial_art_destroy_deferred"
            self:_enqueueOrphanRetire(rootGroup, "art_orphan_" .. tostring(artKey), errMsg)
        end
        return nil, tostring(err)
    end

    local tracked = cover and total <= ResourceMgr.MAX_BATCH_CHILDREN
    local bounds, pieces = tracked and facetBounds(rows), tracked and {}
    local batchSize = ResourceMgr.MAX_BATCH_CHILDREN
    local needsBatches = total > batchSize
    local batchCount = needsBatches and math.ceil(total / batchSize) or 1
    local rowIdx = 1

    for _ = 1, batchCount do
        local container = rootGroup
        if needsBatches then
            local okBatch, batchCtrl = pcall(api.instantiate, "ArtGroup60", rootGroup)
            if not okBatch or not batchCtrl then
                return failCleanup(batchCtrl or "art_batch_failed")
            end
            container = batchCtrl
        end

        local limit = math.min(total, rowIdx + batchSize - 1)
        for i = rowIdx, limit do
            local row = rows[i]
            if row and row ~= false then
                if not bounds or not occluded(bounds[i], cover) then
                    local prim, err = emitArtRow(api, proj, container, row)
                    if not prim then return failCleanup(err) end
                    if pieces then pieces[i] = prim end
                end
            else
                -- Inactive chapter battle scene slot: instantiate exact slot budget control (hidden).
                local okPrim, prim = pcall(api.instantiate, "ArtPrimitiveRect", container)
                if not okPrim or not prim then
                    return failCleanup(prim or "art_scene_slot_failed")
                end
            end
        end
        rowIdx = limit + 1

        if needsBatches then
            if proj then
                proj:setVisible(container, true)
            else
                api.setVisible(container, true)
            end
        end
    end

    if proj then
        proj:setVisible(rootGroup, true)
    else
        api.setVisible(rootGroup, true)
    end

    return rootGroup, total, pieces, bounds, rows
end

function ResourceMgr:mountArt(spec)
    assert(type(spec) == "table", "ResourceMgr:mountArt requires spec table")
    assert(type(spec.id) == "string" and #spec.id > 0, "art slot.id must be a non-empty string")
    local scope = spec.scope or "page"
    assert(ResourceMgr.SCOPES[scope], "invalid slot scope: " .. tostring(scope))
    assert(type(spec.artKey) == "string" and #spec.artKey > 0, "artKey required for " .. spec.id)
    assert(spec.parent ~= nil, "parent required for " .. spec.id)

    local existing = self._slots[spec.id]
    if existing then
        if existing.state == "live"
            and existing.artKey == spec.artKey
            and existing.parent == spec.parent
            and isControlAlive(existing.control)
        then
            return existing.control, nil
        end
        local retired = self:retire(spec.id)
        if not retired then
            return nil, "slot_retiring_pending:" .. spec.id
        end
    end

    local rootGroup, countOrErr, pieces, bounds, rows = self:_instantiateArtTree(spec.artKey, spec.parent, spec.clip)
    if not rootGroup then
        return nil, tostring(countOrErr)
    end

    local slot = {
        id = spec.id,
        scope = scope,
        pageId = spec.pageId,
        group = spec.group,
        confirmDestroy = spec.confirmDestroy ~= false,
        templateId = "ArtGroup60",
        artKey = spec.artKey,
        primitiveCount = countOrErr,
        pieces = pieces, bounds = bounds, rows = pieces and rows, clip = spec.clip,
        parent = spec.parent,
        control = rootGroup,
        state = "live",
        retryElapsed = 0,
        duration = nil,
        elapsed = 0,
        meta = spec.meta or {},
    }
    self._slots[spec.id] = slot
    return rootGroup, nil
end

function ResourceMgr:_enqueueOrphanRetire(ctrl, label, initialErr)
    if not ctrl or not isControlAlive(ctrl) then
        return
    end
    self._orphanSeq = self._orphanSeq + 1
    local id = "__orphan_" .. tostring(self._orphanSeq) .. "_" .. tostring(label or "ctrl")
    local slot = {
        id = id,
        scope = "page",
        pageId = nil,
        group = "__orphans",
        confirmDestroy = true,
        templateId = "ArtGroup60",
        parent = nil,
        control = ctrl,
        state = "retiring",
        retryElapsed = 0,
        retryAttempts = 0,
        lastDestroyError = initialErr,
        duration = nil,
        elapsed = 0,
        meta = { orphan = true },
    }
    self._slots[id] = slot
    self._retiring[id] = slot
    self._retiringCount = self._retiringCount + 1
    if initialErr then
        self._lastError = initialErr
        self._destroyErrors[#self._destroyErrors + 1] = {
            id = id,
            error = initialErr,
            attempt = 0,
        }
    end
    return id
end

function ResourceMgr:_attemptDestroySlot(slot)
    local ctrl = slot.control
    if not ctrl or not isControlAlive(ctrl) then
        return true, nil
    end
    local ok, resOrErr = pcall(self.nativeApi.destroy, ctrl)
    if not ok then
        local errMsg = tostring(resOrErr)
        slot.lastDestroyError = errMsg
        self._lastError = errMsg
        self._destroyErrors[#self._destroyErrors + 1] = {
            id = slot.id,
            error = errMsg,
            attempt = (slot.retryAttempts or 0) + 1,
        }
        return false, errMsg
    end
    if resOrErr == false then
        return false, "destroy_deferred"
    end
    if slot.confirmDestroy then
        if not isControlAlive(ctrl) then
            return true, nil
        end
        return false, "destroy_unconfirmed"
    end
    return true, nil
end

function ResourceMgr:_finalizeDestroyedSlot(slot)
    if self.projector and slot.control then
        self.projector:invalidateRoot(slot.control)
    end
    if slot.scope == "vfx" and self._vfxCount > 0 then
        self._vfxCount = self._vfxCount - 1
    end
    if self._retiring[slot.id] then
        self._retiring[slot.id] = nil
        self._retiringCount = math.max(0, self._retiringCount - 1)
    end
    slot.state = "destroyed"
    slot.control = nil
    self._slots[slot.id] = nil
end

function ResourceMgr:retire(id)
    local slot = self._slots[id]
    if not slot then
        return true
    end
    if slot.state == "destroyed" then
        self._slots[id] = nil
        return true
    end
    if slot.state == "retiring" then
        return false
    end

    if self:_attemptDestroySlot(slot) then
        self:_finalizeDestroyedSlot(slot)
        return true
    end

    slot.state = "retiring"
    slot.retryElapsed = 0
    if not self._retiring[id] then
        self._retiring[id] = slot
        self._retiringCount = self._retiringCount + 1
    end
    return false
end

function ResourceMgr:retireScope(scope)
    assert(ResourceMgr.SCOPES[scope], "invalid scope: " .. tostring(scope))
    local allDone = true
    local ids = sortedSlotIds(self._slots)
    for i = 1, #ids do
        local slot = self._slots[ids[i]]
        if slot and slot.scope == scope then
            if not self:retire(slot.id) then
                allDone = false
            end
        end
    end
    return allDone
end

function ResourceMgr:retireGroup(group)
    local allDone = true
    local ids = sortedSlotIds(self._slots)
    for i = 1, #ids do
        local slot = self._slots[ids[i]]
        if slot and slot.group == group then
            if not self:retire(slot.id) then
                allDone = false
            end
        end
    end
    return allDone
end

function ResourceMgr:retirePage(pageId)
    if not pageId then
        return true
    end
    local allDone = true
    local ids = sortedSlotIds(self._slots)
    for i = 1, #ids do
        local slot = self._slots[ids[i]]
        if slot and (slot.pageId == pageId or slot.id == pageId) then
            if not self:retire(slot.id) then
                allDone = false
            end
        end
    end
    if pageId == "PageCharSelect" then
        if not self:retireScope("char_select") then
            allDone = false
        end
    elseif pageId == "PageBattle" then
        self._pendingQualitySwitch = nil
        self._qualityCardSpecs = {}
        if not self:retireScope("battle") then
            allDone = false
        end
        if not self:retireScope("vfx") then
            allDone = false
        end
    end
    return allDone
end

function ResourceMgr:_canMountTargetPage(transition)
    if transition.departingPage and self:owned(transition.departingPage) > 0 then
        return false
    end
    if transition.targetPage == "PageBattle" then
        if self:owned("char_select") > 0 or self:owned("PageMenu") > 0 then
            return false
        end
    end
    if transition.departingPage == "PageCharSelect" and self:owned("char_select") > 0 then
        return false
    end
    if transition.departingPage == "PageBattle" and (self:owned("battle") > 0 or self:owned("vfx") > 0) then
        return false
    end
    return true
end

function ResourceMgr:_completePageTransition(transition)
    self._pendingTransition = nil
    self._activePageId = nil
    if type(transition.mountFn) == "function" then
        local ok, err = pcall(transition.mountFn, self)
        if not ok then
            self:retirePage(transition.targetPage)
            return false, tostring(err)
        end
    end
    if type(transition.revealFn) == "function" then
        local ok, err = pcall(transition.revealFn, self)
        if not ok then
            self:retirePage(transition.targetPage)
            return false, tostring(err)
        end
    end
    self._activePageId = transition.targetPage
    return true, nil
end

function ResourceMgr:transitionPage(targetPageId, mountFn, revealFn)
    assert(type(targetPageId) == "string" and #targetPageId > 0, "targetPageId required")
    if self._activePageId == targetPageId and not self._pendingTransition then
        return true, "already_active"
    end

    if self._pendingTransition and self._pendingTransition.targetPage == targetPageId then
        return true, "awaiting_confirm_destroy"
    end
    local departing = self._activePageId or (self._pendingTransition and self._pendingTransition.departingPage)
    if departing and departing ~= targetPageId then
        self:retirePage(departing)
    end
    if targetPageId == "PageBattle" then
        self:retireScope("char_select")
        self:retirePage("PageMenu")
    end

    local transition = {
        departingPage = departing,
        targetPage = targetPageId,
        mountFn = mountFn,
        revealFn = revealFn,
    }

    if self:_canMountTargetPage(transition) then
        return self:_completePageTransition(transition)
    end

    self._activePageId = nil
    self._pendingTransition = transition
    return true, "awaiting_confirm_destroy"
end

function ResourceMgr:openOverlay(overlayId, templateId, parent, meta)
    assert(type(overlayId) == "string" and #overlayId > 0, "overlayId required")
    assert(templateId ~= "PageMenu" and templateId ~= "TitleBackground" and templateId ~= "TitleLogo",
        "overlays must NEVER mount Title art")
    return self:mount({
        id = overlayId,
        scope = "overlay",
        group = overlayId,
        confirmDestroy = true,
        templateId = templateId,
        parent = parent,
        meta = meta,
    })
end

function ResourceMgr:closeOverlay(overlayId)
    assert(type(overlayId) == "string" and #overlayId > 0, "overlayId required")
    return self:retireGroup(overlayId)
end

-- A new strike can reopen the same jaws while the preceding receipt continues
-- to rise. Transfer that drawing alone, retaining real native identity and order.
function ResourceMgr:renewVfx(oldId, id, duration, meta)
    local slot = self._slots[oldId]
    if self._slots[id] or not slot or slot.scope ~= "vfx" or not self:get(oldId) then return nil end
    self._slots[oldId] = nil
    slot.id, slot.elapsed, slot.duration, slot.meta = id, 0, duration, meta
    self._slots[id] = slot
    return slot.control
end

function ResourceMgr:spawnVfx(id, templateId, parent, duration, meta)
    assert(type(id) == "string" and #id > 0, "vfx id required")
    return self:mount({
        id = id,
        scope = "vfx",
        group = "vfx",
        confirmDestroy = true,
        templateId = templateId,
        parent = parent,
        duration = duration or 0.25,
        meta = meta,
    })
end

function ResourceMgr:cardTemplate(tier, cardType)
    local suffix = ""
    if cardType == "power" then suffix = "Power"
    elseif cardType and cardType ~= "attack" then suffix = "Skill" end
    return "BattleCardTier" .. tier .. suffix
end

function ResourceMgr:_mountCardBatch(tier, cardSpecs)
    local mountedIds = {}
    local proj = self.projector
    for i = 1, #cardSpecs do
        local spec = cardSpecs[i]
        local slotId = spec.id
        local ctrl, err = self:mount({
            id = slotId,
            scope = "battle",
            pageId = "PageBattle",
            group = "battle_cards",
            confirmDestroy = true,
            templateId = self:cardTemplate(tier, spec.cardType),
            parent = spec.parent,
            meta = { tier = tier, cardUid = spec.cardUid, index = i },
        })
        if not ctrl then
            for j = #mountedIds, 1, -1 do
                self:retire(mountedIds[j])
            end
            return false, err or ("mount_card_failed:" .. tostring(slotId))
        end
        mountedIds[#mountedIds + 1] = slotId

        if spec.artKey then
            local artHost = (proj and proj:child(ctrl, "artHost")) or ctrl:GetChild("artHost") or ctrl
            local artSlotId = slotId .. "_art"
            local artCtrl, artErr = self:mountArt({
                id = artSlotId,
                scope = "battle",
                pageId = "PageBattle",
                group = "battle_cards",
                confirmDestroy = true,
                artKey = spec.artKey,
                parent = artHost,
                clip = spec.clip or math.huge,
            })
            if not artCtrl then
                for j = #mountedIds, 1, -1 do
                    self:retire(mountedIds[j])
                end
                return false, artErr or ("mount_card_art_failed:" .. tostring(artSlotId))
            end
            mountedIds[#mountedIds + 1] = artSlotId
        end
    end
    return true, mountedIds
end

-- Atomic 3-Tier Quality Switching (A/B/C) with strict error surfacing & rollback.
function ResourceMgr:switchQualityTier(newTier, cardSpecs)
    if not ResourceMgr.QUALITY_TIERS[newTier] then
        return false, "invalid_quality_tier:" .. tostring(newTier)
    end
    cardSpecs = cardSpecs or {}
    local prevTier = self._activeQualityTier
    local prevSpecs = (#self._qualityCardSpecs > 0) and self._qualityCardSpecs or cardSpecs

    local retired = self:retireGroup("battle_cards")
    if not retired or self:owned("battle_cards") > 0 then
        self._pendingQualitySwitch = {
            prevTier = prevTier,
            prevSpecs = prevSpecs,
            newTier = newTier,
            cardSpecs = cardSpecs,
        }
        return true, "awaiting_confirm_destroy"
    end

    local ok, err = self:_mountCardBatch(newTier, cardSpecs)
    if not ok then
        local rbOk, rbErr = self:_mountCardBatch(prevTier, prevSpecs)
        self._activeQualityTier = prevTier
        if not rbOk then
            local combined = "quality_switch_failed_and_rollback_failed:" .. tostring(err) .. ";rollback=" .. tostring(rbErr)
            self._lastError = combined
            return false, combined
        end
        local msg = "quality_switch_failed_rolled_back:" .. tostring(err)
        self._lastError = msg
        return false, msg
    end

    self._activeQualityTier = newTier
    self._qualityCardSpecs = cardSpecs
    return true, nil
end

function ResourceMgr:update(dt)
    if not self:hasPendingWork() then
        return false
    end
    local step = type(dt) == "number" and dt > 0 and dt or 0
    local changed = self.cardFlight:step(step)

    -- 1. Retry deferred confirmDestroy every 0.25s with bounded retry diagnostics.
    if self._retiringCount > 0 then
        local retiringIds = sortedSlotIds(self._retiring)
        for i = 1, #retiringIds do
            local slot = self._retiring[retiringIds[i]]
            if slot then
                slot.retryElapsed = slot.retryElapsed + step
                if slot.retryElapsed >= ResourceMgr.RETRY_INTERVAL then
                    slot.retryElapsed = slot.retryElapsed - ResourceMgr.RETRY_INTERVAL
                    self._retryCount = self._retryCount + 1
                    slot.retryAttempts = (slot.retryAttempts or 0) + 1
                    local destroyed, destroyErr = self:_attemptDestroySlot(slot)
                    if destroyed then
                        self:_finalizeDestroyedSlot(slot)
                        changed = true
                    elseif slot.retryAttempts >= ResourceMgr.MAX_DESTROY_RETRIES then
                        local errMsg = "destroy_retry_exhausted:" .. tostring(slot.id)
                            .. (destroyErr and (":" .. tostring(destroyErr)) or "")
                        slot.lastDestroyError = errMsg
                        self._lastError = errMsg
                        self._destroyErrors[#self._destroyErrors + 1] = {
                            id = slot.id,
                            error = errMsg,
                            attempt = slot.retryAttempts,
                        }
                        self._retiring[slot.id] = nil
                        self._retiringCount = math.max(0, self._retiringCount - 1)
                        slot.state = "destroy_failed"
                        changed = true
                    end
                end
            end
        end
    end

    -- 2. Advance blocked page transition once departing page reaches owned == 0.
    if self._pendingTransition and self:_canMountTargetPage(self._pendingTransition) then
        local transition = self._pendingTransition
        local ok, err = self:_completePageTransition(transition)
        changed = true
        if not ok then
            self._lastError = "page_transition_mount_failed:" .. tostring(err)
            error("page transition mount failed: " .. tostring(err), 0)
        end
    end

    -- 3. Advance blocked quality tier switch once old tier slots reach owned == 0.
    if self._pendingQualitySwitch and self:owned("battle_cards") == 0 then
        local sw = self._pendingQualitySwitch
        self._pendingQualitySwitch = nil
        local ok, err = self:_mountCardBatch(sw.newTier, sw.cardSpecs)
        if ok then
            self._activeQualityTier = sw.newTier
            self._qualityCardSpecs = sw.cardSpecs
        else
            local rbOk, rbErr = self:_mountCardBatch(sw.prevTier, sw.prevSpecs)
            self._activeQualityTier = sw.prevTier
            local msg = rbOk
                and ("deferred_quality_switch_failed_rolled_back:" .. tostring(err))
                or ("deferred_quality_switch_failed_and_rollback_failed:" .. tostring(err) .. ";rollback=" .. tostring(rbErr))
            self._lastError = msg
            error(msg, 0)
        end
        changed = true
    end

    -- 4. Update active VFX slots and destroy expired ones immediately (idle = 0).
    if self._vfxCount > 0 and step > 0 then
        local ids = sortedSlotIds(self._slots)
        for i = 1, #ids do
            local slot = self._slots[ids[i]]
            if slot and slot.scope == "vfx" and slot.state == "live" then
                slot.elapsed = slot.elapsed + step
                if slot.duration and slot.elapsed >= slot.duration then
                    self:retire(slot.id)
                    changed = true
                end
            end
        end
    end

    return changed
end

function ResourceMgr:releaseAll()
    self.cardFlight:clear()
    self._pendingTransition = nil
    self._pendingQualitySwitch = nil
    self._activePageId = nil
    local ids = sortedSlotIds(self._slots)
    local allDone = true
    for i = 1, #ids do
        local id = ids[i]
        local slot = self._slots[id]
        if slot and slot.state == "retiring" then
            self._retryCount = self._retryCount + 1
            slot.retryAttempts = (slot.retryAttempts or 0) + 1
            if self:_attemptDestroySlot(slot) then
                self:_finalizeDestroyedSlot(slot)
            else
                allDone = false
            end
        elseif not self:retire(id) then
            allDone = false
        end
    end
    return allDone
end

return ResourceMgr
