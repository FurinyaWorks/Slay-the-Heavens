-- Transient input belongs to the displayed UID. Only the command dispatcher settles a play.
local Hand = {}
Hand.__index = Hand

function Hand.new(view, handPosition)
    return setmetatable({ view = view, rm = view.resourceMgr, p = view.projector,
        handPosition = handPosition, marks = {} }, Hand)
end

function Hand:card(entry)
    local i = entry.handIndex
    local vm = self.vm
    local card = i and vm and vm.hand[i]
    if self.open and not self.view.waitingQuality and not self.view.waitingForFlight and self.view._handSlots[i] == entry
        and card and card.uid == entry.cardUid then return card end
end

function Hand:part(id, text)
    if self.marks[id] then return self.marks[id] end
    local page = self.rm:get("PageBattle")
    local host = self.p:child(page, "aimArrowHost")
    self.p:setVisible(host, true)
    local ctrl = self.rm:mount({ id = "hand_hint_" .. id, group = "hand_gesture", scope = "battle",
        pageId = "PageBattle", parent = host, templateId = text and "VfxNumber" or "ArtPrimitiveRect" })
    self.marks[id] = ctrl
    return ctrl
end

local COLOR_NAME_IDLE = { r = 0.93, g = 0.91, b = 0.85, a = 1 }
local COLOR_NAME_TARGET = { r = 1.00, g = 0.89, b = 0.44, a = 1 }

function Hand:clearMarks()
    if self.targetName then
        self.p:setFontColor(self.targetName, COLOR_NAME_IDLE)
        self.targetName = nil
    end
    if not next(self.marks) then return end
    self.p:setVisible(self.p:child(self.rm:get("PageBattle"), "aimArrowHost"), false)
    self.rm:retireGroup("hand_gesture")
    self.marks = {}
end

-- Only the inspected playable card owns the eight soft focus facets.
-- Mount inside handLayer strictly BEFORE the focused card so the cyan outer glow
-- never washes over the top-left cost orb or card frame.
function Hand:syncFocusRimPose()
    local entry = self.focused
    local rim = self.rm:get("hand_focus_rim")
    if not rim or not entry then return end
    local x, y, rot, scale = entry.x, entry.y, entry.rot or 0, entry.scale or 1
    if x == nil then
        x, y, rot, scale = self.handPosition(#self.view._handSlots, entry.handIndex)
    end
    self.p:setPos(rim, x, y)
    self.p:setRotZ(rim, rot)
    self.p:setScale(rim, scale, scale, 1)
end

function Hand:syncFocusRim()
    local entry = self.focused
    local card = entry and self:card(entry)
    local cardCtrl = card and card.playable and self.rm:get(entry.id)
    local handLayer = cardCtrl and self.view.handLayer
    local id = "hand_focus_rim"
    local previous = self.rm:get(id)
    if previous and self.rimTarget == cardCtrl then
        self:syncFocusRimPose()
        self.p.nativeApi.setAsLastSibling(previous)
        self.p.nativeApi.setAsLastSibling(cardCtrl)
        return
    end
    self.p:setVisible(previous, false)
    if not self.rm:retire(id) then self.rimRetry = true; return end
    self.rimRetry, self.rimTarget = nil, nil
    if handLayer and self.rm:activeQualityTier() ~= "C" then
        local rim = self.rm:mount({ id = id, group = "hand_focus", scope = "battle",
            pageId = "PageBattle", templateId = "CardFocusRim", parent = handLayer })
        if rim then
            self.rimTarget = cardCtrl
            self:syncFocusRimPose()
            self.p.nativeApi.setAsLastSibling(rim)
            self.p.nativeApi.setAsLastSibling(cardCtrl)
        end
    end
end

function Hand:focus(entry)
    if entry then self.rm.cardFlight:stopDraws() end
    if self.focused == entry then return end
    self:clearMarks()
    self.focused, self.layoutTime = entry, 0.14
    self:syncFocusRim()
    if not entry then
        self.view:restoreOrder()
        self.view:refreshArtClips()
        return
    end
    self.view:refreshArtClips()
    self.view:projectFoot(entry, nil, nil, nil, true)
    local rim = self.rm:get("hand_focus_rim")
    if rim then self.p.nativeApi.setAsLastSibling(rim) end
    self.p.nativeApi.setAsLastSibling(self.rm:get(entry.id))
    local card = self:card(entry)
    if card and card.hint and not self.pressDragging then
        local label = self:part("keyword", true)
        local x = self.handPosition(#self.vm.hand, entry.handIndex)
        self.p:setText(label, card.hint)
        self.p:setSize(label, 350, 42)
        self.p:setPos(label, math.max(-450, math.min(450, x)), -58)
        self.p:setScale(label, 0.68, 0.68, 1)
    end
end

function Hand:reset(released)
    if self.press and not released then self.press.entry.suppressClick = true end
    self.press, self.pressDragging = nil, false
    self:focus(nil)
    self:clearMarks()
end

function Hand:update(dt)
    if self.rimRetry then self:syncFocusRim() end
    local g = self.press
    if g and not g.held and not self.pressDragging then
        g.age = g.age + dt
        if g.age >= 0.33 then g.held = true; self:focus(g.entry) end
    end
    if not self.layoutTime then return false end
    local f = math.min(1, dt / self.layoutTime)
    self.layoutTime = f < 1 and self.layoutTime - dt or nil
    local slots = self.view._handSlots
    local hot = self.focused and self.focused.handIndex
    for i, entry in ipairs(slots) do
        local x, y, rot, scale = self.handPosition(#slots, i)
        if hot == i then
            y, rot, scale = 76, 0, 1.30
        elseif hot then
            local delta = i - hot
            x = x + (delta > 0 and 1 or -1) * 38 / math.abs(delta)
        end
        if not self.pressDragging or not g or g.entry ~= entry then
            local ctrl = self.rm:get(entry.id)
            entry.x = (entry.x or x) + (x - (entry.x or x)) * f
            entry.y = (entry.y or y) + (y - (entry.y or y)) * f
            entry.rot = (entry.rot or rot) + (rot - (entry.rot or rot)) * f
            entry.scale = (entry.scale or 1) + (scale - (entry.scale or 1)) * f
            self.view:projectFoot(entry, nil, nil, nil, hot == i)
            self.p:setPos(ctrl, entry.x, entry.y)
            self.p:setRotZ(ctrl, entry.rot)
            self.p:setScale(ctrl, entry.scale, entry.scale, 1)
            if hot == i then self:syncFocusRimPose() end
        end
    end
    self.view:refreshArtClips()
    return true
end

function Hand:aim(entry, card, x, y)
    local p = self.p
    local sx, sy = entry.x, entry.y + self.view.handLayer.anchoredPositionY + 120
    local tx, ty, target = x, y, nil
    for i, enemy in ipairs(self.vm.enemies) do
        local slot = self.rm:get("MonsterSlot_" .. tostring(enemy.uid))
        if enemy.alive and slot then
            local ex, ey = 240 + slot.anchoredPositionX, -48 + slot.anchoredPositionY
            if math.abs(x - ex) <= 78 and math.abs(y - ey) <= 96 then
                target, tx, ty = i, ex, ey
                break
            end
        end
    end
    local targetSlot = target and self.rm:get("MonsterSlot_" .. self.vm.enemies[target].uid)
    local name = targetSlot and p:child(targetSlot, "name")
    if self.targetName ~= name then
        if self.targetName then p:setFontColor(self.targetName, COLOR_NAME_IDLE) end
        if name then p:setFontColor(name, COLOR_NAME_TARGET) end
        self.targetName = name
    end
    local segments = 12
    local arcH = 200
    for i = 1, segments do
        local t = i / segments
        local dot = self:part("arrow" .. i)
        p:setPos(dot, sx + (tx - sx) * t, sy + (ty - sy) * t + arcH * t * (1 - t))
        local tip = i == segments
        p:setSize(dot, tip and 46 or (16 + i * 1.3), tip and 52 or (18 + i * 1.4))
        p:setImage(dot, 100003)
        p:setRotZ(dot, math.deg(math.atan(ty - sy + arcH * (1 - 2 * t), tx - sx)) - 90)
        if target then
            p:setImageColor(dot, 0.84 + 0.14 * t, 0.16 + 0.08 * t, 0.19 + 0.06 * t, 1)
        else
            p:setImageColor(dot, 0.96, 0.78, 0.32, 0.92)
        end
        p:setVisible(dot, true)
    end
    for i = 1, 4 do
        local mark = target and self:part("corner" .. i, true) or self.marks["corner" .. i]
        if target then
            local dx, dy = i % 2 == 0 and 1 or -1, i > 2 and 1 or -1
            p:setPos(mark, tx + dx * 82, ty + dy * 92)
            p:setSize(mark, 44, 44)
            p:setScale(mark, 1.15, 1.15, 1)
            p:setText(mark, ({ "└", "┘", "┌", "┐" })[i])
            p:setFontColor(mark, 1.0, 0.89, 0.42, 1)
        end
        p:setVisible(mark, target ~= nil)
    end
    local estimate = target and card.targetPreview[target]
    local label = estimate and self:part("damage", true) or self.marks.damage
    if estimate then
        local enemy = self.vm.enemies[target]
        local intentBaseY = (enemy and enemy.intentBaseY) or (enemy and enemy.id == "collector" and 144 or 114)
        p:setText(label, estimate)
        p:setSize(label, 210, 46)
        p:setScale(label, 0.92, 0.92, 1)
        p:setFontColor(label, 1.0, 0.88, 0.48, 1)
        p:setPos(label, tx, ty + intentBaseY + 48)
    end
    p:setVisible(label, estimate ~= nil)
    return target
end

function Hand:bind(ctrl, entry)
    local p = self.p
    local api = p.nativeApi
    local hit = p:child(ctrl, "hit") or ctrl
    local function matches(event)
        local g = self.press
        return g and g.entry == entry and g.uid == entry.cardUid and g.touch == (event and event.touchId)
    end
    local function move(event)
        if not matches(event) or self.vm.controls.chooseDrawReturn then return end
        local x, y = api.pointerStage(event)
        local card = self:card(entry)
        if not x or not y or not card or not card.playable then return end
        local g = self.press
        if not self.pressDragging then
            if (x - g.startX)^2 + (y - g.startY)^2 < 100 then return end
            self:clearMarks()
            self.pressDragging = true
            self:focus(entry)
        end
        local targeted = card.targetMode == "single"
        local lift = math.max(0, math.min(1, (y - g.startY) / 100))
        entry.x = targeted and g.homeX * (1 - lift) or x
        entry.y = targeted and 76 or y - self.view.handLayer.anchoredPositionY
        entry.rot, entry.scale = 0, 1.30
        p:setPos(ctrl, entry.x, entry.y)
        p:setRotZ(ctrl, 0)
        p:setScale(ctrl, entry.scale, entry.scale, 1)
        self:syncFocusRimPose()
        self.view:refreshArtClips()
        g.target = targeted and self:aim(entry, card, x, y) or nil
        g.canDrop = y > -138 and y < 224 and math.abs(x) < 620 and (not targeted or g.target ~= nil)
    end
    local function release(event)
        if not matches(event) then return end
        local g = self.press
        if self.pressDragging then
            local x, y = api.pointerStage(event)
            if x and y then move(event) else g.canDrop = false end
        end
        local drop = self.pressDragging and g.canDrop
        entry.suppressClick = g.held or self.pressDragging
        self:reset(true)
        if drop and self:card(entry) then
            self.view.dispatch("playCard", { handIndex = entry.handIndex, targetIndex = g.target })
        end
    end
    local handlers = {
        enter = function()
            if not self.press and not api.isMobile() and self:card(entry) then self:focus(entry) end
        end,
        exit = function() if not self.press and self.focused == entry then self:focus(nil) end end,
        down = function(event)
            if self.press and self.press.touch ~= (event and event.touchId) then return end
            if not self:card(entry) then return end
            local x, y = api.pointerStage(event)
            if not x or not y then return end
            self.view:closeDetail()
            self.rm.cardFlight:stopDraws()
            self:reset()
            entry.suppressClick = false
            self.press = { entry = entry, uid = entry.cardUid, touch = event and event.touchId, age = 0,
                startX = x, startY = y, homeX = self.handPosition(#self.vm.hand, entry.handIndex) }
        end,
        drag = move, up = release, endDrag = release,
        click = function(event)
            if entry.suppressClick or self.press or event and event.dragging then return end
            local card = self:card(entry)
            if card and self.vm.controls.chooseDrawReturn then
                self.view.dispatch("resolveChoice", { selection = { entry.handIndex } })
            elseif card and card.playable then
                self.view.dispatch("playCard", { handIndex = entry.handIndex })
            end
        end,
    }
    entry.handlers, entry.hit = handlers, hit
    for event, fn in pairs(handlers) do api.addCursorListener(hit, event, fn) end
end

function Hand:unbind(entry)
    if self.focused == entry then self:focus(nil) end
    for event, fn in pairs(entry.handlers or {}) do
        self.p.nativeApi.removeCursorListener(entry.hit, event, fn)
    end
    entry.handlers, entry.hit, entry.handIndex = nil, nil, nil
end

return Hand
