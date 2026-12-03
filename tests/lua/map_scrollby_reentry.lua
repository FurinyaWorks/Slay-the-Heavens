local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run = require('abyss_run')
local Map = require('abyss_map')
local Layout = require('abyss_map_layout')
local cursor = {
    CursorDown = 'down', CursorUp = 'up', CursorDrag = 'drag',
    CursorExit = 'exit', CursorEndDrag = 'endDrag',
}

local function hit(root, panel, name)
    return root:GetChild(panel):GetChild(name):GetChild('hit')
end
local function tap(control, id)
    control.listeners.down({ touchId = id })
    control.listeners.up({ touchId = id })
    return control.click({ touchId = id })
end

-- Wrap SetVisible across the entire mapPanel subtree so every stale visibility
-- write after a reentrant closeExit/hide/retire/teardown is counted.
local function instrumentMapTree(mapPanel)
    local tracking = false
    local stale = 0
    local log = {}
    local function wrap(node, path)
        local orig = node.SetVisible
        if type(orig) == 'function' then
            node.SetVisible = function(self, value)
                if tracking then
                    stale = stale + 1
                    log[#log + 1] = path .. ':' .. tostring(value)
                end
                return orig(self, value)
            end
        end
        for name, child in pairs(node.children or {}) do
            wrap(child, path .. '/' .. name)
        end
    end
    wrap(mapPanel, 'mapPanel')
    return {
        arm = function() tracking = true; stale = 0; log = {} end,
        disarm = function() tracking = false end,
        count = function() return stale end,
        sample = function() return table.concat(log, ', ', 1, math.min(#log, 8)) end,
    }
end

local function openBattleRoutePreview()
    local h, r = F.fixture(nil, nil, nil, cursor)
    assert(F.start(h))
    assert(Run.startCombat(h.run, 'raven_adept_solo'))
    h:refresh()
    assert(h.mode == 'battle')
    assert(h:openMenu())
    assert(tap(hit(r, 'runMenu', 'map'), 1) and h.routeOpen)
    local mapPanel = r:GetChild('mapPanel')
    assert(h.mapUI.visible and mapPanel.visible and not h.mapUI.navigationEnabled)
    return h, r, mapPanel
end

local function findVisibleEdgeAndNode(mapPanel)
    local visibleEdge, visibleNode
    for i = 1, Layout.maxEdges do
        local e = F.mapControl(mapPanel, 'edge' .. i)
        if e.visible and e.y >= Layout.viewport.bottom + 80 and e.y <= Layout.viewport.top - 80 then
            visibleEdge = e; break
        end
    end
    for i = 1, Layout.maxNodes do
        local n = F.mapControl(mapPanel, 'node' .. i)
        if n.visible and n.y >= Layout.viewport.bottom + 100 and n.y <= Layout.viewport.top - 100 then
            visibleNode = n; break
        end
    end
    return assert(visibleEdge, 'expected an interior visible edge'), assert(visibleNode, 'expected an interior visible node')
end

local cases = 0
local function case(name, fn)
    fn()
    cases = cases + 1
    print('ok map scrollBy reentry ' .. cases .. ' - ' .. name)
end

case('scrollBy reentering closeExit from paintMapHeader emits zero stale SetVisible calls', function()
    local h, _, mapPanel = openBattleRoutePreview()
    local probe = instrumentMapTree(mapPanel)
    local notice = F.mapControl(mapPanel, 'notice')
    local orig = notice.SetVisible
    local reentered = false
    notice.SetVisible = function(self, value)
        orig(self, value)
        if not reentered then
            reentered = true
            assert(h:closeExit())
            probe.arm()
        end
    end
    h.mapUI:scrollBy(120)
    probe.disarm()
    assert(reentered, 'header reentry did not fire')
    assert(not h.routeOpen and not h.exitOpen and not h.menuOpen and h.mode == 'battle')
    assert(not h.mapUI.visible and not mapPanel.visible)
    assert(probe.count() == 0, 'stale SetVisible after closeExit from header: ' .. probe.count() .. ' (' .. probe.sample() .. ')')
    -- Post-closeExit scrollBy / setScroll / render must also emit zero writes.
    probe.arm()
    local ok, reason = h.mapUI:scrollBy(80)
    assert(not ok and reason == 'map_hidden')
    local rok, rreason = h.mapUI:render()
    assert(not rok and rreason == 'map_hidden')
    assert(h.mapUI:setScroll(240))
    probe.disarm()
    assert(probe.count() == 0, 'post-closeExit map calls emitted stale SetVisible: ' .. probe.count())
end)

case('scrollBy reentering closeExit from edge and route dash emits zero stale SetVisible calls', function()
    for _, targetKind in ipairs({ 'edge', 'dash' }) do
        local h, _, mapPanel = openBattleRoutePreview()
        local probe = instrumentMapTree(mapPanel)
        local edge = findVisibleEdgeAndNode(mapPanel)
        local target = targetKind == 'dash' and edge:GetChild('routeInk1') or edge
        if target then
            local orig = target.SetVisible
            local reentered = false
            target.SetVisible = function(self, value)
                orig(self, value)
                if not reentered then
                    reentered = true
                    assert(h:closeExit())
                    probe.arm()
                end
            end
            h.mapUI:scrollBy(60)
            probe.disarm()
            assert(reentered, targetKind .. ' reentry did not fire')
            assert(not h.routeOpen and not h.mapUI.visible and not mapPanel.visible)
            assert(probe.count() == 0, 'stale SetVisible after closeExit from ' .. targetKind .. ': ' .. probe.count() .. ' (' .. probe.sample() .. ')')
        end
    end
end)

case('scrollBy reentering closeExit from room child or SetSizeDelta emits zero stale SetVisible calls', function()
    for _, kind in ipairs({ 'ring', 'icon', 'size', 'emeraldLabel', 'hit', 'box' }) do
        local h, _, mapPanel = openBattleRoutePreview()
        local probe = instrumentMapTree(mapPanel)
        local _, nodeBox = findVisibleEdgeAndNode(mapPanel)
        local reentered = false
        local ringResizedAfter, colorSentinel
        if kind == 'size' then
            local icon = nodeBox:GetChild('icon')
            local ring = nodeBox:GetChild('ring')
            local origRingSize = ring.SetSizeDelta
            ring.SetSizeDelta = function(self, w, hSize)
                if reentered then ringResizedAfter = true end
                return origRingSize(self, w, hSize)
            end
            local orig = icon.SetSizeDelta
            icon.SetSizeDelta = function(self, w, hSize)
                orig(self, w, hSize)
                if not reentered then
                    reentered = true
                    assert(h:closeExit())
                    colorSentinel = { sentinel = true }
                    icon.imageColor = colorSentinel
                    probe.arm()
                end
            end
            -- Ensure size changes so roomSize invokes SetSizeDelta.
            for _, fx in pairs(h.mapUI.roomFx) do fx.sizeOwner = nil end
        else
            local target = kind == 'box' and nodeBox or nodeBox:GetChild(kind)
            local orig = target.SetVisible
            target.SetVisible = function(self, value)
                orig(self, value)
                if not reentered then
                    reentered = true
                    assert(h:closeExit())
                    probe.arm()
                end
            end
        end
        h.mapUI:scrollBy(40)
        probe.disarm()
        assert(reentered, kind .. ' reentry did not fire')
        assert(not h.routeOpen and not h.mapUI.visible and not mapPanel.visible)
        assert(probe.count() == 0, 'stale SetVisible after closeExit from ' .. kind .. ': ' .. probe.count() .. ' (' .. probe.sample() .. ')')
        if kind == 'size' then
            assert(not ringResizedAfter, 'M.paintRoom resized ring after closeExit reentry')
            assert(nodeBox:GetChild('icon').imageColor == colorSentinel, 'M.paintRoom overwrote icon.imageColor after closeExit reentry')
        end
    end
end)

case('scrollBy reentering closeExit then reopening at a newer scroll does not overwrite newer state', function()
    local h, r, mapPanel = openBattleRoutePreview()
    local probe = instrumentMapTree(mapPanel)
    local notice = F.mapControl(mapPanel, 'notice')
    local orig = notice.SetVisible
    local reentered = false
    notice.SetVisible = function(self, value)
        orig(self, value)
        if not reentered then
            reentered = true
            assert(h:closeExit())
            assert(h:openMenu())
            assert(tap(hit(r, 'runMenu', 'map'), 2) and h.routeOpen)
            assert(h.mapUI:setScroll(480))
            probe.arm()
        end
    end
    h.mapUI:scrollBy(120)
    probe.disarm()
    assert(reentered and h.routeOpen and h.mapUI.visible and mapPanel.visible)
    assert(h.mapUI.scroll == 480, 'outer stale render clobbered newer scroll: ' .. tostring(h.mapUI.scroll))
    assert(probe.count() == 0, 'outer superseded render wrote controls after reopen: ' .. probe.count() .. ' (' .. probe.sample() .. ')')
end)

case('drag move and animated focus reentry into closeExit emit zero stale SetVisible calls', function()
    -- Drag move path
    local h, _, mapPanel = openBattleRoutePreview()
    local probe = instrumentMapTree(mapPanel)
    local area = F.mapControl(mapPanel, 'dragArea')
    local notice = F.mapControl(mapPanel, 'notice')
    local orig = notice.SetVisible
    local reentered = false
    notice.SetVisible = function(self, value)
        orig(self, value)
        if not reentered then
            reentered = true
            assert(h:closeExit())
            probe.arm()
        end
    end
    local function ptr(y) return { touchId = 5, GetUIPos = function() return 640, y end } end
    area.listeners.down(ptr(400))
    area.listeners.drag(ptr(300))
    probe.disarm()
    assert(reentered and not h.mapUI.visible and probe.count() == 0, 'drag reentry leaked SetVisible: ' .. probe.count())
    probe.arm()
    area.listeners.drag(ptr(200))
    area.listeners.up(ptr(200))
    probe.disarm()
    assert(probe.count() == 0, 'post-closeExit drag emitted SetVisible: ' .. probe.count())

    -- Animated focus + update(dt) path
    local h2, _, mapPanel2 = openBattleRoutePreview()
    assert(h2.mapUI:scrollBy(300))
    assert(h2.mapUI:focusCurrent(true))
    local probe2 = instrumentMapTree(mapPanel2)
    local notice2 = F.mapControl(mapPanel2, 'notice')
    local orig2 = notice2.SetVisible
    local reentered2 = false
    notice2.SetVisible = function(self, value)
        orig2(self, value)
        if not reentered2 then
            reentered2 = true
            assert(h2:closeExit())
            probe2.arm()
        end
    end
    assert(h2.mapUI:update(0.05))
    probe2.disarm()
    assert(reentered2 and not h2.mapUI.visible and probe2.count() == 0, 'update animation reentry leaked SetVisible: ' .. probe2.count())
    probe2.arm()
    assert(h2.mapUI:update(0.2))
    probe2.disarm()
    assert(probe2.count() == 0, 'post-closeExit update emitted SetVisible: ' .. probe2.count())
end)

case('setVisible(true) reentry into closeExit, retireMap, and engine teardown mid-render emit zero stale writes', function()
    -- setVisible(true) -> root:SetVisible(true) reenters closeExit
    local h, r, mapPanel = openBattleRoutePreview()
    assert(h:closeExit())
    local probe = instrumentMapTree(mapPanel)
    local origRoot = mapPanel.SetVisible
    local reentered = false
    mapPanel.SetVisible = function(self, value)
        origRoot(self, value)
        if value and not reentered then
            reentered = true
            h.mapUI:setVisible(false)
            probe.arm()
        end
    end
    h.mapUI:setVisible(true)
    probe.disarm()
    assert(reentered and not h.mapUI.visible and not mapPanel.visible)
    assert(probe.count() == 0, 'setVisible(true) reentry called focusCurrent/render: ' .. probe.count())

    -- retireMap mid-render
    local h2, _, mapPanel2 = openBattleRoutePreview()
    local probe2 = instrumentMapTree(mapPanel2)
    local notice2 = F.mapControl(mapPanel2, 'notice')
    local orig2 = notice2.SetVisible
    local retired = false
    notice2.SetVisible = function(self, value)
        orig2(self, value)
        if not retired then
            retired = true
            h2.mapUI:retireMap()
            probe2.arm()
        end
    end
    h2.mapUI:scrollBy(100)
    probe2.disarm()
    assert(retired and h2.mapUI.map == nil and not h2.mapUI.visible and next(h2.mapUI.slots) == nil)
    assert(probe2.count() == 0, 'retireMap mid-render leaked SetVisible: ' .. probe2.count())

    -- retireMap whose root:SetVisible(false) synchronously rebinds and shows a replacement map
    local h4, _, mapPanel4 = openBattleRoutePreview()
    local hOther = F.fixture(nil, nil, nil, cursor)
    assert(F.start(hOther))
    local replacementMap = hOther.map
    local origRoot4 = mapPanel4.SetVisible
    local rebound = false
    mapPanel4.SetVisible = function(self, value)
        origRoot4(self, value)
        if not value and not rebound then
            rebound = true
            h4.mapUI.map = replacementMap
            h4.mapUI:setVisible(true)
        end
    end
    h4.mapUI:retireMap()
    assert(rebound, 'retireMap hide callback did not fire')
    assert(h4.mapUI.map == replacementMap, 'retireMap cleared replacement map rebound during hide')
    assert(h4.mapUI.visible and mapPanel4.visible, 'retireMap hid replacement map rebound during hide')

    -- return-reveal shade hide callback calling render() during setVisible(false) must still hide root
    local h5, _, mapPanel5 = openBattleRoutePreview()
    assert(h5.mapUI:startReturnReveal())
    local shadeHost = mapPanel5:GetChild('v25MapPaper') or mapPanel5:GetChild('mapGroup1')
    local shade5 = shadeHost:GetChild('mapReturnShade')
    local origShade5 = shade5.SetVisible
    local shadeReentered = false
    shade5.SetVisible = function(self, value)
        origShade5(self, value)
        if not value and not shadeReentered then
            shadeReentered = true
            h5.mapUI:render()
        end
    end
    h5.mapUI:setVisible(false)
    assert(shadeReentered, 'mapReturnShade hide callback did not fire during setVisible(false)')
    assert(not h5.mapUI.visible and not mapPanel5.visible, 'mapPanel stayed visible after return-reveal shade reentered render() during setVisible(false)')

    -- Host onEngineDestroy() mid-render
    local h3, _, mapPanel3 = openBattleRoutePreview()
    local probe3 = instrumentMapTree(mapPanel3)
    local notice3 = F.mapControl(mapPanel3, 'notice')
    local orig3 = notice3.SetVisible
    local destroyed = false
    notice3.SetVisible = function(self, value)
        orig3(self, value)
        if not destroyed then
            destroyed = true
            h3:onEngineDestroy()
            probe3.arm()
        end
    end
    h3.mapUI:scrollBy(100)
    probe3.disarm()
    assert(destroyed and h3.disabled and h3.mapUI.destroyed and not h3.mapUI.visible)
    assert(probe3.count() == 0, 'onEngineDestroy mid-render leaked SetVisible: ' .. probe3.count())
    local ok, reason = h3.mapUI:scrollBy(50)
    assert(not ok and reason == 'map_hidden')
    -- Keep reference to r used so luacheck/lint stays clean
    assert(r ~= nil)
end)

case('normal visible scrolling, modal backdrop retention, and reopen after closeExit remain intact', function()
    local h, r, mapPanel = openBattleRoutePreview()
    assert(h.mapUI:scrollBy(200) and h.mapUI.scroll == 200)
    assert(h.mapUI:scrollBy(-50) and h.mapUI.scroll == 150)
    assert(h:closeExit() and not h.mapUI.visible and not mapPanel.visible)
    -- Reopen route preview and verify scrolling still works cleanly
    assert(h:openMenu() and tap(hit(r, 'runMenu', 'map'), 20) and h.routeOpen)
    assert(h.mapUI.visible and mapPanel.visible)
    assert(h.mapUI:scrollBy(180) and h.mapUI.scroll >= 180)
    assert(h:closeExit())

    -- Normal map mode with modal backdrop (setVisible(false, true) + setNavigationEnabled(false))
    local h2, r2 = F.fixture(nil, nil, nil, cursor)
    assert(F.start(h2) and h2.mode == 'map' and h2.mapUI.visible and h2.mapUI.navigationEnabled)
    local panel2 = r2:GetChild('mapPanel')
    assert(h2.mapUI:scrollBy(140) and h2.mapUI.scroll == 140)
    assert(h2:openMenu() and h2.exitOpen and h2.menuOpen)
    assert(not h2.mapUI.visible and panel2.visible and not h2.mapUI.navigationEnabled)
    local ok, reason = h2.mapUI:scrollBy(60)
    assert(not ok and reason == 'map_hidden' and h2.mapUI.scroll == 140)
    assert(h2:closeExit() and h2.mapUI.visible and h2.mapUI.navigationEnabled and h2.mapUI.scroll == 140)
    -- Advance via real map click still works
    local avail = F.Nodes.available(h2.run, h2.map)[1]
    assert(h2.mapUI:choose(avail.id) and h2.mode == 'battle')
    assert(Map.view(h2.map).floor == 1)
end)

local positionHost, positionRoot, positionPanel
case('closeExit from route positioning prevents the stale route size write', function()
    positionHost, positionRoot, positionPanel = openBattleRoutePreview()
    local h, mapPanel = positionHost, positionPanel
    local closed, stale = false, 0
    local original = {}
    for i = 1, Layout.maxEdges do
        local edge = F.mapControl(mapPanel, 'edge' .. i)
        local position, size = edge.SetAnchoredPosition, edge.SetSizeDelta
        original[edge] = {position, size}
        edge.SetAnchoredPosition = function(self, x, y)
            position(self, x, y)
            if not closed and h.routeOpen then
                assert(h:closeExit())
                closed = true
            end
        end
        edge.SetSizeDelta = function(self, width, height)
            if closed then stale = stale + 1 end
            size(self, width, height)
        end
    end
    h.mapUI:scrollBy(120)
    assert(closed and not h.routeOpen and not h.mapUI.visible and not mapPanel.visible)
    assert(stale == 0, 'stale route size writes after closeExit: ' .. stale)
    for edge, methods in pairs(original) do
        edge.SetAnchoredPosition, edge.SetSizeDelta = methods[1], methods[2]
    end
end)

-- Reuse the route test's Host to stay within the Lua runner's default heap budget.
case('first room setters stop stale geometry after closeExit and reopen', function()
    local h, r, mapPanel = positionHost, positionRoot, positionPanel
    local mapUI = h.mapUI
    assert(h:openMenu() and tap(hit(r, 'runMenu', 'map'), 2) and h.routeOpen)

    local first, observed, trigger, touchId, before, stale
    local inCallback, reopened
    local function record(kind)
        if not first or inCallback or not before then return end
        local counts = reopened and stale or before
        if counts[kind] then counts[kind] = counts[kind] + 1 end
        if kind ~= trigger or reopened then return end

        inCallback = true
        assert(mapUI.scroll == 120)
        assert(h:closeExit() and not h.routeOpen and not mapUI.visible and not mapPanel.visible)
        assert(h:openMenu() and tap(hit(r, 'runMenu', 'map'), touchId) and h.routeOpen)
        assert(mapUI:setScroll(480) and mapUI.scroll == 480)
        inCallback, reopened = false, true
    end

    local function observeGeometry(box)
        local icon, label = box:GetChild('icon'), box:GetChild('emeraldLabel')
        local anchor, visible = icon.SetAnchoredPosition, label.SetVisible
        icon.SetAnchoredPosition = function(self, ...)
            local result = anchor(self, ...)
            record('iconAnchor')
            return result
        end
        label.SetVisible = function(self, ...)
            local result = visible(self, ...)
            record('label')
            return result
        end

        local size = box.SetSizeDelta
        box.SetSizeDelta = function(self, ...)
            local result = size(self, ...)
            record('size')
            return result
        end

        -- Virtual fields let the Host fixture observe even same-value assignments.
        local native, proxy = getmetatable(box), {}
        for key, value in pairs(native) do proxy[key] = value end
        local scale = { localScaleX = box.localScaleX, localScaleY = box.localScaleY }
        rawset(box, 'localScaleX', nil)
        rawset(box, 'localScaleY', nil)
        proxy.__index = function(self, key)
            if key == 'localScaleX' or key == 'localScaleY' then return scale[key] end
            return native.__index(self, key)
        end
        proxy.__newindex = function(self, key, value)
            if key ~= 'localScaleX' and key ~= 'localScaleY' then
                return native.__newindex(self, key, value)
            end
            scale[key] = value
            record(key)
        end
        setmetatable(box, proxy)
    end

    for i = 1, Layout.maxNodes do
        local box = F.mapControl(mapPanel, 'node' .. i)
        local position = box.SetAnchoredPosition
        box.SetAnchoredPosition = function(self, x, y)
            position(self, x, y)
            if first or not before then return end
            first = self
            if observed then
                assert(self == observed, 'all trials must use the same first room')
            else
                observed = self
                observeGeometry(self)
            end
            record('position')
        end
    end

    local function geometry(counts)
        return ('%d/%d/%d'):format(counts.size, counts.localScaleX, counts.localScaleY)
    end

    local failures = {}
    for index, kind in ipairs({'normal', 'position', 'size', 'localScaleY', 'localScaleX', 'iconAnchor'}) do
        before = nil
        assert(mapUI:setScroll(0) and mapUI.scroll == 0)
        trigger, touchId, first, reopened = kind, index + 2, nil, false
        before = {size=0, localScaleX=0, localScaleY=0, label=0}
        stale = {size=0, localScaleX=0, localScaleY=0, label=0}
        assert(mapUI:scrollBy(120))
        local reentry = kind ~= 'normal'
        assert(first and h.routeOpen and mapUI.visible and mapPanel.visible and reopened == reentry)
        assert(mapUI.scroll == (reentry and 480 or 120))
        local writes, staleWrites = geometry(before), geometry(stale)
        print(('MAP_ROOM_SETTERS %s before=%s stale=%s scroll=%d'):format(kind, writes, staleWrites, mapUI.scroll))
        print(('MAP_ROOM_LABEL %s before=%d stale=%d'):format(kind, before.label, stale.label))
        if stale.label ~= 0 then failures[#failures+1] = kind .. ' label=' .. stale.label end
        if kind == 'normal' then
            assert(before.label == 1, 'normal first room must write the label once')
            assert(writes == '1/1/1', 'normal first room geometry writes: ' .. writes)
        elseif kind == 'iconAnchor' then
            assert(writes == '1/1/1' and before.label == 0, 'icon must anchor after room geometry and before label')
        elseif kind == 'localScaleY' then
            assert(before.localScaleY == 1 and before.localScaleX == 0, 'scale X must follow scale Y')
        elseif kind == 'localScaleX' then
            assert(before.localScaleX == 1 and before.localScaleY == 1, 'scale Y must precede scale X reentry')
        end
        if staleWrites ~= '0/0/0' then failures[#failures+1] = kind .. '=' .. staleWrites end
    end
    assert(#failures == 0, 'stale first room geometry writes after reopen: ' .. table.concat(failures, ', '))
end)

print('MAP_SCROLLBY_REENTRY_PASS ' .. cases)
