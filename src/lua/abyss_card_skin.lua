-- Shared read-only native card decoration. All colours and dimensions come from Theme.
local Theme=require('abyss_theme')
local Roots=require('abyss_card_quality_roots')
local M={}
local surface,surfaceEnabled=nil,false
local surfaceVisibility=setmetatable({},{__mode='k'})
local surfaceHasCost=setmetatable({},{__mode='k'})
local surfaceDecorations
local function restoreSurfaceDecorations()
    for box in pairs(surfaceVisibility)do
        if box.alive~=false then
            surfaceDecorations(box,false)
            for _,name in ipairs({'costCore','costDisc'})do box:GetChild(name):SetVisible(surfaceHasCost[box]==true)end
        end
    end
    surfaceVisibility=setmetatable({},{__mode='k'})
    surfaceHasCost=setmetatable({},{__mode='k'})
end
function M.configureSurface(value,api)
    surfaceEnabled=false
    local released=not surface or surface:onDestroy()
    restoreSurfaceDecorations()
    if not released then return false end
    surface=require('abyss_v25_card_surface').new(value,api)
    surfaceEnabled=type(value)=='table' and value.enabled==true
    return true
end
function M.beginFrame()
    if surface and not surfaceEnabled then surface:clear()end
    if surface then return surface:beginFrame()end
end
function M.endFrame(token,scopes)
    if not surface then return end
    surface:endFrame(token,scopes)
    for box,ready in pairs(surfaceVisibility)do
        if ready and box.alive~=false and not surface:isReady(box)then
            surfaceDecorations(box,false)
            for _,name in ipairs({'costCore','costDisc'})do box:GetChild(name):SetVisible(surfaceHasCost[box]==true)end
        end
    end
end
function M.clearSurface()
    local released=not surface or surface:clear()
    restoreSurfaceDecorations()
    return released
end
function M.destroySurface()
    surfaceEnabled=false
    local released=not surface or surface:onDestroy()
    restoreSurfaceDecorations()
    if released then surface=nil end
    return released
end
local config=Theme.cardSkin
local roundNames={'vertical','horizontal','corner-1_-1','corner-1_1','corner1_-1','corner1_1'}
local windowNames={skill=roundNames,power={'arch','base'},attack={'upper','point'}}
local emblemNames={HT={'petal0','petal1','petal2','petal3','petal4'},AR={'moon'},FR={'water','tip'},RD={'bolt','tail'},curse={'slash','backslash'}}
local phases=setmetatable({},{__mode='k'})
local activeHalos=setmetatable({},{__mode='k'})
local decorations=setmetatable({},{__mode='k'})
local pillWidths=setmetatable({},{__mode='k'})
local bodyMaterialKinds=setmetatable({},{__mode='k'})
local ribbonColours=setmetatable({},{__mode='k'})
local browserGeometry=setmetatable({},{__mode='k'})
local referenceRoots=setmetatable({},{__mode='k'})
local referenceStates=setmetatable({},{__mode='k'})
local function referenceRoot(box,current)
    local tokens=Theme.officialAssets and Theme.officialAssets.stsCardReference
    if Theme.presentationProfile~='official-assets-first' or not tokens or not tokens.geometry then return end
    box=Roots.cacheKey(box)
    local root=referenceRoots[box]
    if Roots.managed(box) or root==nil or root and root.alive==false then
        local ok,value=pcall(Roots.get,box,'stsReferenceChrome')
        if current and not current() then return end
        root=ok and value or false;referenceRoots[box]=root
    end
    return root or nil
end
local rootGeometry=setmetatable({},{__mode='k'})
local function geometryOf(root)
    local ref=Theme.officialAssets.stsCardReference
    if not ref.geometryByTier then return ref.geometry end
    if rootGeometry[root] then return rootGeometry[root] end
    for _,child in ipairs(root:GetChildren())do
        local tier=child.name:match('^plaqueFace([ABC])$')
        if tier then rootGeometry[root]=assert(ref.geometryByTier[tier]);return rootGeometry[root] end
    end
    return ref.geometry
end
function M.referenceGeometry(box)
    local root=referenceRoot(box)
    return root and (browserGeometry[Roots.cacheKey(box)] or geometryOf(root))
end
function M.bindBrowserTier(box,tier)
    box=Roots.cacheKey(box)
    local reference=Theme.officialAssets.stsCardReference
    browserGeometry[box]=tier and assert(reference.geometryByTier[tier])
    referenceStates[box]=nil
end
function M.referencePlaque(box,root,geometry)
    local suffix=not browserGeometry[Roots.cacheKey(box)] and geometry.cardFaceTier or ''
    return root:GetChild('plaqueFace'..suffix)
end
function M.resetReference(box)
    box=Roots.cacheKey(box)
    referenceRoots[box],referenceStates[box],browserGeometry[box]=nil,nil,nil
    phases[box],activeHalos[box],decorations[box],pillWidths[box]=nil,nil,nil,nil
end
local referenceMaterials={frame='frame',frameRails='frame',frameShadow='frameShadow',frameHighlight='frameHighlight',
    plaqueOutline='frame',plaqueFace='plaque',well='portrait',joint0='frame',joint1='frame'}
local function collectReferenceLeaves(node,list)
    local children=node:GetChildren()
    if #children==0 then list[#list+1]=node
    else for _,child in ipairs(children)do collectReferenceLeaves(child,list)end end
end
local function discoverReferencePortraits(state,portraits)
    if not portraits then return end
    for _,kind in ipairs({'attack','skill','power'})do
        local group=portraits:GetChild(kind)
        if group then
            state.groups[kind]=group
            for _,part in ipairs(group:GetChildren())do
                local key=referenceMaterials[part.name]or'frame'
                if key=='portrait'then
                    state.wells[kind]={};collectReferenceLeaves(part,state.wells[kind])
                else
                    state.materials[key]=state.materials[key]or{}
                    collectReferenceLeaves(part,state.materials[key])
                end
            end
        end
    end
end
local function discoverReferenceFrame(state,frame,parts)
    local capacity=state.geometry.frameCapacity or #state.geometry.frameProfiles.power
    state.materials.frame={}
    for first=1,capacity,50 do
        local index=math.floor((first-1)/50)
        local batch=parts and parts['AbyssDeckBrowserFrame'..index] or frame:GetChild('batch'..index) or frame
        for i=first,math.min(capacity,first+49) do
            local part=assert(batch:GetChild('part'..i),'missing reference card frame part')
            state.frameParts[i]=part
            if not state.geometry.wellProfiles then state.materials.frame[i]=part end
        end
    end
end
local function discoverReferenceWells(state,back)
    local portraits=back:GetChild('portraits')
    if state.geometry.wellProfiles then
        state.wellGroup,state.frameGroup=portraits,state.root:GetChild('frame')
        state.wellParts={}
        for i=1,state.geometry.wellCapacity do state.wellParts[i]=assert(portraits:GetChild('well'..i))end
    else discoverReferencePortraits(state,portraits)end
end
local function discoverReferenceBody(state,back)
    local bodyKinds={bodyFit='outer',paperWell='body',topBevel='shade',leftBevel='shade',rightBevel='outer',bottomBevel='outer',innerLight='bevel',cornerBevel='bevel'}
    local body=state.geometry.cardFaceTier=='C' and back or back:GetChild('body') or back
    for _,part in ipairs(body:GetChildren())do
        if part.name~='portraits' then
            local key=assert(bodyKinds[part.name:match('^([^_]+)')])
            state.bodyMaterials[key]=state.bodyMaterials[key]or{};collectReferenceLeaves(part,state.bodyMaterials[key])
        end
    end
    assert(state.bodyMaterials.outer,'missing reference card body')
end
local function referenceMaterialKind(definition)
    if definition.type=='status' or definition.type=='curse' then return definition.type end
    if definition.color=='blue' then return 'ineffa' end
    if definition.color=='colorless' then return 'colorless' end
    return 'geo'
end
local function referenceState(box,root,templateKind,parts)
    box=Roots.cacheKey(box)
    local state=referenceStates[box]
    if state and state.root.alive~=false and Roots.same(state.root,root) then return state end
    state={root=root,geometry=browserGeometry[box] or geometryOf(root),groups={},materials={},wells={},banner={front={},fold={}},bodyMaterials={},frameParts={}}
    if templateKind then
        -- Read-only browser faces start with the generated common Geo materials.
        state.rarity,state.bodyKind,state.costKind,state.wellKind='common','geo','geo',templateKind..':geo'
    end
    -- One discovery per face. Future types reuse the cached controls.
    local back=parts and parts.AbyssDeckBrowserBack or Roots.get(box,'stsReferenceBack')
    discoverReferenceWells(state,back)
    discoverReferenceFrame(state,root:GetChild('frame'),parts)
    local plaque=M.referencePlaque(box,root,state.geometry);state.materials.plaque={plaque}
    discoverReferenceBody(state,back)
    local banner=parts and parts.AbyssDeckBrowserBanner or root:GetChild('banner')
    for _,part in ipairs(banner:GetChildren())do collectReferenceLeaves(part,state.banner[part.name:match('^front')and'front'or'fold'])end
    local costRoot=box:GetChild('stsReferenceCost'):GetChild('costMaterial')
    state.cost=costRoot
    state.costParts={rim=costRoot:GetChild('rim'),field=costRoot:GetChild('field'),light=costRoot:GetChild('light')}
    referenceStates[box]=state;return state
end
local function skinCurrent(look,control)
    return not look or not look.owns or look.owns() and control.alive~=false
end
local function resolveBodyColours(kind)
    local tokens=Theme.officialAssets.stsCardReference
    local profile=tokens.classProfiles and tokens.classProfiles[kind]
    if profile and profile.body then return profile.body end
    local neutral=(kind=='status'or kind=='curse')and Theme.officialAssets.battleCardBodyMaterials[kind]
    if neutral then return {outer=neutral.outerBevel,shade=neutral.paperBevel,body=neutral.innerWell,bevel=neutral.leftCatchlight} end
    return tokens.character
end
local function referenceBody(state,definition,tint,look,box)
    local kind=referenceMaterialKind(definition)
    if state.bodyKind==kind then return end
    state.bodyKind=nil
    local colours=resolveBodyColours(kind)
    for key,parts in pairs(state.bodyMaterials)do for _,part in ipairs(parts)do tint(part,colours[key])end end
    if skinCurrent(look,box) then state.bodyKind=kind end
end
local function referenceCost(state,definition,tint,look,box)
    local kind=referenceMaterialKind(definition)
    if state.costKind==kind then return end
    state.costKind=nil
    local tokens=Theme.officialAssets.stsCardReference
    local profile=tokens.classProfiles and tokens.classProfiles[kind]
    local palette=profile and profile.cost or tokens.cost
    tint(state.costParts.rim,palette.rim)
    tint(state.costParts.field,palette.face)
    tint(state.costParts.light,palette.light)
    if skinCurrent(look,box) then state.costKind=kind end
end
local function resolvePortraitColour(definition,kind,material)
    local tokens=Theme.officialAssets.stsCardReference
    local profile=tokens.classProfiles and tokens.classProfiles[material]
    if profile and profile.artWells and profile.artWells[kind] then return profile.artWells[kind] end
    local neutral=Theme.officialAssets.battleCardBodyMaterials[definition.type]
    return neutral and neutral.artWell or config.artWells and config.artWells[kind]or tokens.portrait
end
local function referencePortrait(state,definition,tint,look,box)
    local material=referenceMaterialKind(definition)
    local cacheKey=definition.type..':'..material
    if state.wellKind==cacheKey then return end
    state.wellKind=nil
    local colour=resolvePortraitColour(definition,state.kind,material)
    for _,part in ipairs(state.wells[state.kind])do tint(part,colour)end
    if skinCurrent(look,box) then state.wellKind=cacheKey end
end
local function tintReferenceMaterials(materials,rarity,tint)
    for material,parts in pairs(materials)do
        -- Portrait colour belongs to character/neutral material, independently
        -- of rarity. Repainting a banner must not turn a curse well back Geo.
        if material~='portrait'then
            local tone=rarity[material]or rarity.frame
            for _,part in ipairs(parts)do tint(part,tone)end
        end
    end
end
local function referenceBanner(box,definition,tint,root,templateKind,browserParts)
    local state=referenceState(box,root,templateKind,browserParts)
    local key=(definition.rarity=='basic'or definition.rarity=='curse')and'common'or definition.rarity or'common'
    if state.rarity==key then return state end
    local tokens=Theme.officialAssets.stsCardReference
    local rarity=tokens.rarity[key]or tokens.rarity.common
    tintReferenceMaterials(state.materials,rarity,tint)
    for _,part in ipairs(state.banner.front)do
        local material=part.name=='topCatchlight' and 'bannerHighlight' or part.name=='lowerSeam' and 'frameShadow' or 'banner'
        tint(part,rarity[material] or rarity.banner)
    end
    for _,part in ipairs(state.banner.fold)do tint(part,rarity.bannerFold)end
    state.rarity=key;return state
end
function M.paintBanner(box,definition,tint)
    box=Roots.cacheKey(box)
    local reference=referenceRoot(box)
    if reference then referenceBanner(box,definition,tint,reference);return end
    local official=Theme.presentationProfile=='official-assets-first'
    local tones=official and Theme.officialAssets.battleBannerByRarity or Theme.color.rarityBand
    local tone=tones[definition.rarity]or tones.basic
    tint(box:GetChild('nameBand'),tone)
    if not official then return end
    tint(assert(box:GetChild('nativeBannerRight'),'official card banner is required'),tone)
    local ribbon=assert(box:GetChild('nativeRibbon'),'official card ribbon is required')
    if ribbonColours[box]==tone then return end
    for _,part in ipairs(ribbon:GetChildren())do
        if part.name:match('^face')then tint(part,tone)end
    end
    ribbonColours[box]=tone
end
-- Store only a boolean; a cached child handle could retain its weak-key parent.
local flatGroups=setmetatable({},{__mode='k'})
-- Native entry selects approved gold UI independently of illustration flags; nil keeps the legacy palette for isolated previews.
local premium=nil
function M.configure(value)premium=value=='premium' and config.premium or nil end
function M.premium()return premium~=nil end
function M.tick(box,dt)
    box=Roots.cacheKey(box)
    if not activeHalos[box] then return end
    local phase=(phases[box] or 0)+math.max(0,dt);phases[box]=phase
    local scale=.985+.065*math.sin(phase*math.pi*2/1.8)
    box:GetChild('costHalo'):SetLocalScale(scale,scale,1)
end
local function mix(a,b,k)
    local function channel(x,y)return math.floor(x+(y-x)*k+.5)end
    return {r=channel(a.r,b.r),g=channel(a.g,b.g),b=channel(a.b,b.b),a=255}
end
local function painter(platform,current)
    -- NodeUI permits hosts without Color; keep generated colours and update visibility/text.
    return function(control,c)
        if not platform.color or current and not current() then return end
        local colour=platform.color(c.r,c.g,c.b,c.a or 255)
        if not current or current() then control.imageColor=colour end
    end
end
local function flatPart(group,current)
    local flat=flatGroups[group]
    if flat==nil then
        flat=false
        if group.GetChildren then
            local children=group:GetChildren()
            if current and not current() then return end
            for _,child in ipairs(children)do if child.name=='flat' then flat=true;break end end
        end
        flatGroups[group]=flat
    end
    if flat then return group:GetChild('flat')end
end
local function paint(group,names,c,tint,current)
    local flat=flatPart(group,current)
    if current and not current() then return end
    if flat then tint(flat,c);return end
    for _,name in ipairs(names)do
        local part=group:GetChild(name)
        if current and not current() then return end
        tint(part,c)
        if current and not current() then return end
    end
end
local function identity(definition)
    if definition.originalV4 then return definition.originalV4.role end
    if definition.type=='curse' then return 'curse' end
    if definition.color=='colorless' then return 'colorless' end
    return 'traveler'
end
local function frameEdge(box,rarity,selected,tint,current)
    local edge=rarity[1]
    if selected then edge=premium and premium.selected or Theme.color.goldBright end
    local border=box:GetChild('border')
    if current and not current() then return end
    tint(border,edge)
    if current and not current() then return end
    local group=box:GetChild('roundFrame')
    if current and not current() then return end
    paint(group,roundNames,edge,tint,current)
end
function M.paintFocus(box,definition,selected,tint,current)
    box=Roots.cacheKey(box)
    if referenceRoot(box,current) or current and not current() then return false end
    frameEdge(box,config.rarities[definition.rarity] or config.rarities.basic,selected,tint,current)
    if current and not current() then return false end
    decorations[box]=nil
    return true
end
-- Premium chrome must not replace the grey/blue/gold rarity language.
local function frame(box,definition,look,tint)
    local rarity=config.rarities[definition.rarity] or config.rarities.basic
    local function live()return not look.owns or look.owns()end
    frameEdge(box,rarity,look.selected,tint,look.owns)
    if not live() then return end
    tint(box:GetChild('nameRule'),rarity[4])
    if not live() then return end
    local skin=box:GetChild('skin')
    if not live() then return end
    tint(skin:GetChild('gloss'),rarity[4])
    for i=1,config.bandSteps do
        if not live() then return end
        tint(skin:GetChild('band'..i),mix(rarity[2],rarity[3],(i-1)/(config.bandSteps-1)))
    end
end
local function neutralBattleMaterial(definition)
    if Theme.presentationProfile~='official-assets-first' then return end
    if definition.type~='status' and definition.type~='curse' then return end
    return Theme.officialAssets.battleCardBodyMaterials[definition.type]
end
local function setActive(control,active)
    if control and control.alive~=false and type(control.SetActive)=='function' and control.active~=active then
        control:SetActive(active)
    end
end
local function showPart(look,control,visible)
    if not skinCurrent(look,control) then return false end
    control:SetVisible(visible)
    return skinCurrent(look,control)
end
local function showActivePart(look,control,visible)
    if not skinCurrent(look,control) then return false end
    if visible then
        setActive(control,true)
        if not skinCurrent(look,control) then return false end
    end
    control:SetVisible(visible)
    if not skinCurrent(look,control) then return false end
    if not visible then setActive(control,false) end
    return skinCurrent(look,control)
end
local function windowWell(shape,neutral,accent)
    local wells=config.artWells
    return neutral and neutral.artWell or wells and wells[shape] or mix(Theme.color.cardWell,accent,.05)
end
local function window(box,definition,accent,tint,look)
    local shape=definition.type
    local neutral=neutralBattleMaterial(definition)
    if neutral then shape='skill' end
    local rarity=config.rarities[definition.rarity] or config.rarities.basic
    local edge=config.rarityWindow and rarity[4] or accent
    if not windowNames[shape] then shape='attack' end
    if not showPart(look,box:GetChild('artPlate'),false) then return end
    if not showPart(look,box:GetChild('artWell'),false) then return end
    for kind,names in pairs(windowNames)do
        local group=box:GetChild('skin'):GetChild(kind)
        if not showPart(look,group,kind==shape) then return end
        if kind==shape then
            paint(group:GetChild('edge'),names,edge,tint)
            paint(group:GetChild('well'),names,windowWell(shape,neutral,accent),tint)
        end
    end
    paint(box:GetChild('tagEdge'),roundNames,edge,tint)
    if config.typePlate then paint(box:GetChild('tagBody'),roundNames,config.typePlate,tint)end
    tint(box:GetChild('typeEdge'),edge)
end
local function battleBody(box,definition,tint)
    if Theme.presentationProfile~='official-assets-first' then return end
    local kind=(definition.type=='status' or definition.type=='curse') and definition.type or 'red'
    if bodyMaterialKinds[box]==kind then return end
    local prior=bodyMaterialKinds[box]
    if not prior and kind=='red' then bodyMaterialKinds[box]=kind;return end -- generated chrome already has this material
    local material=Theme.officialAssets.battleCardBodyMaterials[kind]
    local body=box:GetChild('nativeCardBody')
    for _,name in ipairs({'outerBevel','paperBevel','recessShadow','innerWell'})do
        paint(body:GetChild(name),roundNames,material[name],tint)
    end
    local opacities=Theme.officialAssets.battleCardBodyLayerOpacity
    for _,name in ipairs({'topCatchlight','leftCatchlight','bottomShade'})do
        local c=material[name]
        tint(body:GetChild(name),{r=c.r,g=c.g,b=c.b,a=math.floor(opacities[name]*255+.5)})
    end
    bodyMaterialKinds[box]=kind
end
local function emblem(box,role,accent,tint,look)
    for key in pairs(config.roles)do
        local symbol=box:GetChild('roleMark'):GetChild(key)
        if not showPart(look,symbol,key==role) then return end
        if key=='RD' then
            for i=1,4 do tint(symbol:GetChild('triangle'..i):GetChild('fill'),accent)end
        else paint(symbol,emblemNames[key] or {'symbol'},accent,tint)end
    end
end
local function costTone(current,base,energyBlocked,accent)
    if energyBlocked then return config.costTone.up end
    if current<base then return config.costTone.down end
    if current>base then return config.costTone.up end
    return accent
end
local function costState(look)
    local current,base=look.cost,look.baseCost
    if type(current)~='number' or type(base)~='number' then return false,0,0 end
    return current>=0 and base>=0 and current~=base,current,base
end
local function costVisibility(box,hasCost,nativeSurface,look)
    local reference=referenceRoot(box)
    if reference then
        if not showPart(look,referenceState(box,reference).cost,hasCost and not nativeSurface) then return false end
        for _,name in ipairs({'costCore','costDisc','nativeCostOrb'})do
            if not showPart(look,box:GetChild(name),false) then return false end
        end
        return showPart(look,box:GetChild('cost'),hasCost)
    end
    if Theme.presentationProfile=='official-assets-first' then
        local orb=assert(box:GetChild('nativeCostOrb'),'official battle cost orb is required')
        if not showPart(look,orb,hasCost and not nativeSurface) then return false end
    end
    for _,name in ipairs({'costCore','costDisc','cost'})do
        if not showPart(look,box:GetChild(name),hasCost and (name=='cost' or not nativeSurface)) then return false end
    end
    return true
end
local function costNumberTone(tone,changed,look)
    if changed or (look.dim==true and look.blockReason=='insufficient_energy')then return tone end
    return config.costText or tone
end
local function costRingTone(tone)
    if Theme.presentationProfile~='official-assets-first' or not config.battleCostRingOpacity then return tone end
    return {r=tone.r,g=tone.g,b=tone.b,a=math.floor((tone.a or 255)*config.battleCostRingOpacity+.5)}
end
local function costDirection(box,look,platform,tone,changed,hasCost,decreased)
    local direction=box:GetChild('costDirection')
    if not showPart(look,direction,changed and hasCost) then return false end
    direction.text=changed and (decreased and '↓' or '↑') or ''
    if not skinCurrent(look,direction) then return false end
    if platform.color then direction.fontColor=platform.color(tone.r,tone.g,tone.b,255)end
    return skinCurrent(look,box)
end
local function costs(box,definition,look,accent,platform,tint,nativeSurface)
    local changed,current,base=costState(look)
    local tone=accent
    if changed or look.dim then tone=costTone(current,base,look.dim==true and look.blockReason=='insufficient_energy',accent)end
    tint(box:GetChild('costDisc'),costRingTone(tone));tint(box:GetChild('costHalo'),tone)
    local numberTone=costNumberTone(tone,changed,look)
    if platform.color then box:GetChild('cost').fontColor=platform.color(numberTone.r,numberTone.g,numberTone.b,255)end
    local hasCost=definition.cost~=-2
    if not costVisibility(box,hasCost,nativeSurface,look) then return false end
    local halo=changed and hasCost and not look.staticCost
    activeHalos[box]=halo
    if not showPart(look,box:GetChild('costHalo'),halo) then return false end
    return costDirection(box,look,platform,tone,changed,hasCost,current<base)

end
local blockedCopy={insufficient_energy='能量不足',invalid_target='请选择目标',
    not_player_turn='本回合不能打出',unplayable_card='本回合不能打出',normality_limit='本回合不能打出',entangled='本回合不能打出',
    requires_only_attacks='条件未满足',requires_empty_draw_pile='条件未满足'}
local function sizeRounded(group,w,h,r)
    local flat=flatPart(group)
    if flat then flat:SetSizeDelta(w,h);return end
    group:GetChild('vertical'):SetSizeDelta(w-r*2,h)
    group:GetChild('horizontal'):SetSizeDelta(w,h-r*2)
    for _,x in ipairs({-1,1})do for _,y in ipairs({-1,1})do
        group:GetChild('corner'..x..'_'..y):SetAnchoredPosition(x*(w/2-r),y*(h/2-r))
    end end
end
local function blockedState(box,look)
    local shown=look.dim==true and not look.overlayCovered
    local original=Theme.presentationProfile=='official-assets-first' and look.surfaceScope=='battle'
    local pillShown=shown and not original
    if not showPart(look,box:GetChild('blockedVeil'),shown) then return end
    if not showActivePart(look,box:GetChild('blockedPill'),pillShown) then return end
    for _,name in ipairs({'blockedLock','blockedReason'})do
        if not showPart(look,box:GetChild(name),pillShown) then return end
    end
    if original then return end
    local reason=box:GetChild('blockedReason')
    reason.text=look.reason or blockedCopy[look.blockReason] or '当前不可打出'
    if not shown then return end
    local style=config.blocked
    -- 原生 CJK 字形含字距/内边距，按字号直接相乘会截成「能量不」；用 glyphScale 留足宽度。
    local _,count=reason.text:gsub('[%z\1-\127\194-\244][\128-\191]*','')
    local width=math.min(style.pill[1],math.ceil(count*Theme.font.minimum*(style.glyphScale or 1))+style.padding*2+style.lock[1]+style.gap)
    if pillWidths[box]==width then return end
    local pill=box:GetChild('blockedPill');pill:SetSizeDelta(width,style.pill[2])
    sizeRounded(pill:GetChild('edge'),width,style.pill[2],style.pillRadius)
    sizeRounded(pill:GetChild('body'),width-style.stroke*2,style.pill[2]-style.stroke*2,style.pillRadius-style.stroke)
    box:GetChild('blockedLock'):SetAnchoredPosition(-width/2+style.padding+style.lock[1]/2,style.pillY)
    reason:SetSizeDelta(width-style.padding*2-style.lock[1]-style.gap,Theme.layout.nativeText.lineHeight)
    pillWidths[box]=width
end
surfaceDecorations=function(box,ready)
    if surfaceVisibility[box]==ready then return end
    for _,name in ipairs({'roundShadow','roundFrame','roundBody','nameBand','nameRule','roleRing','roleMark','tagEdge','tagBody'})do
        local decoration=Theme.presentationProfile=='official-assets-first' and (name=='roleRing' or name=='roleMark')
        box:GetChild(name):SetVisible(not ready and not decoration)
    end
    local skin=box:GetChild('skin')
    skin:GetChild('gloss'):SetVisible(not ready)
    for i=1,config.bandSteps do skin:GetChild('band'..i):SetVisible(not ready)end
    for kind in pairs(windowNames)do skin:GetChild(kind):GetChild('edge'):SetVisible(not ready)end
    surfaceVisibility[box]=ready
end
local function placeReferencePart(part,shape)
    if not shape then
        part:SetVisible(false)
        part:SetAnchoredPosition(0,0)
        part:SetSizeDelta(1,1)
        part:SetLocalScale(1,1,1)
        part:SetLocalRotation(0,0,0)
        return
    end
    part:SetAnchoredPosition(shape.position[1],shape.position[2])
    part:SetSizeDelta(shape.size[1],shape.size[2])
    part:SetLocalScale(shape.scale[1],shape.scale[2],1)
    part:SetLocalRotation(0,0,shape.rotation)
    part:SetVisible(true)
end
local function moveReferencePart(part,shape,previous)
    if not shape or not previous then return placeReferencePart(part,shape) end
    if shape.position[1]~=previous.position[1] or shape.position[2]~=previous.position[2] then
        part:SetAnchoredPosition(shape.position[1],shape.position[2])
    end
    if shape.size[1]~=previous.size[1] or shape.size[2]~=previous.size[2] then
        part:SetSizeDelta(shape.size[1],shape.size[2])
    end
    if shape.scale[1]~=previous.scale[1] or shape.scale[2]~=previous.scale[2] then
        part:SetLocalScale(shape.scale[1],shape.scale[2],1)
    end
    if shape.rotation~=previous.rotation then part:SetLocalRotation(0,0,shape.rotation) end
end
local function syncPortraitGroups(groups,kind,visibility)
    for name,group in pairs(groups)do
        local active=name==kind
        if active then setActive(group,true) end
        if visibility then group:SetVisible(active) end
        if not active then setActive(group,false) end
    end
end
local function referenceKind(state,definition,templateKind,templateMaterials)
    local kind=state.groups[definition.type]and definition.type or'skill'
    local previous=state.kind
    if not state.kindPainted then
        -- The generated official pile template starts with the attack contour.
        previous=templateKind;state.kindPainted=true
    end
    if previous==kind then
        syncPortraitGroups(state.groups,kind,false)
        state.kind=kind;return
    end
    state.kind=nil
    syncPortraitGroups(state.groups,kind,true)
    local profiles=state.geometry.frameProfiles
    local geometry=profiles[kind]
    local count=previous and math.max(#profiles[previous],#geometry) or #state.frameParts
    local prior=templateMaterials and previous and profiles[previous]
    for i=1,count do moveReferencePart(state.frameParts[i],geometry[i],prior and prior[i])end
    state.kind=kind
end
local function referenceInk(box,platform)
    if not platform.color then return end
    local tokens=Theme.officialAssets.stsCardReference
    local function ink(name,tone)local part=box:GetChild(name);part.fontColor=platform.color(tone.r,tone.g,tone.b,255)end
    ink('name',tokens.rarity.common.ink);ink('type',tokens.text.type)
    box:GetChild('type').enableOutline=false
end
local function applyReference(box,definition,platform,look,accent,tint,reference)
    local state=referenceBanner(box,definition,tint,reference,look.templateMaterials and look.templateKind,look.referenceParts)
    if not skinCurrent(look,box) then return end
    if state.geometry.wellProfiles then
        if look.authoredQualityKind then state.qualityKind=look.authoredQualityKind end
        require('abyss_card_quality_material').paint(state,definition,platform,Theme)
    else
        referenceKind(state,definition,look.templateKind,look.templateMaterials)
    end
    if not skinCurrent(look,box) then return end
    referenceBody(state,definition,tint,look,box)
    if not skinCurrent(look,box) then return end
    referenceCost(state,definition,tint,look,box)
    if not skinCurrent(look,box) then return end
    if not state.geometry.wellProfiles then referencePortrait(state,definition,tint,look,box) end
    if not skinCurrent(look,box) then return end
    if not costs(box,definition,look,accent,platform,tint,false) then return end
    referenceInk(box,platform)
    if not skinCurrent(look,box) then return end
    blockedState(box,look)
end
local function decorate(box,definition,look,role,accent,tint)
    local key=table.concat({role,definition.rarity or 'basic',definition.type or 'status',tostring(look.dim),tostring(look.selected),tostring(premium~=nil),tostring(look.surfaceScope)},':')
    if decorations[box]==key then return true end
    frame(box,definition,look,tint)
    if not skinCurrent(look,box) then return false end
    window(box,definition,accent,tint,look)
    if not skinCurrent(look,box) then return false end
    battleBody(box,definition,tint)
    if not skinCurrent(look,box) then return false end
    emblem(box,role,accent,tint,look)
    if not skinCurrent(look,box) then return false end
    decorations[box]=key
    return true
end
local function applySurface(box,definition,look)
    if not surfaceEnabled then return false end
    local nativeSurface=surface:apply(box,definition,look.surfaceScope)
    if not skinCurrent(look,box) then return false end
    surfaceHasCost[box]=definition.cost~=-2
    surfaceDecorations(box,nativeSurface)
    return nativeSurface
end
local function applyBanner(box,definition,platform,look,tint)
    if Theme.presentationProfile=='official-assets-first' then
        M.paintBanner(box,definition,tint)
        if not skinCurrent(look,box) then return false end
        if platform.color then
            local ink=Theme.officialAssets.battleCardTitleInk
            box:GetChild('name').fontColor=platform.color(ink.r,ink.g,ink.b,255)
        end
    end
    return skinCurrent(look,box)
end
function M.apply(box,definition,platform,look)
    box=Roots.cacheKey(box)
    look=look or {}
    local role=identity(definition)
    local accent=(config.roles[role] or config.roles.traveler).accent
    local tint=painter(platform,look.owns)
    local reference=referenceRoot(box,look.owns)
    if not skinCurrent(look,box) then return end
    if reference then
        applyReference(box,definition,platform,look,accent,tint,reference);return
    end
    if not applyBanner(box,definition,platform,look,tint) then return end
    if not decorate(box,definition,look,role,accent,tint) then return end
    local rarities=config.rarities
    tint(box:GetChild('nameRule'),(rarities[definition.rarity] or rarities.basic)[4])
    if not skinCurrent(look,box) then return end
    local nativeSurface=applySurface(box,definition,look)
    if not skinCurrent(look,box) then return end
    if not costs(box,definition,look,accent,platform,tint,nativeSurface) then return end
    local typeInk=config.typeInk or accent
    if platform.color then box:GetChild('type').fontColor=platform.color(typeInk.r,typeInk.g,typeInk.b,255)end
    if not skinCurrent(look,box) then return end
    blockedState(box,look)
end
return M
