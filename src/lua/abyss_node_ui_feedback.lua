local Theme = require("abyss_theme")
local RoomMotion = require('abyss_node_ui_motion')
local RoundedButton = require('abyss_rounded_button')
local RewardDetail = require('abyss_node_ui_reward_detail')
local C = Theme.color
local layout = Theme.layout.nativeNode
local M = {}

local function currentNodeFlow(ui)
    if ui.run then return ui.run.nodeFlow end
end

-- Every native lookup or write can return after its button owner has retired.
-- Keep one ownership check across the complete paint, including nested chrome.
local Paint = {}
Paint.__index = Paint
function Paint:current(control)
    return self.owns() and self.ctx.nativeAlive(control)
end
function Paint:child(box,name)
    if not self:current(box) then return end
    local child=box:GetChild(name)
    if self:current(box) and self:current(child) then return child end
end
function Paint:page(name)
    local page=self:child(self.ctx.root,name)
    if self:current() then return assert(page,'missing node UI control '..name) end
end
function Paint:children(box)
    if not self:current(box) then return end
    local children=box:GetChildren()
    if self:current(box) then return children end
end
function Paint:show(control,visible)
    if not self:current(control) then return false end
    control:SetVisible(visible)
    return self:current(control)
end
function Paint:colour(control,key,token)
    if not self:current(control) then return false end
    if not self.ctx.options.color then return true end
    local ink=self.ctx.options.color(token.r,token.g,token.b,token.a)
    if not self:current(control) then return false end
    control[key]=ink
    return self:current(control)
end
function Paint:tint(control,token) return self:colour(control,'imageColor',token) end
function Paint:ink(control,token) return self:colour(control,'fontColor',token) end

local function showNeowMaterials(box,active,paint)
    for _,name in ipairs({'v25BaseMaterial','v25StateChrome','v25Corner0_0','v25Corner0_1','v25Corner1_0','v25Corner1_1'})do
        local part=paint:child(box,name)
        if part and not paint:show(part,not active) then return false end
    end
    return paint:current()
end

local function paintNeowFace(box,chrome,look,hover,pressed,paint)
    for _,name in ipairs({'border','normal','hover','pressed','disabled','selected'})do
        if not paint:show(paint:child(box,name),false) then return false end
    end
    local token=layout.event.neow.stsChoice
    local face=not look.enabled and token.disabled or pressed and token.pressed or hover and token.hover or token.face
    local parts=paint:children(paint:child(chrome,'face'))
    if not parts then return false end
    for _,part in ipairs(parts)do
        if not paint:tint(part,face) then return false end
    end
    return paint:current()
end

local function neowChoiceChrome(ctx,box,look,hover,pressed,paint)
    local chrome=paint:child(box,'stsNeowChrome')
    if not chrome then return paint:current() end
    -- Hiding/resetting the page also runs after navigation retires its Run.
    local flow=currentNodeFlow(ctx.self)
    local active=flow and flow.event and flow.event.id=='neow'
    if not paint:show(chrome,active==true) or not showNeowMaterials(box,active,paint) then return false end
    if not active then return paint:current() end
    return paintNeowFace(box,chrome,look,hover,pressed,paint)
end

local function paintRoundedButton(ctx,box,look,hover,pressed,paint)
    local chrome=paint:child(box,'roundedButton')
    if not chrome then return paint:current() end
    local neow=paint:child(box,'stsNeowChrome')
    if not paint:show(chrome,not neow or not neow.visible) then return false end
    for _,state in ipairs({'border','normal','hover','pressed','disabled','selected'})do
        if not paint:show(paint:child(box,state),false) then return false end
    end
    local palette=Theme.officialAssets.roundedButtonPalettes.neutral
    local state=not look.enabled and 'disabled' or pressed and 'pressed' or hover and 'hover'
        or (look.primary or look.selected) and 'emphasized' or 'normal'
    RoundedButton.paint(chrome,palette[state],ctx.options.color,paint.owns)
    return paint:current()
end

local function referenceCamp(ctx,box,paint)
    local reference,camp=layout.camp.reference,paint:page('campView')
    if not reference or box.parent~=camp then return paint:current() end
    local rest,forge=paint:child(camp,'rest'),paint:child(camp,'forge')
    if not paint:current() then return false end
    local focus=ctx.buttonHover==forge or ctx.buttonPress and ctx.buttonPress.box==forge
    return paint:show(paint:child(rest,'description'),not focus)
        and paint:show(paint:child(forge,'description'),focus==true)
        and paint:tint(paint:child(box,'border'),box==rest and reference.restEdge or reference.forgeEdge)
        and paint:tint(paint:child(box,'hover'),box==rest and reference.restHover or reference.forgeHover)
end

local function referenceShop(box,look,hover,paint)
    if layout.shop.referenceBareGoods and paint:child(box,'v25BareGoods') then
        for _,state in ipairs({'normal','hover','pressed','disabled','selected'})do
            if not paint:show(paint:child(box,state),false) then return false end
        end
        if not paint:show(paint:child(box,'v25GoodsFocus'),hover or look.selected==true) then return false end
    end
    if layout.shop.referenceRemovalBorder and box==paint:child(paint:page('shopView'),'removal') then
        return paint:tint(paint:child(box,'border'),layout.shop.referenceRemovalBorder)
    end
    return paint:current()
end

local function referenceCaption(ctx,box,look,buttons,paint)
    local label=paint:child(box,'label')
    if not label then return paint:current() end
    local palette=box.parent==ctx.root and buttons.flag or buttons.choice
    return paint:tint(paint:child(box,'hover'),palette.hover)
        and paint:tint(paint:child(box,'pressed'),palette.pressed)
        and paint:ink(label,look.enabled and buttons.ink or buttons.disabledInk)
end

local function referenceChrome(ctx,box,look,hover,paint)
    local reference=layout.event.reference
    if reference and box.parent==paint:page('eventView') then
        if not paint:tint(paint:child(box,'hover'),reference.hover)
            or not paint:tint(paint:child(box,'pressed'),reference.pressed)
            or not paint:tint(paint:child(box,'border'),hover and reference.hoverBorder or reference.border) then return false end
    end
    local buttons=layout.referenceButtons
    if not buttons then return paint:current() end
    return referenceCaption(ctx,box,look,buttons,paint)
        and referenceCamp(ctx,box,paint) and referenceShop(box,look,hover,paint)
end

local function paintButtonLabel(box,look,pressed,paint)
    local label=paint:child(box,'label')
    if not label then return paint:current() end
    if not paint:ink(label,not look.enabled and C.textMuted or pressed and C.buttonPressedText
        or look.selected and C.goldBright or look.primary and C.textOnLight or C.goldBright) then return false end
    -- The official material stays dark in every state.
    if Theme.presentationProfile=='official-assets-first' then
        return paint:ink(label,look.enabled and Theme.officialAssets.buttonInk or C.textMuted)
    end
    return paint:current()
end

local function paintButtonFrame(box,look,hover,pressed,paint)
    return paint:tint(paint:child(box,'hover'),look.primary and C.goldBright or C.buttonHover)
        and paint:tint(paint:child(box,'pressed'),C.buttonPressedFill)
        and paint:tint(paint:child(box,'border'),look.selected and C.goldBright or not look.enabled and C.line
            or (pressed or hover or look.primary) and C.goldBright or C.gold)
        and paintButtonLabel(box,look,pressed,paint)
end

local function showButtonState(box,look,hover,pressed,paint)
    return paint:show(paint:child(box,'normal'),look.enabled and not look.selected and not pressed and not hover)
        and paint:show(paint:child(box,'hover'),hover==true)
        and paint:show(paint:child(box,'pressed'),pressed==true)
        and paint:show(paint:child(box,'disabled'),not look.enabled)
        and paint:show(paint:child(box,'selected'),look.selected==true)
end

-- Installs the feedback responsibility on one node UI instance.
function M.install(ctx)
    ctx.buttonLooks,ctx.buttonHover,ctx.buttonPress={},nil,nil

    function ctx.paintButton(box)
        local look=ctx.buttonLooks[box]
        if not look or not ctx.nativeAlive(box) then return end
        local enabled=look.enabled and not look.selected
        local pressed=enabled and ctx.buttonPress and ctx.buttonPress.box==box
        local hover=enabled and ctx.buttonHover==box and not pressed
        local function owned()
            return ctx.buttonLooks[box]==look and ctx.nativeAlive(box)
        end
        local paint=setmetatable({ctx=ctx,owns=owned},Paint)
        if not showButtonState(box,look,hover,pressed,paint)
            or not paintButtonFrame(box,look,hover,pressed,paint)
            or not referenceChrome(ctx,box,look,hover,paint)
            or not neowChoiceChrome(ctx,box,look,hover,pressed,paint)
            or not paintRoundedButton(ctx,box,look,hover,pressed,paint) then return end
        local scale=pressed and layout.buttonStates.pressedScale or layout.buttonStates.normalScale
        box:SetLocalScale(scale,scale,1)
    end

    ctx.buttonInputs, ctx.actionInputs, ctx.inputBoxes = {}, {}, {}

    function ctx.retireInput(hit)
        local box=ctx.inputBoxes[hit]
        local input=box and ctx.buttonInputs[box]
        if input then input.active,input.released,input.enteredTouch={},nil,nil end
        if ctx.buttonHover==box then ctx.buttonHover,ctx.hoverTouch=nil,nil end
        if ctx.buttonPress and ctx.buttonPress.box==box then ctx.buttonPress=nil end
        if ctx.self.inspectPress and ctx.self.inspectPress.box==box then ctx.self.inspectPress=nil end
    end

    function ctx.retireAction(entry)
        if not entry or not entry.observe then return end
        if entry.retire then entry.retire() end
        for _, input in pairs(ctx.buttonInputs) do
            for _, gesture in pairs(input.active) do if gesture.action == entry then gesture.action = nil end end
            if input.released and input.released.action == entry then input.released.action = nil end
        end
    end

    function ctx.retireActions()
        for _,entry in pairs(ctx.self.actions) do
            if entry.retire then entry.retire() end
        end
    end

    function ctx.observeAction(entry)
        if not entry.observe or entry.observe() then return true end
        ctx.retireAction(entry)
        return false
    end

    function ctx.observeGesture(input,gesture)
        local entry=gesture and gesture.action
        if entry and (entry~=ctx.self.actions[input.key] or not ctx.observeAction(entry)) then
            gesture.action=nil
        end
    end

    ctx.inspectCards={}


    ctx.roomMotion = RoomMotion.new(ctx.self,ctx.child,ctx.options,ctx.scenery)

    ctx.rewardDetail=RewardDetail.new(ctx.self,ctx.child('treasureView'):GetChild('details'),ctx.options)

    ctx.swipe, ctx.swallow = nil, nil

    function ctx.clearGestures()
        ctx.buttonHover, ctx.hoverTouch, ctx.buttonPress, ctx.swipe, ctx.swallow = nil, nil, nil, nil, nil
        ctx.self.inspectPress=nil
        for _, input in pairs(ctx.buttonInputs) do input.active, input.released, input.enteredTouch = {}, nil, nil end
    end

    function ctx.resetButtons(onlyActive)
        local hover, press = ctx.buttonHover, ctx.buttonPress
        ctx.clearGestures()
        ctx.rewardDetail:reset()
        if onlyActive then
            if hover then ctx.paintButton(hover) end
            if press and press.box~=hover then ctx.paintButton(press.box) end
            return
        end
        for box in pairs(ctx.buttonLooks) do ctx.paintButton(box) end
    end

    function ctx.state(box, enabled, selected, primary)
        ctx.buttonLooks[box] = {enabled=enabled == true, selected=selected == true, primary=primary == true}
        ctx.paintButton(box)
    end
end
return M
