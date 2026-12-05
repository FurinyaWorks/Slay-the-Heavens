package.path = "src/lua/?.lua;build/lua/?.lua;" .. package.path
local Feedback = require("abyss_feedback")
local Combat = require("abyss_combat")
local Events = require("abyss_events")
local Data = require("abyss_data")
local Theme = require("abyss_theme")
local Presentation = require("abyss_presentation")
local NativeFixture=dofile('tests/lua/support/game_ui_fixture.lua')
local T, S = Theme.motion, Theme.space

-- Drives the production adapter against the generated native tree with a recording audio spy.
local images = 0
local function control(definition)
    local c = { name = definition.name, visible = definition.visible ~= false, children = {}, text = "", x = 0, y = 0,
        localScaleX = 1, localScaleY = 1 }
    for _, entry in ipairs(definition.children or {}) do c.children[entry.name] = control(entry) end
    function c:GetChild(key) return assert(self.children[key], "unknown control " .. self.name .. "/" .. key) end
    function c:SetVisible(value) assert(type(value) == "boolean") self.visible = value end
    function c:SetAnchoredPosition(x, y) self.x, self.y = x, y end
    function c:SetLocalScale(x, y) self.localScaleX, self.localScaleY = x, y end
    function c:SetImage(source, id) assert(source == "static" and type(id) == "number") images = images + 1 self.imageId = id end
    function c:SetAsLastSibling() end
    return c
end
local function find(entries, name)
    for _, entry in ipairs(entries) do
        if entry.name == name then return entry end
        local found = find(entry.children or {}, name)
        if found then return found end
    end
end
local function harness(deck, enemies, prepare)
    local stage = control(assert(find(require("abyss_ui_layout"), "battlePanel")))
    local h = {stage = stage, sounds = {}, completed = {}}
    h.battle = Combat.new(Data, {deck = deck, enemies = enemies, seed = 11})
    local platform={imageSource='static',monsterActors=NativeFixture.monsterActors(),nativeMonsterArtEnabled=false,
        color=function(r,g,b,a)return {r=r,g=g,b=b,a=a}end,sound=function(cue)h.sounds[#h.sounds+1]=cue end}
    local manager=require('abyss_monster_surfaces').new(stage,platform)
    h.manager=manager
    manager:select(require('abyss_battle_enemy_view').slots(h.battle),h.battle)
    h.actorBoxes={}
    manager:each(function(box,_,entry)
        h.actorBoxes[entry.index]=box;box:SetVisible(true)
        local function record(c)
            local original=c.SetImage
            function c:SetImage(...)images=images+1;return original(self,...)end
            for _,child in pairs(c.children)do record(child)end
        end
        record(box)
    end)
    function h.actor(name)return name=='hero' and stage:GetChild(name) or assert(h.actorBoxes[tonumber(name:match('^enemy(%d+)$'))])end
    h.feedback = Feedback.new(stage,platform,function()end,
        function(failure) h.completed[#h.completed + 1] = failure or "ok" end)
    if prepare then
        local original = {}
        for i, enemy in ipairs(h.battle.enemies) do original[i] = enemy.intents end
        prepare(h.battle)
        -- Custom feedback-only intents must not retain an unrelated production policy.
        for i, enemy in ipairs(h.battle.enemies) do
            if enemy.intents ~= original[i] then enemy.ai, enemy.intentIndex = nil, 1 end
        end
    end
    function h.run(command)
        local before, first = Events.frame(h.battle), #h.battle.events + 1
        assert(command(h.battle))
        h.feedback:begin(before, h.battle, first, Presentation, {0, -200})
    end
    function h.play(target) h.run(function(s) return Combat.play(s, s.hand[1].uid, target or 1) end) end
    -- Advance in small frames until a step matches; returns frames spent and their total time.
    function h.until_(match, allowEnd)
        local dt = 0.01
        local frames, time = 0, 0
        for _ = 1, 2000 do
            local entry = h.feedback.current
            if entry and match(entry) then return frames, time end
            if not h.feedback.busy then
                if allowEnd then return frames, time end
                error("queue ended before match")
            end
            h.feedback:update(dt) frames, time = frames + 1, time + dt
        end
        error("never matched")
    end
    function h.drain(each)
        for _ = 1, 4000 do
            if not h.feedback.busy and next(h.feedback.effects) == nil and next(h.feedback.poses) == nil and next(h.feedback.dying) == nil then return end
            h.feedback:update(0.01) if each then each() end
        end
        error("feedback never settled")
    end
    function h.portrait(name) return h.actor(name):GetChild("portrait") end
    function h.part(name, part) return h.actor(name):GetChild(part) end
    return h
end
local function kind(k) return function(entry) return entry.kind == k end end
local function near(a, b) return math.abs(a - b) < 1e-6 end
local function intent(effects, id) return {{id = id or "scripted", kind = "attack", effects = effects}} end
local function count(list, value) local c = 0 for _, v in ipairs(list) do if v == value then c = c + 1 end end return c end
local tests, failed = 0, 0
local function test(name, fn)
    tests = tests + 1
    local ok, err = pcall(fn)
    if not ok then failed = failed + 1 end
    print((ok and "ok" or "not ok") .. " feedback_block_break " .. tests .. " - " .. name .. (ok and "" or ": " .. tostring(err)))
end
local function blockedEnemy(block, hp)
    return function(s) s.enemies[1].block, s.enemies[1].hp, s.enemies[1].maxHp = block, hp or 40, 40 end
end
local function contact(h)
    h.play() h.until_(kind("damage"))
    local d = h.feedback.current.detail
    return d, h.sounds[#h.sounds]
end

test("a hit that breaks through enemy block plays exactly one shatter cue and no hit cue", function()
    local h = harness({"strike"}, {"jaw_worm"}, blockedEnemy(2))
    local d, cue = contact(h)
    assert((d.blocked or 0) > 0 and (d.amount or 0) > 0, "fixture must break block with damage left over")
    assert(cue == "block_break", cue)
    h.drain()
    assert(count(h.sounds, "block_break") == 1 and count(h.sounds, "hit") == 0 and count(h.sounds, "hit_heavy") == 0)
    assert(Theme.sound.block_break == 40201, "the cue resolves through the presentation theme registry")
end)

test("fully absorbed and unblocked hits keep their previous cues", function()
    local h = harness({"strike"}, {"jaw_worm"}, blockedEnemy(30))
    local d, cue = contact(h)
    assert((d.blocked or 0) > 0 and (d.amount or 0) == 0 and cue == "block_hit", cue)
    h.drain() assert(count(h.sounds, "block_break") == 0)
    local plain = harness({"strike"}, {"jaw_worm"})
    local _, plainCue = contact(plain)
    assert(plainCue == "hit", plainCue)
end)

test("a heavy hit through block is still one shatter cue; the heavy visual weight is unchanged", function()
    local h = harness({"bludgeon"}, {"jaw_worm"}, function(s) s.enemies[1].block, s.enemies[1].hp, s.enemies[1].maxHp = 5, 80, 80 end)
    local d, cue = contact(h)
    assert((d.blocked or 0) > 0 and (d.amount or 0) > 0 and cue == "block_break", cue)
    local impact = h.part("enemy1", "impact")
    assert(impact.visible and near(impact.localScaleX, impact.localScaleY), "heavy burst visuals are untouched")
    h.drain()
    assert(count(h.sounds, "hit_heavy") == 0)
end)

test("the traveler keeps the hurt cue when enemy damage breaks through its block", function()
    local h = harness({"strike"}, {"jaw_worm"}, function(s) s.player.block = 2 s.enemies[1].intents = intent({{op = "damage", value = 9}}) end)
    h.run(Combat.endTurn) h.until_(kind("damage"))
    assert(h.sounds[#h.sounds] == "hurt")
    h.drain() assert(count(h.sounds, "block_break") == 0)
end)

assert(failed == 0, failed .. " feedback block break tests failed")
print("LUA_FEEDBACK_BLOCK_BREAK_PASS " .. tests)
