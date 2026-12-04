-- Native presentation for route strokes, fitted Boss art and map reveal. The map owner
-- supplies its viewport and world positions and retains navigation state.
local Layout = require('abyss_map_layout')
local Theme = require('abyss_theme')
local M = {}
local function child(control, name) return assert(control:GetChild(name), 'missing map UI control ' .. name) end

function M.trimRoute(source,target,currentNodeId,dashed,x1,y1,x2,y2,inset)
    local r1, r2
    if dashed then
        local offset1, offset2
        r1, offset1 = inset(source,currentNodeId)
        r2, offset2 = inset(target,currentNodeId)
        y1, y2 = y1 + offset1, y2 + offset2
    else
        -- Preserve the original single-line MapEdge radii.
        local map,sts = Theme.layout.map,Layout.sts
        r1 = source.type=="boss" and map.bossNode*sts.bossRadius or map.node*sts.srcRadius
        r2 = target.type=="boss" and map.bossNode*sts.bossRadius or map.node*sts.dstRadius
    end
    local len = math.sqrt((x2-x1)^2+(y2-y1)^2)
    local length = len-r1-r2
    if length<=0 then return end
    local ux,uy = (x2-x1)/len,(y2-y1)/len
    return length,x1+ux*r1,y1+uy*r1,x2-ux*r2,y2-uy*r2
end

-- Monotone Y preserves viewport clipping; the curve is presentation-only.
function M.routePoint(x1,y1,x2,y2,t,seed)
    local bend=(seed%2==0 and 1 or -1)*(5+seed%6)
    local sway=math.sin(2*math.pi*t)*math.sin(math.pi*t)*(seed%3-1)
    return x1+(x2-x1)*t+bend*4*t*(1-t)+sway,y1+(y2-y1)*t
end

function M.paintRouteDashes(control,firstDash,sourceId,targetId,route,width,ink,active)
    local seed=0
    local identity=tostring(sourceId)..':'..tostring(targetId)
    for i=1,#identity do seed=(seed*31+identity:byte(i))%997 end
    local ux,uy=(route.x2-route.x1)/route.length,(route.y2-route.y1)/route.length
    -- Anchor the ends and clip without shifting the dash pattern.
    local count=math.max(1,math.min(8,math.floor(route.length/12)))
    local intervals=count-.32
    for i=1,8 do
        if not active() then return false end
        local dash=i==1 and firstDash or child(control,'routeInk'..i)
        local first,last=math.max(route.a,(i-1)/intervals),math.min(route.b,(i-.32)/intervals)
        dash:SetVisible(last>first)
        if last>first and active() then
            local sx,sy=M.routePoint(route.x1,route.y1,route.x2,route.y2,first,seed)
            local ex,ey=M.routePoint(route.x1,route.y1,route.x2,route.y2,last,seed)
            local cx,cy=(sx+ex)/2-route.x,(sy+ey)/2-route.y
            dash:SetAnchoredPosition(cx*ux+cy*uy,-cx*uy+cy*ux)
            dash:SetSizeDelta(math.sqrt((ex-sx)^2+(ey-sy)^2),width)
            dash.localRotationZ=math.atan(ey-sy,ex-sx)*180/math.pi-control.localRotationZ
            dash.imageColor=ink
        end
    end
    return active()
end

-- STS MapEdge/MapDot: sample the centreline from the destination back,
-- with a fixed phase and small deterministic jitter on interior strokes.
function M.bossRouteDashes(x1,y1,x2,y2,seed)
    local style=Layout.bossRoute
    local dx,dy=x1-x2,y1-y2
    local length=math.sqrt(dx*dx+dy*dy)
    local first=style.bossReserve+style.pitch*(seed%101)/200
    local count=1+math.floor((length-style.sourceReserve-first)/style.pitch)
    local dashes={}
    local slope=math.atan(-dy,-dx)
    for i=1,count do
        local distance=first+(i-1)*style.pitch
        local x,y=x2+dx*distance/length,y2+dy*distance/length
        local angle=slope
        if i>1 and i<count then
            seed=(seed*31+17)%997
            local offset=(seed%11-5)*.25
            x,y=x-dy/length*offset,y+dx/length*offset
            angle=angle+(seed%19-9)*math.pi/180
        end
        local half=style.length/2
        dashes[i]={x=x,y=y,dx=half*math.cos(angle),dy=half*math.sin(angle),angle=angle*180/math.pi}
    end
    return dashes
end
-- Clip the straight dash chords in the existing world-to-viewport transform.
function M.clipBossDash(x1,y1,x2,y2,left,bottom,right,top)
    local first,last=0,1
    local function clip(v,d,lo,hi)
        if math.abs(d)<1e-9 then return v>=lo and v<=hi end
        local a,b=(lo-v)/d,(hi-v)/d
        if a>b then a,b=b,a end
        first,last=math.max(first,a),math.min(last,b)
        return last>first
    end
    local dx,dy=x2-x1,y2-y1
    if not clip(x1,dx,left,right) or not clip(y1,dy,bottom,top) then return end
    return x1+first*dx,y1+first*dy,x1+last*dx,y1+last*dy
end
local function visibleBossDash(mark,scroll,v,margin)
    local x,y=mark.x,mark.y-scroll
    local x1,y1,x2,y2=x-mark.dx,y-mark.dy,x+mark.dx,y+mark.dy
    local left,bottom,right,top=v.left+margin,v.bottom+margin,v.right-margin,v.top-margin
    local minX,maxX=math.min(x1,x2),math.max(x1,x2)
    if maxX<left or minX>right or y2<bottom or y1>top then return end
    if minX>=left and maxX<=right and y1>=bottom and y2<=top then return x1,y1,x2,y2 end
    return M.clipBossDash(x1,y1,x2,y2,left,bottom,right,top)
end
function M.routeColours(mounted, defaults, pathColour)
    if not mounted then return defaults end
    -- MapRoomNode.java uses steady ink for all MapEdges after update.
    local palette=Theme.color.mapCanvas
    if not palette.available then palette=Theme.v25Battle.color.mapCanvas end
    local active,locked=pathColour(palette.available,1),pathColour(palette.far,1)
    return {taken=active,next=active,future=locked,far=locked}
end

function M.overlaps(v,fx,radius)
    local r=math.max(Layout.bossInk.size/2,radius or 0)
    local x,y=fx.x,fx.y
    return x+r>v.left and x-r<v.right and y+r>v.bottom and y-r<v.top
end

function M.returnReveal(panel,colour)
    local shade,initialAlpha
    local remaining,alpha,owner
    local function paint(value)
        if alpha==value then return end
        alpha=value
        shade.imageColor=colour(0,0,0,value)
    end
    local function cancel()
        if not remaining then return end
        remaining,alpha,owner=nil,nil,nil
        if shade.alive~=false then shade:SetVisible(false) end
    end
    local function start()
        if not shade or shade.alive==false then
            local paper=panel:GetChild('v25MapPaper')
            local background=paper or panel:GetChild('mapGroup1')
            shade=background and background:GetChild('mapReturnShade')
            -- Start the V25 parchment near #3F3F3A over its dark room backdrop.
            initialAlpha=paper and 144 or 64
        end
        if not shade or shade.alive==false then return false end
        local ticket={}
        owner,remaining=ticket,1
        paint(initialAlpha)
        if owner~=ticket then return false end
        shade:SetVisible(true)
        if not owner and shade.alive~=false then shade:SetVisible(false) end
        return owner==ticket
    end
    local function update(dt)
        if not remaining or dt<=0 then return end
        -- DungeonMap fades toward 1 with fadeLerpSnap. Track its complement.
        -- Limit unusually large frame deltas so the paper cannot flash to full.
        remaining=remaining*(1-12*math.min(dt,1/30))
        if remaining<.01 then cancel()
        else paint(math.floor(initialAlpha*remaining+.5)) end
    end
    return start,update,cancel
end

function M.new(panel,viewport,colour,imageSource,roomSeed)
    local bossViewport = panel:GetChild("bossViewport")
    local view = {mounted=bossViewport~=nil}
    local bossHost, bossRing, bossOverflow, bossOriginX, bossOriginY
    if bossViewport then
        bossHost = child(bossViewport,"bossInkHost")
        bossRing = child(bossViewport,"bossRing")
        bossOverflow = child(panel,"bossRouteOverflow")
        local v=viewport
        bossOriginX,bossOriginY=(v.left+v.right)/2,(v.bottom+v.top)/2
        bossViewport:SetAnchoredPosition(bossOriginX,bossOriginY)
        bossViewport:SetSizeDelta(v.right-v.left,v.top-v.bottom)
    end
    function view.fittedRing() return bossRing end
    function view.variant(bossName)
        return bossHost and Layout.bossInk.variants[bossName]
    end
    local inkSlots, inkColours, paintedBossInk
    local shown=false
    local function alive(active) return not active or active() end
    function view.paint(art, fx, active)
        if art ~= paintedBossInk then
            if not inkSlots then
                inkSlots, inkColours = {}, {}
                for i = 1, Layout.bossInk.cap do
                    inkSlots[i] = child(bossHost, string.format("ink%02d", i - 1))
                end
                for i, c in ipairs(Layout.bossInk.palette) do inkColours[i] = colour(c[1],c[2],c[3],255) end
            end
            for i, image in ipairs(inkSlots) do
                if not alive(active) then return false end
                local shape = art[i]
                if shape then
                    image:SetImage(imageSource,shape[1])
                    image.imageColor = inkColours[shape[2]]
                    image:SetAnchoredPosition(shape[3],shape[4])
                    image:SetSizeDelta(shape[5],shape[6])
                    image:SetLocalRotation(shape[7],shape[8],shape[9])
                end
                image:SetVisible(shape ~= nil)
            end
            if not alive(active) then return false end
            paintedBossInk = art
        end
        if not alive(active) then return false end
        bossHost:SetAnchoredPosition(fx.x-bossOriginX,fx.y-bossOriginY)
        bossHost:SetVisible(true)
        if not alive(active) then return false end
        shown=true
        return true
    end

    local routeMarks, overflowSlots, overflowUsed = {}, {}, 0
    function view.resetRoutes() routeMarks={} end
    local function paintBossDash(dash,mark,ax,ay,bx,by,width,ink,active)
        dash:SetAnchoredPosition((ax+bx)/2,(ay+by)/2)
        if not alive(active) then return false end
        dash:SetSizeDelta(math.sqrt((bx-ax)^2+(by-ay)^2),width)
        if not alive(active) then return false end
        dash.localRotationZ=mark.angle
        dash.imageColor=ink
        dash:SetVisible(true)
        return alive(active)
    end
    function view.finishRoutes(used, active)
        for i=used+1,overflowUsed do
            if not alive(active) then return false end
            overflowSlots[i]:SetVisible(false)
        end
        if not alive(active) then return false end
        overflowUsed=used
        return true
    end
    local function finishBossEdge(control, count, slots, width, active)
        for i=count+1,slots do
            if not alive(active) then return false end
            child(control,'routeInk'..i):SetVisible(false)
        end
        if not alive(active) then return false end
        control:SetAnchoredPosition(0,0)
        control:SetSizeDelta(1,width)
        control.localRotationZ=0
        return alive(active)
    end
    local function paintOverflowDash(used, style, mark, ax, ay, bx, by, width, ink, active)
        used = used + 1
        assert(used <= style.overflow, "map UI Boss route capacity exceeded")
        local dash = overflowSlots[used] or child(bossOverflow, 'dash' .. used)
        overflowSlots[used] = dash
        if used > overflowUsed then overflowUsed = used end
        return used, paintBossDash(dash, mark, ax, ay, bx, by, width, ink, active)
    end
    function view.paintRoute(control,source,target,width,ink,used,scroll,worldPosition,active)
        local style,v=Layout.bossRoute,viewport
        local x1,y1=worldPosition(source)
        local x2,y2=worldPosition(target,style.lift)
        if y2<v.bottom+scroll or y1>v.top+scroll then control:SetVisible(false);return used end
        local key=source.id..":"..target.id
        local marks=routeMarks[key]
        if not marks then
            marks=M.bossRouteDashes(x1,y1,x2,y2,roomSeed(key))
            routeMarks[key]=marks
        end
        local slots=style.sharedSlots
        local any=false
        for i,mark in ipairs(marks) do
            if not alive(active) then return used end
            local ax,ay,bx,by=visibleBossDash(mark,scroll,v,width/2)
            if i<=slots then
                local dash=child(control,'routeInk'..i)
                if ax then
                    any=true
                    if not paintBossDash(dash,mark,ax,ay,bx,by,width,ink,active) then return used end
                else dash:SetVisible(false) end
            elseif ax then
                local ok
                used, ok = paintOverflowDash(used,style,mark,ax,ay,bx,by,width,ink,active)
                if not ok then return used end
            end
        end
        if not alive(active) then return used end
        if any and not finishBossEdge(control,#marks,slots,width,active) then return used end
        control:SetVisible(any)
        return used
    end

    function view.ring(ring, fx, fit, circled, active)
        if fit then
            ring:SetVisible(false)
            if not alive(active) then return nil end
            ring=bossRing
        end
        ring:SetVisible(circled)
        if not alive(active) then return nil end
        ring.localRotationZ = fx.angle
        if circled and fit then ring:SetAnchoredPosition(fx.x-bossOriginX,fx.y-bossOriginY) end
        return ring
    end
    local shiftedHits={}
    local function fittedHit(hit,fx,size)
        local v,r=viewport,size/2
        local left,right=math.max(v.left,fx.x-r),math.min(v.right,fx.x+r)
        local bottom,top=math.max(v.bottom,fx.y-r),math.min(v.top,fx.y+r)
        if not (right>left and top>bottom) then return false end
        local x,y=(left+right)/2-fx.x,(bottom+top)/2-fx.y
        hit:SetAnchoredPosition(x,y)
        hit:SetSizeDelta(right-left,top-bottom)
        shiftedHits[hit]=(x~=0 or y~=0) and true or nil
        return true
    end
    function view.placeHit(hit,fx,fit,size)
        if fit then return fittedHit(hit,fx,size) end
        if shiftedHits[hit] then hit:SetAnchoredPosition(0,0);shiftedHits[hit]=nil end
        hit:SetSizeDelta(size,size)
        return true
    end
    function view.beginRooms() shown=false end
    function view.finishRooms(active)
        if bossHost and not shown and alive(active) then
            bossHost:SetVisible(false)
            if alive(active) then bossRing:SetVisible(false) end
        end
    end
    function view.hide(active)
        if not bossHost or not alive(active) then return end
        bossHost:SetVisible(false)
        if not alive(active) then return end
        bossRing:SetVisible(false)
        if alive(active) then view.finishRoutes(0, active) end
    end
    return view
end

return M
