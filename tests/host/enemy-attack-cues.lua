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
-- A battle creates fresh actors, piles and floor-seeded RNG streams. Reuse the
-- unchanged run map so 184 combat tests do not regenerate 184 unrelated maps.
local testSession = Session.new({seed = 1984})
command(testSession, "startRun", {seed = "1984", characterId = "geo_traveler"})
local initialGold = testSession.run.gold
local function encounter(ids, act)
    testSession.run.hp, testSession.run.gold = testSession.run.maxHp, initialGold
    command(testSession, "startBattle", {enemies=ids, act=act})
    return testSession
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
assert(#absorbed.contactBeats == 1 and absorbed.contactBeats[1].amount == 0
    and absorbed.contactBeats[1].blocked == 11 and absorbed.contactBeats[1].breakGuard)

local multi = encounter({"byrd"}, 2)
local byrd = multi.battle.enemies[1]
selectMove(byrd, "peck")
multi.battle.player.block = 3
command(multi, "endTurn")
local pecks = assert(receipts(multi, byrd.id)).contactBeats
assert(#pecks == 4 and pecks[1].blocked == 1 and pecks[1].sound == "block_hit")
assert(pecks[2].blocked == 1 and not pecks[2].breakGuard)
assert(pecks[3].blocked == 1 and pecks[3].breakGuard and pecks[3].amount == 0)
assert(pecks[4].amount > 0 and not pecks[4].breakGuard and pecks[4].sound ~= "block_break")

local loss = encounter({"jaw_worm"}, 1)
local eventStart = #loss.battle.events
loss.battle.hand[1] = loss.battle:createCard("hemokinesis")
loss.battle.enemies[1].hp = 1
command(loss, "playCard", { handIndex = 1, targetIndex = 1 })
local lossCue, fatalCue
local actualLoss = 0
for i = eventStart + 1, #loss.battle.events do
    local event = loss.battle.events[i]
    if event.kind == "hp_loss" and event.target == loss.battle.player.id then actualLoss = actualLoss + event.amount end
end
for _, cue in ipairs(loss.vfxQueue) do
    if cue.kind == "hpLoss" then lossCue = cue end
    if cue.contactBeats and cue.contactBeats[1].enemyDied then fatalCue = cue end
end
assert(lossCue and lossCue.targetId == loss.battle.player.id)
assert(actualLoss == 2 and lossCue.contactBeats[1].amount == actualLoss and lossCue.sound == "hurt")
assert(fatalCue and fatalCue.targetId == loss.battle.enemies[1].id and fatalCue.contactBeats[1].amount == 1)

local summon = encounter({"reptomancer"}, 3)
selectMove(summon.battle.enemies[1], "summon")
command(summon, "endTurn")
local dagger = summon.battle.enemies[2]
assert(dagger and dagger.id:find("_summon_", 1, true) and not receipts(summon, dagger.id))
selectMove(dagger, "stab")
command(summon, "endTurn")
assert(receipts(summon, dagger.id).enemyStyle == "stab")
local split = encounter({"acid_slime_l"}, 1)
selectMove(split.battle.enemies[1], "acid_slime_l_split")
command(split, "endTurn")
local children = {}
for _, enemy in ipairs(split.battle.enemies) do
    if enemy.id:find("_split_", 1, true) then
        assert(not receipts(split, enemy.id))
        selectMove(enemy, "acid_slime_m_1")
        children[#children + 1] = enemy
    end
end
assert(#children == 2)
command(split, "endTurn")
for _, enemy in ipairs(children) do assert(receipts(split, enemy.id).enemyStyle == "acid") end
local thorn = encounter({"spiker"}, 3)
local handIndex
for i, card in ipairs(thorn.battle.hand) do
    if card.cardId == "strike" then handIndex = i; break end
end
assert(handIndex)
command(thorn, "playCard", { handIndex = handIndex, targetIndex = 1 })
assert(receipts(thorn, thorn.battle.enemies[1].id).enemyStyle == "spike")
local absorb = encounter({"shelled_parasite"}, 2)
local parasite = absorb.battle.enemies[1]
parasite.hp = parasite.maxHp - 20
selectMove(parasite, "life_suck")
command(absorb, "endTurn")
local drain = assert(receipts(absorb, parasite.id))
assert(drain.enemyStyle == "drain" and parasite.hp == parasite.maxHp - 20 + drain.amount)
print("enemy attacks: 60 actors; 107 damaging intents; 77 non-damaging intents; identity, fuse, shield, summons, split, thorns and life drain checked")
