-- Bash and Heavy Blade use the seven leaves of the existing heavy effect. The blade
-- stays in the wielder's hand; the target owns the descending cut and the floor impulse.
local images = require("content.data_rules").groundStrikeImages
local Heavy = {}
local min, max, sin, cos, pi = math.min, math.max, math.sin, math.cos, math.pi
local function clamp(t) return min(1, max(0, t)) end
local function ease(t) t = clamp(t); return t*t*(3-2*t) end

function Heavy.timing(card)
    if card == "bash" then return 0.30, 0.69 end
    if card == "heavy_blade" then return 0.39, 0.83 end
end

function Heavy.swing(t, at, duration)
    local coil = ease(t / (at * 0.69))
    local drop = ease((t - at * 0.69) / (at * 0.31))
    local settle = 1 - ease((t - at - 0.065) / (duration - at - 0.065))
    local x = (-13*coil + 48*drop) * settle
    local y = (-6*coil + 15*drop - 13*ease((t-at)/0.07)) * settle
    return x, y, (11*coil - 27*drop)*settle, 1 + 0.045*coil*settle, 1 - 0.075*coil*settle
end

function Heavy.stagger(t, boss)
    local kick = (0.58 + 0.42*ease(t/0.05)) * (1-ease((t-0.08)/0.25))
    if boss then kick = kick * 0.55 end
    return 29*kick, -8*kick, -13*kick, 1+0.07*kick, 1-0.13*kick
end

local leaves = {
    {"stone0","greatsword"}, {"facet0","cutReflection"}, {"stone1","pointFlash"},
    {"facet1","groundCrack"}, {"stone2","cluster"}, {"facet2","stone"}, {"shock","stone"},
}

local function bind(p, hit)
    hit.heavyLeaves = {}
    for i, entry in ipairs(leaves) do
        local node = p:child(hit.effect, entry[1])
        hit.heavyLeaves[i] = node
        p:setImage(node, images[entry[2]])
        p:setVisible(node, false)
    end
end

local function draw(p,node,x,y,w,h,angle,r,g,b,alpha)
    p:setVisible(node, alpha > 0.012)
    if alpha <= 0.012 then return end
    p:setPos(node,x,y)
    p:setSize(node,w,h)
    p:setRotZ(node,angle)
    p:setImageColor(node,r,g,b,alpha)
end

function Heavy.sample(hit,p,source)
    if not hit.heavyLeaves then bind(p,hit) end
    local n, t, at = hit.heavyLeaves, hit.elapsed, hit.at
    local age = t - at
    local long = hit.cue.cardId == "heavy_blade"
    local span = long and 136 or 111
    local coil = ease(t/(at*0.69))
    local drop = ease((t-at*0.69)/(at*0.31))
    local fade = 1-ease((age-0.055)/0.15)
    local bx,by = Heavy.swing(t,at,hit.duration)
    local gripX,gripY = source.x-hit.actor.x+21+bx*1.4,source.y-hit.actor.y+18+by*1.4
    -- The item painting places the grip at (+.31,+.34) from its centre.
    local rotation = -82-47*coil+214*drop
    local rad = rotation*pi/180
    local hx,hy = span*0.31,span*0.34
    draw(p,n[1],gripX-(hx*cos(rad)-hy*sin(rad)),gripY-(hx*sin(rad)+hy*cos(rad)),
        span,span,rotation,1,0.94,0.85,fade)
    if age < 0 then
        -- A single glint gathers at the weapon shoulder without lighting the screen.
        local along = span*0.38
        draw(p,n[3],gripX-along*cos(rad+0.85),gripY-along*sin(rad+0.85),
            30*coil+1,22*coil+1,12,1,0.82,0.43,coil*(1-drop)*0.86)
        return
    end
    local fall = ease(age/0.11)
    local cut = 1-ease((age-0.065)/0.12)
    draw(p,n[2],-19+30*fall,32-62*fall,105+82*fall,33-17*fall,-56,1,0.79,0.39,cut)
    draw(p,n[3],-9+20*fall,22-37*fall,76-50*fall,54-35*fall,-8,1,0.94,0.73,cut)
    local ground = clamp((age-0.05)/(hit.duration-at-0.05))
    local travel = 1-(1-ground)^3
    local floorY = -80
    draw(p,n[4],8+7*travel,floorY+3,226*travel+1,11+5*travel,0,1,0.71,0.30,
        min(1,ground*14)*(1-ground))
    draw(p,n[5],6+8*travel,floorY+7+10*ground,15+179*travel,8+23*sin(pi*ground),0,
        0.68,0.63,0.55,min(1,ground*9)*(1-ground)^2*0.76)
    for i=1,2 do
        local dir=i==1 and -1 or 1
        local hop=sin(pi*ground)
        local size=(i==1 and 23 or 30)*(1-0.34*ground)
        draw(p,n[5+i],8+dir*(12+(i==1 and 58 or 76)*ground),
            floorY+7+(i==1 and 39 or 53)*hop,size,size*0.74,dir*(12+126*ground),
            0.90,0.79,0.62,min(1,ground*14)*(1-ease((ground-0.73)/0.27)))
    end
end
return Heavy
