-- Read-only presentation of values already calculated by Combat.cardPreview.
local integer = require('abyss_numbers').integer
local Theme = require('abyss_theme')
local NativeArtRuntime = require('abyss_card_art_runtime')
local CardSkin = require('abyss_card_skin')
local CardRoots = require('abyss_card_quality_roots')
local M = {}
local bodyFrames=setmetatable({},{__mode='k'})
local resetFrames=setmetatable({},{__mode='k'})
function M.resetReference(box)
    box=CardRoots.cacheKey(box)
    bodyFrames[box]=nil
    resetFrames[box]=true
end
local nativeArtRegistry={}
local function hasNativeArtPayload(metadata)
    if type(metadata.rows)=='table' and #metadata.rows>0 then return true end
    if type(metadata.rectangles)=='string' and #metadata.rectangles>0 then return true end
    return type(metadata.slots)=='table' and #metadata.slots>0
end
local function validNativeAsset(presentation, id, metadata)
    if type(id)~='string' or id=='' or type(metadata)~='table' then return false end
    if metadata.cardId~=id or metadata.runtime~=true then return false end
    return type(presentation[id])=='table' or hasNativeArtPayload(metadata)
end
function M.clearNativeAssets(presentation)
    nativeArtRegistry={}
    if type(presentation)~='table' then return end
    for _,entry in pairs(presentation) do
        if type(entry)=='table' then entry.nativeArt=nil end
    end
end
function M.applyNativeAssets(presentation)
    assert(type(presentation)=='table','native artwork presentation required')
    for id,entry in pairs(presentation) do
        if type(entry)=='table' and entry.nativeArt==nil and nativeArtRegistry[id]~=nil then
            entry.nativeArt=nativeArtRegistry[id]
        end
    end
    return presentation
end
-- Install presentation-only art metadata atomically after real native binding.
function M.bindNativeAssets(presentation, assets)
    assert(type(presentation)=='table','native artwork registry required')
    if assets==nil then M.clearNativeAssets(presentation);return end
    assert(type(assets)=='table','native artwork registry required')
    for id,metadata in pairs(assets) do
        assert(validNativeAsset(presentation,id,metadata),'invalid native artwork identity')
    end
    nativeArtRegistry={}
    for id,metadata in pairs(assets) do
        nativeArtRegistry[id]=metadata
        if type(presentation[id])=='table' then presentation[id].nativeArt=metadata end
    end
end
-- Like a card-atlas region, artwork belongs to the stable card ID. A type
-- glyph remains an explicit placeholder until a production asset is bound.
function M.art(definition)
    local entry = (Theme.icon.cardPortraits or {})[definition.id]
    local image = entry and (type(entry) == 'table' and entry.id or entry)
        or Theme.icon.cardArt[definition.type] or Theme.icon.cardArt.status
    assert(type(image) == 'number' and image > 0 and image % 1 == 0, 'card artwork must be a native image ID')
    return image, entry and (type(entry) == 'table' and entry.status or 'native-card-asset') or 'placeholder-type-icon',
        type(entry) == 'table' and entry.size or nil
end
-- Native portraits opt in with their source dimensions. Type/legacy icons stay
-- square; a native ID alone is not evidence of a full-card illustration.
local function validatePortraitSource(source)
    assert(type(source)=='table' and #source==2 and type(source[1])=='number' and type(source[2])=='number'
        and source[1]>0 and source[2]>0 and source[1]<math.huge and source[2]<math.huge,
        'card portrait source size must contain two positive finite dimensions')
end
local function portraitSize(source,status,reference)
    local card=Theme.layout.card
    local width,height=math.min(card.artIcon,card.art),math.min(card.artIcon,card.art)
    if source then
        validatePortraitSource(source)
        if not tostring(status):find('^placeholder') then
            local viewport=reference and reference.portrait.viewport
            local scale=math.min((viewport and viewport[1]or card.size[1]-Theme.space.border*2)/source[1],(viewport and viewport[2]or card.art)/source[2])
            width,height=source[1]*scale,source[2]*scale
        end
    end
    return width,height
end
local function referencePortraitTransform(reference,rise)
    local height=reference.portrait.viewport[2]
    local scale=1-rise/height
    local top=reference.portrait.position[2]+height/2
    return scale,top*(1-scale)
end
local function placePortrait(control,definition,face,reference)
    if face then face=CardRoots.cacheKey(face) end
    local content=Theme.layout.card.v25Content
    if reference or content and face and not bodyFrames[face] then
        local position=reference and reference.portrait.position or content.icons[definition.type] or content.icons.attack
        local y=position[2]
        if reference then
            local scale,offset=referencePortraitTransform(reference,bodyFrames[face] or 0)
            y=y*scale+offset
        end
        return control:SetAnchoredPosition(position[1],y)~=false
    end
    return true
end
function M.writeArt(control,definition,picture,face,owns)
    local image,status,source=M.art(definition)
    local reference=face and CardSkin.referenceGeometry(face)
    local width,height=portraitSize(source,status,reference)
    local pictured=picture(control,image)~=false
    if owns and not owns() then return false end
    local sized=control:SetSizeDelta(width,height)~=false
    if owns and not owns() then return false end
    local placed=placePortrait(control,definition,face,reference)
    return pictured and sized and placed
end
-- Candidate-only binding into controls already owned by the real card face.
-- Weak keys do not keep recycled native controls alive. Failed versions wait
-- for explicit clear/rebind rather than retrying thousands of writes per frame.
local appliedArt = setmetatable({}, {__mode='k'})
local function nativePool(box)
    local ok,pool=pcall(box.GetChild,box,'artSamples')
    return ok and pool or nil
end
local function hideNative(control)
    if not control or control.alive==false then return true end
    local ok,result=pcall(control.SetVisible,control,false)
    return ok and result~=false
end
local function invalidateStatic(box,pool,controls)
    local retained,seen={},{}
    local previous=appliedArt[pool]
    for _,list in ipairs({previous and previous.controls or {},controls})do
        for _,control in ipairs(list)do
            if not seen[control]then retained[#retained+1]=control;seen[control]=true end
        end
    end
    -- Keep cleanup ownership, but no successful geometry cache. A nested newer
    -- render during reconciliation can replace this tombstone without clobbering.
    appliedArt[pool]={controls=retained}
    NativeArtRuntime.invalidatePublication(box,pool)
end
local function clearAppliedArt(box,pool,intent,current)
    if not intent then hideNative(pool)end
    if current and not current() then return false end
    local previous=appliedArt[pool]
    if previous then
        local clean=true
        for _,control in ipairs(previous.controls)do
            if not hideNative(control)then clean=false end
            if current and not current() then return false end
            if intent and not NativeArtRuntime.owns(intent)then
                invalidateStatic(box,pool,previous.controls);return false
            end
        end
        if not clean then invalidateStatic(box,pool,previous.controls);return false end
    end
    appliedArt[pool]=nil
    return true
end
function M.clearNativeArt(box,fallback,current)
    if current and not current() then return nil,false end
    local pool=box.alive~=false and nativePool(box) or nil
    if current and not current() then return nil,false end
    local intent=NativeArtRuntime.release(box,fallback,pool)
    if current and not current() then return intent,false end
    if box.alive==false or intent and not NativeArtRuntime.owns(intent) then return intent,false end
    if pool and not clearAppliedArt(box,pool,intent,current) then return intent,false end
    return intent,true
end
function M.clearFocusedFace(box)
    local intent,cleared=M.clearNativeArt(box)
    return intent,CardRoots.releaseFocus(box) and cleared
end
local function nativeSlot(pool,index)
    local group=assert(pool:GetChild(string.format('group%03d',math.floor((index-1)/60))),'missing native art group')
    return assert(group:GetChild(string.format('shape%04d',index-1)),'missing native art slot')
end
local function basicImage(image)
    return type(image)=='number' and image%1==0 and image>=100001 and image<=100006
end
local function writeImageType(control,kind,platform)
    local imageType=assert(platform.imageTypes and platform.imageTypes[kind],'missing native image type enum')
    control.imageType=imageType
    assert(control.imageType==imageType,'native image type rejected')
end
local function writeNativeSlot(control,slot,platform)
    if platform.compactRectangles then
        if slot.image~=100001 then writeImageType(control,'stretch',platform)end
        control:SetSizeDelta(slot.size[1],slot.size[2]);control:SetAnchoredPosition(slot.position[1],slot.position[2])
        control.imageColor=platform.color(slot.colour[1],slot.colour[2],slot.colour[3],slot.colour[4])
        control:SetVisible(true);return
    end
    control:SetImage(platform.imageSource,slot.image)
    -- SDK exposes imageType only for selectable gallery assets, never its six
    -- basic shapes. Their native geometry already scales with SetSizeDelta.
    if not basicImage(slot.image)then writeImageType(control,slot.imageType,platform)end
    control:SetAnchorMin(slot.anchorMin[1],slot.anchorMin[2])
    control:SetAnchorMax(slot.anchorMax[1],slot.anchorMax[2])
    control:SetPivot(slot.pivot[1],slot.pivot[2])
    control:SetSizeDelta(slot.size[1],slot.size[2])
    control:SetLocalScale(slot.scale[1],slot.scale[2],1)
    assert(control:SetLocalRotation(slot.rotation[1],slot.rotation[2],slot.rotation[3])~=false,'native XYZ rotation rejected')
    control:SetAnchoredPosition(slot.position[1],slot.position[2])
    control.imageColor=platform.color(slot.colour[1],slot.colour[2],slot.colour[3],slot.colour[4])
    if slot.half then
        control.enableMask=true
        local fillRight=assert(platform.imageFillRight,'missing native right-fill enum')
        assert(control:SetFillHorizontal(fillRight,.5)~=false,'native half-triangle fill rejected')
    elseif control.enableMask then
        control.enableMask=false
        if control.SetFillUnused then assert(control:SetFillUnused()~=false,'native mask reset rejected') end
    end
    control:SetVisible(true)
end
local function writeStaticNativeArt(box,pool,definition,metadata,platform,fallback)
    local intent=NativeArtRuntime.release(box,fallback,pool)
    if not NativeArtRuntime.owns(intent)then return false end
    local previous=appliedArt[pool]
    if not previous or previous.metadata~=metadata then
        local controls={}
        local ok,reason=pcall(function()
            for index=1,metadata.capacity do
                controls[index]=nativeSlot(pool,index);NativeArtRuntime.guardPublication(intent,controls[index]):SetVisible(false)
            end
            for index,slot in ipairs(metadata.slots)do
                writeNativeSlot(NativeArtRuntime.guardPublication(intent,controls[index]),slot,platform)
            end
        end)
        if not ok then
            for _,control in ipairs(controls)do
                if not NativeArtRuntime.owns(intent)then break end
                hideNative(control)
            end
        end
        if not NativeArtRuntime.owns(intent)then
            invalidateStatic(box,pool,controls)
            return false,'native static publication superseded'
        end
        previous={metadata=metadata,ok=ok,reason=reason,controls=controls}
        appliedArt[pool]=previous
        if not ok then
            print('ABYSS_NATIVE_ART rejected card_id='..tostring(definition.id)..' lua_sha256='..tostring(metadata.luaSha256)..' reason='..tostring(reason))
        end
    end
    if not previous.ok then return false,previous.reason end
    return NativeArtRuntime.publish(intent,true)
end
function M.writeNativeArt(box,definition,metadata,platform,fallback,identity)
    if box.alive==false or fallback.alive==false then NativeArtRuntime.release(box,fallback);return false end
    local pool=nativePool(box)
    if not pool or pool.alive==false then NativeArtRuntime.release(box,fallback,pool);return false end
    if not metadata or metadata.cardId~=definition.id then
        M.clearNativeArt(box,fallback);return false
    end
    if metadata.runtime==true then
        if appliedArt[pool]then
            local intent,clean=M.clearNativeArt(box,fallback)
            if not clean or not NativeArtRuntime.owns(intent)then return false end
        end
        return NativeArtRuntime.request(box,pool,metadata,platform,fallback,identity,writeNativeSlot)
    end
    return writeStaticNativeArt(box,pool,definition,metadata,platform,fallback)
end
local eligible = {damage=true, damageAll=true, block=true,fiendFire=true,feed=true,reaper=true,damageRandom=true,secondWind=true,
    whirlwind=true,reaperDamage=true}
for _,op in ipairs({'barrageDamage','bowlingBash','ftlDamage','heelHook','nextBlock','xBlock','halt',
    'fearNoEvil','wallop','flowDamage','blizzardDamage','sunderDamage','randomEngineAttack','thunderStrike',
    'finisherDamage','flechettesDamage','skewer','glassKnife','stackBlock','autoShields','escapePlan',
    'watcherFinalRagnarok','watcherFinalExpungerHits','watcherFinalLessonLearned','watcherFinalSpiritShield'}) do eligible[op]=true end
-- Conservative visible-glyph budget. Native autoSize does not guarantee that
-- a dynamically replaced long name fits its original one-line heading.
local function charUnit(ch)
    if #ch>1 then return 1 end
    if ch=='%' then return .95 end
    if ch:match('[ilI.,:;! ]') then return .35 end
    if ch:match('[MW]') then return .9 end
    return .65
end
local function units(text)
    local n=0
    for ch in text:gmatch('[%z\1-\127\194-\244][\128-\191]*') do n=n+charUnit(ch) end
    return n
end
-- Mirror native wrapping: Latin/digit runs break only at spaces, closing CJK
-- punctuation never starts a line and opening punctuation never ends one.
-- Treating every glyph as a free break point under-counted lines, so long
-- dynamic bodies (e.g. 格挡反击「（当前 N 点）」) passed fit and were clipped.
local closing={['，']=1,['。']=1,['、']=1,['；']=1,['：']=1,['）']=1,['」']=1,['！']=1,['？']=1,['》']=1,['』']=1,
    ['】']=1,['”']=1,['’']=1,['％']=1,['↑']=1,['↓']=1,
    [',']=1,['.']=1,[')']=1,[';']=1,[':']=1,['!']=1,['?']=1,['%']=1}
local opening={['（']=1,['「']=1,['《']=1,['『']=1,['【']=1,['“']=1,['‘']=1,['(']=1}
local function atoms(text)
    local out,glue={},false
    for ch in text:gmatch('[%z\1-\127\194-\244][\128-\191]*') do
        local word=#ch==1 and ch:match('[%w%+%-%%]')
        local last=out[#out]
        if ch=='\n' or ch==' ' then out[#out+1]=ch;glue=false
        elseif type(last)=='table' and (glue or closing[ch] or word and last.word) then
            last.text=last.text..ch;last.word=word;glue=opening[ch]~=nil
        else out[#out+1]={text=ch,word=word};glue=opening[ch]~=nil end
    end
    return out
end
local function appendRichChar(out,pending,glue,ch)
    local word=#ch==1 and ch:match('[%w%+%-%%]')
    if ch=='\n' or ch==' ' then
        out[#out+1]=ch
        return pending,false
    end
    local last=out[#out]
    if type(last)=='table' and (glue or closing[ch] or word and last.word) then
        last.raw=last.raw..pending..ch
        last.width=last.width+charUnit(ch)
        last.word=word
        return '',opening[ch]~=nil
    end
    out[#out+1]={raw=pending..ch,width=charUnit(ch),word=word}
    return '',opening[ch]~=nil
end
local function attachClosingTag(out,tag)
    for i=#out,1,-1 do
        if type(out[i])=='table' then out[i].raw=out[i].raw..tag;return true end
    end
    return false
end
local function richAtoms(text)
    local out,pending,glue,pos,len={},'',false,1,#text
    while pos<=len do
        if text:byte(pos)==60 then
            local stop=text:find('>',pos,true)
            if stop then
                local tag=text:sub(pos,stop)
                if not (tag:sub(1,2)=='</' and attachClosingTag(out,tag)) then pending=pending..tag end
                pos=stop+1
            else
                pending,glue=appendRichChar(out,pending,glue,'<');pos=pos+1
            end
        else
            local ch=text:match('[%z\1-\127\194-\244][\128-\191]*',pos)
            pending,glue=appendRichChar(out,pending,glue,ch);pos=pos+#ch
        end
    end
    if pending~='' and not attachClosingTag(out,pending) then out[#out+1]={raw=pending,width=0} end
    return out
end
local function updateColor(openTag,chunk)
    for tag in chunk:gmatch('<[^>]+>') do
        if tag=='</color>' then openTag=nil
        elseif tag:find('^<color=') then openTag=tag end
    end
    return openTag
end
local function appendBreak(out,openTag)
    out[#out+1]=openTag and ('</color>\n'..openTag) or '\n'
end
local function wrapBodyText(text,width,font)
    local pieces=richAtoms(text)
    local out,used,openTag,space={},0,nil,false
    for _,atom in ipairs(pieces) do
        if atom=='\n' then
            appendBreak(out,openTag);used,space=0,false
        elseif atom==' ' then
            if used>0 then space=true end
        else
            local advance=atom.width*font
            local gap=space and .35*font or 0
            if used>0 and used+gap+advance>width then
                appendBreak(out,openTag);used,space=0,false
            elseif space then
                out[#out+1]=' ';used,space=used+gap,false
            end
            out[#out+1]=atom.raw
            openTag=updateColor(openTag,atom.raw)
            while advance>width do advance=advance-width end
            used=used+advance
        end
    end
    return table.concat(out)
end
M.wrapBody=wrapBodyText
local function lines(pieces,width,font)
    local count,used=1,0
    for _,atom in ipairs(pieces) do
        if atom=='\n' then count=count+1;used=0
        elseif atom==' ' then used=used+.35*font
        else
            local advance=atom.width*font
            if used>0 and used+advance>width then count=count+1;used=0 end
            while advance>width do count=count+1;advance=advance-width end
            used=used+advance
        end
    end
    return count
end
function M.fit(text,maximum,width,height,lineScale,advance)
    local pieces=atoms(text:gsub('<[^>]+>',''))
    for _,atom in ipairs(pieces) do if type(atom)=='table' then atom.width=units(atom.text) end end
    for font=maximum,Theme.font.minimum,-1 do
        local measured=lines(pieces,width/(advance or 1),font)*font*(lineScale or 1.3)
        if measured<=height then return font,true,measured end
    end
    return Theme.font.minimum,false
end
-- A browser can fit the same starter card or live description in many cells.
-- Cache exact inputs with a fixed budget and let uncommon text fit normally.
function M.newTextFitter()
    local cache,count={},0
    return function(text,maximum,width,height,lineScale,advance)
        local previous=cache[text]
        local minimum=Theme.font.minimum
        if previous and previous.maximum==maximum and previous.width==width and previous.height==height
            and previous.minimum==minimum and previous.lineScale==lineScale and previous.advance==advance then
            return previous.font,previous.fits
        end
        local font,fits=M.fit(text,maximum,width,height,lineScale,advance)
        if #text>1024 then return font,fits end
        if not previous then
            if count==128 then cache,count={},0 end
            count=count+1
        end
        cache[text]={maximum=maximum,width=width,height=height,minimum=minimum,lineScale=lineScale,advance=advance,font=font,fits=fits}
        return font,fits
    end
end
local function titleMetrics()
    local card=Theme.layout.card
    local reference=Theme.presentationProfile=='official-assets-first'and Theme.officialAssets.stsCardReference and Theme.officialAssets.stsCardReference.geometry
    local width=reference and reference.title.size[1]or card.title.width
    local titleHeight=reference and reference.title.size[2]or card.nameBand
    local maximum=Theme.font.cardName
    if reference then maximum=math.max(14,Theme.font.minimum,Theme.officialAssets.stsCardReference.typography.title)end
    return width,titleHeight,maximum
end
function M.title(name,upgraded,upgrades,fitText)
    local fit=fitText or M.fit
    local suffix=upgraded and ('＋'..(upgrades and integer(upgrades) or '')) or ''
    local width,titleHeight,maximum=titleMetrics()
    local text=name..suffix
    local font,fits=fit(text,maximum,width,titleHeight,1.65)
    -- Prefer a readable two-line full name to shrinking a complete English
    -- title into one line. The canonical presentation name is never changed.
    if units(text)*maximum>width then
        local best,score
        for pos in name:gmatch('() ') do
            local a,b=name:sub(1,pos-1),name:sub(pos+1)..suffix
            local size=math.max(units(a),units(b))
            if not score or size<score then best=a..'\n'..b;score=size end
        end
        if best then
            local candidate,ok=fit(best,maximum,width,titleHeight,1.65)
            if ok then text,font,fits=best,candidate,true end
        end
    end
    -- Keep the approved one-line title band. Only an upgrade suffix that makes
    -- a complete readable name overflow moves to the existing type text slot.
    if not fits and upgraded then
        local plainFont,plainFits=fit(name,maximum,width,titleHeight,1.65)
        if plainFits then return name,plainFont,true,suffix end
    end
    return text,font,fits,''
end
local function controlCurrent(owns,control)
    return not owns or owns() and control.alive~=false
end
function M.writeTitle(control,name,upgraded,upgrades,typeControl,typeText,fitText,owns)
    local text,font,fits,marker=M.title(name,upgraded,upgrades,fitText)
    -- Fit plain glyphs first; native inline colour belongs only to the upgrade
    -- marker, even when the readable full name moves that marker to the type.
    if upgraded then
        local suffix='＋'..(upgrades and integer(upgrades) or '')
        local c=Theme.cardSkin.text.upgrade
        local ink=string.format('<color=#%02X%02X%02X>',c.r,c.g,c.b)..suffix..'</color>'
        if marker~='' then marker=ink else text=text:sub(1,#text-#suffix)..ink end
    end
    if not controlCurrent(owns,control) then return false end
    control.adaptiveFontSize=false
    if not controlCurrent(owns,control) then return false end
    control.text=text
    if not controlCurrent(owns,control) then return false end
    control.fontSize=font
    if typeControl and controlCurrent(owns,typeControl) then typeControl.text=typeText..(marker~='' and ' '..marker or '') end
    return fits
end
local function bodyArtPosition(name,y,content)
    if not content then return 0,y end
    if name=='artPlate' or name=='artWell' then return 0,content.windows.attack.position[2]end
    local position=content.icons[name:match('^art_(.+)$')] or content.icons.attack
    return position[1],position[2]
end
local function bodyWrite(owns,control,method,...)
    if not controlCurrent(owns,control) then return false end
    local accepted=control[method](control,...)~=false
    return controlCurrent(owns,control),accepted
end
local function bodyArtSize(part,name,height,content,owns)
    local card=Theme.layout.card
    if name=='artPlate' or name=='artWell' then
        if content then
            local size=content.windows.attack.size
            return bodyWrite(owns,part,'SetSizeDelta',size[1],size[2])
        end
        return bodyWrite(owns,part,'SetSizeDelta',card.size[1]-Theme.space.border*2,height)
    end
    return bodyWrite(owns,part,'SetLocalScale',height/card.art,height/card.art,1)
end
local function bodyArtParts(box,height,y,content,owns)
    for _,name in ipairs({'artPlate','artWell','art','art_attack','art_skill','art_power','art_status','art_curse'})do
        local ok,part=pcall(box.GetChild,box,name)
        if ok and part and part.alive~=false then
            if not bodyWrite(owns,part,'SetAnchoredPosition',bodyArtPosition(name,y,content)) then return false end
            if not bodyArtSize(part,name,height,content,owns) then return false end
        end
    end
    return true
end
local function bodyTypeWindows(box,height,y,content,owns)
    local card=Theme.layout.card
    local reference=card.v25Content
    for _,kind in ipairs({'attack','skill','power'})do
        local part=box:GetChild('skin'):GetChild(kind)
        local base=reference and reference.windows[kind].size[2] or card.art
        local scale=content and 1 or height/base
        local position=content and content.windows[kind].position or {0,y}
        if not bodyWrite(owns,part,'SetAnchoredPosition',position[1],position[2]) then return false end
        if not bodyWrite(owns,part,'SetLocalScale',1,scale,1) then return false end
    end
    return true
end
local function bodyFrame(box,extra,owns)
    if bodyFrames[box]==extra or not extra and bodyFrames[box]==nil then return end
    if not owns then bodyFrames[box]=extra end
    local card,S=Theme.layout.card,Theme.space
    local content
    if not extra then content=card.v25Content end
    local height=extra and card.longTextArt-extra or card.art
    local y=card.size[2]/2-card.nameBand-height/2-S.border
    if not bodyArtParts(box,height,y,content,owns) then return end
    if not bodyTypeWindows(box,height,y,content,owns) then return end
    local typeY=card.size[2]/2-card.nameBand-height-card.typeLine/2-S.border
    if content then typeY=content.typePosition[2]end
    for _,name in ipairs({'type','typeEdge','typeTag','tagEdge','tagBody'})do
        if not bodyWrite(owns,box:GetChild(name),'SetAnchoredPosition',0,typeY) then return end
    end
    if owns then bodyFrames[box]=extra end
end
-- Body budget keeps the reviewed 1.3x line step; wrapping itself now follows
-- native kinsoku/Latin-run breaks (see lines above).
local reading=Theme.layout.card.reading
function M.fitBody(text,box,fitText)
    local fit=fitText or M.fit
    return fit(text,Theme.font.card,box[1],box[2],reading.lineScale,1)
end
local function bodyLayout(text,reference,fitText)
    local card=Theme.layout.card
    local box=reference and reference.body.size or card.textBox
    local font,fits=M.fitBody(text,box,fitText)
    if fits then return box,font,true end
    if reference then
        -- Give a long description extra lines inside the same card.
        for _,height in ipairs(reading.referenceHeights) do
            box={reading.referenceWidth,height}
            font,fits=M.fitBody(text,box,fitText)
            if fits then return box,font,true,height-reference.body.size[2] end
        end
    else
        box=card.longTextBox
        font,fits=M.fitBody(text,box,fitText)
        if fits then return box,font,true,0 end
        box={box[1],box[2]+reading.legacyExtraHeight}
        font,fits=M.fitBody(text,box,fitText)
        if fits then return box,font,true,reading.legacyExtraHeight end
    end
    return box,font,false,reference and box[2]-reference.body.size[2] or reading.legacyExtraHeight
end
local function placeReferencePart(part,x,y,scaleX,scaleY,owns)
    return bodyWrite(owns,part,'SetAnchoredPosition',x,y)
        and bodyWrite(owns,part,'SetLocalScale',scaleX,scaleY,1)
end
local function referenceBodyArt(box,reference,scale,y,owns)
    local px,py=table.unpack(reference.portrait.position)
    for _,name in ipairs({'art','art_attack','art_skill','art_power','art_status','art_curse'})do
        local ok,part=pcall(box.GetChild,box,name)
        if ok and part then
            local fit=math.min(1,reference.portrait.viewport[2]*scale/reference.portrait.size[2])
            if not placeReferencePart(part,px,py*scale+y,fit,fit,owns) then return false end
        end
    end
    local samples=nativePool(box)
    if samples then
        local width,height=table.unpack(reference.portrait.viewport)
        local fit=math.min(width/samples.sizeDeltaX,height*scale/samples.sizeDeltaY)
        return placeReferencePart(samples,px,py*scale+y,fit,fit,owns)
    end
    return true
end
local function referenceBodyFrame(box,reference,rise,parts,owns)
    local key=CardRoots.cacheKey(box)
    if not resetFrames[key] and (bodyFrames[key] or 0)==rise then return end
    local scale,y=referencePortraitTransform(reference,rise)
    local chrome=CardRoots.get(box,'stsReferenceChrome')
    local back=parts and parts.AbyssDeckBrowserBack or CardRoots.get(box,'stsReferenceBack')
    local portraits=back:GetChild('portraits')
    for _,part in ipairs({portraits,(chrome:GetChild('frame'))})do
        if not placeReferencePart(part,0,y,1,scale,owns) then return end
    end
    local x,base=table.unpack(reference.type.position)
    if not bodyWrite(owns,CardSkin.referencePlaque(box,chrome,reference),'SetAnchoredPosition',x,base+rise) then return end
    if not bodyWrite(owns,box:GetChild('type'),'SetAnchoredPosition',x,base+rise) then return end
    if referenceBodyArt(box,reference,scale,y,owns) then bodyFrames[key]=rise;resetFrames[key]=nil end
end
local function bodyPosition(box,reference,compact)
    if reference then
        return {reference.body.position[1],reference.body.position[2]+(compact or 0)/2}
    end
    local card=Theme.layout.card
    local position=not compact and card.v25Content and card.v25Content.bodyPosition
    if position then return position end
    return {0,-card.size[2]/2+box[2]/2+(compact and Theme.space.xs or Theme.space.border)}
end
local bodyStates=setmetatable({},{__mode='k'})
local function placeBody(control,box,reference,compact,scale,owns)
    if not control.SetSizeDelta then return true end
    local current,sized=bodyWrite(owns,control,'SetSizeDelta',box[1]*scale,box[2]*scale)
    if not current then return false end
    local position=bodyPosition(box,reference,compact)
    local placed
    current,placed=bodyWrite(owns,control,'SetAnchoredPosition',position[1],position[2])
    if not current then return false end
    local old=bodyStates[control]
    if control.SetLocalScale and (scale~=1 or old and old.scale~=1) then
        local scaled
        current,scaled=bodyWrite(owns,control,'SetLocalScale',1/scale,1/scale,1)
        placed=current and scaled and placed
    end
    return sized and placed
end
local function focusedFit(text,box,fitText)
    local scale=reading.focusScale
    local fit=fitText or M.fit
    return fit(text,math.floor(Theme.font.card*scale),box[1]*scale,box[2]*scale,reading.lineScale,1)
end
local function publishBodyText(control,text,font,fits,width,scale,owns)
    control.adaptiveFontSize=false
    if not controlCurrent(owns,control) then return false end
    control.text=fits and wrapBodyText(text,width,font) or '查看卡牌'
    if not controlCurrent(owns,control) then return false end
    control.fontSize=font
    if not controlCurrent(owns,control) then return false end
    bodyStates[control]={over=not fits,scale=scale}
    return true
end
local function publishBody(control,text,face,fitText,referenceParts,focus,owns)
    local reference=face and CardSkin.referenceGeometry(face)
    local box,font,fits,compact=bodyLayout(text,reference,fitText)
    local scale=1
    if not fits and focus then
        font,fits=focusedFit(text,box,fitText)
        if not fits then return false,false end
        scale=reading.focusScale
    end
    if not controlCurrent(owns,control) then return false,false end
    local placed=placeBody(control,box,reference,compact,scale,owns)
    if not controlCurrent(owns,control) then return false,false end
    if reference then referenceBodyFrame(face,reference,compact or 0,referenceParts,owns)
    elseif face then bodyFrame(face,compact or false,owns)end
    if not controlCurrent(owns,control) then return false,false end
    if not publishBodyText(control,text,font,fits,box[1]*scale,scale,owns) then return false,false end
    return fits,placed
end
function M.writeBody(control,text,face,fitText,referenceParts,owns)
    return publishBody(control,text,face,fitText,referenceParts,false,owns)
end
function M.writeFocusedBody(control,text,face,fitText)
    local ready,created=CardRoots.prepareFocus(face)
    if not ready then return false,false end
    local fits,placed=publishBody(control,text,face,fitText,nil,true)
    if created and not (fits and placed) then CardRoots.releaseFocus(face)end
    return fits,placed
end
function M.bodyOverflows(control)
    local state=bodyStates[control]
    return state and state.over==true
end
local valueStyles = {
    up = { arrow = '↑', colourKey = 'cardValueIncrease' },
    down = { arrow = '↓', colourKey = 'cardValueDecrease' },
    same = { arrow = '', colourKey = 'text' },
}
local function exactValue(effect, entry)
    return eligible[effect.op] and entry and entry.op == effect.op
        and type(effect.value) == 'number' and type(entry.low) == 'number' and entry.low == entry.high
end
local function valueDirection(base, current)
    if current > base then return 'up' end
    if current < base then return 'down' end
    return 'same'
end
function M.values(definition, preview)
    local result = {}
    for index, effect in ipairs(definition.effects) do
        local entry = preview[index]
        if exactValue(effect, entry) then
            local direction = valueDirection(effect.value, entry.low)
            local style = valueStyles[direction]
            result[index] = {effectIndex=index, op=effect.op, base=effect.value, current=entry.low,
                direction=direction, text=integer(entry.low) .. style.arrow, colourKey=style.colourKey}
        end
    end
    return result
end
-- Encodes only the numeric dynamic variable, never the surrounding sentence.
-- Native colour parsing verified by the independent 1849 probe (see evidence).
function M.format(template, definition, preview, palette)
    template=template:gsub('{expungerHits}',function()return integer(definition.expungerHits or 0)end)
    local values = M.values(definition, preview)
    template=template:gsub('{effects%.(%d+)%.then%.(%d+)%.value}',function(rawParent,rawChild)
        local parent,child=tonumber(rawParent)+1,tonumber(rawChild)
        local effect=assert(definition.effects[parent],'missing conditional definition')
        assert(effect.op=='conditional' and effect['then'],'invalid conditional token')
        local branch=preview[parent] and preview[parent]['then'] or {}
        return M.format('{effects.'..child..'.value}',{effects=effect['then']},branch,palette)
    end)
    -- These attacks keep damage separate from their fixed gold/growth value.
    -- Reuse the existing damage formatter, including its colour/arrow rules.
    template=template:gsub('{effects%.(%d+)%.damage}',function(rawIndex)
        local index=tonumber(rawIndex)+1
        local effect=assert(definition.effects[index],'missing colorless damage definition')
        assert(effect.op=='colorless'and (effect.kind=='ritual'or effect.kind=='greed'),'invalid colorless damage token')
        local entry=preview[index]
        return M.format('{effects.0.value}',{effects={{op='damage',value=effect.damage or effect.value}}},entry and {entry}or {},palette)
    end)
    return (template:gsub('{effects%.(%d+)%.value}', function(rawIndex)
        local index = tonumber(rawIndex) + 1
        local token, entry = values[index], preview[index]
        if token and token.direction ~= 'same' then
            local colour = assert(palette[token.colourKey])
            local hex = string.format('#%02X%02X%02X', colour.r, colour.g, colour.b)
            return '<color=' .. hex .. '>' .. token.text .. '</color>'
        end
        if entry then
            assert(entry.low == entry.high, 'card damage display must be exact')
            return integer(entry.low)
        end
        return integer(definition.effects[index].value)
    end))
end
function M.permanentText(display,definition,instance)
    if definition.originalV4 then return require('abyss_original_v4_display').faceText(definition,instance.upgraded,nil,
        {gold=Theme.color.goldBright,dim=Theme.color.textMuted})end
    local text=instance.upgraded and display.upgradeText or display.text
    if definition.id=='mind_blast' then return text or '' end
    local live=instance.upgraded and display.upgradeCombatText or not instance.upgraded and display.combatText
    return live and M.format(live,definition,{},Theme.color) or text or ''
end
local function originalReference(definition,upgraded,kind)
    local raw=definition.originalV4
    local version=raw[upgraded and 'upgrade' or 'base']
    local value,count=0,0
    for _,e in ipairs(version.effects)do
        if e.op=='when' or e.op=='damage_spent' then return end
        if e.op==kind then
            if kind=='damage' and e.target=='all' then return end
            value=value+e.n*(e.hits or 1);count=count+1
        end
    end
    return count>0 and value or nil
end
local function originalLive(value,reference)
    local direction=reference and valueDirection(reference,value) or 'same'
    local style=valueStyles[direction]
    if direction=='same' then return integer(value)end
    local c=Theme.color[style.colourKey]
    return '<color='..string.format('#%02X%02X%02X',c.r,c.g,c.b)..'>'..integer(value)..style.arrow..'</color>'
end
local function originalCombatText(definition,instance,preview,battle,target)
        local context
        if battle and battle.originalV4 and battle.originalV4.role=='RD' then
            context={snapshot=require('abyss_original_v4').snapshot(battle,battle.enemies[target])}
        end
        local text=require('abyss_original_v4_display').faceText(definition,instance.upgraded,context,
            {gold=Theme.color.goldBright,dim=Theme.color.textMuted})
        local damage,block=0,0
        for _,entry in ipairs(preview)do
            if entry.op=='block' then block=block+entry.low else damage=damage+(entry.actual or 0)end
        end
        local parts={}
        if damage>0 then parts[#parts+1]='扣血'..originalLive(damage,originalReference(definition,instance.upgraded,'damage'))end
        if block>0 then parts[#parts+1]='格挡'..originalLive(block,originalReference(definition,instance.upgraded,'block'))end
        if #parts>0 then text=text..table.concat(parts,'/')..'。'end
        return text
end
function M.combatText(display,definition,instance,preview,battle,target)
    if definition.originalV4 then return originalCombatText(definition,instance,preview,battle,target)end
    local text=instance.upgraded and display.upgradeText or display.text
    local live=instance.upgraded and display.upgradeCombatText or not instance.upgraded and display.combatText
    if live then text=M.format(live,definition,preview,Theme.color)end
    for _,entry in pairs(preview)do
        if entry.op=='damageEqualToBlock'then text=text..'（当前 '..integer(entry.low)..' 点）'end
    end
    return text
end
return M
