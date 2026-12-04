-- Native selection presentation. All numbers and deck entries come from loadouts.
local Theme=require('abyss_theme')
local Select=require('abyss_character_select')
local Acts=require('abyss_acts')
local number=require('abyss_numbers').integer
local Motion=require('abyss_character_entrance')
local M={}
local originalStories=setmetatable({}, {__mode='k'})
local originalRelicColors=setmetatable({}, {__mode='k'})
local defectRelicPalette={{56,182,255},{124,224,255},{29,111,165},{182,244,255},{42,143,214},{229,251,255}}
local function visible(control,value)
    if control and control.visible~=value then control:SetVisible(value)end
end
local function text(control,value)
    if control.text~=value then control.text=value end
end
local function image(control,platform,entry)
    if control and entry and platform.imageSource and control.imageId~=entry.id then
        control:SetImage(platform.imageSource,entry.id)
    end
end
-- The legacy layout lists cards in type order.
local typeOrder={attack=1,skill=2,power=3,status=4,curse=5}
local function sortedDeck(info)
    local cards={}
    for i,card in ipairs(info.deck)do cards[i]=card end
    table.sort(cards,function(a,b)
        local x,y=typeOrder[a.type] or 9,typeOrder[b.type] or 9
        if x~=y then return x<y end
        if a.count~=b.count then return a.count>b.count end
        return a.id<b.id
    end)
    return cards
end
-- The legacy selection summary shares no card faces with the deck browser.
local function renderStarterDeck(details,info)
    local parts={}
    for _,card in ipairs(sortedDeck(info))do parts[#parts+1]=card.name..'×'..number(card.count)end
    text(details:GetChild('deckTitle'),'初始牌组 · '..number(info.deckSize)..' 张')
    text(details:GetChild('deckSummary'),table.concat(parts,'  '))
end
local function selected(box,value)
    visible(box:GetChild('selected'),value)
end
local function paintBust(box,entry,platform)
    if not entry or not platform.imageSource then return end
    local hit=box:GetChild('hit')
    for _,state in ipairs({'normal','hover','pressed','disabled'}) do
        local face=hit:GetChild(state)
        local bust=face and face:GetChild('bust')
        image(bust,platform,entry)
    end
end
local function largeSlot(character,element)
    local slots=Theme.icon.heroSlots
    if character=='traveler' then return slots.large.traveler[element or 'ironclad'], slots.bust.traveler[element or 'ironclad'] end
    return slots.large[character], slots.bust[character]
end
local function hasNativeSelection(portraits,id)
    if not id or not portraits then return false end
    if portraits.hasSelection then return portraits:hasSelection(id)==true end
    return id=='ironclad'
end
local function nativeSelectionReady(portraits,info)
    if not info or not portraits or not portraits.status or not hasNativeSelection(portraits,info.id) then return false end
    local selection=portraits:status().selection
    return selection~=nil and (selection.id==nil and info.id=='ironclad' or selection.id==info.id)
        and (selection.shown==true or selection.phase=='ready')
end
local function showTravelerPortrait(portraits,key,native,owner)
    for _,element in ipairs(Select.elements)do
        local name='traveler_'..element
        local handled=native and hasNativeSelection(owner,element)
            and (native.id==nil and element=='ironclad' or native.id==element)
        visible(portraits:GetChild(name),key==name and not handled)
    end
end
local function paintPortraits(details,state,platform,originalSts)
    local large=largeSlot(state.character,state.element)
    local portraits=details:GetChild('portraits')
    local key=state.character=='traveler' and ('traveler_'..(state.element or 'ironclad')) or state.character
    local native=platform.portraits and platform.portraits.status and platform.portraits:status().selection
    if originalSts then visible(portraits,false)end
    for _,id in ipairs(Select.characters)do
        if id=='traveler' then
            showTravelerPortrait(portraits,key,native,platform.portraits)
        else visible(portraits:GetChild(id),id==key) end
    end
    local portrait=portraits:GetChild(key)
    if portrait and portrait.visible and not originalSts then image(portrait,platform,large)end
    return large,native,not originalSts and portrait or nil
end
local function paintPortraitNote(details,info,large,native)
    local note=info.name
    if (not large or large.status=='placeholder') and not native then note=note..' · 肖像待补' end
    if large and large.playable==false then note=note..' · 非本次正式角色' end
    text(details:GetChild('portraitNote'),note)
end
local function paintCharacterButtons(panel,state,platform,originalSts,open,selection)
    for i,id in ipairs(Select.characters)do
        local box=panel:GetChild(i==5 and 'traveler' or 'character'..i)
        local allowed=(originalSts or open>1 or id=='traveler') and state:allowsCharacter(id)
        visible(box,allowed)
        selected(box,selection==id)
        local _,bust=largeSlot(id,id=='traveler' and (state.element or 'ironclad') or nil)
        if allowed and (not originalSts or id~='traveler') then paintBust(box,bust,platform)end
    end
end
local function paintThemesAndElements(panel,state,platform,elementsOpen,dualRoster)
    local traveler=state.character=='traveler'
    -- Theme layers are prebuilt per character/element; only visibility changes.
    local theme=traveler and state.element or state.character
    local group=panel:GetChild('themes')
    for _,id in ipairs(Select.characters)do if id~='traveler' then visible(group:GetChild(id),id==theme)end end
    for _,id in ipairs(Select.elements)do visible(group:GetChild(id),id==theme)end
    local elements=panel:GetChild('elements')
    if dualRoster then
        visible(elements,true)
        for i,id in ipairs(Select.elements)do
            local box=elements:GetChild('element'..i)
            visible(box,id=='defect' and state:allowsElement(id))
            selected(box,false)
        end
        return
    end
    visible(elements,traveler and elementsOpen>1)
    for i,id in ipairs(Select.elements)do
        local box=elements:GetChild('element'..i)
        local allowed=state:allowsElement(id)
        visible(box,allowed)
        selected(box,state.element==id)
        if allowed and elements.visible then paintBust(box,Theme.icon.heroSlots.bust.traveler[id],platform)end
    end
end
local function paintRelics(details,relicList)
    local relics,texts={},{}
    for _,r in ipairs(relicList)do relics[#relics+1]=r.name;if r.text and r.text~='' then texts[#texts+1]=r.text end end
    text(details:GetChild('relic'),#relics>0 and table.concat(relics,'、') or '无')
    text(details:GetChild('relicText'),table.concat(texts,' '))
end
local nilColor={}
local function toColor(value,colorFn)
    if type(value)=='table' and value.r then
        return colorFn(value.r,value.g,value.b,value.a or 255)
    end
    if type(value)~='string' then return nil end
    local r,g,b=value:match('^#?(%x%x)(%x%x)(%x%x)$')
    if not r then return nil end
    return colorFn(tonumber(r,16),tonumber(g,16),tonumber(b,16),255)
end
local function paintRelicIcon(relicIcon,id,colorFn)
    local children=relicIcon:GetChildren()
    local shapes=Theme.lowCostArt and Theme.lowCostArt.relic and Theme.lowCostArt.relic.assets
        and Theme.lowCostArt.relic.assets.burning_blood and Theme.lowCostArt.relic.assets.burning_blood.shapes
    for i,facet in ipairs(children)do
        if originalRelicColors[facet]==nil then
            if facet.imageColor~=nil then
                originalRelicColors[facet]=facet.imageColor
            else
                local shape=shapes and shapes[i]
                originalRelicColors[facet]=shape and toColor(shape.colour,colorFn) or nilColor
            end
        end
        if id=='defect' then
            local rgb=defectRelicPalette[((i-1)%#defectRelicPalette)+1]
            facet.imageColor=colorFn(rgb[1],rgb[2],rgb[3],255)
        else
            local saved=originalRelicColors[facet]
            facet.imageColor=saved~=nilColor and saved or nil
        end
    end
end
local function paintStartingHp(details,info,nativeV25,ascension)
    local hp,maxHp=Acts.startingHp(info.maxHp,info.id,ascension)
    text(details:GetChild('stats'),(nativeV25 and '生命：' or '生命  ')..number(hp)..(nativeV25 and '/' or ' / ')..number(maxHp))
end
local function paintInfo(details,info,nativeV25,platform)
    text(details:GetChild('name'),info.name)
    text(details:GetChild('gold'),(nativeV25 and '金币：' or '金币  ')..number(info.gold))
    paintRelics(details,info.relics)
    if not nativeV25 and details:GetChild('deckSummary') then renderStarterDeck(details,info) end
    local story=details:GetChild('v25Story')
    if story then
        if originalStories[story]==nil then originalStories[story]=story.text or '' end
        text(story,info.bio or originalStories[story])
        visible(story,info.bio~=nil or info.id=='ironclad')
    end
    local relicIcon=details:GetChild('v25RelicIcon')
    local showRelic=info.id=='ironclad' or info.id=='defect'
    visible(relicIcon,showRelic)
    if relicIcon and showRelic and platform and platform.color then
        paintRelicIcon(relicIcon,info.id,platform.color)
    end
end
local function paintFigure(details,state,platform,originalSts,info)
    local large,native,portrait=paintPortraits(details,state,platform,originalSts)
    paintPortraitNote(details,info,large,native)
    return portrait
end
local function countAllowed(ids,allows)
    local count=0
    for _,id in ipairs(ids)do if allows(id)then count=count+1 end end
    return count
end
local function officialPanel(panel)
    return Theme.presentationProfile=='official-assets-first'
        and (panel:GetChild('stsCharacter')~=nil or panel:GetChild('v25Roster')~=nil)
end
local function isDualRoster(roster,state,open,elementsOpen)
    return roster~=nil and open==1 and elementsOpen==2
        and state:allowsElement('ironclad') and state:allowsElement('defect')
end
local function paintRoster(roster,open,dualRoster,info)
    if not roster then return end
    visible(roster,open==1)
    local slot1=roster:GetChild('selected')
    if slot1 then visible(slot1:GetChild('selection'),info~=nil and (not dualRoster or info.id=='ironclad')) end
    local slot2=roster:GetChild('locked1')
    if slot2 then
        visible(slot2:GetChild('lock'),not dualRoster)
        visible(slot2:GetChild('defectEmblem'),dualRoster)
        visible(slot2:GetChild('selection'),dualRoster and info~=nil and info.id=='defect')
    end
end
local function setHitEnabled(box,enabled)
    local hit=box and box:GetChild('hit')
    if not hit then return end
    if hit.interactable~=enabled then hit.interactable=enabled end
    if hit.raycastTarget~=enabled then hit.raycastTarget=enabled end
end
local function paintRunControls(panel,state,info)
    local showRunControls=info~=nil and state.profile~='competition-two-act'
    local asc=panel:GetChild('ascensionControl')
    if asc then
        local showAsc=showRunControls and (info.id=='ironclad' or info.id=='defect')
        visible(asc,showAsc)
        if showAsc then
            local unlocked=state.unlockedAscension and state:unlockedAscension(info.id) or 0
            local level=state.ascension or 0
            text(asc:GetChild('ascensionLabel'),unlocked>0 and ('进阶 '..number(level)..' / '..number(unlocked)) or '进阶 0（未解锁）')
            setHitEnabled(asc:GetChild('ascensionPrev'),level>0)
            setHitEnabled(asc:GetChild('ascensionNext'),level<unlocked)
        end
    end
    local seed=panel:GetChild('seedControl')
    if seed then
        visible(seed,showRunControls)
        if showRunControls then
            local code=state.playerSeed
            text(seed:GetChild('seedLabel'),code and ('种子：'..code) or '种子：随机')
            local clear=seed:GetChild('seedClear')
            visible(clear,code~=nil)
            setHitEnabled(clear,code~=nil)
        end
    end
end
function M.prepare(panel,state,platform)
    local roster=panel:GetChild('v25Roster')
    local open=countAllowed(Select.characters,function(id)return state:allowsCharacter(id)end)
    local elementsOpen=countAllowed(Select.elements,function(id)return state:allowsElement(id)end)
    local dualRoster=isDualRoster(roster,state,open,elementsOpen)
    paintRoster(roster,open,dualRoster,nil)
    paintCharacterButtons(panel,state,platform,panel:GetChild('stsCharacter')~=nil,open,nil)
    paintThemesAndElements(panel,state,platform,elementsOpen,dualRoster)
    paintRunControls(panel,state,nil)
end
function M.motion(panel,platform)
    local nativeV25=officialPanel(panel)
    return Motion.new(panel,platform,function(control,info,ascension,statsOnly)
        if not statsOnly then paintInfo(control,info,nativeV25,platform) end
        paintStartingHp(control,info,nativeV25,ascension)
    end)
end
local function paintPublished(panel,details,state,platform,motion,info,originalSts,nativeV25)
    local portrait
    local ascension=state.profile~='competition-two-act' and state.ascension or 0
    if info then
        if not motion then
            paintInfo(details,info,nativeV25,platform)
            paintStartingHp(details,info,nativeV25,ascension)
        end
        portrait=paintFigure(details,state,platform,originalSts,info)
    end
    if motion then
        motion:show(info,nativeSelectionReady(platform.portraits,info),portrait,ascension)
    else visible(panel:GetChild('confirm'),info~=nil) end
    local confirm=panel:GetChild('confirm'):GetChild('hit')
    local enabled=info~=nil and state:canConfirm()
    if confirm.interactable~=enabled then confirm.interactable=enabled end
    if confirm.raycastTarget~=enabled then confirm.raycastTarget=enabled end
end
function M.render(panel,state,platform,published,motion)
    local info=state.info
    if published==false then info=nil end
    local originalSts=Theme.presentationProfile=='official-assets-first' and panel:GetChild('stsCharacter')~=nil
    local nativeV25=officialPanel(panel)
    local hint=info and (info.bio or '查看初始信息，确认后开始冒险。') or '点击下方角色查看详情，再确认出发。'
    text(panel:GetChild('hint'),state.notice or (nativeV25 and '' or hint))
    -- 只剩一个可选角色/元素时不摆假选择钮（Pan 2026-10-31：单角色发版）。
    local open=countAllowed(Select.characters,function(id)return state:allowsCharacter(id)end)
    local elementsOpen=countAllowed(Select.elements,function(id)return state:allowsElement(id)end)
    local roster=nativeV25 and panel:GetChild('v25Roster')
    local dualRoster=isDualRoster(roster,state,open,elementsOpen)
    local selection=state.character
    if roster and (open==1 or selection=='traveler') then selection=nil end
    paintCharacterButtons(panel,state,platform,originalSts,open,selection)
    paintThemesAndElements(panel,state,platform,elementsOpen,dualRoster)
    local details=panel:GetChild('details');visible(details,info~=nil)
    if not nativeV25 then visible(panel:GetChild('deckView'),false)end
    if roster then
        paintRoster(roster,open,dualRoster,info)
        visible(panel:GetChild('title'),info==nil)
    end
    paintRunControls(panel,state,info)
    paintPublished(panel,details,state,platform,motion,info,originalSts,nativeV25)
end
return M
