import assert from 'node:assert/strict';
import {exactSourceMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';

const receipts=Object.freeze({
 "src/lua/abyss_card_display.lua": {
  "path": "src/lua/abyss_card_display.lua",
  "beforeSha256": "9f9033cc8ff6f8b5cdf9d1d48cc295b787e4f0131407e5b3b40d30d75f4979fe",
  "beforeBlob": "39de4f668f2a0c8ab3dc73c851894ae5b0005d4e",
  "afterSha256": "d03717f24ee5c4f2031291e506b4a2dc5a2712f1a62477c27b609aa282600d66",
  "afterBlob": "863531c4665779b0f2328aeaa61813b4f02f8c19",
  "hunks": [
   {
    "at": 64,
    "before": "end\nfunction M.writeArt(control,definition,picture,face)\n    local image,status,source=M.art(definition)",
    "after": "end\nfunction M.writeArt(control,definition,picture,face,owns)\n    local image,status,source=M.art(definition)"
   },
   {
    "at": 69,
    "before": "    local pictured=picture(control,image)~=false\n    local sized=control:SetSizeDelta(width,height)~=false\n    local placed=placePortrait(control,definition,face,reference)",
    "after": "    local pictured=picture(control,image)~=false\n    if owns and not owns() then return false end\n    local sized=control:SetSizeDelta(width,height)~=false\n    if owns and not owns() then return false end\n    local placed=placePortrait(control,definition,face,reference)"
   },
   {
    "at": 327,
    "before": "end\nfunction M.writeTitle(control,name,upgraded,upgrades,typeControl,typeText,fitText)\n    local text,font,fits,marker=M.title(name,upgraded,upgrades,fitText)",
    "after": "end\nlocal function controlCurrent(owns,control)\n    return not owns or owns() and control.alive~=false\nend\nfunction M.writeTitle(control,name,upgraded,upgrades,typeControl,typeText,fitText,owns)\n    local text,font,fits,marker=M.title(name,upgraded,upgrades,fitText)"
   },
   {
    "at": 340,
    "before": "    end\n    control.adaptiveFontSize=false\n    control.text,control.fontSize=text,font\n    if typeControl then typeControl.text=typeText..(marker~='' and ' '..marker or '') end\n    return fits",
    "after": "    end\n    if not controlCurrent(owns,control) then return false end\n    control.adaptiveFontSize=false\n    if not controlCurrent(owns,control) then return false end\n    control.text=text\n    if not controlCurrent(owns,control) then return false end\n    control.fontSize=font\n    if typeControl and controlCurrent(owns,typeControl) then typeControl.text=typeText..(marker~='' and ' '..marker or '') end\n    return fits"
   },
   {
    "at": 355,
    "before": "end\nlocal function bodyArtSize(part,name,height,content)\n    local card=Theme.layout.card",
    "after": "end\nlocal function bodyWrite(owns,control,method,...)\n    if not controlCurrent(owns,control) then return false end\n    local accepted=control[method](control,...)~=false\n    return controlCurrent(owns,control),accepted\nend\nlocal function bodyArtSize(part,name,height,content,owns)\n    local card=Theme.layout.card"
   },
   {
    "at": 364,
    "before": "        if content then\n            local size=content.windows.attack.size;part:SetSizeDelta(size[1],size[2])\n        else part:SetSizeDelta(card.size[1]-Theme.space.border*2,height)end\n    else part:SetLocalScale(height/card.art,height/card.art,1)end\nend\nlocal function bodyArtParts(box,height,y,content)\n    for _,name in ipairs({'artPlate','artWell','art','art_attack','art_skill','art_power','art_status','art_curse'})do",
    "after": "        if content then\n            local size=content.windows.attack.size\n            return bodyWrite(owns,part,'SetSizeDelta',size[1],size[2])\n        end\n        return bodyWrite(owns,part,'SetSizeDelta',card.size[1]-Theme.space.border*2,height)\n    end\n    return bodyWrite(owns,part,'SetLocalScale',height/card.art,height/card.art,1)\nend\nlocal function bodyArtParts(box,height,y,content,owns)\n    for _,name in ipairs({'artPlate','artWell','art','art_attack','art_skill','art_power','art_status','art_curse'})do"
   },
   {
    "at": 375,
    "before": "        if ok and part and part.alive~=false then\n            part:SetAnchoredPosition(bodyArtPosition(name,y,content))\n            bodyArtSize(part,name,height,content)\n        end\n    end\nend\nlocal function bodyTypeWindows(box,height,y,content)\n    local card=Theme.layout.card",
    "after": "        if ok and part and part.alive~=false then\n            if not bodyWrite(owns,part,'SetAnchoredPosition',bodyArtPosition(name,y,content)) then return false end\n            if not bodyArtSize(part,name,height,content,owns) then return false end\n        end\n    end\n    return true\nend\nlocal function bodyTypeWindows(box,height,y,content,owns)\n    local card=Theme.layout.card"
   },
   {
    "at": 388,
    "before": "        local scale=content and 1 or height/base\n        if content then\n            local position=content.windows[kind].position;part:SetAnchoredPosition(position[1],position[2])\n        else part:SetAnchoredPosition(0,y)end\n        part:SetLocalScale(1,scale,1)\n    end\nend\nlocal function bodyFrame(box,extra)\n    if bodyFrames[box]==extra or not extra and bodyFrames[box]==nil then return end\n    bodyFrames[box]=extra\n    local card,S=Theme.layout.card,Theme.space",
    "after": "        local scale=content and 1 or height/base\n        local position=content and content.windows[kind].position or {0,y}\n        if not bodyWrite(owns,part,'SetAnchoredPosition',position[1],position[2]) then return false end\n        if not bodyWrite(owns,part,'SetLocalScale',1,scale,1) then return false end\n    end\n    return true\nend\nlocal function bodyFrame(box,extra,owns)\n    if bodyFrames[box]==extra or not extra and bodyFrames[box]==nil then return end\n    if not owns then bodyFrames[box]=extra end\n    local card,S=Theme.layout.card,Theme.space"
   },
   {
    "at": 402,
    "before": "    local y=card.size[2]/2-card.nameBand-height/2-S.border\n    bodyArtParts(box,height,y,content);bodyTypeWindows(box,height,y,content)\n    local typeY=card.size[2]/2-card.nameBand-height-card.typeLine/2-S.border\n    if content then typeY=content.typePosition[2]end\n    for _,name in ipairs({'type','typeEdge','typeTag','tagEdge','tagBody'})do box:GetChild(name):SetAnchoredPosition(0,typeY)end\nend",
    "after": "    local y=card.size[2]/2-card.nameBand-height/2-S.border\n    if not bodyArtParts(box,height,y,content,owns) then return end\n    if not bodyTypeWindows(box,height,y,content,owns) then return end\n    local typeY=card.size[2]/2-card.nameBand-height-card.typeLine/2-S.border\n    if content then typeY=content.typePosition[2]end\n    for _,name in ipairs({'type','typeEdge','typeTag','tagEdge','tagBody'})do\n        if not bodyWrite(owns,box:GetChild(name),'SetAnchoredPosition',0,typeY) then return end\n    end\n    if owns then bodyFrames[box]=extra end\nend"
   },
   {
    "at": 440,
    "before": "end\nlocal function referenceBodyFrame(box,reference,rise,parts)\n    if (bodyFrames[box] or 0)==rise then return end",
    "after": "end\nlocal function placeReferencePart(part,x,y,scaleX,scaleY,owns)\n    return bodyWrite(owns,part,'SetAnchoredPosition',x,y)\n        and bodyWrite(owns,part,'SetLocalScale',scaleX,scaleY,1)\nend\nlocal function referenceBodyArt(box,reference,scale,y,owns)\n    local px,py=table.unpack(reference.portrait.position)\n    for _,name in ipairs({'art','art_attack','art_skill','art_power','art_status','art_curse'})do\n        local ok,part=pcall(box.GetChild,box,name)\n        if ok and part then\n            local fit=math.min(1,reference.portrait.viewport[2]*scale/reference.portrait.size[2])\n            if not placeReferencePart(part,px,py*scale+y,fit,fit,owns) then return false end\n        end\n    end\n    local samples=nativePool(box)\n    if samples then\n        local width,height=table.unpack(reference.portrait.viewport)\n        local fit=math.min(width/samples.sizeDeltaX,height*scale/samples.sizeDeltaY)\n        return placeReferencePart(samples,px,py*scale+y,fit,fit,owns)\n    end\n    return true\nend\nlocal function referenceBodyFrame(box,reference,rise,parts,owns)\n    if (bodyFrames[box] or 0)==rise then return end"
   },
   {
    "at": 468,
    "before": "    for _,part in ipairs({portraits,(chrome:GetChild('frame'))})do\n        part:SetAnchoredPosition(0,y)\n        part:SetLocalScale(1,scale,1)\n    end\n    local x,base=table.unpack(reference.type.position)\n    chrome:GetChild('plaqueFace'):SetAnchoredPosition(x,base+rise)\n    box:GetChild('type'):SetAnchoredPosition(x,base+rise)\n    for _,name in ipairs({'art','art_attack','art_skill','art_power','art_status','art_curse'})do\n        local ok,part=pcall(box.GetChild,box,name)\n        if ok and part then\n            local px,py=table.unpack(reference.portrait.position)\n            local fit=math.min(1,reference.portrait.viewport[2]*scale/reference.portrait.size[2])\n            part:SetAnchoredPosition(px,py*scale+y)\n            part:SetLocalScale(fit,fit,1)\n        end\n    end\n    local samples=nativePool(box)\n    if samples then\n        local width,height=table.unpack(reference.portrait.viewport)\n        local fit=math.min(width/samples.sizeDeltaX,height*scale/samples.sizeDeltaY)\n        local px,py=table.unpack(reference.portrait.position)\n        samples:SetAnchoredPosition(px,py*scale+y)\n        samples:SetLocalScale(fit,fit,1)\n    end\n    bodyFrames[box]=rise\nend",
    "after": "    for _,part in ipairs({portraits,(chrome:GetChild('frame'))})do\n        if not placeReferencePart(part,0,y,1,scale,owns) then return end\n    end\n    local x,base=table.unpack(reference.type.position)\n    if not bodyWrite(owns,chrome:GetChild('plaqueFace'),'SetAnchoredPosition',x,base+rise) then return end\n    if not bodyWrite(owns,box:GetChild('type'),'SetAnchoredPosition',x,base+rise) then return end\n    if referenceBodyArt(box,reference,scale,y,owns) then bodyFrames[box]=rise end\nend"
   },
   {
    "at": 485,
    "before": "local bodyStates=setmetatable({},{__mode='k'})\nlocal function placeBody(control,box,reference,compact,scale)\n    if control.SetSizeDelta then\n        local sized=control:SetSizeDelta(box[1]*scale,box[2]*scale)~=false\n        local position=bodyPosition(box,reference,compact)\n        local placed=control:SetAnchoredPosition(position[1],position[2])~=false\n        local old=bodyStates[control]\n        if control.SetLocalScale and (scale~=1 or old and old.scale~=1) then\n            placed=control:SetLocalScale(1/scale,1/scale,1)~=false and placed\n        end\n        return sized and placed\n    end\n    return true\nend",
    "after": "local bodyStates=setmetatable({},{__mode='k'})\nlocal function placeBody(control,box,reference,compact,scale,owns)\n    if not control.SetSizeDelta then return true end\n    local current,sized=bodyWrite(owns,control,'SetSizeDelta',box[1]*scale,box[2]*scale)\n    if not current then return false end\n    local position=bodyPosition(box,reference,compact)\n    local placed\n    current,placed=bodyWrite(owns,control,'SetAnchoredPosition',position[1],position[2])\n    if not current then return false end\n    local old=bodyStates[control]\n    if control.SetLocalScale and (scale~=1 or old and old.scale~=1) then\n        local scaled\n        current,scaled=bodyWrite(owns,control,'SetLocalScale',1/scale,1/scale,1)\n        placed=current and scaled and placed\n    end\n    return sized and placed\nend"
   },
   {
    "at": 506,
    "before": "end\nlocal function publishBody(control,text,face,fitText,referenceParts,focus)\n    local reference=face and CardSkin.referenceGeometry(face)",
    "after": "end\nlocal function publishBodyText(control,text,font,fits,scale,owns)\n    control.adaptiveFontSize=false\n    if not controlCurrent(owns,control) then return false end\n    control.text=fits and text or '查看卡牌'\n    if not controlCurrent(owns,control) then return false end\n    control.fontSize=font\n    if not controlCurrent(owns,control) then return false end\n    bodyStates[control]={over=not fits,scale=scale}\n    return true\nend\nlocal function publishBody(control,text,face,fitText,referenceParts,focus,owns)\n    local reference=face and CardSkin.referenceGeometry(face)"
   },
   {
    "at": 525,
    "before": "    end\n    local placed=placeBody(control,box,reference,compact,scale)\n    if reference then referenceBodyFrame(face,reference,compact or 0,referenceParts)\n    elseif face then bodyFrame(face,compact or false)end\n    control.adaptiveFontSize=false\n    control.text,control.fontSize=fits and text or '查看卡牌',font\n    bodyStates[control]={over=not fits,scale=scale}\n    return fits,placed\nend\nfunction M.writeBody(control,text,face,fitText,referenceParts)\n    return publishBody(control,text,face,fitText,referenceParts,false)\nend",
    "after": "    end\n    if not controlCurrent(owns,control) then return false,false end\n    local placed=placeBody(control,box,reference,compact,scale,owns)\n    if not controlCurrent(owns,control) then return false,false end\n    if reference then referenceBodyFrame(face,reference,compact or 0,referenceParts,owns)\n    elseif face then bodyFrame(face,compact or false,owns)end\n    if not controlCurrent(owns,control) then return false,false end\n    if not publishBodyText(control,text,font,fits,scale,owns) then return false,false end\n    return fits,placed\nend\nfunction M.writeBody(control,text,face,fitText,referenceParts,owns)\n    return publishBody(control,text,face,fitText,referenceParts,false,owns)\nend"
   }
  ]
 },
 "src/lua/abyss_card_skin.lua": {
  "path": "src/lua/abyss_card_skin.lua",
  "beforeSha256": "4f84843140374fcf36deb20a68b4c86a44232935cfc0257fd56d4e89ad1cef1d",
  "beforeBlob": "0b8d144976de0af2eb8348e170413d7584d3a7ea",
  "afterSha256": "4de91d9759fb178498c8b928dbc953852e9929f6c8d5f6acd5505220d129a958",
  "afterBlob": "1d4fad3d2f2fd3eca289ff9d9d691c8421dac03b",
  "hunks": [
   {
    "at": 199,
    "before": "end\nlocal function painter(platform)\n    -- NodeUI permits hosts without Color; keep generated colours and update visibility/text.\n    return function(control,c)if platform.color then control.imageColor=platform.color(c.r,c.g,c.b,c.a or 255)end end\nend",
    "after": "end\nlocal function painter(platform,current)\n    -- NodeUI permits hosts without Color; keep generated colours and update visibility/text.\n    return function(control,c)\n        if not platform.color or current and not current() then return end\n        local colour=platform.color(c.r,c.g,c.b,c.a or 255)\n        if not current or current() then control.imageColor=colour end\n    end\nend"
   },
   {
    "at": 258,
    "before": "    local rarity=config.rarities[definition.rarity] or config.rarities.basic\n    frameEdge(box,rarity,look.selected,tint)\n    tint(box:GetChild('nameRule'),rarity[4])\n    local skin=box:GetChild('skin');tint(skin:GetChild('gloss'),rarity[4])\n    for i=1,config.bandSteps do tint(skin:GetChild('band'..i),mix(rarity[2],rarity[3],(i-1)/(config.bandSteps-1)))end\nend",
    "after": "    local rarity=config.rarities[definition.rarity] or config.rarities.basic\n    local function live()return not look.owns or look.owns()end\n    frameEdge(box,rarity,look.selected,tint,look.owns)\n    if not live() then return end\n    tint(box:GetChild('nameRule'),rarity[4])\n    if not live() then return end\n    local skin=box:GetChild('skin')\n    if not live() then return end\n    tint(skin:GetChild('gloss'),rarity[4])\n    for i=1,config.bandSteps do\n        if not live() then return end\n        tint(skin:GetChild('band'..i),mix(rarity[2],rarity[3],(i-1)/(config.bandSteps-1)))\n    end\nend"
   },
   {
    "at": 276,
    "before": "end\nlocal function window(box,definition,accent,tint)\n    local shape=definition.type",
    "after": "end\nlocal function skinCurrent(look,control)\n    return not look or not look.owns or look.owns() and control.alive~=false\nend\nlocal function showPart(look,control,visible)\n    if not skinCurrent(look,control) then return false end\n    control:SetVisible(visible)\n    return skinCurrent(look,control)\nend\nlocal function windowWell(shape,neutral,accent)\n    local wells=config.artWells\n    return neutral and neutral.artWell or wells and wells[shape] or mix(Theme.color.cardWell,accent,.05)\nend\nlocal function window(box,definition,accent,tint,look)\n    local shape=definition.type"
   },
   {
    "at": 295,
    "before": "    if not windowNames[shape] then shape='attack' end\n    box:GetChild('artPlate'):SetVisible(false);box:GetChild('artWell'):SetVisible(false)\n    for kind,names in pairs(windowNames)do\n        local group=box:GetChild('skin'):GetChild(kind);group:SetVisible(kind==shape)\n        if kind==shape then\n            paint(group:GetChild('edge'),names,edge,tint)\n            local wells=config.artWells\n            local well=neutral and neutral.artWell or wells and wells[shape] or mix(Theme.color.cardWell,accent,.05)\n            paint(group:GetChild('well'),names,well,tint)\n        end",
    "after": "    if not windowNames[shape] then shape='attack' end\n    if not showPart(look,box:GetChild('artPlate'),false) then return end\n    if not showPart(look,box:GetChild('artWell'),false) then return end\n    for kind,names in pairs(windowNames)do\n        local group=box:GetChild('skin'):GetChild(kind)\n        if not showPart(look,group,kind==shape) then return end\n        if kind==shape then\n            paint(group:GetChild('edge'),names,edge,tint)\n            paint(group:GetChild('well'),names,windowWell(shape,neutral,accent),tint)\n        end"
   },
   {
    "at": 327,
    "before": "end\nlocal function emblem(box,role,accent,tint)\n    for key in pairs(config.roles)do\n        local symbol=box:GetChild('roleMark'):GetChild(key);symbol:SetVisible(key==role)\n        if key=='RD' then",
    "after": "end\nlocal function emblem(box,role,accent,tint,look)\n    for key in pairs(config.roles)do\n        local symbol=box:GetChild('roleMark'):GetChild(key)\n        if not showPart(look,symbol,key==role) then return end\n        if key=='RD' then"
   },
   {
    "at": 347,
    "before": "end\nlocal function costVisibility(box,hasCost,nativeSurface)\n    local reference=referenceRoot(box)\n    if reference then\n        referenceState(box,reference).cost:SetVisible(hasCost and not nativeSurface)\n        for _,name in ipairs({'costCore','costDisc','nativeCostOrb'})do box:GetChild(name):SetVisible(false)end\n        box:GetChild('cost'):SetVisible(hasCost);return\n    end",
    "after": "end\nlocal function costVisibility(box,hasCost,nativeSurface,look)\n    local reference=referenceRoot(box)\n    if reference then\n        if not showPart(look,referenceState(box,reference).cost,hasCost and not nativeSurface) then return false end\n        for _,name in ipairs({'costCore','costDisc','nativeCostOrb'})do\n            if not showPart(look,box:GetChild(name),false) then return false end\n        end\n        return showPart(look,box:GetChild('cost'),hasCost)\n    end"
   },
   {
    "at": 358,
    "before": "        local orb=assert(box:GetChild('nativeCostOrb'),'official battle cost orb is required')\n        orb:SetVisible(hasCost and not nativeSurface)\n    end\n    for _,name in ipairs({'costCore','costDisc','cost'})do\n        box:GetChild(name):SetVisible(hasCost and (name=='cost' or not nativeSurface))\n    end\nend",
    "after": "        local orb=assert(box:GetChild('nativeCostOrb'),'official battle cost orb is required')\n        if not showPart(look,orb,hasCost and not nativeSurface) then return false end\n    end\n    for _,name in ipairs({'costCore','costDisc','cost'})do\n        if not showPart(look,box:GetChild(name),hasCost and (name=='cost' or not nativeSurface)) then return false end\n    end\n    return true\nend"
   },
   {
    "at": 373,
    "before": "end\nlocal function costs(box,definition,look,accent,platform,tint,nativeSurface)",
    "after": "end\nlocal function costDirection(box,look,platform,tone,changed,hasCost,decreased)\n    local direction=box:GetChild('costDirection')\n    if not showPart(look,direction,changed and hasCost) then return false end\n    direction.text=changed and (decreased and '↓' or '↑') or ''\n    if not skinCurrent(look,direction) then return false end\n    if platform.color then direction.fontColor=platform.color(tone.r,tone.g,tone.b,255)end\n    return skinCurrent(look,box)\nend\nlocal function costs(box,definition,look,accent,platform,tint,nativeSurface)"
   },
   {
    "at": 389,
    "before": "    local hasCost=definition.cost~=-2\n    costVisibility(box,hasCost,nativeSurface)\n    local halo=changed and hasCost and not look.staticCost\n    activeHalos[box]=halo\n    box:GetChild('costHalo'):SetVisible(halo)\n    local direction=box:GetChild('costDirection');direction:SetVisible(changed and hasCost)\n    direction.text=changed and (current<base and '↓' or '↑') or ''\n    if platform.color then direction.fontColor=platform.color(tone.r,tone.g,tone.b,255)end\nend",
    "after": "    local hasCost=definition.cost~=-2\n    if not costVisibility(box,hasCost,nativeSurface,look) then return false end\n    local halo=changed and hasCost and not look.staticCost\n    activeHalos[box]=halo\n    if not showPart(look,box:GetChild('costHalo'),halo) then return false end\n    return costDirection(box,look,platform,tone,changed,hasCost,current<base)\n\nend"
   },
   {
    "at": 411,
    "before": "    local original=Theme.presentationProfile=='official-assets-first' and look.surfaceScope=='battle'\n    box:GetChild('blockedVeil'):SetVisible(shown)\n    for _,name in ipairs({'blockedPill','blockedLock','blockedReason'})do box:GetChild(name):SetVisible(shown and not original)end\n    if original then return end",
    "after": "    local original=Theme.presentationProfile=='official-assets-first' and look.surfaceScope=='battle'\n    if not showPart(look,box:GetChild('blockedVeil'),shown) then return end\n    for _,name in ipairs({'blockedPill','blockedLock','blockedReason'})do\n        if not showPart(look,box:GetChild(name),shown and not original) then return end\n    end\n    if original then return end"
   },
   {
    "at": 497,
    "before": "    local state=referenceBanner(box,definition,tint,reference,look.templateMaterials and look.templateKind,look.referenceParts)\n    referenceKind(state,definition,look.templateKind,look.templateMaterials)\n    referenceBody(state,definition,tint)\n    referencePortrait(state,definition,tint)\n    costs(box,definition,look,accent,platform,tint,false)\n    referenceInk(box,platform)\n    blockedState(box,look)\nend",
    "after": "    local state=referenceBanner(box,definition,tint,reference,look.templateMaterials and look.templateKind,look.referenceParts)\n    if not skinCurrent(look,box) then return end\n    referenceKind(state,definition,look.templateKind,look.templateMaterials)\n    if not skinCurrent(look,box) then return end\n    referenceBody(state,definition,tint)\n    if not skinCurrent(look,box) then return end\n    referencePortrait(state,definition,tint)\n    if not skinCurrent(look,box) then return end\n    if not costs(box,definition,look,accent,platform,tint,false) then return end\n    referenceInk(box,platform)\n    if not skinCurrent(look,box) then return end\n    blockedState(box,look)\nend\nlocal function decorate(box,definition,look,role,accent,tint)\n    local key=table.concat({role,definition.rarity or 'basic',definition.type or 'status',tostring(look.dim),tostring(look.selected),tostring(premium~=nil),tostring(look.surfaceScope)},':')\n    if decorations[box]==key then return true end\n    frame(box,definition,look,tint)\n    if not skinCurrent(look,box) then return false end\n    window(box,definition,accent,tint,look)\n    if not skinCurrent(look,box) then return false end\n    battleBody(box,definition,tint)\n    if not skinCurrent(look,box) then return false end\n    emblem(box,role,accent,tint,look)\n    if not skinCurrent(look,box) then return false end\n    decorations[box]=key\n    return true\nend\nlocal function applySurface(box,definition,look)\n    if not surfaceEnabled then return false end\n    local nativeSurface=surface:apply(box,definition,look.surfaceScope)\n    if not skinCurrent(look,box) then return false end\n    surfaceHasCost[box]=definition.cost~=-2\n    surfaceDecorations(box,nativeSurface)\n    return nativeSurface\nend\nlocal function applyBanner(box,definition,platform,look,tint)\n    if Theme.presentationProfile=='official-assets-first' then\n        M.paintBanner(box,definition,tint)\n        if not skinCurrent(look,box) then return false end\n        if platform.color then\n            local ink=Theme.officialAssets.battleCardTitleInk\n            box:GetChild('name').fontColor=platform.color(ink.r,ink.g,ink.b,255)\n        end\n    end\n    return skinCurrent(look,box)\nend"
   },
   {
    "at": 546,
    "before": "    local accent=(config.roles[role] or config.roles.traveler).accent\n    local tint=painter(platform)\n    local reference=referenceRoot(box)\n    if reference then",
    "after": "    local accent=(config.roles[role] or config.roles.traveler).accent\n    local tint=painter(platform,look.owns)\n    local reference=referenceRoot(box,look.owns)\n    if not skinCurrent(look,box) then return end\n    if reference then"
   },
   {
    "at": 552,
    "before": "    end\n    if Theme.presentationProfile=='official-assets-first' then\n        M.paintBanner(box,definition,tint)\n        if platform.color then\n            local ink=Theme.officialAssets.battleCardTitleInk\n            box:GetChild('name').fontColor=platform.color(ink.r,ink.g,ink.b,255)\n        end\n    end\n    local key=table.concat({role,definition.rarity or 'basic',definition.type or 'status',tostring(look.dim),tostring(look.selected),tostring(premium~=nil),tostring(look.surfaceScope)},':')\n    if decorations[box]~=key then\n        frame(box,definition,look,tint);window(box,definition,accent,tint)\n        battleBody(box,definition,tint)\n        emblem(box,role,accent,tint);decorations[box]=key\n    end\n    local rarities=config.rarities\n    tint(box:GetChild('nameRule'),(rarities[definition.rarity] or rarities.basic)[4])\n    local nativeSurface=surfaceEnabled and surface:apply(box,definition,look.surfaceScope)\n    if surfaceEnabled then surfaceHasCost[box]=definition.cost~=-2 end\n    if surfaceEnabled then surfaceDecorations(box,nativeSurface)end\n    costs(box,definition,look,accent,platform,tint,nativeSurface)\n    local typeInk=config.typeInk or accent\n    if platform.color then box:GetChild('type').fontColor=platform.color(typeInk.r,typeInk.g,typeInk.b,255)end\n    blockedState(box,look)",
    "after": "    end\n    if not applyBanner(box,definition,platform,look,tint) then return end\n    if not decorate(box,definition,look,role,accent,tint) then return end\n    local rarities=config.rarities\n    tint(box:GetChild('nameRule'),(rarities[definition.rarity] or rarities.basic)[4])\n    if not skinCurrent(look,box) then return end\n    local nativeSurface=applySurface(box,definition,look)\n    if not skinCurrent(look,box) then return end\n    if not costs(box,definition,look,accent,platform,tint,nativeSurface) then return end\n    local typeInk=config.typeInk or accent\n    if platform.color then box:GetChild('type').fontColor=platform.color(typeInk.r,typeInk.g,typeInk.b,255)end\n    if not skinCurrent(look,box) then return end\n    blockedState(box,look)"
   }
  ]
 },
 "src/lua/abyss_choice_grid.lua": {
  "path": "src/lua/abyss_choice_grid.lua",
  "beforeSha256": "8c90dc8baa1bfa74fae4466c737a0978099f907e5274a8ca8ce45a4ebf6162ac",
  "beforeBlob": "f775830e232700ccab6d3a1f8029c2028c1e492d",
  "afterSha256": "73b1e22145488c5bff5ad1fbecabb574a2dc81faa88c394ffe8169d0e5097bea",
  "afterBlob": "87200cf950c2364233d79012772a1be65c08be7b",
  "hunks": [
   {
    "at": 5,
    "before": "function M.new(grid,columns,bind,paint,paintSelection)\n    local list={bindings={},cells={}}\n    local function retire(clear)\n        for control,entry in pairs(list.bindings)do\n            if control.alive==false then\n                entry.binding=nil\n                list.bindings[control]=nil\n                if list.cells[entry.index]==control then list.cells[entry.index]=nil end\n            elseif clear then\n                CardDisplay.clearNativeArt(entry.face)\n                entry.binding=nil\n            end",
    "after": "function M.new(grid,columns,bind,paint,paintSelection)\n    local list={bindings={},cells={},epoch=0}\n    local function retireBinding(entry)\n        entry.cancel()\n        entry.binding=nil\n    end\n    local function owns(epoch)\n        return list.epoch==epoch and grid.alive~=false\n    end\n    local function retire(clear,epoch)\n        for control,entry in pairs(list.bindings)do\n            if not owns(epoch) then return end\n            if control.alive==false then\n                retireBinding(entry)\n                list.bindings[control]=nil\n                if list.cells[entry.index]==control then list.cells[entry.index]=nil end\n            elseif clear and entry.binding then\n                retireBinding(entry)\n                CardDisplay.clearNativeArt(entry.face,nil,function()\n                    return owns(epoch) and control.alive~=false\n                        and list.bindings[control]==entry and entry.binding==nil\n                end)\n            end"
   },
   {
    "at": 29,
    "before": "    end\n    function list:close()\n        self.context=nil;self.cards=nil;self.load=nil;self.cells={}\n        if grid.visible==false then return end\n        grid:SetVisible(false)\n        retire(true)\n        grid:RefreshItems(0,function()end)\n        retire(false)\n    end\n    function list:open(context,cards)\n        if self.context then retire(true) end\n        self.context,self.cards,self.cells,self.load,self.error,self.initialReady=context,cards,{},'start',nil,false",
    "after": "    end\n    local function invalidate()\n        list.epoch=list.epoch+1\n        list.context,list.cards,list.load,list.cells=nil,nil,nil,{}\n    end\n    function list:onEngineDestroy()\n        invalidate()\n        for _,entry in pairs(self.bindings) do retireBinding(entry) end\n        self.bindings={}\n    end\n    function list:close()\n        if grid.alive==false then self:onEngineDestroy();return end\n        invalidate()\n        local epoch=self.epoch\n        retire(true,epoch)\n        if not owns(epoch) or grid.visible==false then return end\n        grid:SetVisible(false)\n        if not owns(epoch) then return end\n        grid:RefreshItems(0,function()end)\n        retire(false,epoch)\n    end\n    function list:open(context,cards)\n        self.epoch=self.epoch+1\n        local epoch=self.epoch\n        if self.context then retire(true,epoch) end\n        if not owns(epoch) then return end\n        self.context,self.cards,self.cells,self.load,self.error,self.initialReady=context,cards,{},'start',nil,false"
   },
   {
    "at": 57,
    "before": "    end\n    local function receive(control,index)\n        local entry=list.bindings[control]\n        if not entry then\n            entry={hit=control:GetChild('hit'),face=control:GetChild('face'),label=control:GetChild('uid')}\n            list.bindings[control]=entry\n            bind(entry.hit,function()return entry.binding end)\n        elseif list.cells[entry.index]==control then",
    "after": "    end\n    local function paintBinding(entry,binding,current)\n        if entry.hit.alive==false or entry.face.alive==false or entry.label.alive==false then return false end\n        if not paint(entry) then return false end\n        if not current() or entry.binding~=binding then return false end\n        paintSelection(entry)\n        if not current() or entry.binding~=binding or entry.hit.alive==false then return false end\n        entry.hit:SetVisible(true)\n        return current() and entry.binding==binding\n    end\n    local function receive(control,index,epoch)\n        local function current()\n            return owns(epoch) and control.alive~=false\n        end\n        local entry=list.bindings[control]\n        if not entry then\n            local hit=control:GetChild('hit')\n            if not current() then return end\n            local face=control:GetChild('face')\n            if not current() then return end\n            local label=control:GetChild('uid')\n            if not current() or list.bindings[control] then return end\n            entry={hit=hit,face=face,label=label}\n            local function liveCell()\n                return grid.alive~=false and control.alive~=false and hit.alive~=false and list.bindings[control]==entry\n            end\n            -- Native registration may reenter retirement before its first callback returns.\n            local install\n            entry.cancel,install=bind(hit,function()return entry.binding end,liveCell)\n            list.bindings[control]=entry\n            install()\n            if not current() or entry.index then return end\n        elseif list.cells[entry.index]==control then"
   },
   {
    "at": 91,
    "before": "        end\n        entry.binding=nil\n        entry.index=index",
    "after": "        end\n        retireBinding(entry)\n        entry.index=index"
   },
   {
    "at": 95,
    "before": "        control:SetVisible(instance~=nil)\n        if not instance then CardDisplay.clearNativeArt(entry.face);return end\n        entry.binding={context=list.context,index=index,instance=instance}\n        paint(entry)\n        paintSelection(entry)\n        entry.hit:SetVisible(true)\n        list.cells[index]=control\n    end",
    "after": "        control:SetVisible(instance~=nil)\n        if not current() or entry.index~=index or entry.binding then return end\n        if not instance then\n            CardDisplay.clearNativeArt(entry.face,nil,function()\n                return current() and entry.index==index and entry.binding==nil\n            end)\n            return\n        end\n        local binding={context=list.context,index=index,instance=instance}\n        entry.binding=binding\n        if paintBinding(entry,binding,current) then list.cells[index]=control end\n    end"
   },
   {
    "at": 108,
    "before": "        if not self.context then return end\n        retire(false)\n        local context=self.context\n        if self.load=='start' then\n            grid.scrollProgress=0\n            if self.indexBase==nil then",
    "after": "        if not self.context then return end\n        if grid.alive==false then self:onEngineDestroy();return end\n        local epoch=self.epoch\n        retire(false,epoch)\n        if self.load=='start' then\n            grid.scrollProgress=0\n            if not owns(epoch) then return end\n            if self.indexBase==nil then"
   },
   {
    "at": 117,
    "before": "                grid:RefreshItems(1,function(control,index)\n                    if self.context~=context or self.load~='probe' then return end\n                    if index~=0 and index~=1 then self.error='invalid_choice_grid_index';return end",
    "after": "                grid:RefreshItems(1,function(control,index)\n                    if not owns(epoch) or self.load~='probe' or control.alive==false then return end\n                    if index~=0 and index~=1 then self.error='invalid_choice_grid_index';return end"
   },
   {
    "at": 124,
    "before": "        end\n        if self.load~='fill' or context~=self.context then return end\n        self.load=nil\n        grid:RefreshItems(#self.cards,function(control,index)\n            if self.context==context then receive(control,index-self.indexBase+1)end\n        end)",
    "after": "        end\n        if self.load~='fill' or not owns(epoch) then return end\n        self.load=nil\n        grid:RefreshItems(#self.cards,function(control,index)\n            if owns(epoch) and control.alive~=false then receive(control,index-self.indexBase+1,epoch)end\n        end)"
   },
   {
    "at": 142,
    "before": "    function list:repaint(full)\n        for control,entry in pairs(self.bindings)do\n            if control.alive~=false and entry.binding and entry.binding.context==self.context then\n                if full then paint(entry)end\n                paintSelection(entry)\n            end",
    "after": "    function list:repaint(full)\n        if grid.alive==false then self:onEngineDestroy();return end\n        local epoch=self.epoch\n        for control,entry in pairs(self.bindings)do\n            if not owns(epoch) then return end\n            local binding=entry.binding\n            if control.alive~=false and binding and binding.context==self.context then\n                local painted=not full or paint(entry)\n                if not owns(epoch) then return end\n                if painted and control.alive~=false and entry.binding==binding then paintSelection(entry) end\n            end"
   },
   {
    "at": 154,
    "before": "    end\n    function list.progress(_)return grid.scrollProgress or 0 end\n    return list",
    "after": "    end\n    function list.progress(_)if grid.alive~=false then return grid.scrollProgress or 0 end end\n    return list"
   }
  ]
 },
 "src/lua/abyss_choice_ui.lua": {
  "path": "src/lua/abyss_choice_ui.lua",
  "beforeSha256": "f149a353a0ee233316d74a4f39afa509c4cd7ad0186afe7bb46beccf292bf390",
  "beforeBlob": "8ea24424bdfb588292b4e7e096395e7802dc757a",
  "afterSha256": "5ff13e1e7ffc89438074e5df3c5de21e5e72cba5310b83d82cc0ae01d5b5c58b",
  "afterBlob": "6038858cf125c90846ee3ffb9d8a7b93c1277968",
  "hunks": [
   {
    "at": 85,
    "before": "    local list\n    local function child(name) return assert(root:GetChild(name),\"missing choice control \"..name) end",
    "after": "    local list\n    local gestures=setmetatable({}, {__mode='k'})\n    local function alive() return not view.destroyed and root.alive~=false end\n    local function invalidate()\n        view.generation=view.generation+1\n        for gesture in pairs(gestures) do\n            gesture.held,gesture.released=nil,nil\n            gestures[gesture]=nil\n        end\n    end\n    local function renderOwner()\n        local generation=view.generation\n        return function()return alive() and view.generation==generation end\n    end\n    local function child(name) return assert(root:GetChild(name),\"missing choice control \"..name) end"
   },
   {
    "at": 103,
    "before": "    local function colour(c) return platform.color(c.r,c.g,c.b,c.a) end\n    local function fresh(duringConfirm)\n        local c=view.context\n        if not view.visible or not view.enabled or view.confirming and not duringConfirm or not c or view.run~=c.run\n            or c.run.phase~=\"combat\" or c.run.combat~=c.battle or c.battle.phase~=\"player\"",
    "after": "    local function colour(c) return platform.color(c.r,c.g,c.b,c.a) end\n    local function openForInput(duringConfirm)\n        return alive() and view.visible and view.enabled and (not view.confirming or duringConfirm)\n    end\n    local function fresh(duringConfirm)\n        local c=view.context\n        if not openForInput(duringConfirm) or not c or view.run~=c.run\n            or c.run.phase~=\"combat\" or c.run.combat~=c.battle or c.battle.phase~=\"player\""
   },
   {
    "at": 128,
    "before": "    end\n    local function paintCard(face,instance)\n        local battle=view.context.battle",
    "after": "    end\n    local function paintArt(face,definition,nativeArt,uid,owns)\n        if not owns() then return false end\n        local art=face:GetChild('art')\n        local function ownsArt() return owns() and art.alive~=false end\n        if not ownsArt() then return false end\n        CardDisplay.writeArt(art,definition,function(control,id)control:SetImage(platform.imageSource,id)end,face,ownsArt)\n        if not ownsArt() then return false end\n        CardDisplay.writeNativeArt(face,definition,nativeArt,platform,art,uid)\n        return owns()\n    end\n    local function paintBody(face,display,definition,instance,battle,owns)\n        if not owns() then return false end\n        local label=face:GetChild('label')\n        local function ownsLabel() return owns() and label.alive~=false end\n        if not ownsLabel() then return false end\n        local text=CardDisplay.combatText(display,definition,instance,Combat.cardPreview(battle,instance),battle)\n        CardDisplay.writeBody(label,text,face,nil,nil,ownsLabel)\n        return ownsLabel()\n    end\n    local function paintTitle(face,display,definition,instance,owns)\n        local title=face:GetChild('name')\n        if not owns() then return false end\n        local cardType=face:GetChild('type')\n        if not owns() then return false end\n        CardDisplay.writeTitle(title,display.name,instance.upgraded,\n            definition.repeatable and (instance.upgrades or 1) or nil,cardType,types[definition.type] or definition.type,nil,owns)\n        if not owns() then return false end\n        local titleColour=colour(Theme.cardSkin.text.title)\n        if not owns() or title.alive==false then return false end\n        title.fontColor=titleColour\n        return owns()\n    end\n    local function paintCard(face,instance,owns)\n        local battle=view.context.battle"
   },
   {
    "at": 164,
    "before": "        local display=assert(presentation[instance.cardId],\"missing choice presentation \"..instance.cardId)\n        CardDisplay.writeTitle(face:GetChild('name'),display.name,instance.upgraded,\n            definition.repeatable and (instance.upgrades or 1) or nil,face:GetChild('type'),types[definition.type] or definition.type)\n        face:GetChild('name').fontColor=colour(Theme.cardSkin.text.title)\n        CardDisplay.writeBody(face:GetChild('label'),CardDisplay.combatText(display,definition,instance,\n            Combat.cardPreview(battle,instance),battle),face)\n        face:GetChild('cost').text=definition.cost==-2 and '' or definition.costMode=='all_energy' and 'X' or tostring(definition.cost)\n        CardDisplay.writeArt(face:GetChild('art'),definition,function(control,id)control:SetImage(platform.imageSource,id)end,face)\n        CardDisplay.writeNativeArt(face,definition,display.nativeArt,platform,face:GetChild('art'),instance.uid)\n        local printed=battle.catalog.cards[instance.cardId]",
    "after": "        local display=assert(presentation[instance.cardId],\"missing choice presentation \"..instance.cardId)\n        if not paintTitle(face,display,definition,instance,owns) then return end\n        if not paintBody(face,display,definition,instance,battle,owns) then return end\n        local cost=face:GetChild('cost')\n        if not owns() or cost.alive==false then return end\n        cost.text=definition.cost==-2 and '' or definition.costMode=='all_energy' and 'X' or tostring(definition.cost)\n        if not paintArt(face,definition,display.nativeArt,instance.uid,owns) then return end\n        local printed=battle.catalog.cards[instance.cardId]"
   },
   {
    "at": 174,
    "before": "    end\n    local function paintSkin(face,definition,base,picked)\n        CardSkin.apply(face,definition,platform,{cost=definition.cost,baseCost=base,selected=picked,surfaceScope='choice'})\n    end\n    local function paintCell(entry)\n        require('abyss_page_reveal').registerSource(platform,'choicePanel')\n        entry.definition,entry.base=paintCard(entry.face,entry.binding.instance)\n        entry.order=nil\n    end",
    "after": "    end\n    local function paintSkin(face,definition,base,picked,owns)\n        CardSkin.apply(face,definition,platform,{cost=definition.cost,baseCost=base,selected=picked,surfaceScope='choice',owns=owns})\n    end\n    local function cellOwner(entry)\n        local binding=entry.binding\n        local current=renderOwner()\n        return function()return current() and entry.binding==binding and entry.face.alive~=false end\n    end\n    local function paintCell(entry)\n        local instance,owns=entry.binding.instance,cellOwner(entry)\n        require('abyss_page_reveal').registerSource(platform,'choicePanel')\n        if not owns() then return false end\n        local definition,base=paintCard(entry.face,instance,owns)\n        if not definition or not owns() then return false end\n        entry.definition,entry.base,entry.order=definition,base,nil\n        return true\n    end"
   },
   {
    "at": 194,
    "before": "        if order~=entry.order then\n            entry.order=order\n            paintSkin(entry.face,entry.definition,entry.base,order~=false)\n            entry.label.text=order and '已选 '..order or ''\n        end\n        entry.hit.raycastTarget=not view.confirming\n    end\n    local function paintOptions(kind)\n        for slot=1,2 do",
    "after": "        if order~=entry.order then\n            local owns=cellOwner(entry)\n            paintSkin(entry.face,entry.definition,entry.base,order~=false,owns)\n            if not owns() or entry.label.alive==false then return end\n            entry.order=order\n            entry.label.text=order and '已选 '..order or ''\n            if not owns() then return end\n        end\n        if entry.hit.alive~=false then entry.hit.raycastTarget=not view.confirming end\n    end\n    local function paintOptions(kind,owns)\n        for slot=1,2 do"
   },
   {
    "at": 208,
    "before": "            option:SetVisible(not not card)\n            local hit=option:GetChild('hit')",
    "after": "            option:SetVisible(not not card)\n            if not owns() then return end\n            local hit=option:GetChild('hit')"
   },
   {
    "at": 227,
    "before": "    end\n    local function paintChoiceSlot(slot,kind)\n        local box=child(\"card\"..slot)\n        local card=view.cards[(view.page-1)*PAGE_SIZE+slot]\n        box:SetVisible(card~=nil)\n        local hit=box:GetChild(\"hit\");hit.interactable=card~=nil and not view.confirming;hit.raycastTarget=hit.interactable",
    "after": "    end\n    local function paintChoiceCardFace(box,face,card,kind,order,picked,owns)\n        if kind=='potion' then\n            caption(box,(order and '已选 '..order..' · ' or '')..card.name..'\\n'..card.text)\n            return owns()\n        end\n        local definition,base=paintCard(face,card,owns)\n        if not definition or not owns() then return false end\n        paintSkin(face,definition,base,picked,owns)\n        if not owns() then return false end\n        -- Preserve the shared face's semantic caption for its native hit area.\n        caption(box,face:GetChild('name').text..'\\n'..face:GetChild('type').text\n            ..' · 费用 '..face:GetChild('cost').text..'\\n'..face:GetChild('label').text)\n        return owns()\n    end\n    local function paintChoiceSlot(slot,kind,current)\n        local box=child(\"card\"..slot)\n        local function owns()return current() and box.alive~=false end\n        local card=view.cards[(view.page-1)*PAGE_SIZE+slot]\n        box:SetVisible(card~=nil)\n        if not owns() then return end\n        local hit=box:GetChild(\"hit\");hit.interactable=card~=nil and not view.confirming;hit.raycastTarget=hit.interactable"
   },
   {
    "at": 256,
    "before": "            box:GetChild('order').text=order and '已选 '..order or ''\n            if kind=='potion' then\n                caption(box,(order and '已选 '..order..' · ' or '')..card.name..'\\n'..card.text)\n            else\n                local definition,base=paintCard(face,card)\n                paintSkin(face,definition,base,picked)\n                -- Keep the native button's semantic caption; only the shared face is visible.\n                caption(box,face:GetChild('name').text..'\\n'..face:GetChild('type').text\n                    ..' · 费用 '..face:GetChild('cost').text..'\\n'..face:GetChild('label').text)\n            end\n            paintChoiceStates(box,kind,picked)",
    "after": "            box:GetChild('order').text=order and '已选 '..order or ''\n            if not paintChoiceCardFace(box,face,card,kind,order,picked,owns) then return end\n            paintChoiceStates(box,kind,picked)"
   },
   {
    "at": 293,
    "before": "    local function render()\n        if not view.visible then return end\n        require('abyss_page_reveal').registerSource(platform,'choicePanel')\n        local kind=view.context.kind",
    "after": "    local function render()\n        if not alive() or not view.visible then return end\n        local owns=renderOwner()\n        require('abyss_page_reveal').registerSource(platform,'choicePanel')\n        if not owns() then return end\n        local kind=view.context.kind"
   },
   {
    "at": 301,
    "before": "        if list then\n            paintOptions(kind)\n            list:repaint()\n        else\n            for slot=1,PAGE_SIZE do paintChoiceSlot(slot,kind) end\n        end\n        paintChoiceNavigation(kind)\n    end",
    "after": "        if list then\n            paintOptions(kind,owns)\n            if owns() then list:repaint() end\n        else\n            for slot=1,PAGE_SIZE do\n                if not owns() then return end\n                paintChoiceSlot(slot,kind,owns)\n            end\n        end\n        if owns() then paintChoiceNavigation(kind) end\n    end\n    local function retire(self)\n        invalidate()\n        self.visible,self.enabled,self.confirming,self.run,self.context=false,false,false,nil,nil\n        self.cards,self.selected,self.page,self.error={}, {},1,nil\n    end\n    function view:onEngineDestroy()\n        if self.destroyed then return end\n        self.destroyed=true\n        retire(self)\n        if list then list:onEngineDestroy() end\n        preview.clear(self)\n    end"
   },
   {
    "at": 325,
    "before": "        local visible=self.visible\n        preview.clear(self)\n        self.generation=self.generation+1\n        self.visible,self.enabled,self.run,self.context=false,false,nil,nil\n        self.cards,self.selected,self.page,self.error={}, {},1,nil\n        if list then list:close() end\n        root:SetVisible(false)\n        return visible\n    end\n    function view:refresh(run,enabled)\n        local kind,choice=pending(run)",
    "after": "        local visible=self.visible\n        retire(self)\n        if not alive() then self:onEngineDestroy();return visible end\n        local owns=renderOwner()\n        preview.clear(self)\n        if not owns() then return visible end\n        if list then list:close() end\n        if owns() and not self.visible then root:SetVisible(false) end\n        return visible\n    end\n    local function publishContext(run,kind,choice,cards)\n        invalidate()\n        view.run,view.cards,view.selected,view.page,view.error=run,cards,{},1,nil\n        local battle=run.combat\n        local context={run=run,battle=battle,turn=battle.turn,combatGeneration=run.combatGeneration,\n            kind=kind,pending=choice,token=choice.token,pendingTurn=choice.turn,count=choice.count,mode=choice.mode,\n            cards=facts(cards,kind),handSize=#battle.hand,drawSize=#battle.draw}\n        view.context,view.confirming=context,false\n        if list then\n            if kind=='potion' then list:close() else list:open(context,cards) end\n        end\n        return alive() and view.context==context\n    end\n    local function showChoice()\n        local owns=renderOwner()\n        view.visible=true\n        root:SetVisible(true)\n        if not owns() then return view.visible end\n        root:SetAsLastSibling()\n        if owns() then render() end\n        return view.visible\n    end\n    local function canPage(cards)\n        return list or #cards<=PAGE_SIZE or root:GetChild('before') and root:GetChild('after')\n    end\n    function view:refresh(run,enabled)\n        if not alive() then self:onEngineDestroy();return false end\n        local kind,choice=pending(run)"
   },
   {
    "at": 365,
    "before": "        if not cards or #cards==0 then self:close();return false,\"stale_choice_candidates\" end\n        if not list and #cards>PAGE_SIZE and (not root:GetChild(\"before\") or not root:GetChild(\"after\")) then\n            self:close();return false,\"choice_page_controls_missing\"",
    "after": "        if not cards or #cards==0 then self:close();return false,\"stale_choice_candidates\" end\n        if not canPage(cards) then\n            self:close();return false,\"choice_page_controls_missing\""
   },
   {
    "at": 370,
    "before": "        self.enabled=true\n        preview.clear(self)\n        if not old or self.run~=run or old.pending~=choice or not fresh(true) then\n            self.generation=self.generation+1\n            self.run,self.cards,self.selected,self.page,self.error=run,cards,{},1,nil\n            local battle=run.combat\n            self.context={run=run,battle=battle,turn=battle.turn,combatGeneration=run.combatGeneration,\n                kind=kind,pending=choice,token=choice.token,pendingTurn=choice.turn,count=choice.count,mode=choice.mode,\n                cards=facts(cards,kind),handSize=#battle.hand,drawSize=#battle.draw}\n            if list then\n                if kind=='potion' then list:close() else list:open(self.context,cards) end\n            end\n        end\n        self.visible=true;root:SetVisible(true);root:SetAsLastSibling();render()\n        return true\n    end\n    function view:update(dt)\n        if list and self.visible and root.active~=false then list:update() end\n        preview.update(self,dt)\n    end",
    "after": "        self.enabled=true\n        local owns=renderOwner()\n        preview.clear(self)\n        if not owns() then return self.visible end\n        if not old or self.run~=run or old.pending~=choice or not fresh(true) then\n            if not publishContext(run,kind,choice,cards) then return self.visible end\n        end\n        return showChoice()\n    end\n    function view:update(dt)\n        if not alive() then return end\n        if list and self.visible and root.active~=false then list:update() end\n        if alive() then preview.update(self,dt) end\n    end"
   },
   {
    "at": 388,
    "before": "    function view:resize()\n        preview.clear(self)\n        self.generation=self.generation+1\n        return self.visible\n    end\n    function view:setPresentation(value)\n        assert(type(value)==\"table\",\"invalid choice presentation\")\n        presentation=value;self.generation=self.generation+1\n        if list then list:repaint(true)end\n        render()\n    end",
    "after": "    function view:resize()\n        invalidate()\n        preview.clear(self)\n        return self.visible\n    end\n    function view.setPresentation(_,value)\n        assert(type(value)==\"table\",\"invalid choice presentation\")\n        presentation=value;invalidate()\n        local owns=renderOwner()\n        if list then list:repaint(true)end\n        if owns() then render() end\n    end"
   },
   {
    "at": 411,
    "before": "        else return false,\"too_many_choices\" end\n        self.generation=self.generation+1;self.error=nil;render();return true\n    end",
    "after": "        else return false,\"too_many_choices\" end\n        invalidate();self.error=nil;render();return true\n    end\n    local function ownsContext(context)\n        return alive() and view.context==context\n    end\n    local function beginConfirm(context)\n        view.confirming=true\n        invalidate()\n        local generation=view.generation\n        render()\n        if not ownsContext(context) then return false end\n        if view.generation==generation and fresh(true) then return true end\n        view.confirming=false\n        view:refresh(context.run,true)\n        return false\n    end\n    local function finishConfirm(context,ok,reason)\n        if not ownsContext(context) then return end\n        view.confirming=false\n        if ok then\n            view:refresh(context.run,true)\n        else\n            view.error=reason or \"choice_rejected\"\n            render()\n        end\n    end"
   },
   {
    "at": 441,
    "before": "        if not countAllowed() then return false,\"invalid_choice_count\" end\n        local c=self.context\n        local uids={};for i,uid in ipairs(self.selected) do uids[i]=uid end\n        self.confirming=true;self.generation=self.generation+1;render()\n        local called,ok,reason=pcall(onConfirm,c.kind,uids,c.token,c.combatGeneration,c.battle)\n        self.confirming=false\n        if not called then reason,ok=ok,false end\n        if not ok then\n            -- A callback can synchronously refresh or replace the Run. Never put\n            -- an old selection back onto a replacement battle.\n            if self.context==c then self.error=reason or \"choice_rejected\";render() end\n            return false,reason\n        end\n        self:refresh(c.run,true)\n        return true,reason\n    end\n    local function bind(hit,action,current,cardSlot)\n        local function enabled()\n            local binding=current and current()\n            return hit.alive~=false and view.visible and not view.confirming and hit.raycastTarget~=false\n                and (not current or binding and binding.context==view.context)\n        end\n        local held,released\n        local function valid(token)",
    "after": "        if not countAllowed() then return false,\"invalid_choice_count\" end\n        local context=self.context\n        local uids={};for i,uid in ipairs(self.selected) do uids[i]=uid end\n        if not beginConfirm(context) then return false,\"stale_choice\" end\n        local called,ok,reason=pcall(onConfirm,context.kind,uids,context.token,context.combatGeneration,context.battle)\n        if not called then reason,ok=ok,false end\n        finishConfirm(context,ok,reason)\n        if not ok then return false,reason end\n        return true,reason\n    end\n    local function bind(hit,action,current,cardSlot,liveCell)\n        local listeners={}\n        local function listen(event,callback)\n            listeners[#listeners+1]={event,callback}\n        end\n        local function install()\n            for _,listener in ipairs(listeners) do\n                if liveCell and not liveCell() then return end\n                hit:AddCursorEventListener(listener[1],listener[2])\n            end\n        end\n        local function enabled()\n            local binding=current and current()\n            return alive() and hit.alive~=false and view.visible and not view.confirming and hit.raycastTarget~=false\n                and (not current or binding and binding.context==view.context)\n        end\n        local gesture={}\n        local function clear()\n            gesture.held,gesture.released=nil,nil\n            gestures[gesture]=nil\n        end\n        local function valid(token)"
   },
   {
    "at": 500,
    "before": "        if canPreview and cursor.CursorEnter then\n            hit:AddCursorEventListener(cursor.CursorEnter,function()preview.enter(view,hit,capture)end)\n        end",
    "after": "        if canPreview and cursor.CursorEnter then\n            listen(cursor.CursorEnter,function()preview.enter(view,hit,capture)end)\n        end"
   },
   {
    "at": 504,
    "before": "        if cursor.CursorDown and cursor.CursorUp then\n            hit:AddCursorEventListener(cursor.CursorDown,function(event)\n                pointerObserved=true\n                if held and not valid(held) then held=nil end\n                if held and held.touch~=touch(event) then return false end\n                held,released=nil,nil\n                if canPreview then preview.down(view,hit,capture,event) end\n                if valid() then held={generation=view.generation,context=view.context,touch=touch(event),\n                    binding=current and current(),progress=current and list:progress()} end\n            end)\n            if canPreview and cursor.CursorDrag then\n                hit:AddCursorEventListener(cursor.CursorDrag,function(event)\n                    if preview.drag(hit,event) then held,released=nil,nil end\n                end)\n            end\n            hit:AddCursorEventListener(cursor.CursorUp,function(event)\n                if canPreview then preview.up(hit,event) end\n                if not held or held.touch~=touch(event) then return false end\n                released=valid(held) and held or nil;held=nil\n            end)\n            for _,event in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do\n                if event then hit:AddCursorEventListener(event,function(pointer)\n                    if canPreview then preview.exit(hit,pointer) end\n                    local owner=held or released\n                    if not pointer or owner and owner.touch==touch(pointer) then held,released=nil,nil end\n                end) end",
    "after": "        if cursor.CursorDown and cursor.CursorUp then\n            listen(cursor.CursorDown,function(event)\n                pointerObserved=true\n                local held=gesture.held\n                if held and not valid(held) then clear();held=nil end\n                if held and held.touch~=touch(event) then return false end\n                clear()\n                if not alive() or hit.alive==false then return false end\n                if canPreview then preview.down(view,hit,capture,event) end\n                if valid() then\n                    gesture.held={generation=view.generation,context=view.context,touch=touch(event),\n                        binding=current and current(),progress=current and list:progress()}\n                    gestures[gesture]=true\n                end\n            end)\n            if canPreview and cursor.CursorDrag then\n                listen(cursor.CursorDrag,function(event)\n                    if alive() and preview.drag(hit,event) then clear() end\n                end)\n            end\n            listen(cursor.CursorUp,function(event)\n                local held=gesture.held\n                if not held or held.touch~=touch(event) then return false end\n                if canPreview and alive() then preview.up(hit,event) end\n                if gesture.held~=held then return end\n                clear()\n                if valid(held) then gesture.released=held;gestures[gesture]=true end\n            end)\n            for _,event in pairs({cursor.CursorExit,cursor.CursorEndDrag}) do\n                if event then listen(event,function(pointer)\n                    if canPreview and alive() then preview.exit(hit,pointer) end\n                    local owner=gesture.held or gesture.released\n                    if not pointer or owner and owner.touch==touch(pointer) then clear() end\n                end) end"
   },
   {
    "at": 539,
    "before": "        elseif canPreview and cursor.CursorExit then\n            hit:AddCursorEventListener(cursor.CursorExit,function(event)preview.exit(hit,event)end)\n        end",
    "after": "        elseif canPreview and cursor.CursorExit then\n            listen(cursor.CursorExit,function(event)preview.exit(hit,event)end)\n        end"
   },
   {
    "at": 543,
    "before": "            if not preview.consume(hit,event) then return false end\n            held,released=nil,nil\n            return true\n        end\n        local function clickBlocked(event) return previewConsumed(event) or Pointer.blocked(platform) end\n        hit:AddCursorEventListener(clickEvent,function(event)\n            if clickBlocked(event)then return false end\n            if current and Pointer.dragged(event,Theme.layout.cardDrag.threshold)then\n                local owner=held or released\n                if owner and owner.touch==touch(event)then held,released=nil,nil end\n                return false",
    "after": "            if not preview.consume(hit,event) then return false end\n            clear()\n            return true\n        end\n        local function clickBlocked(event)\n            return not alive() or hit.alive==false or previewConsumed(event) or Pointer.blocked(platform)\n        end\n        listen(clickEvent,function(event)\n            if clickBlocked(event)then return false end\n            if current and Pointer.dragged(event,Theme.layout.cardDrag.threshold)then\n                local owner=gesture.held or gesture.released\n                if owner and owner.touch==touch(event)then clear() end\n                return false"
   },
   {
    "at": 557,
    "before": "            if pointerObserved or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then\n                local token=released\n                if not token or token.touch~=touch(event) or not valid(token) then return false end\n                held,released=nil,nil\n            elseif not valid() then return false end",
    "after": "            if pointerObserved or cursor.CursorDown and cursor.CursorUp and touch(event)~=nil then\n                local token=gesture.released\n                if not token or token.touch~=touch(event) or not valid(token) then return false end\n                clear()\n            elseif not valid() then return false end"
   },
   {
    "at": 563,
    "before": "        end)\n    end",
    "after": "        end)\n        if liveCell then return clear,install end\n        install()\n        return clear\n    end"
   },
   {
    "at": 571,
    "before": "    if grid then\n        list=require('abyss_choice_grid').new(grid,layout.columns,function(hit,current)\n            bind(hit,function()\n                local binding=current()",
    "after": "    if grid then\n        list=require('abyss_choice_grid').new(grid,layout.columns,function(hit,current,liveCell)\n            return bind(hit,function()\n                local binding=current()"
   },
   {
    "at": 576,
    "before": "                return view:select(binding.index)\n            end,current)\n        end,paintCell,paintCellSelection)",
    "after": "                return view:select(binding.index)\n            end,current,nil,liveCell)\n        end,paintCell,paintCellSelection)"
   },
   {
    "at": 595,
    "before": "                if page<1 or (page-1)*PAGE_SIZE>=#view.cards then return false,\"invalid_choice_page\" end\n                view.page=page;view.generation=view.generation+1;render();return true\n            end)",
    "after": "                if page<1 or (page-1)*PAGE_SIZE>=#view.cards then return false,\"invalid_choice_page\" end\n                view.page=page;invalidate();render();return true\n            end)"
   }
  ]
 },
 "src/lua/abyss_game_ui_lifecycle.lua": {
  "path": "src/lua/abyss_game_ui_lifecycle.lua",
  "beforeSha256": "e9e7e1f5efc6351465ecbffaa21391c3fb4241a62ac42061e5a808c7c8693a55",
  "beforeBlob": "18765750676a3f3878c57f9ed57265e7b865a8fc",
  "afterSha256": "08370bb1b564a9776aac87f8a8223fcee85ede99deb8d342c956b06fde485814",
  "afterBlob": "28348a2220e078788ac18b1f191219882da5938a",
  "hunks": [
   {
    "at": 23,
    "before": "            self.nodeUI:onEngineDestroy()\n            abandonReveal(self)",
    "after": "            self.nodeUI:onEngineDestroy()\n            if self.choiceUI then self.choiceUI:onEngineDestroy() end\n            abandonReveal(self)"
   }
  ]
 },
 "tests/runtime-ui-hotpaths.test.mjs": {
  "path": "tests/runtime-ui-hotpaths.test.mjs",
  "beforeSha256": "6dfbdc61b15893dd3f877d5717d22276263eccc1fbcf11ccaeccf4f38df16ee5",
  "beforeBlob": "0cf0de04095b6acf99318f2d132078c4a463d8f2",
  "afterSha256": "32fa1ad4104019291642c0705241af8de36858dce0714f3db83cf9252151c0cb",
  "afterBlob": "da001e9be1ee1733082692164761f7ac40792b5e",
  "hunks": [
   {
    "at": 15,
    "before": "});\ntest('official deck activation stops after native close, cover, or teardown',t=>{\n const out=mkdtempSync(join(tmpdir(),'deck-cover-activation-'));t.after(()=>rmSync(out,{recursive:true,force:true}));\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});",
    "after": "});\nfunction runOfficialFixture(t,fixture,timeout){\n const out=mkdtempSync(join(tmpdir(),'official-runtime-ui-'));t.after(()=>rmSync(out,{recursive:true,force:true}));\n buildLuaData('data',join(out,'abyss_data.lua'));buildUI(out,undefined,{officialAssets:true});"
   },
   {
    "at": 20,
    "before": "  `package.preload[${luaString(name.slice(0,-4))}]=function(...)return assert(loadfile(${luaString(join(out,name).replaceAll('\\\\','/'))})) (...) end`).join('\\n');\n const body=`package.path='src/lua/?.lua;'..package.path\\n${preloads}\\ndofile('tests/lua/support/hotfix_deck_cover_activation.lua')`;\n const require=createRequire(import.meta.url);\n const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],\n  {encoding:'utf8',timeout:luaTimeoutMs.heavy,maxBuffer:2*1024*1024});\n assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);\n for(const name of ['activation-close','activation-cover','activation-destroy'])assert.ok(result.stdout.includes('DECK_COVER_ACTIVATION_PASS '+name));\n});",
    "after": "  `package.preload[${luaString(name.slice(0,-4))}]=function(...)return assert(loadfile(${luaString(join(out,name).replaceAll('\\\\','/'))})) (...) end`).join('\\n');\n const body=`package.path='src/lua/?.lua;'..package.path\\n${preloads}\\ndofile('tests/lua/support/${fixture}.lua')`;\n const require=createRequire(import.meta.url);\n const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],\n  {encoding:'utf8',timeout,maxBuffer:2*1024*1024});\n assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);\n return result.stdout;\n}\ntest('official deck activation stops after native close, cover, or teardown',t=>{\n const stdout=runOfficialFixture(t,'hotfix_deck_cover_activation',luaTimeoutMs.heavy);\n for(const name of ['activation-close','activation-cover','activation-destroy'])assert.ok(stdout.includes('DECK_COVER_ACTIVATION_PASS '+name));\n});\ntest('official native choices release retired cells and preserve replacement artwork',t=>{\n const stdout=runOfficialFixture(t,'hotfix_aud15_choice_retirement',luaTimeoutMs.veryHeavy);\n assert.match(stdout,/AUD15_CHOICE_RETIREMENT_PASS control=10 delayed=10/);\n assert.match(stdout,/AUD15_CHOICE_NATIVE_BOUNDARIES_PASS/);\n});\ntest('native choice grid pauses obsolete registration and title work after reentry',()=>{\n const result=runLua('tests/lua/support/hotfix_choice_grid_reentry.lua');\n assert.equal(result.status,0,result.stdout+result.stderr);\n for(const name of ['bind-teardown','title-teardown','bind-replacement','skin-frame-teardown'])assert.ok(result.stdout.includes('CHOICE_GRID_REENTRY_PASS '+name));\n});"
   }
  ]
 }
});
const receipt=path=>Object.hasOwn(receipts,path)?receipts[path]:undefined;

export function beforeHotfixChoiceOwnership(path,raw){
 const row=receipt(path);
 if(!row)return raw;
 const buffered=Buffer.isBuffer(raw),source=buffered?raw.toString('utf8'):raw;
 if(typeof source!=='string'||buffered&&!Buffer.from(source).equals(raw))return raw;
 const lf=source.replaceAll('\r\n','\n');
 if(lf.includes('\r')||source!==lf&&source!==lf.replaceAll('\n','\r\n'))return raw;
 if(!exactSourceMatches(lf,{sha256:row.afterSha256,gitBlob:row.afterBlob}))return raw;
 const prior=restoreExactFixtureHunks(row,path,lf);
 assert(exactSourceMatches(prior,{sha256:row.beforeSha256,gitBlob:row.beforeBlob}),
  'exact previous choice ownership source: '+path);
 const restored=source===lf?prior:prior.replaceAll('\n','\r\n');
 return buffered?Buffer.from(restored):restored;
}

export function beforeCurrentChoiceOwnership(path,raw){
 const previous=beforeHotfixChoiceOwnership(path,raw);
 if(path.startsWith('src/lua/')&&receipt(path))
  assert.notStrictEqual(previous,raw,'fresh current production owner: '+path+' (production source)');
 return previous;
}

export function hotfixChoiceOwnershipIdentity(path,raw){
 const row=receipt(path);
 if(row&&beforeHotfixChoiceOwnership(path,raw)!==raw)return {sha256:row.afterSha256,gitBlob:row.afterBlob};
}
