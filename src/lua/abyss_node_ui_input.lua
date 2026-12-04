local Theme = require("abyss_theme")
local Pointer = require('abyss_pointer_input')
local Viewport = require('abyss_viewport')
local layout = Theme.layout.nativeNode
local SHOP_PAGE, RELIC_PAGE, PICK_PAGE = #layout.shop.columns, #layout.shop.relics.columns, #layout.picker.columns
local OPTIONS = #layout.event.options.rows
local M = {}

local noTouch = {} -- hosts without touch IDs still own one pointer sequence
local function touchKey(event) return event and event.touchId or noTouch end

local function releasedTouchMatches(input, gesture, touch)
    return gesture and (touch == nil or touch == gesture.touch)
        and (touch ~= nil or next(input.active) == nil)
end

local function ownsCrossControlUp(ctx,event)
    -- The row can still own the swipe after leaving the source button.
    if ctx.swipe and ctx.swipe.touch==(event and event.touchId) then return true end
    local touch=touchKey(event)
    for _,input in pairs(ctx.buttonInputs) do
        if input.active[touch] then return true end
    end
    return false
end

local function ownsTerminalInput(ctx,hit,kind,event)
    if kind~=ctx.cursor.CursorUp and kind~=ctx.cursor.CursorExit then return true end
    local input=ctx.pointerInputs[hit]
    if not input then return true end
    local touch=touchKey(event)
    if input.active[touch] then return true end
    if kind==ctx.cursor.CursorUp then return ownsCrossControlUp(ctx,event) end
    return input.enteredTouch==touch or ctx.buttonHover==input.box and ctx.hoverTouch==touch
        or input.released and input.released.touch==(event and event.touchId)
end

local function clearInspectedRelease(input,event)
    local touch=event and event.touchId
    if input and input.released and (touch==nil or input.released.touch==touch) then input.released=nil end
end

local function isStaleTouchShopConfirm(ctx,name,event)
    return name=='confirm' and ctx.self.shopOpen and ctx.self.mode=='main'
        and ctx.options.touchScreen and ctx.options.touchScreen()==true
        and ctx.shopSelection.ownsOutsideRelicTouch(event)
end

-- Installs the input responsibility on one node UI instance.
local function roomTarget(key)
    if key:match('^treasureView/') then return 'treasure' end
    if key:match('^shopView/') then return 'shop' end
    if key:match('^pickerView/forgeGrid/card%d+$') then return 'match' end
    if key~='pickerView/matchRetry' and key:match('^pickerView/') then return 'picker' end
end

function M.install(ctx)
    local function buildInputTargets()
        ctx.targets = { "back", "confirm", "shopView/previous", "shopView/next", "shopView/removal",
            "shopView/relicPrevious", "shopView/relicNext", "campView/rest", "campView/forge",
            "pickerView/previous", "pickerView/next", "treasureView/chest", "treasureView/take",
            "treasureView/previous", "treasureView/next" }

        for i=1,4 do ctx.targets[#ctx.targets+1]='treasureView/rewardItem'..i end

        for i=1,12 do ctx.targets[#ctx.targets+1]='pickerView/forgeGrid/card'..i end

        for _,path in ipairs(require('abyss_match_event_ui').inputPaths())do ctx.targets[#ctx.targets+1]=path end

        for i = 1, SHOP_PAGE do ctx.targets[#ctx.targets + 1] = "shopView/card" .. i end

        for i = 1, RELIC_PAGE do ctx.targets[#ctx.targets + 1] = "shopView/relic" .. i end

        for i = 1, 3 do ctx.targets[#ctx.targets+1]='shopView/potion'..i end

        for i = 1, PICK_PAGE do ctx.targets[#ctx.targets + 1] = "pickerView/card" .. i end

        ctx.targets[#ctx.targets+1]='pickerView/before'

        ctx.targets[#ctx.targets+1]='pickerView/after'

        for i = 1, OPTIONS do ctx.targets[#ctx.targets + 1] = "eventView/option" .. i end
    end
    buildInputTargets()
    ctx.cursor = ctx.options.cursorEvents or (Enum and Enum.CursorEventType)
    ctx.bindShopEntry(ctx.cursor)

    ctx.dispatch = setmetatable({}, {__mode='k'})
    ctx.pointerInputs = setmetatable({}, {__mode='k'})

    function ctx.listen(hit, event, fn)
        local byEvent = ctx.dispatch[hit] or {}
        ctx.dispatch[hit] = byEvent
        local list = byEvent[event]
        if not list then
            list = {}
            byEvent[event] = list
            hit:AddCursorEventListener(event,function(e)
                -- Check the owning pointer before reading the reused native controls.
                if ctx.dispatch[hit]~=byEvent or not ownsTerminalInput(ctx,hit,event,e) then return end
                for _,callback in ipairs(list)do
                    if ctx.dispatch[hit]~=byEvent or not ctx.nativeAlive(hit) then return end
                    callback(e)
                end
            end)
        end
        list[#list + 1] = fn
    end

    ctx.rows = {}

    for i = 1, SHOP_PAGE do ctx.rows["shopView/card" .. i] = "shopView/" end

    for i = 1, RELIC_PAGE do ctx.rows["shopView/relic" .. i] = "shopView/relic" end

    for i = 1, PICK_PAGE do ctx.rows["pickerView/card" .. i] = "pickerView/" end

    ctx.self.swipeEnabled = ctx.cursor ~= nil and ctx.cursor.CursorDown ~= nil and ctx.cursor.CursorUp ~= nil

    function ctx.point(event)
        if not event or type(event.GetUIPos) ~= "function" then return end
        local x, y = event:GetUIPos()
        local width, height = ctx.self.canvasWidth or Theme.canvas.base[1], ctx.self.canvasHeight or Theme.canvas.base[2]
        local sx, sy = Viewport.toStage(x, y, width, height)
        if sx and sy then return sx, sy end
    end

    function ctx.swipeDown(row, event)
        ctx.swallow = nil -- a new physical sequence
        local x, y = ctx.point(event)
        ctx.swipe = x and { row = row, touch = event.touchId, x = x, y = y } or nil
    end

    function ctx.swipeUp(event)
        local g = ctx.swipe
        if not g or (event and event.touchId) ~= g.touch then return end
        ctx.swipe = nil
        local x, y = ctx.point(event)
        if not x then return end
        local dx, dy = x - g.x, y - g.y
        local limit = layout.swipe.threshold
        if math.abs(dx) < limit and math.abs(dy) < limit then return end
        -- Past the threshold it is a drag, never a purchase; only a horizontal one pages.
        -- Finger moves left to reveal the next page, as on a touch carousel.
        if math.abs(dx) > math.abs(dy) then
            local arrow = (g.row == "shopView/relic") and (dx < 0 and "Next" or "Previous") or (dx < 0 and "next" or "previous")
            ctx.self:press(g.row .. arrow)
        end
        ctx.swallow = { touch = g.touch }
    end

    local function bindControl(key)
        local name = key
        local chest = name=='treasureView/chest'
        local function closedBossChest()
            local run=ctx.self.run
            local flow=run and run.nodeFlow
            if flow and flow.roomKind=='boss_treasure' and flow.chest and not flow.chest.opened then return flow end
        end
        local shopPotion = name:match('^shopView/potion%d+$')
        local box = ctx.path(name)
        local hit = box:GetChild("hit")
        local binding={box=box,hit=hit}
        ctx.actionInputs[name] = binding
        if ctx.cursor and ctx.cursor.CursorDown and ctx.cursor.CursorUp then
            ctx.listen(hit,ctx.cursor.CursorDown,ctx.shopSelection.foregroundDown)
            ctx.listen(hit,ctx.cursor.CursorUp,ctx.shopSelection.foregroundUp)
            for _,kind in ipairs({'CursorExit','CursorEndDrag'})do
                if ctx.cursor[kind] then ctx.listen(hit,ctx.cursor[kind],ctx.shopSelection.foregroundCancel) end
            end
        end
        local input
        local function inputCurrent()
            return ctx.actionInputs[name]==binding and ctx.nativeAlive(hit)
        end
        hit:AddCursorEventListener(ctx.clickEvent, function(event)
            if not inputCurrent() then return false end
            if isStaleTouchShopConfirm(ctx,name,event) then return false,'stale_action' end
            ctx.shopSelection.foregroundClick(event)
            if ctx.rewardDetail:consume(name,event)then
                clearInspectedRelease(input,event)
                return false,'inspected'
            end
            if ctx.cardInspection:consume(box,event) then
                if input then input.released=nil end
                return false,'inspected'
            end
            if Pointer.blocked(ctx.options)then return false end
            if ctx.swallow and (event == nil or event.touchId == nil or event.touchId == ctx.swallow.touch) then
                ctx.swallow = nil
                return false, "swiped"
            end
            local function releasedActionOwned()
                local observed=input and input.observed
                if input and (observed and (not chest or observed==closedBossChest())
                    or ctx.shopPointerOpened and name:match('^shopView/')) then
                    local gesture = input.released
                    local touch = event and event.touchId
                    -- Click follows Up. Keep its original action until consumption, not
                    -- the action currently rebound to this hit area after a render.
                    if not releasedTouchMatches(input, gesture, touch) then return false end
                    input.released = nil
                    if not gesture.action or gesture.action ~= ctx.self.actions[name] then return false end
                end

                return true
            end
            if not releasedActionOwned() then return false, "stale_action" end
            -- Hosts that never send Down retain the click-only/accessibility path.
            return ctx.self:press(name)
        end)
        -- A framed button keeps its dynamic children at their existing paths.
        -- Documented pointer events + SetLocalScale scale the complete face;
        -- Shop/picker cards share gesture ownership without framed-button visuals.
        local function bindFramedInput()
            if (box:GetChild("normal") or name:match("^shopView/card%d+$") or name:match('^pickerView/forgeGrid/card%d+$')
                or name:match("^pickerView/card%d+$")) and ctx.cursor and ctx.cursor.CursorEnter and ctx.cursor.CursorExit
                and ctx.cursor.CursorDown and ctx.cursor.CursorUp and ctx.cursor.CursorEndDrag then
                local function bindPointerFeedback()
                    -- Retain only active touches and the next released click, never a
                    -- history of touch IDs. Render/hide and terminal events clear them.
                    input = {active={},box=box}
                    ctx.buttonInputs[box],ctx.pointerInputs[hit] = input,input
                    local function cancelInput(event)
                        input.active[touchKey(event)] = nil
                        if input.released and input.released.touch == (event and event.touchId) then input.released = nil end
                    end
                    local function visibleAction()
                        local entry = ctx.self.actions[name]
                        local ok, view = ctx.current()
                        if not ok or ctx.self.view.phase ~= view.phase or ctx.self.view.node.complete ~= view.node.complete then
                            ctx.retireAction(entry) return nil
                        end
                        local parent = box
                        while parent do
                            if not parent.visible then ctx.retireAction(entry) return nil end
                            parent = parent.parent
                        end
                        if entry and not ctx.observeAction(entry) then return nil end
                        return entry
                    end
                    local function available()
                        local entry, look = visibleAction(), ctx.buttonLook(box)
                        -- Guarded mandatory-picker cards have no framed-button look.
                        -- Keep the legacy feedback path for all other controls unchanged.
                        local plainPicker = not look and entry and entry.retire and name:match("^pickerView/card%d+$") ~= nil
                        local shopCard = not look and (name:match('^shopView/card%d+$') or name:match('^pickerView/forgeGrid/card%d+$')) ~= nil
                        return entry and entry.enabled and (plainPicker or shopCard or look and look.enabled and not look.selected)
                    end
                    local function owned(event)
                        return ctx.buttonPress and ctx.buttonPress.box == box and ctx.buttonPress.touch == (event and event.touchId)
                    end
                    local function release(event)
                        if not owned(event) then return end
                        ctx.buttonPress = nil
                        if not available() then ctx.buttonHover,ctx.hoverTouch=nil,nil end
                        ctx.paintButton(box)
                    end
                    ctx.listen(hit, ctx.cursor.CursorEnter, function(event)
                        input.enteredTouch=touchKey(event)
                        if not available() or ctx.buttonPress and not owned(event) then return end
                        local previous = ctx.buttonHover
                        ctx.buttonHover,ctx.hoverTouch=box,input.enteredTouch
                        if previous and previous ~= box then ctx.paintButton(previous) end
                        ctx.paintButton(box)
                    end)
                    ctx.listen(hit, ctx.cursor.CursorDown, function(event)
                        input.observed, input.released = true, nil
                        local gesture = {touch=event and event.touchId, action=visibleAction()}
                        input.active[touchKey(event)] = gesture
                        if not available() or ctx.buttonPress then
                            local action = gesture.action
                            local inspect = shopPotion and action and action.poor and not ctx.buttonPress
                            if action and action.observe and not inspect then gesture.action = nil end
                            return
                        end
                        ctx.buttonPress = {box=box,touch=event and event.touchId}
                        ctx.paintButton(box)
                    end)
                    ctx.listen(hit, ctx.cursor.CursorExit, function(event)
                        cancelInput(event)
                        local touch=touchKey(event)
                        if input.enteredTouch==touch then input.enteredTouch=nil end
                        if ctx.buttonPress and not owned(event) then return end
                        if ctx.buttonHover==box and ctx.hoverTouch==touch then ctx.buttonHover,ctx.hoverTouch=nil,nil end
                        if owned(event) then ctx.buttonPress = nil end
                        ctx.paintButton(box)
                    end)
                    ctx.listen(hit, ctx.cursor.CursorUp, function(event)
                        local touchId = touchKey(event)
                        local gesture = input.active[touchId]
                        input.active[touchId] = nil
                        if gesture and gesture.action and gesture.action.observe and not ctx.observeAction(gesture.action) then gesture.action = nil end
                        if gesture then input.released = gesture end
                        release(event)
                    end)
                    ctx.listen(hit, ctx.cursor.CursorEndDrag, function(event)
                        cancelInput(event)
                        if not owned(event) then return end
                        ctx.buttonPress,ctx.buttonHover,ctx.hoverTouch,input.enteredTouch=nil,nil,nil,nil
                        ctx.paintButton(box)
                    end)
                end
                bindPointerFeedback()

            end
        end
        local function bindChestInput()
            local cursor=ctx.cursor
            if not cursor or not cursor.CursorDown or not cursor.CursorUp then return end
            input={active={},box=box}
            -- NodeUI clears active and released presses when the modal covers this page.
            ctx.buttonInputs[box]=input
            ctx.listen(hit,cursor.CursorDown,function(event)
                local flow=closedBossChest()
                if not flow then return end
                input.observed,input.released=flow,nil
                local gesture={touch=event and event.touchId}
                input.active[touchKey(event)]=gesture
                local action=ctx.self.actions[name]
                if action and action.enabled and ctx.current() and not Pointer.blocked(ctx.options)
                    and ctx.observeAction(action) then gesture.action=action end
            end)
            ctx.listen(hit,cursor.CursorUp,function(event)
                local touch=touchKey(event)
                local gesture=input.active[touch]
                input.active[touch]=nil
                if gesture then input.released=gesture end
            end)
            local function cancel(event)
                input.active[touchKey(event)]=nil
                clearInspectedRelease(input,event)
            end
            if cursor.CursorExit then ctx.listen(hit,cursor.CursorExit,cancel) end
            if cursor.CursorEndDrag then ctx.listen(hit,cursor.CursorEndDrag,cancel) end
        end
        if chest then bindChestInput() else bindFramedInput() end
        local function bindRoomGestures()
            if ctx.self.swipeEnabled and ctx.rows[name] then
                local row = ctx.rows[name]
                ctx.listen(hit, ctx.cursor.CursorDown, function(event) ctx.swipeDown(row, event) end)
                ctx.listen(hit, ctx.cursor.CursorUp, ctx.swipeUp)
                if ctx.cursor.CursorEndDrag then ctx.listen(hit, ctx.cursor.CursorEndDrag, ctx.swipeUp) end
            end
            local function bindRoomHover()
                if name:match('^shopView/card%d+$') or name:match('^shopView/relic%d+$') or shopPotion then
                    if ctx.cursor and ctx.cursor.CursorEnter then ctx.listen(hit,ctx.cursor.CursorEnter,function()ctx.shopSelection:enter(name)end) end
                    if ctx.cursor and ctx.cursor.CursorExit then ctx.listen(hit,ctx.cursor.CursorExit,function()ctx.shopSelection:exit(name)end) end
                end
                local function bindRewardInspection()
                    local eventOption=name:match('^eventView/option%d+$')
                    if ctx.cursor and (eventOption or name:match('^treasureView/rewardItem%d+$')) then
                        if ctx.cursor.CursorEnter then ctx.listen(hit,ctx.cursor.CursorEnter,function(event)
                            local _,y=ctx.point(event);ctx.rewardDetail:enter(name,y)
                        end)end
                        if ctx.cursor.CursorExit then ctx.listen(hit,ctx.cursor.CursorExit,function(event)ctx.rewardDetail:exit(name,event)end)end
                        if ctx.cursor.CursorDown then ctx.listen(hit,ctx.cursor.CursorDown,function(event)
                            local press=ctx.buttonPress
                            if eventOption and press and (press.box~=box or press.touch~=(event and event.touchId)) then return end
                            local _,y=ctx.point(event);ctx.rewardDetail:down(name,event,y)
                        end)end
                        if ctx.cursor.CursorUp then ctx.listen(hit,ctx.cursor.CursorUp,function(event)ctx.rewardDetail:up(event)end)end
                        if ctx.cursor.CursorEndDrag then ctx.listen(hit,ctx.cursor.CursorEndDrag,function(event)ctx.rewardDetail:exit(name,event)end)end
                        if eventOption and ctx.cursor.CursorDrag then
                            ctx.listen(hit,ctx.cursor.CursorDrag,function(event)
                                if Pointer.dragged(event,Theme.layout.cardDrag.threshold) then ctx.rewardDetail:exit(name,event) end
                            end)
                        end
                    end
                end
                bindRewardInspection()

            end
            bindRoomHover()

        end
        bindRoomGestures()
        if name:match('^shopView/card%d+$') or name:match('^pickerView/card%d+$')
            or name=='pickerView/before' or name=='pickerView/after' then
            local id=ctx.controlKey(box)
            ctx.cardInspection:bind(box,function()return ctx.inspectCards[id],ctx.self.actions[name] end,ctx.listen)
        end

    end
    ctx.shopSelection:bindOutside(ctx.child('shopDismiss'),ctx.clickEvent,ctx.cursor,ctx.options)
    for _, key in ipairs(ctx.targets) do
        local room=roomTarget(key)
        if not room or not ctx[room..'Deferred'] then bindControl(key) end
    end
    function ctx.bindRoomTargets(room)
        for _,key in ipairs(ctx.targets) do if roomTarget(key)==room then bindControl(key) end end
    end
    function ctx.retireRoomTargets(room)
        for _,key in ipairs(ctx.targets) do
            local binding=roomTarget(key)==room and ctx.actionInputs[key]
            if binding then
                ctx.actionInputs[key],ctx.buttonInputs[binding.box]=nil,nil
                ctx.dispatch[binding.hit],ctx.pointerInputs[binding.hit]=nil,nil
                ctx.forgetButton(binding.box)
                ctx.retireAction(ctx.self.actions[key])
                ctx.self.actions[key]=nil
            end
        end
    end
end
return M
