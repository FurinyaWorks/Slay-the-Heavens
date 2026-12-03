-- Unit presentation only; status entries and all combat values come from the core.
local Combat = require("abyss_combat")
local Actors = require("abyss_actor")
local Theme = require("abyss_theme")
local LowCostArt = require("abyss_lowcost_art")
local number = require("abyss_numbers").integer
local M = {}
local C, L, S = Theme.color, Theme.layout, Theme.space
local shadowSlots = {'plate','border'}

function M.paintHealth(box, actor)
    local fill = box:GetChild("hpFill")
    fill.fillAmount = math.max(0, math.min(1, actor.hp / actor.maxHp))
    box:GetChild("hpGhost").fillAmount = fill.fillAmount
    box:GetChild("hp").text = number(actor.hp) .. "/" .. number(actor.maxHp)
end

local function paintShadow(owner,x,sx,alpha)
    alpha=math.floor(alpha*owner.opacity+.5)
    for i,center in ipairs(owner.centers) do
        local px=math.floor((x+center*sx)*2+.5)/2
        if owner.x[i]~=px then
            owner.controls[i]:SetAnchoredPosition(px,owner.contactY)
            owner.x[i]=px
        end
        if owner.alpha~=alpha then owner.tint(owner.controls[i],{r=19,g=15,b=21,a=alpha}) end
    end
    owner.alpha=alpha
end

-- The shadow remains on the floor when the existing hit or escape pose lifts
-- the portrait. Scale of resting and lunging art pivots at the visible feet.
local function poseGroundShadow(owner,x,y,sx,sy,alpha,motion)
    if not owner then return y end
    local resting=motion=='idle'
    if not resting or not owner.atRest then
        paintShadow(owner,resting and 0 or x,resting and 1 or sx,alpha)
        owner.atRest=resting
    end
    if resting or motion=='action' then return y+owner.y*(1-sy) end
    return y
end

local function footprintShape(foot,feet,scale,spread)
    local center,width=foot[1]*scale,foot[2]*scale
    if not spread then
        return center,width+math.min(8,width*.3),math.min(11,(foot[3] or 7)*scale)
    end
    if #feet==1 then
        -- Give wide bodies with one weight-bearing sole a continuous floor contact.
        return center*.78,math.max(width*1.38,52*scale),math.min(17,9*scale)
    end
    -- Two pads shade toward the weight between the feet. Keep the sole line above them.
    local span=math.abs(feet[1][1]-feet[2][1])*scale
    local middle=(feet[1][1]+feet[2][1])*scale/2
    return middle+(center-middle)*.88,math.max(width*1.5,span*.83),math.min(14,8*scale)
end

local function configureShadow(box,owner,feet,scale,y,picture,tint,offsetY,spread)
    local contactY=y+(offsetY or 0)-1
    if owner and owner.feet==feet and owner.scale==scale and owner.y==y and owner.contactY==contactY then return owner end
    owner={feet=feet,scale=scale,y=y,contactY=contactY,x={},tint=tint,controls={},atRest=true,
        centers={},opacity=spread and (#feet==1 and 147 or 130) or 125}
    for i,name in ipairs(shadowSlots) do
        local control=box:GetChild(name)
        local foot=feet[i]
        if foot then
            -- Native discSoft has an opaque face. The existing glow really feathers into the floor.
            picture(control,spread and Theme.image.glow or Theme.image.discSoft)
            local center,width,height=footprintShape(foot,feet,scale,spread)
            owner.centers[i]=center
            control:SetSizeDelta(width,height)
            owner.controls[i]=control
        end
        control:SetVisible(foot~=nil)
    end
    paintShadow(owner,0,1,1)
    return owner
end

local function prepareUnitGround(owners,box,portrait,selected,source,picture,tint)
    if source and source.footprints then
        owners.enemies[box]=configureShadow(box,owners.enemies[box],source.footprints,
            portrait/L.enemyRow.groundContact.artSize,source.groundY,picture,tint,nil,not source.compactTarget)
        return
    end
    local hero=box.name=='hero' and L.player.groundShadow
    if hero then
        -- Native GetChild returns a fresh proxy for the same authored hero.
        -- The battle view owns this fixed slot for its entire lifetime.
        owners.hero=configureShadow(box,owners.hero,hero.footprints,1,hero.y,picture,tint,hero.offsetY)
        return
    end
    owners.enemies[box]=nil
    for _,name in ipairs(shadowSlots) do
        local delta=name=='border' and S.border*2 or 0
        local control=box:GetChild(name)
        control:SetSizeDelta(portrait+delta,portrait+delta)
        control:SetVisible(false)
    end
    tint(box:GetChild('border'),selected and C.goldBright or C.line)
end

function M.geometry(portrait,player)
    local g=L.battleUnit
    local foot=portrait/2+(player and g.heroFoot or 0)
    local gap=player and g.heroNameGap or g.nameGap
    local line=player and g.heroNameLine or g.nameLine
    local healthGap=player and g.heroHealthGap or g.healthGap
    local healthRow=player and L.hpBar.size[2] or g.healthRow
    local healthY=-foot-gap-line-healthGap-healthRow/2
    return {nameY=-foot-gap-line/2,healthY=healthY,
        healthWidth=player and g.heroHealthWidth or L.hpBar.size[1],
        firstStatusY=healthY-healthRow/2-g.statusGap-L.statusIcon.size/2}
end

-- Native text rectangles must stay 40 high but are transparent. Only visible
-- glyph height and the actual status touch surfaces contribute to clearance.
function M.noticeLift(actor,portrait,baseY,player)
    -- The grounded profile positions notices above the battle and puts
    -- status rows left of the portrait, outside the hand lane.
    if player and L.player.groundedStatusLane then return 0 end
    local entries,si=Combat.statusView(actor),L.statusIcon
    local g=M.geometry(portrait,player)
    local lower=math.min(-portrait/2,g.nameY-Theme.font.label/2,g.healthY-Theme.font.small/2)
    if actor.block>0 then lower=math.min(lower,g.healthY-math.max(L.blockBadge.size,Theme.font.body)/2) end
    if #entries>0 then
        local lines=math.ceil(math.min(#entries,si.perRow*si.rows)/si.perRow)
        local finalY=g.firstStatusY-(lines-1)*(si.size+si.gap)
        lower=math.min(lower,finalY-si.minimumTouch/2,finalY+L.battleUnit.badgeOffset[2]-Theme.font.small/2)
    end
    local top=L.battleNotice.bandTop
    return math.max(0,top-baseY-lower),lower,top
end

local function portraitVisible(box, icon, control)
    if box.name=="hero" then return type(icon)~='table' or icon.status~="placeholder" end
    -- The art pool owns both layers, including when its pose is hidden.
    return not LowCostArt.ownsPortrait(control)
end
local function targetCornerPosition(corner,axis,x,y,portrait,source)
    -- Each bar extends inward from the portrait corner to form an L.
    local insetX=axis=='H' and corner.sizeDeltaX/2 or 0
    local insetY=axis=='V' and corner.sizeDeltaY/2 or 0
    if source then
        return source.hitX-source.x+x*(source.hitWidth/2-insetX),source.hitY-source.y+y*(source.hitHeight/2-insetY)
    end
    return x*(portrait/2-insetX),y*(portrait/2-insetY)
end

function M.paintTargets(box,selected,portrait,source)
    for _, x in ipairs({-1,1}) do for _, y in ipairs({-1,1}) do
        for _, axis in ipairs({'H','V'}) do
            local corner=box:GetChild('target'..axis..x..'_'..y)
            if corner.visible~=(selected==true) then corner:SetVisible(selected==true) end
            if portrait then corner:SetAnchoredPosition(targetCornerPosition(corner,axis,x,y,portrait,source)) end
        end
    end end
end
function M.new(picture, tint, ink, statusKind)
    local owners={enemies=setmetatable({}, {__mode='k'})}
    local function portraitParts(box, actor, portrait, icon, width, selected, targetWidth, source)
        local control=box:GetChild('portrait')
        control:SetSizeDelta(portrait,portrait)
        local hit=box:GetChild("hit")
        if source then
            hit:SetSizeDelta(source.hitWidth,source.hitHeight)
            hit:SetAnchoredPosition(source.hitX-source.x,source.hitY-source.y)
        else
            hit:SetSizeDelta(math.min(portrait,targetWidth or portrait),portrait)
        end
        if box.name ~= "hero" then
            local present = Actors.isPresent(actor)
            if hit.visible ~= present then hit:SetVisible(present) end
        end
        box:GetChild("impact"):SetSizeDelta(portrait, portrait)
        box:GetChild("shield"):SetSizeDelta(portrait, portrait)
        box:GetChild("floating"):SetSizeDelta(width + S.xl, L.nativeText.lineHeight * 2)
        picture(control, type(icon)=='table' and icon.id or icon)
        -- The traveler bust must stay readable; dyeing it with the Geo swatch made every portrait the element icon.
        tint(control, box.name == "hero" and C.buttonPressedText or C.text)
        -- STS shows the player as the character art plus powers/stance UI; never a glyph on the body.
        -- The 105292 placeholder read as a stray stance arrow, so hide it (real art comes from battlePose).
        control:SetVisible(portraitVisible(box,icon,control))
        M.paintTargets(box,selected,portrait,source)
        box:GetChild("name").text = actor.name or "旅行者"
        box:GetChild("name"):SetAnchoredPosition(0,M.geometry(portrait,box.name=='hero').nameY)
        box:GetChild("name"):SetSizeDelta(width, L.nativeText.lineHeight)
    end

    local function healthPartGeometry(name,barWidth,barX,y,source)
        local bh=source and source.healthHeight or L.hpBar.size[2]
        local padding=name=='hpBorder' and S.border*2 or 0
        local height=name=='hp' and L.nativeText.lineHeight or bh+padding
        local position=source and name=='hp' and source.healthTextY or y
        return barX,position,barWidth+padding,height
    end
    local function healthParts(box, actor, barWidth, barX, y, blocked, source)
        local showHealth = box.name == "hero" or Actors.isPresent(actor)
        for _,name in ipairs({'hpBorder','hpTrack','hpGhost','hpFill','hp'})do
            local x,position,width,height=healthPartGeometry(name,barWidth,barX,y,source)
            local part=box:GetChild(name);part:SetAnchoredPosition(x,position);part:SetSizeDelta(width,height)
            if box.name ~= "hero" and part.visible ~= showHealth then part:SetVisible(showHealth) end
        end
        tint(box:GetChild("hpBorder"), blocked and C.block or C.line)
        tint(box:GetChild("hpFill"), blocked and C.hpShielded or C.hp)
        M.paintHealth(box, actor)
    end

    local function blockPartGeometry(name,barWidth,barX,y,chip,source)
        if source then
            local height=name=='block' and L.nativeText.lineHeight or source.blockHeight
            local position=name=='block' and source.blockTextY or source.blockY
            return source.blockX,position,source.blockWidth,height
        end
        local padding=name=='blockEdge' and S.border*2 or 0
        local height=name=='block' and L.nativeText.lineHeight or L.blockBadge.size+padding
        return barX-barWidth/2-L.blockBadge.gap-chip/2,y,chip+padding,height
    end
    local function blockParts(box, actor, barWidth, barX, y, blocked, chip, source)
        for _,name in ipairs({'blockEdge','blockIcon','block'})do
            local x,position,width,height=blockPartGeometry(name,barWidth,barX,y,chip,source)
            local part=box:GetChild(name);part:SetVisible(blocked)
            part:SetSizeDelta(width,height);part:SetAnchoredPosition(x,position)
        end
        tint(box:GetChild("blockEdge"), C.panelSunken)
        tint(box:GetChild("blockIcon"), C.block)
        ink(box:GetChild("block"), C.textOnLight)
        box:GetChild("block").text = number(actor.block)
    end

    local function statusCount(count, entry, x, y, overflow, layout)
        if overflow then
            count:SetAnchoredPosition(x, y)
            count.text = "+" .. (#layout.entries - layout.slots + 1)
            ink(count, C.textDim)
            return x, y
        else
            count:SetAnchoredPosition(x + L.battleUnit.badgeOffset[1], y + L.battleUnit.badgeOffset[2])
            count.text = entry.stack == "none" and "" or entry.amount > 99 and "99+" or number(entry.amount):gsub("^-","−")
            ink(count, C.text)
            return x + L.battleUnit.badgeOffset[1], y + L.battleUnit.badgeOffset[2]
        end
    end

    local function statusPlates(row, i, entry, overflow, x, y, countX, countY)
        local frames = row:GetChild('backplates')
        local edge, body = frames:GetChild('edge' .. i), frames:GetChild('body' .. i)
        local badge = row:GetChild('countBackplates'):GetChild('badge' .. i)
        edge:SetVisible(entry and not overflow or false)
        body:SetVisible(entry and not overflow or false)
        badge:SetVisible(entry and (overflow or entry.stack ~= 'none') or false)
        if not entry then return end
        edge:SetAnchoredPosition(x, y)
        body:SetAnchoredPosition(x, y)
        badge:SetAnchoredPosition(countX, countY)
        tint(edge, statusKind(entry) == 'buff' and C.gold or C.debuff)
    end

    local function statusSlot(row, i, entry, layout)
        local statusImage, count = row:GetChild("icon" .. i), row:GetChild("count" .. i)
        local target = row:GetChild("hit" .. i)
        target:SetVisible(entry and true or false)
        local overflow = entry and i == layout.slots and #layout.entries >= layout.slots
        statusImage:SetVisible(entry and not overflow or false)
        count:SetVisible(entry and true or false)
        if entry then
            local k = i - 1
            local line = math.floor(k / layout.perRow)
            local x = (k % layout.perRow - (math.min(layout.perRow, layout.shown - line * layout.perRow) - 1) / 2) * layout.pitch
            local y = (L.statusIcon.rows - 1) * layout.pitch / 2 - line * layout.pitch
            statusImage:SetAnchoredPosition(x, y)
            target:SetAnchoredPosition(x, y)
            picture(statusImage, (Theme.icon.status[entry.id] or Theme.icon.status[entry.id:match('^colorless_bomb_') and 'colorless_bomb' or entry.icon]) or Theme.icon.intent[entry.kind] or Theme.icon.intent.unknown)
            tint(statusImage, C.text)
            local countX, countY = statusCount(count, entry, x, y, overflow, layout)
            local digits=math.max(L.statusIcon.size,utf8.len(count.text)*Theme.font.small+S.hairline*2)
            -- Keep the transparent text frame wide enough for the native font's digits.
            count:SetSizeDelta(math.max(digits,L.nativeText.lineHeight),L.nativeText.lineHeight)
            row:GetChild("countBackplates"):GetChild("badge"..i):SetSizeDelta(digits,L.statusIcon.size)
            statusPlates(row, i, entry, overflow, x, y, countX, countY)
        else
            statusPlates(row, i)
        end
    end

    local function statuses(box, actor, portrait, width)
        local si, entries, row = L.statusIcon, Combat.statusView(actor), box:GetChild("statusRow")
        local pitch = si.size + si.gap
        local perRow = si.perRow
        local slots = perRow * si.rows
        local layout = {entries = entries, pitch = pitch, perRow = perRow, slots = slots, shown = math.min(#entries, slots)}
        local player=box.name=='hero'
        local firstY=M.geometry(portrait,player).firstStatusY
        local lane=player and L.player.groundedStatusLane
        row:SetAnchoredPosition(lane and lane[1] or 0,firstY+(lane and lane[2] or 0)-(si.rows-1)*pitch/2)
        local lines=math.ceil(layout.shown/perRow)
        local target=row:GetChild("hit")
        target:SetVisible(lines>0)
        target:SetAnchoredPosition(0,(si.rows-lines)*pitch/2)
        target:SetSizeDelta(width,math.max(si.minimumTouch,lines*pitch))
        for i = 1, si.perRow * si.rows do
            statusSlot(row, i, i <= layout.shown and entries[i], layout)
        end
    end

    local function renderUnit(box, actor, portrait, icon, width, selected, targetWidth, source)
        prepareUnitGround(owners,box,portrait,selected,source,picture,tint)
        portraitParts(box, actor, portrait, icon, width, selected, targetWidth, source)
        -- Widen the Block chip for native digits rather than shrinking its text.
        local blocked = actor.block > 0
        local chip = math.max(L.blockBadge.size, #number(actor.block) * Theme.font.body + L.blockBadge.padding * 2)
        local geometry=M.geometry(portrait,box.name=='hero')
        local barWidth,barX,y=source and (source.healthWidth or source.hitWidth) or geometry.healthWidth,source and source.healthX or 0,source and source.healthY or geometry.healthY
        healthParts(box, actor, barWidth, barX, y, blocked, source)
        blockParts(box, actor, barWidth, barX, y, blocked, chip, source)
        if not source then statuses(box, actor, portrait, width)end
        if source then box:GetChild("name"):SetVisible(false)end
    end
    local function poseUnit(id,box,x,y,sx,sy,alpha,motion)
        local owner=id=='player' and owners.hero or owners.enemies[box]
        return poseGroundShadow(owner,x,y,sx,sy,alpha,motion)
    end
    local function retireUnit(box) owners.enemies[box]=nil end
    return renderUnit,poseUnit,retireUnit
end

return M
