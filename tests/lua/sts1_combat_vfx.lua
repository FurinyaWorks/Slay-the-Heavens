local Vfx = require('abyss_combat_vfx')
local function close(a, b)
    assert(math.abs(a - b) < 1e-8, tostring(a) .. ' ~= ' .. tostring(b))
end
local function ink(value, rgb, alpha)
    assert(value[1] * 65536 + value[2] * 256 + value[3] == rgb)
    if alpha then assert(value[4] == alpha, tostring(value[4])) end
end
local dead, calls = false, 0
local function native()
    assert(not dead, 'native proxy used after destruction')
    calls = calls + 1
end
local function create(name)
    local c = {name=name, children={}, active=false, visible=false}
    function c:GetChild(key) native() return assert(self.children[key], key) end
    function c:SetActive(value) native() self.active = value end
    function c:SetVisible(value) native() self.visible = value end
    function c:SetAnchoredPosition(x, y) native() self.x, self.y = x, y end
    function c:SetLocalScale(x, y) native() self.sx, self.sy = x, y end
    return setmetatable(c, {__newindex=function(t,k,v) native() rawset(t,k,v) end})
end
local root = create('vfxLayer')
local function pool(name, prefix, count, parts)
    local p = create(name)
    root.children[name] = p
    for i = 1, count do
        local key = prefix .. (name == 'vfxAoe' and '' or i)
        local c = create(key)
        p.children[key] = c
        for _, part in ipairs(parts or {}) do c.children[part] = create(part) end
    end
    return p.children
end
local impacts = pool('vfxImpacts', 'impact', 4, {'slash','core','ring'})
local area = pool('vfxAoe', 'sweep', 1, {'band','glow'}).sweep
local shards = pool('vfxShards', 'shard', 12)
local numbers = pool('vfxNumbers', 'num', 8)
local bolts = pool('vfxBolts', 'bolt', 3, {'streak','halo'})
local function count(poolControls)
    local total = 0
    for _, control in pairs(poolControls) do
        if control.active then total = total + 1 end
    end
    return total
end
local vfx = Vfx.new({color=function(...) return {...} end}, 64)
local function reset()
    vfx:reset()
    assert(not root.active and not root.visible and not vfx.root and next(vfx.slots) == nil)
    vfx.root = root
end
reset()
local idle = calls
vfx:update(1)
assert(calls == idle)
local palette = {
    {'slash_light', 0.18, 0xFFF4D2, 0xFFAE48, nil, 0.58, 1.32, 0},
    {'slash_heavy', 0.28, 0xFFFFFF, 0xFF7844, 0xFFB84D, 0.95, 1.95, 4},
    {'blunt', 0.30, 0xFFFFFF, 0xFFF0B4, 0xE89428, 1.02, 2.02, 4},
    {'lightning', 0.24, 0xFFF8CC, 0x7CF0FF, 0xFFE470, 0.64, 1.36, 0},
    {'frost', 0.28, 0xE8F8FF, 0xD9F6FF, 0x7CCBFF, 0.64, 1.26, 4},
    {'dark', 0.30, 0xF2D6FF, 0xBE70FF, 0x9B5DE5, 0.78, 1.42, 4},
}
for _, row in ipairs(palette) do
    reset()
    vfx:spawnImpact(12, 34, row[1])
    local hit, slash, core, ring = impacts.impact1, impacts.impact1:GetChild('slash'),
        impacts.impact1:GetChild('core'), impacts.impact1:GetChild('ring')
    assert(root.active and root.visible and hit.active and hit.x == 12 and hit.y == 34)
    assert(count(shards) == row[8])
    ink(core.imageColor, row[3])
    assert(slash.visible == (row[4] ~= nil) and ring.visible == (row[5] ~= nil))
    if row[4] then ink(slash.imageColor, row[4], 255) close(slash.sx, row[6]) end
    if row[5] then ink(ring.imageColor, row[5], 255) end
    if row[1] == 'frost' then ink(shards.shard1.imageColor, 0x7CCBFF, 255) end
    vfx:update(row[2] / 2)
    if row[4] then close(slash.sx, row[6] + (row[7] - row[6]) * 0.875) end
    vfx:update(row[2] * 0.25)
    assert(core.imageColor[4] <= math.floor(255 * 0.25 / 0.45) + 1)
    vfx:update(row[2] * 0.25 + 1e-9)
    assert(not root.active and not hit.active and count(shards) == 0)
end
reset()
vfx:spawnAoe('slash_light')
close(area.x, -240)
ink(area:GetChild('band').imageColor, 0xFFE199, 255)
ink(area:GetChild('glow').imageColor, 0xFF7B3B)
vfx:update(0.14)
close(area.x, 140)
assert(area.y > 64, 'curved AoE sweep must arc above laneY at mid-flight')
vfx:update(0.14 + 1e-9)
assert(not root.active)
vfx:spawnAoe('lightning')
ink(area:GetChild('band').imageColor, 0x6CE5FF, 255)
vfx:spawnBolt(-200, 120, 220, 64, 'lightning', 0.22)
assert(count(bolts) == 1)

reset()
vfx:spawnBlockBreak(20, 30)
assert(count(shards) == 6 and count(impacts) == 1)
vfx:update(0.35)
for i, angle in ipairs({-145, -110, -75, -45, -20, 15}) do
    local s = shards['shard' .. i]
    local speed = 180 + 28 * (i - 1)
    close(s.x, 20 + speed * math.cos(math.rad(angle)) * 0.35)
    close(s.y, 30 - speed * math.sin(math.rad(angle)) * 0.35 - 340 * 0.35^2)
    close(s.localRotationZ, angle + (240 + 36 * (i - 1)) * 0.35)
    ink(s.imageColor, ({0x7CCBFF, 0xD9F2FF, 0x4A90D9})[(i - 1) % 3 + 1], 207)
end
vfx:update(0.13)
assert(not root.active)

reset()
for _, case in ipairs({
    {'-12','hp_damage',0xFF5247}, {'格挡','block_absorbed',0x6FD0FF},
    {'破防!','block_broken',0xFFD166}, {'+8','heal',0x6BE675}, {'+5','block_gain',0x7CCBFF},
}) do
    vfx:spawnNumber(10, 20, case[1], case[2])
    local label = numbers['num' .. (vfx.numberIndex - 1)]
    assert(label.text == case[1])
    close(label.sx, 1.45)
    ink(label.fontColor, case[3], 255)
end
vfx:update(0.05)
for i, vx in ipairs({55, -55, 90, -90}) do
    local label = numbers['num' .. i]
    close(label.x, 10 + vx * 0.05)
    close(label.y, 20 + 165 * 0.05 - 210 * 0.05^2)
    close(label.sx, 1.225)
end
vfx:update(0.56)
close(numbers.num1.sx, 1)
ink(numbers.num1.fontColor, 0xFF5247, 127)
vfx:spawnNumber(10, 20, '-1', 'hp_damage')
vfx:update(0.05)
close(numbers.num6.x, 10 + 55 * 0.05)

for _, case in ipairs({{1,false,5,0.16},{9,false,5,0.16},{10,false,9,0.22},{19,false,9,0.22},
    {20,false,14,0.30},{1,true,14,0.30}}) do
    reset()
    vfx:shake(case[1], case[2])
    vfx:spawnImpact(0, 0, 'slash_light')
    vfx:update(0.03)
    local x, y = vfx:offset(false)
    local amplitude = case[3] * (1 - 0.03 / case[4])^2
    close(x, amplitude * math.sin(0.03 * 95))
    close(y, amplitude * 0.65 * math.cos(0.03 * 78))
    x, y = vfx:offset(true)
    assert(x == 0 and y == 0 and impacts.impact1:GetChild('core').visible)
    vfx:update(case[4] - 0.03 + 1e-9)
    x, y = vfx:offset(false)
    assert(x == 0 and y == 0)
end
assert(Vfx.hitstop(14, false) == 0)
assert(Vfx.hitstop(15, false) == 0.045 and Vfx.hitstop(0, true) == 0.045)

reset()
for i = 1, 30 do
    vfx:spawnImpact(i, 0, 'slash_heavy')
    vfx:spawnNumber(i, 0, tostring(i), 'hp_damage')
    vfx:spawnAoe('slash_light')
end
assert(count(impacts) == 4 and count(shards) == 12 and count(numbers) == 8)
assert(numbers.num6.text == '30' and impacts.impact2.x == 30)
vfx:update(0.72)
assert(not root.active and count(impacts) == 0 and count(numbers) == 0)
vfx:spawnImpact(0, 0, 'blunt')
vfx:shake(20, false)
dead = true
local before = calls
vfx:onEngineDestroy()
vfx:reset()
vfx:update(1)
vfx:spawnImpact(0, 0, 'blunt')
assert(calls == before and not vfx.root and not vfx.live and not vfx.shaker and next(vfx.slots) == nil)

-- Play actual committed damage frames through the feedback adapter on the built tree.
local Fixture = dofile('tests/lua/support/game_ui_fixture.lua')
local Events = require('abyss_events')
local Feedback = require('abyss_feedback')
local EnemyView = require('abyss_battle_enemy_view')
local function fixtureBlock(block, broken)
    local canvas = Fixture.control({children=Fixture.Layout})
    local stage = Fixture.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    local layer = stage:GetChild('feedback'):GetChild('vfxLayer')
    local function activate(c, value)
        c.active = value
    end
    local function enableActive(c)
        c.SetActive = activate
        c.active = c.visible
        for _, child in pairs(c.children) do enableActive(child) end
    end
    enableActive(layer)
    local battle = Fixture.Combat.new(Fixture.Data, {deck={'strike'}, enemies={'jaw_worm'}})
    battle.enemies[1].block = block
    local platform = Fixture.withMonsterActors({imageSource='static', color=function(...) return {...} end})
    local manager = require('abyss_monster_surfaces').new(stage, platform)
    manager:select(EnemyView.slots(battle), battle)
    local feedback = Feedback.new(stage, platform, function() end, function(failure) assert(not failure, failure) end)
    local initial, first = Events.frame(battle), #battle.events + 1
    assert(Fixture.Combat.play(battle, battle.hand[1].uid, 1))
    feedback:begin(initial, battle, first, Fixture.Presentation, {0,-200})
    for _ = 1, 200 do
        if feedback.current and feedback.current.kind == 'damage' then break end
        feedback:update(0.01)
    end
    assert(feedback.current.kind == 'damage' and layer.active)
    local effect = feedback.effects[battle.enemies[1].id]
    assert(effect.stop == (broken and 0.045 or 0) and effect.age == 0)
    assert(count(layer:GetChild('vfxShards').children) == (broken and 6 or 0))
    local label = layer:GetChild('vfxNumbers'):GetChild('num1')
    assert(label.text == (broken and '破防!' or '格挡'))
    local sx = stage.anchoredPositionY
    assert(sx ~= 0)
    feedback.reducedMotion = true
    feedback:update(0.02)
    assert(stage.anchoredPositionX == 0 and stage.anchoredPositionY == 0 and layer.active)
    assert(effect.age < 0.045 and label.anchoredPositionY > 0)
    for _ = 1, 100 do feedback:update(0.01) end
    assert(not layer.active and not layer.visible)
end
fixtureBlock(6, true)
fixtureBlock(7, false)
print('STS1 combat VFX passed')
