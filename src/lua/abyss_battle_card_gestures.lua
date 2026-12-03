-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local Theme = require("abyss_theme")
local CardInput = require("abyss_card_input")
local Pointer = require("abyss_pointer_input")
local Combat = require("abyss_combat")
local Viewport = require("abyss_viewport")
local M = {}
local L = Theme.layout
local BROWSE_LIFT = 2 -- 搓牌后提起需 2×threshold 上推（估值，非拷贝）
-- Hand gesture intent: separates a lateral nudge from a throw-to-play.
-- Ported behaviour from mature mobile card games (STS mobile / Hearthstone / Snap):
-- once motion is clearly vertical-dominant upward the gesture locks as "play" and a
-- fast upward flick plays a no-target card on release even short of the drop line.
-- Card rules, energy and targeting stay in CardInput / Combat; this only classifies.
local Intent = {}
-- Canvas units (1280x720). lockRatio: vertical must beat lateral by this factor.
local FLICK = {lockDistance=22, lockRatio=1.4, speed=900, minRise=48, window=0.12}
Intent.FLICK = FLICK
local function F() return FLICK end
M.Intent = Intent
function Intent.sample(g, x, y)
    local now = g.elapsed or 0
    local s = g.intentSamples or {}
    g.intentSamples = s
    s[#s+1] = {t=now, x=x, y=y}
    while #s > 12 do table.remove(s, 1) end
    local dx, dy = x - g.sx, y - g.sy
    local f = F()
    if not g.playIntent and dy >= f.lockDistance and dy >= math.abs(dx)*f.lockRatio then
        g.playIntent = true
    end
end
-- Upward velocity (canvas px/s) over the recent window, plus rise from the press point.
function Intent.velocity(g)
    local s = g.intentSamples
    if not s or #s < 2 then return 0, 0 end
    local last, f = s[#s], F()
    local first = s[1]
    for i = #s-1, 1, -1 do
        if last.t - s[i].t > f.window then break end
        first = s[i]
    end
    -- Several native events can arrive inside one frame; treat that as one 60 Hz frame.
    local span = math.max(last.t - first.t, 1/60)
    return (last.y - first.y)/span, (last.x - first.x)/span
end
-- x, y: the release point. It joins the velocity window, and a release past the
-- drop ceiling (top bar / off canvas) or off the sides is never upgraded to a play.
-- Fast vertical-dominant throw, or a locked play intent still moving up decisively.
function Intent.thrown(g)
    local f = F()
    local vy, vx = Intent.velocity(g)
    local rise = (g.y or g.sy) - g.sy
    if vy >= f.speed and rise >= f.minRise and vy >= math.abs(vx)*f.lockRatio then return true end
    return g.playIntent == true and vy >= f.speed*0.6 and rise >= f.minRise*1.5
end
local function releaseOutside(g, x, y)
    return g.dropEnd and y >= g.dropEnd or g.width and math.abs(x) > g.width/2 or g.height and math.abs(y) > g.height/2
end
function Intent.flick(g, x, y)
    if g.cancelled or g.aiming or not g.sx then return false end
    if x and y then
        if releaseOutside(g, x, y) then return false end
        Intent.sample(g, x, y)
        g.x, g.y = x, y
    end
    return Intent.thrown(g)
end
-- Explicit ports preserve the approved implementation without a shared constructor closure.
function M.install(owner, ownership, host, dependencies)
    local updateCarry
    local function point(event)
        if not event or type(event.GetUIPos) ~= "function" then return end
        local x,y = event:GetUIPos()
        local width,height = owner.canvasWidth or Theme.canvas.base[1],owner.canvasHeight or Theme.canvas.base[2]
        local sx,sy,invalid = Viewport.toStage(x,y,width,height)
        if invalid then return nil,nil,true end
        if sx and sy then return sx,sy end
    end
    local function retireInterruptedPress(event)
        local potion=owner.potionAim
        if potion and potion.moving and potion.touch==(event and event.touchId) then
            dependencies.cancelPotionAim();dependencies.cancelPotionInputs();owner.suppressClick=true;owner:render();return true
        end
        local g = owner.gesture
        if not g or g.touch ~= (event and event.touchId) then return false end
        -- Another Down from the same pointer starts a new physical sequence.
        -- Its previous Up may have been lost outside the native hit surface.
        -- A different touch must never steal a live drag.
        g.input.held, g.input.released = nil, nil
        owner.gesture, owner.carry, owner.selected = nil, nil, nil
        owner.hover, owner.handHover, owner.help = nil, nil, nil
        owner.suppressClick = true
        if g.moving and not host.cardView.refreshRetiredDrag(g) then owner:render() end
        return true
    end
    local function reclaimPointer(event)
        if owner.active and not owner.busy and not owner.gesture and event and event.touchId == ownership.releasedDragTouch then
            ownership.releasedDragTouch = nil -- a new physical sequence owns this touch again
        end
        if not owner.gesture then owner.suppressClick = false end
    end
    local function repaintDismissed(handFocus,presentationOnly)
        if handFocus then return owner:renderDetailsOnly(false,true) end
        owner:render(presentationOnly)
    end
    local function closeRead(event)
        local press=owner.info and owner.info.press
        if not press then return false end
        if press.touch~=(event and event.touchId) then return true end
        local _,_,handFocus=dependencies.closeInfo()
        repaintDismissed(handFocus,true)
        return false
    end
    local function foreignPotionDrag(event)
        local aim=owner.potionAim
        return aim and aim.moving and aim.touch~=(event and event.touchId)
    end
    local function retireStalePotionAim(event)
        if not owner.active or owner.busy or not owner.potionAim or dependencies.aimReady(owner.potionAim) then return false end
        dependencies.cancelPotionAim("药水瞄准已失效，已取消；请重新选择药水。")
        owner.swallow = {touch = event and event.touchId}
        owner:render()
        return true
    end
    local function prepareDown(event)
        -- The popup owns dismissal as well as Use/Discard. A lower native
        -- callback must not close it before its own action receives this Down.
        if owner.potionMenu or foreignPotionDrag(event) or closeRead(event) then return true end
        retireInterruptedPress(event)
        ownership.pointerObserved = true
        owner.help=nil
        reclaimPointer(event)
        owner.swallow = nil
        if owner.gesture then return false end
        -- A changed potion context cancels; a refreshed actor needs a new Down.
        if retireStalePotionAim(event) then return true end
        local closed,automaticCard,handFocus=dependencies.closeInfo()
        if closed and not automaticCard then
            owner.swallow = {touch = event and event.touchId}
            repaintDismissed(handFocus)
            return true
        end
        if handFocus then owner:renderDetailsOnly(false,true) end
        return false
    end
    local function down(event, keepPowerTip)
        if not keepPowerTip then owner:closePowerTip() end
        return prepareDown(event)
    end
    local function swallowed(event)
        owner:closePowerTip()
        if owner.potionMenu or owner.info and owner.info.press then return true end
        local swallow = owner.swallow
        if swallow and swallow.touch == (event and event.touchId) then owner.swallow = nil return true end
        local closed,automaticCard,handFocus=dependencies.closeInfo()
        if closed and not automaticCard then repaintDismissed(handFocus);return true end
        if handFocus then owner:renderDetailsOnly(false,true) end
        return false -- automatic card hover preserves this click
    end
    local function renderAimChange(g,valid,target,aiming)
        if not host.cardView.refreshAim or not host.cardView.refreshAim(g,valid,target,aiming)then owner:render()end
    end
    local function renderCardMotion(g)
        if not g.drawn then
            owner.selectionEpoch = (owner.selectionEpoch or 0) + 1
            g.generation = owner.selectionEpoch
        end
        owner.suppressClick,owner.selected = true,g.uid
        local valid, target, aiming = dependencies.dragTarget(g)
        if g.cancelled then
            g.input.held, g.input.released = nil, nil
            ownership.releasedDragTouch = g.touch
            owner.gesture, owner.selected, owner.hover, owner.handHover, owner.suppressClick = nil, nil, nil, nil, g
            owner:render(); return
        end
        if g.drawnValid ~= valid or g.drawnTarget ~= target or g.drawnAiming ~= aiming then
            renderAimChange(g,valid,target,aiming)
        else host.cardView.renderDrag(valid, target, aiming, true) end
    end
    -- Short EMA of finger velocity, kept on the gesture for a later fling port.
    local function sampleVelocity(g, x, y)
        local now = os.clock()
        local dt = now-(g.t or now)
        if dt > 0 then
            g.vx = (g.vx or 0)*0.6 + (x-g.x)/dt*0.4
            g.vy = (g.vy or 0)*0.6 + (y-g.y)/dt*0.4
        end
        g.t = now
    end
    -- 搓牌：Clash Royale 式“指下最近一张”。横向主导的按住滑动只换悬停牌，
    -- 不进入出牌拖拽；只有相对当前牌向上主导的位移才提起该牌。
    local function nearestSlot(count, x)
        local spacing = Viewport.handSpacing(count, owner.handWidthExtra)
        if spacing == 0 then return 1 end
        local index = math.floor(x/spacing + (count-1)/2 + 0.5)
        return math.max(0, math.min(count-1, index)) + 1
    end
    local function retargetHover(g, x)
        local hand = g.battle.hand
        local slot = nearestSlot(#hand, x)
        local instance = hand[slot]
        if instance and slot ~= g.slot then
            g.slot, g.uid, g.origin = slot, instance.uid, owner.cardPositions[instance.uid]
            g.bx = x
        end
        if owner.hover == g.slot then return end
        owner.hover = g.slot
        owner.handHover = {run=g.run,battle=g.battle,turn=g.battle.turn,slot=g.slot,uid=g.uid,generation=g.generation}
        if host.cardView.refreshHover()then return end
        owner:render(true)
    end
    local function startBrowse(g, x, y)
        local ax, ay = math.abs(x-g.sx), math.abs(y-g.sy)
        -- 横向先过阈值且仍在手牌带才算搓牌；竖直/斜上仍走原 8px 拖拽。
        if ax < L.cardDrag.threshold or ax <= ay or y > L.hand.y + L.card.size[2]/2 then return false end
        g.browsing, g.browsed, g.bx, g.by = true, true, x, y
        return true
    end
    local function liftBrowse(g, x, y)
        local dy = y-g.by
        -- 离开手牌带，或相对当前牌向上主导：交给原拖拽/出牌流程
        if y <= L.hand.y + L.card.size[2]/2 and (dy < L.cardDrag.threshold*BROWSE_LIFT or dy <= math.abs(x-g.bx)) then return false end
        g.browsing, g.sx, g.sy = nil, g.bx, g.by
         g.intentSamples, g.playIntent = nil, nil
        owner.hover, owner.handHover = nil, nil
        return true
    end
    local function browseHand(g, x, y)
        if g.moving or g.phase ~= "combat" or not g.battle then return false end
        if not g.browsing and not startBrowse(g, x, y) then return false end
        if liftBrowse(g, x, y) then return false end
        if y < g.by then g.by = y end -- 以最低点为上推基准，下压不累计
        retargetHover(g, x)
        return true
    end
    local function move(event, input)
        if owner.potionAim and owner.potionAim.moving and dependencies.movePotion then return dependencies.movePotion(event,input) end
        local g = owner.gesture
        if not g or not event or event.touchId ~= g.touch then return end
        -- A reused touch ID does not transfer ownership between card controls.
        -- The overlay may continue only the current held gesture and card UID.
        if input and input ~= g.input or g.input.held ~= g or not dependencies.cardReady(g) then return end
        local x,y = point(event)
        if not x then return end
        sampleVelocity(g,x,y)
        g.x,g.y = x,y
        if browseHand(g,x,y) then return end
        Intent.sample(g, x, y)
        if (x-g.sx)^2+(y-g.sy)^2 >= L.cardDrag.threshold^2 then g.moving = true end
        if g.moving then renderCardMotion(g) end
    end
    updateCarry = function()
        local g = owner.carry
        if not g then return end
        if not dependencies.cardReady(g) or owner.selected ~= g.uid then owner:render(); return end
        if not host.platform.cursorPosition or g.touchScreen then return end
        local x,y = point({GetUIPos=host.platform.cursorPosition})
        if not x or x == g.x and y == g.y then return end
        g.x,g.y = x,y
        local valid,target,aiming = dependencies.dragTarget(g)
        if g.cancelled then
            owner.carry,owner.selected,owner.hover,owner.handHover = nil,nil,nil,nil
            owner:render()
        elseif g.drawnValid ~= valid or g.drawnTarget ~= target or g.drawnAiming ~= aiming then
            renderAimChange(g,valid,target,aiming)
        else host.cardView.renderDrag(valid,target,aiming,true) end
    end
    local function releaseCardTap(event, input, ended)
        local touch = event and event.touchId
        -- Missing/invalid coordinates disable dragging, not ordinary C-mode.
        local held = input and input.held
        if held and held.touch == touch then
            if owner.help and owner.help.card == held then owner.help = nil end
            input.held = nil
            input.released = not ended and dependencies.cardReady(held) and held or nil
        elseif ended and input and input.released and input.released.touch == touch then
            input.released = nil
        end
    end
    -- A clear upward throw plays a no-target card even short of the drop line,
    -- instead of snapping back like a sideways nudge through the hand.
    local function releaseAction(g, x, y, valid)
        local action = x and CardInput.release(g, valid) or 'cancel'
        if not x or action == 'play' or g.aiming or g.phase ~= "combat" or not g.battle then return action end
        if Intent.flick(g, x, y) and dependencies.cardReady(g) and Combat.canPlay(g.battle, g.uid, nil) == true then
            return 'play', true
        end
        return action
    end
    local function finishReleaseAction(action,target)
        -- playSelected retains its mandatory busy preflight. The drawn pose was
        -- already published by renderDrag; an extra nonbusy full render adds no state.
        if action=='play' and Theme.presentationProfile=='official-assets-first' then owner:playSelected(target);return end
        owner:render()
        if action=='play' then owner:playSelected(target) else dependencies.notice("") end
    end
    local function finishCardRelease(g, event, ended)
        local x, releaseY = point(event)
        local valid,target = false,nil
        if x and g.moving then valid,target = dependencies.dragTarget(g) end
        owner.gesture = nil -- consume before invoking the command or any rendering callback
        if not g.moving then
            -- 纯横向搓牌松手：保留悬停，不触发 C 模式选牌。
            if g.browsed then g.input.released, owner.suppressClick = nil, true; owner:render(true); return end
            g.input.released = not ended and g or nil
            return
        end
        g.input.released = nil
        local action, flicked = releaseAction(g, x, releaseY, valid)
        if flicked then target = nil end
        owner.carry = (action == 'target' or action == 'carry') and g or nil
        -- Keep the trailing Click bound to this drag, not a persistent global lock.
        ownership.releasedDragTouch = g.touch
        owner.suppressClick,owner.selected = g,action ~= 'cancel' and g.uid or nil
        finishReleaseAction(action,target)
    end
    local function releaseRead(event,input,ended)
        local info=owner.info
        local press=info and info.press
        if not press then return false end
        if press.touch==(event and event.touchId) and (not input or input==press.input) then
            ownership.releasedDragTouch=press.touch
            local closed,_,handFocus=dependencies.closeInfo()
            if not closed then return true end
            if ended or Pointer.dragged(event,L.cardDrag.threshold) or not owner:openOverflowCard(info) then
                if info.kind=='card' then owner:renderCardReadClose(info,handFocus) else owner:render(true) end
            end
        end
        return true
    end
    local function release(event, input, ended)
        if owner.potionAim and owner.potionAim.moving and dependencies.releasePotionDrag then return dependencies.releasePotionDrag(event,input) end
        local g = owner.gesture
        local touch = event and event.touchId
        if not g and releaseRead(event,input,ended) then return end
        if not g then releaseCardTap(event, input, ended) return end
        if touch ~= g.touch or input and input ~= g.input then return end
        if owner.help and owner.help.card == g then owner.help = nil end
        -- Stationary taps must keep their binding through Up until Click, too.
        if not dependencies.cardReady(g) then
            g.input.held = nil
            g.input.released = nil
            owner.gesture, owner.selected, owner.suppressClick = nil, nil, true
            owner:render()
            return
        end
        move(event, input)
        g.input.held = nil
        -- move/render may have cancelled a gesture belonging to an old battle.
        if owner.gesture ~= g then return end
        finishCardRelease(g, event, ended)
    end
    function owner.cancelAim(_)
        local closed,_,handFocus=dependencies.closeInfo()
        if closed then
            repaintDismissed(handFocus)
            return true
        end
        if owner.selected or owner.potionAim then
            local movingAim=owner.potionAim and owner.potionAim.moving and owner.potionAim
            dependencies.cancelPotionAim();owner.selected,owner.carry,owner.hover=nil,nil,nil;owner.suppressClick=movingAim or false
            if movingAim then ownership.releasedDragTouch=movingAim.touch end
            owner.selectionEpoch=(owner.selectionEpoch or 0)+1
            dependencies.cancelCardInputs();dependencies.cancelActionInputs();dependencies.notice("");dependencies.refresh()
            return true
        end
        if owner.run and owner.run.phase=="reward" and owner.rewardScreen=="cards" then
            dependencies.rewardScreen("list");dependencies.refresh();return true
        end
        return false
    end

    return {
        point=point, retireInterruptedPress=retireInterruptedPress, down=down, swallowed=swallowed, move=move,
        updateCarry=updateCarry, releaseCardTap=releaseCardTap, finishCardRelease=finishCardRelease, release=release
    }
end
return M
