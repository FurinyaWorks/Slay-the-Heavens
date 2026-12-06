-- Run with both characters enabled and the compiled content directory on LUA_PATH.
local Session = require("app.session")
local Commands = require("app.commands")
local Cards = require("content.data_cards")
local Attacks = require("app.player_attacks")
local Actor = require("domain.actor")
local Orbs = require("domain.orbs")

local function battle(character)
    local s = Session.new({seed = "1"})
    assert(Commands.dispatch(s, "startRun", {characterId = character, seed = "1"}))
    assert(Commands.dispatch(s, "startBattle", {encounterId = "elite_sentries"}))
    return s, s.battle
end

local ids = {}
for id, definition in pairs(Cards.byId) do
    if definition.type == "attack" then ids[#ids + 1] = id end
end
table.sort(ids)
assert(#ids == 63, "dual-character content is required")
print("cardId\tclass\tfamily\tbase hits/targets\tupgraded hits/targets")
for _, id in ipairs(ids) do
    local definition = Cards.byId[id]
    local results = {id, definition.class, assert(Attacks.families[id])}
    for _, upgraded in ipairs({false, true}) do
        local s, b = battle(definition.class == "defect" and "ineffa" or "geo_traveler")
        local card = b:createCard(id, {upgraded = upgraded})
        b.hand = {card, b:createCard("strike")}
        b.energy = id == "whirlwind" and 3 or 10
        b.player.block = 12
        if definition.class == "defect" then
            Orbs.channel(b, "lightning")
            Orbs.channel(b, "frost")
        end
        local start = #b.events
        assert(Commands.dispatch(s, "playCard", {handIndex = 1, targetIndex = 1}))
        local totals, hits, targets = {}, 0, 0
        for index = start + 1, #b.events do
            local ev = b.events[index]
            if ev.kind == "damage" and ev.cardUid == card.uid then
                assert(ev.cardId == id and ev.source == b.player.id)
                if totals[ev.target] == nil then targets = targets + 1 end
                totals[ev.target] = (totals[ev.target] or 0) + ev.amount
                hits = hits + 1
            end
        end
        assert(hits > 0, id)
        for _, cue in ipairs(s:drainVfxCues()) do
            if cue.cardUid == card.uid then
                assert(cue.kind == Attacks.families[id], id)
                totals[cue.targetId] = assert(totals[cue.targetId]) - cue.amount
            end
        end
        for _, total in pairs(totals) do assert(total == 0, id) end
        results[#results + 1] = hits .. "/" .. targets
    end
    print(table.concat(results, "\t"))
end

local s, b = battle("geo_traveler")
local card = b:createCard("twin_strike")
b.draw[#b.draw + 1] = card
b.hand = {b:createCard("havoc")}
assert(Commands.dispatch(s, "playCard", {handIndex = 1}))
local beats = 0
for _, cue in ipairs(s:drainVfxCues()) do
    if cue.kind == "crescent" then
        assert(cue.cardUid == card.uid)
        beats = beats + 1
    end
end
assert(beats == 2, "Havoc must preserve the actual card UID")

s, b = battle("geo_traveler")
Actor.removeStatus(b, b.enemies[1], "artifact")
Actor.applyStatus(b, b.enemies[1], "poison", 5, b.player)
assert(Commands.dispatch(s, "endTurn", {}))
local poisoned = 0
for _, cue in ipairs(s:drainVfxCues()) do
    if cue.trigger == "poison" then
        assert(cue.kind == "poison" and cue.targetId == b.enemies[1].id and cue.amount == 5)
        assert(cue.sourceId == cue.targetId and not cue.cardUid)
        poisoned = poisoned + 1
    end
end
assert(poisoned == 1, "one status tick yields one cue")

local function checkDischarges(count, action, expectedMode, expectedGroups)
    local s, b = battle("ineffa")
    b.orbs.balls = {}
    Orbs.increaseSlots(b, 7)
    Actor.applyStatus(b, b.player, "electrodynamics", 1, b.player)
    for i = 1, count do Orbs.channel(b, "lightning") end
    b.hand = {b:createCard("dualcast", {upgraded = true})}
    local start = #b.events
    assert(Commands.dispatch(s, action, {handIndex = 1}))
    local bySeq, groups, hits, groupCount = {}, {}, 0, 0
    for i = start + 1, #b.events do
        local ev = b.events[i]
        if ev.kind == "damage" and ev.reason == "lightning_orb" then
            assert(ev.orbMode == expectedMode and ev.orbIndex >= 1)
            bySeq[ev.seq] = ev
            if not groups[ev.orbGroup] then groupCount = groupCount + 1 end
            groups[ev.orbGroup] = true
            hits = hits + 1
        end
    end
    assert(groupCount == expectedGroups and hits == groupCount * 3)
    for _, cue in ipairs(s:drainVfxCues()) do
        if cue.kind == "chain" then
            assert(cue.beat <= 4 and not cue.cardUid)
            local sum = 0
            for _, receipt in ipairs(cue.discharges) do
                local ev = assert(bySeq[receipt.seq])
                assert(ev.target == cue.targetId and ev.orbGroup == receipt.group and ev.orbIndex == receipt.slot)
                assert(ev.amount == receipt.amount)
                bySeq[receipt.seq] = nil
                sum = sum + receipt.amount
            end
            assert(sum == cue.amount)
        end
    end
    assert(not next(bySeq), "every actual discharge must retain its receipt")
end
checkDischarges(1, "playCard", "evoke", 2)
checkDischarges(10, "endTurn", "passive", 10)
print("# PASS: 126 card plays, nested Havoc, poison, 2 evokes and 10 passive discharges")
