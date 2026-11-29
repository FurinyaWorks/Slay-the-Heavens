local F = dofile("tests/lua/support/game_ui_fixture.lua")
local Run = require("abyss_run")

-- Call the bound controls without the shared click helper's feedback drain.
local function press(root, panel, button)
    local control = root:GetChild(panel):GetChild(button)
    assert(control.visible, panel .. "/" .. button .. " is hidden")
    return control:GetChild("hit").click()
end

local failures = 0
local executed = 0
local function exercise(label, encounter, floor, kind, signal, play, lethal)
    if ABYSS_MUTATION_CASE and ABYSS_MUTATION_CASE ~= label then return end
    executed = executed + 1
    local cues = {}
    local host, root = F.fixture(nil, nil, function(cue) cues[#cues + 1] = cue end)
    assert(F.start(host))
    host.run.floor = floor
    assert(Run.startCombat(host.run, encounter))
    host.run.nodeFlow = {type = kind}
    local battle, ui = host.run.combat, host.battleUI
    if lethal then battle.enemies[1].hp = 1 end
    host:refresh()
    assert(#cues == 3 and cues[1] == "ABYSS_BGM_STOP" and cues[2] == "ABYSS_BGM_MAP" and cues[3] == signal)

    if play then
        local slot
        for i, card in ipairs(battle.hand) do
            if card.cardId == "strike" then slot = i; break end
        end
        ui:playSlot(assert(slot, "missing Strike"))
        ui:playSelected(1)
    end
    local phase = lethal and "reward" or "combat"
    assert(host.run.phase == phase and ui.busy == play)
    assert(press(root, "exitEntry", "open"))
    assert(press(root, "runMenu", "mainMenu"))
    assert(host.mode == "menu" and host.sessionPaused and #cues == 4 and cues[4] == "ABYSS_BGM_STOP")
    host:update(0.5)
    assert(ui.busy == play and #cues == 4)

    assert(press(root, "menuPanel", "continueRun"))
    assert(host.mode == "battle" and not host.sessionPaused and host.run.combat == battle and ui.busy == play)
    host:refresh(); host:refresh()
    local resumeCount, resumeCue = #cues - 4, cues[#cues]
    for _ = 1, 300 do
        if not ui.busy then break end
        host:update(0.05)
    end
    assert(not ui.busy and not ui.feedback.busy and (not play or #battle.events == 0) and host.run.phase == phase)
    local completionCount = #cues - 4 - resumeCount
    print(("AUD16 %s resume=%s resume_count=%d completion_count=%d final=%s")
        :format(label, resumeCue, resumeCount, completionCount, cues[#cues]))
    if resumeCue ~= signal or resumeCount ~= 1 or completionCount ~= (lethal and 1 or 0) then
        failures = failures + 1
    end
    assert(cues[#cues] == (lethal and "ABYSS_BGM_MAP" or signal))
end

exercise("idle battle", "raven_adept_solo", 1, "battle", "ABYSS_BGM_BATTLE", false, false)
exercise("busy battle", "raven_adept_solo", 1, "battle", "ABYSS_BGM_BATTLE", true, false)
exercise("busy elite", "elite_nob", 6, "elite", "ABYSS_BGM_ELITE", true, false)
exercise("busy boss after a lethal hit", "boss_guardian", 16, "boss", "ABYSS_BGM_BOSS", true, true)
assert(executed == (ABYSS_MUTATION_CASE and 1 or 4), "BGM scenario selection did not run its expected cases")
assert(failures == 0, "resuming must emit exactly one combat cue before feedback completes")
print("HOTFIX_AUD16_PASS")
