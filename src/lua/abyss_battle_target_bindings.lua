-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local Combat = require("abyss_combat")
local Actors = require("abyss_actor")
local Pointer = require('abyss_pointer_input')
local M = {}
local function needsTarget(state, instance)
    -- Ask the core to validate the same card with and without a target.
    local _, reason = Combat.canPlay(state, instance.uid, nil)
    return reason == "invalid_target"
end
local function bindEnemyHover(owner,host,control,entryAt)
    local touchScreen=host.platform and host.platform.touchScreen
    if not touchScreen or not host.cursor.CursorEnter or not host.cursor.CursorExit then return end
    control:AddCursorEventListener(host.cursor.CursorEnter,function()
        if touchScreen() or Pointer.blocked(host.platform) or owner.selected or owner.gesture
            or owner.carry or owner.potionAim or owner.potionMenu then return end
        local entry=entryAt()
        if entry and control.visible~=false then
            return owner:openHelp({index=entry.index,powerTips=true},control,true)
        end
    end)
end

local function closeEnemyHover(owner,dependencies,control)
    if owner:dismissEnemyHelp(control) then return end
    local info=owner.info
    if info and info.source==control and info.transient then
        dependencies.closeInfo(true)
        owner:renderDetailsOnly()
    end
end

-- Explicit ports preserve the approved implementation without a shared constructor closure.
function M.install(owner, ownership, host, dependencies)
    local bound=setmetatable({}, {__mode="k"})
    local function bindEnemyControl(screenSlot,box)
        -- A preceding native registration may synchronously retire this surface.
        if host.monsterSurfaces and host.monsterSurfaces:control(screenSlot)~=box then return end
            if bound[box] then return end
            local control, input = box:GetChild("hit"), {}
            local manager=host.monsterSurfaces
            local captured=manager and manager:entry(screenSlot)
            local actorId=captured and captured.id
            local boundRun,boundBattle=owner.run,owner.run and owner.run.combat
            local function entryAt()
                if input.retired or box.alive==false then return end
                if manager then
                    if host.monsterSurfaces~=manager or manager:control(screenSlot)~=box
                        or owner.run~=boundRun or not boundRun or boundRun.combat~=boundBattle then return end
                    local entry=manager:entry(screenSlot)
                    local current=entry and boundBattle.enemies[entry.index]
                    if entry and entry.id==actorId and current and current.id==actorId then return entry end
                    return
                end
                return dependencies.enemyAt(screenSlot)
            end
            assert(not manager or captured,"dynamic enemy must be published before binding")
            input.control=control
            bound[box]=input
            ownership.enemyInputs[screenSlot] = input
            -- Preview ownership is separate from owner.target (which defaults to 1).
            -- Reuse the same selection/turn/actor checks as the eventual command.
            local function previewEnemy(token)
                local entry=entryAt()
                if not entry or not Actors.isActive(token.aimActor) or not token.uid or token.aim or not dependencies.enemyReady(token) then return end
                local selected
                for _,card in ipairs(token.battle.hand)do if card.uid==token.uid then selected=card end end
                if not selected or not needsTarget(token.battle,selected) then return end
                token.previewReady=function()
                    if owner.gesture or not entryAt() or not dependencies.enemyReady(token)
                        or token.battle.enemies[token.aimSlot]~=token.aimActor
                        or not Actors.isActive(token.aimActor) then return false end
                    return input.held==token or input.released==token
                end
                owner.cardAim=token
                owner:render()
            end
            local function selectedCard()
                local battle = owner.run and owner.run.combat
                for _, instance in ipairs(battle and battle.hand or {}) do
                    if instance.uid == owner.selected then return instance end
                end
            end
            local function inspectEnemy(target, current)
                local device=host.platform and host.platform.touchScreen
                if device and not device() and not owner:canPinPowerTips(control) then return false end
                if Actors.isActive(current) then owner.target = target end
                return owner:openHelp({index=target,powerTips=true},control,false)
            end
            local function targetAt(event,battle,fallback)
                if not dependencies.point then return fallback end
                local x,y,outside=dependencies.point(event)
                if outside then return end
                if not x then return fallback end
                return dependencies.enemyTargetAt(battle,x,y)
            end
            local function clearCardAim(token)
                if token and owner.cardAim == token then owner.cardAim = nil; owner:render() end
            end
            local function commitEnemy(event,battle,entry,released,potion)
                local fallback=entry.index
                if released then fallback=released.aimSlot end
                local target=targetAt(event,battle,fallback)
                local current=target and battle.enemies[target]
                if not Actors.isActive(current) or released and released.aimActor~=current then
                    clearCardAim(released)
                    return false
                end
                owner.target=target
                if potion then return owner:commitPotion(potion.slot,target) end
                return owner:playSelected(target)
            end
            local function chooseEnemy(event,released)
                local entry=entryAt()
                if not entry then return false end
                local battle=owner.run and owner.run.combat
                local current=battle and battle.enemies[entry.index]
                -- Transactions can replace actor tables before native surfaces repaint.
                if not Actors.isPresent(current) or current.id~=entry.id then return false end
                if owner.potionAim or owner.active and not owner.busy and owner.run.phase=="combat" then
                    local selected=selectedCard()
                    local potion=owner.potionAim
                    if not potion and not (selected and needsTarget(battle,selected)) then
                        return inspectEnemy(entry.index,current)
                    end
                    return commitEnemy(event,battle,entry,released,potion)
                end
            end
            if not entryAt() then return end
            control:AddCursorEventListener(host.clickEvent, function(event)
                if not entryAt() or Pointer.blocked(host.platform)then return false end
                if not owner:canPinPowerTips(control) and dependencies.swallowed(event) then
                    -- Dismissal consumes this pointer too, but cannot consume a
                    -- newer token owned by a different touch on the same actor.
                    dependencies.discardEnemyPointer(input,event)
                    return
                end
                local released
                if ownership.enemyPointerObserved then
                    -- Existing enemy hosts may send Down/Click without Up. Both
                    -- forms consume the same actor-bound, one-shot ownership.
                    released = input.released or input.held
                    if not released or released.touch ~= (event and event.touchId) then return end
                    input.held, input.released = nil, nil
                    if not dependencies.enemyReady(released) then clearCardAim(released); return end
                end
                if not dependencies.consumeReleasedDragClick(event) and not owner.suppressClick and not owner.gesture then return chooseEnemy(event,released) end
                clearCardAim(released)
            end)
            if not entryAt() then return end
            local function bindPointer()
                control:AddCursorEventListener(host.cursor.CursorDown, function(event)
                    if not entryAt() then return false end
                    ownership.enemyPointerObserved = true
                    local token = input.held or input.released
                    if token and dependencies.enemyReady(token) and token.touch ~= (event and event.touchId) then return end
                    local dismissed = not owner:canPinPowerTips(control) and dependencies.down(event)
                    input.held, input.released = nil, nil
                    if dismissed then return end
                    local run, battle = owner.run, owner.run and owner.run.combat
                    local entry=entryAt()
                    local actor=entry and entry.actor
                    if not actor then return end
                    local g = {slot=entry.index,screenSlot=screenSlot, actor=actor, run=run, battle=battle,
                        uid=owner.selected, selectionEpoch=owner.selectionEpoch,aim=owner.potionAim,
                        turn=battle.turn, touch=event and event.touchId}
                    if dependencies.enemyReady(g) then
                        g.aimSlot=targetAt(event,battle,entry.index)
                        g.aimActor=g.aimSlot and battle.enemies[g.aimSlot]
                        input.held = g
                        previewEnemy(g,false)
                    end
                end)
                if not entryAt() then return end
                local function retireAim(token)
                    if owner.cardAim == token then owner.cardAim = nil; owner:render() end
                    if dependencies.cancelPotionAim("已取消药水瞄准。") then owner:render() end
                end
                local function releaseEnemy(event, ended)
                    if not entryAt() then return false end
                    ownership.enemyPointerObserved = true
                    local touch, held = event and event.touchId, input.held
                    if held and held.touch == touch then
                        input.held = nil
                        if ended then retireAim(held)
                        elseif not (event and event.dragging) and dependencies.enemyReady(held) then
                            if targetAt(event,held.battle,held.aimSlot)~=held.aimSlot then
                                held.aimActor=nil
                                if owner.cardAim==held then owner.cardAim=nil;owner:render() end
                            end
                            input.released = held
                        end
                    elseif ended and input.released and input.released.touch == touch then
                        local released = input.released
                        input.released = nil
                        retireAim(released)
                    end
                end
                if not entryAt() then return end
                bindEnemyHover(owner,host,control,entryAt)
                if not entryAt() then return end
                if host.cursor.CursorExit then
                    control:AddCursorEventListener(host.cursor.CursorExit,function(event)
                        closeEnemyHover(owner,dependencies,control)
                        local aim=owner.cardAim
                        if aim and aim.touch==(event and event.touchId) and (aim==input.held or aim==input.released) then
                            owner.cardAim=nil;owner:render()
                        end
                    end)
                end
                if not entryAt() then return end
                control:AddCursorEventListener(host.cursor.CursorUp, releaseEnemy)
                if not entryAt() then return end
                control:AddCursorEventListener(host.cursor.CursorEndDrag, function(event) releaseEnemy(event, true) end)
            end
            if owner.dragEnabled then bindPointer() end
    end
    local function unbindEnemyControl(screenSlot,box)
        local input=bound[box]
        if not input then return end
        input.retired=true;input.held=nil;input.released=nil
        if owner.info and owner.info.source==input.control then owner.info=nil end
        if ownership.enemyInputs[screenSlot]==input then ownership.enemyInputs[screenSlot]=nil end
        bound[box]=nil
    end
    local function bindEnemyControls()
        if host.monsterSurfaces then return end
        for i=1,5 do bindEnemyControl(i,dependencies.child("enemy"..i)) end
    end
    local function helpActorReady(token,run)
        local spec=token.spec
        local actor=spec.index==0 and run.combat.player or run.combat.enemies[spec.index]
        if spec.controlBox and (not host.monsterSurfaces
            or host.monsterSurfaces:control(spec.screenSlot)~=spec.controlBox) then return false end
        return actor==token.actor and Actors.isPresent(token.actor)
            and (not spec.screenSlot or dependencies.sameEnemySlot(spec.screenSlot,token.actor,run.combat))
    end
    return {
        bindEnemyControls=bindEnemyControls, bindEnemyControl=bindEnemyControl,
        unbindEnemyControl=unbindEnemyControl, helpActorReady=helpActorReady
    }
end
return M
