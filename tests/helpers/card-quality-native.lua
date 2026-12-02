-- Exercise the real skin and glow modules on the generated native control tree.
local function control(spec)
    local c={name=spec.name,children={},order={},visible=spec.visible~=false,kind=spec.kind,
        position=spec.position,size=spec.size,scale=spec.scale or {1,1},imageId=spec.image,
        enableMask=spec.fill~=nil,rotation=spec.rotation or 0,pivot=spec.pivot or {.5,.5}}
    function c:GetChild(name)return self.children[name]end
    function c:GetChildren()return self.order end
    function c:SetVisible(v)self.visible=v end
    function c:SetSizeDelta(x,y)self.size={x,y}end
    function c:SetLocalScale(x,y,z)self.scale={x,y,z}end
    function c:SetLocalRotation(x,y,z)self.rotation=z end
    function c:SetAnchoredPosition(x,y)self.position={x,y}end
    function c:SetImage(source,id)assert(source=='static');self.imageId=id end
    function c:SetFillUnused()self.fill=false end
    function c:SetFillHorizontal(dir,amount)assert(dir=='right'and amount==.5);self.fill=true end
    function c:SetPivot(x,y)self.pivot={x,y}end
    for _,s in ipairs(spec.children or {})do
        local item=control(s);c.children[item.name]=item;c.order[#c.order+1]=item
    end
    return c
end
local box=control(require('face'))
local Skin,Glow,Theme=require('abyss_card_skin'),require('abyss_battle_card_glow'),require('abyss_theme')
local api={imageSource='static',imageFillRight='right',color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end}
local geometry=assert(Skin.referenceGeometry(box))
local tier=geometry.cardFaceTier
assert(geometry==Theme.officialAssets.stsCardReference.geometryByTier[tier])
local chrome,back=box:GetChild('stsReferenceChrome'),box:GetChild('stsReferenceBack')
local cost=box:GetChild('stsReferenceCost'):GetChild('costMaterial')
local function checkPool(parent,prefix,profile,capacity,isFrame,definition)
    for i=1,capacity do
        local slot=parent
        if isFrame then slot=slot:GetChild('batch'..math.floor((i-1)/50)) end
        slot=assert(slot:GetChild(prefix..i))
        local shape=profile[i]
        assert(slot.visible==(shape~=nil))
        if shape then
            assert(slot.imageId==shape.image and slot.enableMask==(shape.half==true))
            assert(slot.pivot[1]==shape.pivot[1] and slot.pivot[2]==shape.pivot[2])
            assert(slot.size[1]==shape.size[1] and slot.position[2]==shape.position[2] and slot.rotation==shape.rotation)
            local refs=Theme.officialAssets.stsCardReference.rarity
            local r=refs[definition.rarity]or refs.common
            local neutral=Theme.officialAssets.battleCardBodyMaterials[definition.type]
            local expected=shape.material=='portrait'and(neutral and neutral.artWell or Theme.cardSkin.artWells[definition.type])or r[shape.material]
            assert(slot.imageColor.r==expected.r and slot.imageColor.b==expected.b)
        else
            assert(slot.enableMask==false and slot.imageId==100001 and slot.rotation==0)
            assert(slot.size[1]==1 and slot.position[2]==0 and slot.pivot[2]==.5)
        end
    end
end
for _,row in ipairs({{'attack','common',1},{'power','rare',1},{'skill','uncommon',1},
        {'curse','curse',-2},{'status','common',-2},{'attack','rare',1},{'skill','common',1}})do
    local definition={id='probe',type=row[1],rarity=row[2],cost=row[3]}
    local look={cost=0,baseCost=1,dim=true,blockReason='insufficient_energy',surfaceScope='battle'}
    Skin.apply(box,definition,api,look)
    assert(cost.visible==(row[3]~=-2)and box:GetChild('cost').visible==cost.visible)
    assert(box:GetChild('blockedVeil').visible and box:GetChild('costDirection').visible==cost.visible)
    local kind=geometry.frameProfiles[row[1]]and row[1]or 'skill'
    if geometry.wellProfiles then
        checkPool(back:GetChild('portraits'),'well',geometry.wellProfiles[kind],geometry.wellCapacity,false,definition)
        checkPool(chrome:GetChild('frame'),'part',geometry.frameProfiles[kind],geometry.frameCapacity,true,definition)
    else assert(back:GetChild('portraits'):GetChild(kind).visible)end
end
local originals=require('chunks')
local pile=control(originals[1]):GetChild('face')
local chunks={}
for i=2,#originals do local c=control(originals[i]);chunks[c.name]=c end
for _,kind in ipairs({'power','attack','skill'})do
    Skin.apply(pile,{id='pile',type=kind,rarity='rare',cost=1},api,
        {cost=1,baseCost=1,templateKind='attack',templateMaterials=true,referenceParts=chunks,surfaceScope='deck'})
    local batch=chunks.AbyssDeckBrowserFrame0
    assert(batch:GetChild('part1').visible==(#geometry.frameProfiles[kind]>0))
    assert(not pile:GetChild('nativePlayableRim').visible)
end
local Display=require('abyss_card_display')
local function fitLong(_,_,_,height)return 14,height>geometry.body.size[2] end
assert(Display.writeBody(box:GetChild('label'),'长规则',box,fitLong))
local plaque=chrome:GetChild('plaqueFace'..tier)
assert(plaque.position[2]>geometry.type.position[2])
Display.resetReference(box)
assert(Display.writeBody(box:GetChild('label'),'短规则',box,function()return 14,true end))
assert(plaque.position[2]==geometry.type.position[2] and box:GetChild('type').position[2]==geometry.type.position[2])
local rim=box:GetChild('nativePlayableRim')
for _,selected in ipairs({false,true,false,true})do
    Glow.bind(box,rim,true,api,selected,1)
    Glow.tick(box,.03);Glow.tick(box,1)
    assert(rim:GetChild('softEdge').visible)
end
assert(Glow.clear(box))
assert(not rim:GetChild('softEdge').visible)
local soft=rim:GetChild('softEdge')
local show=soft.SetVisible
soft.SetVisible=function(self,value)if value then return false end;return show(self,value)end
assert(not pcall(Glow.bind,box,rim,true,api,false,2))
assert(not soft.visible)
soft.SetVisible=show
Glow.bind(box,rim,true,api,false,2);Glow.clear(box)
Skin.resetReference(box)
assert(Skin.referenceGeometry(box)==geometry)
-- The SDK can wrap the same native ID more than once. Read, recycle and
-- release using different wrappers, then substitute a new material instance.
local Roots=require('abyss_card_quality_roots')
box.id=7401
local alias=setmetatable({id=box.id},{__index=box})
local slot={box=box,roots={stsReferenceChrome=chrome,stsReferenceBack=back,nativePlayableRim=rim}}
Roots.bind(box,slot)
assert(Roots.cacheKey(alias)==box and Roots.same(alias,box))
Glow.bind(box,rim,true,api,true,43)
assert(Glow.clear(alias) and not soft.visible)
assert(Display.writeBody(box:GetChild('label'),'长',box,fitLong))
Display.resetReference(alias)
assert(Display.writeBody(box:GetChild('label'),'短',box,function()return 14,true end))
assert(plaque.position[2]==geometry.type.position[2])
local replacement=control(require('face'))
local newChrome=replacement:GetChild('stsReferenceChrome')
slot.roots.stsReferenceChrome=newChrome
slot.roots.stsReferenceBack=replacement:GetChild('stsReferenceBack')
chrome.alive=false
Skin.apply(alias,{id='after',type='power',rarity='rare',cost=1},api,{cost=1,baseCost=1})
assert(newChrome:GetChild('plaqueFace'..tier).imageColor)
Skin.resetReference(alias)
assert(Skin.referenceGeometry(box)==geometry)
Roots.unbind(box,slot)
print('NATIVE_CARD_QUALITY_OK',tier)
