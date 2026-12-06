-- Run with the generated content directory and src/lua on package.path.
-- Every catalogue intent is forced once; execution and hit receipts still use the production endTurn.
local Session = require("app.session")
local Commands = require("app.commands")
local Enemies = require("content.data_enemies")
local Actor = require("domain.actor")
local function command(s, op, payload)
    local ok, why = Commands.dispatch(s, op, payload or {})
    assert(ok, op .. ": " .. tostring(why))
end
local function encounter(ids, act)
    local s = Session.new({seed = 1984})
    command(s, "startRun", {seed = "1984", characterId = "geo_traveler"})
    command(s, "startBattle", {enemies=ids, act=act})
    return s
end
local function selectMove(enemy, wanted)
    for i, intent in ipairs(enemy.intents) do
        if intent.id == wanted then enemy.intentIndex = i; return end
    end
    error("Unknown test intent " .. tostring(wanted))
end
local function receipts(s, source)
    local found, count, total = nil, 0, 0
    for _, cue in ipairs(s.vfxQueue) do
        if cue.enemyStyle and cue.sourceId == source and cue.targetId == s.battle.player.id then
            found, count, total = cue, count + cue.hitCount, total + cue.amount
        end
    end
    return found, count, total
end
local enemyCount, attackCount, passiveCount = 0, 0, 0
local ids = {}
for key in pairs(Enemies.byId) do ids[#ids + 1] = key end
table.sort(ids)
for _, id in ipairs(ids) do
    local def = Enemies.byId[id]
    enemyCount = enemyCount + 1
    for _, move in ipairs(def.intents) do
        local s = encounter({id}, def.act)
        local b, enemy = s.battle, s.battle.enemies[1]
        selectMove(enemy, move.id)
        if id == "exploder" and move.id == "wait" then
            Actor.reduceStatus(b, enemy, "explosive", 2)
        end
        local start = #b.events
        command(s, "endTurn")
        local cue, count, amount = receipts(s, enemy.id)
        local actualHits, actualAmount = 0, 0
        for i = start + 1, #b.events do
            local e = b.events[i]
            if e.kind == "damage" and e.target == b.player.id and e.source == enemy.id then
                actualHits, actualAmount = actualHits + 1, actualAmount + e.amount
            end
        end
        local expected = Enemies.attackStyles[id][move.id]
        if expected then
            assert(cue and cue.enemyStyle == expected, id .. "." .. move.id .. ": missing attack")
            assert(actualHits > 0 and count == actualHits and amount == actualAmount, id .. "." .. move.id .. ": mismatched damage")
            attackCount = attackCount + 1
        else
            assert(not cue and actualHits == 0, id .. "." .. move.id .. ": passive intent produced attack")
            passiveCount = passiveCount + 1
        end
        if os.getenv("STH_ENEMY_ATTACK_LEDGER") then
            print(table.concat({id, move.id, move.kind, expected or "-", actualHits, actualAmount}, "\t"))
        end
    end
end
assert(enemyCount == 60 and attackCount == 107 and passiveCount == 77, "catalogue coverage changed")
local s = encounter({"bronze_orb", "bronze_orb"}, 2)
for _, enemy in ipairs(s.battle.enemies) do selectMove(enemy, "beam") end
command(s, "endTurn")
local a = assert(receipts(s, s.battle.enemies[1].id))
local b = assert(receipts(s, s.battle.enemies[2].id))
assert(a ~= b and b.delay > a.delay, "same-species actors must retain their own start position and timing")
local fuse = encounter({"exploder"}, 3)
selectMove(fuse.battle.enemies[1], "wait")
command(fuse, "endTurn")
assert(not receipts(fuse, fuse.battle.enemies[1].id), "unarmed wait must not explode")
local shield = encounter({"jaw_worm"}, 1)
shield.battle.player.block = 11
command(shield, "endTurn")
local absorbed = assert(receipts(shield, shield.battle.enemies[1].id))
assert(absorbed.amount == 0 and absorbed.suppressNumber and absorbed.breakGuard and absorbed.sound == "block_break")
print("enemy attacks: 60 actors; 107 damaging intents; 77 non-damaging intents; identity, fuse and shield checks passed")
