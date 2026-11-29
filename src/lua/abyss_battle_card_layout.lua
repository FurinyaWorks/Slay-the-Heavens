-- Read state, issue Run commands. No damage/energy/outcome rules live in this view.
local Run = require("abyss_run")
local Theme = require("abyss_theme")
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
    local function placeHandHit(box, w, h, restAngle, baseY, y, scale, laneWidth,current)
        local r = restAngle * math.pi / 180
        local c,s = math.abs(math.cos(r)),math.abs(math.sin(r))
        local restH,restW = (h*c+w*s)/2,(w*c+h*s)/2
        local hotH = h*Theme.motion.hoverScale/2
        local hotY = math.max(baseY+Theme.motion.hoverLift,-Theme.canvas.base[2]/2+Theme.canvas.safe.y+hotH)
        local low = math.min(baseY-restH,hotY-hotH)
        local high = math.max(baseY+restH,hotY+hotH)
        local dy,a = (low+high)/2-y,box.localRotationZ*math.pi/180
        local hit = box:GetChild('hit')
        if current and not current() then return false end
        -- Inverse the card transform: one world-space hit rectangle covers both poses.
        hit:SetAnchoredPosition(math.sin(a)*dy/scale,math.cos(a)*dy/scale)
        if current and not current() then return false end
        local width=math.max(restW*2,w*Theme.motion.hoverScale)
        -- Adjacent hand centres own disjoint horizontal lanes. Keeping a full
        -- hover-width receiver here lets a later sibling steal the initial press.
        hit:SetSizeDelta(math.min(width,laneWidth or width)/scale,(high-low)/scale)
        if current and not current() then return false end
        hit:SetLocalScale(1,1,1)
        if current and not current() then return false end
        hit.localRotationZ = -box.localRotationZ
        return not current or current()
    end
    local function handPlacement(count,index,selected)
        local w, h = L.card.size[1], L.card.size[2]
        local spacing = count <= 1 and 0 or math.max(L.hand.spacingMin, math.min(L.hand.spacingMax, (L.hand.maxWidth - w) / (count - 1)))
        local distance = index - (count - 1) / 2
        local angle = -distance * L.hand.arcDegrees
        local radians = math.abs(angle) * math.pi / 180
        local halfHeight = (h * math.cos(radians) + w * math.sin(radians)) / 2
        local floor = -Theme.canvas.base[2] / 2 + Theme.canvas.safe.y + halfHeight - (L.hand.overhang or 0)
        local baseY = math.max(floor,L.hand.y-math.abs(distance)*L.hand.arcDrop)
        local hotY = math.max(baseY+Theme.motion.hoverLift,-Theme.canvas.base[2]/2+Theme.canvas.safe.y+h*Theme.motion.hoverScale/2)
        local x, y = distance * spacing, selected and hotY or baseY
        return {x,y,baseY=baseY,hitWidth=count>1 and spacing or nil,restAngle=angle,
            scale=selected and Theme.motion.hoverScale or 1,angle=selected and 0 or angle}
    end
    local function placeCard(box, count, index, selected,current)
        local point=handPlacement(count,index,selected)
        box:SetAnchoredPosition(point[1],point[2])
        if not focusCurrent(current) then return end
        box:SetLocalScale(point.scale,point.scale,1)
        if not focusCurrent(current) then return end
        box.localRotationZ=point.angle
        if not focusCurrent(current) then return end
        if not placeHandHit(box,L.card.size[1],L.card.size[2],point.restAngle,point.baseY,
            point[2],point.scale,point.hitWidth,current) then return end
        local glow=box:GetChild("glow")
        if not focusCurrent(current) then return end
        glow:SetVisible(selected)
        if not focusCurrent(current) then return end
        box:SetAsLastSibling()
        if not focusCurrent(current) then return end
        return point
    end
    local function rewardTarget(slot)
        local hot = owner.hover == slot
        return hot and R.hoverScale or R.scale, hot and R.hoverLift or 0
    end
    local function moveReward(box,count,index,anim)
        local x=(index-1-(count-1)/2)*R.step
        box:SetAnchoredPosition(x,R.y+anim.lift+anim.rise)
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
    local function refreshHover()
        local view=host.cardView
        if not view then return false end
        if not owner.rewardView then return view.refreshHover() end
        if not view.refreshReward(owner.rewardView) then return false end
        if owner.info and not owner:cardHelpReady(owner.info) then return false end
        host.renderInfo(owner.run.combat)
        return true
    end
    local function helpOwnsHover(reader,slot)
        return reader==owner.info and reader.kind=='card' and not reader.reward
            and (not slot or reader.slot==slot) and owner:cardHelpReady(reader)
    end
    local function hoverCards(run,slot)
        local reward = run and run.phase == 'reward' and owner.rewardScreen == 'cards' and Run.rewardOptions(run)[slot]
        local hand = run and run.phase == 'combat' and run.combat.phase == 'player' and run.combat.hand[slot]
        return reward,hand
    end
    local function readHand(run,slot,reader)
        local view=host.cardView
        if not view then return false end
        local focused,obsolete=view.refreshSelection(run.combat,reader)
        if obsolete or not helpOwnsHover(reader,slot) then return false,true end
        if focused and slot then owner:renderDetailsOnly(false,reader.mobileRead) end
        return focused,not helpOwnsHover(reader,slot)
    end
    function owner:setHover(slot, reader)
        if reader and not helpOwnsHover(reader,slot) then return false end
        local run = self.run
        local reward,hand=hoverCards(run,slot)
        if slot and not (canHover() and (reward or hand)) then slot,hand = nil,nil end
        if self.hover == slot and sameHandHover(self.handHover, hand, run, self.selectionEpoch) then return end
        self.hover = slot
        self.handHover = hand and {run=run,battle=run.combat,turn=run.combat.turn,slot=slot,uid=hand.uid,generation=self.selectionEpoch}
        if reader then
            local focused,obsolete=readHand(run,slot,reader)
            if focused or obsolete then return focused end
        end
        if refreshHover()then return end
        self:render(true)
    end
    return {
        placeHandHit=placeHandHit, placeCard=placeCard, rewardTarget=rewardTarget, placeReward=placeReward, moveReward=moveReward, canHover=canHover
    }
end
return M
