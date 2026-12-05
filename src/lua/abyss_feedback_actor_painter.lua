local MonsterArt=require('abyss_monster_art')
local LowCostArt=require('abyss_lowcost_art')
local Escape=require('abyss_monster_escape')
-- Composes committed actor feedback into native portrait/effect controls only.
-- Queue timing, completion and battle ownership remain with abyss_feedback.
local Theme = require("abyss_theme")
local ActorMotion = require("abyss_actor_motion")
local SkillFeedback = require("abyss_skill_feedback")
local M = {}
local T,C,L,S = Theme.motion,Theme.color,Theme.layout,Theme.space
local OVERSHOOT,FLASH = 1/3,0.88
local HIT_WHITE = {r=255,g=248,b=231,a=255}
local HURT_WHITE = {r=255,g=210,b=204,a=255}
local FLASH_DECAY = 0.10
local function clamp(x) return x < 0 and 0 or x > 1 and 1 or x end
local function easeOut(x) x=clamp(x) return 1-(1-x)*(1-x) end
local function easeIn(x) x=clamp(x) return x*x end
local function hurts(kind) return kind=="damage" or kind=="hp_loss" or kind=="status_damage" end
local function mix(a,b,w) return {r=a.r+(b.r-a.r)*w,g=a.g+(b.g-a.g)*w,b=a.b+(b.b-a.b)*w,a=a.a} end
local function colour(ctx,c,alpha) return ctx.platform.color(c.r,c.g,c.b,math.floor((c.a or 255)*(alpha or 1))) end
local function tint(ctx,box,c,alpha) box.imageColor=colour(ctx,c,alpha) end
-- Piecewise pose: {time, x, scale} keys with smooth in/out between them.
local function pose(keys, age)
    if age >= keys[#keys][1] then return keys[#keys][2], keys[#keys][3], true end
    for i = 2, #keys do
        local a, b = keys[i - 1], keys[i]
        if age < b[1] then
            local p = b[1] > a[1] and (age - a[1]) / (b[1] - a[1]) or 1
            p = p * p * (3 - 2 * p)
            return a[2] + (b[2] - a[2]) * p, a[3] + (b[3] - a[3]) * p, false
        end
    end
end

-- Per-actor composition: attacker pose, victim feedback and independent monster tint fade.
local function appendShake(id,sample,shakes)
    local age,d,style,heavy=sample.age,sample.detail,sample.style,sample.heavy
    if id == "player" or heavy or style.lethal then
        local scale = math.min(1, ((d.amount or 0) + (d.blocked or 0)) / T.heavyHitDamage)
        local amplitude = T.shakeAmplitude * ((id == "player" or heavy) and (scale + 1) / 2 or scale / 2)
        if age < T.shake then shakes[#shakes + 1] = amplitude * (1 - age / T.shake) * math.sin(age / T.shake * math.pi * 4) end
    end
end
local function recoil(x) x=clamp(x) return (1-x)*(1-x)*math.cos(x*math.pi*2.5) end
local function knockOut(frozen,heavy,after)
    if frozen then return 1 end
    if heavy then return recoil(after/(T.base*1.5)) end
    return 1-easeOut(after/T.base)
end
local function paintKnockback(effect,sample,x,y)
    local age,d,style,kind=sample.age,sample.detail,sample.style,sample.kind
    local after,frozen,lost,heavy=sample.after,sample.frozen,sample.lost,sample.heavy
    -- Knockback snaps out on contact, holds through the hit-stop, then eases home.
    if frozen or (lost and kind == "damage") then
        local reach = heavy and S.l or style.form == "area" and S.s or S.m
        local out = knockOut(frozen,heavy,after)
        x = x + effect.dir * reach * out
        if style.form == "multi" then y = y + (style.hit % 2 == 0 and S.xs or -S.xs) * out end
    elseif lost and style.form == "dot" and d.status ~= "poison" then
        x = x + effect.dir * S.xs * (1 - easeOut(age / T.fast))
    end
    return x,y
end
local function paintMotion(id,effect,sample,shakes,x,y,ink,flash)
    local age,kind=sample.age,sample.kind
    local after,lost=sample.after,sample.lost
    x,y=paintKnockback(effect,sample,x,y)
    if lost then
        flash = math.max(0, 1 - after / FLASH_DECAY)
        ink = kind == "damage" and (id == "player" and HURT_WHITE or HIT_WHITE) or kind == "hp_loss" and C.danger or C.debuff
        appendShake(id,sample,shakes)
    elseif kind == "status" or kind == "heal" then
        flash = math.max(0, 1 - age / T.fast) * 0.38
        ink = effect.ink
    end
    return x,y,ink,flash
end
local function impactShape(effect,sample,e)
    local age,style,kind,heavy=sample.age,sample.style,sample.kind,sample.heavy
    local ix, iy
    local iy0 = 0
    if effect.icon then
        local stamp = kind == "status" and 1 + (1 - easeOut(age / T.fast)) * OVERSHOOT * 2 or 1 - OVERSHOOT + e * OVERSHOOT
        ix, iy = stamp, stamp
        if kind == "status" then iy0 = (effect.ink == C.buff and 1 or -1) * S.m * easeOut((age - T.fast) / (T.slow - T.fast)) end
    elseif heavy then ix, iy = 1 + e, 1 + e
    elseif style.form == "area" then ix, iy = 1.5 + e / 2, 0.2
    elseif style.form == "multi" and style.hit % 2 == 0 then ix, iy = 0.3 * (1 - e) + 0.1, 1.2 + e / 2
    else ix, iy = 1.2 + e / 2, 0.3 * (1 - e) + 0.1 end
    return ix,iy,iy0
end
local function impactTint(id,effect,sample,e)
    local kind,age=sample.kind,sample.age
    local shardInk = effect.icon and effect.ink or id == "player" and C.text or C.geo
    local alpha=(effect.icon and kind == "status" and math.min(1, 2 - 2 * easeIn(age / T.slow)) or 1 - e)
    return shardInk,alpha
end
local function skillImpact(effect,sample,e)
    local family,form=effect.style.family,effect.style.form
    if not effect.icon and family~='none'
        and ((form~='multi' and form~='area')or(family~='melee' and family~='heavy'))then
        return SkillFeedback.sample(family,e,S.m)
    end
    local ix,iy,iy0=impactShape(effect,sample,e)
    return ix,iy,0,iy0
end
local function heavyBurst(ctx,impact,effect,sample,window)
    local frozen,after=sample.frozen,sample.after
    local flashEnd=window*0.3
    local phase=frozen and 'flash' or after<flashEnd and 'flash' or 'shards'
    if effect.burst~=phase then
        effect.burst=phase
        impact:SetImage(ctx.platform.imageSource, phase=='flash' and Theme.image.glow or Theme.image.shards)
    end
    if phase=='flash' then
        local p=frozen and 0 or easeOut(after/flashEnd)
        local s=2-p
        impact:SetLocalScale(s,s,1) impact:SetAnchoredPosition(0,0)
        tint(ctx,impact,C.text,1-p*0.4)
    else
        local p=clamp((after-flashEnd)/(window-flashEnd))
        local s=1+easeOut(p)*1.4
        impact:SetLocalScale(s,s,1) impact:SetAnchoredPosition(0,0)
        tint(ctx,impact,mix(C.goldBright,C.geo,p),(1-easeIn(p))*0.9)
    end
end
local burstFamily={none=true,melee=true,heavy=true}
local function bursts(effect,sample)
    local style=effect.style
    return sample.heavy and sample.lost and not effect.icon and style.form=='single' and sample.kind=='damage'
        and (style.family==nil or burstFamily[style.family])
end
local function shardImpact(ctx,id,impact,effect,sample,e)
    local ix,iy,offset,iy0,alpha,key=skillImpact(effect,sample,e)
    impact:SetLocalScale(ix, iy, 1)
    impact:SetAnchoredPosition(offset or 0, iy0)
    local shardInk,shardAlpha=impactTint(id,effect,sample,e)
    tint(ctx,impact,key and C[key] or shardInk,alpha or shardAlpha)
end

local function paintImpact(ctx,id,impact,effect,sample)
    local age,kind=sample.age,sample.kind
    local after,frozen,lost,heavy=sample.after,sample.frozen,sample.lost,sample.heavy
    -- When pooled vfxLayer owns the contact/status/heal visual, keep legacy portrait-sized impact hidden.
    local window = effect.icon and T.slow or heavy and T.base or T.fast
    local e = frozen and 0 or easeOut(after / window)
    local show = (not effect.pooled) and (lost or kind == "status") and age < effect.stop + window
    impact:SetVisible(show)
    if show and bursts(effect,sample) then
        heavyBurst(ctx,impact,effect,sample,window)
    elseif show then
        shardImpact(ctx,id,impact,effect,sample,e)
    end
    return window
end
local function paintShield(ctx,box,shield,sample)
    local age,kind,d=sample.age,sample.kind,sample.detail
    local lost=sample.lost
    -- Sleek luminous shield ring: converges on gain, shudders on absorb, bursts outward on shatter.
    local blocked = (d.blocked or 0) > 0
    local guard = kind == "block" or blocked
    shield:SetVisible(guard and age < T.slow)
    if guard and age < T.slow then
        local scale, wobble, fade = 1, 0, 0
        if kind == "block" then
            scale = 1.28 - 0.32 * easeOut(age / T.fast)
            fade = (age < T.fast and easeOut(age / T.fast) or 1 - easeIn((age - T.fast) / (T.slow - T.fast))) * 0.68
        elseif lost then
            scale = 1 + easeOut(age / T.fast) * 0.55
            fade = math.max(0, 1 - age / T.fast) * 0.75
        else
            wobble = 5 * math.sin(age / T.fast * math.pi * 3) * math.max(0, 1 - age / T.fast)
            fade = (1 - easeIn(age / T.slow)) * 0.72
        end
        shield:SetLocalScale(scale, scale, 1) shield:SetAnchoredPosition(wobble, 0)
        tint(ctx,shield, C.block, fade)
        local pop = 1 + (1 - easeOut(age / T.base)) * OVERSHOOT
        -- Keep the badge inside its reserved horizontal lane beside HP and neighbouring units.
        for _, part in ipairs({"blockEdge", "blockIcon", "block"}) do box:GetChild(part):SetLocalScale(1, pop, 1) end
    end
end
local function numberScale(sample)
    local heavy,lost,frozen,after=sample.heavy,sample.lost,sample.frozen,sample.after
    local peak = heavy and lost and 2 or lost and 1.5 or 1.25
    local scale = frozen and peak or 1 + (peak - 1) * (1 - easeOut(after / T.fast))
    return scale
end
local function paintNumber(ctx,id,box,effect,sample,window)
    local age,style=sample.age,sample.style
    -- Number: pops on contact, holds through the hit-stop, settles, rises and fades.
    local p = clamp(age / T.damagePop)
    local floating = box:GetChild("floating")
    floating:SetVisible((not effect.pooled or effect.kind == "status") and p < 1)
    local drift = style.form == "multi" and (style.hit % 2 == 1 and -S.m or S.m) or 0
    floating:SetAnchoredPosition(drift, L.enemyRow.portrait / 2 + S.xl * easeOut(p))
    floating.fontColor = colour(ctx,effect.ink, p < 0.5 and 1 or 2 - 2 * p)
    local scale=numberScale(sample)
    floating:SetLocalScale(scale, scale, 1)
    local ghost = clamp((age - T.hpGhostDelay) / T.hpGhost)
    box:GetChild("hpGhost").fillAmount = effect.oldHp + (effect.hp - effect.oldHp) * ghost
    if age >= math.max(T.damagePop, T.hpGhostDelay + T.hpGhost, effect.stop + window) then
        ctx.state.effects[id] = nil
        for _, part in ipairs({"blockEdge", "blockIcon", "block"}) do box:GetChild(part):SetLocalScale(1, 1, 1) end
        box:GetChild("impact"):SetLocalScale(1, 1, 1)
    end
end
local function paintDying(ctx,id,box,dt,y,sx,sy,ink,flash,alpha)
    local dying = ctx.state.dying[id]
    if dying and id ~= "player" then
        alpha = dying.alpha
        if dying.dissolve then
            local p = clamp(dying.age / math.max(0.05, dying.lifetime))
            y = y - 10 * easeIn(p)
            sx = sx * (1 + 0.06 * p)
            sy = sy * (1 - 0.14 * easeIn(p))
        end
        box:SetVisible(true)
    elseif dying then
        -- Player presentation is a separate path, not AbstractMonster.die.
        dying.age = dying.age + dt
        local p = clamp(dying.age / T.slow)
        ink, flash, alpha = id == "player" and C.danger or C.goldBright, 1 - easeOut(p), 1 - easeIn(p)
        sx, sy = sx * (1 + p * OVERSHOOT), sy * (1 - easeIn(p) / 2)
        y = y - S.m * easeIn(p)
        local impact = box:GetChild("impact")
        impact:SetVisible(p < 1) impact:SetAnchoredPosition(0, 0)
        impact:SetLocalScale(1 + easeOut(p), 1 + easeOut(p), 1)
        tint(ctx,impact, id == "player" and C.danger or C.geo, (1 - p) * 0.8)
        box:SetVisible(p < 1)
        if p >= 1 then ctx.state.dying[id] = nil end
    end
    return y,sx,sy,ink,flash,alpha
end
-- A completed visual lifecycle retires its presentation row as well as its
-- native handle. Queued minion events may keep the same historical frame active
-- after their leader's independent death clock has finished.
local function retireActorRow(ctx,id)
    for index=#(ctx.state.enemyRows or {}),1,-1 do
        if ctx.state.enemyRows[index].id==id then table.remove(ctx.state.enemyRows,index)end
    end
    if ctx.surfaces then ctx.surfaces:release(id)end
end
-- AbstractMonster.updateDeathAnimation precedes TintEffect.update each frame.
-- Advance even without a bound control; missing display capacity must not change death time.
function M.advanceDeaths(ctx,dt)
    for id,dying in pairs(ctx.state.dying) do
        if id ~= "player" then
            dying.age=dying.age+dt
            local lifetime=dying.lifetime
            if ctx.state.rewardTransition then
                lifetime=math.min(lifetime,T.slow)
            end
            if dying.dissolve then
                local p=clamp(dying.age/math.max(0.05,lifetime))
                dying.alpha=clamp((1-p)^1.6)
            else
                dying.alpha=clamp((dying.alpha or 1)*(1-3*dt))
                if ctx.state.rewardTransition then
                    dying.alpha=math.min(dying.alpha,clamp(1-dying.age/lifetime))
                end
            end
            if dying.age>lifetime then
                local _,box=ctx.actor(id)
                if box then box:SetVisible(false) MonsterArt.clearBox(box) end
                ctx.state.dying[id]=nil
                if ctx.state.lastPose then ctx.state.lastPose[id]=nil end
                retireActorRow(ctx,id)
            end
        end
    end
end
function M.advanceEscapes(ctx,dt)
    for id,escaping in pairs(ctx.state.escaping)do
        if Escape.advance(escaping,dt,Theme.canvas.base[1]/1920,ctx.state.rewardTransition)then
            local _,box=ctx.actor(id)
            if box then box:SetVisible(false);MonsterArt.clearBox(box)end
            ctx.state.escaped[id]=true
            ctx.state.escaping[id],ctx.state.effects[id],ctx.state.poses[id],ctx.state.tints[id]=nil,nil,nil,nil
            if ctx.state.lastPose then ctx.state.lastPose[id]=nil end
            retireActorRow(ctx,id)
        end
    end
end
local function portraitTone(ctx,id,base,ink,flash)
    local tone=flash > 0 and mix(base,ink,flash*FLASH) or base
    local dying=ctx.state.dying[id]
    if dying and id~="player" then tone=dying.tone or base end
    ctx.state.tints=ctx.state.tints or {}
    ctx.state.tints[id]={r=tone.r,g=tone.g,b=tone.b,a=tone.a}
    return tone
end
local function retireUnboundFeedback(ctx,id)
    ctx.state.effects[id],ctx.state.poses[id]=nil,nil
    if ctx.state.lastPose then ctx.state.lastPose[id]=nil end
    if id=="player" then ctx.state.dying[id]=nil end
end
local function sampleEffect(ctx, effect, dt)
    effect.age = effect.start and ctx.state.vfx.time - effect.start or effect.age + dt
    return {age=effect.age,detail=effect.detail,style=effect.style,kind=effect.kind,
        after=math.max(0,effect.age-effect.stop),frozen=effect.age<effect.stop,
        lost=hurts(effect.kind) and (effect.detail.amount or 0)>0,heavy=effect.style.weight=='heavy'}
end
local function idleOptions(ctx)
    local platform = ctx.platform
    local factory = platform and platform.visualQualityFactory
    local tier = factory and type(factory.currentTier) == 'function' and factory.currentTier() or (platform and platform.qualityTier) or 'A'
    local shadow = ctx.state.shadow
    return {
        reducedMotion = ctx.state.reducedMotion or (platform and platform.reducedMotion) == true,
        qualityTier = tier,
        character = shadow and shadow.character,
        hoverEnabled = true,
    }
end
local function poseUnchanged(cache, x, y, sx, sy, tone, alpha, motionState)
    return cache and cache.x == x and cache.y == y and cache.sx == sx and cache.sy == sy
        and cache.r == tone.r and cache.g == tone.g and cache.b == tone.b and cache.a == alpha
        and cache.ms == motionState
end
local function storePose(ctx, id, x, y, sx, sy, tone, alpha, motionState)
    ctx.state.lastPose = ctx.state.lastPose or {}
    local entry = ctx.state.lastPose[id]
    if not entry then entry = {}; ctx.state.lastPose[id] = entry end
    entry.x, entry.y, entry.sx, entry.sy = x, y, sx, sy
    entry.r, entry.g, entry.b, entry.a, entry.ms = tone.r, tone.g, tone.b, alpha, motionState
end
function M.paint(ctx,id, dt, shakes)
    local unit, box = ctx.actor(id)
    if not box then retireUnboundFeedback(ctx,id);return end
    local base = id == "player" and C.buttonPressedText or C.text
    local ink, flash, alpha = base, 0, 1
    local posed = ctx.state.poses[id]
    local motionState=ActorMotion.state(unit,posed,ctx.state.effects[id],ctx.state.dying[id],ctx.state.escaping[id])
    local x,y,sx,sy=ActorMotion.idle(unit,id,ctx.state.idleClock or 0,motionState,T.actorIdle,ctx.platform.nativeMonsterArtEnabled,idleOptions(ctx))
    if posed then
        posed.age = posed.start and ctx.state.vfx.time - posed.start or posed.age + dt
        local px, ps, done = pose(posed.keys, posed.age)
        if motionState=='action' then x, sx, sy = px, ps, ps end
        if done then ctx.state.poses[id] = nil end
    end
    local effect = ctx.state.effects[id]
    if effect then
        local sample=sampleEffect(ctx,effect,dt)
        local impact,shield=box:GetChild('impact'),box:GetChild('shield')
        x,y,ink,flash=paintMotion(id,effect,sample,shakes,x,y,ink,flash)
        local window=paintImpact(ctx,id,impact,effect,sample)
        paintShield(ctx,box,shield,sample)
        paintNumber(ctx,id,box,effect,sample,window)
    end
    y,sx,sy,ink,flash,alpha=paintDying(ctx,id,box,dt,y,sx,sy,ink,flash,alpha)
    local escaping=ctx.state.escaping[id]
    if escaping then x,sx=Escape.pose(escaping,x,sx)end
    y=ctx.poseGroundShadow(id,box,x,y,sx,sy,alpha,motionState)
    local tone=portraitTone(ctx,id,base,ink,flash)
    local finalAlpha=alpha*MonsterArt.aimOpacity(box)
    if motionState=='idle' and poseUnchanged(ctx.state.lastPose and ctx.state.lastPose[id],x,y,sx,sy,tone,finalAlpha,motionState) then
        return
    end
    storePose(ctx,id,x,y,sx,sy,tone,finalAlpha,motionState)
    local portrait = box:GetChild("portrait")
    portrait:SetAnchoredPosition(x, y)
    portrait:SetLocalScale(sx, sy, 1)
    if id == "player" and ctx.platform.portraits then ctx.platform.portraits:battlePose(x,y,sx,sy,dt,motionState) end
    tint(ctx,portrait,tone,finalAlpha)
    MonsterArt.pose(box,x,y,sx,sy,tone,alpha)
    LowCostArt.pose(box,x,y,sx,sy,tone,alpha,ctx.platform)
end
return M
