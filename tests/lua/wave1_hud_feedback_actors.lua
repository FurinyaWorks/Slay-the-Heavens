package.path = 'src/lua/?.lua;build/lua/?.lua;' .. package.path
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local H = dofile('tests/lua/support/battle_action_fixture.lua')
local monsterControl = dofile('tests/lua/support/monster_control_fixture.lua')
local Run = require('abyss_run')
local Combat = require('abyss_combat')
local Events = require('abyss_events')
local Feedback = require('abyss_feedback')
local Theme = require('abyss_theme')
local Surfaces = require('abyss_monster_surfaces')
local Powers = require('abyss_monster_power_surfaces')
local EnemyView = require('abyss_battle_enemy_view')
local MonsterArt = require('abyss_monster_art')
local CombatVfx = require('abyss_combat_vfx')

local test, finish = H.suite('WAVE1_HUD_FEEDBACK_ACTORS')

local function close(a, b, label)
    assert(math.abs(a - b) < 1e-6, (label or 'mismatch') .. ': ' .. tostring(a) .. ' ~= ' .. tostring(b))
end

-- 1. Energy denominator: 3/3, 4/4, 6/4, 0/4
test('energy denominator follows display battle rules.player.energyPerTurn (3/3, 4/4, 6/4, 0/4)', function()
    local host, ui, panel = H.setup({'strike', 'defend'}, {'jaw_worm'})
    local battle = host.run.combat
    local function expectEnergy(text, charged)
        assert(panel:GetChild('energy').text == text, 'expected energy ' .. text .. ', got ' .. tostring(panel:GetChild('energy').text))
        assert(panel:GetChild('energyIcon'):GetChild('valueShadow').text == text, 'energy shadow mismatch')
        assert(panel:GetChild('energyIcon'):GetChild('light').visible == charged, 'energy light state mismatch')
    end
    expectEnergy('3/3', true)

    -- Real boss energy relic (+1 energyPerTurn) via Run.obtainRelic + Run.startCombat
    local h2, root2 = F.fixture()
    assert(F.start(h2))
    assert(Run.obtainRelic(h2.run, 'coffee_dripper'))
    assert(Run.startCombat(h2.run, 'raven_adept_solo'))
    h2:refresh()
    local p2 = root2:GetChild('battlePanel')
    assert(h2.run.combat.rules.player.energyPerTurn == 4)
    assert(p2:GetChild('energy').text == '4/4', 'permanent +1 energy relic must show 4/4, got ' .. tostring(p2:GetChild('energy').text))

    -- Temporary excess energy (6/4) and zero energy (0/4) without truncation
    h2.run.combat.energy = 6
    h2.battleUI:render()
    assert(p2:GetChild('energy').text == '6/4', 'excess energy must show 6/4 without truncation, got ' .. tostring(p2:GetChild('energy').text))
    h2.run.combat.energy = 0
    h2.battleUI:render()
    assert(p2:GetChild('energy').text == '0/4' and not p2:GetChild('energyIcon'):GetChild('light').visible)

    -- Verify real playback displayBattle frames preserve 4/4 -> 3/4 and 6/4 -> 5/4
    h2.run.combat.energy = 4
    h2.run.combat.hand = {{uid = 501, cardId = 'defend', upgraded = false}, {uid = 502, cardId = 'defend', upgraded = false}}
    h2:refresh()
    assert(p2:GetChild('energy').text == '4/4')
    h2.battleUI:playSlot(1); h2.battleUI:playSelected(nil)
    assert(h2.battleUI.busy and h2.battleUI.displayBattle ~= nil)
    assert(p2:GetChild('energy').text == '3/4' or p2:GetChild('energy').text == '4/4',
        'playback frame must use /4 denominator, got ' .. tostring(p2:GetChild('energy').text))
    for _ = 1, 100 do if not h2.battleUI.busy then break end h2:update(0.02) end
    assert(p2:GetChild('energy').text == '3/4')

    h2.run.combat.energy = 6
    h2:refresh()
    assert(p2:GetChild('energy').text == '6/4')
    h2.battleUI:playSlot(1); h2.battleUI:playSelected(nil)
    assert(h2.battleUI.busy and h2.battleUI.displayBattle ~= nil)
    assert(p2:GetChild('energy').text == '5/4' or p2:GetChild('energy').text == '6/4',
        'excess playback frame must keep /4 denominator without truncation, got ' .. tostring(p2:GetChild('energy').text))
    for _ = 1, 100 do if not h2.battleUI.busy then break end h2:update(0.02) end
    assert(p2:GetChild('energy').text == '5/4')

    battle.rules.player.energyPerTurn = 4
    battle.energy = 6
    ui:render()
    expectEnergy('6/4', true)
end)

-- 2. Playback HUD snapshot timing (HP, Gold, Relic Counters, Potions, Deck Count) + self.visualQuality
test('Events.frame snapshots relicCounters, potionInventory, and masterDeckCount without sharing mutable tables', function()
    local run = Run.new(F.Data, '42')
    assert(Run.obtainRelic(run, 'pen_nib'))
    assert(Run.obtainPotion(run, 'fire_potion'))
    assert(Run.startCombat(run, 'raven_adept_solo'))
    local s = run.combat
    s.relicCounters.pen_nib = 2
    local snap = Events.frame(s)
    assert(snap.relicCounters and snap.relicCounters.pen_nib == 2)
    assert(snap.potionInventory and snap.potionInventory[1] == 'fire_potion')
    assert(snap.masterDeckCount == #run.deck)
    -- Mutate live combat; snapshot must remain detached
    s.relicCounters.pen_nib = 9
    s.potionInventory[1] = nil
    s.masterDeck[#s.masterDeck + 1] = {id = 'parasite', uid = 9999}
    assert(snap.relicCounters.pen_nib == 2)
    assert(snap.potionInventory[1] == 'fire_potion')
    assert(snap.masterDeckCount == #run.deck)
end)

test('playback top-bar HUD reads displayBattle snapshot instead of settled run, then converges at rest', function()
    local host, root = F.fixture()
    assert(F.start(host))
    local run = host.run
    local ui = host.battleUI
    local panel = root:GetChild('battlePanel')
    assert(Run.obtainRelic(run, 'meat_on_the_bone'))
    assert(Run.obtainRelic(run, 'face_of_cleric'))
    assert(Run.obtainRelic(run, 'kunai'))
    assert(Run.obtainPotion(run, 'fire_potion'))
    run.hp = 20
    assert(Run.startCombat(run, 'raven_adept_solo'))
    local s = run.combat
    s.enemies[1].hp = 1
    s.hand = {{uid = 101, cardId = 'strike', upgraded = false}}
    s.player.gold = 99
    run.gold = 99
    host:refresh()

    local relicBar = root:GetChild('relicBar')
    local kunaiSlot
    for i, id in ipairs(run.relics) do
        if id == 'kunai' then kunaiSlot = i break end
    end
    assert(kunaiSlot, 'kunai slot missing')
    assert(panel:GetChild('player').text == '20/80')
    assert(panel:GetChild('hero'):GetChild('hp').text == '20/80')

    -- Play lethal strike: core immediately settles reward + combat-end healing (20+12+6+1=39/81)
    -- and sets kunai counter to -1, while battleUI is busy replaying!
    ui:playSlot(1)
    ui:playSelected(1)
    assert(run.phase == 'reward', 'core must have settled to reward')
    assert(run.hp == 39 and run.maxHp == 81, 'core must have applied post-combat healing: ' .. run.hp .. '/' .. run.maxHp)
    assert(run.relicCounters.kunai == -1, 'core must have cleared combat-only kunai counter')
    assert(ui.busy and ui.displayBattle ~= nil, 'battleUI must be replaying')

    -- Simulate deck size changing in settled run (e.g. mid-battle obtain) while playback frame still has pre-change count
    local snapDeckCount = ui.displayBattle.masterDeckCount
    assert(snapDeckCount == #run.deck)
    local extra = {id = 'strike', uid = 99999}
    run.deck[#run.deck + 1] = extra
    -- Simulate settled run potion emptied while snapshot still holds fire_potion
    run.potions[1] = nil

    -- Force GameUI refresh mid-playback: nothing may leak settled run state!
    host:refresh()
    assert(panel:GetChild('player').text == '20/80', 'battle top-bar HP leaked settled run: ' .. panel:GetChild('player').text)
    assert(panel:GetChild('hero'):GetChild('hp').text == '20/80', 'hero HP bar leaked settled run')
    assert(root:GetChild('mapPanel'):GetChild('resources'):GetChild('hp').text == '20/80', 'map resources HP leaked settled run')
    assert(not root:GetChild('potionEntry').visible, 'out-of-combat potionEntry leaked during combat playback')
    -- Official deck button count must read snapshot deck count, not settled #run.deck
    local deckNormal = root:GetChild('deckEntry'):GetChild('open'):GetChild('hit'):GetChild('normal')
    assert(deckNormal:GetChild('count').text == tostring(snapDeckCount),
        'deck count leaked settled run: ' .. deckNormal:GetChild('count').text .. ' ~= ' .. tostring(snapDeckCount))
    -- Relic bar kunai counter during playback must show snapshot counter (0 or 1), NOT settled -1 (hidden)!
    assert(host.relicUI.barCounters and (host.relicUI.barCounters.kunai == 0 or host.relicUI.barCounters.kunai == 1),
        'relic barCounters leaked settled -1 during playback: ' .. tostring(host.relicUI.barCounters and host.relicUI.barCounters.kunai))
    local kunaiEntry = host.relicUI:entry(run, kunaiSlot, host.relicUI.barCounters)
    assert(kunaiEntry.status == '计数 ' .. host.relicUI.barCounters.kunai, 'relic entry status leaked settled state: ' .. tostring(kunaiEntry.status))
    local kunaiCounter = relicBar:GetChild('slot' .. kunaiSlot):GetChild('counter')
    if Theme.presentationProfile == 'official-assets-first' then
        assert(kunaiCounter.visible and (kunaiCounter.text == '0' or kunaiCounter.text == '1'),
            'official relic counter leaked settled -1 during playback: visible=' .. tostring(kunaiCounter.visible) .. ' text=' .. tostring(kunaiCounter.text))
    end
    -- Combat potion1 in battlePanel still shows fire_potion from displayBattle.potionInventory
    local p1Face = panel:GetChild('potion1'):GetChild('normal')
    assert(p1Face:GetChild('fireShell').visible and not p1Face:GetChild('emptyShell').visible,
        'combat potion slot leaked settled run.potions during playback')

    -- Relic detail popup opened during playback must also read barCounters snapshot, never settled -1!
    assert(host.relicUI:open(run, kunaiSlot), 'relic detail popup failed to open')
    local relicPanel = root:GetChild('relicPanel')
    assert(host.relicUI.selected.status == '计数 ' .. host.relicUI.barCounters.kunai,
        'relic detail leaked settled -1 during playback: ' .. tostring(host.relicUI.selected.status))
    assert(relicPanel:GetChild('single'):GetChild('status').text == '计数 ' .. host.relicUI.barCounters.kunai)
    assert(host.relicUI:close())

    -- syncBattleHud dirty-check: repeated playback renders with identical snapshot must not rewrite relicBar or deckEntry
    ui:render()
    local refreshBarCalls = 0
    local origRefreshBar = host.relicUI.refreshBar
    host.relicUI.refreshBar = function(self, ...)
        refreshBarCalls = refreshBarCalls + 1
        return origRefreshBar(self, ...)
    end
    local deckHit = root:GetChild('deckEntry'):GetChild('open'):GetChild('hit')
    local deckPaintCalls = 0
    local origDeckGetChild = deckHit.GetChild
    deckHit.GetChild = function(self, name)
        if name == 'hover' then deckPaintCalls = deckPaintCalls + 1 end
        return origDeckGetChild(self, name)
    end
    for _ = 1, 5 do ui:render() end
    deckHit.GetChild = origDeckGetChild
    assert(refreshBarCalls == 0 and deckPaintCalls == 0,
        'syncBattleHud performed redundant writes during unchanged playback frames: relic=' .. tostring(refreshBarCalls) .. ' deck=' .. tostring(deckPaintCalls))

    -- syncBattleHud respects pause/exit menu overlay so relicBar is hidden instead of overlapping menu
    host.exitOpen, host.menuOpen = true, true
    ui:render()
    assert(not relicBar.visible, 'syncBattleHud exposed relicBar over exit/pause menu during playback')
    assert(refreshBarCalls == 1, 'visibility change must trigger exactly one relicBar refresh, got ' .. tostring(refreshBarCalls))
    ui:render()
    assert(refreshBarCalls == 1, 'repeated playback render while menu open must not rewrite relicBar')
    host.exitOpen, host.menuOpen = false, false
    ui:render()
    assert(relicBar.visible, 'closing menu during playback must restore relicBar')
    host.relicUI.refreshBar = origRefreshBar

    -- Restore synthetic deck mutation before draining to verify exact final convergence
    table.remove(run.deck)
    for _ = 1, 200 do if not ui.busy then break end host:update(0.05) end
    for _ = 1, 60 do host:update(0.05) end
    assert(not ui.busy and ui.displayBattle == nil, 'playback did not finish')
    assert(panel:GetChild('player').text == '39/81', 'settled battle top-bar HP mismatch: ' .. panel:GetChild('player').text)
    assert(panel:GetChild('hero'):GetChild('hp').text == '39/81', 'settled hero HP bar must strictly match top-bar HP')
    assert(host.relicUI.barCounters == nil and host.relicUI:entry(run, kunaiSlot).status == nil, 'settled kunai status must clear after playback')
    assert(not kunaiCounter.visible and kunaiCounter.text == '', 'settled kunai counter must hide after playback')
end)

test('non-official runMenu receives self.visualQuality instead of nil platform.visualQuality', function()
    local savedProfile = Theme.presentationProfile
    local ok, err = pcall(function()
        Theme.presentationProfile = 'classic'
        local qualityStub = {
            label = function() return '画质：高' end,
            message = function() return '' end,
            abandon = function() end,
        }
        local host, root = F.fixture()
        host.visualQuality = qualityStub
        local runMenu = root:GetChild('runMenu')
        local qp = F.control({name = 'qualityPreference', children = {
            {name = 'hit', children = {
                {name = 'normal', children = {{name = 'label'}}},
                {name = 'hover', children = {{name = 'label'}}},
                {name = 'pressed', children = {{name = 'label'}}},
                {name = 'disabled', children = {{name = 'label'}}},
            }},
        }})
        runMenu.children.qualityPreference = qp
        host.exitOpen, host.menuOpen = true, true
        host:refresh()
        assert(qp.visible == true, 'non-official runMenu did not receive self.visualQuality')
        assert(qp:GetChild('hit'):GetChild('normal'):GetChild('label').text == '画质：高')
    end)
    Theme.presentationProfile = savedProfile
    assert(ok, err)
end)

-- 3. Dying, Escaping, Split, Summon/Index Shift, and Morph Cleanup
test('dying enemy hides body hit hotspot and 0-HP health bar during 1.8s fade', function()
    local host, ui, panel, _, tap, drain = H.setup({'strike'}, {'jaw_worm', 'raven_adept'})
    local s = host.run.combat
    local victim = s.enemies[1]
    victim.hp = 1
    host:refresh()
    tap('card1', 10)
    tap('enemy1', 11)
    -- Advance until dying starts on victim while enemy2 keeps battle alive
    for _ = 1, 200 do
        if ui.feedback.dying[victim.id] then break end
        host:update(0.01)
    end
    assert(ui.feedback.dying[victim.id], 'victim must enter dying fade')
    ui:render()
    local box = assert(Surfaces.get(panel):find(victim.id))
    assert(box.visible, 'dying portrait container stays visible during fade')
    assert(not box:GetChild('hit').visible, 'dying enemy hit hotspot must be hidden')
    assert(not box:GetChild('hpHit').visible, 'dying enemy hpHit must be hidden')
    for _, name in ipairs({'hpBorder', 'hpTrack', 'hpGhost', 'hpFill', 'hp', 'intentIcon', 'intentHit', 'statusRow', 'name'}) do
        assert(not box:GetChild(name).visible, 'dying enemy leaked visible control: ' .. name)
    end
    -- Drain full 1.8s fade and verify retirement
    drain()
    for _ = 1, 60 do host:update(0.05) end
    assert(not ui.feedback.dying[victim.id] and Surfaces.get(panel):find(victim.id) == nil, 'dying surface must retire')
end)

test('escaping enemy hides hit hotspot and immediately releases power icons without waiting 3s', function()
    local host, ui, panel, _, tap, drain = H.setup({'strike'}, {'looter', 'raven_adept'})
    local s = host.run.combat
    local looter = s.enemies[1]
    Combat.addStatus(looter, 'strength', 2)
    for i, intent in ipairs(looter.intents) do
        if intent.id == looter.ai.escapeIntent then looter.intentIndex = i break end
    end
    host:refresh()
    local box = assert(Surfaces.get(panel):find(looter.id))
    local powerPool = assert(Powers.get(box:GetChild('statusRow')))
    local chip = assert(powerPool:find('strength'), 'looter must have strength power chip before escape')
    assert(chip.visible and not chip.dead)

    tap('endTurn', 20)
    for _ = 1, 200 do
        if ui.feedback.escaping[looter.id] then break end
        host:update(0.01)
    end
    assert(ui.feedback.escaping[looter.id], 'looter must be in escaping state')
    local escBox = assert(Surfaces.get(panel):find(looter.id))
    assert(not escBox:GetChild('hit').visible, 'escaping enemy hit hotspot must be hidden')
    assert(not escBox:GetChild('hpHit').visible, 'escaping enemy hpHit must be hidden')
    assert(not escBox:GetChild('hp').visible, 'escaping enemy HP text must be hidden')
    assert(chip.dead or chip.alive == false, 'escaping enemy power chip must be released immediately, not after 3s')
    assert(Powers.get(escBox:GetChild('statusRow')) == nil or Powers.get(escBox:GetChild('statusRow')):find('strength') == nil,
        'escaping enemy power pool must be cleared immediately')
    drain()
    for _ = 1, 80 do host:update(0.05) end
    assert(Surfaces.get(panel):find(looter.id) == nil)
end)

test('slime split retires parent immediately without 1.8s death fade or death sound and initializes child intents', function()
    local sounds = {}
    local host, ui, panel, _, tap, drain = H.setup({'strike'}, {'spike_slime_l'})
    -- Attach sound spy by wrapping Run/Feedback via a fresh fixture with sound spy
    local canvas = F.control({children = F.Layout})
    local root = F.Viewport.apply(canvas, 1280, 720)
    local platform = F.withMonsterActors({
        seed = 1, prologue = false, campaign = true, imageSource = 'static',
        color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
        cursorEvents = {CursorDown = 'down', CursorDrag = 'drag', CursorUp = 'up', CursorEndDrag = 'endDrag'},
        sound = function(cue) sounds[#sounds + 1] = cue end,
    })
    local g = F.GameUI.new(root, F.Data, F.Presentation, 'click', platform)
    assert(F.start(g))
    assert(Run.startCombat(g.run, 'raven_adept_solo'))
    g.run.combat = Combat.new(F.Data, {deck = {'strike'}, enemies = {'spike_slime_l'}, seed = 11})
    local s = g.run.combat
    local parent = s.enemies[1]
    parent.hp = 36
    g:refresh()
    local bp = root:GetChild('battlePanel')
    local bui = g.battleUI
    -- Hit parent below half HP to queue split intent
    bui:playSlot(1); bui:playSelected(1)
    for _ = 1, 200 do if not bui.busy then break end g:update(0.02) end
    sounds = {}
    -- End turn so parent splits
    bui:endTurn()
    for _, e in ipairs(bui.feedback.queue or {}) do
        assert(e.kind ~= 'death', 'slime split must not enqueue a death event for split parent')
    end
    local sawSplit = false
    for _ = 1, 200 do
        if bui.feedback.current and bui.feedback.current.kind == 'enemy_split' then
            sawSplit = true
            assert(not bui.feedback.dying[parent.id], 'split parent must not enter 1.8s dying fade')
            assert(Surfaces.get(bp):find(parent.id) == nil, 'split parent surface must retire immediately on split frame')
            break
        end
        if not bui.busy then break end
        g:update(0.01)
    end
    assert(sawSplit, 'must observe enemy_split frame')
    for _ = 1, 200 do if not bui.busy then break end g:update(0.02) end
    for _, cue in ipairs(sounds) do
        assert(not cue:find('enemy_die', 1, true), 'slime split must not play death sound: ' .. cue)
    end
    assert(not bui.feedback.dying[parent.id], 'split parent still had dying clock after split')
    assert(#s.enemies == 3 and s.enemies[2] == parent)
    -- Verify both children are visible with initialized source intents
    local c1, c2 = s.enemies[1], s.enemies[3]
    assert(Surfaces.get(bp):find(c1.id) ~= nil and Surfaces.get(bp):find(c2.id) ~= nil)
    g:update(0.55)
    assert(Surfaces.get(bp):find(c1.id):GetChild('intentIcon').visible or Surfaces.get(bp):find(c1.id):GetChild('intent').visible,
        'split child 1 must initialize source intent')
    assert(Surfaces.get(bp):find(c2.id):GetChild('intentIcon').visible or Surfaces.get(bp):find(c2.id):GetChild('intent').visible,
        'split child 2 must initialize source intent')
end)

test('mid-battle summon initializes source intent and survives index shift in updateEnemyIntents/updateEnemyNames', function()
    local host, ui, panel = H.setup({'strike'}, {'jaw_worm'})
    local s = host.run.combat
    local orig = s.enemies[1]
    host:refresh()
    host:update(0.6)
    -- Dynamically summon an enemy to the LEFT of jaw_worm so jaw_worm shifts from index 1 to index 2
    local created = Combat.summonEnemies(s, {{id = 'mad_gremlin', x = -400, y = 0}})
    local spawned = created[1]
    assert(s.enemies[1] == spawned and s.enemies[2] == orig, 'summon must shift existing enemy index')
    -- Call update BEFORE full refresh to verify stale enemyRows index doesn't crash or read wrong enemy
    host:update(0.05)
    -- Now render with the newly spawned enemy while intent view is already shown (firstShow == false)
    host:refresh()
    host:update(0.6)
    local spawnBox = assert(Surfaces.get(panel):find(spawned.id))
    local origBox = assert(Surfaces.get(panel):find(orig.id))
    assert(spawnBox:GetChild('intentIcon').visible, 'dynamically summoned enemy must initialize source intent even after firstShow')
    assert(origBox:GetChild('intentIcon').visible, 'shifted original enemy must retain valid intent')
end)

test('monster surfaces and art detect Guardian defense morph and Awakened One phase2 morph without stale cache', function()
    -- 1. MonsterSurfaces template replacement on Guardian offense -> defense and Awakened One form1 -> form2
    local stage = F.control({name = 'battlePanel', children = {{name = 'actorLayer'}}})
    local createdTemplates = {}
    local api = F.monsterActors()
    local baseInstantiate = api.instantiate
    api.templateIndexByDefinition = {
        guardian = 10, guardian_defense = 11,
        awakened_one = 20, awakened_one_half_dead = 21, awakened_one_form2 = 22,
    }
    api.instantiate = function(index, parent)
        createdTemplates[#createdTemplates + 1] = index
        local backing = index == api.containerTemplateIndex and api.containerTemplateIndex or api.templateIndex
        return baseInstantiate(backing, parent)
    end
    local surfaces = Surfaces.new(stage, {monsterActors = api, nativeMonsterArtEnabled = true})
    local guardian = {id = 'g1', definitionId = 'guardian', hp = 200, maxHp = 240, aiPhase = 'offense', statuses = {}}
    local battle = {}
    surfaces:select({{index = 1, id = guardian.id, actor = guardian}}, battle)
    local boxOffense = assert(surfaces:find(guardian.id))
    assert(createdTemplates[#createdTemplates] == 10)
    -- Morph to defense: surface must replace with defense template (11)
    guardian.aiPhase = 'defense'
    surfaces:select({{index = 1, id = guardian.id, actor = guardian}}, battle)
    local boxDefense = assert(surfaces:find(guardian.id))
    assert(boxDefense ~= boxOffense and boxOffense.alive == false and createdTemplates[#createdTemplates] == 11,
        'Guardian defense morph must swap to defense template')

    -- Awakened One form1 -> half_dead -> form2
    local awakened = {id = 'a1', definitionId = 'awakened_one', hp = 300, maxHp = 300, awakenedForm = 1, halfDead = false, statuses = {}}
    surfaces:select({{index = 1, id = awakened.id, actor = awakened}}, battle)
    local boxF1 = assert(surfaces:find(awakened.id))
    assert(createdTemplates[#createdTemplates] == 20)
    awakened.hp, awakened.halfDead = 0, true
    surfaces:select({{index = 1, id = awakened.id, actor = awakened}}, battle)
    local boxHD = assert(surfaces:find(awakened.id))
    assert(boxHD ~= boxF1 and createdTemplates[#createdTemplates] == 21)
    awakened.hp, awakened.halfDead, awakened.awakenedForm = 300, false, 2
    surfaces:select({{index = 1, id = awakened.id, actor = awakened}}, battle)
    local boxF2 = assert(surfaces:find(awakened.id))
    assert(boxF2 ~= boxHD and createdTemplates[#createdTemplates] == 22)

    -- 2. MonsterArt invalidates pose/tint/asset cache when morphing on a shared template
    local artStage = F.control({name = 'battlePanel', children = {{name = 'actorLayer'}}})
    local sharedApi = F.monsterActors()
    local sharedSurfaces = Surfaces.new(artStage, {monsterActors = sharedApi, nativeMonsterArtEnabled = true})
    local g2 = {id = 'g2', definitionId = 'guardian', hp = 200, maxHp = 240, aiPhase = 'offense', statuses = {}}
    sharedSurfaces:select({{index = 1, id = g2.id, actor = g2}}, battle)
    local gBox = assert(sharedSurfaces:find(g2.id))
    -- Give gBox a monsterArt child so MonsterArt pool activates
    local artRoot = F.control({name = 'monsterArt', children = {
        {name = 'monsterSamples', children = {
            {name = 'group000', children = {{name = 'shape0000'}}},
        }},
    }})
    gBox.children.monsterArt = artRoot
    local offenseAsset = {enemyId = 'guardian', cardId = 'guardian_offense', capacity = 1,
        slots = {{image = 100001, imageType = 'basic', position = {0, 0}, size = {10, 10}, rotation = {0, 0, 0}, colour = {255, 255, 255, 255}, anchorMin = {0.5, 0.5}, anchorMax = {0.5, 0.5}, pivot = {0.5, 0.5}, scale = {1, 1}}}}
    local defenseAsset = {enemyId = 'guardian', cardId = 'guardian_defense', capacity = 1,
        slots = {{image = 100002, imageType = 'basic', position = {0, 0}, size = {10, 10}, rotation = {0, 0, 0}, colour = {200, 180, 120, 255}, anchorMin = {0.5, 0.5}, anchorMax = {0.5, 0.5}, pivot = {0.5, 0.5}, scale = {1, 1}}}}
    local artData = {
        enabled = true, canvas = {100, 100},
        bindings = {guardian = 'off', guardian_defense = 'def'},
        assets = {off = offenseAsset, def = defenseAsset},
    }
    local artPlatform = {imageSource = 'static', imageTypes = {basic = 1}, color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end}
    local art = MonsterArt.new(artStage, artPlatform, artData, sharedSurfaces)
    art:select({{index = 1, id = g2.id, actor = g2}})
    assert(art:write(gBox, 0, 0, 100, {r = 255, g = 255, b = 255, a = 255}))
    assert(artRoot:GetChild('monsterSamples'):GetChild('group000'):GetChild('shape0000').imageId == 100001)
    -- Morph to defense: art must switch to defenseAsset (image 100002) and clear old cache
    g2.aiPhase = 'defense'
    sharedSurfaces:select({{index = 1, id = g2.id, actor = g2}}, battle)
    art:select({{index = 1, id = g2.id, actor = g2}})
    assert(art:write(gBox, 0, 0, 100, {r = 255, g = 255, b = 255, a = 255}))
    assert(artRoot:GetChild('monsterSamples'):GetChild('group000'):GetChild('shape0000').imageId == 100002,
        'MonsterArt kept stale offense sprite after Guardian defense morph')

    -- 3. Darkling alive -> half_dead -> alive symmetrically triggers Art.clearBox on shared template
    local darkling = {id = 'd1', definitionId = 'darkling', hp = 50, maxHp = 50, halfDead = false, statuses = {}}
    sharedSurfaces:select({{index = 1, id = darkling.id, actor = darkling}}, battle)
    local dBox = assert(sharedSurfaces:find(darkling.id))
    local cleared = 0
    local origClearBox = MonsterArt.clearBox
    MonsterArt.clearBox = function(box)
        if box == dBox then cleared = cleared + 1 end
        return origClearBox(box)
    end
    local okDark, errDark = pcall(function()
        darkling.hp, darkling.halfDead = 0, true
        sharedSurfaces:select({{index = 1, id = darkling.id, actor = darkling}}, battle)
        assert(cleared == 1, 'Darkling alive -> half_dead must trigger Art.clearBox, got ' .. tostring(cleared))
        darkling.hp, darkling.halfDead = 25, false
        sharedSurfaces:select({{index = 1, id = darkling.id, actor = darkling}}, battle)
        assert(cleared == 2, 'Darkling half_dead -> alive must symmetrically trigger Art.clearBox, got ' .. tostring(cleared))
    end)
    MonsterArt.clearBox = origClearBox
    assert(okDark, errDark)
end)

-- 4. Unified Pooled VFX Hitstop, Shake, and Flash Sync
local function pooledFeedbackHarness(deck, enemies, setupFn)
    local canvas = F.control({children = F.Layout})
    local stage = F.Viewport.apply(canvas, 1280, 720):GetChild('battlePanel')
    local layer = stage:GetChild('feedback'):GetChild('vfxLayer')
    local function activate(c, value) c.active = value end
    local function enableActive(c)
        c.SetActive = activate
        c.active = c.visible
        for _, child in pairs(c.children) do enableActive(child) end
    end
    enableActive(layer)
    local battle = Combat.new(F.Data, {deck = deck, enemies = enemies, seed = 11})
    if setupFn then setupFn(battle) end
    local platform = F.withMonsterActors({imageSource = 'static', color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end})
    local manager = Surfaces.new(stage, platform)
    manager:select(EnemyView.slots(battle), battle)
    local feedback = Feedback.new(stage, platform, function() end, function(failure) assert(not failure, failure) end)
    local initial, first = Events.frame(battle), #battle.events + 1
    assert(Combat.play(battle, battle.hand[1].uid, deck[1] == 'cleave' and nil or 1))
    feedback:begin(initial, battle, first, F.Presentation, {0, -200})
    for _ = 1, 200 do
        if feedback.current and feedback.current.kind == 'damage' then break end
        feedback:update(0.01)
    end
    assert(feedback.current and feedback.current.kind == 'damage' and layer.active)
    return feedback, battle, stage, layer, manager
end

test('pooled VFX preserves normal hitstop/shake (<15 dmg) and syncs hit flash to hitstop freeze clock', function()
    local fb, battle, _, _, manager = pooledFeedbackHarness({'strike'}, {'jaw_worm'})
    local id = battle.enemies[1].id
    local effect = assert(fb.effects[id])
    close(effect.stop, Theme.motion.hitStop, 'normal HP hit (<15) must keep hitstop')
    assert(fb.vfx.shaker and fb.vfx.shaker.amp == 5, 'normal HP hit must trigger light shake (amp=5)')
    -- Flash synchronization: during hitstop freeze (age < stop), portrait flash must stay at peak (after == 0)
    local portrait = assert(manager:find(id)):GetChild('portrait')
    fb:update(0.001)
    local peakTone = {r = portrait.imageColor.r, g = portrait.imageColor.g, b = portrait.imageColor.b}
    fb:update(0.03) -- still inside 0.05s hitstop
    assert(effect.age < effect.stop)
    assert(portrait.imageColor.r == peakTone.r and portrait.imageColor.g == peakTone.g and portrait.imageColor.b == peakTone.b,
        'pooled hit flash decayed prematurely during hitstop freeze')
    fb:update(0.05) -- now past hitstop, flash should have begun decaying back toward base
    assert(effect.age > effect.stop)
    assert(portrait.imageColor.r ~= peakTone.r or portrait.imageColor.g ~= peakTone.g or portrait.imageColor.b ~= peakTone.b,
        'pooled hit flash did not decay after hitstop freeze ended')
end)

test('pooled VFX preserves heavy hitstop and heavy shake on low-damage lethal blow', function()
    local fb, battle = pooledFeedbackHarness({'strike'}, {'jaw_worm'}, function(s) s.enemies[1].hp = 3 end)
    local effect = assert(fb.effects[battle.enemies[1].id])
    assert(effect.style.lethal == true)
    close(effect.stop, Theme.motion.hitStopHeavy, 'low-damage lethal blow must keep heavy hitstop')
    assert(fb.vfx.shaker and fb.vfx.shaker.amp == 14 and close(fb.vfx.shaker.duration, 0.30) == nil,
        'low-damage lethal blow must trigger heavy lethal shake')
end)

test('pooled VFX distinguishes full block (even high dmg) vs block break vs break+HP damage', function()
    -- High-damage Bludgeon (32 dmg) fully blocked by 40 block: ZERO hitstop, NO heavy shake, NO shield break shards!
    local fbFull, bFull, _, layerFull = pooledFeedbackHarness({'bludgeon'}, {'jaw_worm'}, function(s)
        s.enemies[1].block = 40
    end)
    local effFull = assert(fbFull.effects[bFull.enemies[1].id])
    assert(effFull.stop == 0, 'fully blocked heavy attack must have 0 hitstop, got ' .. tostring(effFull.stop))
    assert(fbFull.vfx.shaker and fbFull.vfx.shaker.amp == 3,
        'fully blocked heavy attack must not trigger heavy shake, got amp=' .. tostring(fbFull.vfx.shaker and fbFull.vfx.shaker.amp))
    -- Bludgeon blunt impact spawns 4 gold sparks, never 6 shield-break shards (which would be 10 total)
    local shardsFull = 0
    for _, c in pairs(layerFull:GetChild('vfxShards').children) do if c.active then shardsFull = shardsFull + 1 end end
    assert(shardsFull == 4, 'full block must not add shield break shards, got ' .. tostring(shardsFull))
    -- Slash Strike (6 dmg) fully blocked by 7 block: 0 shards, 0 hitstop, light shake (amp=3)
    local fbSlashFull, bSlashFull, _, layerSlashFull = pooledFeedbackHarness({'strike'}, {'jaw_worm'}, function(s)
        s.enemies[1].block = 7
    end)
    assert(fbSlashFull.effects[bSlashFull.enemies[1].id].stop == 0)
    assert(fbSlashFull.vfx.shaker and fbSlashFull.vfx.shaker.amp == 3)
    local shardsSlashFull = 0
    for _, c in pairs(layerSlashFull:GetChild('vfxShards').children) do if c.active then shardsSlashFull = shardsSlashFull + 1 end end
    assert(shardsSlashFull == 0, 'slash full block must spawn 0 shards')

    -- Exact block break (6 dmg vs 6 block): 0.045 hitstop + heavy shake (amp=14) + 6 shards
    local fbBreak, bBreak, _, layerBreak = pooledFeedbackHarness({'strike'}, {'jaw_worm'}, function(s)
        s.enemies[1].block = 6
    end)
    local effBreak = assert(fbBreak.effects[bBreak.enemies[1].id])
    close(effBreak.stop, 0.045, 'exact block break must have 0.045 hitstop')
    assert(fbBreak.vfx.shaker and fbBreak.vfx.shaker.amp == 14, 'block break must trigger heavy shake')
    local shardsBreak = 0
    for _, c in pairs(layerBreak:GetChild('vfxShards').children) do if c.active then shardsBreak = shardsBreak + 1 end end
    assert(shardsBreak == 6, 'block break must spawn 6 shield shards')

    -- Block break + HP damage (6 dmg vs 2 block -> 4 HP): hitstop >= 0.05 + heavy shake (amp=14)
    local fbPierce, bPierce = pooledFeedbackHarness({'strike'}, {'jaw_worm'}, function(s)
        s.enemies[1].block = 2
    end)
    local effPierce = assert(fbPierce.effects[bPierce.enemies[1].id])
    close(effPierce.stop, Theme.motion.hitStop, 'block break + HP damage must keep hitstop')
    assert(fbPierce.vfx.shaker and fbPierce.vfx.shaker.amp == 14, 'block break + HP damage must trigger heavy shake')

    -- AoE lethal on enemy1 followed by normal hit on enemy2 must not downgrade heavy shake
    local fbAoe = pooledFeedbackHarness({'cleave'}, {'jaw_worm', 'jaw_worm'}, function(s)
        s.enemies[1].hp = 3
        s.enemies[2].hp = 40
    end)
    assert(fbAoe.vfx.shaker and fbAoe.vfx.shaker.amp == 14)
    fbAoe:update(0.01) -- lands on enemy2 (normal 8 dmg)
    assert(fbAoe.vfx.shaker and fbAoe.vfx.shaker.amp == 14, 'weaker follow-up AoE hit downgraded active lethal shake')
end)

finish()
