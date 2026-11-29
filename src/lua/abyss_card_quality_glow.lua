-- Static quality templates own one (C) or two (A/B) painted silhouettes.
-- The selected burst temporarily uses the already visible outer silhouette.
local M={}
local function write(part,method,...)
    assert(part[method](part,...)~=false,'card highlight setter rejected')
end
function M.clear(state)
    local ok=true
    for _,group in ipairs(state.layers)do
        if group.alive~=false then
            local accepted,result=pcall(group.SetVisible,group,false)
            ok=ok and accepted and result~=false
        end
    end
    state.focused,state.flashAge=nil,nil
    return ok
end
local function colour(group,c,color)
    for _,leaf in ipairs(group:GetChildren())do leaf.imageColor=color(c.r,c.g,c.b,c.a or 255)end
end
local function focus(state,focused,theme)
    local style=theme.officialAssets.battleCardChrome.glow.staticFocus[focused and 'selected' or 'normal']
    for i,group in ipairs(state.layers)do
        write(group,'SetLocalScale',1,1,1)
        colour(group,style.colours[i],state.color)
        write(group,'SetVisible',true)
    end
    state.focused,state.flashAge=focused,focused and 0 or nil
end
function M.create(rim,tier,color)
    local layers={assert(rim:GetChild('softEdge'))}
    if tier~='C' then layers[2]=assert(rim:GetChild('pulseEdge'))end
    return {layers=layers,color=color}
end
function M.bind(state,focused,theme)
    if focused==state.focused then return end
    local ok,err=pcall(focus,state,focused,theme)
    if not ok then M.clear(state);error(err,0) end
end
function M.tick(state,dt,theme)
    if not state.flashAge or dt<=0 then return end
    local assets=theme.officialAssets
    local glow=assets.battleCardChrome.glow
    -- This tier-local pulse reuses the selected silhouette; the hotfix does
    -- not carry the unrelated card-flight animation theme.
    local feedback=assets.cardPlayFeedback
    local burst=feedback and feedback.selection
    local duration=burst and burst.duration or .24
    local expansion=burst and burst.expansion or glow.expansion[2]
    local highlight=burst and burst.colour or glow.colour
    local age=state.flashAge+dt
    local progress=math.min(1,age/duration)
    local outer=state.layers[#state.layers]
    local style=glow.staticFocus.selected
    local target=style.colours[#state.layers]
    local k=(1-progress)^2
    local function lerp(key)
        return math.floor((target[key] or 255)*(1-k)+(highlight[key] or 255)*k+.5)
    end
    local scale=1+(expansion-1)*4*progress*(1-progress)
    write(outer,'SetLocalScale',scale,scale,1)
    colour(outer,{r=lerp('r'),g=lerp('g'),b=lerp('b'),a=lerp('a')},state.color)
    state.flashAge=progress<1 and age or nil
end
return M
