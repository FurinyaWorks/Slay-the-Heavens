-- Wave 2 Ineffa multi-character selection & battle portrait runtime verification.
-- Exercises real generated official layout, abyss_traveler_portrait_assets,
-- abyss_traveler_portraits, abyss_character_entrance, abyss_character_select_view,
-- abyss_game_ui_lifecycle, abyss_game_ui_view, and abyss_game_ui end-to-end.

local Asset = require('abyss_traveler_portrait_assets')
local Theme = require('abyss_theme')
local Portraits = require('abyss_traveler_portraits')
local Entrance = require('abyss_character_entrance')
local GameUI = require('abyss_game_ui')
local Data = require('abyss_data')
local Presentation = require('abyss_presentation')
local Run = require('abyss_run')
local Layout = require('abyss_ui_layout')
local Templates = require('abyss_ui_templates')
local Viewport = require('abyss_viewport')
local F = dofile('tests/lua/support/game_ui_fixture.lua')

assert(Theme.presentationProfile == 'official-assets-first', 'expected official-assets-first theme')
assert(Asset.selectionUses == 'lowpolyLumine', 'missing Lumine selection schema')
assert(Asset.lowpolyLumine and Asset.lowpolyLumine.count == 1600, 'missing 1600 Lumine selection primitives')
assert(Asset.battleApprovedNative and Asset.battleApprovedNative.count == 464, 'missing 464 Lumine battle primitives')
assert(type(Asset.selectionVariants) == 'table' and #Asset.selectionVariants == 1, 'missing selectionVariants')
assert(Asset.selectionVariants[1].id == 'defect'
    and Asset.selectionVariants[1].host == 'ineffaSelectionForeground'
    and Asset.selectionVariants[1].opaqueBackdrop == false
    and Asset.selectionVariants[1].drawing.count == 1121,
    'unexpected Ineffa selection variant')
assert(type(Asset.battleVariants) == 'table' and #Asset.battleVariants == 1, 'missing battleVariants')
assert(Asset.battleVariants[1].id == 'defect' and Asset.battleVariants[1].drawing.count == 499,
    'unexpected Ineffa battle variant')

Asset.imagePrefabId = 41
Asset.containerPrefabId = 73
Asset.selectionHalfImagePrefabId = 99

Enum = {
    ImageSource = { StaticReference = 'static' },
    ImageType = { Basic = 'basic', Stretch = 'stretch' },
    ImageFillHorizontalType = { Right = 'right' },
    CursorEventType = { CursorClick = 'click' },
    Device = { Controller = 'controller', MobileController = 'mobileController', Mobile = 'mobile' },
}
Color = setmetatable(
    { FromRGBA = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end },
    { __call = function(_, r, g, b, a) return { r = r, g = g, b = b, a = a } end }
)

local function buildControlTree()
    local controls, live = {}, 0
    local activeMap = setmetatable({}, { __mode = 'k' })
    local methods = {}
    function methods:GetChild(name) return self.children[name] end
    function methods:GetChildren() return self.ordered end
    function methods:SetVisible(v) self.visible = v; return true end
    function methods:SetActive(v) activeMap[self] = v; return true end
    function methods:SetImage(source, id)
        assert(source == 'static', 'unexpected image source')
        self.imageId = id
        return true
    end
    function methods:SetAnchorMin(x, y) self.anchorMin = { x, y }; return true end
    function methods:SetAnchorMax(x, y) self.anchorMax = { x, y }; return true end
    function methods:SetPivot(x, y) self.pivot = { x, y }; return true end
    function methods:SetSizeDelta(w, h)
        self.sizeDeltaX, self.sizeDeltaY = w, h
        self.size = { w, h }
        return true
    end
    function methods:SetLocalScale(x, y, z)
        self.localScaleX, self.localScaleY, self.localScaleZ = x, y, z
        self.scale = { x, y, z }
        return true
    end
    function methods:SetLocalRotation(x, y, z)
        self.rotation = { x, y, z }
        return true
    end
    function methods:SetAnchoredPosition(x, y)
        self.anchoredPositionX, self.anchoredPositionY = x, y
        self.x, self.y = x, y
        self.position = { x, y }
        return true
    end
    function methods:SetAsLastSibling()
        if self.parent and self.parent.ordered then
            for i, c in ipairs(self.parent.ordered) do
                if c == self then
                    table.remove(self.parent.ordered, i)
                    self.parent.ordered[#self.parent.ordered + 1] = self
                    break
                end
            end
        end
        return true
    end
    function methods:SetFillHorizontal(side, amount)
        assert(self.templateIndex == 99, 'SetFillHorizontal requires half-triangle template')
        assert(side == 'right' and amount == .5, 'unexpected fill parameters')
        assert(self.enableMask == true, 'half-triangle mask must be enabled')
        self.fillHorizontal = { side, amount }
        return true
    end
    function methods:SetFillUnused()
        self.fillHorizontal = nil
        return true
    end
    function methods:AddCursorEventListener(_, fn)
        self.clickListener = fn
        return true
    end

    local mt = {
        __index = function(self, key)
            if key == 'active' then return activeMap[self] ~= false end
            return methods[key]
        end,
    }

    local function makeNode(spec, parent)
        local pos = spec.position or { 0, 0 }
        local sz = spec.size or { 0, 0 }
        local sc = spec.scale or { 1, 1 }
        local c = setmetatable({
            name = spec.name or '',
            kind = spec.kind or 'container',
            parent = parent,
            alive = true,
            visible = spec.visible ~= false,
            children = {},
            ordered = {},
            anchoredPositionX = pos[1],
            anchoredPositionY = pos[2],
            x = pos[1],
            y = pos[2],
            sizeDeltaX = sz[1],
            sizeDeltaY = sz[2],
            localScaleX = sc[1],
            localScaleY = sc[2],
            localScaleZ = 1,
            text = spec.text and spec.text.content or '',
            imageId = spec.image,
            interactable = true,
            raycastTarget = spec.raycastTarget ~= false,
            enableMask = spec.fill ~= nil,
            enableFill = spec.fill ~= nil,
        }, mt)
        for _, childSpec in ipairs(spec.children or {}) do
            local child = makeNode(childSpec, c)
            c.children[child.name] = child
            c.ordered[#c.ordered + 1] = child
        end
        return c
    end

    local root = Viewport.apply(makeNode({ name = 'root', kind = 'container', children = Layout }), 1280, 720)
    local stage = root:GetChild('stage') or root

    local function liveCount()
        local n = 0
        for _, c in ipairs(controls) do if c.alive then n = n + 1 end end
        return n
    end

    local function liveImagesUnder(host)
        local out = {}
        local function walk(node)
            for _, c in ipairs(node.ordered or {}) do
                if c.alive then
                    if c.kind == 'image' and c.templateIndex then out[#out + 1] = c end
                    walk(c)
                end
            end
        end
        walk(host)
        return out
    end

    game = {
        GetUICanvasSize = function() return 1280, 720 end,
        IsTestPlay = function() return true end,
        GetDevice = function() return 'desktop' end,
        GetCursorUIPos = function() return 0, 0 end,
        InstantiateClientUIControl = function(index, parent)
            assert(index == 41 or index == 73 or index == 99, 'unexpected template index: ' .. tostring(index))
            local isContainer = index == 73
            local c = setmetatable({
                name = 'dyn_' .. tostring(#controls + 1),
                kind = isContainer and 'container' or 'image',
                parent = parent,
                templateIndex = index,
                alive = true,
                visible = false,
                children = {},
                ordered = {},
                enableMask = false,
                enableFill = false,
            }, mt)
            parent.ordered[#parent.ordered + 1] = c
            parent.children[c.name] = c
            controls[#controls + 1] = c
            live = live + 1
            return c
        end,
        DestroyClientUIControl = function(c)
            if c.alive ~= false then
                c.alive = false
                live = live - 1
            end
            return true
        end,
    }

    return stage, liveCount, liveImagesUnder
end

-- =========================================================================
-- Part 1: Direct portrait & entrance motion lifecycle + layer invariants
-- =========================================================================
do
    local stage, liveCount, liveImagesUnder = buildControlTree()
    local panel = assert(stage:GetChild('characterPanel'))
    local lumineHost = assert(panel:GetChild('lumineSelectionBackground'))
    local lumineFigure = assert(lumineHost:GetChild('figure'))
    local ineffaHost = assert(panel:GetChild('ineffaSelectionForeground'))
    local ineffaFigure = assert(ineffaHost:GetChild('figure'))
    local bg = assert(panel:GetChild('v25Background'))
    local landscape = assert(bg:GetChild('landscape'))
    local shade = assert(bg:GetChild('selectionShade'))
    local details = assert(panel:GetChild('details'))
    local infoMotion = assert(details:GetChild('infoMotion'))
    assert(#infoMotion:GetChildren() >= 2, 'infoMotion must have >= 2 slots for dual-character switching')

    -- Check sibling order: lumineSelectionBackground < v25Background < ineffaSelectionForeground < details & v25Roster
    local orderIndex = {}
    for i, c in ipairs(panel:GetChildren()) do orderIndex[c.name] = i end
    assert(orderIndex.lumineSelectionBackground < orderIndex.v25Background, 'Lumine must sit behind v25Background')
    assert(orderIndex.v25Background < orderIndex.ineffaSelectionForeground, 'Ineffa must sit after v25Background')
    assert(orderIndex.ineffaSelectionForeground < orderIndex.details, 'Ineffa must sit before details')
    assert(orderIndex.ineffaSelectionForeground < orderIndex.v25Roster, 'Ineffa must sit before v25Roster')
    assert(orderIndex.ineffaSelectionForeground < orderIndex.cancel, 'Ineffa must sit before cancel')
    assert(orderIndex.ineffaSelectionForeground < orderIndex.confirm, 'Ineffa must sit before confirm')

    -- Check Ineffa slot icon geometry inside v25Roster/locked1/defectEmblem
    local locked1 = assert(panel:GetChild('v25Roster'):GetChild('locked1'))
    local defectEmblem = assert(locked1:GetChild('defectEmblem'))
    local slotIcon = assert(defectEmblem:GetChild('ineffaSlotIcon'))
    local slotParts = slotIcon:GetChildren()
    assert(#slotParts == 2 and #slotParts[1]:GetChildren() == 60 and #slotParts[2]:GetChildren() == 24,
        'ineffaSlotIcon must contain 84 primitives split into <=60 containers')

    local prevClock = os.clock
    os.clock = function() return 0 end

    local portraits = assert(Portraits.new(stage, nil, { selectionAvatar = true, battlePortrait = true }))
    assert(portraits:hasSelection('ironclad') == true, 'hasSelection(ironclad) must be true')
    assert(portraits:hasSelection('defect') == true, 'hasSelection(defect) must be true')
    assert(portraits:hasSelection('silent') == false, 'hasSelection(silent) must be false')

    local paintedKeys = {}
    local motion = assert(Entrance.new(panel, {
        color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
    }, function(_, info) paintedKeys[#paintedKeys + 1] = info.id end))

    -- 1) Enter selection and choose Lumine (ironclad)
    assert(portraits:sync('menu', true, false, 'ironclad'))
    motion:show({ id = 'ironclad' }, false)
    assert(not lumineHost.visible and not lumineFigure.visible, 'Lumine must not expose partial artwork')
    assert(not ineffaHost.visible and not ineffaFigure.visible, 'Ineffa must stay hidden during Lumine build')

    local luminePartialVisible = 0
    for _ = 1, 800 do
        portraits:tick(1 / 60, true)
        local st = portraits:status().selection
        assert(st.id == 'ironclad', 'selection status id must be ironclad')
        if st.phase == 'ready' then break end
        if lumineFigure.visible then luminePartialVisible = luminePartialVisible + 1 end
    end
    assert(luminePartialVisible == 0, 'Lumine exposed partial artwork while building')
    assert(portraits:status().selection.phase == 'ready' and portraits:status().selection.total == 1600)
    motion:syncNative('ironclad', true)
    motion:update(1)
    assert(lumineHost.visible and lumineFigure.visible, 'Lumine host & figure must be visible when ready')
    assert(not ineffaHost.visible and not ineffaFigure.visible, 'Ineffa must remain hidden while Lumine is active')
    assert(not landscape.visible and not shade.visible, 'Lumine opaqueBackdrop=true must fade out landscape & shade')

    -- 2) Switch to Ineffa (defect) -> zero infoMotion crash, old host hidden immediately, no partial reveal
    assert(portraits:sync('menu', true, false, 'defect'))
    motion:show({ id = 'defect' }, false)
    assert(not lumineHost.visible and not lumineFigure.visible, 'Switching to Ineffa must immediately hide Lumine')
    assert(not ineffaHost.visible and not ineffaFigure.visible, 'Ineffa must stay hidden while building')

    local ineffaPartialVisible = 0
    for _ = 1, 600 do
        portraits:tick(1 / 60, true)
        local st = portraits:status().selection
        assert(st.id == 'defect' and st.opaqueBackdrop == false, 'selection status must identify defect transparent fg')
        if st.phase == 'ready' then break end
        if ineffaFigure.visible then ineffaPartialVisible = ineffaPartialVisible + 1 end
    end
    assert(ineffaPartialVisible == 0, 'Ineffa exposed partial artwork while building')
    local defState = portraits:status().selection
    assert(defState.phase == 'ready' and defState.total == 1121 and defState.owned == 1141,
        'Ineffa selection must own 1121 images + 19 groups + 1 page = 1141, got ' .. tostring(defState.owned))
    motion:syncNative('defect', true)
    motion:update(1)
    assert(ineffaHost.visible and ineffaFigure.visible, 'Ineffa host & figure must be visible when ready')
    assert(not lumineHost.visible and not lumineFigure.visible, 'Lumine must stay hidden while Ineffa is active')
    assert(bg.visible and landscape.visible and landscape.imageColor.a == 255,
        'Ineffa opaqueBackdrop=false must preserve landscape behind transparent foreground')
    assert(shade.visible and shade.imageColor.a > 0 and shade.imageColor.a < 255,
        'Ineffa opaqueBackdrop=false must keep semi-transparent selectionShade behind foreground')

    local ineffaSelImages = liveImagesUnder(ineffaFigure)
    local selMasked = 0
    for _, img in ipairs(ineffaSelImages) do
        if img.templateIndex == 99 then selMasked = selMasked + 1 end
    end
    assert(#ineffaSelImages == 1121 and selMasked == 298,
        'Ineffa selection must render 1121 images with 298 half-triangle masks')

    -- 3) Switch back to Lumine (ironclad) -> cached, hides Ineffa, fades landscape
    local liveBeforeSwitchBack = liveCount()
    assert(portraits:sync('menu', true, false, 'ironclad'))
    motion:show({ id = 'ironclad' }, true)
    motion:update(1)
    assert(lumineHost.visible and lumineFigure.visible, 'Returning to Lumine must reveal cached Lumine')
    assert(not ineffaHost.visible and not ineffaFigure.visible, 'Returning to Lumine must hide Ineffa')
    assert(not landscape.visible and not shade.visible, 'Returning to Lumine must fade landscape & shade')
    assert(liveCount() == liveBeforeSwitchBack, 'Returning to cached Lumine must not reallocate')

    -- 4) Switch to Ineffa again, pause, and re-enter
    assert(portraits:sync('menu', true, false, 'defect'))
    motion:show({ id = 'defect' }, true)
    motion:update(1)
    assert(ineffaHost.visible and ineffaFigure.visible and not lumineHost.visible)
    assert(landscape.visible and shade.visible)

    assert(portraits:sync('menu', false, false, 'defect'))
    motion:pause(true)
    assert(not ineffaHost.visible and not ineffaFigure.visible and not lumineHost.visible,
        'Pause must hide both character hosts')
    assert(landscape.visible and landscape.imageColor.a == 255 and not shade.visible,
        'Pause must restore unshaded landscape')

    assert(portraits:sync('menu', true, false, 'defect'))
    portraits:tick(1 / 60, true)
    motion:pause(false)
    assert(ineffaHost.visible and ineffaFigure.visible and not lumineHost.visible,
        'Re-entry must restore Ineffa without flashing Lumine')
    assert(landscape.visible and shade.visible, 'Re-entry must restore Ineffa backdrop')
    assert(liveCount() == liveBeforeSwitchBack, 'Re-entry must reuse cached drawings without reallocation')

    -- 5) Battle portrait: Ineffa (499 primitives) + battlePose + Lumine (464 primitives) switching
    local battleFigure = assert(stage:GetChild('battlePanel'):GetChild('hero'):GetChild('officialFigure'))
    assert(portraits:sync('battle', false, false, 'defect'))
    assert(not portraits:readyForPage('battle', false, 'defect', 'battlePanel'),
        'Unbuilt Ineffa battle portrait must block battlePanel readiness')
    assert(not battleFigure.visible, 'Ineffa battle portrait must not expose partial drawing')
    for _ = 1, 300 do
        portraits:tick(1 / 60, true)
        if portraits:status().battle.phase == 'ready' then break end
    end
    local battleDef = portraits:status().battle
    assert(battleDef.phase == 'ready' and battleDef.id == 'defect' and battleDef.total == 499 and battleDef.owned == 509,
        'Ineffa battle must mount 499 images + 9 groups + 1 page = 509, got ' .. tostring(battleDef.owned))
    assert(battleFigure.visible, 'Ready Ineffa battle portrait must be visible')
    assert(portraits:readyForPage('battle', false, 'defect', 'battlePanel'),
        'Ready Ineffa battle portrait must satisfy battlePanel readiness')

    local ineffaBattleImages = liveImagesUnder(battleFigure)
    local battleMasked = 0
    for _, img in ipairs(ineffaBattleImages) do
        if img.templateIndex == 99 then battleMasked = battleMasked + 1 end
    end
    assert(#ineffaBattleImages == 499 and battleMasked == 106,
        'Ineffa battle must render 499 images with 106 half-triangle masks')

    -- battlePose must forward to active Ineffa battle controller without reallocating
    local liveBeforePose = liveCount()
    local basePos = Theme.officialAssets.battlePortraitPosition
    portraits:battlePose(14, -6, 1.15, 0.92, 1 / 60, 'attack')
    assert(battleFigure.anchoredPositionX == basePos[1] + 14 and battleFigure.anchoredPositionY == basePos[2] - 6,
        'battlePose position offset must apply to Ineffa officialFigure')
    assert(math.abs(battleFigure.localScaleX - 1.15 * 210 / 133) < 1e-5
        and math.abs(battleFigure.localScaleY - 0.92 * 210 / 133) < 1e-5,
        'battlePose scale must apply to Ineffa officialFigure')
    assert(liveCount() == liveBeforePose, 'battlePose must not reallocate controls')

    -- Pause to map and return to battle as Ineffa: cache retained
    assert(portraits:sync('map', false, false, 'defect'))
    assert(not battleFigure.visible and liveCount() == liveBeforePose)
    assert(portraits:sync('battle', false, false, 'defect'))
    assert(battleFigure.visible and liveCount() == liveBeforePose)

    -- Switch battle to Lumine (ironclad): releases Ineffa's 509 controls and builds Lumine's 473 controls
    assert(portraits:sync('battle', false, false, 'ironclad'))
    assert(not battleFigure.visible and portraits:status().battle.id == 'ironclad')
    for _ = 1, 300 do
        portraits:tick(1 / 60, true)
        if portraits:status().battle.phase == 'ready' then break end
    end
    local battleLum = portraits:status().battle
    assert(battleLum.phase == 'ready' and battleLum.id == 'ironclad' and battleLum.total == 464 and battleLum.owned == 473,
        'Lumine battle must mount exact 464 images + 8 groups + 1 page = 473, got ' .. tostring(battleLum.owned))
    assert(#liveImagesUnder(battleFigure) == 464, 'Lumine battle must have exactly 464 live images (zero Ineffa leak)')
    portraits:battlePose(-8, 5, 0.95, 1.05, 1 / 60, 'hit')
    assert(battleFigure.anchoredPositionX == basePos[1] - 8 and battleFigure.anchoredPositionY == basePos[2] + 5)

    assert(portraits:release() and liveCount() == 0, 'release must clean up all live portrait controls')
    os.clock = prevClock
end

-- =========================================================================
-- Part 2: Full GameUI host dual-character selection & lifecycle integration
-- =========================================================================
do
    local stage, liveCount = buildControlTree()
    local actors = F.monsterActors()
    local baseInstantiate = game.InstantiateClientUIControl
    local baseDestroy = game.DestroyClientUIControl
    game.InstantiateClientUIControl = function(index, parent)
        if index == actors.templateIndex or index == actors.containerTemplateIndex or index == actors.powerTemplateIndex then
            return actors.instantiate(index, parent)
        end
        return baseInstantiate(index, parent)
    end
    game.DestroyClientUIControl = function(c)
        if not c.templateIndex or (c.templateIndex ~= 41 and c.templateIndex ~= 73 and c.templateIndex ~= 99) then
            return actors.destroy(c)
        end
        return baseDestroy(c)
    end
    local prevClock = os.clock
    os.clock = function() return 0 end

    local CharacterSelect = require('abyss_character_select')
    local default = CharacterSelect.new(Data, Presentation, 'release-three-act')
    assert(default:allowsCharacter('traveler') and default:allowsElement('ironclad'))
    assert(not default:allowsCharacter('silent') and not default:allowsElement('defect'))

    local PageReveal = require('abyss_page_reveal')
    local portraits = assert(Portraits.new(stage, nil, { selectionAvatar = true, battlePortrait = true }))
    local platform = {
        portraits = portraits,
        monsterActors = actors,
        imageSource = 'static',
        imageTypes = { basic = 'basic', stretch = 'stretch' },
        color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
        now = function() return 1000 end,
        nativePageLifecycle = false,
        campaignProfile = 'release-three-act',
        ineffaCharacter = true,
        presentationReady = function(intent)
            return portraits:readyForPage(intent.mode, intent.characterOpen, intent.character, intent.page)
        end,
    }
    local ui = GameUI.new(stage, Data, Presentation, 'click', platform)
    local function stepFrame(dt)
        local gate = ui.pageReveal
        if gate then
            local departing, changed, repaint = gate:advanceDeparture(PageReveal.intent(ui), dt)
            if departing then
                if changed then ui:refresh() elseif repaint then gate:paint(true) end
                return
            end
        end
        ui:update(dt)
        if gate then
            local changed, repaint = gate:step(PageReveal.intent(ui), dt)
            if changed then ui:refresh() elseif repaint then gate:paint(true) end
        end
    end
    for _ = 1, 10 do stepFrame(1 / 60) end
    assert(ui:start())
    for _ = 1, 10 do stepFrame(1 / 60) end
    local panel = stage:GetChild('characterPanel')
    local lumineHost = panel:GetChild('lumineSelectionBackground')
    local ineffaHost = panel:GetChild('ineffaSelectionForeground')
    local bg = panel:GetChild('v25Background')
    local landscape = bg:GetChild('landscape')
    local shade = bg:GetChild('selectionShade')

    -- Select Lumine via GameUI
    assert(ui:selectCharacter('traveler'))
    for _ = 1, 800 do
        stepFrame(1 / 60)
        if portraits:status().selection.phase == 'ready' and not ui.pageReveal:covered() then break end
    end
    stepFrame(1)
    assert(portraits:status().selection.id == 'ironclad' and lumineHost.visible and not ineffaHost.visible)
    assert(not landscape.visible and not shade.visible)

    -- Switch to Ineffa via GameUI (exercises select_view + lifecycle + view retained resync + entrance)
    assert(ui:selectElement('defect'))
    for _ = 1, 4 do stepFrame(1 / 60); if not ui.pageReveal:covered() then break end end
    assert(not lumineHost.visible and not ineffaHost.visible, 'GameUI switch must hide Lumine before Ineffa ready')
    for _ = 1, 600 do
        stepFrame(1 / 60)
        if portraits:status().selection.phase == 'ready' then break end
    end
    stepFrame(1)
    assert(portraits:status().selection.id == 'defect' and ineffaHost.visible and not lumineHost.visible,
        'GameUI updateSelection must publish Ineffa selection foreground')
    assert(landscape.visible and shade.visible, 'GameUI Ineffa selection must retain landscape + selectionShade')

    -- Switch back to Lumine via GameUI (exercises retained=='defect' resync in abyss_game_ui_view)
    assert(ui:selectElement('ironclad'))
    for _ = 1, 10 do stepFrame(1 / 60) end
    stepFrame(1)
    assert(portraits:status().selection.id == 'ironclad' and lumineHost.visible and not ineffaHost.visible,
        'GameUI switch back from defect to ironclad must restore Lumine and hide Ineffa')
    assert(not landscape.visible and not shade.visible)

    -- Both visual lanes must accept rapid legal changes while the old lane is still moving.
    assert(ui.characterSelection:allowsElement('defect') and not ui.characterSelection:allowsCharacter('silent'))
    for _ = 1, 12 do
        assert(ui:selectElement('defect'))
        stepFrame(1 / 60)
        assert(ui:selectElement('ironclad'))
        stepFrame(1 / 60)
    end
    assert(ui.characterSelection.info.id == 'ironclad')

    -- Switch to Ineffa, confirm run & enter combat -> builds Ineffa 499-primitive battle portrait
    assert(ui:selectElement('defect'))
    for _ = 1, 10 do stepFrame(1 / 60) end
    assert(ui:confirmCharacter() and ui.run.character == 'defect')
    assert(Run.startRoomCombat(ui.run, 'normal'))
    ui:refresh()
    for _ = 1, 300 do
        stepFrame(1 / 60)
        if portraits:status().battle.phase == 'ready' then break end
    end
    assert(portraits:status().battle.id == 'defect' and portraits:status().battle.total == 499,
        'GameUI Ineffa combat must mount Ineffa 499 battle portrait')

    assert(ui:disable())
    assert(liveCount() == 0, 'GameUI disable must release all portrait controls')
    os.clock = prevClock
end

print('WAVE2_INEFFA_PORTRAITS_PASS')
