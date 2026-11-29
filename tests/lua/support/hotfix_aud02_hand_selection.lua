local H = dofile('tests/lua/support/battle_gesture_fixture.lua')
local previews, sameText, renders = 0, 0, 0
local preview = H.F.Combat.cardPreview
H.F.Combat.cardPreview = function(...)
    previews = previews + 1
    return preview(...)
end

local function watchText(control)
    local prior, value = getmetatable(control), control.text
    rawset(control, 'text', nil)
    setmetatable(control, {
        __index = function(self, key)
            if key == 'text' then return value end
            return prior.__index(self, key)
        end,
        __newindex = function(self, key, nextValue)
            if key ~= 'text' then return prior.__newindex(self, key, nextValue) end
            if value == nextValue then sameText = sameText + 1 end
            value = nextValue
        end,
    })
end

local clean = true
for _, count in ipairs({5, 10}) do
    local deck = {}
    for i = 1, count do deck[i] = 'strike' end
    local host, ui, panel, _, tap = H.setup(deck)
    local battle = host.run.combat
    while #battle.hand < count do table.insert(battle.hand, table.remove(battle.draw)) end
    ui:render()
    local render = ui.render
    function ui:render(...) renders = renders + 1; return render(self, ...) end
    for i = 1, count do
        local card = panel:GetChild('card' .. i)
        for _, name in ipairs({'name', 'type', 'cost', 'label'}) do watchText(card:GetChild(name)) end
    end
    for i, slot in ipairs({1, 2, 2}) do
        previews, sameText, renders = 0, 0, 0
        tap('card' .. slot, i)
        local selected = i < 3 and battle.hand[slot].uid or nil
        assert(ui.selected == selected and battle.energy == 3 and #battle.hand == count)
        assert(panel:GetChild('playArea').visible == (selected ~= nil))
        assert(H.F.actorControl(panel,'enemy1'):GetChild('targetH1_1').visible == (selected ~= nil))
        for s = 1, count do
            assert(panel:GetChild('card' .. s):GetChild('glow').visible == (battle.hand[s].uid == selected))
        end
        print(('AUD02 hand=%d action=%d full=%d previews=%d same_text=%d'):format(count, i, renders, previews, sameText))
        clean = clean and renders == 0 and previews == 0 and sameText == 0
    end
    local instance=battle.hand[2]
    local title=panel:GetChild('card2'):GetChild('name')
    local original=title.text
    assert(H.F.Combat.upgrade(battle,instance))
    ui:playSlot(2)
    local incremental=title.text
    ui:render()
    assert(incremental~=original and incremental==title.text, 'stable UID retained obsolete upgrade')
    instance.costForTurn=0
    ui:playSlot(2)
    assert(panel:GetChild('card2'):GetChild('cost').text=='0', 'stable UID retained obsolete cost')
    local display=require('abyss_card_display')
    local id=battle.hand[1].cardId
    local metadata={cardId=id,runtime=true}
    local prior=ui.presentation[id].nativeArt
    display.bindNativeAssets(ui.presentation,{[id]=metadata})
    renders=0
    ui:playSlot(1)
    assert(renders>0,'rebound native art skipped its full projection')
    ui.presentation[id].nativeArt=prior
    -- A real rebind must publish the replacement face and hand geometry.
    battle.hand[1],battle.hand[2]=battle.hand[2],battle.hand[1]
    renders=0
    ui:playSlot(1)
    assert(renders>0 and ui.selected==battle.hand[1].uid, 'rebound hand skipped its full projection')
end
assert(clean, 'pure selection recomputed card previews or repainted the hand')
print('HOTFIX_AUD02_PASS')
