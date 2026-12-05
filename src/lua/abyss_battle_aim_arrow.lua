-- Paint the existing pooled aim controls; no input or card state ownership.
local Theme=require("abyss_theme")
local D,C=Theme.layout.cardDrag,Theme.color
local M={}
local function renderOfficialArrow(layer,aiming,sx,sy,ex,ey,enemy,tint,phase,lock)
    local style=Theme.officialAssets.battleAim
    local n=D.aimDots
    local cx,cy=sx-(ex-sx)/4,ey+(ey-sy)/2
    local colour=enemy and style.locked or style.idle
    local flowPhase=phase or 0
    for i=1,n-1 do
        local dot=layer:GetChild('aim'..i)
        dot:SetVisible(aiming==true)
        if aiming then
            local t,u=(i-1)/n,1-(i-1)/n
            local size=D.aimDot[1]+(D.aimDot[2]-D.aimDot[1])*t
            local wave=math.max(0,math.sin((t-flowPhase)*math.pi*4))
            local pulse=1+(enemy and 0.18 or 0.08)*wave
            local dx=2*u*(cx-sx)+2*t*(ex-cx)
            local dy=2*u*(cy-sy)+2*t*(ey-cy)
            dot:SetAnchoredPosition(u*u*sx+2*u*t*cx+t*t*ex,u*u*sy+2*u*t*cy+t*t*ey)
            dot:SetSizeDelta(size*pulse,size*pulse)
            dot.localRotationZ=math.atan(dy,dx)*180/math.pi-90
            tint(dot,colour)
        end
    end
    local head=layer:GetChild('aim'..n);head:SetVisible(aiming==true)
    if not aiming then return end
    local t=math.min(1,math.max(0,lock or 0))
    local spring=1-2^(-10*t)*math.cos(t*math.pi*6)
    local scale=enemy and 1+(style.lockScale-1)*spring or 1
    local angle=math.atan(ey-cy,ex-cx)-math.pi/2
    -- The approved compound glyph has its apex 4 + 26/2 units above its
    -- centre (official-battle-hud). Pin that visible apex, including lock scale.
    local apex=17*scale
    head:SetAnchoredPosition(ex+math.sin(angle)*apex,ey-math.cos(angle)*apex)
    head:SetSizeDelta(style.headSize,style.headSize)
    head:SetLocalScale(scale,scale,1)
    head.localRotationZ=angle*180/math.pi
    tint(head:GetChild('tip'),colour);tint(head:GetChild('stem'),colour)
end
function M.render(layer, aiming, sx, sy, ex, fy, enemy, tint, phase, lock)
    if Theme.presentationProfile=='official-assets-first' then
        return renderOfficialArrow(layer,aiming,sx,sy,ex,fy,enemy,tint,phase,lock)
    end
    phase = phase or 1
    local n = D.aimDots
    local bend = D.aimBend or {0, 0}
    local cx, cy = sx - (ex-sx)*bend[1], fy + (fy-sy)*bend[2]
    for i = 1, n do
        local dot = layer:GetChild("aim" .. i)
        local t = i == n and 1 or (i-1+phase)/n
        dot:SetVisible(aiming == true)
        if aiming then
            local u = 1-t
            local size = D.aimDot[1] + (D.aimDot[2]-D.aimDot[1])*t
            dot:SetAnchoredPosition(u*u*sx + 2*u*t*cx + t*t*ex, u*u*sy + 2*u*t*cy + t*t*fy)
            dot:SetSizeDelta(size, size)
            -- Compatibility trail: gold with a red tail on enemy lock.
            dot.localRotationZ = 0
            tint(dot, (enemy and t > 0.6) and C.danger or C.goldBright)
        end
    end
end
return M
