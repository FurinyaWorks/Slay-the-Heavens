local H = dofile('tests/helpers/act2_event_ui.lua')

local function readOption(id, gold, slot)
    -- Cleric requires 35 gold on entry; the zero case tests a pending room.
    local entryGold = id == 'cleric' and math.max(gold, 35) or gold
    local run, map = H.fixture(id, nil, entryGold)
    run.gold = gold
    local ui, get, shown = H.setup(run, map)
    local key = 'eventView/option' .. slot
    local copy = get(key .. '/title').text
    if shown(key .. '/description') then
        copy = copy .. ' ' .. get(key .. '/description').text
    end
    assert(shown(key .. '/title'))
    return copy:gsub('<[^>]+>', ''), ui, key, run
end

local enabled, ui, key = readOption('cleric', 50, 2)
assert(ui.actions[key].enabled)
assert(enabled:find('支付 50 金币', 1, true))
assert(enabled:find('移除一张卡牌', 1, true))

for _, gold in ipairs({49, 0}) do
    local copy, ui, key, run = readOption('cleric', gold, 2)
    assert(not ui.actions[key].enabled)
    assert(copy:find('移除一张卡牌', 1, true), 'disabled Purify must explain its effect')
    assert(copy:find('还差 ' .. (50 - gold) .. ' 金币', 1, true))
    assert(utf8.len(copy) <= utf8.len(enabled))
    local cards = #run.deck
    local ok, reason = ui:press(key)
    assert(ok == false and reason == 'unavailable_action')
    assert(run.gold == gold and #run.deck == cards and ui.mode == 'main')
end

local beggar, ui, key = readOption('beggar', 74, 1)
assert(not ui.actions[key].enabled)
assert(beggar:find('支付75金币，然后选择移除一张卡牌。', 1, true))
assert(beggar:find('当前条件不足', 1, true))

print('CLERIC_PURIFY_UI_PASS')
