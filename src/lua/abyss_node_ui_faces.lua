local CardSkin=require('abyss_card_skin')
local Theme = require("abyss_theme")
local CardDisplay = require('abyss_card_display')
local Combat = require('abyss_combat')
local number = require("abyss_numbers").integer
local C = Theme.color
local typeNames = { attack = "攻击", skill = "技能", power = "能力", status = "状态", curse = "诅咒" }
local fallbackFaces=setmetatable({},{__mode='k'})
local function find(entries, id, key)
    for _, item in ipairs(entries or {}) do if item[key or "id"] == id then return item end end
end
local function displayName(id, display, definition)
    return display and display.name or definition and definition.name or id
end
local M = {}

-- CardSkin caches reference controls by face. Each mounted pair gets its own
-- view so those caches cannot point into a retired template on the same shell.
local function materialFace(box, roots)
    return setmetatable({GetChild=function(_,name)
        if roots[name]==false then return nil end
        return roots[name] or box:GetChild(name)
    end}, {__index=box})
end

local function authoredFace(box)
    if Theme.presentationProfile~='official-assets-first' then return box end
    local chrome=box:GetChild('stsReferenceChrome')
    if chrome and #chrome:GetChildren()==0 then
        if not fallbackFaces[box] then fallbackFaces[box]=materialFace(box,{stsReferenceChrome=false,stsReferenceBack=false}) end
        return fallbackFaces[box]
    end
    return box
end

local function withCardMaterial(ctx,box,grid)
    if not ctx.materials then return authoredFace(box) end
    local ok,live,roots=pcall(ctx.materials.ensure,ctx.materials,box,grid)
    if not ctx.nativeAlive(box) then return box end
    if not ok then return authoredFace(box) end
    if not ctx.materialFaces[live] then ctx.materialFaces[live]=materialFace(live,roots) end
    return ctx.materialFaces[live]
end

local function referenceCard(ctx, box, definition, look)
    if box:GetChild('stsReferenceChrome') then return end
    local reference = Theme.layout.nativeNode.cardReference
    if not reference then return end
    local chrome, skin = box:GetChild('v25NodeCardChrome'), box:GetChild('skin')
    if not chrome then return end
    for _, name in ipairs({'roundShadow','roundFrame','roundBody','nameBand','nameRule','costCore','costDisc','roleRing','roleMark'}) do
        box:GetChild(name):SetVisible(false)
    end
    skin:GetChild('gloss'):SetVisible(false)
    for i = 1, Theme.cardSkin.bandSteps do skin:GetChild('band'..i):SetVisible(false) end
    local ribbon, colour = chrome:GetChild('ribbon'), reference.rarities[definition.rarity] or reference.rarities.basic
    for i = 0, 7 do ctx.tint(ribbon:GetChild('face'..i), colour) end
    chrome:GetChild('costOrb'):SetVisible(definition.cost ~= -2)
    ctx.ink(box:GetChild('cost'), look.changed and C.positive or reference.costInk)
end

-- Installs the faces responsibility on one node UI instance.
function M.install(ctx)
    local fitText = CardDisplay.newTextFitter()
    function ctx.card(id) return find(ctx.self.run.data.cards.cards, id) end

    function ctx.cardName(id, upgraded, upgrades)
        local display, definition = ctx.self.presentation[id], ctx.card(id)
        return displayName(id, display, definition)
        .. (upgraded and ('+'..(definition and definition.repeatable and number(upgrades or 1) or '')) or '')
    end

    function ctx.relicName(id)
        return require('abyss_relic_names').get(ctx.self.run.data,id)
    end

    function ctx.potionText(id) return require('abyss_potion_text').describe(ctx.self.run,id) end

    function ctx.eventOptionText(option)
        if option.rewardCard then
            local definition=assert(ctx.card(option.cardId),'missing reward definition')
            local display=assert(ctx.self.presentation[option.cardId],'missing reward display')
            local cost=display.cost
            if option.upgraded and definition.upgrade and definition.upgrade.cost~=nil then cost=number(definition.upgrade.cost)end
            return '费用 '..cost..' · '..typeNames[definition.type]..' · '
            ..({rare='稀有',uncommon='罕见'})[definition.rarity]..'｜'
            ..CardDisplay.permanentText(display,definition,option)
        end
        local cardName = option.cardId and ctx.cardName(option.cardId,option.upgraded,option.upgrades)
        local showName = cardName and not option.title:find(cardName,1,true) and not option.description:find(cardName,1,true)
        return option.description..(option.potionId and '\n'..ctx.potionText(option.potionId)or'')
        ..(showName and '\n「'..cardName..'」' or '')
        ..(not option.enabled and '（当前条件不足）'or'')
    end

    function ctx.clearPreviewCard(box)
        ctx.skinFaces[box],ctx.artFaces[box],ctx.inspectCards[ctx.controlKey(box)]=nil,nil,nil
        CardDisplay.clearNativeArt(box)
        if ctx.materials then ctx.materials:drop(box) end
    end

    function ctx.relicText(id,heldRun)
        local data=(heldRun or ctx.self.run).data
        return require('abyss_relic_text').describe(data,id)
    end

    function ctx.self.describeRelic(_,heldRun,id) return ctx.relicText(id,heldRun) end

    ctx.skinFaces={}

    ctx.artFaces={}
    ctx.materialFaces={}
    function ctx.bindCardMaterials(create)
        ctx.materials=create(function(box)
            ctx.skinFaces[ctx.materialFaces[box] or box]=nil
            ctx.materialFaces[box]=nil
        end)
    end

    local shopInspection = setmetatable({}, {__mode='k'})
    local shopArt = setmetatable({}, {__mode='k'})
    local shopRepaint = setmetatable({}, {__mode='k'})
    local function bindInspection(box,look,inspection,id,upgraded)
        if look.deferNativeArt and not look.shop then return end
        local key=ctx.controlKey(box)
        if not look.deferNativeArt then ctx.inspectCards[key]=inspection end
        if look.shop then
            shopInspection[key]=inspection
            if ctx.materials then shopRepaint[box]=function()ctx.fillCard(box,id,upgraded,look)end end
        end
    end
    function ctx.reuseShopFace(box)
        if ctx.materials and shopRepaint[box] then
            if not ctx.materialFaces[box] then shopRepaint[box]();return end
            ctx.materials:touch(box)
        end
        ctx.inspectCards[ctx.controlKey(box)] = shopInspection[ctx.controlKey(box)]
        ctx.artFaces[box] = true
        -- Quote reuse skips copy/frame/price work, but an explicit render must
        -- reconcile native ownership after clear, rejection or metadata changes.
        if shopArt[box] then shopArt[box]() end
    end

    function ctx.fillNativeCardArt(box, definition, art, uid)
        local kind = Theme.icon.cardArt[definition.type] and definition.type or "status"
        CardDisplay.writeNativeArt(box, definition, art, ctx.options, box:GetChild('art_'..kind), uid)
        ctx.artFaces[box] = true
    end

    local function fillNativeArt(box, definition, display, instance, look)
        if look.deferNativeArt then return end
        if ctx.self.visible then ctx.fillNativeCardArt(box, definition, display.nativeArt, instance.uid)
        else CardDisplay.clearNativeArt(box) end
    end

    function ctx.fillCard(box, id, upgraded, look)
        look = look or {}
        local face=withCardMaterial(ctx,box,look.forgeCell)
        if not ctx.nativeAlive(box) then return end
        local definition, display = ctx.card(id) or {}, ctx.self.presentation[id] or {}
        local printedCost, title = definition.cost, displayName(id, display, definition)
        ctx.skinFaces[face]=true
        local instance=look.instance or {cardId=id,upgraded=upgraded==true}
        definition=Combat.cardDefinition({catalog={cards={[id]=definition}}},instance)
        local text=CardDisplay.permanentText(display,definition,instance)
        local inspection={definition=definition,upgraded=instance.upgraded,text=text}
        bindInspection(box,look,inspection,id,upgraded)
        if look.inspectOnly then box:GetChild('hit'):SetVisible(true) end
        local kind = Theme.icon.cardArt[definition.type] and definition.type or "status"
        local function writeCardCopy()
            CardDisplay.writeTitle(box:GetChild("name"),title,instance.upgraded,
            definition.repeatable and (instance.upgrades or 1) or nil,box:GetChild("type"),
            typeNames[definition.type] or "", fitText)
            ctx.ink(box:GetChild("name"), Theme.cardSkin.text.title)
            CardDisplay.writeBody(box:GetChild("description"),type(text)=='string' and text or '',face,fitText)
            ctx.ink(box:GetChild("description"), Theme.cardSkin.text.body or C.text)
        end
        writeCardCopy()
        -- Presentation costs can be strings; format the numeric rule value.
        local cost
        local function writeCardCost()
            cost = definition.cost
            if upgraded and definition.upgrade and definition.upgrade.cost ~= nil then cost = definition.upgrade.cost end
            box:GetChild("cost").text = definition.cost == -2 and "" or definition.costMode == "all_energy" and "X" or cost ~= nil and number(cost) or ""
            ctx.tint(box:GetChild("costDisc"), look.dim and C.energyEmpty or look.changed and C.positive or C.energy)
        end
        writeCardCost()
        local function writeCardArt()
            for art in pairs(Theme.icon.cardArt) do box:GetChild("art_" .. art):SetVisible(art == kind) end
            CardDisplay.writeArt(box:GetChild("art_" .. kind), definition, ctx.picture,face)
            fillNativeArt(box, definition, display, instance, look)
            ctx.tint(box:GetChild("artPlate"), look.dim and C.panelSunken or C.cardType[kind] or C.panelRaised)
        end
        shopArt[box] = writeCardArt
        writeCardArt()
        local covered=look.veil or look.stamp~=nil
        local reason=look.reason or look.stamp or '当前不可选择'
        local function writeCardFrame()
            ctx.tint(box:GetChild("border"), look.selected and C.goldBright or look.dim and C.line or C.rarity[definition.rarity] or C.line)
            ctx.tint(box:GetChild("nameBand"), C.rarityBand[definition.rarity] or C.rarityBand.basic)
            ctx.tint(box:GetChild("nameRule"), C.rarity[definition.rarity] or C.line)
            ctx.ink(box:GetChild("cost"), look.dim and C.textMuted or look.changed and C.positive or C.energy)
            if face:GetChild('stsReferenceChrome') or face:GetChild('roundFrame') then
                CardSkin.apply(face,definition,ctx.options,{dim=look.dim,selected=look.selected,cost=cost,baseCost=look.changed and printedCost or definition.cost,
                    reason=reason,overlayCovered=covered,surfaceScope='node',templateKind=look.templateKind})
            end
        end
        writeCardFrame()
        referenceCard(ctx, box, definition, look)
        ctx.show(box:GetChild("glow"), look.selected)
        ctx.show(box:GetChild("veil"), look.veil)
        ctx.show(box:GetChild("stampPlate"), look.stamp ~= nil)
        ctx.show(box:GetChild("stamp"), look.stamp ~= nil)
        box:GetChild("stamp").text = look.stamp or ""
        return definition,inspection
    end
end
return M
