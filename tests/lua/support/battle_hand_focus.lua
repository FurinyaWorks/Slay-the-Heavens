local H = dofile('tests/lua/support/battle_gesture_fixture.lua')
local Theme = H.F.Theme
local failed, executed = 0, 0
local function test(id, name, run)
    if ABYSS_MUTATION_CASE and ABYSS_MUTATION_CASE ~= id then return end
    executed = executed + 1
    local ok, reason = pcall(run)
    print((ok and 'PASS ' or 'FAIL ') .. name .. (ok and '' or ': ' .. tostring(reason)))
    if not ok then failed = failed + 1 end
end

local function colour(c) return c and table.concat({c.r,c.g,c.b,c.a}, ',') end
local function enableCardHelp(ui)
    local presentation = H.F.Combat.copy(ui.presentation)
    local text = string.rep('测试一段完整正文。', 10)
    presentation.defend.text, presentation.defend.combatText = text, text
    ui:setData(ui.data, presentation)
    ui:render()
end

local function fixture(deck)
    local host, ui, panel, event, tap, drain = H.setup(deck or {'defend','defend','defend','defend','defend','defend'})
    host:update(10)
    local function box(slot) return panel:GetChild('card' .. slot) end
    local function glow(slot) return box(slot):GetChild('glow').visible end
    local function rim(slot)
        local edge = box(slot):GetChild('nativePlayableRim'):GetChild('softEdge'):GetChild('vertical')
        local c = edge.imageColor
        return colour(c)
    end
    return host, ui, panel, event, tap, drain, box, glow, rim
end

test('hover-leave', 'hover leave clears highlight projected by a full render', function()
    local _, ui, _, event, _, _, box, glow = fixture()
    local function border() return colour(box(1):GetChild('border').imageColor) end
    local normal = border()
    event('card1','enter',1)
    ui:render(true) -- A host redraw can occur while a pointer legitimately hovers.
    assert(glow(1) and ui.hover == 1)
    event('card1','exit',1)
    assert(not glow(1) and ui.hover == nil and border() == normal, 'old hover material stayed on card A')
end)

test('fresh-press', 'fresh press clears old hover before any drag or click', function()
    if Theme.presentationProfile ~= 'official-assets-first' then return end
    local _, ui, _, event, _, _, box, glow = fixture()
    event('card1','enter',1)
    assert(glow(1))
    event('card2','down',2)
    assert(ui.gesture and ui.hover == nil and not glow(1), 'retired hover stayed drawn on card A')
end)

test('passive-help', 'fresh press clears hover when passive card help closes on Down', function()
    if Theme.presentationProfile ~= 'official-assets-first' then return end
    local host, ui, _, event, _, _, _, glow = fixture()
    enableCardHelp(ui)
    event('card1','enter',1)
    host:update(10)
    assert(ui.info and ui.info.transient and glow(1))
    event('card2','down',2)
    assert(ui.gesture and ui.info == nil and ui.hover == nil and not glow(1), 'closed help left its hover drawn')
end)

test('drag-switch', 'A to dragged B immediately clears A selected rim and pose without a full battle render', function()
    if Theme.presentationProfile ~= 'official-assets-first' then return end
    local host, ui, panel, event, tap, _, box, glow, rim = fixture()
    local normal = rim(1)
    assert(normal and #normal > 0, 'official static rim colour missing')
    tap('card1',1)
    assert(glow(1) and rim(1) ~= normal)
    local renders, render = 0, ui.render
    function ui:render(...) renders = renders + 1; return render(self,...) end
    event('card2','down',2)
    event('card2','drag',2,0,0)
    assert(ui.selected == host.run.combat.hand[2].uid and panel:GetChild('dragLayer').visible)
    assert(rim(1) == normal and not glow(1), 'A retained its selected rim or glow after B took ownership')
    assert(renders == 0, 'routine focus switch repainted the whole battle')
    host:update(10)
    assert(box(1).scale[1] == 1, 'A retained its lifted target')
    event('dragLayer','up',2,700,350)
    event('card2','click',2)
    assert(not ui.gesture and not ui.selected and not panel:GetChild('dragLayer').visible)
    assert(not glow(1) and not glow(2) and host.run.combat.energy == 3)
end)

test('play-and-draw', 'A to B play resolves draw and reused slots without reviving old callbacks', function()
    local host, ui, _, event, tap, drain, box, glow = fixture({
        'defend','shrug_it_off','defend','defend','shrug_it_off','defend'
    })
    local battle = host.run.combat
    -- Use the actual committed draw action. The fixture deck order comes from
    -- its seeded shuffle, so find B and put it immediately after A.
    for slot,instance in ipairs(battle.hand) do
        if instance.cardId=='shrug_it_off' then
            if slot==1 then battle.hand[1],battle.hand[2]=battle.hand[2],instance
            else battle.hand[slot],battle.hand[2]=battle.hand[2],instance end
            break
        end
    end
    ui:render()
    local a,b = battle.hand[1].uid,battle.hand[2].uid
    assert(battle.hand[2].cardId == 'shrug_it_off' and #battle.draw == 1)
    local drawn = battle.draw[1].uid
    tap('card1',1)
    event('playArea','down',3);event('playArea','up',3)
    tap('card2',2)
    event('playArea','click',3)
    assert(battle.energy == 3 and ui.selected == b, 'old field callback confirmed B')
    tap('playArea',4)
    drain()
    assert(battle.energy == 2 and battle.player.block == 8 and battle.discard[1].uid == b and battle.hand[1].uid == a)
    local replacement = battle.hand[2].uid
    assert(replacement ~= b)
    assert(#battle.draw == 0 and battle.hand[5].uid == drawn)
    event('card2','click',2);event('playArea','click',4)
    host:update(10)
    assert(battle.energy == 2 and #battle.hand == 5 and ui.selected == nil)
    for slot = 1,#battle.hand do
        assert(not glow(slot) and box(slot).scale[1] == 1, 'resolved hand retained a highlight at slot '..slot)
    end
    event('card2','enter',5)
    assert(ui.hover == 2 and glow(2) and not ui.selected, 'valid new hover was suppressed')
    event('card2','exit',5)
    assert(not glow(2))
end)

test('interrupted-drag', 'interrupted moving capture clears selected chrome and invalidates its late release', function()
    local host, ui, panel, event, tap, _, _, glow, rim = fixture()
    local normal = Theme.presentationProfile == 'official-assets-first' and rim(1)
    event('card1','down',1);event('card1','drag',1,0,0)
    assert(ui.gesture and ui.selected and panel:GetChild('dragLayer').visible)
    event('dragLayer','down',1)
    assert(not ui.gesture and not ui.selected and not panel:GetChild('dragLayer').visible)
    assert(not glow(1) and (not normal or rim(1) == normal), 'retired capture kept its selected chrome')
    event('card1','up',1,0,0);event('card1','click',1)
    tap('card2',2)
    assert(ui.selected == host.run.combat.hand[2].uid and host.run.combat.energy == 3)
end)

test('replacement-slot', 'deferred hover help cannot bind to the replacement UID in a reused slot', function()
    local host, ui, _, event, _, _, _, glow = fixture()
    event('card2','enter',1)
    local battle = host.run.combat
    battle.hand[2],battle.hand[3] = battle.hand[3],battle.hand[2]
    ui:render()
    host:update(10)
    assert(ui.hover == nil and ui.info == nil and not glow(2), 'old help rebound to the replacement')
end)

test('help-retirement', 'deferred hover help stays retired when the original UID returns to its slot', function()
    local host, ui, _, event, _, _, _, glow = fixture()
    enableCardHelp(ui)
    event('card2','enter',1)
    local hand = host.run.combat.hand
    hand[2],hand[3] = hand[3],hand[2]
    ui:render()
    hand[2],hand[3] = hand[3],hand[2]
    ui:render()
    host:update(10)
    assert(ui.info == nil and not glow(2), 'old help revived when the original UID returned')
    event('card2','enter',1)
    host:update(10)
    assert(ui.info and ui.info.uid == hand[2].uid and glow(2), 'fresh hover help no longer opens')
end)

test('hover-reentry', 'nested hand render cannot leave chrome on a slot rebound during hover paint', function()
    if Theme.presentationProfile ~= 'official-assets-first' then return end
    local host, ui, _, event, _, _, box, glow, rim = fixture()
    local hand = host.run.combat.hand
    local normal = rim(1)
    local card = box(1)
    local position = card.SetAnchoredPosition
    local rebound = false
    function card:SetAnchoredPosition(...)
        position(self,...)
        if rebound then return end
        rebound = true
        hand[1],hand[2] = hand[2],hand[1]
        ui:render(true)
    end
    event('card1','enter',1)
    assert(rebound and ui.hover == nil and not glow(1) and not glow(2) and rim(1) == normal,
        'older hover paint won after a nested hand render rebound the slot')
end)

test('drag-reentry', 'nested hand render keeps replacement content when retiring a drag', function()
    if Theme.presentationProfile ~= 'official-assets-first' then return end
    local host, ui, _, event, _, _, box = fixture({'defend','shrug_it_off'})
    local hand = host.run.combat.hand
    local card = box(1)
    local replacement = box(2):GetChild('name').text
    assert(replacement ~= card:GetChild('name').text)
    event('card1','down',1);event('card1','drag',1,0,0)
    assert(ui.gesture and ui.gesture.moving)
    local visible = card.SetVisible
    local rebound = false
    function card:SetVisible(...)
        visible(self,...)
        if rebound then return end
        rebound = true
        hand[1],hand[2] = hand[2],hand[1]
        ui:render(true)
    end
    event('dragLayer','down',1)
    assert(rebound and card:GetChild('name').text == replacement, 'retired drag repainted a rebound slot')
end)

test('battle-reentry', 'nested render to a replacement combat retains only replacement hand poses', function()
    local host, ui, _, _, _, _, box = fixture()
    local nextCombat = H.F.Combat.new(H.F.Data,{deck={'shrug_it_off'},enemies={'raven_adept'}})
    local uid = nextCombat.hand[1].uid + 100
    nextCombat.hand[1].uid = uid
    local card = box(1)
    local position = card.SetAnchoredPosition
    local paints = 0
    function card:SetAnchoredPosition(...)
        position(self,...)
        paints = paints + 1
        if paints ~= 2 then return end
        host.run.combat = nextCombat
        ui:render(true)
    end
    ui:render(true)
    assert(host.run.combat == nextCombat and ui.cardPositions[uid])
    for key in pairs(ui.cardPositions) do
        assert(key == uid, 'old hand pose survived replacement combat')
    end
    assert(not box(2).visible, 'old hand slot survived replacement combat')
end)

assert(executed == (ABYSS_MUTATION_CASE and 1 or 11), 'hand focus fixture selection did not run the expected cases')
assert(failed == 0, failed .. ' hand focus regressions')
print('BATTLE_HAND_FOCUS_PASS')
