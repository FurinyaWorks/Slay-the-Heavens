-- Offline acceptance for the two recorded natural seed-2 release runs.
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run = require('abyss_run')
local Nodes = require('abyss_nodes')
local Pending = require('abyss_relic_pending')
local Relics = require('abyss_relic_queries')
local seed, profile = '2', 'release-three-act'
local cases = {
    {role = 'ironclad', actionCount = 742, hp = 30},
    {role = 'defect', element = 'elements/element3', name = '伊涅芙', actionCount = 1000, hp = 61, hiddenIntentsFromFloor = 18},
}

local function replay(case)
    local tape = dofile('tests/lua/support/task62/' .. case.role .. '-seed2.lua')
    assert(#tape == case.actionCount, case.role .. ': action count changed')
    local root = F.Viewport.apply(F.control({children = F.Layout}), 1280, 720)
    local signals = {}
    local host = F.GameUI.new(root, F.Data, F.Presentation, 'click', {
        seed = seed,
        prologue = false,
        campaign = true,
        campaignProfile = profile,
        characterProfile = profile,
        imageSource = 'static',
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        settle = function(victory)
            signals[#signals + 1] = victory and 'ABYSS_WIN' or 'ABYSS_LOSE'
            return true
        end,
    })
    root.ui = host

    local function awaitReady()
        for _ = 1, 80 do
            if not host.starting and not (host.prologue and host.prologue:covering())
                and not (host.pageReveal and host.pageReveal:covered()) then
                assert(not host.disabled, case.role .. ': host disabled')
                return
            end
            host:update(0.05)
        end
        error(case.role .. ': player entry did not become ready')
    end

    local function click(panel, control)
        assert(F.click(root, panel, control), case.role .. ': player input rejected: ' .. control)
        awaitReady()
    end

    click('menuPanel', 'start')
    click('characterPanel', 'traveler')
    if case.element then click('characterPanel', case.element) end
    local selected = assert(host.characterSelection.info)
    assert(selected.id == case.role and (not case.name or selected.name == case.name))
    click('characterPanel', 'confirm')
    local run, map = assert(host.run), assert(host.map)
    assert(run.data.runCardCharacter == case.role)
    assert(run.campaignProfile == profile and tostring(run.runSeed) == seed)
    assert(run.floor == 0 and map.floor == 0 and run.act == 1 and host.mode == 'node')
    assert(run.nodeFlow.event.id == 'neow' and run.neowHistorySource == 'fresh-start')
    for _, option in ipairs({1, 2, 1}) do
        click('nodePanel', 'eventView/option' .. option)
    end
    assert(host.mode == 'map' and run.neowStatus == 'complete' and map.floor == 0)

    local function chooseRelic(uid, key, kind, cardId)
        local view = assert(Pending.view(run), 'no visible relic choice')
        assert(view.key == key)
        for _, offer in ipairs(view.rows) do
            local token = offer.token
            if token.uid == uid and token.kind == kind and offer.card and offer.card.cardId == cardId then
                return Pending.resolve(run, token, Run)
            end
        end
        error('recorded card is missing from the relic choice')
    end

    local function play(uid, target, cardId)
        for _, card in ipairs(run.combat.hand) do
            if card.uid == uid then
                assert(card.cardId == cardId)
                return Run.play(run, uid, target)
            end
        end
        error('recorded card is missing from the hand')
    end

    local commands = {
        enter = function(node) return Nodes.enter(run, map, node) end,
        advance_act = function() return Nodes.advanceAct(run, map) end,
        event = function(choice, uid, id, stage)
            assert(run.nodeFlow.event.id == id and run.nodeFlow.event.stage == stage)
            return Nodes.chooseEvent(run, choice, uid)
        end,
        play = play,
        potion = function(slot, target, id)
            assert(run.potions[slot] == id and id ~= 'smoke_bomb')
            return Run.usePotion(run, slot, target)
        end,
        discard_potion = function(slot) return Run.discardPotion(run, slot) end,
        choose_hand = function(uid, mode)
            local choice = assert(run.combat.pendingHandChoice)
            assert(choice.mode == mode)
            return Run.chooseHand(run, {uid}, choice.token, run.combatGeneration)
        end,
        choose_pile = function(uids, mode)
            local choice = assert(run.combat.pendingPileChoice)
            assert(choice.mode == mode)
            return Run.choosePile(run, uids, choice.token, run.combatGeneration)
        end,
        end_turn = function() return Run.endTurn(run) end,
        gold = function() return Run.claimGoldReward(run) end,
        stolen_gold = function() return Run.claimStolenGoldReward(run) end,
        card_reward = function(index) return Run.claimCardReward(run, index) end,
        potion_reward = function(accept)
            if accept then return Run.claimPotionReward(run) end
            return Run.skipPotionReward(run)
        end,
        relic_reward = function(index) return Run.claimRelicReward(run, index) end,
        leave_rewards = function() return Run.leaveCombatRewards(run) end,
        complete_combat = function() return Nodes.completeCombat(run, map) end,
        rest = function() return Nodes.rest(run) end,
        upgrade = function(uid) return Nodes.upgrade(run, uid) end,
        claimTreasure = function() return Nodes.claimTreasure(run) end,
        claimBossTreasure = function(index) return Nodes.claimBossTreasure(run, index) end,
        mandatory_relic_choice = chooseRelic,
        buyCardSlot = function(slot) return Nodes.buyCardSlot(run, slot) end,
        buyRelic = function(id) return Nodes.buyRelic(run, id) end,
        buyPotion = function(slot) return Nodes.buyPotion(run, slot) end,
        removeCard = function(uid) return Nodes.removeCard(run, uid) end,
        leaveShop = function() return Nodes.leaveShop(run) end,
    }

    local rooms, awakenedForms = 0, {}
    for index, row in ipairs(tape) do
        local floor, act, phase, hp, battleHp, input = table.unpack(row)
        local name, a, b, c, d = table.unpack(input, 1, 5)
        local context = ('%s input %d (%s) on floor %d'):format(case.role, index, name, floor)
        local invoked, ok, reason = pcall(assert(commands[name], context), a, b, c, d)
        assert(invoked, context .. ': ' .. tostring(ok))
        assert(ok == true, context .. ': ' .. tostring(reason))
        assert(run.floor == floor and map.floor == floor and run.act == act and run.phase == phase
            and run.hp == hp, context .. ': progression or HP changed')
        if battleHp then
            assert(run.combat and run.combat.player.hp == battleHp, context .. ': battle HP changed')
        end
        if name == 'enter' then
            rooms = rooms + 1
            assert(rooms == floor and run.nodeFlow.type == b and run.nodeFlow.encounterId == c, context)
            -- Defect's recorded first boss reward is Runic Dome.
            local hidden = floor >= (case.hiddenIntentsFromFloor or math.huge)
            assert(Relics.boss.hidesIntents(run) == hidden, context .. ': enemy intent visibility changed')
            print(('TASK62_ROOM role=%s floor=%d act=%d room=%s encounter=%s'):format(
                case.role, floor, act, b, tostring(c)))
        end
        if floor == 50 and run.combat then
            for _, enemy in ipairs(run.combat.enemies) do
                if enemy.definitionId == 'awakened_one' and enemy.hp > 0 then
                    awakenedForms[enemy.awakenedForm] = true
                end
            end
        end
    end

    assert(awakenedForms[1] and awakenedForms[2], case.role .. ': Awakened One forms missing')
    assert(rooms == 51 and run.act == 3 and run.floor == 51 and run.hp == case.hp)
    assert(run.lastResult.outcome == 'victory' and run.phase == 'victory')
    assert(run.nodeFlow.result == 'normal_victory')
    host:refresh()
    awaitReady()
    assert(host.mode == 'victory' and F.statValue(root, 'floor') == '51 / 51')
    assert(#signals == 0)
    click('menuPanel', 'settle')
    local repeated, reason = host:settle()
    assert(repeated == false and reason == 'settlement_already_requested')
    assert(#signals == 1 and signals[1] == 'ABYSS_WIN')
    print(('TASK62_VICTORY role=%s seed=%s floor=51 hp=%d actions=%d awakened_forms=2 ending=%s settlement=%s calls=1 duplicate=rejected'):format(
        case.role, seed, run.hp, #tape, run.nodeFlow.result, signals[1]))
end

for _, case in ipairs(cases) do replay(case) end
print('TASK62_TWO_ROLE_PASS 2')
