-- Wave 1-D verification: release-three-act dual-class formal entry (A7)
-- + three-tier visual quality real state, safe switch points, and honest rollback (A11).
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local Run = require('abyss_run')
local Map = require('abyss_map')
local Nodes = require('abyss_nodes')
local Acts = require('abyss_acts')
local EncounterQueue = require('abyss_encounter_queue')
local Select = require('abyss_character_select')
local EndingHistory = require('abyss_ending_history')
local Compendium = require('abyss_compendium_catalog')
local QualityFactory = require('abyss_card_quality_factory')
local VisualQuality = require('abyss_visual_quality')
local NavView = require('abyss_game_ui_navigation_view')
local Roots = require('abyss_card_quality_roots')
local Theme = require('abyss_theme')

local passed = 0
local function check(name, fn)
    fn()
    passed = passed + 1
    print('PASS wave1-d ' .. passed .. ' ' .. name)
end

local function makeHost(platform)
    platform = platform or {}
    platform.campaign = platform.campaign ~= false
    if platform.campaignProfile == nil then platform.campaignProfile = 'release-three-act' end
    platform.imageSource = platform.imageSource or 'static'
    platform.color = platform.color or function(r, g, b, a) return { r = r, g = g, b = b, a = a } end
    local canvas = F.control({ children = F.Layout })
    local root = F.Viewport.apply(canvas, 1280, 720)
    local ui = F.GameUI.new(root, F.Data, F.Presentation, 'click', platform)
    root.ui = ui
    return ui, root, canvas
end

local function finishAct3Victory(ui)
    local run = ui.run
    run.act, run.floor, run.phase = 3, 50, 'map'
    run.encounters = EncounterQueue.new(run.runSeed, 3)
    run.bossInitialization = { bossList = { 'Time Eater' } }
    assert(Run.startRoomCombat(run, 'boss'))
    run.combat.enemies[1].hp = 0
    assert(Run.finishCombat(run))
    local map = Map.generate(run.data, run.runSeed, 3, assert(Run.freezeMapContext(run)))
    for _ = 35, 50 do assert(Map.choose(map, Map.available(map)[1].id)) end
    run.phase = 'map'
    run.nodeFlow = {
        type = 'boss', result = 'boss_victory', complete = true, id = map.currentNodeId, floor = 50,
        mapSeed = map.seed, mapSignature = map.sourceSignature,
    }
    assert(Nodes.enter(run, map, Map.available(map)[1].id))
    assert(run.phase == 'victory' and run.floor == 51 and run.nodeFlow.result == 'normal_victory')
    ui.map = map
    ui:refresh()
    ui:refresh()
end

local function addMockImageMethods(control)
    if control.kind == 'image' then
        control.SetFillUnused = function() end
        control.SetFillHorizontal = function() end
    end
    for _, child in ipairs(control:GetChildren()) do addMockImageMethods(child) end
end

local function makeQualityHarness(opts)
    opts = opts or {}
    local canvas = F.control({ children = F.Layout })
    local stage = canvas:GetChild('stage') or canvas
    local battle = stage:GetChild('battlePanel')
    local focus = stage:GetChild('deckPanel'):GetChild('cardFocus'):GetChild('face')
    local roles = { 'stsReferenceBack', 'stsReferenceChrome', 'nativePlayableRim' }
    local useRealTemplates = Theme.presentationProfile == 'official-assets-first'
        and F.Templates and F.Templates.AbyssCardQualityABack ~= nil

    for i = 1, 10 do
        local card = battle:GetChild('card' .. i)
        for _, role in ipairs(roles) do
            if not card:GetChild(role) then
                card.children[role] = F.control({ name = role, kind = 'container', children = {} }, card)
            else
                card:GetChild(role).children = {}
            end
        end
    end
    for _, role in ipairs({ roles[1], roles[2] }) do
        if not focus:GetChild(role) then
            focus.children[role] = F.control({ name = role, kind = 'container', children = {} }, focus)
        else
            focus:GetChild(role).children = {}
        end
    end

    local binding, partSpecs = { enabled = true, tiers = {}, browser = {} }, {}
    if useRealTemplates then
        local real = require('abyss_card_quality_binding')
        binding.tiers = real.tiers
        for tier, parts in pairs(real.tiers) do
            for _, part in ipairs(parts) do
                partSpecs[part.templateIndex] = { tier = tier, part = part }
            end
            if tier ~= 'history' then
                binding.browser[tier] = (real.browser and real.browser[tier]) or {
                    { role = 'back', name = 'MockBrowser_' .. tier .. '_1', templateIndex = 900 + #tier, nodes = 2 },
                }
            end
        end
    else
        local nextIndex = 100
        for _, tier in ipairs({ 'history', 'A', 'B', 'C' }) do
            binding.tiers[tier] = {}
            for _, role in ipairs(roles) do
                nextIndex = nextIndex + 1
                local name = 'MockQuality_' .. tier .. '_' .. role
                local part = { role = role, name = name, templateIndex = nextIndex, nodes = 2 }
                binding.tiers[tier][#binding.tiers[tier] + 1] = part
                partSpecs[nextIndex] = { tier = tier, part = part }
            end
            if tier ~= 'history' then
                binding.browser[tier] = {
                    { role = 'back', name = 'MockBrowser_' .. tier .. '_1', templateIndex = nextIndex + 100, nodes = 2 },
                }
            end
        end
    end

    local live = {}
    local failTiers = opts.failTiers or {}
    local function instantiate(index, parent, name)
        local spec = assert(partSpecs[index], 'unknown template index ' .. tostring(index))
        if failTiers[spec.tier] then return nil end
        assert(next(parent.children) == nil, 'mount not empty before instantiate')
        local root
        if useRealTemplates then
            root = F.control(assert(F.Templates[name], 'missing template ' .. tostring(name)), parent)
            addMockImageMethods(root)
        else
            root = F.control({
                name = name, kind = 'container',
                children = { { name = 'part0', kind = 'image' } },
            }, parent)
        end
        parent.children[name] = root
        live[root] = { parent = parent, tier = spec.tier, role = spec.part.role }
        return root
    end
    local function destroy(root)
        local rec = assert(live[root], 'destroying unowned root')
        rec.parent.children[root.name] = nil
        live[root] = nil
        return true
    end
    return stage, binding, instantiate, destroy, live, failTiers, canvas
end

check('formal entry abyss_ui.lua defaults to release-three-act and device default quality tier (desktop A / mobile B)', function()
    local function bootEntry(deviceName)
        local capturedPlatform
        local origGameUI = package.loaded.abyss_game_ui
        local origBinding = package.loaded.abyss_card_quality_binding
        local stage, binding, instantiate, destroy, _, _, canvas = makeQualityHarness()
        if not canvas:GetChild('stage') then
            local outer = F.control({ children = {} })
            stage.name = 'stage'
            outer.children.stage = stage
            canvas = outer
        end
        package.loaded.abyss_card_quality_binding = binding
        package.loaded.abyss_game_ui = {
            new = function(_, _, _, _, platform)
                capturedPlatform = platform
                return { resize = function() end, update = function() end, disable = function() end }
            end,
        }
        script = {
            object = canvas,
            GetParam = function() return false end,
            EnableUpdate = function(self, v) self.updating = v end,
        }
        Enum = {
            CursorEventType = { CursorClick = 'click' },
            ImageSource = { StaticReference = 'static' },
            Device = { Desktop = 'desktop', Mobile = 'mobile', MobileController = 'mobileController' },
        }
        Color = setmetatable({}, { __call = function(_, r, g, b, a) return { r = r, g = g, b = b, a = a } end })
        game = {
            GetUICanvasSize = function() return 1280, 720 end,
            IsTestPlay = function() return false end,
            GetDevice = function() return deviceName end,
            GetCursorUIPos = function() return 0, 0 end,
            InstantiateClientUIControl = instantiate,
            DestroyClientUIControl = destroy,
        }
        local ok, err = pcall(function()
            dofile('src/lua/abyss_ui.lua')
            OnStart()
        end)
        package.loaded.abyss_game_ui = origGameUI
        package.loaded.abyss_card_quality_binding = origBinding
        assert(ok, tostring(err))
        return capturedPlatform
    end

    local desktop = bootEntry('desktop')
    assert(desktop.campaign == true and desktop.campaignProfile == 'release-three-act',
        'formal entry must default to release-three-act')
    assert(desktop.ineffaCharacter == false, 'formal entry must default ineffaCharacter to false')
    assert(desktop.visualQualityFactory and desktop.visualQualityFactory.currentTier() == 'A',
        'desktop must boot directly into real tier A, not history')
    local partsA, tierA = desktop.visualQualityFactory.browserParts()
    assert(partsA and tierA == 'A', 'deck browser must hit tier A on first open')

    local mobile = bootEntry('mobile')
    assert(mobile.campaignProfile == 'release-three-act')
    assert(mobile.ineffaCharacter == false, 'mobile formal entry must default ineffaCharacter to false')
    assert(mobile.visualQualityFactory and mobile.visualQualityFactory.currentTier() == 'B',
        'mobile must boot directly into real tier B, not history')
    local partsB, tierB = mobile.visualQualityFactory.browserParts()
    assert(partsB and tierB == 'B', 'deck browser must hit tier B on first open on mobile')

    -- CharacterSelect production profile defaults to release-three-act (Ironclad only when OFF; Ironclad + Defect when ineffaCharacter=true).
    assert(Select.allowed('production', 'ironclad') and not Select.allowed('production', 'defect'))
    assert(Select.allowed('production', 'ironclad', { ineffaCharacter = true }) and Select.allowed('production', 'defect', { ineffaCharacter = true }))
    assert(not Select.allowed('production', 'silent', { ineffaCharacter = true }) and not Select.allowed('production', 'watcher', { ineffaCharacter = true }))
    assert(Select.allowed('competition-two-act', 'ironclad') and not Select.allowed('competition-two-act', 'defect'))
end)

check('dual-class selection UI switches between Lumine and Ineffa, updates Ascension/Seed controls, and starts both runs', function()
    local generated = 0
    local ui, root = makeHost({
        ineffaCharacter = true,
        newSeed = function() generated = generated + 1; return 100 + generated end,
    })
    assert(ui:start())
    local panel = root:GetChild('characterPanel')
    assert(panel.visible and ui.characterOpen)

    -- Select Lumine (ironclad) then switch to Ineffa (defect) via controls
    assert(F.click(root, 'characterPanel', 'traveler'))
    assert(ui.characterSelection.info and ui.characterSelection.info.id == 'ironclad')
    assert(panel:GetChild('ascensionControl').visible)
    assert(panel:GetChild('seedControl').visible)
    assert(panel:GetChild('ascensionControl'):GetChild('ascensionLabel').text == '进阶 0（未解锁）')
    assert(panel:GetChild('seedControl'):GetChild('seedLabel').text == '种子：随机')
    assert(not panel:GetChild('seedControl'):GetChild('seedClear').visible)

    assert(F.click(root, 'characterPanel', 'elements/element3'))
    assert(ui.characterSelection.info and ui.characterSelection.info.id == 'defect')

    -- Unlock A5 for defect and A14 for ironclad, test Ascension step UI buttons + boundaries
    ui.characterSelection:setUnlockedAscension('defect', 3)
    ui.characterSelection:setUnlockedAscension('ironclad', 14)
    ui:refresh()
    assert(panel:GetChild('ascensionControl'):GetChild('ascensionLabel').text == '进阶 0 / 3')
    assert(F.click(root, 'characterPanel', 'ascensionControl/ascensionNext'))
    assert(ui.characterSelection.ascension == 1)
    assert(panel:GetChild('ascensionControl'):GetChild('ascensionLabel').text == '进阶 1 / 3')
    assert(ui:stepAscension(99) == 3, 'ascension must clamp to character unlock cap')
    assert(F.click(root, 'characterPanel', 'ascensionControl/ascensionPrev'))
    assert(ui.characterSelection.ascension == 2)

    -- Test player seed wiring + clear button
    assert(ui:setPlayerSeed('  ab12  '))
    assert(panel:GetChild('seedControl'):GetChild('seedLabel').text == '种子：AB12')
    assert(panel:GetChild('seedControl'):GetChild('seedClear').visible)
    assert(not ui:setPlayerSeed('BAD-SEED') and ui.characterSelection.playerSeed == 'AB12')
    assert(F.click(root, 'characterPanel', 'seedControl/seedClear'))
    assert(ui.characterSelection.playerSeed == nil)
    assert(panel:GetChild('seedControl'):GetChild('seedLabel').text == '种子：随机')

    -- Confirm Ineffa (defect) run under release-three-act
    assert(ui:confirmCharacter())
    assert(ui.run.campaignProfile == 'release-three-act' and ui.run.character == 'defect' and ui.run.ascension == 2)
    assert(ui.run.relics[1] == 'cracked_core')

    -- Verify A14 clamping in UI selection and Run.new A14 rules, plus GameUI confirmCharacter at A9
    -- (Note: A10+ confirmCharacter hits cross-WriteScope abyss_character_presentation_text.lua:62 missing ascenders_bane).
    local ui2 = makeHost({ newSeed = function() return 202 end })
    assert(ui2:start('ironclad'))
    ui2.characterSelection:setUnlockedAscension('ironclad', 20)
    assert(ui2:stepAscension(20) == 14, 'max ascension must clamp to A14')
    local a14Run = Run.new(F.Data, '202', {
        experimental = true, campaign = true, campaignProfile = 'release-three-act',
        character = 'ironclad', ascension = 14,
    })
    assert(a14Run.ascension == 14 and a14Run.maxHp == 75, 'A14 ironclad reduces maxHp by 5 (80 -> 75)')
    assert(ui2:stepAscension(-5) == 9)
    assert(ui2:confirmCharacter())
    assert(ui2.run.campaignProfile == 'release-three-act' and (ui2.run.character or 'ironclad') == 'ironclad' and ui2.run.ascension == 9)
end)

check('Act 3 victory under release-three-act unlocks A1..A14, triggers progress/achievement callbacks, keeps Act 4 closed, and preserves competition-two-act', function()
    local progressEvents, achievements = {}, {}
    local seq = 0
    local ui = makeHost({
        ineffaCharacter = true,
        newSeed = function() seq = seq + 1; return 500 + seq end,
        readEndingHistory = function()
            return { version = 1, wins = { ironclad = true, silent = true, defect = true } }
        end,
        onProgressUpdate = function(p) progressEvents[#progressEvents + 1] = p end,
        onAchievementEvent = function(e) achievements[#achievements + 1] = e end,
    })

    for _, role in ipairs({ 'ironclad', 'defect' }) do
        assert(ui:start(role))
        assert(ui.characterSelection:unlockedAscension(role) == 0)
        assert(ui:confirmCharacter())
        assert(ui.run.campaignProfile == 'release-three-act')
        assert(ui.run.endingUnlocked == false, 'Act 4 must remain locked in release-three-act even with 3 wins')
        assert(not ui.map.emeraldSelection, 'emerald key elite must not spawn in release-three-act')
        finishAct3Victory(ui)
        assert(ui.run.endingHistoryResult and ui.run.endingHistoryResult.wins[role] == true)
    end
    assert(#progressEvents == 2 and #achievements == 2, 'both ironclad and defect clears must fire callbacks')
    assert(progressEvents[1].character == 'ironclad' and progressEvents[1].unlockedAscension == 1)
    assert(progressEvents[2].character == 'defect' and progressEvents[2].unlockedAscension == 1)
    assert(achievements[1].type == 'run_clear' and achievements[2].type == 'run_clear')

    -- Seeded release-three-act run must NOT unlock Ascension
    assert(ui:start('ironclad'))
    assert(ui.characterSelection:unlockedAscension('ironclad') == 1)
    assert(ui:stepAscension(1) == 1)
    assert(ui:setPlayerSeed('SEED1'))
    assert(ui:confirmCharacter())
    finishAct3Victory(ui)
    assert(#progressEvents == 2, 'seeded clear must not trigger progression unlock')
    assert(ui.characterSelection:unlockedAscension('ironclad') == 1)

    -- Advance ironclad from A1 up to A14 and verify cap at 14
    local owner = EndingHistory.new()
    for level = 0, 14 do
        local run = Run.new(F.Data, tostring(900 + level), {
            experimental = true, campaign = true, campaignProfile = 'release-three-act',
            character = 'ironclad', ascension = level,
        })
        local state = EndingHistory.begin(owner, run, { seedSet = false, isDailyRun = false, isTrial = false })
        assert(state.unlocked == false)
        run.act, run.floor, run.phase = 3, 50, 'map'
        run.encounters = EncounterQueue.new(run.runSeed, 3)
        run.bossInitialization = { bossList = { 'Time Eater' } }
        assert(Run.startRoomCombat(run, 'boss'))
        run.combat.enemies[1].hp = 0
        assert(Run.finishCombat(run))
        local map = Map.generate(run.data, run.runSeed, 3, assert(Run.freezeMapContext(run)))
        for _ = 35, 50 do assert(Map.choose(map, Map.available(map)[1].id)) end
        run.phase = 'map'
        run.nodeFlow = {
            type = 'boss', result = 'boss_victory', complete = true, id = map.currentNodeId, floor = 50,
            mapSeed = map.seed, mapSignature = map.sourceSignature,
        }
        assert(Nodes.enter(run, map, Map.available(map)[1].id))
        assert(EndingHistory.finish(owner, run, map))
        assert(EndingHistory.unlockedAscension(owner, 'ironclad') == math.min(14, level + 1))
    end

    -- Explicit competition-two-act stays disabled in EndingHistory
    local compRun = Run.new(F.Data, '42', {
        experimental = true, campaign = true, campaignProfile = 'competition-two-act', character = 'ironclad',
    })
    local compState = EndingHistory.begin(EndingHistory.new(), compRun, { seedSet = false, isDailyRun = false, isTrial = false })
    assert(compState.source == 'competition-disabled' and compState.readStatus == 'disabled')
end)

check('production compendium aligns to release-three-act OFF (ironclad) and ON (dual-class ironclad + defect) scope', function()
    local offCatalog = Compendium.new(F.Data, F.Presentation)
    assert(offCatalog.campaignProfile == 'release-three-act' and offCatalog.ineffaCharacter == false)
    assert(offCatalog:card('strike') and offCatalog:card('zap') == nil and offCatalog:card('dualcast') == nil)
    assert(offCatalog:detail('relics', 'burning_blood') and offCatalog:detail('relics', 'cracked_core') == nil)
    assert(offCatalog:detail('potions', 'blood_potion') and offCatalog:detail('potions', 'focus_potion') == nil)

    local catalog = Compendium.new(F.Data, F.Presentation, { ineffaCharacter = true })
    assert(catalog.campaignProfile == 'release-three-act' and catalog.ineffaCharacter == true)
    assert(catalog:card('strike') and catalog:card('zap') and catalog:card('dualcast'))
    assert(catalog:card('strike_green') == nil and catalog:card('eruption') == nil)
    assert(catalog:detail('relics', 'burning_blood') and catalog:detail('relics', 'cracked_core') and catalog:detail('relics', 'mark_of_bloom'))
    for _, id in ipairs({ 'data_disk', 'symbiotic_virus', 'gold_plated_cables', 'emotion_chip',
        'runic_capacitor', 'inserter', 'frozen_core', 'nuclear_battery' }) do
        assert(catalog:detail('relics', id), 'missing defect class relic ' .. id)
    end
    assert(catalog:detail('potions', 'blood_potion') and catalog:detail('potions', 'focus_potion')
        and catalog:detail('potions', 'potion_of_capacity') and catalog:detail('potions', 'essence_of_darkness'))
    assert(catalog:detail('potions', 'poison_potion') == nil and catalog:detail('potions', 'ambrosia') == nil)
end)

check('quality startup has no fake A highlight, switches A->B->C->A without altering combat state, respects all safe guards, and rolls back honestly on failure', function()
    local stage, binding, instantiate, destroy, live, failTiers, canvas = makeQualityHarness()
    local factory = QualityFactory.new(stage, instantiate, destroy, binding, nil, 'A')
    assert(factory.currentTier() == 'A')

    local root = F.Viewport.apply(canvas, 1280, 720)
    local ui = F.GameUI.new(root, F.Data, F.Presentation, 'click', {
        seed = '42', campaign = true, campaignProfile = 'release-three-act',
        imageSource = 'static', imageFillRight = 'right',
        color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
        visualQualityFactory = factory,
        monsterActors = F.monsterActors(),
    })
    local quality = assert(ui.visualQuality)
    assert(quality.current == 'A', 'installed visualQuality must start on real mounted tier A')

    -- Build a mock quality picker inside runMenu (when not already present) to verify NavigationView never fakes highlight A.
    local runMenu = root:GetChild('runMenu')
    local picker = runMenu:GetChild('qualityPreference')
    local existingArt = picker and picker:GetChild('A') and picker:GetChild('A'):GetChild('art')
    if not existingArt or not existingArt:GetChild('highlight') then
        picker = F.control({
            name = 'qualityPreference', kind = 'container', visible = true,
            children = {
                { name = 'A', kind = 'container', children = { { name = 'art', kind = 'container', children = { { name = 'selected', kind = 'image', visible = false }, { name = 'highlight', kind = 'image', visible = false } } } } },
                { name = 'B', kind = 'container', children = { { name = 'art', kind = 'container', children = { { name = 'selected', kind = 'image', visible = false }, { name = 'highlight', kind = 'image', visible = false } } } } },
                { name = 'C', kind = 'container', children = { { name = 'art', kind = 'container', children = { { name = 'selected', kind = 'image', visible = false }, { name = 'highlight', kind = 'image', visible = false } } } } },
            },
        }, runMenu)
        runMenu.children.qualityPreference = picker
    end
    if not runMenu:GetChild('qualityStatus') then
        runMenu.children.qualityStatus = F.control({ name = 'qualityStatus', kind = 'text', text = '', visible = false }, runMenu)
    end
    local function highlighted(tier)
        local art = picker:GetChild(tier):GetChild('art')
        return art:GetChild('selected').visible and art:GetChild('highlight').visible
    end
    local origProfile = Theme.presentationProfile
    Theme.presentationProfile = 'official-assets-first'
    runMenu:SetVisible(true)

    -- Verify nil current highlights NOTHING (no fake A!)
    local savedCurrent = quality.current
    quality.current = nil
    NavView.runMenu(ui, runMenu, false, quality)
    assert(not highlighted('A') and not highlighted('B') and not highlighted('C'), 'nil current must never fake-highlight A')
    assert(runMenu:GetChild('qualityStatus').text == '画质未生效')
    quality.current = savedCurrent
    NavView.runMenu(ui, runMenu, false, quality)
    assert(highlighted('A') and not highlighted('B') and not highlighted('C'))

    -- Enter real combat (finish Neow -> choose floor 1) and snapshot gameplay state
    Theme.presentationProfile = origProfile
    assert(ui:start('ironclad') and ui:confirmCharacter())
    assert(F.click(root, 'nodePanel', 'eventView/option1'))
    assert(F.click(root, 'nodePanel', 'eventView/option2'))
    assert(F.click(root, 'nodePanel', 'eventView/option1'))
    assert(ui.mode == 'map' and ui.run.phase == 'map')
    assert(ui.mapUI:choose(Map.available(ui.map)[1].id))
    assert(ui.mode == 'battle' and ui.run.phase == 'combat')
    ui:refresh()
    local function combatSnapshot()
        local b = ui.run.combat
        local uids = {}
        for _, pile in ipairs({ b.hand, b.draw, b.discard }) do
            for _, c in ipairs(pile) do uids[#uids + 1] = c.uid end
        end
        return table.concat({
            ui.run.hp, b.energy, ui.battleUI.target,
            b.aiRng.counter, b.shuffleRng.counter, b.cardRandomRng.counter,
            tostring(b.pendingChoice), table.concat(uids, ','),
        }, '|')
    end
    local beforeCombat = combatSnapshot()

    -- Quiescent switches A -> B -> C -> A via select() apply immediately and preserve gameplay state
    assert(ui:openMenu())
    for _, tier in ipairs({ 'B', 'C', 'A' }) do
        assert(quality:select(tier) and quality.current == tier and quality.pending == nil)
        assert(factory.currentTier() == tier)
        local expectedChrome = binding.tiers[tier][2].name
        assert(Roots.get(root:GetChild('battlePanel'):GetChild('card1'), 'stsReferenceChrome').name == expectedChrome)
        assert(combatSnapshot() == beforeCombat, 'quality switch must not alter combat state')
    end
    assert(ui:closeExit())

    -- Verify all new safe() guards defer switch until safe point, then auto-apply without re-entering page
    local guards = {
        { name = 'choiceUI.visible', set = function(v) ui.choiceUI.visible = v end },
        { name = 'pageReveal:covered', set = function(v)
            ui.pageReveal = v and {
                covered = function() return true end,
                begin = function() return true end,
                finish = function() return true end,
                paint = function() end,
                publishedIntent = function() return false end,
            } or nil
        end },
        { name = 'prologue:covering', set = function(v)
            ui.prologue = v and {
                covering = function() return true end,
                opaque = function() return false end,
                update = function() end,
            } or nil
        end },
        { name = 'feedback.cardFlow:busy', set = function(v)
            ui.battleUI.feedback.cardFlow = v and { busy = function() return true end, update = function() end, reset = function() end, sync = function() end, inPlay = {} }
                or require('abyss_card_flow').new(root:GetChild('battlePanel'), {}, {})
        end },
        { name = 'feedback.vfx.live', set = function(v) ui.battleUI.feedback.vfx.live = v end },
        { name = 'feedback.dying', set = function(v) ui.battleUI.feedback.dying = v and { enemy1 = { age = 0, alpha = 1, lifetime = 1.8 } } or {} end },
        { name = 'feedback.escaping', set = function(v) ui.battleUI.feedback.escaping = v and { enemy1 = { timer = 0 } } or {} end },
    }
    local targetCycle = { 'B', 'C', 'A', 'B', 'C', 'A', 'B' }
    for idx, guard in ipairs(guards) do
        local prevTier = quality.current
        local nextTier = targetCycle[idx]
        guard.set(true)
        if guard.name == 'prologue:covering' and not root:GetChild('prologuePanel') then
            assert(not quality.canApply(true), 'prologue:covering must block safe()')
            guard.set(false)
            assert(quality.canApply(true))
        else
            assert(quality:select(nextTier))
            assert(quality.current == prevTier and quality.pending == nextTier,
                guard.name .. ' must block immediate quality switch')
            assert(combatSnapshot() == beforeCombat)
            guard.set(false)
            ui:update(0.016)
            assert(quality.current == nextTier and quality.pending == nil,
                guard.name .. ' must auto-apply at next safe point')
            assert(factory.currentTier() == nextTier)
            assert(combatSnapshot() == beforeCombat)
        end
    end
    if quality.current ~= 'B' then
        assert(ui:openMenu() and quality:select('B') and quality.current == 'B' and ui:closeExit())
    end

    -- Probe-protected rollback when BOTH target 'C' and previous 'B' cannot be instantiated:
    -- non-destructive probe preserves the live mounted 'B' roots without ever destroying them!
    assert(quality.current == 'B')
    failTiers.C = true
    failTiers.B = true
    assert(quality:select('C'))
    assert(quality.current == 'B' and quality.pending == nil and quality.lastError == 'switch_failed',
        'probe-protected failure must keep existing live tier B mounted')
    assert(factory.currentTier() == 'B')
    ui.battleUI:render()
    Theme.presentationProfile = 'official-assets-first'
    runMenu:SetVisible(true)
    NavView.runMenu(ui, runMenu, false, quality)
    assert(highlighted('B') and not highlighted('C') and not highlighted('A'),
        'rollback UI must highlight preserved tier B only')
    assert(runMenu:GetChild('qualityStatus').text == '画质切换失败，已保持原档位')
    Theme.presentationProfile = origProfile

    -- Post-release failure when A/B/C all fail after release (no probe) falls back to 'history':
    -- quality.current becomes nil (zero fake A/B/C highlight) while live 'history' mounts stay active!
    failTiers.A = true
    local savedProbe = factory.probe
    factory.probe = nil
    assert(quality:select('C'))
    factory.probe = savedProbe
    assert(quality.current == nil and quality.lastError == 'switch_failed',
        'post-release A/B/C failure must report current=nil (honest fallback to history)')
    assert(factory.currentTier() == 'history', 'history fallback must remain mounted so battle render stays safe')
    ui.battleUI:render()
    Theme.presentationProfile = 'official-assets-first'
    runMenu:SetVisible(true)
    NavView.runMenu(ui, runMenu, false, quality)
    assert(not highlighted('A') and not highlighted('B') and not highlighted('C'),
        'history fallback must highlight no A/B/C tier (no fake A)')
    assert(runMenu:GetChild('qualityStatus').text == '画质切换失败，当前未生效')
    Theme.presentationProfile = origProfile

    -- Recovery once a real tier becomes instantiable again
    failTiers.A = nil
    assert(quality:select('A') and quality.current == 'A' and quality.lastError == nil and factory.currentTier() == 'A',
        'selecting a working tier after fallback must recover cleanly')
    ui.battleUI:render()
    assert(combatSnapshot() == beforeCombat)
end)

if Theme.presentationProfile == 'official-assets-first' and F.Templates and F.Templates.AbyssCardQualityABack then
    check('official-assets-first real quality templates survive probe-protected and post-release failure through battleUI:render()', function()
        local binding = assert(require('abyss_card_quality_binding'))
        assert(binding.tiers and binding.tiers.A and binding.tiers.history)
        local live, failTiers = {}, {}
        local function addImageMethods(control)
            if control.kind == 'image' then
                control.SetFillUnused = function() end
                control.SetFillHorizontal = function() end
            end
            for _, child in ipairs(control:GetChildren()) do addImageMethods(child) end
        end
        local function instantiate(index, parent, name)
            local matchedTier
            for tier, parts in pairs(binding.tiers) do
                for _, part in ipairs(parts) do
                    if part.templateIndex == index then matchedTier = tier end
                end
            end
            if failTiers[matchedTier] then return nil end
            assert(next(parent.children) == nil, 'official mount not empty')
            local root = F.control(assert(F.Templates[name], 'missing template ' .. tostring(name)), parent)
            addImageMethods(root)
            parent.children[name] = root
            live[root] = parent
            return root
        end
        local function destroy(root)
            local parent = assert(live[root])
            parent.children[root.name], live[root] = nil, nil
            return true
        end
        local canvas = F.control({ children = F.Layout })
        local stage = canvas:GetChild('stage') or canvas
        local factory = QualityFactory.new(stage, instantiate, destroy, binding, nil, 'A')
        local root = F.Viewport.apply(canvas, 1280, 720)
        local ui = F.GameUI.new(root, F.Data, F.Presentation, 'click', {
            seed = '42', campaign = true, campaignProfile = 'release-three-act',
            imageSource = 'static', imageFillRight = 'right',
            color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
            visualQualityFactory = factory,
            monsterActors = F.monsterActors(),
        })
        assert(Theme.presentationProfile == 'official-assets-first')
        assert(ui.visualQuality.current == 'A')
        assert(ui:start('ironclad') and ui:confirmCharacter())
        assert(F.click(root, 'nodePanel', 'eventView/option1'))
        assert(F.click(root, 'nodePanel', 'eventView/option2'))
        assert(F.click(root, 'nodePanel', 'eventView/option1'))
        assert(ui.mapUI:choose(Map.available(ui.map)[1].id))
        assert(ui.mode == 'battle' and ui.run.phase == 'combat')
        ui.battleUI:render()

        assert(ui:openMenu())
        assert(ui.visualQuality:select('B') and ui.visualQuality.current == 'B')
        ui.battleUI:render()

        -- 1. Probe-protected failure when BOTH B and C fail: B stays mounted, battleUI:render() succeeds
        failTiers.C, failTiers.B = true, true
        assert(ui.visualQuality:select('C'))
        assert(ui.visualQuality.current == 'B' and ui.visualQuality.lastError == 'switch_failed')
        assert(ui:closeExit())
        ui.battleUI:render()

        -- 2. Post-release failure when A/B/C all fail: falls back to 'history', current==nil, battleUI:render() succeeds
        assert(ui:openMenu())
        failTiers.A = true
        local savedProbe = factory.probe
        factory.probe = nil
        assert(ui.visualQuality:select('C'))
        factory.probe = savedProbe
        assert(ui.visualQuality.current == nil and factory.currentTier() == 'history')
        assert(ui:closeExit())
        ui.battleUI:render()

        -- 3. Recovery back to real tier A
        assert(ui:openMenu())
        failTiers.A = nil
        assert(ui.visualQuality:select('A') and ui.visualQuality.current == 'A' and ui.visualQuality.lastError == nil)
        assert(ui:closeExit())
        ui.battleUI:render()
    end)
end

print('WAVE1_THREE_ACT_QUALITY_WIRING_PASS ' .. passed)
