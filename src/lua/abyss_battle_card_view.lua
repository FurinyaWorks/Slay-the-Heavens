local QualityRoots=require('abyss_card_quality_roots')
local AimArrow=require("abyss_battle_aim_arrow")
local CardGlow=require('abyss_battle_card_glow')
-- Card faces, placement and drag trajectory only. The host owns input validity
-- and commands; the core supplies costs, previews and playability.
local Combat = require("abyss_combat")
local Run = require("abyss_run")
local Theme = require("abyss_theme")
local CardSkin = require('abyss_card_skin')
local CardDisplay = require("abyss_card_display")
local number = require("abyss_numbers").integer
local C, L = Theme.color, Theme.layout
local titleInk=Theme.presentationProfile=='official-assets-first' and Theme.officialAssets.battleCardTitleInk or Theme.cardSkin.text.title
local D = L.cardDrag
local typeNames = { attack = "攻击", skill = "技能", power = "能力", status = "状态", curse = "诅咒" }
local M = {}
M.paintBanner=CardSkin.paintBanner
local function focusCurrent(current)return not current or current()end
local function writeBorder(box, definition, enabled, hot,tint,current)
    local border=box:GetChild("border")
    if current and not current() then return end
    tint(border, hot and C.goldBright
        or enabled and (C.rarity[definition.rarity] or C.line) or C.line)
end
local function canAimCard(card,battle)
    if card.playable then return true end
    if card.blockReason~='invalid_target' or not card.instance or not battle then return false end
    for index in ipairs(battle.enemies)do
        if Combat.canPlay(battle,card.instance.uid,index)then return true end
    end
    return false
end
local function touchSourceAim(g)
    return g.touchScreen and Theme.presentationProfile=='official-assets-first'
end
local function aimStart(g,x,y,height)
    -- A touch-carried card is lifted above the finger. Starting there folds the
    -- official arrow back down onto the finger and makes its tangent point up.
    if touchSourceAim(g) then
        return g.origin[1],g.origin[2]+height/2
    end
    return x,y+height/2
end

local function lerpSnap(value, target, dt, rate, threshold)
    local nextValue=value+(target-value)*math.min(1,dt*rate)
    return math.abs(nextValue-target)<threshold and target or nextValue
end
local function sourceAimPosition(g,previous,y,dt)
    local x,cy=previous and previous.x or g.origin[1],previous and previous.y or g.origin[2]
    local threshold=Theme.canvas.base[1]/1920
    return lerpSnap(x,0,dt or 0,6,threshold),lerpSnap(cy,y,dt or 0,6,threshold)
end
local function draggedScale(previous,sourceAim,dt)
    local step=sourceAim and (dt or 0) or 1/60
    return previous and previous.scale and lerpSnap(previous.scale,D.scale,step,7.5,0.003) or D.scale
end

local function handTarget(count, index, hot, point)
    local restAngle=-(index-(count-1)/2)*L.hand.arcDegrees
    -- The safe-area clamp can lift the selected pose farther than hoverLift.
    -- Keep the real idle anchor so hover cannot shift its world hit rectangle.
    return {x=point[1],y=point[2],scale=hot and Theme.motion.hoverScale or 1,
        angle=hot and 0 or restAngle,restAngle=restAngle,
        baseY=point.baseY,hitWidth=point.hitWidth}
end

-- Successful geometry belongs to the last binding of a native handle. No view
-- or hand entry is retained by this weak-key table.
local handGeometry=setmetatable({},{__mode='k'})
local function handValues(pose, target)
    local w,h=L.card.size[1],L.card.size[2]
    local r=target.restAngle*math.pi/180
    local c,s=math.abs(math.cos(r)),math.abs(math.sin(r))
    local restH,restW=(h*c+w*s)/2,(w*c+h*s)/2
    local hotH=h*Theme.motion.hoverScale/2
    local hotY=math.max(target.baseY+Theme.motion.hoverLift,-Theme.canvas.base[2]/2+Theme.canvas.safe.y+hotH)
    local low=math.min(target.baseY-restH,hotY-hotH)
    local high=math.max(target.baseY+restH,hotY+hotH)
    local dy,a=(low+high)/2-pose.y,pose.angle*math.pi/180
    local width=math.max(restW*2,w*Theme.motion.hoverScale)
    return {pose.x,pose.y,pose.scale,pose.angle,
        math.sin(a)*dy/pose.scale,math.cos(a)*dy/pose.scale,
        math.min(width,target.hitWidth or width)/pose.scale,(high-low)/pose.scale}
end

local function sameHandValues(first,second)
    for i=1,8 do if first[i]~=second[i] then return false end end
    return true
end
local function writeHandValues(box,hit,v,current)
    local accepted=box:SetAnchoredPosition(v[1],v[2])~=false
    if not focusCurrent(current) then return false end
    accepted=box:SetLocalScale(v[3],v[3],1)~=false and accepted
    if not focusCurrent(current) then return false end
    box.localRotationZ=v[4]
    if not focusCurrent(current) then return false end
    accepted=hit:SetAnchoredPosition(v[5],v[6])~=false and accepted
    if not focusCurrent(current) then return false end
    accepted=hit:SetSizeDelta(v[7],v[8])~=false and accepted
    if not focusCurrent(current) then return false end
    accepted=hit:SetLocalScale(1,1,1)~=false and accepted
    if not focusCurrent(current) then return false end
    hit.localRotationZ=-v[4]
    return accepted and focusCurrent(current)
end
local function applyHandPose(entry,owner,owned)
    local box,pose=entry.box,entry.current
    local hit=box:GetChild('hit')
    if owned and not owned() then return end
    local values=handValues(pose,entry.target)
    local painted=handGeometry[box]
    if painted and painted.owner==owner and painted.hit[1]==hit and box.alive~=false
        and hit.alive~=false and sameHandValues(painted.values,values) then return end
    local pending={};handGeometry[box]=pending
    local ok,accepted=pcall(writeHandValues,box,hit,values,owned)
    local current=handGeometry[box]==pending
    if not owned or current then handGeometry[box]=nil end
    if not ok then error(accepted,0) end
    -- A nested setter may replace the pose or finish in a different order.
    if accepted and current and sameHandValues(values,handValues(entry.current,entry.target)) then
        handGeometry[box]={owner=owner,values=values,hit=setmetatable({hit},{__mode='v'})}
    end
end

local function advancePose(entry, dt, fast)
    local pose,target=entry.current,entry.target
    for _=1,fast and 2 or 1 do
        pose.x=lerpSnap(pose.x,target.x,dt,6,Theme.canvas.base[1]/1920)
        pose.y=lerpSnap(pose.y,target.y,dt,6,Theme.canvas.base[1]/1920)
    end
    pose.scale=lerpSnap(pose.scale,target.scale,dt,7.5,0.003)
    pose.angle=lerpSnap(pose.angle,target.angle,dt,12,0.003)
end

local function pileMembership(battle)
    local result={}
    for _,name in ipairs({"draw","discard","exhaust"}) do
        for _,card in ipairs(battle and battle[name] or {}) do result[card.uid]=name end
    end
    return result
end

-- A render can follow a complete draw command, hiding its intermediate shuffle.
-- Inspect only newly committed events; an old shuffle cannot redirect a later recovery.
local function reshuffledOrigins(battle,tail)
    if not battle or not battle.events then return {},tail end
    local events,first,origins=battle.events,1,{}
    for index=#events,1,-1 do if events[index]==tail then first=index+1;break end end
    for index=first,#events do
        local event=events[index]
        if event.kind=='reshuffle'and event.frame then
            for _,card in ipairs(event.frame.draw)do origins[card.uid]=true end
        end
    end
    return origins,events[#events]
end

local function cardDefinition(data, battle, instance, id)
    local definition = instance and Combat.cardDefinition(battle, instance)
    if definition then return definition end
    for _, card in ipairs(data.cards.cards) do
        if card.id == id then return card end
    end
end

local function repeatCount(definition, instance)
    return instance and definition.repeatable and (instance.upgrades or 1) or nil
end

local function costText(definition)
    if definition.cost == -2 then return "" end
    if definition.costMode == "all_energy" then return "X" end
    return number(definition.cost)
end

local function missingFace(data,id)
    local metadata=(data.cards.sourcePools and data.cards.sourcePools.cardSourceMetadata or {})[id] or {}
    local text='此卡牌尚未实装，无法领取。可选择其他卡牌或跳过。'
    return {type=metadata.type or 'status',rarity=metadata.rarity},
        {name=metadata.sourceId or id,text=text,upgradeText=text}
end

local function rewardFace(context,definition,display,id,slot)
    local missing=not definition or not display
    local upgraded=context.run.rewards.cardUpgrades and context.run.rewards.cardUpgrades[slot]
    if missing then definition,display=missingFace(context.data,id)
    elseif upgraded then
        definition=Combat.copy(definition)
        for key,value in pairs(definition.upgrade or {})do definition[key]=Combat.copy(value)end
    end
    return definition,display,missing,upgraded
end

local function handMetadata(view,fighting)
    local battle=fighting and view.run and view.run.combat
    if battle then return battle,battle.turn,#battle.hand end
end
local function copyFields(value)
    local fields={}
    for key,field in pairs(value) do fields[key]=field end
    return fields
end
local function sameFields(value,fields)
    for key,field in pairs(value) do if fields[key]~=field then return false end end
    for key in pairs(fields) do if value[key]==nil then return false end end
    return true
end
local function selectionFaceFor(view,context,source,aimUid)
    if not context.fighting or not context.active or aimUid or view.potionAim then return end
    local battle=context.battle
    local slots={}
    for i,card in ipairs(battle.hand) do
        local display=context.presentation[card.cardId]
        slots[i]={fields=copyFields(card),display=display,nativeArt=display.nativeArt,base=battle.catalog.cards[card.cardId]}
    end
    return {data=context.data,presentation=context.presentation,source=source,target=view.target,slots=slots,
        energy=battle.energy,statuses=copyFields(battle.player.statuses)}
end
local function sameSelectionCards(face,battle)
    if face.energy~=battle.energy or not sameFields(battle.player.statuses,face.statuses) then return false end
    for i,card in ipairs(battle.hand) do
        local slot=face.slots[i]
        if not slot or slot.display~=face.presentation[card.cardId] or slot.base~=battle.catalog.cards[card.cardId]
            or slot.nativeArt~=slot.display.nativeArt or not sameFields(card,slot.fields) then return false end
    end
    return true
end
local function localBattle(view,ordinaryReader)
    local run=view.run
    if not ordinaryReader and Theme.presentationProfile~='official-assets-first' or not view.active or view.busy
        or view.displayBattle or view.potionAim or not run or run.phase~='combat' then return end
    local battle=run.combat
    if not battle or battle.phase~='player'then return end
    return battle
end
local function matchingHand(view,battle,geometry,current)
    if battle~=geometry.battle or view.viewRun~=view.run or view.viewBattle~=battle or battle.turn~=geometry.turn
        or #battle.hand~=geometry.count or view.canvasWidth~=geometry.width or view.canvasHeight~=geometry.height then return false end
    for i,instance in ipairs(battle.hand)do
        local pose=geometry.poses[instance.uid]
        if not pose or pose.box.alive==false then return false end
        local box=geometry.child('card'..i)
        if current and not current() or pose.box~=box then return false end
    end
    return true
end
local function readerOwned(view,reader)
    return view.info==reader and reader.kind=='card' and not reader.reward and view:cardHelpReady(reader)
end
local function selectionSourceCurrent(view,battle,geometry)
    local face=geometry.face
    return face and face.data==view.data and face.presentation==view.presentation
        and face.source==geometry.source and face.target==view.target
        and geometry.eventTail==battle.events[#battle.events] and sameSelectionCards(face,battle)
end
local function selectionProjection(view,battle,geometry,reader,current)
    if reader and (view.selected or localBattle(view,not reader.mobileRead)~=battle) then return false end
    if geometry.suspended or view.cardAim or view.info~=reader or view.carry or view.gesture then return false end
    local drag=geometry.child('dragLayer')
    if not focusCurrent(current) then return false,true end
    if drag.visible then return false end
    local matches=matchingHand(view,battle,geometry,current)
    if not focusCurrent(current) then return false,true end
    return matches and selectionSourceCurrent(view,battle,geometry)
end
local function raiseHand(battle,poses,current)
    local top
    for _,instance in ipairs(battle.hand)do
        local entry=poses[instance.uid]
        entry.box:SetAsLastSibling()
        if current and not current() then return end
        if entry.hot then top=entry.box end
    end
    if top then top:SetAsLastSibling()end
end
local function localAimBattle(view,geometry,g)
    local battle=localBattle(view)
    if not g or not battle or not matchingHand(view,battle,geometry)then return end
    if g~=view.gesture and g~=view.carry or g.run~=view.run or g.battle~=battle
        or g.turn~=battle.turn or not g.moving or view.selected~=g.uid then return end
    local instance=battle.hand[g.slot]
    if not instance or instance.uid~=g.uid then return end
    return battle
end
local function currentAim(view,dragTarget)
    local explicit=view.cardAim
    if explicit then
        if explicit.previewReady() then return explicit.uid,explicit.slot end
        view.cardAim=nil
    end
    local held = view.gesture or view.carry
    if held and held.moving then
        local _, target = dragTarget(held)
        return held.uid, target
    end
end
local function bodyText(view,card,battle,aimUid,aimTarget)
    local instance, definition, display = card.instance, card.definition, card.display
    if instance and definition.originalV4 and view.busy then return "效果结算中" end
    if not instance then
        if card.missing then return display.text end
        return CardDisplay.permanentText(display,definition,{upgraded=card.upgraded==true})
    end
    -- The core previews upgrade, growth and every current modifier;
    -- a card being aimed shows the value for that target.
    local target = instance.uid == aimUid and aimTarget or nil
    local preview = Combat.cardPreview(battle, instance, target)
    return CardDisplay.combatText(display, definition, instance, preview,battle,target)
end
local function releaseCoveredHand(child,current)
    local cleared=true
    for i=1,10 do
        if not current() then return false end
        local box=child('card'..i)
        if not current() then return false end
        local glow=CardGlow.clear(box,current)
        if not current() then return false end
        local rim=QualityRoots.get(box,'nativePlayableRim')
        if not current() then return false end
        local hidden=not rim or rim:SetVisible(false)~=false
        if not current() then return false end
        local _,released=CardDisplay.clearNativeArt(box,nil,current)
        if not current() then return false end
        local retired=QualityRoots.release(box)
        if not current() then return false end
        cleared=glow~=false and hidden and released and retired and cleared
    end
    return cleared
end

local function trackGlowBox(boxes,slot,box)
    local previous=boxes[slot]
    if previous and previous~=box then CardGlow.clear(previous) end
    boxes[slot]=box
end
local function dragProjection(view, controls, currentHandPose)
    local child, show, tint = controls.child, controls.show, controls.tint
    local dragTarget, dragPose, enemyPosition = controls.dragTarget, controls.dragPose, controls.enemyPosition
    -- Only the drawn reading frame is constrained; targeting and release still
    -- use the untouched pointer. Cost/title native lines extend past the body.
    local function readableDragPosition(x, y, scale)
        local card = L.card
        local w, h, d = card.size[1], card.size[2], card.costDisc
        local cx = -w/2+d/2-card.trim.costOverhang
        local cy = h/2-d/2+card.trim.costOverhang
        local radius = math.max(d+card.trim.costRing,L.nativeText.lineHeight)/2
        local tx, ty = card.title.position[1], card.title.position[2]
        local titleH = math.max(card.nameBand,L.nativeText.lineHeight)/2
        local left = math.min(-w/2,cx-radius,tx-card.title.width/2)*scale
        local right = math.max(w/2,cx+radius,tx+card.title.width/2)*scale
        local bottom = math.min(-h/2,cy-radius,ty-titleH)*scale
        local top = math.max(h/2,cy+radius,ty+titleH)*scale
        local sx, sy = Theme.canvas.base[1]/2-Theme.canvas.safe.x, Theme.canvas.base[2]/2-Theme.canvas.safe.y
        return math.max(-sx-left,math.min(sx-right,x)), math.max(-sy-bottom,math.min(sy-top,y))
    end

    local function placeDraggedCard(box, g, aiming, dt)
        handGeometry[box]=nil
        local x, y = dragPose(g)
        local h = L.card.size[2] * D.scale
        local entry=currentHandPose(g.uid)
        local prev=entry and entry.current
        local sourceAim=aiming and not g.touchScreen and Theme.presentationProfile=='official-assets-first'
        -- Mouse carry parks under the line. A held finger keeps its continuous
        -- pickup pose; the reticle remains the authoritative pointer/target.
        if aiming and not g.touchScreen then
            local floor = -Theme.canvas.base[2]/2 + Theme.canvas.safe.y + h/2
            x, y = g.origin[1], math.max(floor,(g.touchScreen and 260 or 126)*g.sourceScale-Theme.canvas.base[2]/2)
            -- AbstractPlayer 1169–1170 parks mouse targeting at WIDTH/2,
            -- 126*scale; AbstractCard 936–937 moves there once per real dt.
            if sourceAim then x,y=sourceAimPosition(g,prev,y,dt) end
        end
        local scale=draggedScale(prev,sourceAim,dt)
        x,y=readableDragPosition(x,y,scale)
        box:SetAnchoredPosition(x, y)
        box:SetLocalScale(scale, scale, 1)
        box.localRotationZ = 0
        if entry then entry.current={x=x,y=y,scale=scale,angle=0} end
        return x, y, h
    end

    -- STS TargetArrow 行为参考：箭头终点在换目标时平滑插值而非瞬移，
    -- 点链沿曲线持续流向目标，锁定时准星轻微收缩脉冲。只读 dragTarget 结果，不改输入规则。
    local aim = {phase = 1, lock = nil, target = nil}
    local function aimEndpoint(g, target, enemy)
        if enemy then
            local tx, _, portrait, _, ty = enemyPosition(g.battle, target)
            ty = ty or L.enemyRow.y
            if aim.target ~= target then
                -- 首次锁定直接落点；敌人之间切换从上次画出的终点出发插值。
                aim.from = not (view.fastMode and touchSourceAim(g)) and (aim.target and aim.ex) and {aim.ex, aim.ey} or nil
                aim.target, aim.lock, aim.blend = target, 0, aim.from and 0 or 1
            end
            local k = aim.blend or 1
            if aim.from and k < 1 then
                local e = 1-(1-k)*(1-k)*(1-k)
                tx, ty = aim.from[1]+(tx-aim.from[1])*e, aim.from[2]+(ty-aim.from[2])*e
            end
            aim.ex, aim.ey = tx, ty
            return tx, ty, portrait + D.reticlePad
        end
        -- 未锁定时终点紧贴手指，避免自由瞄准产生拖尾延迟。
        aim.target, aim.lock, aim.from, aim.ex, aim.ey = nil, nil, nil, nil, nil
        return g.x, g.y, D.aimDot[2] * 2
    end

    local function renderReticle(layer, aiming, ex, ey, ring, enemy)
        local reticle = layer:GetChild("reticle")
        -- Original targeting uses the arrow head and the creature's corner marks.
        reticle:SetVisible(aiming == true and Theme.presentationProfile~='official-assets-first')
        reticle:SetAnchoredPosition(ex, ey)
        reticle:SetSizeDelta(ring, ring)
        tint(reticle, enemy and C.danger or C.textDim)
        -- 锁定脉冲：从 aimLockPulse 倍缩回 1（ease-out），之后极轻呼吸。
        local pulse = 1
        if enemy and aim.lock then
            local p = D.aimLockPulse or {1, 0.18, 0}
            local k = math.min(1, aim.lock/p[2])
            pulse = 1 + (p[1]-1)*(1-k)*(1-k) + (k >= 1 and p[3]*math.sin(aim.lock*6.283) or 0)
        end
        reticle:SetLocalScale(pulse, pulse, 1)
    end

    local function renderPotionDrag(potion)
        local layer=child('dragLayer')
        local _,target,aiming=controls.potionTarget(potion)
        show('dragLayer',true);layer:GetChild('hit'):SetVisible(true);layer.disableCursorEventPassthrough=true
        layer:GetChild('line'):SetVisible(false);layer:GetChild('hint').text=''
        local enemy=target and potion.battle.enemies[target]
        local ex,ey,ring=aimEndpoint(potion,target,enemy)
        renderReticle(layer,aiming,ex,ey,ring,enemy)
        local arrowY=Theme.presentationProfile=='official-assets-first' and ey or ey-(enemy and ring/2 or 0)
        AimArrow.render(layer,aiming,potion.origin[1],potion.origin[2],ex,arrowY,enemy,tint,aim.phase,aim.lock)
        layer:SetAsLastSibling()
    end
    local function renderActivePotion(g)
        local potion=not g and view.potionAim
        if potion and potion.moving then renderPotionDrag(potion);return true end
        return false
    end
    local function renderDrag(valid, target, aiming, resolved, dt)
        local g = view.gesture or view.carry
        if renderActivePotion(g) then return end
        show("dragLayer", g ~= nil and g.moving == true)
        if g and g.moving then
            local box = child("card" .. g.slot)
            if not resolved then valid, target, aiming = dragTarget(g) end
            local x, y, h = placeDraggedCard(box, g, aiming, dt)
            if Theme.presentationProfile=='official-assets-first' then view.cardPositions[g.uid]={x,y} end
            box:GetChild("glow"):SetVisible(valid == true)
            local layer = child("dragLayer")
            -- STS 不画出牌阈线：越线反馈只靠卡牌自身的 glow（AbstractCard.isGlowing 式），不再显示细长金线。
            layer:GetChild('line'):SetVisible(false)
            layer:GetChild('hit'):SetVisible(view.gesture ~= nil)
            layer.disableCursorEventPassthrough = view.gesture ~= nil
            -- 隐藏线仍跟随权威阈值定位（触屏卡面上移 270*scale），只作几何锚点。
            local lineY = g.touchScreen and g.dropStart or math.min(g.hoverStartLine,g.dropStart)
            if g.touchScreen then lineY = lineY + 270*g.sourceScale end
            layer:GetChild('line'):SetAnchoredPosition(0,lineY)
            local enemy = target and g.battle.enemies[target]
            -- Card glow and reticle already say "release to play"; no caption over the card.
            layer:GetChild("hint").text = ""
            -- Dotted arc from the card's top edge to the reticle (or the bare pointer).
            local ex, ey, ring = aimEndpoint(g, target, enemy)
            renderReticle(layer, aiming, ex, ey, ring, enemy)
            local sx, sy = aimStart(g,x,y,h)
            local fy = ey-(enemy and ring/2 or 0)
            if Theme.presentationProfile=='official-assets-first' then fy=ey end
            AimArrow.render(layer, aiming, sx, sy, ex, fy, enemy, tint, aim.phase,aim.lock)
            layer:SetAsLastSibling()
            g.drawn, g.drawnValid, g.drawnTarget, g.drawnAiming = true, valid, target, aiming
        end
    end
    local function advanceAim(held,dt)
        if not held then aim.phase, aim.target, aim.lock, aim.from = 1, nil, nil, nil;return end
        if not (held.moving and held.drawnAiming) then return end
        if view.fastMode and not (Theme.presentationProfile=='official-assets-first' and not held.touchScreen) then return end
        aim.phase = (aim.phase + dt*(D.aimFlow or 0)) % 1
        if aim.lock then aim.lock = aim.lock + dt end
        if aim.blend and aim.blend < 1 then aim.blend = math.min(1, aim.blend + dt/(D.aimRetarget or 0.12)) end
        renderDrag(held.drawnValid, held.drawnTarget, held.drawnAiming, true, dt)
    end
    return renderDrag, advanceAim
end

local function rewardSlotReady(view,controls,face,id,upgrade,i)
    local display=view.presentation[id]
    return face and face.id==id and face.upgrade==upgrade and face.display==display
        and face.nativeArt==(display and display.nativeArt)
        and face.box==controls.child('card'..i) and face.box.alive~=false and face.box.visible~=false
end
local function rewardFacesReady(view,controls,page,options)
    if page.width~=view.canvasWidth or page.height~=view.canvasHeight then return false end
    if page.count~=#options or page.data~=view.data or page.presentation~=view.presentation
        or page.imageSource~=controls.platform.imageSource then return false end
    local upgrades=page.rewards.cardUpgrades or {}
    for i,id in ipairs(options) do
        if not rewardSlotReady(view,controls,page.cards[i].face,id,upgrades[i],i) then return false end
    end
    return true
end

local function cardWriters(view,controls)
    local ink,tint,picture=controls.ink,controls.tint,controls.picture
    local function writeName(box, card)
        local instance = card.instance
        CardDisplay.writeTitle(box:GetChild("name"), card.display.name, card.upgraded,
            repeatCount(card.definition, instance),box:GetChild("type"),
            typeNames[card.definition.type] or card.definition.type)
        ink(box:GetChild("name"), titleInk)
    end

    local function writeDetails(box, card, battle, aimUid, aimTarget)
        local definition, enabled = card.definition, card.playable
        local text = bodyText(view,card,battle,aimUid,aimTarget)
        CardDisplay.writeBody(box:GetChild("label"), text,box)
        ink(box:GetChild("label"), Theme.cardSkin.text.body or C.text)
        box:GetChild("cost").text = card.missing and '—' or costText(definition)
        ink(box:GetChild("cost"), enabled and C.energy or C.danger)
        tint(box:GetChild("costDisc"), enabled and C.energy or C.energyEmpty)
    end

    local function writeFrame(box, card, hovered)
        local definition, enabled = card.definition, card.playable
        writeBorder(box, definition, enabled, card.selected or hovered,tint)
        -- The title banner and its rule carry rarity, as on the original cards.
        M.paintBanner(box,definition,tint)
        tint(box:GetChild("nameRule"), C.rarity[definition.rarity] or C.line)
        tint(box:GetChild("artPlate"), enabled and (C.cardType[definition.type] or C.panelRaised) or C.panelSunken)
        CardDisplay.writeArt(box:GetChild("art"), definition, picture,box)
        if view.active==false then CardDisplay.clearNativeArt(box)
        else CardDisplay.writeNativeArt(box,definition,card.display.nativeArt,controls.platform,box:GetChild('art'),
            card.instance and card.instance.uid)end
    end

    return writeName,writeDetails,writeFrame
end

function M.new(view, controls)
    local child = controls.child
    local tint=controls.tint
    local placeCard, placeReward = controls.placeCard, controls.placeReward
    local dragTarget = controls.dragTarget
    local handHoverReady=controls.handHoverReady or function() return true end
    local handBattle,handPoses,previousPiles=nil,{},{}
    local handSuspended=false
    local handPaint=0
    local handPlayable=false
    local selectionFace
    -- Ten physical hand slots own their native animation handles until explicit
    -- release. Weak leaf caches alone cannot retire Tweens after userdata GC.
    local glowBoxes={}
    local handGeometryOwner={}
    local handWidth,handHeight,handTurn,handCount,openingHand,eventTail
    local recentDrawOrigins={}
    local function syncHandViewport(current)
        if current~=handBattle or view.canvasWidth~=handWidth or view.canvasHeight~=handHeight then
            -- Resizing invalidates a captured drag. Its old display coordinates
            -- cannot survive after the capture layer has been removed.
            openingHand=current~=handBattle and current~=nil
            handBattle,handPoses,previousPiles=current,{},{}
            eventTail=nil
            handWidth,handHeight=view.canvasWidth,view.canvasHeight
        end
    end
    local function handPose(box,instance,count,index,hot,selected,current)
        -- placeCard and drag write the same native geometry outside this cache.
        local paint=handPaint
        handGeometry[box]=nil
        local point=placeCard(box,count,index,hot,current)
        if handPaint~=paint or current and not current() then return end
        local target=handTarget(count,index,hot,point)
        local entry=handPoses[instance.uid]
        if not entry then
            entry={current={x=target.x,y=target.y,scale=target.scale,angle=target.angle}}
            if previousPiles[instance.uid]or openingHand then
                -- AbstractPlayer.draw/CardGroup.moveToHand start at the draw pile,
                -- at .12 against the source's ordinary .75 hand scale.
                local pile=previousPiles[instance.uid]
                if pile=='discard'and recentDrawOrigins[instance.uid]then pile='draw'end
                local start=pile=='discard'and L.discardPile.position
                    or pile=='exhaust'and{L.topBar.exhaustIcon[1],L.topBar.y}or L.drawPile.position
                entry.current={x=start[1],y=start[2],scale=0.12/0.75,angle=0}
            end
            handPoses[instance.uid]=entry
        end
        entry.box,entry.target,entry.visible,entry.hot=box,target,true,hot
        if selected~=nil then entry.selected=selected end
        applyHandPose(entry,handGeometryOwner,current)
        if handPaint~=paint then return end
        return {entry.current.x,entry.current.y}
    end
    local writeName,writeDetails,writeFrame=cardWriters(view,controls)
    local function place(box, card, context, i, hovered)
        local pose
        if context.reward and not context.fighting then
            local page=view.rewardView
            local anim=page.cards[i]
            anim.face={id=context.rewards[i],upgrade=card.upgraded,definition=card.definition,enabled=card.playable,
                box=box,display=context.presentation[context.rewards[i]],nativeArt=card.display.nativeArt}
            page.count,page.data,page.presentation,page.imageSource=#context.rewards,context.data,context.presentation,controls.platform.imageSource
            page.focus,page.width,page.height=view.hover,view.canvasWidth,view.canvasHeight
            pose = placeReward(box, page.count, i, anim, view.hover == i)
        else
            local count = context.fighting and #context.battle.hand or #context.rewards
            local hot=card.selected or hovered
            if card.instance then pose=handPose(box,card.instance,count,i-1,hot,card.selected)
            else pose=placeCard(box,count,i-1,hot) end
        end
        if card.instance and pose then view.cardPositions[card.instance.uid] = pose end
    end

    local function slotCard(context, instance, id, slot)
        local definition=cardDefinition(context.data, context.battle, instance, id)
        local display=context.presentation[id]
        local missing,upgraded
        if context.reward then definition,display,missing,upgraded=rewardFace(context,definition,display,id,slot)
        else assert(display,'missing card presentation '..id);upgraded=instance and instance.upgraded end
        local playable,reason=not missing and context.reward,nil
        if not missing and not context.reward then
            playable,reason=Combat.canPlay(context.battle,instance.uid,view.target)
        end
        return {
            instance = instance,
            definition = definition,display = display,missing=missing,upgraded=upgraded,
            -- Temporary busy/overlay input locks must not invent rule warnings.
            playable = playable,enabled = context.active and playable,blockReason=reason,
            selected = instance and instance.uid == view.selected,
        }
    end

    local function writeSkin(box,card,context,hovered)
        local base=card.instance and context.battle.catalog.cards[card.instance.cardId] or card.definition
        local printed=card.upgraded and base.upgrade and base.upgrade.cost or base.cost
        CardSkin.apply(box,card.definition,controls.platform,{dim=not card.playable,selected=card.selected or hovered,
            cost=card.definition.cost,baseCost=printed,blockReason=card.blockReason,surfaceScope='battle'})
        if Theme.presentationProfile=='official-assets-first' then
            local rim=assert(box:GetChild('nativePlayableRim'),'official playable rim is required')
            local ready=context.active and canAimCard(card,context.battle)
            rim:SetVisible(ready)
            local material=QualityRoots.get(box,'nativePlayableRim')
            if material~=rim then material:SetVisible(ready) end
            CardGlow.bind(box,material,ready,controls.platform,card.selected,card.instance and card.instance.uid or 'preview')
        end
    end
    local function slotHovered(context,i)
        return view.hover==i and (context.reward or context.active and handHoverReady())
    end

    local function renderSlot(context, i, aimUid, aimTarget)
        local paint=handPaint
        local box = child("card" .. i)
        if Theme.presentationProfile=='official-assets-first' then
            trackGlowBox(glowBoxes,i,box)
        end
        local instance = context.fighting and context.battle.hand[i]
        local id = instance and instance.cardId or context.rewards[i]
        box:SetVisible(id ~= nil and id ~= false)
        if handPaint~=paint then return end
        if not id then
            local function current() return handPaint==paint end
            CardGlow.clear(box,current)
            if not current() then return end
            CardDisplay.clearNativeArt(box,nil,current)
            if current() then QualityRoots.release(box) end
            return
        end
        QualityRoots.ensure(box)
        if handPaint~=paint then return end
        local card = slotCard(context, instance, id, i)
        writeName(box, card)
        writeDetails(box, card, context.battle, aimUid, aimTarget)
        local hovered = slotHovered(context,i)
        writeFrame(box, card, hovered)
        writeSkin(box,card,context,hovered)
        place(box, card, context, i, hovered)
        return card, (card.selected or hovered) and box or nil
    end

    local function paintRewardFocus(page,i,face)
        local hot=view.hover==i
        if hot or page.focus==i then
            face.box:GetChild('glow'):SetVisible(hot)
            if not CardSkin.paintFocus(face.box,face.definition,hot,tint) then
                writeBorder(face.box,face.definition,face.enabled,hot,tint)
            end
        end
        if not hot then face.box:SetAsLastSibling() end
    end
    local function rewardPageReady(page)
        local run=view.run
        return view.active and not view.busy and run and run.phase=='reward' and page.rewards==run.rewards
            and view.rewardScreen=='cards' and rewardFacesReady(view,controls,page,Run.rewardOptions(run))
    end
    local function refreshReward(page,moving)
        if not rewardPageReady(page) then return false end
        local paint=handPaint
        local focusChanged=page.focus~=view.hover
        for i=1,page.count do
            local anim=page.cards[i]
            if moving and anim.moved then controls.moveReward(anim.face.box,page.count,i,anim) end
            if handPaint~=paint then return false end
            if focusChanged then paintRewardFocus(page,i,anim.face) end
            if handPaint~=paint then return false end
        end
        if focusChanged and view.hover then page.cards[view.hover].face.box:SetAsLastSibling() end
        if handPaint~=paint then return false end
        page.focus=view.hover
        return handPaint==paint
    end
    local function suspendHand(current)
        handPaint=handPaint+1
        selectionFace=nil
        local paint=handPaint
        local function valid()return handPaint==paint and (not current or current())end
        if not handSuspended then
            local accepted=releaseCoveredHand(child,valid)
            if not valid() then return false end
            if current then assert(accepted,'suspended hand retirement rejected') end
            handSuspended=accepted
        end
        return valid()
    end
    local function qualityHandIsCovered(fighting,active)
        return view.qualityHandCovered and fighting and not active and QualityRoots.managed(child('card1'))
    end
    local function renderCards(data, presentation, battle, fighting, active, reward, picking)
        if qualityHandIsCovered(fighting,active) then suspendHand();return false end
        handPaint=handPaint+1
        local paint=handPaint
        handSuspended=false
        selectionFace=nil
        local context = { data = data, presentation = presentation, battle = battle, fighting = fighting,run=view.run,
            active = active, reward = reward, rewards = picking and Run.rewardOptions(view.run) or {} }
        local aimUid, aimTarget = currentAim(view,dragTarget)
        local current,turn,count=handMetadata(view,fighting)
        syncHandViewport(current)
        handTurn,handCount=turn,count
        recentDrawOrigins,eventTail=reshuffledOrigins(fighting and battle,eventTail)
        for _,entry in pairs(handPoses) do entry.visible=false end
        view.cardPositions = {}
        local playable, selectedBox = false, nil
        for i = 1, 10 do
            local card, hotBox = renderSlot(context, i, aimUid, aimTarget)
            if handPaint~=paint then return handPlayable end
            if card then playable = playable or card.enabled end
            selectedBox = hotBox or selectedBox
        end
        for uid,entry in pairs(handPoses) do if not entry.visible then handPoses[uid]=nil end end
        previousPiles=pileMembership(fighting and battle)
        openingHand=false
        handPlayable=playable
        selectionFace=selectionFaceFor(view,context,controls.platform.imageSource,aimUid)
        if selectedBox then selectedBox:SetAsLastSibling() end
        return playable
    end
    local function geometryPorts()
        return {battle=handBattle,turn=handTurn,count=handCount,width=handWidth,height=handHeight,poses=handPoses,child=child,
            face=selectionFace,eventTail=eventTail,suspended=handSuspended,source=controls.platform.imageSource}
    end
    local function focusOwned(paint,current)return handPaint==paint and focusCurrent(current)end
    local function refreshSlotFocus(battle, instance, slot, hovered, paint,current)
        local entry=handPoses[instance.uid]
        local selected=instance.uid==view.selected
        local hot=selected or hovered
        local poseChanged=entry.hot~=hot
        if poseChanged then
            local box,definition=entry.box,Combat.cardDefinition(battle,instance)
            local position=handPose(box,instance,#battle.hand,slot-1,hot,nil,current)
            -- Native setters can return after a nested render reused the slot.
            if not focusOwned(paint,current) then return false end
            view.cardPositions[instance.uid]=position
            local painted=CardSkin.paintFocus(box,definition,hot,tint,current)
            if not focusOwned(paint,current) then return false end
            if not painted then
                writeBorder(box,definition,Combat.canPlay(battle,instance.uid,view.target),hot,tint,current)
            end
        end
        if not focusOwned(paint,current) then return false end
        if entry.selected~=selected and Theme.presentationProfile=='official-assets-first' then
            local rim=QualityRoots.get(entry.box,'nativePlayableRim')
            if not focusOwned(paint,current) then return false end
            if rim then CardGlow.bind(entry.box,rim,rim.visible,controls.platform,selected,instance.uid) end
            if not focusOwned(paint,current) then return false end
            entry.selected=selected
        end
        return poseChanged
    end
    local function refreshHandFocus(battle,owned)
        -- Reconcile the previous projection even when the old focus token has
        -- already been dropped by an input callback.
        local hovered=handHoverReady() and view.hover
        handPaint=handPaint+1
        local paint=handPaint
        local function current()return handPaint==paint and (not owned or owned())end
        local changed=false
        for slot,instance in ipairs(battle.hand) do
            changed=refreshSlotFocus(battle,instance,slot,slot==hovered,paint,owned and current) or changed
            if not current() then return false,true end
        end
        if changed then raiseHand(battle,handPoses,owned and current) end
        return current(),not current()
    end
    local function selectionCurrent(battle, reader, current)
        local paint,guard=handPaint,current
        if reader or guard then current=function()
            return handPaint==paint and focusCurrent(guard) and (not reader or readerOwned(view,reader))
        end end
        return selectionProjection(view,battle,geometryPorts(),reader,current)
    end
    local function refreshSelection(battle, reader)
        local ready,obsolete=selectionCurrent(battle,reader)
        if not ready then return false,obsolete end
        local focused,retired=refreshHandFocus(battle,reader and function()return readerOwned(view,reader)end)
        return focused and selectionSourceCurrent(view,battle,geometryPorts()),retired
    end
    local function refreshHover()
        local battle=localBattle(view)
        if not battle or not matchingHand(view,battle,geometryPorts()) or view.info or view.carry
            or view.gesture and view.gesture.moving or child('dragLayer').visible then return false end
        return refreshHandFocus(battle)
    end

    local renderDrag, advanceAim = dragProjection(view, controls, function(uid) return handPoses[uid] end)
    local function aimContext(battle)
        return {data=view.data,presentation=view.presentation,battle=battle,fighting=true,run=view.run,active=true,rewards={}}
    end
    local function refreshRetiredDrag(g)
        local battle=localBattle(view)
        if not battle or view.info or not matchingHand(view,battle,geometryPorts()) then return false end
        local instance=battle.hand[g.slot]
        if g.battle~=battle or g.turn~=battle.turn or not instance or g.uid~=instance.uid then return false end
        local context=aimContext(battle)
        if not refreshHandFocus(battle) then return false end
        local paint=handPaint
        renderSlot(context,g.slot)
        if handPaint~=paint then return false end
        raiseHand(battle,handPoses)
        controls.renderAimActors(context)
        controls.renderPlayArea(context)
        renderDrag()
        return handPaint==paint
    end
    local function refreshAim(g,valid,target,aiming)
        local battle=localAimBattle(view,geometryPorts(),g)
        if not battle or view.info or not controls.renderAimActors then return false end
        -- Fresh card values for the owned UID; no retained core snapshot/preview.
        local context=aimContext(battle)
        if not refreshHandFocus(battle) then return false end
        local paint=handPaint
        controls.renderAimActors(context)
        if handPaint~=paint then return false end
        local _,top=renderSlot(context,g.slot,g.uid,target)
        if handPaint~=paint then return false end
        if top then top:SetAsLastSibling()end
        renderDrag(valid,target,aiming,true)
        return handPaint==paint
    end
    local function update(dt)
        if handSuspended then return end
        for i=1,10 do local box=child('card'..i);CardSkin.tick(box,dt);CardGlow.tick(box,dt)end
        if not handBattle or dt<=0 then return end
        local paint=handPaint
        local held=view.gesture or view.carry
        advanceAim(held,dt)
        if handPaint~=paint then return end
        for uid,entry in pairs(handPoses) do
            if not (held and held.moving and held.uid==uid) then
                advancePose(entry,dt,view.fastMode==true)
                applyHandPose(entry,handGeometryOwner)
                if handPaint~=paint then return end
                view.cardPositions[uid]={entry.current.x,entry.current.y}
            end
        end
    end
    local function destroy()
        handPaint=handPaint+1
        for _,box in pairs(glowBoxes)do CardGlow.clear(box)end
        glowBoxes={}
    end
    return { renderCards = renderCards, suspendHand = suspendHand, renderDrag = renderDrag, refreshHover=refreshHover, refreshSelection=refreshSelection, selectionCurrent=selectionCurrent, refreshReward=refreshReward,
        refreshAim=refreshAim, refreshRetiredDrag=refreshRetiredDrag, update=update, destroy=destroy }
end
return M
