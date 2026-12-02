local testStart = dofile("tests/lua/support/game_ui_fixture.lua").start
package.path = "src/lua/?.lua;build/lua/?.lua;tests/lua/?.lua;" .. package.path
local F = require("support.game_ui_fixture")
local X = require("support.experimental_ui_fixture")
local Run = require("abyss_run")
local Combat = require("abyss_combat")
local Orbs = require("abyss_orbs")
local OrbPowers = require("abyss_orb_powers")
local OrbView = require("abyss_orb_view")

local passed = 0
local function check(name, fn)
    fn()
    passed = passed + 1
    print("ok visual orb arc " .. passed .. " - " .. name)
end

local function activeOrbControls(arc)
    if not arc or not arc.visible then return 0 end
    local total = 1
    for i = 1, 10 do
        local box = arc:GetChild("orb" .. i)
        if box.visible then
            total = total + 1
            for _, part in ipairs({"glow", "ring", "core", "value", "hit"}) do
                local child = box:GetChild(part)
                if child and child.visible then total = total + 1 end
            end
        end
    end
    return total
end

local function startDefect(cardId)
    local ui, root = X.new({cursor = {CursorEnter = "enter", CursorExit = "exit"}})
    assert(testStart(ui, "defect"))
    ui.run.deck = {}
    for i = 1, 12 do ui.run.deck[i] = {uid = i, cardId = cardId or "defend_blue", upgraded = false} end
    ui.run.nextDeckUid = 13
    assert(Run.startCombat(ui.run, "raven_adept_solo"))
    ui:refresh()
    return ui, root, root:GetChild("battlePanel"):GetChild("hero"):GetChild("orbArc")
end

check("Ironclad combat keeps orbArc dormant with 0 active controls and 0 per-frame writes", function()
    local host, root = F.fixture()
    assert(F.start(host))
    assert(Run.startCombat(host.run, "raven_adept_solo"))
    host:refresh()
    local arc = root:GetChild("battlePanel"):GetChild("hero"):GetChild("orbArc")
    assert(arc ~= nil and arc.visible == false, "orbArc must stay dormant for Ironclad")
    assert(activeOrbControls(arc) == 0, "Ironclad must pay 0 active orb controls")
    for i = 1, 10 do
        assert(arc:GetChild("orb" .. i).visible == false, "orb" .. i .. " must stay hidden")
    end
    local writes = 0
    local watched = {arc}
    for i = 1, 10 do watched[#watched + 1] = arc:GetChild("orb" .. i) end
    local originals = {}
    for _, c in ipairs(watched) do
        originals[c] = {v = c.SetVisible, p = c.SetAnchoredPosition, s = c.SetLocalScale}
        c.SetVisible = function(self, ...) writes = writes + 1; return originals[c].v(self, ...) end
        c.SetAnchoredPosition = function(self, ...) writes = writes + 1; return originals[c].p(self, ...) end
        c.SetLocalScale = function(self, ...) writes = writes + 1; return originals[c].s(self, ...) end
    end
    for _ = 1, 60 do host:update(1 / 60) end
    host.battleUI:render()
    for _, c in ipairs(watched) do
        c.SetVisible, c.SetAnchoredPosition, c.SetLocalScale = originals[c].v, originals[c].p, originals[c].s
    end
    assert(writes == 0, "Ironclad must incur 0 orbArc native writes, got " .. writes)
end)

check("1, 3, 6, and 10 orb slots follow authentic STS1 rightmost-Evoke-Next semicircle geometry", function()
    local ui, root, arc = startDefect("defend_blue")
    local battle = ui.run.combat
    local hero = root:GetChild("battlePanel"):GetChild("hero")
    for _, count in ipairs({1, 3, 6, 10}) do
        battle.orbs.slots = count
        battle.orbs.balls = {}
        ui:refresh()
        assert(arc.visible == true, "orbArc must be visible for slots=" .. count)
        local prevX = nil
        local positions = {}
        for i = 1, 10 do
            local box = arc:GetChild("orb" .. i)
            if i <= count then
                assert(box.visible == true, "slot " .. i .. " should be visible for count=" .. count)
                local ex, ey = OrbView.slotPosition(i, count)
                assert(box.x == ex and box.y == ey, "slot " .. i .. " position mismatch")
                assert(ey >= 16, "slot " .. i .. " dipped below hero center")
                local stageX, stageY = hero.x + ex, hero.y + ey
                assert(math.abs(stageX) + 24 <= 600, "slot " .. i .. " exceeds horizontal safe bounds: " .. stageX)
                assert(math.abs(stageY) + 24 <= 340, "slot " .. i .. " exceeds vertical safe bounds: " .. stageY)
                if prevX ~= nil then
                    assert(ex < prevX, "slot " .. i .. " must sit left of slot " .. (i - 1) .. " (Evoke-Next rightmost)")
                end
                prevX = ex
                positions[i] = {ex, ey}
            else
                assert(box.visible == false, "slot " .. i .. " must be hidden for count=" .. count)
            end
        end
        if count == 1 then
            assert(positions[1][1] == 0 and positions[1][2] > 100, "1-slot orb should sit centered above hero")
        else
            assert(positions[1][1] > 0 and positions[count][1] < 0, "slot 1 rightmost (>0), slot N leftmost (<0)")
            for i = 2, count do
                local dx = positions[i][1] - positions[i - 1][1]
                local dy = positions[i][2] - positions[i - 1][2]
                local dist = math.sqrt(dx * dx + dy * dy)
                assert(dist >= 46, "adjacent orbs overlapped at count=" .. count .. " dist=" .. dist)
            end
        end
        assert(activeOrbControls(arc) <= 55, "active orb controls exceeded 55: " .. activeOrbControls(arc))
    end
end)

check("orb colors, Evoke-Next glow, Focus-scaled passive/evoke labels, and Dark storage update accurately", function()
    local ui, _, arc = startDefect("defend_blue")
    local battle = ui.run.combat
    battle.orbs.slots = 6
    battle.orbs.balls = {
        {kind = "lightning"},
        {kind = "frost"},
        {kind = "dark", stored = 6},
        {kind = "plasma"},
    }
    ui:refresh()
    -- Slot 1 (Lightning, Evoke-Next): glow visible, scale > 1, electric cyan-gold
    local o1, o2, o3, o4, o5 = arc:GetChild("orb1"), arc:GetChild("orb2"), arc:GetChild("orb3"), arc:GetChild("orb4"), arc:GetChild("orb5")
    assert(o1:GetChild("glow").visible == true, "Evoke-Next slot #1 must show glow when occupied")
    assert(o1.localScaleX > 1.05, "Evoke-Next slot #1 must have subtle scale emphasis")
    assert(o1:GetChild("core").visible and o1:GetChild("value").text == "3/8")
    assert(o2:GetChild("core").visible and o2:GetChild("value").text == "2/5")
    assert(o3:GetChild("core").visible and o3:GetChild("value").text == "6/6")
    assert(o4:GetChild("core").visible and o4:GetChild("value").text == "1/2")
    assert(o5:GetChild("core").visible == false and o5:GetChild("value").visible == false and o5:GetChild("value").text == "")
    -- Distinct core colors for all 4 orb types
    local cL, cF, cD, cP = o1:GetChild("core").imageColor, o2:GetChild("core").imageColor, o3:GetChild("core").imageColor, o4:GetChild("core").imageColor
    assert(cL.r == OrbView.palette.lightning.core.r and cL.g == OrbView.palette.lightning.core.g)
    assert(cF.r == OrbView.palette.frost.core.r and cF.b == OrbView.palette.frost.core.b)
    assert(cD.r == OrbView.palette.dark.core.r and cD.b == OrbView.palette.dark.core.b)
    assert(cP.r == OrbView.palette.plasma.core.r and cP.g == OrbView.palette.plasma.core.g)
    assert(o5:GetChild("ring").imageColor.r == OrbView.palette.empty.ring.r)
    -- Focus +3 scales Lightning/Frost passive+evoke, Dark passive growth only, leaves Plasma untouched
    Orbs.setFocus(battle, 3)
    ui:refresh()
    assert(o1:GetChild("value").text == "6/11", "Focus +3 Lightning expected 6/11, got " .. o1:GetChild("value").text)
    assert(o2:GetChild("value").text == "5/8", "Focus +3 Frost expected 5/8, got " .. o2:GetChild("value").text)
    assert(o3:GetChild("value").text == "9/6", "Focus +3 Dark expected 9/6, got " .. o3:GetChild("value").text)
    assert(o4:GetChild("value").text == "1/2", "Focus +3 Plasma expected 1/2, got " .. o4:GetChild("value").text)
    -- Negative Focus -5 clamps at 0
    Orbs.setFocus(battle, -5)
    ui:refresh()
    assert(o1:GetChild("value").text == "0/3")
    assert(o2:GetChild("value").text == "0/0")
    assert(o3:GetChild("value").text == "1/6")
    assert(o4:GetChild("value").text == "1/2")
    -- Empty slot #1 hides Evoke-Next glow
    battle.orbs.balls = {}
    ui:refresh()
    assert(o1:GetChild("glow").visible == false, "Empty slot #1 must hide Evoke-Next glow")
end)

check("Channel, Evoke, Dark-growth, Loop, slot gain/loss sync and bobbing update cleanly", function()
    local ui, _, arc = startDefect("cold_snap")
    local battle = ui.run.combat
    -- Defect starts with 1 Lightning in slot #1 via Cracked Core
    assert(arc:GetChild("orb1"):GetChild("value").text == "3/8")
    assert(arc:GetChild("orb2"):GetChild("core").visible == false)
    -- Channel Frost into slot #2
    assert(Orbs.channel(battle, "frost", Combat))
    ui:refresh()
    assert(arc:GetChild("orb2"):GetChild("value").text == "2/5")
    -- Channel Dark into slot #3, then grow it via darkImpulse
    assert(Orbs.channel(battle, "dark", Combat))
    ui:refresh()
    assert(arc:GetChild("orb3"):GetChild("value").text == "6/6")
    assert(Orbs.darkImpulse(battle))
    ui:refresh()
    assert(arc:GetChild("orb3"):GetChild("value").text == "6/12", "Dark impulse must update accumulated value to 6/12")
    -- Channel Plasma into full 3 slots -> Evokes Lightning (#1), shifts Frost->#1, Dark->#2, Plasma->#3
    assert(Orbs.channel(battle, "plasma", Combat))
    ui:refresh()
    assert(arc:GetChild("orb1"):GetChild("value").text == "2/5", "Frost must shift to rightmost Evoke-Next slot #1")
    assert(arc:GetChild("orb2"):GetChild("value").text == "6/12", "Dark must retain stored 12 in slot #2")
    assert(arc:GetChild("orb3"):GetChild("value").text == "1/2", "Plasma must appear in slot #3")
    -- Evoke Frost (#1) -> Dark shifts to slot #1, then Loop triggers Dark passive growth at turn start
    assert(Orbs.evoke(battle, Combat))
    ui:refresh()
    assert(arc:GetChild("orb1"):GetChild("value").text == "6/12", "Dark must shift into slot #1")
    battle.player.statuses.loop = 1
    OrbPowers.recordApplied(battle, "loop")
    assert(OrbPowers.startTurnPower(battle, Combat))
    ui:refresh()
    assert(arc:GetChild("orb1"):GetChild("value").text == "6/18", "Loop must grow Dark slot #1 to 6/18, got " .. arc:GetChild("orb1"):GetChild("value").text)
    -- Update animation ticks bobbing & pulses without errors or mutating orb state
    local baseY = arc:GetChild("orb1").y
    for _ = 1, 20 do ui:update(1 / 60) end
    assert(arc:GetChild("orb1").y ~= baseY, "active orb should gently bob on update")
    assert(battle.orbs.balls[1].stored == 18, "update must not mutate combat orb state")
    -- Gain to 10 slots, fill all 10, verify budget <= 55; then lose all slots -> 0 active controls
    assert(Orbs.gainSlots(battle, 7))
    for _ = 1, 8 do assert(Orbs.channel(battle, "lightning", Combat)) end
    ui:refresh()
    assert(battle.orbs.slots == 10 and #battle.orbs.balls == 10)
    assert(activeOrbControls(arc) == 52, "10 filled orb slots must total exactly 52 active controls, got " .. activeOrbControls(arc))
    assert(Orbs.loseSlots(battle, 10))
    ui:refresh()
    assert(arc.visible == false and activeOrbControls(arc) == 0, "0 orb slots must hide orbArc to 0 active controls")
end)

check("hero details and orb slot click show authentic STS1 rightmost Evoke-Next wording", function()
    local ui, root, arc = startDefect("defend_blue")
    local battle = ui.run.combat
    Orbs.setFocus(battle, 2)
    assert(Orbs.channel(battle, "dark", Combat))
    assert(Orbs.darkImpulse(battle))
    ui:refresh()
    -- Portrait inspection uses fixed STS1 rightmost wording (never old "左侧序号最先被唤起")
    F.click(root, "battlePanel", "hero")
    local info = root:GetChild("battlePanel"):GetChild("statusInfo")
    assert(info.visible, "hero detail panel must open")
    assert(info:GetChild("text1").text:find("最右侧 1 号最先被唤起", 1, true), "expected rightmost Evoke-Next wording, got: " .. info:GetChild("text1").text)
    assert(not info:GetChild("text1").text:find("左侧序号", 1, true), "legacy leftmost wording must be gone")
    -- Dismiss hero details, then click orb1 (Evoke-Next Lightning)
    F.click(root, "battlePanel", "statusDismiss")
    assert(not info.visible)
    arc:GetChild("orb1"):GetChild("hit").click({})
    assert(info.visible, "clicking orb1 must open orb tooltip")
    assert(info:GetChild("title").text:find("1 号 · 闪电", 1, true), "orb1 title mismatch: " .. info:GetChild("title").text)
    assert(info:GetChild("tag").text == "下一唤起", "slot #1 tag must be 下一唤起")
    assert(info:GetChild("summary").text:find("最右侧 1 号球位", 1, true))
    assert(info:GetChild("text1").text:find("5 点伤害", 1, true), "Focus +2 passive expected 5")
    assert(info:GetChild("text2").text:find("10 点伤害", 1, true), "Focus +2 evoke expected 10")
    -- Dismiss and click orb2 (Dark with Focus +2 -> passive +8, stored 14)
    F.click(root, "battlePanel", "statusInfo")
    arc:GetChild("orb2"):GetChild("hit").click({})
    assert(info.visible and info:GetChild("title").text:find("2 号 · 黑暗", 1, true))
    assert(info:GetChild("text1").text:find("+8", 1, true) and info:GetChild("text2").text:find("14", 1, true))
    -- Dismiss and click orb3 (empty slot)
    F.click(root, "battlePanel", "statusInfo")
    arc:GetChild("orb3"):GetChild("hit").click({})
    assert(info.visible and info:GetChild("title").text:find("3 号 · 空球位", 1, true))
    assert(info:GetChild("text1").text:find("最右侧 1 号球位最先被唤起", 1, true))
    -- Hover orb1 (CursorEnter + delay) opens transient tooltip, CursorExit closes it
    F.click(root, "battlePanel", "statusInfo")
    assert(not info.visible)
    local hit1 = arc:GetChild("orb1"):GetChild("hit")
    hit1.listeners.enter({})
    ui:update(0.5)
    assert(info.visible and info:GetChild("title").text:find("1 号 · 闪电", 1, true), "hovering orb1 must open transient tooltip")
    hit1.listeners.exit({})
    assert(not info.visible, "CursorExit on orb1 must close transient tooltip")
end)

check("setActive(false) hides orbArc cleanly and onEngineDestroy detaches safely", function()
    local ui, root, arc = startDefect("defend_blue")
    local battle = ui.run.combat
    assert(arc.visible == true and activeOrbControls(arc) > 0)
    ui.battleUI:setActive(false)
    assert(arc.visible == false and activeOrbControls(arc) == 0, "deactivated battle UI must hide orbArc")
    ui.battleUI:setActive(true)
    assert(arc.visible == true and activeOrbControls(arc) > 0, "reactivated battle UI must restore orbArc")
    -- Test OrbView direct onEngineDestroy safety against destroyed native handles
    local standalone = OrbView.new(root:GetChild("battlePanel"), function() end, function() end)
    standalone:render(battle, true, battle)
    assert(standalone:activeCount() > 0)
    standalone:onEngineDestroy()
    assert(standalone:activeCount() == 0)
    standalone:render(battle, true, battle)
    standalone:update(1 / 60)
    standalone:hide()
    -- BattleUI onEngineDestroy tears down orbView without throwing and keeps update safe
    ui.battleUI:onEngineDestroy()
    ui.battleUI:update(1 / 60)
end)

print("VISUAL_ORB_ARC_PASS " .. passed)
