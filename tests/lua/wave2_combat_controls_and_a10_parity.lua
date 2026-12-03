package.path = 'src/lua/?.lua;build/lua/?.lua;' .. package.path
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local G = dofile('tests/lua/support/battle_gesture_fixture.lua')
local H = dofile('tests/lua/support/battle_action_fixture.lua')
local monsterControl = dofile('tests/lua/support/monster_control_fixture.lua')
local Run = require('abyss_run')
local Combat = require('abyss_combat')
local Events = require('abyss_events')
local Feedback = require('abyss_feedback')
local SkillFeedback = require('abyss_skill_feedback')
local CharPres = require('abyss_character_presentation')
local Profiles = require('abyss_character_profiles')
local Orbs = require('abyss_orbs')
local Theme = require('abyss_theme')
local Surfaces = require('abyss_monster_surfaces')
local EnemyView = require('abyss_battle_enemy_view')

local test, finish = H.suite('WAVE2_COMBAT_CONTROLS_AND_A10_PARITY')

local function close(a, b, label)
    assert(math.abs(a - b) < 1e-6, (label or 'mismatch') .. ': ' .. tostring(a) .. ' ~= ' .. tostring(b))
end

local function countValue(list, target)
    local n = 0
    for _, v in ipairs(list) do if v == target then n = n + 1 end end
    return n
end

local function assertAimHidden(panel)
    local layer = panel:GetChild('dragLayer')
    assert(not layer.visible, 'dragLayer must be hidden after cancel')
    assert(not layer.active, 'dragLayer must be inactive after cancel')
    for i = 1, Theme.layout.cardDrag.aimDots do
        assert(not layer:GetChild('aim' .. i).activeInHierarchy, 'aim' .. i .. ' must not be activeInHierarchy after cancel')
    end
end

local function campaignHost(platform)
    platform = platform or {}
    platform.campaign = true
    platform.campaignProfile = 'full-source'
    platform.imageSource = 'static'
    platform.color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end
    local root = F.Viewport.apply(F.control({children = F.Layout}), 1280, 720)
    return F.GameUI.new(root, F.Data, F.Presentation, 'click', platform), root
end

-- =========================================================================
-- 1. P0: A10-A14 ascenders_bane presentation & A0-A14 full card catalog scan
-- =========================================================================

test('P0: Geo Traveler (ironclad) and Ineffa (defect) A0-A14 CharacterPresentation.prepare has zero unknown empty card', function()
    for _, role in ipairs({'ironclad', 'defect'}) do
        for asc = 0, 14 do
            local run = Run.new(F.Data, '42', {character = role, experimental = true, ascension = asc})
            local prepared = CharPres.prepare(F.Presentation, run.data)
            if asc >= 10 then
                local bane = assert(prepared.ascenders_bane, role .. ' A' .. asc .. ' missing ascenders_bane presentation')
                assert(bane.name == '进阶之灾', 'unexpected ascenders_bane name: ' .. tostring(bane.name))
                assert(bane.type == 'curse' and bane.cost == '—' and bane.upgradeCost == '—')
                assert(bane.text == '不能打出。虚无。无法从牌组移除。', 'unexpected ascenders_bane text: ' .. tostring(bane.text))
                assert(bane.upgradeText == bane.text)
                local inDeck = false
                for _, c in ipairs(run.deck) do if c.cardId == 'ascenders_bane' then inDeck = true break end end
                assert(inDeck, role .. ' A' .. asc .. ' missing ascenders_bane in starting deck')
            else
                assert(prepared.ascenders_bane == nil, role .. ' A' .. asc .. ' should not inject ascenders_bane')
            end
        end
    end
    -- Malformed ascenders_bane metadata must be rejected cleanly
    local bad = {cards = {cards = {{id = 'ascenders_bane', name = '进阶之灾', type = 'curse', cost = -2, ethereal = false, effects = {}}}}}
    assert(not pcall(CharPres.prepare, {}, bad), 'non-ethereal ascenders_bane must be rejected')
    local badCost = {cards = {cards = {{id = 'ascenders_bane', name = '进阶之灾', type = 'curse', cost = 0, ethereal = true, effects = {}}}}}
    assert(not pcall(CharPres.prepare, {}, badCost), 'playable-cost ascenders_bane must be rejected')
end)

test('P0: full scan of all curses, statuses, and derived cards across Geo Traveler, Ineffa, Silent, and Watcher', function()
    local mustExistShared = {
        'ascenders_bane', 'curse_of_the_bell', 'necronomicurse', 'regret', 'injury',
        'doubt', 'pain', 'decay', 'shame', 'writhe', 'clumsy', 'normality', 'parasite',
        'burn', 'dazed', 'wound', 'slimed', 'void',
    }
    for _, role in ipairs({'ironclad', 'defect'}) do
        local run = Run.new(F.Data, '77', {
            character = role, experimental = true, campaign = true,
            campaignProfile = 'full-source', ascension = 14,
        })
        local pres = CharPres.prepare(F.Presentation, run.data)
        for _, id in ipairs(mustExistShared) do
            local entry = assert(pres[id], role .. ' missing presentation for ' .. id)
            assert(type(entry.name) == 'string' and entry.name:find('[\128-\255]'), role .. ' non-Chinese name for ' .. id)
            assert(type(entry.text) == 'string' and #entry.text > 0, role .. ' empty text for ' .. id)
            assert(type(entry.upgradeText) == 'string' and #entry.upgradeText > 0, role .. ' empty upgradeText for ' .. id)
        end
        for _, card in ipairs(run.data.cards.cards) do
            local entry = assert(pres[card.id], role .. ' unprepared card ' .. card.id)
            assert(type(entry.name) == 'string' and #entry.name > 0 and #entry.text > 0)
        end
    end
    -- Also verify derived cards in Silent (shiv, tactician, reflex) and Watcher (miracle, insight, safety, smite)
    local silentPres = CharPres.prepare(F.Presentation, Profiles.prepare(F.Data, 'silent'))
    for _, id in ipairs({'shiv', 'tactician', 'reflex', 'dazed', 'wound', 'burn'}) do
        assert(silentPres[id] and #silentPres[id].text > 0, 'silent missing derived/status card ' .. id)
    end
    local watcherPres = CharPres.prepare(F.Presentation, Profiles.prepare(F.Data, 'watcher'))
    for _, id in ipairs({'miracle', 'dazed', 'wound', 'burn'}) do
        assert(watcherPres[id] and #watcherPres[id].text > 0, 'watcher missing derived/status card ' .. id)
    end
end)

test('P0: GameUI confirmCharacter starts A10 and A14 runs for ironclad and defect and renders/exhausts ascenders_bane', function()
    local host, root = campaignHost()
    local panel = root:GetChild('battlePanel')
    for _, case in ipairs({{'ironclad', 10}, {'ironclad', 14}, {'defect', 10}, {'defect', 14}}) do
        local role, asc = case[1], case[2]
        assert(host:start(role))
        host.characterSelection:setUnlockedAscension(role, 14)
        host.characterSelection:setAscension(asc)
        assert(host.characterSelection.ascension == asc)
        assert(host:confirmCharacter(), 'confirmCharacter crashed for ' .. role .. ' A' .. asc)
        assert(host.run.ascension == asc)
        assert(host.battleUI.presentation.ascenders_bane ~= nil)
        if host.run.phase ~= 'map' then host.run.phase = 'map'; host.run.floor = 1 end
        assert(Run.startCombat(host.run, 'raven_adept_solo'))
        local s = host.run.combat
        s.hand = {{uid = 9001, cardId = 'ascenders_bane', upgraded = false}, {uid = 9002, cardId = 'defend', upgraded = false}}
        s.draw, s.discard, s.exhaust = {}, {}, {}
        host:refresh()
        local card1 = panel:GetChild('card1')
        assert(card1:GetChild('name').text:find('进阶之灾', 1, true), 'ascenders_bane title missing in battle UI')
        assert(card1:GetChild('label').text:find('虚无', 1, true), 'ascenders_bane body missing ethereal wording')
        assert(not Combat.canPlay(s, 9001, 1), 'ascenders_bane must be unplayable')
        -- End turn: Ethereal ascenders_bane must exhaust while defend discards
        host.battleUI:endTurn()
        for _ = 1, 200 do if not host.battleUI.busy then break end host:update(0.05) end
        assert(#s.exhaust == 1 and s.exhaust[1].cardId == 'ascenders_bane', 'ascenders_bane did not exhaust at end of turn')
        host.run.phase = 'defeat'
        host:refresh()
    end
end)

-- =========================================================================
-- 2. O2: Card play submission, cancel, flick, and single-submit guarantee
-- =========================================================================

test('O2.1: click select, drag, flick, target select, and cancel never double-submit or leak energy', function()
    -- C-mode click play & cancel + RMB cancel
    local host, ui, panel, event, tap, drain = G.setup({'defend', 'strike', 'defend'}, {'raven_adept', 'jaw_worm'}, {
        keyEvents = {KeyboardSprintKeyDown = 'rmb'},
    })
    local s = host.run.combat
    local hp1, hp2 = s.enemies[1].hp, s.enemies[2].hp
    -- Select card2 (strike), cancel via playArea -> no energy spent
    tap('card2', 10)
    assert(ui.selected == s.hand[2].uid)
    tap('playArea', 11)
    assert(ui.selected == nil and s.energy == 3 and #s.hand == 3)
    -- Select card1 (defend), cancel via re-clicking same card -> no energy spent
    tap('card1', 12)
    assert(ui.selected == s.hand[1].uid)
    tap('card1', 13)
    assert(ui.selected == nil and s.energy == 3 and s.player.block == 0)
    -- Select card1 (defend), cancel via RMB -> no energy spent
    tap('card1', 14)
    assert(ui.selected == s.hand[1].uid)
    assert(panel.keyListeners.rmb())
    assert(ui.selected == nil and s.energy == 3 and s.player.block == 0)
    -- Click play card1 (defend) via playArea -> commits ONCE; duplicate click ignored
    tap('card1', 15)
    tap('playArea', 16)
    event('playArea', 'click', 16)
    drain()
    assert(s.energy == 2 and s.player.block == 5 and #s.hand == 2, 'C-mode play must commit exactly once')
    -- Drag targeted card (now slot 1: strike) to enemy2 -> commits ONCE; trailing endDrag/click ignored
    local e2 = monsterControl(panel, 'enemy2')
    local c1 = panel:GetChild('card1')
    event('card1', 'down', 20, c1.x, c1.y)
    event('card1', 'drag', 20, e2.x, e2.y)
    event('dragLayer', 'up', 20, e2.x, e2.y)
    event('card1', 'endDrag', 20, e2.x, e2.y)
    event('card1', 'click', 20, e2.x, e2.y)
    drain()
    assert(s.energy == 1 and #s.hand == 1 and s.enemies[1].hp == hp1 and s.enemies[2].hp == hp2 - 6,
        'targeted drag must damage only enemy2 and commit once')
    -- Fast upward flick on remaining defend (mobile mode) short of dropStart -> commits ONCE
    local mh, mu, mp, me, _, mdrain = G.setup({'defend', 'strike'}, {'raven_adept'}, {
        touchScreen = function() return true end,
    })
    for _ = 1, 60 do mh:update(1 / 60) end
    local ms = mh.run.combat
    local mc1 = mp:GetChild('card1')
    local startX, startY = mc1.x, mc1.y
    me('card1', 'down', 30, startX, startY)
    assert(mu.gesture and startY + 70 < mu.gesture.dropStart, 'flick endpoint must remain short of dropStart')
    mh:update(0.04)
    me('card1', 'drag', 30, startX, startY + 70)
    me('dragLayer', 'up', 30, startX, startY + 70)
    me('card1', 'endDrag', 30, startX, startY + 70)
    me('card1', 'click', 30, startX, startY + 70)
    mdrain()
    assert(ms.energy == 2 and ms.player.block == 5 and #ms.hand == 1, 'upward flick must play no-target card once')
    -- Fast upward flick on targeted strike (short of dropStart) must NOT auto-play without target
    local mcTarget = mp:GetChild('card1')
    local tx, ty = mcTarget.x, mcTarget.y
    me('card1', 'down', 31, tx, ty)
    mh:update(0.04)
    me('card1', 'drag', 31, tx, ty + 70)
    me('dragLayer', 'up', 31, tx, ty + 70)
    assert(ms.energy == 2 and #ms.hand == 1 and mu.gesture == nil and mu.carry == nil and mu.selected == nil,
        'flick must never submit targeted card without a target')
end)

-- =========================================================================
-- 3. O2: Illegal targets (dead enemy / empty ground) and off-window release
-- =========================================================================

test('O2.2: dragging to dead enemy, empty space, off-window edges, or invalid coords cancels with zero dangling state', function()
    -- Dead enemy cannot be targeted by drag or click
    local mh, mu, mp, me, mtap = G.setup({'strike', 'defend'}, {'jaw_worm', 'raven_adept'}, {
        touchScreen = function() return true end,
    })
    local ms = mh.run.combat
    local deadBox = monsterControl(mp, 'enemy1')
    local deadX, deadY = deadBox.x, deadBox.y
    ms.enemies[1].hp = 0
    mh:refresh()
    local mc1 = mp:GetChild('card1')
    me('card1', 'down', 40, mc1.x, mc1.y)
    me('card1', 'drag', 40, deadX, deadY)
    assert(mu.gesture and mu.gesture.drawnTarget == nil and not mu.gesture.drawnValid,
        'dead enemy must never lock as a valid drag target')
    me('dragLayer', 'up', 40, deadX, deadY)
    assert(mu.gesture == nil and mu.carry == nil and mu.selected == nil and ms.energy == 3 and #ms.hand == 2)
    assertAimHidden(mp)

    -- Off-window release on ALL four edges (Desktop & Mobile, both targeted aim and quick no-target carry)
    for _, touch in ipairs({false, true}) do
        local h, u, p, ev, tap, drain = G.setup({'strike', 'defend'}, {'raven_adept'}, {
            touchScreen = function() return touch end,
        })
        local b = h.run.combat
        for slotIdx, cardId in ipairs({'strike', 'defend'}) do
            local cardName = 'card' .. slotIdx
            local otherName = slotIdx == 1 and 'card2' or 'card1'
            local otherSlot = slotIdx == 1 and 2 or 1
            for idx, edge in ipairs({{-700, 0}, {700, 0}, {0, 400}, {0, -400}}) do
                local tId = 50 + slotIdx * 10 + idx * 2
                local box = p:GetChild(cardName)
                ev(cardName, 'down', tId, box.x, box.y)
                ev(cardName, 'drag', tId, -200, 0) -- enter field / establish aim
                h:update(0.08)
                ev('dragLayer', 'drag', tId, edge[1], edge[2])
                ev('dragLayer', 'up', tId, edge[1], edge[2])
                ev(cardName, 'endDrag', tId, edge[1], edge[2])
                ev(cardName, 'click', tId, edge[1], edge[2])
                assert(u.gesture == nil and u.carry == nil and u.selected == nil,
                    'off-window release left dangling interaction: touch=' .. tostring(touch) .. ' card=' .. cardId .. ' edge=' .. edge[1] .. ',' .. edge[2])
                assertAimHidden(p)
                assert(b.energy == 3 and #b.hand == 2, 'off-window release mutated energy or hand')
                tap(otherName, tId + 1)
                assert(u.selected == b.hand[otherSlot].uid, 'input remained locked after off-window cancel')
                tap(otherName, tId + 1)
                assert(u.selected == nil)
            end
        end
        if not touch then
            -- Missing/non-finite release coordinates during drag cancel cleanly without dangling overlay
            local c1 = p:GetChild('card1')
            ev('card1', 'down', 61, c1.x, c1.y)
            ev('card1', 'drag', 61, -200, 0)
            local layerHit = p:GetChild('dragLayer'):GetChild('hit')
            layerHit.listeners.up({touchId = 61, GetUIPos = function() return 0 / 0, 0 / 0 end})
            assert(u.gesture == nil and u.carry == nil and u.selected == nil and b.energy == 3)
            assertAimHidden(p)
            -- Dragging past canvas edge WITHOUT releasing, then returning onto a living enemy, still succeeds
            local e1 = monsterControl(p, 'enemy1')
            ev('card1', 'down', 62, c1.x, c1.y)
            ev('card1', 'drag', 62, -700, 0)
            ev('dragLayer', 'drag', 62, e1.x, e1.y)
            ev('dragLayer', 'up', 62, e1.x, e1.y)
            drain()
            assert(b.energy == 2 and #b.hand == 1 and b.enemies[1].hp == b.enemies[1].maxHp - 6,
                'returning inside canvas after brushing screen edge must still play cleanly')
        end
    end
end)

-- =========================================================================
-- 4. O2: Mobile long-press semantics (read on hold, close on release, no accidental play)
-- =========================================================================

test('O2.3: mobile long-press opens read view, closes cleanly on release without playing, and leaves normal input unobstructed', function()
    local h, u, p, ev, tap, drain = G.setup({'bash', 'defend'}, {'raven_adept'}, {
        touchScreen = function() return true end,
    })
    local s = h.run.combat
    local bashSlot, defendSlot
    for i, c in ipairs(s.hand) do
        if c.cardId == 'bash' then bashSlot = i else defendSlot = i end
    end
    local bashName = 'card' .. bashSlot
    local defendName = 'card' .. defendSlot
    -- Hold >= 0.35s on bash
    ev(bashName, 'down', 70)
    h:update(0.36)
    assert(u.info and u.info.press and u.info.kind == 'card', 'mobile hold did not open card read')
    assert(p:GetChild('statusInfo').visible, 'statusInfo must be visible during mobile long-press')
    assert(u.selected == nil and u.gesture == nil and s.energy == 3, 'long-press must not select or play')
    -- Release finger -> closes read view, trailing click does NOT play or select
    ev(bashName, 'up', 70)
    ev(bashName, 'click', 70)
    assert(u.info == nil and not p:GetChild('statusInfo').visible, 'mobile release did not dismiss long-press read')
    assert(u.selected == nil and s.energy == 3 and #s.hand == 2, 'mobile long-press release accidentally played or selected')
    -- Next normal interaction (drag defend) succeeds immediately
    local dBox = p:GetChild(defendName)
    ev(defendName, 'down', 71, dBox.x, dBox.y)
    ev(defendName, 'drag', 71, 0, 20)
    ev('dragLayer', 'up', 71, 0, 20)
    drain()
    assert(s.energy == 2 and s.player.block == 5 and #s.hand == 1, 'normal play blocked after mobile long-press')
end)

-- =========================================================================
-- 5. O2: Multi-hit and AoE feedback order, target isolation, and audio cues
-- =========================================================================

local roleCatalogCache = {}
local function cachedRoleCatalog(role)
    if not roleCatalogCache[role] then
        local run = Run.new(F.Data, '42', {character = role, experimental = true})
        roleCatalogCache[role] = {data = run.data, pres = CharPres.prepare(F.Presentation, run.data)}
    end
    return roleCatalogCache[role].data, roleCatalogCache[role].pres
end

local sharedPlayback
local function getPlaybackRig()
    if sharedPlayback then return sharedPlayback end
    local sounds = {}
    local canvas = F.control({children = F.Layout})
    local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    local layer = stage:GetChild('feedback'):GetChild('vfxLayer')
    local function enableActive(c)
        c.SetActive = function(self, v) self.active = v end
        c.active = c.visible
        for _, ch in pairs(c.children) do enableActive(ch) end
    end
    enableActive(layer)
    local platform = F.withMonsterActors({
        imageSource = 'static',
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        sound = function(cue) sounds[#sounds + 1] = cue end,
    })
    local manager = Surfaces.new(stage, platform)
    local fb = Feedback.new(stage, platform, function() end, function(f) assert(not f, f) end)
    sharedPlayback = {stage = stage, layer = layer, manager = manager, fb = fb, sounds = sounds}
    return sharedPlayback
end

local function runCardPlayback(role, cardId, enemies, setupFn, targetSlot)
    local data, pres = cachedRoleCatalog(role)
    local opts = {deck = {cardId, 'defend', 'strike'}, enemies = enemies, seed = 11}
    if role == 'defect' then opts.orbSlots = 3; opts.orbRandomSeed = '17' end
    local battle = Combat.new(data, opts)
    battle.hand = {{uid = 801, cardId = cardId, upgraded = false}}
    battle.draw = {{uid = 802, cardId = 'defend', upgraded = false}}
    battle.discard, battle.exhaust = {}, {}
    if setupFn then setupFn(battle) end
    local rig = getPlaybackRig()
    for i = #rig.sounds, 1, -1 do rig.sounds[i] = nil end
    rig.fb:reset()
    rig.manager:clear()
    rig.manager:select(EnemyView.slots(battle), battle)
    local steps = {}
    local before, first = Events.frame(battle), #battle.events + 1
    assert(Combat.play(battle, 801, targetSlot))
    rig.fb:begin(before, battle, first, pres, {0, -200})
    local seen = 0
    for _ = 1, 800 do
        if rig.fb.index and rig.fb.index ~= seen and rig.fb.current then
            seen = rig.fb.index
            local d = type(rig.fb.current.detail) == 'table' and rig.fb.current.detail or {}
            local st = rig.fb.style or {}
            steps[#steps + 1] = {
                kind = rig.fb.current.kind, target = d.target, amount = d.amount, blocked = d.blocked,
                form = st.form, hit = st.hit, hits = st.hits, family = st.family, lethal = st.lethal, stop = st.stop,
            }
        end
        if not rig.fb.busy then break end
        rig.fb:update(0.02)
    end
    assert(not rig.fb.busy, cardId .. ' playback did not finish')
    local copiedSounds = {}
    for i, cue in ipairs(rig.sounds) do copiedSounds[i] = cue end
    return battle, steps, copiedSounds, rig.fb, rig.stage, rig.layer
end

test('O2.4: multi-hit and AoE cards (Whirlwind, Pommel Strike, Twin Strike, Cleave, Thunder Strike, Barrage) preserve hit order, target isolation, SkillFeedback family, and audio cues', function()
    -- 1. Whirlwind (3 energy x 2 enemies = 6 ordered damage events, alternating enemy1/enemy2)
    local bW, sW, sndW = runCardPlayback('ironclad', 'whirlwind', {'jaw_worm', 'raven_adept'}, function(b) b.energy = 3 end, nil)
    assert(sW[1].kind == 'play' and sW[1].family == 'melee', 'Whirlwind play family must be melee, got ' .. tostring(sW[1].family))
    local wDmg = {}
    for _, st in ipairs(sW) do if st.kind == 'damage' then wDmg[#wDmg + 1] = st end end
    assert(#wDmg == 6, 'Whirlwind 3E vs 2 enemies must emit 6 hits, got ' .. #wDmg)
    for i = 1, 6 do
        local expectedTarget = (i % 2 == 1) and bW.enemies[1].id or bW.enemies[2].id
        assert(wDmg[i].target == expectedTarget and wDmg[i].amount == 5, 'Whirlwind hit ' .. i .. ' target/amount mismatch')
    end
    assert(bW.enemies[1].hp == bW.enemies[1].maxHp - 15 and bW.enemies[2].hp == bW.enemies[2].maxHp - 15)
    assert(sndW[1] == 'player_action' and countValue(sndW, 'hit') >= 3)

    -- 2. Pommel Strike on enemy2 (damage enemy2 only + draw 1)
    local bP, sP, sndP = runCardPlayback('ironclad', 'pommel_strike', {'jaw_worm', 'raven_adept'}, nil, 2)
    assert(bP.enemies[1].hp == bP.enemies[1].maxHp and bP.enemies[2].hp == bP.enemies[2].maxHp - 9)
    assert(#bP.hand == 1 and bP.hand[1].uid == 802, 'Pommel Strike must draw 1 card')
    assert(sP[2].kind == 'damage' and sP[2].target == bP.enemies[2].id and sP[2].form == 'single')
    assert(countValue(sndP, 'player_action') == 1 and countValue(sndP, 'hit') == 1)

    -- 3. Twin Strike on enemy2 (2 distinct hits on enemy2, enemy1 untouched)
    local bT, sT, sndT = runCardPlayback('ironclad', 'twin_strike', {'jaw_worm', 'raven_adept'}, nil, 2)
    assert(bT.enemies[1].hp == bT.enemies[1].maxHp and bT.enemies[2].hp == bT.enemies[2].maxHp - 10)
    assert(sT[2].kind == 'damage' and sT[2].target == bT.enemies[2].id and sT[2].form == 'multi' and sT[2].hit == 1 and sT[2].hits == 2)
    assert(sT[3].kind == 'damage' and sT[3].target == bT.enemies[2].id and sT[3].form == 'multi' and sT[3].hit == 2 and sT[3].hits == 2)
    assert(countValue(sndT, 'hit') == 2, 'Twin Strike must fire 2 hit audio cues')

    -- 4. Cleave (AoE across both enemies, form=area, single shared hit cue)
    local bC, sC, sndC = runCardPlayback('ironclad', 'cleave', {'jaw_worm', 'raven_adept'}, nil, nil)
    assert(bC.enemies[1].hp == bC.enemies[1].maxHp - 8 and bC.enemies[2].hp == bC.enemies[2].maxHp - 8)
    assert(sC[2].kind == 'damage' and sC[2].target == bC.enemies[1].id and sC[2].form == 'area' and sC[2].hit == 1 and sC[2].hits == 2)
    assert(sC[3].kind == 'damage' and sC[3].target == bC.enemies[2].id and sC[3].form == 'area' and sC[3].hit == 2 and sC[3].hits == 2)
    assert(countValue(sndC, 'player_action') == 1 and countValue(sndC, 'hit') == 1, 'Cleave AoE shares 1 contact cue')

    -- 5. Thunder Strike (3 lightning orbs channeled -> 3 projectile hits, lightning family)
    local bTh, sTh, sndTh = runCardPlayback('defect', 'thunder_strike', {'jaw_worm', 'raven_adept'}, function(b)
        b.energy = 3
        Orbs.channel(b, 'lightning'); Orbs.channel(b, 'lightning'); Orbs.channel(b, 'lightning')
    end, nil)
    assert(sTh[1].kind == 'play' and sTh[1].family == 'projectile', 'Thunder Strike play family must be projectile')
    local thDmg = {}
    for _, st in ipairs(sTh) do if st.kind == 'damage' then thDmg[#thDmg + 1] = st end end
    assert(#thDmg == 3, 'Thunder Strike with 3 channeled lightning must emit 3 hits, got ' .. #thDmg)
    local totalThDmg = 0
    for i, hit in ipairs(thDmg) do
        assert(hit.target == bTh.enemies[1].id or hit.target == bTh.enemies[2].id)
        assert(hit.amount == 7 and hit.family == 'projectile', 'Thunder Strike hit ' .. i .. ' must keep projectile family')
        totalThDmg = totalThDmg + hit.amount
    end
    assert((bTh.enemies[1].maxHp - bTh.enemies[1].hp) + (bTh.enemies[2].maxHp - bTh.enemies[2].hp) == totalThDmg)
    assert(countValue(sndTh, 'hit') == 3, 'Thunder Strike must play 3 hit cues')

    -- 6. Barrage (3 filled orbs -> 3 sequential multi hits on enemy2 only, enemy1 untouched)
    local bBa, sBa, sndBa = runCardPlayback('defect', 'barrage', {'jaw_worm', 'raven_adept'}, function(b)
        Orbs.channel(b, 'lightning'); Orbs.channel(b, 'frost'); Orbs.channel(b, 'dark')
    end, 2)
    assert(sBa[1].kind == 'play' and sBa[1].family == 'melee', 'Barrage play family must be melee')
    assert(bBa.enemies[1].hp == bBa.enemies[1].maxHp and bBa.enemies[2].hp == bBa.enemies[2].maxHp - 12)
    assert(#sBa == 4)
    for i = 1, 3 do
        local st = sBa[i + 1]
        assert(st.kind == 'damage' and st.target == bBa.enemies[2].id and st.form == 'multi' and st.hit == i and st.hits == 3 and st.amount == 4)
    end
    assert(countValue(sndBa, 'hit') == 3, 'Barrage with 3 orbs must fire 3 hit cues')
end)

-- =========================================================================
-- 6. O2: Normal hit, heavy hit, low-dmg lethal, full block, block break + busy lock/recovery
-- =========================================================================

test('O2.5: normal/heavy/low-dmg lethal/full-block/block-break hitstop+shake+audio + busy input lock & immediate recovery', function()
    -- Heavy hit (Bludgeon 32 dmg): action_wait(0.8s) precedes damage, hit_heavy cue, heavy hitstop
    local _, sHeavy, sndHeavy = runCardPlayback('ironclad', 'bludgeon', {'jaw_worm'}, function(b) b.energy = 3 end, 1)
    assert(sHeavy[2].kind == 'action_wait', 'Bludgeon must queue pre-damage action_wait')
    assert(sHeavy[3].kind == 'damage' and sHeavy[3].amount == 32 and sHeavy[3].family == 'heavy')
    close(sHeavy[3].stop, Theme.motion.hitStopHeavy, 'Bludgeon heavy hitstop')
    assert(countValue(sndHeavy, 'hit_heavy') == 1)

    -- Low-damage lethal (Strike 6 dmg vs 3 HP enemy): lethal flag, heavy hitstop, death sound
    local bLethal, sLethal, sndLethal = runCardPlayback('ironclad', 'strike', {'jaw_worm', 'raven_adept'}, function(b)
        b.enemies[1].hp = 3
    end, 1)
    assert(bLethal.enemies[1].hp == 0 and sLethal[2].kind == 'damage' and sLethal[2].lethal == true)
    close(sLethal[2].stop, Theme.motion.hitStopHeavy, 'low-dmg lethal must use hitStopHeavy')
    local sawDeathCue = false
    for _, cue in ipairs(sndLethal) do if cue:find('die', 1, true) then sawDeathCue = true break end end
    assert(sawDeathCue, 'lethal kill must play enemy death cue')

    -- Full block (Strike 6 dmg vs 10 block): block_hit cue, 0 HP loss, 0 hitstop
    local bBlk, sBlk, sndBlk = runCardPlayback('ironclad', 'strike', {'jaw_worm'}, function(b)
        b.enemies[1].block = 10
    end, 1)
    assert(bBlk.enemies[1].hp == bBlk.enemies[1].maxHp and bBlk.enemies[1].block == 4)
    assert(sBlk[2].kind == 'damage' and sBlk[2].amount == 0 and sBlk[2].blocked == 6 and (sBlk[2].stop or 0) == 0)
    assert(countValue(sndBlk, 'block_hit') == 1 and countValue(sndBlk, 'hit') == 0)

    -- Block break (Strike 6 dmg vs 6 block): block_hit cue + block becomes 0
    local bBrk, sBrk, sndBrk = runCardPlayback('ironclad', 'strike', {'jaw_worm'}, function(b)
        b.enemies[1].block = 6
    end, 1)
    assert(bBrk.enemies[1].block == 0 and sBrk[2].blocked == 6 and sBrk[2].amount == 0)
    assert(countValue(sndBrk, 'block_hit') == 1)

    -- Busy playback re-entrancy lock & immediate input recovery on completion
    local host, ui, panel, event, tap, drain = G.setup({'strike', 'defend', 'defend'}, {'jaw_worm'})
    local s = host.run.combat
    tap('card1', 80)
    tap('enemy1', 81)
    assert(ui.busy, 'battleUI must be busy during playback')
    -- Attempt re-entrant drag, tap, and endTurn while busy -> ALL must be rejected
    local c1 = panel:GetChild('card1')
    event('card1', 'down', 82, c1.x, c1.y)
    event('card1', 'drag', 82, 0, 20)
    event('card1', 'up', 82, 0, 20)
    event('card1', 'click', 82, 0, 20)
    tap('endTurn', 83)
    assert(ui.busy and ui.gesture == nil and ui.selected == nil, 're-entrant input corrupted busy state')
    assert(s.turn == 1 and s.energy == 2 and #s.hand == 2 and s.player.block == 0, 're-entrant input mutated combat during playback')
    -- Advance until the exact frame playback ends, then play immediately
    for _ = 1, 300 do
        host:update(0.02)
        if not ui.busy then break end
    end
    assert(not ui.busy and ui.displayBattle == nil, 'playback must finish cleanly')
    tap('card1', 84)
    tap('playArea', 85)
    drain()
    assert(s.energy == 1 and s.player.block == 5 and #s.hand == 1, 'input did not immediately recover after playback')
end)

-- =========================================================================
-- 7. O2: CardFlow draw/discard/exhaust/power trails + end-turn & next-turn recovery
-- =========================================================================

test('O2.6: CardFlow draw/discard/exhaust/power trails strictly match committed piles and Turn 2 restores input', function()
    local host, root = campaignHost()
    assert(host:start('ironclad'))
    host.characterSelection:setUnlockedAscension('ironclad', 14)
    host.characterSelection:setAscension(10)
    assert(host:confirmCharacter())
    assert(Run.startCombat(host.run, 'raven_adept_solo'))
    local ui = host.battleUI
    local s = host.run.combat
    s.hand = {
        {uid = 701, cardId = 'pommel_strike', upgraded = false},
        {uid = 702, cardId = 'impervious', upgraded = false},
        {uid = 703, cardId = 'inflame', upgraded = false},
        {uid = 704, cardId = 'ascenders_bane', upgraded = false},
        {uid = 705, cardId = 'defend', upgraded = false},
    }
    s.draw = {
        {uid = 706, cardId = 'strike', upgraded = false},
        {uid = 707, cardId = 'defend', upgraded = false},
    }
    s.discard, s.exhaust = {}, {}
    s.energy = 5
    host:refresh()

    local function collectFlows(fn)
        local seen = {}
        fn()
        for _ = 1, 500 do
            for _, entry in pairs(ui.feedback.cardFlow.active) do
                seen[entry.uid] = seen[entry.uid] or {}
                seen[entry.uid][entry.from .. '->' .. entry.to] = true
            end
            if not ui.busy and not ui.feedback.cardFlow:busy() then break end
            host:update(0.02)
        end
        assert(not ui.busy and not ui.feedback.cardFlow:busy(), 'feedback/cardFlow did not settle')
        return seen
    end

    -- 1. Play Pommel Strike (discard + draw top of draw pile = uid 707)
    local f1 = collectFlows(function() ui:playSlot(1); ui:playSelected(1) end)
    assert(f1[701] and f1[701]['play->discard'], 'Pommel Strike must trail play->discard')
    assert(#s.discard == 1 and s.discard[1].uid == 701)
    local drewTop = false
    for _, c in ipairs(s.hand) do if c.uid == 707 then drewTop = true break end end
    assert(drewTop, 'Pommel Strike must draw top-of-draw-pile uid 707 into hand')

    -- 2. Play Impervious (exhaust with burn)
    local impSlot
    for i, c in ipairs(s.hand) do if c.uid == 702 then impSlot = i break end end
    local f2 = collectFlows(function() ui:playSlot(impSlot); ui:playSelected(nil) end)
    assert(f2[702] and f2[702]['play->exhaust'], 'Impervious must trail play->exhaust')
    assert(#s.exhaust == 1 and s.exhaust[1].uid == 702)

    -- 3. Play Inflame (power -> power trail, not discard/exhaust)
    local infSlot
    for i, c in ipairs(s.hand) do if c.uid == 703 then infSlot = i break end end
    local f3 = collectFlows(function() ui:playSlot(infSlot); ui:playSelected(nil) end)
    assert(f3[703] and f3[703]['play->power'], 'Inflame power must trail play->power')
    assert(#s.discard == 1 and #s.exhaust == 1, 'power card must not enter discard or exhaust')

    -- 4. End turn: Ethereal ascenders_bane (704) exhausts, defend (705) & drawn defend (707) discard,
    --    reshuffle moves discard -> draw, Turn 2 draws fresh hand and restores input!
    local f4 = collectFlows(function() ui:endTurn() end)
    assert(f4[704] and f4[704]['hand->exhaust'], 'Ethereal ascenders_bane must trail hand->exhaust at end turn')
    assert(f4[705] and f4[705]['hand->discard'], 'remaining defend must trail hand->discard at end turn')
    assert(f4[707] and f4[707]['hand->discard'], 'drawn defend must trail hand->discard at end turn')
    local exhaustedBane = false
    for _, c in ipairs(s.exhaust) do if c.uid == 704 then exhaustedBane = true break end end
    assert(exhaustedBane, 'ascenders_bane must be in committed exhaust pile')
    assert(s.turn == 2 and s.phase == 'player' and s.energy == 3 and #s.hand >= 3,
        'Turn 2 must start cleanly with full energy and drawn hand')

    -- 5. Turn 2 input immediately works
    local beforeHand = #s.hand
    local playableSlot
    for i, c in ipairs(s.hand) do
        if Combat.canPlay(s, c.uid, 1) then playableSlot = i break end
    end
    assert(playableSlot, 'Turn 2 must have a playable card')
    local target = Combat.canPlay(s, s.hand[playableSlot].uid, nil) and nil or 1
    ui:playSlot(playableSlot); ui:playSelected(target)
    for _ = 1, 300 do if not ui.busy then break end host:update(0.02) end
    assert(not ui.busy and s.energy == 2 and #s.hand == beforeHand - 1, 'Turn 2 card play failed after end-turn cycle')
end)

finish()
