-- Read-only loadout preview. Selection never owns a Run, map or RNG stream.
local M={}
local Admission=require('abyss_run_admission')
local Acts=require('abyss_acts')
local RunSeed=require('abyss_run_seed')
local Copy=require('abyss_copy').copy
local Theme=require('abyss_theme')
local RelicNames=require('abyss_relic_names')
M.characters={'hutao','arlecchino','furina','raiden','traveler'}
M.elements={'ironclad','silent','defect','watcher'}
local names={hutao='胡桃',arlecchino='阿蕾奇诺',furina='芙宁娜',raiden='雷电将军',traveler='旅行者'}
local elements={ironclad='岩',silent='风',defect=true,watcher='草'}
local function contains(list,id)for _,value in ipairs(list)do if value==id then return true end end return false end
local profiles={dev='full-source',alpha='competition-two-act',['competition-candidate']='competition-two-act',
    production='release-three-act',['competition-two-act']='competition-two-act',
    ['release-three-act']='release-three-act',['full-source']='full-source'}
local function admissionProfile(profile)
    if profile==nil then return 'full-source' end
    return assert(profiles[profile],'unknown character admission profile')
end
function M.allowed(profile,id,options)
    if not profiles[profile] then return false end
    return (elements[id]~=nil or names[id]~=nil and id~='traveler') and Admission.allows(profiles[profile],id,options)
end
function M.options(id)
    if id=='ironclad' then return nil end -- preserve the production Geo loadout
    return {character=id,experimental=elements[id]~=nil}
end
-- 只为选角卡生成一句玩家可读效果；未覆盖的效果宁可留空，不编造。
function M.relicText(relic)
    if type(relic.description)=='string' and relic.description~='' then return relic.description end
    local effects=relic.effects or {}
    local e=effects[1]
    if relic.id=='cracked_core' and relic.trigger=='combat_start' and #effects==1
        and e.op=='channelOrb' and e.orb=='lightning' then
        return '战斗开始时，生成 '..e.value..' 个闪电球。'
    end
    if #effects==1 and e.op=='heal' and relic.trigger=='combat_end' then return '每场战斗结束时，回复 '..e.value..' 点生命。' end
    return ''
end
local function previewDeck(data,presentation,copyDefinitions)
    local cards,defs,counts,order={},{},{},{}
    for _,card in ipairs(data.cards.cards)do defs[card.id]=card end
    for _,card in ipairs(data.cards.starter_deck.cards)do
        if not counts[card] then order[#order+1]=card;cards[#cards+1]=assert(defs[card],'missing starter definition')end
        counts[card]=(counts[card] or 0)+1
    end
    -- Use the existing Chinese display adapter for only the starter definitions.
    local display=require('abyss_character_presentation').preparePreview(presentation,{
        cards={cards=cards,sourcePools=data.cards.sourcePools},originalV4Role=data.originalV4Role,
        experimentalCharacter=data.experimentalCharacter,runCardCatalog=data.runCardCatalog})
    local deck={}
    for _,card in ipairs(order)do
        local shown=display[card]
        local definition=copyDefinitions and Copy(defs[card]) or defs[card]
        deck[#deck+1]={id=card,name=shown.name,count=counts[card],type=definition.type,cost=shown.cost or definition.cost,
            text=shown.text or definition.text,definition=definition,display=shown}
    end
    return deck
end
function M.preview(source,presentation,id)
    local data,profile=source,nil
    if names[id] and id~='traveler' then
        data,profile=require('abyss_original_v4_profiles').preview(source,id)
    elseif elements[id] then
        if id~='ironclad' then data,profile=require('abyss_run_card_catalog').previewSelected(source,id)end
    else return nil end
    local deck=previewDeck(data,presentation,id=='ironclad')
    local relics={}
    for _,owned in ipairs(data.rules.player.startingRelics)do
        for _,relic in ipairs(data.relics.relics)do if relic.id==owned then
            local name=id=='defect' and RelicNames.get(data,owned) or relic.name
            relics[#relics+1]={id=owned,name=name,text=M.relicText(relic)};break
        end end
    end
    local rules=data.rules.player
    local name=id=='defect' and Theme.v25Nodes.referenceIdentity.defect or names[id] or names.traveler
    return {id=id,name=name,bio=id=='defect' and ('挪德卡莱机关人偶 · '..profile.startingOrbSlots..' 充能球槽') or nil,
        maxHp=rules.maxHp,gold=rules.startingGold,relics=relics,deck=deck,
        deckSize=#data.cards.starter_deck.cards,profile=profile}
end
function M.new(source,presentation,profile,unlocked,options)
    profile=admissionProfile(profile)
    local ineffa=options==true or type(options)=='table' and options.ineffaCharacter==true
    local admissionOpts={ineffaCharacter=ineffa}
    local state={profile=profile,ascension=0,ineffaCharacter=ineffa}
    local levels={}
    unlocked=unlocked or {}
    -- The source catalogue is fixed for the host. The starter browser detaches
    -- the few cards it consumes, and Run preparation owns separate copies.
    local previews={}
    local function preview(id)
        local info=previews[id]
        if not info then info=M.preview(source,presentation,id);previews[id]=info end
        return info
    end
    local function accepts(id)
        -- The visible choice is explicit even when Geo's Run options stay nil.
        return Admission.accepts(source,{campaignProfile=profile,character=id,ineffaCharacter=ineffa})
    end
    function state.allowsCharacter(_,id)
        return contains(M.characters,id) and Admission.allows(profile,id=='traveler' and 'ironclad' or id,admissionOpts)
    end
    function state.allowsElement(_,id)return contains(M.elements,id) and Admission.allows(profile,id,admissionOpts)end
    function state.allows(_,id)return id=='traveler' and state:allowsCharacter(id) or state:allowsElement(id) or state:allowsCharacter(id)end
    function state:canConfirm()
        local id=self.character=='traveler' and self.element or self.character
        return self.info~=nil and self.info.id==id and self:allowsCharacter(self.character)
            and (self.character~='traveler' or self:allowsElement(self.element)) and accepts(id)
    end
    function state:unlockedAscension(id)
        id=id or (self.info and self.info.id)
        return id and (unlocked[id] or 0) or 0
    end
    function state:setAscension(level)
        local id=self.info and self.info.id
        self.ascension=math.min(Acts.ascensionLevel(level),unlocked[id] or 0)
        if id then levels[id]=self.ascension end
        return self.ascension
    end
    function state:stepAscension(delta)
        return self:setAscension(self.ascension+delta)
    end
    function state:setUnlockedAscension(id,level)
        if id~='ironclad' and id~='defect' then return false,'unsupported_ascension_character' end
        unlocked[id]=Acts.ascensionLevel(level)
        levels[id]=math.min(levels[id] or 0,unlocked[id])
        if self.info and self.info.id==id then self:setAscension(levels[id]) end
        return unlocked[id]
    end
    function state:clearPlayerSeed()
        self.playerSeed=nil
        return true
    end
    function state:setPlayerSeed(raw)
        if raw==nil then return self:clearPlayerSeed() end
        local ok,_,code=pcall(RunSeed.player,raw)
        if not ok then return false,'invalid_player_seed' end
        self.playerSeed=code
        return true
    end
    function state:confirm()
        if not self.info then return nil,'character_required' end
        if not self:canConfirm() then return nil,'competition_character_unavailable' end
        local selection=M.options(self.info.id) or {experimental=true}
        if ineffa then selection.ineffaCharacter=true end
        selection.ascension=self.ascension
        selection.playerSeed=self.playerSeed
        selection.seedSource=self.playerSeed and 'player' or 'random'
        return selection
    end
    function state:clear()
        self.character,self.element,self.info,self.deckOpen=nil,nil,nil,false
        self.ascension=0
        self:clearPlayerSeed()
    end
    function state:select(id)
        if not contains(M.characters,id)then return false,'unknown_character' end
        if not self:allowsCharacter(id)then return false,'competition_character_unavailable'end
        if not accepts(id=='traveler' and (self.element or 'ironclad') or id)then
            return false,'competition_character_unavailable'
        end
        local element=self.element or 'ironclad'
        local info=preview(id=='traveler' and element or id)
        local changed=self.character~=id or self.info~=info
        self.character,self.info=id,info
        if id=='traveler' then self.element=element end
        self:setAscension(levels[info.id])
        return true,nil,changed
    end
    function state:selectElement(id)
        if self.character~='traveler' or not contains(M.elements,id)then return false,'element_unavailable'end
        if not self:allowsElement(id)then return false,'competition_character_unavailable'end
        if not accepts(id)then return false,'competition_character_unavailable'end
        local info=preview(id)
        local changed=self.element~=id or self.info~=info
        self.element,self.info=id,info
        self:setAscension(levels[info.id])
        return true,nil,changed
    end
    return state
end
return M
