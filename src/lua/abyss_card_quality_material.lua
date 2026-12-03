-- Authored basic-image pools can alternate between whole pictures and half triangles.
local M={}
local function set(part,method,...)
    assert(part[method](part,...)~=false,'card material setter rejected: '..method)
end
local emptySlot={}
local function resetSlot(part,shape,platform)
    set(part,'SetVisible',false)
    -- Reset unused slots too: the next type may reuse this image and mask.
    set(part,'SetImage',platform.imageSource,shape.image or 100001)
    part.enableMask=shape.half or false
    if part.enableMask then set(part,'SetFillHorizontal',assert(platform.imageFillRight),.5)
    else set(part,'SetFillUnused')end
    local pivot=shape.pivot or {.5,.5}
    local scale=shape.scale or {1,1}
    local size=shape.size or {1,1}
    local pos=shape.position or {0,0}
    set(part,'SetPivot',pivot[1],pivot[2])
    set(part,'SetLocalScale',scale[1],scale[2],1)
    set(part,'SetLocalRotation',0,0,shape.rotation or 0)
    set(part,'SetSizeDelta',size[1],size[2])
    set(part,'SetAnchoredPosition',pos[1],pos[2])
end
local function paint(pool,rows,platform,tones,kindChanged)
    for index,part in ipairs(pool)do
        local shape=rows[index]
        if kindChanged then
            resetSlot(part,shape or emptySlot,platform)
        end
        if shape then
            local c=tones[shape.material]
            part.imageColor=platform.color(c.r,c.g,c.b,c.a or 255)
            if kindChanged then set(part,'SetVisible',true)end
        end
    end
end
function M.paint(state,definition,platform,theme)
    local geometry=state.geometry
    local kind=geometry.wellProfiles[definition.type] and definition.type or 'skill'
    local rarity=definition.rarity or 'common'
    if state.qualityKind==kind and state.qualityRarity==rarity and state.qualityType==definition.type then return end
    local colours=theme.officialAssets.stsCardReference.rarity
    local r=colours[rarity] or colours.common
    local neutral=theme.officialAssets.battleCardBodyMaterials[definition.type]
    local tones={frame=r.frame,frameShadow=r.frameShadow,frameHighlight=r.frameHighlight or r.frame,portrait=neutral and neutral.artWell or theme.cardSkin.artWells[kind]}
    local changed=state.qualityKind~=kind
    state.qualityKind,state.qualityRarity,state.qualityType=nil,nil,nil
    local ok,err=pcall(function()
        set(state.wellGroup,'SetVisible',false)
        set(state.frameGroup,'SetVisible',false)
        paint(state.wellParts,geometry.wellProfiles[kind],platform,tones,changed)
        paint(state.frameParts,geometry.frameProfiles[kind],platform,tones,changed)
        set(state.wellGroup,'SetVisible',true)
        set(state.frameGroup,'SetVisible',true)
    end)
    if not ok then
        pcall(state.wellGroup.SetVisible,state.wellGroup,false)
        pcall(state.frameGroup.SetVisible,state.frameGroup,false)
        error(err,0)
    end
    state.qualityKind,state.qualityRarity,state.qualityType=kind,rarity,definition.type
end
return M
