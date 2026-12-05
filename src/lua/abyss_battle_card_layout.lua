-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local Run = require("abyss_run")
local Theme = require("abyss_theme")
local Viewport = require('abyss_viewport')
local M = {}
local L = Theme.layout
local function focusCurrent(current)return not current or current()end
local function sameHandHover(token, hand, run, generation)
    return not hand or token and token.run==run and token.battle==run.combat
        and token.turn==run.combat.turn and token.uid==hand.uid and token.generation==generation
end
-- Explicit ports preserve the approved implementation without a shared constructor closure.
function M.install(owner, _ownership, host, _dependencies)
    local R = L.rewardPick
    local function placeHandHit(box, point, scale,current)
        local angle=box.localRotationZ
        local x,y,width,height=Viewport.handHit(point[2],angle,scale,point)
        local hit = box:GetChild('hit')
        if not focusCurrent(current) then return false end
        hit:SetAnchoredPosition(x,y)
        if not focusCurrent(current) then return false end
        hit:SetSizeDelta(width,height)
        if not focusCurrent(current) then return false end
        hit:SetLocalScale(1,1,1)
        if not focusCurrent(current) then return false end
        hit.localRotationZ = -angle
        return focusCurrent(current)
    end
    local function projectHandCard(box,point,current)
        box:SetAnchoredPosition(point[1],point[2])
        if not focusCurrent(current) then return end
        local scale=point.hot and Theme.motion.hoverScale or 1
        box:SetLocalScale(scale, scale, 1)
        if not focusCurrent(current) then return end
        box.localRotationZ=point.hot and 0 or point.restAngle
        if not focusCurrent(current) or not placeHandHit(box,point,scale,current) then return end
        local glow=box:GetChild('glow')
        if not focusCurrent(current) then return end
        glow:SetVisible(point.hot)
        if not focusCurrent(current) then return end
        box:SetAsLastSibling()
        return focusCurrent(current)
    end
    local function placeCard(box, count, index, selected, measureOnly,current,focusIndex)
        local x, baseY, angle, spacing = Viewport.handSlot(count, index, owner.handWidthExtra)
        if focusIndex ~= nil and index ~= focusIndex then
            local safeX = Theme.canvas.base[1] / 2 - Theme.canvas.safe.x - Theme.layout.card.size[1] / 2
            x = math.max(-safeX, math.min(safeX, x + Viewport.handSpread(count, index, focusIndex, spacing)))
        end
        local y = selected and Viewport.handFocus(baseY) or baseY
        local laneWidth=count>1 and spacing or nil
        local point={x,y,baseY=baseY,restAngle=angle,hitWidth=laneWidth,hot=selected}
        if measureOnly or projectHandCard(box,point,current) then return point end
    end
    local function rewardTarget(slot)
        local hot = owner.hover == slot
        return hot and R.hoverScale or R.scale, hot and R.hoverLift or 0
    end
    local function moveReward(box,count,index,anim,current)
        local x=(index-1-(count-1)/2)*R.step
        box:SetAnchoredPosition(x,R.y+anim.lift+anim.rise)
        if current and not current() then return end
        box:SetLocalScale(anim.scale,anim.scale,1)
        return x
    end
    local function placeReward(box, count, index, anim, hot)
        local hit = box:GetChild('hit')
        hit:SetAnchoredPosition(0,0)
        hit:SetSizeDelta(L.card.size[1],L.card.size[2])
        hit:SetLocalScale(1,1,1)
        hit.localRotationZ = 0
        local x=moveReward(box,count,index,anim)
        box.localRotationZ = 0
        box:GetChild("glow"):SetVisible(hot)
        -- Later siblings draw on top: neighbours first, the hovered card last.
        if not hot then box:SetAsLastSibling() end
        return {x, R.y}
    end
    local function canHover()
        return owner.active and not owner.busy and not owner.gesture and not owner.carry
    end
    local function hoverCard(run,slot)
        if not run or not slot then return end
        if run.phase=='combat' and run.combat.phase=='player' then return run.combat.hand[slot] end
        if run.phase=='reward' and owner.rewardScreen=='cards' then return nil,Run.rewardOptions(run)[slot] end
    end
    local function helpOwnsHover(reader,slot)
        return reader==owner.info and reader.kind=='card' and not reader.reward
            and (not slot or reader.slot==slot) and owner:cardHelpReady(reader)
    end
    local function readHand(run,slot,reader)
        local focused,obsolete=host.cardView.refreshSelection(run.combat,reader)
        if obsolete or not helpOwnsHover(reader,slot) then return false,true end
        if focused and slot then owner:renderDetailsOnly(false,false,reader.mobileRead) end
        return focused,not helpOwnsHover(reader,slot)
    end
    local function publishRewardHover(page,run)
        local refreshed,current=host.cardView.refreshReward(page)
        if not refreshed then return owner:render(true) end
        if not current then return end
        local ready=not owner.info or owner:cardHelpReady(owner.info)
        if owner.run~=run or owner.rewardView~=page then return end
        if not ready then return owner:render(true) end
        host.renderInfo(run.combat)
    end
    local function publishHover(request,reader,run,slot)
        if reader then
            local focused,obsolete=readHand(run,slot,reader)
            if focused or obsolete then return focused end
            return owner:render(reader.mobileRead)
        end
        if request then return owner:render() end
        if owner.rewardView then return publishRewardHover(owner.rewardView,run) end
        if not host.cardView.refreshHover() then return owner:render(true) end
        if owner.info then owner:renderDetailsOnly() end
    end
    function owner:setHover(slot, request)
        local reader=type(request)=='table' and request or nil
        if reader and not helpOwnsHover(reader,slot) then return false end
        local run = self.run
        local hand,reward = hoverCard(run,slot)
        if slot and not (canHover() and (reward or hand)) then slot,hand = nil,nil end
        if self.hover == slot and sameHandHover(self.handHover,hand,run,self.selectionEpoch) then return end
        self.hover = slot
        self.handHover = hand and {run=run,battle=run.combat,turn=run.combat.turn,slot=slot,uid=hand.uid,generation=self.selectionEpoch}
        return publishHover(request,reader,run,slot)
    end
    return {
        placeCard=placeCard, rewardTarget=rewardTarget, placeReward=placeReward, moveReward=moveReward, canHover=canHover
    }
end
return M
