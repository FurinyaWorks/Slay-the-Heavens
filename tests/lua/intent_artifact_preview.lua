local F = dofile("tests/lua/support/intent_artifact_fixture.lua")
local H, Combat, counters = F.H, F.Combat, F.counters
local eq, same, test = F.eq, F.same, F.test
local setup, refresh, rejects, resolve = F.setup, F.refresh, F.rejects, F.resolve

test("stock Fat Gremlin refresh and real end-turn agree at Weak upper bound with Artifact", function()
    local h, u, p, tap, drain = setup()
    local s = h.run.combat
    Combat.addStatus(s.player, "weak", 2147483647)
    Combat.addStatus(s.player, "artifact", 1)
    local copy = Combat.copy(s)
    assert(Combat.endTurn(copy))
    eq(copy.player.statuses.weak, 2147483646); eq(copy.player.statuses.artifact, 0)
    local compact, detail, tip = refresh(h, p, tap)
    assert(tip:find("策略", 1, true)
        and tip:find("这名敌人将要对你施加负面效果并攻击造成 4 点伤害。", 1, true), tip)
    assert(not tip:find("虚弱", 1, true) and not tip:find("当前会被抵挡", 1, true), tip)
    eq(compact, "4"); assert(detail:find("使你获得 1 回合虚弱（当前会被抵挡）", 1, true))
    local ginger = Combat.copy(s)
    ginger.player.statuses.artifact = 0
    ginger.relics = {"ginger"}
    local intent = require("abyss_battle_intent_view").intentView(ginger, 1)
    assert(intent.rows[2].text:find("当前会被抵挡", 1, true))
    assert(Combat.endTurn(ginger))
    eq(ginger.player.statuses.weak, 2147483646)
    assert(u:showStatus(0))
    eq(p:GetChild("statusInfo"):GetChild("name2").text, "虚弱 2147483647")
    local recoveries = counters.recoveries
    tap("hero", 12); tap("endTurn", 13); drain()
    eq(counters.recoveries, recoveries, "the complete boundary playback must not need recovery")
    eq(s.player.statuses.weak, 2147483646); eq(s.player.statuses.artifact, 0)
    eq(p:GetChild("hero"):GetChild("statusRow"):GetChild("count1").text, "99+")
    assert(u:showStatus(0))
    eq(p:GetChild("statusInfo"):GetChild("name1").text, "虚弱 2147483646")
end)

test("ordinary stock values retain status details, card preview and command behavior", function()
    local h, u, p, tap, drain = setup()
    local s = h.run.combat
    Combat.addStatus(s.player, "weak", 2); Combat.addStatus(s.player, "artifact", 1)
    local before = Combat.copy(s)
    eq(refresh(h, p, tap), "4")
    for _, card in ipairs(s.hand) do
        local preview = Combat.cardPreview(s, card)
        eq(preview[1].low, card.cardId == "strike" and 4 or 5)
    end
    assert(u:showStatus(0))
    local info = p:GetChild("statusInfo")
    eq(info:GetChild("name1").text, "人工制品 1")
    eq(info:GetChild("name2").text, "虚弱 2")
    same(s, before)
    tap("hero", 21); tap("endTurn", 22); drain()
    eq(s.player.statuses.weak, 1); eq(s.player.statuses.artifact, 0)
    eq(p:GetChild("hero"):GetChild("statusRow"):GetChild("count1").text, "1")
end)

test("neighboring boundary and stock non-applying intent remain valid", function()
    local h, _, p, tap = setup()
    Combat.addStatus(h.run.combat.player, "weak", 2147483646)
    Combat.addStatus(h.run.combat.player, "artifact", 1)
    eq(refresh(h, p, tap), "4")
    local jaw, _, panel, _, jawTap = H.setup({"defend"}, {"jaw_worm"})
    Combat.addStatus(jaw.run.combat.player, "weak", 2147483647)
    Combat.addStatus(jaw.run.combat.player, "artifact", 1)
    eq(refresh(jaw, panel, jawTap), "11")
end)

test("unblocked true overflow remains visible and leaves the live state untouched", function()
    local h = setup()
    Combat.addStatus(h.run.combat.player, "weak", 2147483647)
    rejects(h, "status stack overflow")
    local ok, why = pcall(Combat.endTurn, Combat.copy(h.run.combat))
    eq(ok, false); assert(tostring(why):find("status stack overflow", 1, true))
end)

F.finish("LUA_INTENT_ARTIFACT_PREVIEW")
