-- Shop subview: render the Nodes quote and register actions on the node controller.
-- Transactions and gesture ownership stay with abyss_node_ui / abyss_nodes.
local Run = require("abyss_run")
local Shop = require('abyss_shop')
local Purge = require('abyss_purge_candidates')
local Theme = require("abyss_theme")
local CardSkin = require('abyss_card_skin')
local LowCostArt = require('abyss_lowcost_art')
local number = require("abyss_numbers").integer
local C = Theme.color
local bareGoods = Theme.layout.nativeNode.shop.referenceBareGoods == true
local removalInk = Theme.layout.nativeNode.shop.referenceRemovalInk or C.text
local SHOP_PAGE = #Theme.layout.nativeNode.shop.columns
local RELIC_PAGE = #Theme.layout.nativeNode.shop.relics.columns
local typeNames = { attack = "攻击", skill = "技能", power = "能力", status = "状态", curse = "诅咒" }
local rarityNames = {common='普通',uncommon='罕见',rare='稀有',shop='商店专属'}
local priceLabels = { missing = "未实装", sold = "已售出" }
local priceColors = { poor = C.danger, sold = C.textMuted }
local missingReasons = {
    card = "此商品尚未实装，不可购买", relic = "此遗物尚未实装，不可购买", potion = "此药水尚未实装，不可购买",
}
local M = {}

local function find(entries, id)
    for _, item in ipairs(entries or {}) do if item.id == id then return item end end
end

local function priceStatus(offer, poor)
    if offer.unavailable then return "missing" end
    if offer.sold then return "sold" end
    if poor then return "poor" end
    return "ok"
end

local function cardStamp(offer)
    if offer.unavailable then return "未实装" end
    if offer.sold then return "已售出" end
end

function M.new(controller, ui)
    local self = controller
    local show, state, ink, picture = ui.show, ui.state, ui.ink, ui.picture
    local fillCard, cardName = ui.fillCard, ui.cardName
    local relicName, relicText = ui.relicName, ui.relicText
    local action, commit, pageArrows = ui.action, ui.commit, ui.pageArrows
    local selection = ui.selection
    local function purchase(key, category, slot, enabled, handler, name, description, reason, attention)
        local invoke, observe = selection:bind(key, category, slot, handler, name, description, enabled, reason)
        local inspect=selection:inspectable(category,self.run.nodeFlow[category][slot])
        local readOnly=selection:tracksReadOnlyPotion(category,attention)
        return action(key, enabled or inspect, invoke, reason, attention, (enabled or inspect or readOnly) and observe or nil)
    end

    local function shortfall(price)
        return "金币不足：需要 " .. number(price) .. "，还差 " .. number(price - self.run.gold)
    end

    -- Price status: ok gold, poor red, sold/missing without a coin.
    local function fillPrice(box, value, status)
        box:SetVisible(true)
        box:GetChild("value").text = priceLabels[status] or number(value)
        ink(box:GetChild("value"), priceColors[status] or C.goldBright)
        show(box:GetChild("coin"), status ~= "sold" and status ~= 'missing')
        show(box:GetChild('sale'),false)
        local price=Theme.layout.nativeNode.price
        box:GetChild('value'):SetAnchoredPosition(price.coin/2,0)
        box:GetChild('value'):SetSizeDelta(price.size[1]-price.coin-Theme.space.s,price.size[2])
    end

    local function offerState(offer)
        local poor = self.run.gold < offer.price
        return {
            poor = poor,
            enabled = not offer.sold and not poor and not offer.unavailable,
            attention = poor and not offer.sold and not offer.unavailable,
            price = priceStatus(offer, poor),
        }
    end

    local function offerNotice(kind, offer, name)
        if offer.unavailable then return missingReasons[kind] end
        if offer.sold then
            if kind == "potion" then return "药水已售出" end
            return "「" .. name .. "」已售出"
        end
        return shortfall(offer.price)
    end

    local function potionText(id) return require('abyss_potion_text').describe(self.run,id) end

    local function writeMissingCard(box, offer)
        box:GetChild('name').text=(offer.color=='colorless' and '无色' or '')..(rarityNames[offer.rarity] or '')..'牌 · 缺口'
        box:GetChild('description').text='此类别与稀有度尚无可售内容'
        box:GetChild('cost').text=''
        box:GetChild('type').text=typeNames[offer.type] or ''
    end

    local function currentCardShelf(view, flow, shelf)
        -- A slot means the current offer, not a reusable quote. Keep this render
        -- bound to its run, node and shelf so it cannot buy Courier's replacement.
        return self.visible and self.view == view and self.renderRun == self.run and self.renderMap == self.map
            and self.run.nodeFlow == flow and flow.cards == shelf
    end

    local function bindCard(view, flow, shelf, i, offer, availability)
        local name = cardName(offer.id)
        purchase("shopView/card" .. i, 'cards', i, availability.enabled, function()
            if not currentCardShelf(view, flow, shelf) then return false, 'stale_action' end
            return commit("buyCardSlot", i, function(before)
                return "已购买「" .. name .. "」· 支付 " .. number(before.gold - self.run.gold) .. " 金币，加入牌组"
            end)
        end, name, '', offerNotice("card", offer, name), availability.attention)
    end

    local selectedCards,cardFaces = {},{}
    local function paintCardSlot(slot, box, price, offer, availability, selected)
        local dim=offer.sold or availability.poor or offer.unavailable
        local display=self.presentation[offer.id]
        local definition=fillCard(box, offer.id, offer.upgraded==true, { dim = dim,
            veil = offer.sold, stamp = cardStamp(offer), reason = cardStamp(offer) or availability.poor and '金币不足' or nil,
            selected = selected, templateKind = 'attack', shop = true })
        cardFaces[slot]={box=box,definition=definition,dim=dim,display=display,nativeArt=display and display.nativeArt}
        if offer.unavailable then writeMissingCard(box, offer) end
        fillPrice(price, offer.price, availability.price)
        if offer.sale and not offer.sold and not offer.unavailable then
            local frame=Theme.layout.nativeNode.price.saleValue
            show(price:GetChild('sale'),true)
            price:GetChild('value'):SetAnchoredPosition(frame[1],frame[2])
            price:GetChild('value'):SetSizeDelta(frame[3],frame[4])
        end
    end

    local function renderCardSlot(view, i, paint, staged)
        local offer = view.node.cards[i]
        local box, price = ui.product("card" .. i), ui.product("price" .. i)
        if paint then show(box, offer ~= nil);show(price, offer ~= nil) end
        if not offer then cardFaces[i]=nil;return end
        local availability = offerState(offer)
        local selected = selection:isSelected('shopView/card' .. i) == true
        if staged then
            ui.reuseCard(box)
        elseif paint or selectedCards[i] ~= selected then
            paintCardSlot(i, box, price, offer, availability, selected)
            selectedCards[i] = selected
        else ui.reuseCard(box) end
        local flow = self.run.nodeFlow
        bindCard(view, flow, flow.cards, i, offer, availability)
    end

    local function cardFooter(shop)
        pageArrows(shop, "", self.page, self.pageCount)
        action("shopView/previous", self.page > 1, function() return self:setPage(self.page - 1) end)
        action("shopView/next", self.page < self.pageCount, function() return self:setPage(self.page + 1) end)
        shop:GetChild("page").text = ''
    end

    local function removalReason(node)
        if not node.removeAvailable then return "本店删牌服务已使用，每家商店限一次" end
        if #node.purgeCards == 0 then return "没有可移除的卡牌" end
        return shortfall(node.removePrice)
    end

    local function removalDescription(node)
        if not node.removeAvailable then return "本店已使用" end
        if #node.purgeCards == 0 then return "没有可移除的卡牌" end
        return "每家商店限一次\n之后的商店 +" .. self.run.data.rules.shop.removeCardIncrement
    end

    local function renderRemovalPrice(removalPrice, node, poor)
        fillPrice(removalPrice, node.removePrice, not node.removeAvailable and "sold" or poor and "poor" or "ok")
        if not node.removeAvailable then removalPrice:GetChild("value").text = "已使用" end
    end

    local function renderRemoval(node, paint)
        local removal, removalPrice = ui.product("removal"), ui.product("removalPrice")
        local poor = node.removeAvailable and self.run.gold < node.removePrice
        local open = node.removeAvailable and #node.purgeCards > 0 and not poor
        local reason = removalReason(node)
        if paint then
            state(removal, open)
            if Theme.layout.nativeNode.shop.referenceRemovalName then removal:GetChild('name').text=Theme.layout.nativeNode.shop.referenceRemovalName end
            removal:GetChild("description").text = removalDescription(node)
            ink(removal:GetChild("name"), open and removalInk or C.textMuted)
            renderRemovalPrice(removalPrice, node, poor)
        end
        action("shopView/removal", open, function()
            self.mode, self.picker, self.pickPage, self.selected, self.notice = "picker", "remove", 1, nil, ""
            self:render() return true
        end, reason, poor)
    end

    local function relicTitle(offer)
        if offer.unavailable then return (rarityNames[offer.rarity] or '') .. '遗物' end
        return relicName(offer.id) .. (offer.sold and " · 已售出" or "")
    end

    local function writeRelic(tile, offer, availability)
        state(tile, availability.enabled or selection:inspectable('relics',offer))
        local icon=tile:GetChild('icon')
        if bareGoods and offer.sold then
            LowCostArt.hide(icon, false)
            show(icon, false)
        else
            show(icon, true)
            if ui.relicPicture then ui.relicPicture(icon,offer.id,Theme.layout.nativeNode.shop.relics.disc,Theme.icon.node.treasure)
            else picture(icon,Theme.icon.relic[offer.id])end
        end
        tile:GetChild("name").text = relicTitle(offer)
        tile:GetChild("description").text = offer.unavailable and '此稀有度暂无可售内容' or relicText(offer.id)
        ink(tile:GetChild("name"), (offer.sold or availability.poor) and C.textMuted or C.text)
        show(tile:GetChild("veil"), not bareGoods and offer.sold)
    end

    local function bindRelic(i, offer, availability)
        local name = relicName(offer.id)
        purchase("shopView/relic" .. i, 'relics', i, availability.enabled, function()
            return commit("buyRelic", offer.id, function(before)
                return "已购买遗物「" .. name .. "」· 支付 " .. number(before.gold - self.run.gold) .. " 金币"
            end)
        end, name, relicText(offer.id), offerNotice("relic", offer, name), availability.attention)
    end

    local function renderRelicSlot(offers, i, paint)
        local offer = offers[i]
        local tile, price = ui.product("relic" .. i), ui.product("relicPrice" .. i)
        if paint then show(tile, offer ~= nil);show(price, offer ~= nil) end
        if not offer then return end
        local availability = offerState(offer)
        if paint then
            writeRelic(tile, offer, availability)
            fillPrice(price, offer.price, availability.price)
        end
        bindRelic(i, offer, availability)
    end

    local function renderRelics(shop, offers, paint)
        for i = 1, RELIC_PAGE do renderRelicSlot(offers, i, paint) end
        if paint then pageArrows(shop, "relic", 1, 1) end
        action("shopView/relicPrevious", false)
        action("shopView/relicNext", false)
    end

    local function potionDescription(offer)
        if offer.unavailable then return '此稀有度暂无可售内容' end
        if offer.sold then return '已售出' end
        return potionText(offer.id)
    end

    local function writePotion(tile, offer, definition, availability)
        state(tile, availability.enabled)
        local icon=tile:GetChild('icon')
        show(icon, not (bareGoods and offer.sold))
        picture(icon, Theme.icon.potion[offer.id])
        tile:GetChild('name').text = definition and definition.name or (rarityNames[offer.rarity] or '') .. '药水'
        tile:GetChild('description').text = potionDescription(offer)
        show(tile:GetChild('veil'), not bareGoods and offer.sold)
    end

    local function bindPotion(i, offer, availability)
        local definition = find(self.run.data.potions.potions, offer.id)
        purchase('shopView/potion' .. i, 'potions', i, availability.enabled, function()
            return commit('buyPotion', i, function(before)
                return '已购买药水 · 支付 ' .. number(before.gold - self.run.gold) .. ' 金币'
            end)
        end, definition and definition.name or '', potionText(offer.id), offerNotice("potion", offer), availability.attention)
    end

    local function renderPotionSlot(i, offer, paint)
        local tile, price = ui.product('potion' .. i), ui.product('potionPrice' .. i)
        if paint then show(tile, offer ~= nil);show(price, offer ~= nil) end
        if not offer then return end
        -- Admission reads the current belt at purchase time, independently of the quote.
        local availability = offerState(offer)
        if paint then
            local definition = find(self.run.data.potions.potions, offer.id)
            writePotion(tile, offer, definition, availability)
            fillPrice(price, offer.price, availability.price)
        end
        bindPotion(i, offer, availability)
    end

    local shop = ui.child('shopView')
    local goods = shop:GetChild('goods') or shop
    local categories = {'cards', 'relics', 'potions'}
    local previousRun, previousNode, previousQuote, bound, warming
    local function quote(hasPurgeCandidates)
        local run = self.run
        local flow = run.nodeFlow
        local fields = {run.gold, Run.potionCapacity(run),
            tostring(hasPurgeCandidates), Shop.removePrice(run), tostring(flow.removalUsed)}
        for _, category in ipairs(categories) do
            fields[#fields + 1] = category
            for _, offer in ipairs(flow[category]) do
                for _, key in ipairs({'id','price','sold','unavailable','upgraded','rarity','type','color','sale'}) do
                    fields[#fields + 1] = tostring(offer[key])
                end
            end
        end
        return table.concat(fields, ':')
    end
    local function matchesQuote(quoted)
        return previousRun == self.run and previousNode == self.run.nodeFlow.id and previousQuote == quoted
    end
    local function captureBindings(view, flow)
        local offers, shelves = {}, {}
        for _, category in ipairs(categories) do
            local shelf = flow[category]
            shelves[category], offers[category] = shelf, {}
            for slot, offer in ipairs(shelf) do offers[category][slot] = offer end
        end
        return {view = view, actions = self.actions, flow = flow, shelves = shelves, offers = offers}
    end
    local function sameOffers(category, shelf)
        if bound.shelves[category] ~= shelf then return false end
        local offers = bound.offers[category]
        if #offers ~= #shelf then return false end
        for slot, offer in ipairs(shelf) do if offers[slot] ~= offer then return false end end
        return true
    end
    local function current()
        local flow = self.run.nodeFlow
        if not bound or bound.view ~= self.view or bound.actions ~= self.actions or bound.flow ~= flow then return false end
        for _, category in ipairs(categories) do
            if not sameOffers(category, flow[category]) then return false end
        end
        return matchesQuote(quote(Purge.any(self.run)))
    end
    local function render(view, node)
        local quoted = quote(#node.purgeCards > 0)
        local paint = not matchesQuote(quoted)
        if paint then warming=ui.deferHiddenProducts and not self.shopOpen and {nextSlot=1} or nil end
        selection:begin()
        self.pageCount, self.page, self.relicPage = 1, 1, 1
        for i = 1, SHOP_PAGE do renderCardSlot(view,i,paint and not warming,warming and i>=warming.nextSlot) end
        if paint then cardFooter(shop) end
        renderRemoval(node, paint)
        renderRelics(goods, node.relics, paint)
        for i = 1, #Theme.layout.nativeNode.shop.potions.columns do
            renderPotionSlot(i, node.potions[i], paint)
        end
        selection:paint(0)
        previousRun, previousNode, previousQuote = self.run, self.run.nodeFlow.id, quoted
        bound = captureBindings(view, self.run.nodeFlow)
        return ''
    end

    local function prepare()
        if not warming or not bound or not self.visible or self.view~=bound.view then return end
        local progress,owned=warming,bound
        local view,flow=owned.view,owned.flow
        if self.run~=previousRun or self.run.nodeFlow~=flow or not sameOffers('cards',flow.cards) then return end
        local slot=progress.nextSlot
        local offer=view.node.cards[slot]
        local box,price=ui.product('card'..slot),ui.product('price'..slot)
        show(box,offer~=nil);show(price,offer~=nil)
        if offer then
            paintCardSlot(slot,box,price,offer,offerState(offer),false)
        end
        if warming==progress and bound==owned then
            selectedCards[slot]=false
            progress.nextSlot=slot+1
            if slot==SHOP_PAGE then warming=nil end
        end
    end

    local function currentFaces(binding)
        local ready=true
        for i,offer in ipairs(binding.view.node.cards) do
            local box=ui.product('card'..i)
            if not ui.live(shop) or bound~=binding then return false end
            local face,display=cardFaces[i],self.presentation[offer.id]
            if not face or face.box~=box or not ui.live(box)
                or face.display~=display or face.nativeArt~=(display and display.nativeArt) then
                selectedCards[i],ready=nil,false
            end
        end
        return ready
    end

    local function paintCardFocus(binding,q,selected)
        local face=cardFaces[q.slot]
        local box,definition=face.box,face.definition
        local function slotCurrent()
            return bound==binding and self.actions==binding.actions and ui.live(box)
        end
        if not CardSkin.paintFocus(box,definition,selected,ui.tint,slotCurrent) and slotCurrent() then
            local border=box:GetChild('border')
            if slotCurrent() and ui.live(border) then
                ui.tint(border,selected and C.goldBright or face.dim and C.line or C.rarity[definition.rarity] or C.line)
            end
        end
        if slotCurrent() then selectedCards[q.slot]=selected end
    end

    local function paintFocus(binding,q,selected)
        if not q then return end
        if q.category=='relics' or q.category=='potions' then
            local tile=ui.product((q.category=='relics' and 'relic' or 'potion')..q.slot)
            if tile and ui.live(tile) and bound==binding and self.actions==binding.actions then
                local availability=offerState(q.offer)
                state(tile,availability.enabled or selection:inspectable(q.category,q.offer))
            end
            return
        end
        if q.category~='cards' then return end
        paintCardFocus(binding,q,selected)
    end

    local function refreshFocus(previous)
        if warming or not self.visible or not self.shopOpen or self.mode~='main' or not current() then return false end
        local binding=bound
        if not currentFaces(binding) then return false end
        paintFocus(binding,previous,false)
        if ui.live(shop) and bound==binding then paintFocus(binding,selection.selected,true) end
        return true
    end

    local function invalidate()
        previousRun, previousNode, previousQuote, bound, warming = nil,nil,nil,nil,nil
        cardFaces={}
    end
    return render, current, invalidate, prepare, function()return warming==nil end, refreshFocus
end

return M
