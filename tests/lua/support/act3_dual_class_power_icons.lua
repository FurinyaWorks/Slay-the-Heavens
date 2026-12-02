local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run = require('abyss_run')
local Theme = F.Theme
local Act4 = {enemies = {}, statuses = {}, cards = {}}
require('abyss_act4_enemies').register(Act4)

local function picture(control, id) control:SetImage('static', id) end
local function noop() end
local function statusKind(entry) return entry.kind end
local enemyView = require('abyss_monster_power_view').new(F.withMonsterActors({}), picture, noop, noop, noop, noop)
local playerView = require('abyss_battle_unit_view').new(picture, noop, noop, statusKind)
local root = F.control({name = 'root', size = {1280, 720}, children = F.Layout})
local hero = root:GetChild('stage'):GetChild('battlePanel'):GetChild('hero')
local enemyBox = F.control(F.Templates.AbyssMonsterActor)
local enemyChip = dofile('tests/lua/support/monster_power_control_fixture.lua')
local layout = {sourceScale = 1, healthX = 0, hitWidth = 200, healthHeight = 20, healthY = 0}

local function checkPowers(battle, class)
    local ids = {}
    -- The combat catalog includes Lua-registered foes and all powers available
    -- through the class's cards, cross-class rewards, relics, potions and orbs.
    for id in pairs(battle.catalog.statuses) do
        if not Act4.statuses[id] then ids[#ids + 1] = id end
    end
    table.sort(ids)

    -- The Bomb registers numbered powers dynamically rather than in the catalog.
    local bomb = 'colorless_bomb_2'
    table.insert(ids, bomb)
    local definitions = require('abyss_copy').copy(battle.catalog.statuses)
    definitions[bomb] = {name = 'Bomb', kind = 'buff', stack = 'duration', decay = 'none'}
    local player = {id = 'player', hp = 80, maxHp = 80, block = 0, statusDefinitions = definitions}
    local enemy = {id = 'enemy', definitionId = 'jaw_worm', statusDefinitions = definitions}
    local missing = {}
    for _, id in ipairs(ids) do
        -- Populate one real status entry at a time so overflow cannot hide it.
        player.statuses, enemy.statuses, enemy.powerOrder = {[id] = 1}, {[id] = 1}, {id}
        enemyView:render(enemyBox, 1, enemy, layout)
        playerView(hero, player, 100, Theme.icon.hp, 160)
        local expected = Theme.icon.status[id == bomb and 'colorless_bomb' or id]
        local enemyIcon = enemyChip(enemyBox, id):GetChild('icon')
        local playerIcon = hero:GetChild('statusRow'):GetChild('icon1')
        if not enemyIcon.visible or not playerIcon.visible or type(expected) ~= 'number'
            or expected == Theme.icon.intent.unknown or enemyIcon.imageId ~= expected or playerIcon.imageId ~= expected then
            missing[#missing + 1] = id
        end
    end
    enemyView:release(enemyBox)
    assert(#missing == 0, class .. ' missing native images: ' .. table.concat(missing, ', '))
    return #ids
end

local function checkOrbs(run)
    local kinds = {'lightning', 'frost', 'dark', 'plasma'}
    local battle = run.combat
    local orbs = require('abyss_orbs')
    orbs.gainSlots(battle, 1)
    -- Cracked Core already channeled the first Lightning.
    for i = 2, #kinds do orbs.channel(battle, kinds[i], F.Combat) end
    local describe = {orbNames = {}, kindNames = {}, statusKind = statusKind}
    for _, kind in ipairs(kinds) do describe.orbNames[kind] = kind end
    local content = require('abyss_battle_info_content').new({run = run}, describe)
    local card = content(run.data, F.Presentation, battle, {index = 0}, battle.player)
    local rows
    for _, section in ipairs(card.sections) do
        if section.rows[1].name:find('球位 ', 1, true) == 1 then rows = section.rows end
    end
    assert(rows and #rows == 1 + #kinds, 'missing orb detail rows')
    local seen = {[Theme.icon.intent.unknown] = true, [Theme.icon.cardArt.power] = true}
    for i, kind in ipairs(kinds) do
        local row = rows[i + 1]
        assert(row.name == i .. ' · ' .. kind, 'incorrect orb order')
        assert(type(row.icon) == 'number' and not seen[row.icon], 'missing distinct orb image: ' .. kind)
        seen[row.icon] = true
    end
end

for _, class in ipairs({'ironclad', 'defect'}) do
    local run = Run.new(F.Data, '42', {character = class, experimental = true, campaign = true})
    assert(Run.startCombat(run, 'raven_adept_solo'))
    local count = checkPowers(run.combat, class)
    if class == 'defect' then checkOrbs(run) end
    print(class .. ': ' .. count .. ' native power icons' .. (class == 'defect' and ' and 4 orb icons' or ''))
end
