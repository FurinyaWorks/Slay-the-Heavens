local NativeContract = dofile('tests/lua/support/native_ui_contract.lua')
local advanceShop = dofile('tests/lua/support/shop_timeline.lua')

local UI = require('abyss_node_ui')
local Nodes = require('abyss_nodes')
local Run = require('abyss_run')
local Map = require('abyss_map')
local Data = require('abyss_data')
local Presentation = require('abyss_presentation')
local Layout = require('abyss_ui_layout')
local Templates = require('abyss_ui_templates')
local Theme = require('abyss_theme')
local Scenery = require('abyss_node_ui_scenery')

local C = Theme.color
local cursorEvents = {
    CursorEnter = 'enter', CursorExit = 'exit',
    CursorDown = 'down', CursorUp = 'up',
    CursorEndDrag = 'endDrag', CursorDrag = 'drag',
}

assert(Theme.presentationProfile == 'official-assets-first', 'expected official-assets-first profile')
assert(Theme.layout.nativeNode.shop.referenceBareGoods == true, 'official shop must enable referenceBareGoods')
assert(Theme.layout.nativeNode.referenceButtons == nil, 'official theme must not merge referenceButtons')
assert(Theme.layout.nativeNode.referenceIdentity == nil, 'official theme must not merge referenceIdentity')
assert(type(Theme.layout.nativeNode.camp.reference) == 'table', 'official camp must merge camp.reference')

local function colour(r, g, b, a)
    return { r = r, g = g, b = b, a = a }
end

local function sameRgb(actual, expected)
    assert(actual and expected, 'missing colour')
    assert(actual.r == expected.r and actual.g == expected.g and actual.b == expected.b,
        string.format('colour mismatch got (%s,%s,%s) expected (%s,%s,%s)',
            tostring(actual.r), tostring(actual.g), tostring(actual.b),
            tostring(expected.r), tostring(expected.g), tostring(expected.b)))
end

local function findSpec(list, name)
    for _, spec in ipairs(list) do
        if spec.name == name then return spec end
        local found = spec.children and findSpec(spec.children, name)
        if found then return found end
    end
end

local function makeControl(spec, parent)
    local c = {
        name = spec.name,
        kind = spec.kind,
        children = {},
        childList = {},
        visible = spec.visible ~= false,
        parent = parent,
        x = (spec.position or {})[1] or 0,
        y = (spec.position or {})[2] or 0,
        size = spec.size and { spec.size[1], spec.size[2] } or nil,
        text = spec.text and spec.text.content or '',
        imageId = spec.image,
        listeners = {},
        scale = { 1, 1, 1 },
        alive = true,
    }
    function c:GetChild(key) return self.children[key] end
    function c:GetChildren() return self.childList end
    function c:SetVisible(value) assert(type(value) == 'boolean'); self.visible = value end
    function c:SetImage(...)
        assert(select('#', ...) == 2, 'SetImage expects source and id')
        local source, id = ...
        assert(source == 'static' and type(id) == 'number')
        self.imageId = id
    end
    function c:SetSizeDelta(w, h)
        NativeContract.sizeDelta(w, h)
        self.size = { w, h }
        self.sizeDeltaX, self.sizeDeltaY = w, h
    end
    function c:SetLocalScale(x, y, z) self.scale = { x, y, z } end
    function c:SetLocalRotation(x, y, z) self.rotation = { x, y, z } end
    function c:SetAnchoredPosition(x, y) self.x, self.y = x, y end
    function c:AddCursorEventListener(event, callback)
        NativeContract.listener(event, callback)
        assert(not self.listeners[event], 'duplicate listener ' .. tostring(event))
        self.listeners[event] = callback
        if event == 'click' then self.click = callback end
    end
    function c:emit(event, touchId)
        return assert(self.listeners[event], 'missing listener ' .. tostring(event))({ touchId = touchId })
    end
    if spec.grid then
        local g = spec.grid
        function c:GetItemSize() return g.itemSize[1], g.itemSize[2] end
        function c:GetItemSpacing() return g.spacing[1], g.spacing[2] end
        function c:GetPadding() return g.padding[1], g.padding[2], g.padding[3], g.padding[4] end
        function c:RefreshItems(count, cb)
            for idx = 1, count do
                local cell = makeControl(assert(Templates[spec.itemTemplate], 'missing grid template ' .. tostring(spec.itemTemplate)), c)
                cb(cell, idx)
            end
        end
    end
    for _, item in ipairs(spec.children or {}) do
        local child = makeControl(item, c)
        c.children[item.name] = child
        c.childList[#c.childList + 1] = child
    end
    return NativeContract.control(c, spec)
end

local function countSpec(spec)
    local total = 1
    for _, item in ipairs(spec.children or {}) do total = total + countSpec(item) end
    return total
end

local function makeSceneryPort()
    local templateMap = {}
    for _, name in ipairs({
        'AbyssNodeShopRoom', 'AbyssNodeShopCloth', 'AbyssNodeCampScene',
        'AbyssNodeNeowFigure', 'AbyssNodeTreasureField', 'AbyssNodeTreasureClosed',
        'AbyssNodeTreasureOpen', 'AbyssNodeTreasurePaper',
    }) do
        local spec = assert(Templates[name], 'missing generated scenery template ' .. name)
        templateMap[name] = { templateIndex = name, name = name, nodes = countSpec(spec) }
    end
    local function instantiate(templateIndex, mount, name)
        local spec = assert(Templates[templateIndex], 'missing template ' .. tostring(templateIndex))
        local copy = makeControl(spec, mount)
        copy.name = name or templateIndex
        mount.children[copy.name] = copy
        mount.childList[#mount.childList + 1] = copy
        return copy
    end
    local function destroy(node)
        local parent = node.parent
        if parent then
            parent.children[node.name] = nil
            for i, item in ipairs(parent.childList) do
                if item == node then table.remove(parent.childList, i); break end
            end
        end
        node.alive = false
        return true
    end
    return function(root)
        return Scenery.new(root, { templates = templateMap, instantiate = instantiate, destroy = destroy })
    end
end

local function entered(kind, seed)
    local run, map = Run.new(Data, seed or 42), Map.generate(Data, seed or 42)
    while true do
        local choices = Map.available(map)
        for _, node in ipairs(choices) do
            if node.type == kind then
                assert(Nodes.enter(run, map, node.id))
                return run, map
            end
        end
        assert(#choices > 0)
        assert(Map.choose(map, choices[1].id))
    end
end

local function setup(kind, prepare, extraOptions)
    local run, map = entered(kind, 42)
    if prepare then prepare(run, map) end
    local root = makeControl(assert(findSpec(Layout, 'nodePanel')))
    local runPresentation = require('abyss_character_presentation').prepare(Presentation, run.data)
    local options = {
        color = colour,
        imageSource = 'static',
        cursorEvents = cursorEvents,
        nodeRoomScenery = makeSceneryPort(),
    }
    for k, v in pairs(extraOptions or {}) do options[k] = v end
    local ui = UI.new(root, run, map, runPresentation, 'click', nil, options)
    ui:setVisible(true)
    local function get(key)
        local node = root
        for part in key:gmatch('[^/]+') do
            node = assert(node:GetChild(part), 'missing control ' .. key)
        end
        return node
    end
    local function shown(key)
        local node = get(key)
        while node do
            if not node.visible then return false end
            node = node.parent
        end
        return true
    end
    local function click(key)
        assert(shown(key), 'click on hidden control ' .. key)
        local hit = get(key):GetChild('hit')
        if hit.listeners.down then hit:emit('down', 1); hit:emit('up', 1) end
        return hit.click({ touchId = 1 })
    end
    return ui, root, get, shown, click
end

-- 1. Formal Shop: scenery, 5+2 cards, 3 relics, 3 potions, bare-goods hover/sold, removal, close & leave
do
    local ui, _, get, shown, click = setup('shop', function(run) run.gold = 5000 end)
    assert(#get('shopRoom/roomMaterial'):GetChildren() == 1, 'shopRoom scenery should instantiate on shop entry')
    assert(#get('shopView/v25ShopCloth/roomMaterial'):GetChildren() == 0, 'shop cloth stays unloaded until shelf opens')
    assert(#get('campView/v25CampScene/roomMaterial'):GetChildren() == 0, 'camp scene stays unloaded in shop')

    -- Open shop shelf via merchant target
    assert(get('merchant/talk/hit').click())
    advanceShop(ui)
    assert(shown('shopView') and #get('shopView/v25ShopCloth/roomMaterial'):GetChildren() == 1, 'shop cloth mounts when shelf opens')

    -- Official rounded button keeps official buttonInk (not polluted by referenceButtons)
    sameRgb(get('back/label').fontColor, Theme.officialAssets.buttonInk)

    -- 5 colored cards top row + 2 colorless cards bottom row with price alignment
    local shopCfg = Theme.layout.nativeNode.shop
    local node = Nodes.view(ui.run, ui.map).node
    assert(#node.cards == 7, 'expected 5 colored + 2 colorless shop cards')
    for i = 1, 7 do
        local card = get('shopView/card' .. i)
        local price = get('shopView/price' .. i)
        assert(card.x == shopCfg.columns[i] and card.y == shopCfg.cardRows[i], 'card' .. i .. ' position mismatch')
        assert(price.x == shopCfg.columns[i] and price.y == shopCfg.priceRows[i], 'price' .. i .. ' position mismatch')
        assert(price:GetChild('value').text == tostring(node.cards[i].price), 'price' .. i .. ' text mismatch')
    end

    -- Buy card1
    local cardPrice = node.cards[1].price
    local goldBefore, deckBefore = ui.run.gold, #ui.run.deck
    assert(click('shopView/card1'))
    sameRgb(get('confirm/label').fontColor, Theme.officialAssets.buttonInk)
    assert(click('confirm'))
    assert(ui.run.gold == goldBefore - cardPrice and #ui.run.deck == deckBefore + 1, 'card purchase must deduct gold and add card')
    assert(get('shopView/price1/value').text == '已售出' and not get('shopView/price1/coin').visible)

    -- Bare relic1: hover focus glow works without referenceButtons; sold hides icon & keeps veil hidden
    local relic1 = get('shopView/relic1')
    assert(relic1:GetChild('v25BareGoods') ~= nil)
    assert(not relic1:GetChild('border').visible)
    assert(not relic1:GetChild('veil').visible)
    assert(not relic1:GetChild('v25GoodsFocus').visible)
    relic1:GetChild('hit'):emit('enter')
    assert(relic1:GetChild('v25GoodsFocus').visible, 'bare relic hover must reveal v25GoodsFocus without referenceButtons')
    relic1:GetChild('hit'):emit('exit')
    assert(not relic1:GetChild('v25GoodsFocus').visible, 'bare relic exit must hide v25GoodsFocus')

    local relicOffer = Nodes.view(ui.run, ui.map).node.relics[1]
    goldBefore = ui.run.gold
    local relicsBefore = #ui.run.relics
    assert(click('shopView/relic1'))
    assert(relic1:GetChild('v25GoodsFocus').visible, 'selected bare relic must reveal v25GoodsFocus')
    assert(click('confirm'))
    assert(ui.run.gold == goldBefore - relicOffer.price and #ui.run.relics == relicsBefore + 1, 'relic purchase failed')
    assert(not relic1:GetChild('veil').visible, 'sold bare relic must NOT cover rug with dark rectangular veil')
    assert(not relic1:GetChild('icon').visible, 'sold bare relic must hide icon')
    local relicArt = relic1:GetChild('iconArt')
    if relicArt then assert(not relicArt.visible, 'sold bare relic must hide iconArt') end
    assert(not relic1:GetChild('v25GoodsFocus').visible, 'sold bare relic must not glow')
    assert(get('shopView/relicPrice1/value').text == '已售出' and not get('shopView/relicPrice1/coin').visible)

    -- Bare potion1: hover glow & sold hides icon without dark veil
    local potion1 = get('shopView/potion1')
    assert(not potion1:GetChild('veil').visible and potion1:GetChild('icon').visible)
    potion1:GetChild('hit'):emit('enter')
    assert(potion1:GetChild('v25GoodsFocus').visible, 'bare potion hover must reveal v25GoodsFocus')
    potion1:GetChild('hit'):emit('exit')
    assert(not potion1:GetChild('v25GoodsFocus').visible)

    local potionOffer = Nodes.view(ui.run, ui.map).node.potions[1]
    goldBefore = ui.run.gold
    assert(click('shopView/potion1'))
    assert(ui.run.gold == goldBefore - potionOffer.price, 'potion purchase must deduct gold')
    assert(not potion1:GetChild('veil').visible, 'sold bare potion must NOT show dark veil')
    assert(not potion1:GetChild('icon').visible, 'sold bare potion must hide icon')
    assert(get('shopView/potionPrice1/value').text == '已售出' and not get('shopView/potionPrice1/coin').visible)

    -- Removal service: referenceRemovalName, border tint, remove flow, price spent
    local removal = get('shopView/removal')
    assert(removal:GetChild('name').text == shopCfg.referenceRemovalName, 'removal card should use referenceRemovalName')
    sameRgb(removal:GetChild('border').imageColor, shopCfg.referenceRemovalBorder)
    local removePrice = Nodes.view(ui.run, ui.map).node.removePrice
    goldBefore, deckBefore = ui.run.gold, #ui.run.deck
    assert(click('shopView/removal'))
    assert(shown('pickerView') and not shown('shopView'))
    assert(click('pickerView/card1') and click('confirm'))
    assert(ui.run.gold == goldBefore - removePrice and #ui.run.deck == deckBefore - 1, 'removal must charge and remove 1 card')
    assert(shown('shopView') and get('shopView/removalPrice/value').text == '已使用')

    -- Close shelf -> back to room -> leave shop
    assert(click('back'))
    assert(not shown('shopView') and not ui.run.nodeFlow.complete)
    ui:update(0.7)
    assert(click('back') and ui.run.nodeFlow.complete, 'second back click must leave shop')
end

-- 2. Formal Camp: AbyssNodeCampScene on-demand loading, v25CampTitle vs result, digReward & rareCampPage v25Breath toggle
do
    local ui, _, get, shown, click = setup('camp', function(run)
        run.hp = 20
        run.relics[#run.relics + 1] = 'shovel'
        run.relics[#run.relics + 1] = 'girya'
    end, { enhancedRooms = true })

    local campSceneMount = get('campView/v25CampScene/roomMaterial')
    assert(#campSceneMount:GetChildren() == 1, 'AbyssNodeCampScene must instantiate when campView is active')
    assert(#get('shopRoom/roomMaterial'):GetChildren() == 0, 'shopRoom must stay unloaded during camp')

    local rest, forge = get('campView/rest'), get('campView/forge')
    local campTitle = get('campView/v25CampTitle')
    assert(campTitle.visible, 'v25CampTitle should be visible on camp home')
    assert(rest:GetChild('v25Breath').visible and not rest:GetChild('icon').visible, 'home rest tile shows v25Breath and hides icon')

    -- referenceCamp hover works without referenceButtons
    sameRgb(rest:GetChild('border').imageColor, Theme.layout.nativeNode.camp.reference.restEdge)
    sameRgb(forge:GetChild('border').imageColor, Theme.layout.nativeNode.camp.reference.forgeEdge)
    assert(rest:GetChild('description').visible and not forge:GetChild('description').visible)
    forge:GetChild('hit'):emit('enter')
    assert(not rest:GetChild('description').visible and forge:GetChild('description').visible, 'forge hover must swap descriptions without referenceButtons')
    forge:GetChild('hit'):emit('exit')
    assert(rest:GetChild('description').visible and not forge:GetChild('description').visible)

    -- Switch to rareCampPage 2 (shovel + girya -> dig & lift)
    assert(get('confirm/label').text == '更多营地选项')
    assert(click('confirm'))
    assert(ui.rareCampPage == 2)
    assert(not rest:GetChild('v25Breath').visible and rest:GetChild('icon').visible,
        'rareCampPage > 1 reusing rest slot must hide v25Breath and restore icon')
    assert(campTitle.visible)

    -- Cycle back to home page 1
    assert(click('confirm'))
    assert(ui.rareCampPage == 1)
    assert(rest:GetChild('v25Breath').visible and not rest:GetChild('icon').visible,
        'returning to camp home must restore v25Breath and hide icon')

    -- Enter forge picker -> campView hides -> AbyssNodeCampScene unloads; back restores it
    assert(click('campView/forge'))
    assert(not shown('campView') and #campSceneMount:GetChildren() == 0, 'AbyssNodeCampScene must unload when leaving campView for forge picker')
    assert(click('back'))
    assert(shown('campView') and #campSceneMount:GetChildren() == 1, 'AbyssNodeCampScene must re-mount on returning to campView')

    -- Switch to rareCampPage 2 and Dig -> enters digReward -> v25Breath must stay hidden & icon visible
    assert(click('confirm'))
    assert(ui.rareCampPage == 2)
    assert(click('campView/rest')) -- dig
    assert(ui.run.nodeFlow.digReward ~= nil, 'dig should open digReward choice')
    assert(not rest:GetChild('v25Breath').visible and rest:GetChild('icon').visible,
        'digReward reusing rest slot must hide v25Breath and restore icon')
    assert(campTitle.visible and not get('campView/result').visible)

    -- Claim dig reward -> shows outcome result panel -> v25CampTitle must hide (no y=224 overlap)
    assert(click('campView/rest'))
    assert(get('campView/result').visible, 'camp result panel should be visible after claiming digReward')
    assert(not campTitle.visible, 'v25CampTitle must hide when campView/result is shown')
end

-- 3. Normal camp rest outcome hides v25CampTitle
do
    local ui, _, get, _, click = setup('camp', function(run) run.hp = 20 end, { enhancedRooms = true })
    assert(get('campView/v25CampTitle').visible)
    assert(click('campView/rest'))
    assert(get('campView/result').visible and get('campView/result/name').text == '休息完成')
    assert(not get('campView/v25CampTitle').visible, 'v25CampTitle must hide during rest outcome')
end

-- 4. Shop relic with lowcost iconArt (and atlas-only relic) sold -> reopen new shop restores iconArt & icon visibility
do
    local artRelic1, artRelic2 = 'blue_candle', 'strike_dummy'
    local plainRelic1, plainRelic2 = 'kunai', 'shuriken'
    assert(Theme.lowCostArt and Theme.lowCostArt.relic and Theme.lowCostArt.relic.assets[artRelic1], 'expected lowcost art for ' .. artRelic1)
    assert(Theme.lowCostArt.relic.assets[artRelic2], 'expected lowcost art for ' .. artRelic2)
    assert(Theme.lowCostArt.relic.assets[plainRelic1] == nil and Theme.lowCostArt.relic.assets[plainRelic2] == nil, 'expected atlas-only relics')

    local ui, _, get, shown, click = setup('shop', function(run)
        run.gold = 5000
        run.nodeFlow.relics[1].id, run.nodeFlow.relics[1].sold, run.nodeFlow.relics[1].unavailable = artRelic1, false, nil
        run.nodeFlow.relics[2].id, run.nodeFlow.relics[2].sold, run.nodeFlow.relics[2].unavailable = plainRelic1, false, nil
    end)
    assert(get('merchant/talk/hit').click())
    advanceShop(ui)
    assert(shown('shopView'))

    local relic1, relic2 = get('shopView/relic1'), get('shopView/relic2')
    local art1 = assert(relic1:GetChild('iconArt'), 'shopView/relic1 must carry iconArt pool')
    local art2 = assert(relic2:GetChild('iconArt'), 'shopView/relic2 must carry iconArt pool')
    assert(art1.visible and not relic1:GetChild('icon').visible, 'unsold lowcost-art relic must display iconArt')
    assert(relic2:GetChild('icon').visible and not art2.visible, 'unsold atlas relic must display icon')

    -- Buy both relics -> both icon and iconArt must be hidden without dark veil
    assert(click('shopView/relic1') and click('confirm'))
    assert(not relic1:GetChild('veil').visible and not relic1:GetChild('icon').visible and not art1.visible,
        'sold lowcost-art relic must hide both icon and iconArt')
    assert(click('shopView/relic2') and click('confirm'))
    assert(not relic2:GetChild('veil').visible and not relic2:GetChild('icon').visible and not art2.visible,
        'sold atlas relic must hide both icon and iconArt')

    -- Reopen a fresh shop on the same UI host -> unsold relics must restore iconArt and icon visibility
    local nextRun, nextMap = entered('shop', 43)
    nextRun.gold = 5000
    nextRun.nodeFlow.relics[1].id, nextRun.nodeFlow.relics[1].sold, nextRun.nodeFlow.relics[1].unavailable = artRelic2, false, nil
    nextRun.nodeFlow.relics[2].id, nextRun.nodeFlow.relics[2].sold, nextRun.nodeFlow.relics[2].unavailable = plainRelic2, false, nil
    ui.run, ui.map = nextRun, nextMap
    ui:render()
    assert(get('merchant/talk/hit').click())
    advanceShop(ui)
    assert(shown('shopView'))
    assert(art1.visible and not relic1:GetChild('icon').visible,
        'reopening new shop with unsold lowcost-art relic must restore iconArt visibility')
    assert(relic2:GetChild('icon').visible and not art2.visible,
        'reopening new shop with unsold atlas relic must restore icon visibility')
end

-- 5. Non-enhanced camp result for recall/toke must not show v25Breath on rest tile
do
    local ui, _, get = setup('camp', function(run) run.hp = 20 end, { enhancedRooms = false })
    local rest = get('campView/rest')
    assert(rest:GetChild('v25Breath').visible and not rest:GetChild('icon').visible)
    ui.run.nodeFlow.complete = true
    for _, choice in ipairs({ 'recall', 'toke' }) do
        ui.result = { run = ui.run, map = ui.map, nodeId = ui.run.nodeFlow.id, view = 'campView', choice = choice, text = 'done' }
        ui:render()
        assert(ui:holding())
        assert(not rest:GetChild('v25Breath').visible and rest:GetChild('icon').visible,
            'non-enhanced camp result for ' .. choice .. ' must hide v25Breath and show icon')
    end
    ui.result = { run = ui.run, map = ui.map, nodeId = ui.run.nodeFlow.id, view = 'campView', choice = 'rest', healed = 10 }
    ui:render()
    assert(ui:holding())
    assert(rest:GetChild('v25Breath').visible and not rest:GetChild('icon').visible,
        'non-enhanced camp result for rest must keep v25Breath')
end

print('WAVE2_SHOP_CAMP_FORMAL_PASS')
