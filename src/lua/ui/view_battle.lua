-- Battle UI View for Project Reborn.
-- Projects vm_battle onto REAL compiled content/ui_spec.lua templates:
--   PageBattle, BattleCardTier{A,B,C}, MonsterSlot, PowerChip, Vfx{Impact,Aoe,Shard,Number}
-- and REAL content/data_art.lua 2D primitive assets:
--   chapterBattleScene (250), compact hero battle portrait,
--   42 refined monsters (exact counts up to 115), 75 Traveler & 75 Defect card icons (exact counts).
-- Strictly dirty-section gated; NEVER mutates domain state directly. Zero lazy require().

local Session = require("app.session")
local Motion = require("ui.battle_motion")
local Material = require("ui.attack_material")

local HandInput = require("ui.hand_input")
local EnergyCore = require("ui.energy_core")
local THEME = require("content.data_rules").theme
local ICONS = THEME.icon

local DIRTY = Session.DIRTY
local bitHas = Session.bitHas

local ViewBattle = {}
ViewBattle.__index = ViewBattle

local COLOR_WHITE = { r = 1, g = 1, b = 1, a = 1 }
local COLOR_EMPTY_POTION = { r = 0.66, g = 0.65, b = 0.58, a = 0.45 }
local COLOR_COST_OK = { r = 1.00, g = 1.00, b = 1.00, a = 1 }
local COLOR_COST_LOW = { r = 1.00, g = 0.50, b = 0.50, a = 1 }
local COLOR_TITLE_NORMAL = { r = 1.00, g = 0.98, b = 0.94, a = 1 }
local COLOR_TITLE_UPGRADED = { r = 0.56, g = 0.98, b = 0.48, a = 1 }
local COLOR_NAME_IDLE = { r = 0.93, g = 0.91, b = 0.85, a = 1 }
local COLOR_NAME_TARGET = { r = 1.00, g = 0.89, b = 0.44, a = 1 }
local COLOR_INTENT_DMG = { r = 1.000, g = 0.992, b = 0.973, a = 1 }
local COLOR_INTENT_SLEEP = { r = 0.796, g = 0.918, b = 1.000, a = 1 }
local INTENT_HALO_ID = ICONS.intent.halo or 106055
local INTENT_HALO_PROFILES = {
    default         = { w = 56, h = 56, color = { r = 0.020, g = 0.031, b = 0.059, a = 0.48 } },
    heavyOrCompound = { w = 64, h = 64, color = { r = 0.020, g = 0.031, b = 0.059, a = 0.50 } },
    lethalT6        = { w = 68, h = 68, color = { r = 0.165, g = 0.020, b = 0.031, a = 0.56 } },
    sleep           = { w = 58, h = 42, color = { r = 0.020, g = 0.031, b = 0.059, a = 0.48 } },
}
local INTENT_ATTACK_TIERS = {
    { max = 4,  id = ICONS.intent.attackT1 or 102012, w = 30, h = 30, color = { r = 0.965, g = 0.659, b = 0.620, a = 1 }, halo = "default",         dySimple = -17, dyCompound = -18 },
    { max = 9,  id = ICONS.intent.attackT2 or 102051, w = 40, h = 36, color = { r = 0.949, g = 0.482, b = 0.408, a = 1 }, halo = "default",         dySimple = -17, dyCompound = -18 },
    { max = 14, id = ICONS.intent.attackT3 or 110029, w = 42, h = 39, color = { r = 0.922, g = 0.333, b = 0.267, a = 1 }, halo = "default",         dySimple = -17, dyCompound = -18 },
    { max = 19, id = ICONS.intent.attackT4 or 102035, w = 43, h = 40, color = { r = 0.878, g = 0.227, b = 0.208, a = 1 }, halo = "default",         dySimple = -17, dyCompound = -18 },
    { max = 29, id = ICONS.intent.attackT5 or 110031, w = 48, h = 49, color = { r = 0.941, g = 0.157, b = 0.220, a = 1 }, halo = "heavyOrCompound", dySimple = -20, dyCompound = -21 },
    {           id = ICONS.intent.attackT6 or 103133, w = 54, h = 52, color = { r = 1.000, g = 1.000, b = 1.000, a = 1 }, halo = "lethalT6",        dySimple = -20, dyCompound = -21 },
}
local INTENT_GLYPHS = {
    defend        = { id = ICONS.intent.defend or 102036,       w = 36, h = 42, color = { r = 0.424, g = 0.824, b = 0.980, a = 1 }, halo = "default" },
    buff          = { id = ICONS.intent.buff or 110010,         w = 40, h = 43, color = { r = 1.000, g = 1.000, b = 1.000, a = 1 }, halo = "default" },
    debuff        = { id = ICONS.intent.debuff or 102045,       w = 40, h = 38, color = { r = 0.596, g = 0.878, b = 0.408, a = 1 }, halo = "default" },
    strong_debuff = { id = ICONS.intent.strongDebuff or 102034, w = 46, h = 48, color = { r = 0.878, g = 0.400, b = 1.000, a = 1 }, halo = "heavyOrCompound" },
    defend_buff   = { id = ICONS.intent.defendBuff or 110021,   w = 44, h = 44, color = { r = 1.000, g = 1.000, b = 1.000, a = 1 }, halo = "default" },
    unknown       = { id = ICONS.intent.unknown or 109029,      w = 32, h = 43, color = { r = 0.961, g = 0.863, b = 0.525, a = 1 }, halo = "default" },
    stunned       = { id = ICONS.intent.stunned or 110036,      w = 44, h = 39, color = { r = 1.000, g = 0.898, b = 0.498, a = 1 }, halo = "default" },
    sleep         = { textOnly = true, halo = "sleep" },
    escape        = { id = ICONS.intent.escape or 110033,       w = 46, h = 31, color = { r = 0.961, g = 0.725, b = 0.420, a = 1 }, halo = "default" },
    split         = { id = ICONS.intent.split or 100151,        w = 40, h = 40, color = { r = 0.549, g = 0.886, b = 0.486, a = 1 }, halo = "default" },
    charge        = { id = ICONS.intent.charge or 105239,       w = 42, h = 42, color = { r = 1.000, g = 1.000, b = 1.000, a = 1 }, halo = "default" },
    heal          = { id = ICONS.intent.heal or 103134,         w = 42, h = 41, color = { r = 1.000, g = 1.000, b = 1.000, a = 1 }, halo = "default" },
}
local INTENT_HYBRID_BACK = {
    defend        = { id = ICONS.intent.defend or 102036,       w = 34, h = 40, dx =  9, dy = 3, color = { r = 0.353, g = 0.784, b = 0.980, a = 0.80 } },
    buff          = { id = ICONS.intent.buff or 110010,         w = 36, h = 39, dx = 11, dy = 6, color = { r = 1.000, g = 0.878, b = 0.510, a = 0.84 } },
    debuff        = { id = ICONS.intent.debuff or 102045,       w = 34, h = 32, dx = 11, dy = 5, color = { r = 0.608, g = 0.890, b = 0.420, a = 0.84 } },
    strong_debuff = { id = ICONS.intent.strongDebuff or 102034, w = 34, h = 36, dx = 12, dy = 5, color = { r = 0.878, g = 0.400, b = 1.000, a = 0.86 } },
}
local COMPOUND_FRONT_DX, COMPOUND_FRONT_DY = -5, -2

local function resolveAttackTier(totalDamage, explicitTier)
    if explicitTier and INTENT_ATTACK_TIERS[explicitTier] then
        return INTENT_ATTACK_TIERS[explicitTier], explicitTier
    end
    local total = totalDamage or 0
    for i = 1, #INTENT_ATTACK_TIERS do
        local tier = INTENT_ATTACK_TIERS[i]
        if not tier.max or total <= tier.max then return tier, i end
    end
    return INTENT_ATTACK_TIERS[#INTENT_ATTACK_TIERS], #INTENT_ATTACK_TIERS
end
local STATUS_TONES = {
    buff = { r = 0.86, g = 0.74, b = 0.44, a = 1 },
    debuff = { r = 0.68, g = 0.54, b = 0.84, a = 1 },
}
local STATUS_ID_TONES = {
    strength = { r = 0.85, g = 0.34, b = 0.31, a = 1 },
    dexterity = { r = 0.40, g = 0.76, b = 0.60, a = 1 },
    vulnerable = { r = 0.86, g = 0.40, b = 0.45, a = 1 },
    weak = { r = 0.64, g = 0.50, b = 0.82, a = 1 },
    frail = { r = 0.82, g = 0.55, b = 0.36, a = 1 },
    poison = { r = 0.48, g = 0.78, b = 0.42, a = 1 },
    metallicize = { r = 0.87, g = 0.72, b = 0.40, a = 1 },
    plated_armor = { r = 0.82, g = 0.74, b = 0.48, a = 1 },
    focus = { r = 0.48, g = 0.84, b = 0.94, a = 1 },
    barricade = { r = 0.42, g = 0.70, b = 0.88, a = 1 },
    ritual = { r = 0.88, g = 0.74, b = 0.38, a = 1 },
    spore_cloud = { r = 0.68, g = 0.54, b = 0.86, a = 1 },
    thorns = { r = 0.85, g = 0.62, b = 0.34, a = 1 },
    regen = { r = 0.46, g = 0.78, b = 0.50, a = 1 },
}
local CLASS_CREST_THEMES = {
    geo_traveler = {
        glyph = 102005,
        rim = { r = 0.28, g = 0.20, b = 0.11, a = 1 },
        color = { r = 0.96, g = 0.82, b = 0.45, a = 1 },
    },
-- @FEATURE_START:ineffaCharacter
    ineffa = {
        glyph = 102003,
        rim = { r = 0.10, g = 0.21, b = 0.31, a = 1 },
        color = { r = 0.45, g = 0.91, b = 1.00, a = 1 },
    },
-- @FEATURE_END:ineffaCharacter
}
-- @FEATURE_START:ineffaCharacter
local ORB_TONES = {
    lightning = { r = 0.48, g = 0.92, b = 1.00, a = 1 },
    frost = { r = 0.71, g = 0.92, b = 1.00, a = 1 },
    dark = { r = 0.78, g = 0.62, b = 1.00, a = 1 },
    plasma = { r = 1.00, g = 0.83, b = 0.40, a = 1 },
}
local COLOR_ORB_EMPTY = { r = 0.39, g = 0.72, b = 0.85, a = 0.42 }
-- @FEATURE_END:ineffaCharacter
local END_TURN_THEMES = {
    active = {
        aura = { r = 0.78, g = 0.71, b = 0.53, a = 0.16 },
        rim = { r = 0.78, g = 0.71, b = 0.53, a = 1 },
        face = { r = 0.15, g = 0.22, b = 0.27, a = 1 },
        label = { r = 1.00, g = 1.00, b = 1.00, a = 1 },
    },
    ready = {
        aura = { r = 0.92, g = 0.84, b = 0.58, a = 0.72 },
        rim = { r = 0.90, g = 0.82, b = 0.60, a = 1 },
        face = { r = 0.19, g = 0.29, b = 0.35, a = 1 },
        label = { r = 1.00, g = 1.00, b = 0.96, a = 1 },
    },
}
local DETAIL_ID = "BattleDetail"

local function formatWhole(v)
    if type(v) == "number" then
        return string.format("%d", math.floor(v + (v >= 0 and 0.5 or -0.5)))
    end
    return tostring(v or "")
end

local function handSlotPosition(count, index)
    if count <= 1 then
        return 0, -21, 0, 1.08
    end
    local spacing = count <= 6 and math.min(134, 980 / count) or math.min(116, math.max(88, 920 / count))
    local offset = index - (count + 1) / 2
    local x = offset * spacing
    local rotZ = -offset * 2.5
    local y = -21 - (offset * offset) * 3.5
    return x, y, rotZ, 1.08
end

local function enemySlotPosition(enemies, index)
    local count = #enemies
    if count == 3 and enemies[1].id == "collector" then
        return ({ 36, -153, 225 })[index], index == 1 and 12 or 0
    end
    if count >= 5 then
        local spacing = math.min(154, 616 / math.max(1, count - 1))
        return (index - (count + 1) / 2) * spacing + 12, 0
    end
    local spacing = count == 2 and 248 or math.min(179, 670 / math.max(1, count - 1))
    return (index - (count + 1) / 2) * spacing + 34, 0
end

function ViewBattle.new(stageRoot, projector, resourceMgr, dispatchFn)
    assert(stageRoot ~= nil, "ViewBattle.new requires stageRoot")
    assert(type(projector) == "table", "ViewBattle.new requires projector")
    assert(type(resourceMgr) == "table", "ViewBattle.new requires resourceMgr")
    assert(type(dispatchFn) == "function", "ViewBattle.new requires dispatchFn")
    local self = setmetatable({
        stageRoot = stageRoot,
        projector = projector,
        resourceMgr = resourceMgr,
        dispatch = dispatchFn,
        _bound = setmetatable({}, { __mode = "k" }),
        _handSlots = {},
        _framePaint = setmetatable({}, { __mode = "k" }),
        flight = resourceMgr.cardFlight,
        _nextCardSlotSeq = 1,
        _enemySlotIds = {},
        _intentState = {},
        _powerChipIds = {},
        _orbSlotIds = {},
        _renderedTier = nil,
    }, ViewBattle)
    self.flight.projectFoot = function(entry, y, rot, scale, complete)
        return self:projectFoot(entry, y, rot, scale, complete)
    end
    self.flight.refreshArt = function() self:refreshArtClips() end
    self.input = HandInput.new(self, handSlotPosition)
    return self
end

function ViewBattle:_bindClick(ctrl, handler)
    if not ctrl or self._bound[ctrl] then
        return
    end
    local api = self.projector.nativeApi
    if api and type(api.addCursorListener) == "function" then
        api.addCursorListener(ctrl, "click", handler)
        self._bound[ctrl] = handler
    end
end

function ViewBattle:_bindInspection(ctrl, inspect)
    if not ctrl or self._bound[ctrl] then return end
    self:_bindClick(ctrl, function() inspect(nil) end)
    local api = self.projector.nativeApi
    if api.isMobile() then return end
    api.addCursorListener(ctrl, "enter", function()
        if not self._detail or self._detail.hover then inspect(ctrl) end
    end)
    api.addCursorListener(ctrl, "exit", function()
        if self._detail and self._detail.hover == ctrl then self:closeDetail() end
    end)
end

function ViewBattle:closeDetail()
    local detail = self._detail
    if not detail then return end
    if detail.aim then self:_markPotionTargets(false) end
    self._detail = nil
    local rm = self.resourceMgr
    self.projector:setVisible(rm:get(DETAIL_ID .. "_btnUse"), false)
    self.projector:setVisible(rm:get(DETAIL_ID .. "_btnDiscard"), false)
    rm:retire(DETAIL_ID .. "_btnUse")
    rm:retire(DETAIL_ID .. "_btnDiscard")
    self.projector:setVisible(rm:get(DETAIL_ID), false)
    rm:retire(DETAIL_ID)
end

function ViewBattle:_markPotionTargets(visible)
    local vm = self.input.vm
    for _, enemy in ipairs(vm and vm.enemies or {}) do
        local slot = self.resourceMgr:get("MonsterSlot_" .. tostring(enemy.uid))
        local name = self.projector:child(slot, "name")
        if enemy.alive then
            self.projector:setVisible(name, true)
            self.projector:setFontColor(name, visible and COLOR_NAME_TARGET or COLOR_NAME_IDLE)
        end
    end
end

local function detailContent(vm, detail)
    if detail.kind == "potion" then
        local potion = vm.potions[detail.key]
        if potion and potion.id == detail.potionId then
            local body = potion.description
            if detail.aim then body = "点选要使用药水的敌人。" end
            if detail.discard then body = "确认丢弃这瓶药水？" end
            return potion.name, body, potion
        end
        return nil
    end
    local actor = vm.hero
    if detail.uid then
        actor = nil
        for _, enemy in ipairs(vm.enemies) do
            if enemy.uid == detail.uid and enemy.alive then actor = enemy; break end
        end
    end
    if not actor then return nil end
    if detail.kind == "intent" then
        if actor.intent then return actor.name .. " · " .. actor.intent.title, actor.intent.description end
        return nil
    end
    for _, status in ipairs(actor.statuses) do
        if status.id == detail.key then
            local suffix = ""
            if status.stackType == "duration" then suffix = " · " .. status.stacks .. " 回合"
            elseif status.stackType ~= "none" then suffix = " · " .. status.stacks .. " 层" end
            return status.name .. suffix, status.description
        end
    end
end

function ViewBattle:_projectDetail()
    local detail = self._detail
    if not detail then return end
    local vm = self.input.vm
    if not vm or not self.input.open or self.input.press then self:closeDetail(); return end
    local title, body, potion = detailContent(vm, detail)
    if not title then self:closeDetail(); return end
    local rm, p = self.resourceMgr, self.projector
    local panel = rm:get(DETAIL_ID)
    if not panel then return end
    p:setText(p:child(panel, "title"), title)
    p:setText(p:child(panel, "body"), body)

    local showUse = potion and potion.usable and not detail.aim and not detail.discard or false
    local showDiscard = potion and potion.discardable and not detail.aim or false
    if showUse then
        local btnUse = rm:get(DETAIL_ID .. "_btnUse") or rm:mount({
            id = DETAIL_ID .. "_btnUse", scope = "battle", pageId = "PageBattle",
            group = "battle_detail", confirmDestroy = true, templateId = "btnUse", parent = panel,
        })
        if btnUse then
            p:setVisible(btnUse, true)
            self:_bindClick(p:child(btnUse, "hit"), function() self:_useSelectedPotion() end)
        end
    elseif rm:getSlot(DETAIL_ID .. "_btnUse") then
        p:setVisible(rm:get(DETAIL_ID .. "_btnUse"), false)
        rm:retire(DETAIL_ID .. "_btnUse")
    end
    if showDiscard then
        local btnDiscard = rm:get(DETAIL_ID .. "_btnDiscard") or rm:mount({
            id = DETAIL_ID .. "_btnDiscard", scope = "battle", pageId = "PageBattle",
            group = "battle_detail", confirmDestroy = true, templateId = "btnDiscard", parent = panel,
        })
        if btnDiscard then
            p:setVisible(btnDiscard, true)
            p:setText(p:child(btnDiscard, "label"), detail.discard and "确认丢弃" or "丢弃药水")
            self:_bindClick(p:child(btnDiscard, "hit"), function()
                local current, curVm = self._detail, self.input.vm
                if not current or not curVm then return end
                local _, _, curPotion = detailContent(curVm, current)
                if not curPotion or not curPotion.discardable then return end
                if current.discard then
                    self:closeDetail()
                    self.dispatch("discardPotion", { slotIndex = current.key })
                else
                    current.discard = true
                    self:_projectDetail()
                end
            end)
        end
    elseif rm:getSlot(DETAIL_ID .. "_btnDiscard") then
        p:setVisible(rm:get(DETAIL_ID .. "_btnDiscard"), false)
        rm:retire(DETAIL_ID .. "_btnDiscard")
    end
end

function ViewBattle:_openDetail(detail)
    local rm, p = self.resourceMgr, self.projector
    if rm:activePage() ~= "PageBattle" or not self.input.open or self.input.press then return end
    local panel = rm:get(DETAIL_ID) or rm:mount({
        id = DETAIL_ID, scope = "battle", pageId = "PageBattle", confirmDestroy = true,
        templateId = DETAIL_ID, parent = rm:get("PageBattle"),
    })
    if not panel then return end
    if self._detail and self._detail.aim then self:_markPotionTargets(false) end
    self._detail = detail
    self:_bindClick(p:child(panel, "btnClose/hit"), function() self:closeDetail() end)
    self:_projectDetail()
end

function ViewBattle:_useSelectedPotion(targetIndex)
    local detail, vm = self._detail, self.input.vm
    if not detail or detail.kind ~= "potion" or not vm or not self.input.open then return end
    local potion = vm.potions[detail.key]
    if not potion or potion.id ~= detail.potionId or not potion.usable then return end
    if potion.targetMode == "single" and not targetIndex then
        detail.aim = true
        self:_markPotionTargets(true)
        self:_projectDetail()
        return
    end
    self:closeDetail()
    self.dispatch("usePotion", { slotIndex = detail.key, targetIndex = targetIndex })
end

function ViewBattle:_inspectEnemy(uid, hover)
    local vm = self.input.vm
    for _, enemy in ipairs(vm and vm.enemies or {}) do
        if enemy.uid == uid and enemy.alive then
            if self._detail and self._detail.aim then
                if not hover then self:_useSelectedPotion(enemy.index) end
            elseif enemy.intent then
                self:_openDetail({ kind = "intent", uid = uid, hover = hover })
            end
            return
        end
    end
end

function ViewBattle:mountBattlePage(vm)
    self.shownHeroHp, self.heroHealthHold = nil, nil
    self._detail = nil
    local rm = self.resourceMgr
    local p = self.projector
    -- Enforce Ineffa selection foreground unload guarantee before battle art mounts!
    assert(rm:owned("char_select") == 0,
        "char_select scope must reach owned == 0 before mounting PageBattle")

    local page = assert(rm:mount({
        id = "PageBattle",
        scope = "page",
        pageId = "PageBattle",
        confirmDestroy = true,
        templateId = "PageBattle",
        parent = self.stageRoot,
    }))

    -- Chapter background scene primitives (exact 250 slots)
    local sceneHost = p:child(page, "sceneHost") or page
    assert(rm:mountArt({
        id = "BattleChapterScene",
        scope = "battle",
        pageId = "PageBattle",
        confirmDestroy = true,
        artKey = vm.sceneKey or "chapter_scene:1",
        parent = sceneHost,
    }))

    -- Battle-stage portrait shares its anchor with the full-size figure.
    local heroHost = p:child(page, "heroAnchor/heroArtHost") or page
    assert(rm:mountArt({
        id = "BattleHeroPortrait",
        scope = "battle",
        pageId = "PageBattle",
        confirmDestroy = true,
        artKey = vm.hero and vm.hero.portraitKey or "lumine_battle",
        parent = heroHost,
    }))

    self.waitingQuality, self.waitingDeal = nil, nil
    self.waitingForFlight = false
    self.eventCursor = vm.eventCount
    self.motion = Motion.new(rm, p)
    self.motion.heroContact = function(id, amount)
        local hold = self.heroHealthHold
        local damage = hold and hold.hits[id]
        if not damage then return end
        local applied = math.min(damage, amount)
        hold.hits[id] = damage > applied and damage - applied or nil
        local page = self.resourceMgr:get("PageBattle")
        if page then self:_showHeroHealth(page, hold.hero, self.shownHeroHp - applied) end
        if not next(hold.hits) then self.heroHealthHold = nil end
    end
    self.motion.finishHeroHealth = function()
        local hold = self.heroHealthHold
        if not hold then return end
        self.heroHealthHold = nil
        local page = self.resourceMgr:get("PageBattle")
        if page then self:_showHeroHealth(page, hold.hero, hold.hero.hp) end
    end
    self.motion:actor("player", "BattleHeroPortrait", -276, -35)
    self._handSlots = {}
    self._enemySlotIds = {}
    self._intentState = {}
    self._enemySeats, self._departingEnemyArt, self._vacatedPositions = {}, {}, {}
    self.waitingEnemyArt = false
    self._powerChipIds = {}
    self._statusTargets = setmetatable({}, { __mode = "k" })
    self._statusPages, self.waitingStatusChips = {}, false
    self._orbSlotIds = {}
    self._renderedTier = vm.qualityTier

    self:_bindClick(p:child(page, "endTurnBtn/hit"), function()
        self.dispatch(self.finishBattleAvailable and "finishBattle" or "endTurn", {})
    end)
    self:_bindClick(p:child(page, "topBar/btnMap/hit"), function() self.dispatch("openMap", {}) end)
    self:_bindClick(p:child(page, "topBar/btnDeck/hit"), function() self.dispatch("openDeck", {}) end)
    self:_bindClick(p:child(page, "topBar/btnRelics/hit"), function() self.dispatch("openRelics", {}) end)
    self:_bindClick(p:child(page, "topBar/btnPause/hit"), function() self.dispatch("togglePause", {}) end)
    for name, pile in pairs({ drawPile = "draw", discardPile = "discard" }) do
        local id = pile
        self:_bindClick(p:child(page, name .. "/hit"), function() self.dispatch("openDeck", { pile = id }) end)
    end

    for i = 1, 3 do
        local idx = i
        local hitCtrl = p:child(page, "topBar/potionSlot" .. tostring(idx) .. "/hit")
        self:_bindInspection(hitCtrl, function(hover)
            local current = self.input.vm and self.input.vm.potions[idx]
            if current and not current.empty then
                self:_openDetail({ kind = "potion", key = idx, potionId = current.id, hover = hover })
            end
        end)
    end

    return page
end

-- Five status icons fit the actor's native 36 px-high strip. When a second
-- row is needed, reserve its last two cells for an explicit page control.
local STATUS_PAGE_SIZE = 7
local STATUS_PAGE_THRESHOLD = 8

function ViewBattle:_reconcilePowerChips(parent, prefix, statuses, uid)
    local rm = self.resourceMgr
    local p = self.projector
    local keep = {}

    local base = prefix .. "_power_"
    local function part(suffix, template, host)
        local id = base .. suffix
        keep[id], self._powerChipIds[id] = true, true
        local ctrl = rm:get(id) or rm:mount({
            id = id, scope = "battle", pageId = "PageBattle", group = prefix .. "_powers",
            confirmDestroy = true, templateId = template, parent = host,
        })
        if not ctrl and rm:getSlot(id) then self.waitingStatusChips = true end
        return ctrl
    end
    local start, stop = 1, #statuses
    if #statuses > STATUS_PAGE_THRESHOLD then
        local pages = math.ceil(#statuses / STATUS_PAGE_SIZE)
        local state = self._statusPages[prefix] or { page = 1 }
        self._statusPages[prefix] = state
        state.page = math.min(state.page, pages)
        state.statuses, state.pages = statuses, pages
        start = (state.page - 1) * STATUS_PAGE_SIZE + 1
        stop = math.min(#statuses, start + STATUS_PAGE_SIZE - 1)
        local pager = part("pager", "BattleStatusPager", parent)
        if pager then
            p:setPos(pager, 48, -25)
            p:setText(p:child(pager, "label"), state.page .. "/" .. pages .. " ›")
            self:_bindClick(p:child(pager, "hit"), function()
                local current = self._statusPages[prefix]
                if rm:activePage() == "PageBattle" and current and rm:get(base .. "pager") == pager then
                    current.page = current.page % current.pages + 1
                    self:_reconcilePowerChips(parent, prefix, current.statuses, uid)
                end
            end)
        end
    else
        self._statusPages[prefix] = nil
    end
    for index = start, stop do
        local i, st = index - start + 1, statuses[index]
        local icon = part(tostring(i), "BattleStatusChip", parent)
        local label = part(i .. "_stack", "BattleStatusStack", parent)
        local x, y = ((i - 1) % 5) * 30 - 60, -math.floor((i - 1) / 5) * 25
        p:setPos(icon, x, y)
        p:setPos(label, x + 2, y - 7)
        p:setImage(icon, ICONS.status[st.id] or ICONS.info)
        p:setImageColor(icon, STATUS_ID_TONES[st.id] or STATUS_TONES[st.kind] or COLOR_WHITE)
        p:setText(label, formatWhole(st.stacks))
        local statusHit = part(i .. "_hit", "BattleStatusHit", parent)
        p:setPos(statusHit, x, y)
        if statusHit then
            self._statusTargets[statusHit] = st.id
            self:_bindInspection(statusHit, function(hover)
                self:_openDetail({ kind = "status", uid = uid, key = self._statusTargets[statusHit], hover = hover })
            end)
        end
    end

    for slotId in pairs(self._powerChipIds) do
        if slotId:sub(1, #prefix + 7) == (prefix .. "_power_") and not keep[slotId] then
            p:setVisible(rm:get(slotId), false)
            rm:retire(slotId)
            self._powerChipIds[slotId] = nil
        end
    end
end

local function projectHealth(p, fill, edge, current, maximum, width, y, block)
    local w = width * math.min(1, math.max(0, current / math.max(1, maximum)))
    local x = (w - width) / 2
    p:setSize(fill, w, 14)
    p:setPos(fill, x, y)
    p:setSize(edge, w, 3)
    p:setPos(edge, x, y + 5.5)
    if block > 0 then
        p:setImageColor(fill, 0.21, 0.54, 0.75, 1)
        p:setImageColor(edge, 0.71, 0.93, 1.00, 0.92)
    else
        p:setImageColor(fill, 0.85, 0.27, 0.32, 1)
        p:setImageColor(edge, 0.97, 0.65, 0.66, 0.86)
    end
end

local function hpLabel(hp, maxHp)
    return string.format("%d/%d", math.floor((hp or 0) + 0.5), math.floor((maxHp or 0) + 0.5))
end

function ViewBattle:_showHeroHealth(page, hero, hp)
    local p = self.projector
    self.shownHeroHp = hp
    local label = hpLabel(hp, hero.maxHp)
    p:setText(p:child(page, "topBar/hpText"), label)
    p:setText(p:child(page, "heroAnchor/hpText"), label)
    projectHealth(p, p:child(page, "heroAnchor/hpFill"), p:child(page, "heroAnchor/hpGhost"),
        hp, hero.maxHp, 154, -101, hero.block)
end

function ViewBattle:_syncEndTurnTone(page, vm)
    local p = self.projector
    local hasPlayable = false
    for _, card in ipairs(vm.hand or {}) do
        if card.playable then
            hasPlayable = true
            break
        end
    end
    local ready = self.finishBattleAvailable or (vm.controls.canEndTurn and not hasPlayable)
    local tone = ready and END_TURN_THEMES.ready or END_TURN_THEMES.active
    p:setImageColor(p:child(page, "endTurnBtn/aura"), tone.aura)
    p:setImageColor(p:child(page, "endTurnBtn/rimMid"), tone.rim)
    p:setImageColor(p:child(page, "endTurnBtn/rimL"), tone.rim)
    p:setImageColor(p:child(page, "endTurnBtn/rimR"), tone.rim)
    p:setImageColor(p:child(page, "endTurnBtn/faceMid"), tone.face)
    p:setImageColor(p:child(page, "endTurnBtn/faceL"), tone.face)
    p:setImageColor(p:child(page, "endTurnBtn/faceR"), tone.face)
    p:setFontColor(p:child(page, "endTurnBtn/label"), tone.label)
end

function ViewBattle:prepareHeroHealth(vm, cues, canAnimate)
    local hero, hold = vm.hero, self.heroHealthHold
    if not hero then return end
    local from = self.shownHeroHp
    if not canAnimate or vm.outcome or vm.qualityTier == "C" or vm.heroHealthInterrupt then
        self.heroHealthHold = nil
    elseif hold then
        if hold.hero.hp == hero.hp and hold.hero.maxHp == hero.maxHp then
            hold.hero = hero
            return
        end
        -- A later command changed HP while the earlier contacts were in flight.
        self.heroHealthHold = nil
    elseif cues and from and hero.hp < from then
        local total, hits = 0, {}
        for _, cue in ipairs(cues) do
            if cue.enemyStyle and cue.targetId == "player" and cue.amount > 0 then
                hits[cue.id] = cue.amount
                total = total + cue.amount
            end
        end
        -- Only defer a change fully explained by the actual enemy damage receipts.
        if total == from - hero.hp then self.heroHealthHold = {hits = hits, hero = hero} end
    end
    if not self.heroHealthHold and from ~= hero.hp then
        local page = self.resourceMgr:get("PageBattle")
        if page then self:_showHeroHealth(page, hero, hero.hp) end
    end
end

function ViewBattle:_syncBlockBadge(slotId, parent, x, y, block, group)
    local rm, p = self.resourceMgr, self.projector
    local ctrl = rm:get(slotId)
    if (block or 0) > 0 and parent then
        if not ctrl then
            ctrl = rm:mount({
                id = slotId,
                scope = "battle",
                pageId = "PageBattle",
                group = group or "battle_hud",
                confirmDestroy = true,
                templateId = "BattleBlockBadge",
                parent = parent,
            })
            if not ctrl and rm:getSlot(slotId) then
                self.waitingStatusChips = true
                return false
            end
        end
        if ctrl then
            p:setVisible(ctrl, true)
            p:setPos(ctrl, x, y)
            p:setText(p:child(ctrl, "text"), formatWhole(block))
            return true
        end
        return false
    end
    if ctrl then p:setVisible(ctrl, false) end
    if rm:getSlot(slotId) then rm:retire(slotId) end
    return false
end

function ViewBattle:_projectHud(page, vm)
    local rm = self.resourceMgr
    local p = self.projector
    local hero = vm.hero
    if not hero then
        return
    end
    self:_showHeroHealth(page, hero, self.heroHealthHold and self.shownHeroHp or hero.hp)
    p:setText(p:child(page, "topBar/goldText"), formatWhole(hero.gold))
    local floorNum = vm.floor or 1
    local actMinFloor = math.max(0, (vm.act or 1) - 1) * 17
    if floorNum <= actMinFloor then floorNum = actMinFloor + math.max(1, floorNum) end
    p:setText(p:child(page, "topBar/floorText"), formatWhole(floorNum))
    p:setText(p:child(page, "topBar/btnDeck/label"), formatWhole(vm.deckCount or 0))
    local strip = p:child(page, "topBar/btnRelics")
    local ids = vm.relicIds or {}
    local firstRelic = p:child(strip, "relic1")
    p:setVisible(firstRelic, ids[1] ~= nil)
    if ids[1] then
        local entry = THEME.officialAssets.battleRelicIcons[ids[1]] or ICONS.relic[ids[1]]
        p:setImage(firstRelic, type(entry) == "table" and entry.id or entry or 105071)
    end
    for i = 2, 7 do
        local slotId = "BattleRelic_" .. i
        local id = ids[i]
        if id then
            local ctrl = rm:get(slotId) or rm:mount({
                id = slotId,
                scope = "battle",
                pageId = "PageBattle",
                group = "battle_relics",
                confirmDestroy = true,
                templateId = "BattleStatusChip",
                parent = strip,
            })
            if not ctrl and rm:getSlot(slotId) then
                self.waitingStatusChips = true
            elseif ctrl then
                local entry = THEME.officialAssets.battleRelicIcons[id] or ICONS.relic[id]
                p:setVisible(ctrl, true)
                p:setPos(ctrl, -138 + (i - 1) * 43, 0)
                p:setSize(ctrl, 36, 36)
                p:setImageColor(ctrl, COLOR_WHITE)
                p:setImage(ctrl, type(entry) == "table" and entry.id or entry or 105071)
            end
        elseif rm:getSlot(slotId) then
            p:setVisible(rm:get(slotId), false)
            rm:retire(slotId)
        end
    end
    local extra = (vm.relicCount or #ids) - #ids
    if extra > 0 then
        local overflow = rm:get("BattleRelicsOverflow") or rm:mount({
            id = "BattleRelicsOverflow",
            scope = "battle",
            pageId = "PageBattle",
            group = "battle_relics",
            confirmDestroy = true,
            templateId = "BattleRelicsOverflow",
            parent = strip,
        })
        if overflow then
            p:setVisible(overflow, true)
            p:setText(overflow, "+" .. formatWhole(extra))
        end
    elseif rm:getSlot("BattleRelicsOverflow") then
        p:setVisible(rm:get("BattleRelicsOverflow"), false)
        rm:retire("BattleRelicsOverflow")
    end
    local width = math.max(1, #ids) * 43 + (extra > 0 and 50 or 0)
    p:setSize(p:child(strip, "hit"), width, 43)
    p:setPos(p:child(strip, "hit"), -159 + width / 2, 0)

    self:_syncBlockBadge("HeroBlockBadge", p:child(page, "heroAnchor"), -80, -101, hero.block or 0, "battle_hud")

    local charKey = vm.characterId or hero.id or "geo_traveler"
    self._activeCharId = charKey
    local crestTone = CLASS_CREST_THEMES[charKey] or CLASS_CREST_THEMES.geo_traveler
    p:setImageColor(p:child(page, "topBar/classCrest/rim"), crestTone.rim)
    local crestGlyph = p:child(page, "topBar/classCrest/glyph")
    p:setImage(crestGlyph, crestTone.glyph)
    p:setImageColor(crestGlyph, crestTone.color)

    local heroElement = EnergyCore.resolveCharacterElement(charKey)
    EnergyCore.applyBattleOrb(p, p:child(page, "energyOrb"), heroElement, hero.energy or 0, hero.maxEnergy or 3)

    p:setText(p:child(page, "drawPile/count"), formatWhole(vm.piles.drawCount))
    p:setText(p:child(page, "discardPile/count"), formatWhole(vm.piles.discardCount))
    if (vm.piles.exhaustCount or 0) > 0 then
        local exhaustCtrl = rm:get("BattleExhaustPile") or rm:mount({
            id = "BattleExhaustPile",
            scope = "battle",
            pageId = "PageBattle",
            group = "battle_hud",
            confirmDestroy = true,
            templateId = "BattleExhaustPile",
            parent = page,
        })
        if exhaustCtrl then
            p:setVisible(exhaustCtrl, true)
            p:setText(p:child(exhaustCtrl, "count"), formatWhole(vm.piles.exhaustCount))
            self:_bindClick(p:child(exhaustCtrl, "hit"), function() self.dispatch("openDeck", { pile = "exhaust" }) end)
        end
    elseif rm:getSlot("BattleExhaustPile") then
        p:setVisible(rm:get("BattleExhaustPile"), false)
        rm:retire("BattleExhaustPile")
    end

    self.finishBattleAvailable = vm.controls.canFinishBattle
    local endTurnLabel = vm.controls.chooseDrawReturn and "选牌置顶" or "结束回合"
    if self.finishBattleAvailable then
        endTurnLabel = vm.outcome == "victory" and "领取战利品"
            or (vm.outcome == "escaped" and "返回地图" or "查看结算")
    end
    p:setText(p:child(page, "endTurnBtn/label"), endTurnLabel)
    p:setInteractable(p:child(page, "endTurnBtn/hit"), vm.controls.canEndTurn or self.finishBattleAvailable)
    self:_syncEndTurnTone(page, vm)
    p:setInteractable(p:child(page, "topBar/btnMap/hit"), vm.controls.canOpenDeck)
    p:setInteractable(p:child(page, "topBar/btnDeck/hit"), vm.controls.canOpenDeck)

    local heroPowersHost = p:child(page, "heroAnchor/heroPowers") or page
    self:_reconcilePowerChips(heroPowersHost, "hero", hero.statuses)
end

-- Map a facet from its card into the next opaque CP1 face, using both live poses.
local function coverTransform(x, y, rot, scale, nx, ny, nr, ns)
    local r, n = math.rad(rot - nr), math.rad(-nr)
    local dx, dy = x - nx, y - ny
    return { c = math.cos(r) * scale / ns, s = math.sin(r) * scale / ns,
        x = (dx * math.cos(n) - dy * math.sin(n)) / ns,
        y = (dx * math.sin(n) + dy * math.cos(n)) / ns }
end

local function idleClip(hand, i)
    if #hand < 7 or i == #hand then return math.huge end
    local x, y, rot, scale = handSlotPosition(#hand, i)
    local nx, ny, nr, ns = handSlotPosition(#hand, i + 1)
    return coverTransform(x, y, rot, scale, nx, ny, nr, ns)
end

local function actualPose(entry)
    if entry.dealPose then
        local pose = entry.dealPose
        return pose.x, pose.y, pose.rot, pose.scale
    end
    return entry.x, entry.y, entry.rot, entry.scale
end

function ViewBattle:refreshArtClips()
    for _, lane in pairs(self.flight.lanes) do
        self.resourceMgr:setCardArtClip(lane.group .. "_art", math.huge)
    end
    local slots = self._handSlots
    for i, entry in ipairs(slots) do
        local other = slots[i + 1]
        local cut = math.huge
        if #slots >= 7 and entry.dealHidden then cut = -math.huge
        elseif #slots >= 7 and other and not other.dealHidden and entry ~= self.input.focused then
            local x, y, rot, scale = actualPose(entry)
            local nx, ny, nr, ns = actualPose(other)
            if x and nx then cut = coverTransform(x, y, rot, scale, nx, ny, nr, ns) end
        end
        self.resourceMgr:setCardArtClip(entry.artId, cut)
    end
end

function ViewBattle:restoreOrder()
    for _, e in ipairs(self._handSlots) do
        local face = self.resourceMgr:get(e.id)
        if face then self.projector.nativeApi.setAsLastSibling(face) end
    end
    for _, lane in pairs(self.flight.lanes) do self.flight:raise(lane) end
end

function ViewBattle:_buildCardSpecs(handLayer, vm)
    local specs = {}
    local tier = vm.qualityTier
    for i = 1, #vm.hand do
        local card = vm.hand[i]
        specs[i] = {
            id = "BattleCard_" .. tostring(i),
            templateId = self.resourceMgr:cardTemplate(tier, card.type),
            cardType = card.type,
            clip = idleClip(vm.hand, i),
            artKey = card.iconKey,
            cardUid = card.uid,
            parent = handLayer,
        }
    end
    return specs
end

-- Face and foot templates retain the approved paint order. Reused native controls
-- are recoloured once when class, rarity, type, backdrop or cost visibility changes.
function ViewBattle:paintFrame(ctrl, card)
    local palette = THEME.cardFrame or {}
    local classes, rarities = palette.classes or {}, palette.rarities or {}
    local backdrops = palette.backdrops or {}
    local kind = card.type == "attack" and "attack" or card.type == "power" and "power" or "skill"
    local class = classes[card.class] or classes.ironclad
    local rarity = rarities[card.rarity] or rarities.common
    local backdrop = (card.backdrop and backdrops[card.backdrop])
        or backdrops[kind == "attack" and "attack" or kind == "power" and "power_buff" or "block"]
    local element = EnergyCore.resolveCardElement(card, self._activeCharId)
    local previous = self._framePaint[ctrl]
    if previous and previous.class == class and previous.rarity == rarity and previous.kind == kind
        and previous.backdrop == backdrop and previous.hasCost == card.hasCost
        and previous.element == element then return end
    local tones = {
        portrait = (backdrop and backdrop.well) or (class and class.artWells and class.artWells[kind]),
        portraitGlow = backdrop and backdrop.glow,
    }
    if kind == "power" and backdrop and backdrop.rim then
        tones.frameShadow = backdrop.rim
    end
    local glowAlpha = (backdrop and backdrop.glowAlpha) or (kind == "power" and 0.36 or 0.40)
    for _, part in ipairs(ctrl:GetChildren()) do
        local role = part.name:match("^cp1_(%a+)_")
        if role and role:sub(1, 4) ~= "cost" then
            local hex = tones[role] or (class and class[role]) or (rarity and rarity[role])
            -- Older content uses the colours baked into the native card template.
            if hex then
                local alpha = role == "portraitGlow" and glowAlpha or 1
                self.projector:setImageColor(part, tonumber(hex:sub(2, 3), 16) / 255,
                    tonumber(hex:sub(4, 5), 16) / 255, tonumber(hex:sub(6, 7), 16) / 255, alpha)
            end
        end
    end
    EnergyCore.applyCardCost(self.projector, ctrl, element, card.hasCost)
    self._framePaint[ctrl] = {
        class = class, rarity = rarity, kind = kind, backdrop = backdrop,
        hasCost = card.hasCost, element = element,
    }
end

function ViewBattle:_syncCardAccessory(cardCtrl, slotId, templateId, wanted, scope, pageId, group)
    if not slotId or not cardCtrl then return nil, false end
    local rm, p = self.resourceMgr, self.projector
    if wanted then
        local existing = rm:get(slotId)
        if existing then
            p:setVisible(existing, true)
            return existing, false
        end
        local ctrl = rm:mount({
            id = slotId,
            scope = scope or "battle",
            pageId = pageId or "PageBattle",
            group = group or "battle_cards",
            confirmDestroy = true,
            templateId = templateId,
            parent = cardCtrl,
        })
        if ctrl then p:setVisible(ctrl, true) end
        return ctrl, ctrl ~= nil
    elseif rm:getSlot(slotId) then
        p:setVisible(rm:get(slotId), false)
        rm:retire(slotId)
    end
    return nil, false
end

function ViewBattle:_projectCardVisual(cardCtrl, card, totalCards, index, slotId)
    local p = self.projector
    local x, y, rotZ, scale = handSlotPosition(totalCards, index)
    p:setVisible(cardCtrl, true)
    p:setScale(cardCtrl, scale, scale, 1)
    p:setPos(cardCtrl, x, y)
    p:setRotZ(cardCtrl, rotZ)
    self:_projectCardContents(cardCtrl, card, slotId, "battle", "PageBattle", "battle_cards")
    if self.input.focused and self.input.focused.cardUid == card.uid then self.input:syncFocusRim() end
    p:setInteractable(p:child(cardCtrl, "hit") or cardCtrl, self.input.open)
end

function ViewBattle:_projectCardContents(cardCtrl, card, slotId, scope, pageId, group)
    local p = self.projector
    local titleCtrl = p:child(cardCtrl, "titleText")
    p:setText(titleCtrl, card.name)
    p:setFontColor(titleCtrl, card.upgraded and COLOR_TITLE_UPGRADED or COLOR_TITLE_NORMAL)
    p:setText(p:child(cardCtrl, "typeText"), card.typeLabel)
    p:setText(p:child(cardCtrl, "costText"), card.costText)
    p:setFontColor(p:child(cardCtrl, "costText"), card.playable and COLOR_COST_OK or COLOR_COST_LOW)
    p:setText(p:child(cardCtrl, "descText"), card.previewText)
    p:setVisible(p:child(cardCtrl, "readyRim"), card.playable == true)
    self:paintFrame(cardCtrl, card)
    p:setVisible(p:child(cardCtrl, "costText"), card.hasCost ~= false)
    p:setVisible(p:child(cardCtrl, "artFallback"), card.iconKey == nil)
    if slotId then
        local _, mountedVeil = self:_syncCardAccessory(cardCtrl, slotId .. "_veil", "CardBlockedVeil",
            not card.playable, scope, pageId, group)
        if mountedVeil then
            EnergyCore.raiseCardCostAboveVeil(p, cardCtrl)
        end
        self:_syncCardAccessory(cardCtrl, slotId .. "_upg", "CardUpgradePip",
            card.upgraded == true, scope, pageId, group)
    end
end

local function visibleCardOrigin(uid, frame, parent)
    return {
        uid = uid,
        x = parent.anchoredPositionX + frame.anchoredPositionX,
        y = parent.anchoredPositionY + frame.anchoredPositionY,
    }
end

function ViewBattle:rememberChoiceOrigin(uid, frame, parent)
    if not uid or not frame or not parent then return end
    self.choiceOrigins = self.choiceOrigins or {}
    self.choiceOrigins[uid] = visibleCardOrigin(uid, frame, parent)
end

function ViewBattle:rememberChoiceHand()
    for _, entry in ipairs(self._handSlots) do
        self:rememberChoiceOrigin(entry.cardUid, self.resourceMgr:get(entry.id), self.handLayer)
    end
end

function ViewBattle:replayChoiceExhaust(vm)
    local origins = self.choiceOrigins
    self.choiceOrigins = nil
    if not origins or #vm.exhausted == 0 then return end
    local page = self.resourceMgr:get("PageBattle")
    local layer = self.projector:child(page, "vfxLayer")
    if not layer then return end
    local receipts = {}
    for _, receipt in ipairs(vm.exhausted) do
        local uid = receipt.uid
        local origin = origins[uid]
        if origin and vm.departures[uid].seq == receipt.seq then
            origin.seq = receipt.seq
            receipts[#receipts + 1] = origin
            origins[uid] = nil
        end
    end
    self.flight:queueAsh(receipts, layer, vm.qualityTier)
end

function ViewBattle:projectChoice(choice)
    local rm, p = self.resourceMgr, self.projector
    local page = rm:get("PageChoice")
    self.choiceVm = choice
    self.waitingChoiceCards = false
    local function current()
        if rm:activePage() == "PageChoice" and rm:get("PageChoice") == page then
            return self.choiceVm
        end
    end
    local function button(path, action, enabled)
        local hit = p:child(page, path .. "/hit")
        p:setInteractable(hit, enabled)
        self:_bindClick(hit, function()
            local vm = current()
            if vm then action(vm) end
        end)
    end
    local function shift(delta)
        return function(vm)
            self.dispatch("setBattleChoicePage", { choiceId = vm.id, delta = delta })
        end
    end
    p:setText(p:child(page, "title"), choice.title)
    local range = choice.min == choice.max and tostring(choice.max) or (choice.min .. "–" .. choice.max)
    p:setText(p:child(page, "hint"), "选择 " .. range .. " 张卡牌")
    p:setText(p:child(page, "status"), "已选择 " .. choice.count .. " 张")
    p:setText(p:child(page, "pageText"), choice.page .. " / " .. choice.pages)
    p:setVisible(p:child(page, "btnCancel"), choice.canSkip)
    button("btnPrevPage", shift(-1), choice.page > 1)
    button("btnNextPage", shift(1), choice.page < choice.pages)
    button("btnCancel", function(vm)
        self.dispatch("confirmBattleChoice", { choiceId = vm.id, skip = true })
    end, choice.canSkip)
    button("btnConfirm", function(vm)
        self.dispatch("confirmBattleChoice", { choiceId = vm.id })
    end, choice.canConfirm)
    local grid = p:child(page, "choiceGridHost")
    for i = 1, Session.BATTLE_CHOICE_PAGE_SIZE do
        local card = choice.cards[i]
        local id = "BattleChoice_card_" .. i
        if card then
            self:_projectChoiceCard(grid, id, card, (i - (#choice.cards + 1) / 2) * 174, choice, i, current)
        else
            p:setVisible(rm:get(id), false)
            rm:retire(id .. "_upg")
            rm:retire(id .. "_veil")
            rm:retire(id .. "_art")
            rm:retire(id .. "_foot")
            rm:retire(id)
        end
    end
end

function ViewBattle:_projectChoiceCard(grid, id, card, x, choice, slot, current)
    local rm, p = self.resourceMgr, self.projector
    local template = rm:cardTemplate("C", card.type)
    local tracked = rm:getSlot(id)
    if tracked and tracked.templateId ~= template then
        p:setVisible(rm:get(id), false)
        if not rm:retire(id .. "_upg") or not rm:retire(id .. "_veil")
            or not rm:retire(id .. "_art") or not rm:retire(id .. "_foot") or not rm:retire(id) then
            self.waitingChoiceCards = true
            return
        end
    end
    local function mount(slotId, templateId, parent, artKey)
        local spec = { id = slotId, pageId = "PageChoice", parent = parent, templateId = templateId, artKey = artKey }
        local ctrl, err
        if artKey then
            ctrl, err = rm:mountArt(spec)
        else
            ctrl, err = rm:mount(spec)
        end
        if not ctrl and rm:getSlot(slotId) then
            self.waitingChoiceCards = true
            return nil
        end
        return assert(ctrl, err)
    end
    local frame = mount(id, template, grid)
    if not frame then return end
    p:setPos(frame, x, card.selected and 48 or 32)
    p:setVisible(frame, true)
    self:rememberChoiceOrigin(card.uid, frame, grid)
    self:_projectCardContents(frame, card, id, "page", "PageChoice", "PageChoice")
    p:setVisible(p:child(frame, "readyRim"), card.selected)
    local foot = mount(id .. "_foot", "BattleCardFootTierC", frame)
    if foot then self:paintFrame(foot, card) end
    local iconId = id .. "_art"
    local iconSlot = rm:getSlot(iconId)
    if iconSlot and iconSlot.artKey ~= card.iconKey then p:setVisible(rm:get(iconId), false) end
    if card.iconKey then
        p:setVisible(p:child(frame, "artFallback"), not mount(iconId, nil, p:child(frame, "artHost"), card.iconKey))
    else
        rm:retire(iconId)
    end

    local hit = p:child(frame, "hit")
    local binding = self._choiceBindings and self._choiceBindings[hit]
    p:setInteractable(hit, card.selected or choice.max == 1 or choice.count < choice.max)
    if not binding or binding.id ~= choice.id or binding.index ~= card.index then
        self._choiceBindings = self._choiceBindings or setmetatable({}, { __mode = "k" })
        if binding then
            p.nativeApi.removeCursorListener(hit, "click", self._bound[hit])
            self._bound[hit] = nil
        end
        local index, choiceId = card.index, choice.id
        self._choiceBindings[hit] = { id = choiceId, index = index }
        self:_bindClick(hit, function()
            local vm = current()
            if vm and vm.id == choiceId and vm.cards[slot] and vm.cards[slot].index == index and rm:get(id) == frame then
                self.dispatch("toggleBattleChoice", { choiceId = choiceId, index = index })
            end
        end)
    end
end

-- The bottom corner plates and inner rule occupy x=[-75,75], y=[-106,-90]
-- on every tier. Test their rotated upper extent against the physical canvas.
function ViewBattle:projectFoot(entry, y, rot, scale, complete)
    local rm = self.resourceMgr
    local face = rm:get(entry.id)
    if not face or not entry.card then return false end
    local id = entry.id .. "_foot"
    local stageH = self.stageRoot.sizeDeltaY
    local handY = self.handLayer and self.handLayer.anchoredPositionY
    local visible = true
    if not complete and type(stageH) == "number" and stageH > 0 and type(handY) == "number" then
        local angle = math.rad(rot or entry.rot or 0)
        local c = math.cos(angle)
        local top = math.abs(math.sin(angle)) * 75 + math.max(-106 * c, -90 * c)
        visible = handY + (y or entry.y or 0) + top * (scale or entry.scale or 1) >= -stageH / 2 - 1
    end
    if not visible then
        rm:retire(id)
        entry.footRetry = nil
        return true
    end
    if rm:getSlot(id) and not rm:get(id) then
        entry.footRetry = true
        return false
    end
    local foot = rm:get(id)
    if not foot then
        foot = assert(rm:mount({id = id, scope = "battle", group = "battle_cards", pageId = "PageBattle",
            templateId = "BattleCardFootTier" .. rm:activeQualityTier(), parent = face}))
        entry.footCard = nil
    end
    if entry.footCard ~= entry.card then
        self:paintFrame(foot, entry.card)
        entry.footCard = entry.card
    end
    entry.footRetry = nil
    return true
end

function ViewBattle:refreshFeet(retryOnly)
    for _, entry in ipairs(self._handSlots) do
        if not retryOnly or entry.footRetry then
            self:projectFoot(entry, nil, nil, nil, self.input.focused == entry)
        end
    end
end

function ViewBattle:_bindHandEntryClick(cardCtrl, entry)
    self.input:bind(cardCtrl, entry)
end

function ViewBattle:_adoptQualityCards(specs, hand, deal)
    local rm = self.resourceMgr
    self._handSlots = {}
    self._renderedTier = rm:activeQualityTier()
    self._nextCardSlotSeq = math.max(self._nextCardSlotSeq, #specs + 1)
    for i, spec in ipairs(specs) do
        local ctrl = rm:get(spec.id)
        if ctrl then
            local entry = { id = spec.id, artId = spec.id .. "_art", cardUid = spec.cardUid,
                artKey = spec.artKey, handIndex = i, templateId = rm:getSlot(spec.id).templateId }
            self._handSlots[i] = entry
            self:_bindHandEntryClick(ctrl, entry)
            if hand[i] and hand[i].uid == entry.cardUid then
                entry.card = hand[i]
                entry.element = EnergyCore.resolveCardElement(hand[i], self._activeCharId)
                entry.x, entry.y, entry.rot, entry.scale = handSlotPosition(#hand, i)
                self:_projectCardVisual(ctrl, hand[i], #hand, i, entry.id)
                self:projectFoot(entry)
            end
        end
    end
    self.flight:resumeDraws(deal, self._handSlots)
end

function ViewBattle:_projectHand(page, vm)
    local rm = self.resourceMgr
    local p = self.projector
    local handLayer = p:child(page, "handLayer") or page
    self.handLayer = handLayer
    local hand = vm.hand
    local tier = vm.qualityTier
    local deal = self.waitingDeal or (tier ~= self._renderedTier and self.flight:suspendDraws())
    self.flight:stopDraws()
    self.input:reset()
    self.input.layoutTime = nil
    local wetEncounter = false
    if vm.act == 1 then
        for _, enemy in ipairs(vm.enemies) do
            local id = enemy.id
            if id == "jaw_worm" or id == "fungi_beast" or id:find("slime", 1, true) or id:find("louse", 1, true) then
                wetEncounter = true
                break
            end
        end
    end
    self.motion:setRain(page, wetEncounter and vm.controls.canEndTurn and vm.qualityTier ~= "C", vm.qualityTier)
    self.input.vm, self.input.open = vm, vm.controls.canEndTurn or vm.controls.chooseDrawReturn

    -- Hidden frames awaiting native destruction still count against the ten-face limit.
    self.waitingForFlight = not self.flight:trim(#hand)
    p:setVisible(handLayer, not self.waitingForFlight)
    if self.waitingForFlight then
        self.waitingDeal = deal
        return
    end
    self.waitingDeal = nil
    self.eventCursor = vm.eventCount
    self.flight:resolveHeld(vm.departures, tier)
    if vm.reshuffled then self.flight:pulse({ pile = "discardPile" }) end
    if vm.drawn and next(vm.drawn) then self.flight:pulse({ pile = "drawPile" }) end
    -- A deferred switch may finish after commands changed the hand. Adopt only
    -- the confirmed batch, then reconcile its UIDs against this frame's projection.
    if self.waitingQuality then
        if rm:qualitySwitchPending() then return end
        self:_adoptQualityCards(self.waitingQuality, hand, deal)
        self.waitingQuality, self.waitingDeal = nil, nil
    end
    if self._renderedTier ~= tier then
        self.flight:clear()
        local specs = self:_buildCardSpecs(handLayer, vm)
        local ok, status = rm:switchQualityTier(tier, specs)
        if status == "awaiting_confirm_destroy" then
            self.waitingQuality, self.waitingDeal = specs, deal
            self.input.open = false
            return
        end
        self:_adoptQualityCards(specs, hand, deal)
        if not ok then error(status, 0) end
        return
    end

    local templates = {}
    for i, card in ipairs(hand) do templates[i] = rm:cardTemplate(tier, card.type) end
    local oldSlots = self._handSlots
    local usedOld = {}
    local assigned = {}

    -- Pass 1: Keep exact card.uid matches untouched (zero icon rebuild on card play/shift).
    for i = 1, #hand do
        local card = hand[i]
        for j = 1, #oldSlots do
            local old = oldSlots[j]
            if not usedOld[j] and old.templateId == templates[i] and old.cardUid == card.uid and rm:get(old.id) then
                usedOld[j] = true
                assigned[i] = old
                break
            end
        end
    end

    local overflowAsh = {}
    for j, old in ipairs(oldSlots) do
        local ev = vm.departures and vm.departures[old.cardUid]
        if not ev and vm.played and vm.played[old.cardUid] and not usedOld[j] then
            ev = { played = true } -- Cleanup is queued behind an unresolved domain choice.
        end
        if ev and usedOld[j] then
            self.flight:receive(ev.kind)
        elseif ev then
            local ctrl = rm:get(old.id)
            if ctrl then
                local hit = p:child(ctrl, "hit") or ctrl
                if not old.x then old.x, old.y, old.rot = handSlotPosition(#oldSlots, j) end
                if self.flight:start(old, ev, handLayer, 10 - #hand, tier) then
                    usedOld[j] = true
                    old.handIndex = nil
                    p:setInteractable(hit, false)
                    self.input:unbind(old)
                elseif ev.kind == "card_exhausted" then
                    local origin = visibleCardOrigin(old.cardUid, ctrl, handLayer)
                    origin.seq = ev.seq
                    overflowAsh[#overflowAsh + 1] = origin
                end
            end
        end
    end
    if #overflowAsh > 0 then self.flight:queueAsh(overflowAsh, p:child(page, "vfxLayer"), tier) end

    for _, uid in ipairs(vm.recovered or {}) do self.flight:returnDiscard(uid) end

    -- Pass 2: Reuse outgoing slots with identical artKey (zero redundant icon destroy+recreate on draw).
    for i = 1, #hand do
        if not assigned[i] then
            local card = hand[i]
            for j = 1, #oldSlots do
                local old = oldSlots[j]
                if not usedOld[j] and old.templateId == templates[i] and old.artKey == card.iconKey and rm:get(old.id) then
                    usedOld[j] = true
                    assigned[i] = old
                    break
                end
            end
        end
    end

    -- Pass 3: Reuse any remaining outgoing card frame (swapping only changed icon art).
    for i = 1, #hand do
        if not assigned[i] then
            for j = 1, #oldSlots do
                local old = oldSlots[j]
                if not usedOld[j] and old.templateId == templates[i] and rm:get(old.id) then
                    usedOld[j] = true
                    assigned[i] = old
                    break
                end
            end
        end
    end

    -- Pass 4: Retire surplus outgoing card slots immediately when hand shrinks (ZERO dormant cards).
    for j = 1, #oldSlots do
        if not usedOld[j] then
            local old = oldSlots[j]
            old.handIndex = nil
            self.input:unbind(old)
            rm:retire(old.id .. "_upg")
            rm:retire(old.id .. "_veil")
            rm:retire(old.id .. "_foot")
            rm:retire(old.artId)
            if not rm:retire(old.id) then self.waitingForFlight = true end
        end
    end

    if self.waitingForFlight then return end

    -- Pass 5: Mount new slots if hand grew, reconcile icon art, and project visuals.
    local nextSlots = {}
    local specsForRollback = {}
    for i = 1, #hand do
        local card = hand[i]
        local entry = assigned[i]
        local cardCtrl
        if entry then
            cardCtrl = rm:get(entry.id)
        else
            local seq = self._nextCardSlotSeq
            self._nextCardSlotSeq = seq + 1
            local slotId = "BattleCard_" .. tostring(seq)
            cardCtrl = assert(rm:mount({
                id = slotId,
                scope = "battle",
                pageId = "PageBattle",
                group = "battle_cards",
                confirmDestroy = true,
                templateId = templates[i],
                parent = handLayer,
                meta = { tier = self._renderedTier or tier, index = i },
            }))
            entry = {
                id = slotId,
                templateId = templates[i],
                artId = slotId .. "_art",
                cardUid = card.uid,
                artKey = nil,
                handIndex = i,
            }
            self:_bindHandEntryClick(cardCtrl, entry)
        end

        entry.card = card
        entry.cardUid = card.uid
        entry.element = EnergyCore.resolveCardElement(card, self._activeCharId)
        entry.handIndex = i

        if card.iconKey ~= entry.artKey then
            if card.iconKey then
                local artHost = p:child(cardCtrl, "artHost") or cardCtrl
                assert(rm:mountArt({
                    id = entry.artId,
                    scope = "battle",
                    pageId = "PageBattle",
                    group = "battle_cards",
                    confirmDestroy = true,
                    artKey = card.iconKey,
                    clip = #hand >= 7 and vm.drawn and vm.drawn[card.uid] and tier ~= "C" and -math.huge or idleClip(hand, i),
                    parent = artHost,
                }))
                entry.artKey = card.iconKey
            elseif rm:owned(entry.artId) > 0 then
                rm:retire(entry.artId)
                entry.artKey = nil
            end
        end

        entry.x, entry.y, entry.rot, entry.scale = handSlotPosition(#hand, i)
        self:_projectCardVisual(cardCtrl, card, #hand, i, entry.id)
        self:projectFoot(entry)
        if vm.drawn and vm.drawn[card.uid] then self.flight:draw(entry, tier) end
        nextSlots[i] = entry
        specsForRollback[i] = {
            id = "BattleCard_" .. tostring(i),
            templateId = self.resourceMgr:cardTemplate(tier, card.type),
            cardType = card.type,
            clip = idleClip(vm.hand, i),
            artKey = card.iconKey,
            cardUid = card.uid,
            parent = handLayer,
        }
    end

    self._handSlots = nextSlots
    if #nextSlots >= 7 then self:restoreOrder() end
    self:refreshArtClips()
    self:_syncEndTurnTone(page, vm)
    rm:setQualityCardSpecs(specsForRollback)
end

-- Retain fallen actors while a seat is free. A replacement takes its predecessor's
-- seat; compact presentation indices never replace the authoritative target index.
function ViewBattle:_enemyFormation(enemies)
    local rm, motion = self.resourceMgr, self.motion
    -- The controller drains damage cues after this projection. Keep only the
    -- coordinates of newly vacated seats until that batch has used them.
    for uid in pairs(self._vacatedPositions or {}) do motion.actors[uid] = nil end
    self._vacatedPositions = {}
    local selected, alive = {}, 0
    for _, enemy in ipairs(enemies) do
        if enemy.alive then selected[enemy.uid], alive = true, alive + 1 end
    end
    local spare = math.max(0, 3 - alive)
    for i = #enemies, 1, -1 do
        local enemy = enemies[i]
        local uid = enemy.uid
        local artId, slotId = "MonsterArt_" .. uid, "MonsterSlot_" .. uid
        if not enemy.alive and rm:getSlot(artId) then
            if spare > 0 and rm:get(artId) then
                selected[uid], spare = true, spare - 1
            else
                motion.poses[uid] = nil
                motion:clearIntent(uid)
                self._intentState[uid] = nil
                self._vacatedPositions[uid] = true
                rm:retire("MonsterBlock_" .. tostring(uid))
                rm:retire("MonsterIntentSec_" .. tostring(uid))
                rm:retire(artId)
                rm:retire(slotId)
                if rm:getSlot(artId) then self._departingEnemyArt[artId] = true end
            end
        end
    end
    for id in pairs(self._departingEnemyArt) do
        if not rm:getSlot(id) then self._departingEnemyArt[id] = nil end
    end
    local count = 0
    for _ in pairs(selected) do count = count + 1 end
    local formation, seats = {}, {}
    for _, enemy in ipairs(enemies) do
        local old = self._enemySeats[enemy.uid]
        if selected[enemy.uid] and old and old <= count then
            formation[old], seats[enemy.uid] = enemy, old
        end
    end
    local free = 1
    for _, enemy in ipairs(enemies) do
        if selected[enemy.uid] and not seats[enemy.uid] then
            while formation[free] do free = free + 1 end
            formation[free], seats[enemy.uid] = enemy, free
        end
    end
    self._enemySeats = seats
    return formation, seats
end

function ViewBattle:_projectEnemies(page, vm)
    local rm = self.resourceMgr
    local p = self.projector
    local enemyLayer = p:child(page, "enemyLayer") or page
    local enemies = vm.enemies
    local formation, seats = self:_enemyFormation(enemies)
    local canMountArt = next(self._departingEnemyArt) == nil
    self.waitingEnemyArt = false
    local keep = {}

    for i = 1, #enemies do
        local enemy = enemies[i]
        local slotId = "MonsterSlot_" .. tostring(enemy.uid)
        local artSlotId = "MonsterArt_" .. tostring(enemy.uid)
        local blockSlotId = "MonsterBlock_" .. tostring(enemy.uid)

        if enemy.alive then
            keep[slotId] = true
            keep[artSlotId] = true

            local slotCtrl = rm:get(slotId)
            if not slotCtrl then
                slotCtrl = assert(rm:mount({
                    id = slotId,
                    scope = "battle",
                    pageId = "PageBattle",
                    group = "battle_enemies",
                    confirmDestroy = true,
                    templateId = "MonsterSlot",
                    parent = enemyLayer,
                }))
                self._enemySlotIds[slotId] = true
            end

            local arriving = false
            if enemy.artKey and not rm:get(artSlotId) and canMountArt then
                local artHost = p:child(slotCtrl, "artHost") or slotCtrl
                assert(rm:mountArt({
                    id = artSlotId,
                    scope = "battle",
                    pageId = "PageBattle",
                    group = "battle_enemies",
                    confirmDestroy = true,
                    artKey = enemy.artKey,
                    parent = artHost,
                }))
                self._enemySlotIds[artSlotId] = true
                arriving = enemy.uid:find("_summon_", 1, true) ~= nil
            elseif enemy.artKey and not rm:get(artSlotId) then
                self.waitingEnemyArt = true
            end

            if self.motion:revive(enemy.uid) then
                for _, name in ipairs({"intentHalo", "intentMark", "intentValue", "intentHit", "name", "hpText", "hpFill", "hpGhost", "hpTrack", "hit"}) do
                    p:setVisible(p:child(slotCtrl, name), true)
                end
            end
            local x, y = enemySlotPosition(formation, seats[enemy.uid])
            p:setVisible(slotCtrl, true)
            p:setPos(slotCtrl, x, y)
            local isCollector = enemy.id == "collector"
            local intentBaseY = enemy.intentBaseY or (isCollector and 144 or 114)
            if isCollector then
                p:setScale(p:child(slotCtrl, "artHost"), 2.08, 2.08)
            end
            self.motion:actor(enemy.uid, artSlotId, 240 + x, -48 + y, isCollector, enemy.departure)
            self.motion.actors[i] = self.motion.actors[enemy.uid]
            if arriving and vm.qualityTier ~= "C" then
                self.motion:pose(enemy.uid, "arrive", 0.26, 0)
                p:setPos(rm:get(artSlotId), 24, 8)
            end
            p:setText(p:child(slotCtrl, "name"), enemy.name)
            p:setVisible(p:child(slotCtrl, "name"), true)
            projectHealth(p, p:child(slotCtrl, "hpFill"), p:child(slotCtrl, "hpGhost"),
                enemy.hp, enemy.maxHp, 148, -96, enemy.block)
            p:setText(p:child(slotCtrl, "hpText"), hpLabel(enemy.hp, enemy.maxHp))
            if self:_syncBlockBadge(blockSlotId, slotCtrl, -77, -96, enemy.block or 0, "battle_enemies") then
                keep[blockSlotId] = true
                self._enemySlotIds[blockSlotId] = true
            end
            local intent, uid = enemy.intent, enemy.uid
            local intentHalo = p:child(slotCtrl, "intentHalo")
            local intentMark = p:child(slotCtrl, "intentMark")
            local intentValue = p:child(slotCtrl, "intentValue")
            local intentHit = p:child(slotCtrl, "intentHit")
            local secSlotId = "MonsterIntentSec_" .. tostring(uid)
            p:setVisible(intentHit, intent ~= nil)
            p:setInteractable(intentHit, intent ~= nil)
            if intent then
                p:setPos(intentHit, 0, intentBaseY - 4)
                local primary = intent.primary or intent.kind or "unknown"
                local secondary = intent.secondary
                local isAttack = primary == "attack"
                local isSleep = primary == "sleep"
                local totalDmg = intent.totalDamage or ((intent.damage or 0) * (intent.hits or 1))
                local attackTier, tierIdx = nil, 0
                if isAttack then attackTier, tierIdx = resolveAttackTier(totalDmg, intent.attackTier) end
                local primaryGlyph = isAttack and attackTier or (INTENT_GLYPHS[primary] or INTENT_GLYPHS.unknown)
                local hasMark = not primaryGlyph.textOnly
                local displayText = intent.displayText or intent.label or ""
                local hasValue = (isAttack or isSleep) and displayText ~= ""
                local frontCtrl, markColor, frontColor = nil, primaryGlyph.color, nil
                local markX, markY = 0, intentBaseY
                local frontX, frontY = COMPOUND_FRONT_DX, intentBaseY + COMPOUND_FRONT_DY

                if secondary and hasMark then
                    local existingFront = rm:get(secSlotId)
                    local front = existingFront or rm:mount({
                        id = secSlotId,
                        scope = "battle",
                        pageId = "PageBattle",
                        group = "battle_enemies",
                        confirmDestroy = true,
                        templateId = "BattleStatusChip",
                        parent = slotCtrl,
                    })
                    if front then
                        if not existingFront then
                            local api = p.nativeApi
                            if api and type(api.setAsLastSibling) == "function" then
                                api.setAsLastSibling(intentValue)
                                api.setAsLastSibling(intentHit)
                            end
                        end
                        keep[secSlotId] = true
                        self._enemySlotIds[secSlotId] = true
                        local backSpec = INTENT_HYBRID_BACK[secondary] or INTENT_HYBRID_BACK.debuff
                        markX, markY = backSpec.dx, intentBaseY + backSpec.dy
                        p:setSize(intentMark, backSpec.w, backSpec.h)
                        p:setImage(intentMark, backSpec.id)
                        markColor = backSpec.color

                        p:setVisible(front, true)
                        p:setSize(front, primaryGlyph.w, primaryGlyph.h)
                        p:setImage(front, primaryGlyph.id)
                        frontCtrl, frontColor = front, primaryGlyph.color
                    else
                        p:setSize(intentMark, primaryGlyph.w, primaryGlyph.h)
                        p:setImage(intentMark, primaryGlyph.id)
                    end
                else
                    if rm:getSlot(secSlotId) then
                        p:setVisible(rm:get(secSlotId), false)
                        rm:retire(secSlotId)
                    end
                    if hasMark then
                        p:setSize(intentMark, primaryGlyph.w, primaryGlyph.h)
                        p:setImage(intentMark, primaryGlyph.id)
                    end
                end

                local haloProfileKey = (isAttack and tierIdx >= 6) and "lethalT6"
                    or (frontCtrl ~= nil and "heavyOrCompound")
                    or primaryGlyph.halo or "default"
                local haloSpec = INTENT_HALO_PROFILES[haloProfileKey] or INTENT_HALO_PROFILES.default
                p:setVisible(intentHalo, true)
                p:setImage(intentHalo, INTENT_HALO_ID)
                p:setSize(intentHalo, haloSpec.w, haloSpec.h)
                p:setVisible(intentMark, hasMark)

                local valX, valY, valColor, valScale
                if isSleep then
                    valX, valY, valColor, valScale = 34, intentBaseY, COLOR_INTENT_SLEEP, 1.10
                elseif isAttack then
                    if frontCtrl then
                        valX = 23
                        valY = intentBaseY + (attackTier.dyCompound or -18)
                    else
                        valX = tierIdx >= 5 and 25 or 26
                        valY = intentBaseY + (attackTier.dySimple or -17)
                    end
                    valColor, valScale = COLOR_INTENT_DMG, 1.0
                else
                    valX, valY, valColor, valScale = 26, intentBaseY - 17, COLOR_INTENT_DMG, 1.0
                end
                p:setVisible(intentValue, hasValue)
                p:setText(intentValue, hasValue and displayText or "")

                local sig = tostring(primary) .. "|" .. tostring(secondary or "") .. "|" .. tostring(intent.strongDebuff == true) .. "|" .. tostring(vm.turn or 1)
                local prev = self._intentState[uid]
                self._intentState[uid] = { sig = sig, dmg = totalDmg, tier = tierIdx }
                local animSpec = {
                    slot = slotCtrl,
                    halo = intentHalo,
                    mark = intentMark,
                    front = frontCtrl,
                    value = intentValue,
                    haloX = 0,
                    haloY = intentBaseY,
                    haloColor = haloSpec.color,
                    markX = markX,
                    markY = markY,
                    markColor = markColor,
                    hasMark = hasMark,
                    frontX = frontX,
                    frontY = frontY,
                    frontColor = frontColor,
                    valX = valX,
                    valY = valY,
                    valColor = valColor,
                    valScale = valScale,
                    hasValue = hasValue,
                    tierChanged = prev ~= nil and prev.tier ~= tierIdx,
                }
                local function snapIntentRest()
                    p:setPos(intentHalo, 0, intentBaseY)
                    p:setScale(intentHalo, 1, 1)
                    p:setImageColor(intentHalo, haloSpec.color)
                    if hasMark then
                        p:setPos(intentMark, markX, markY)
                        p:setScale(intentMark, 1, 1)
                        p:setImageColor(intentMark, markColor)
                    end
                    if frontCtrl then
                        p:setPos(frontCtrl, frontX, frontY)
                        p:setScale(frontCtrl, 1, 1)
                        p:setImageColor(frontCtrl, frontColor)
                    end
                    if hasValue then
                        p:setPos(intentValue, valX, valY)
                        p:setScale(intentValue, valScale, valScale)
                        p:setFontColor(intentValue, valColor)
                    else
                        p:setScale(intentValue, 1, 1)
                    end
                end
                if vm.qualityTier ~= "C" then
                    if prev == nil or prev.sig ~= sig then
                        self.motion:playIntent(uid, "enter", animSpec)
                    elseif isAttack and hasValue and prev.dmg ~= totalDmg then
                        self.motion:playIntent(uid, "pulse", animSpec)
                    elseif not self.motion:syncIntentTarget(uid, animSpec) then
                        snapIntentRest()
                    end
                else
                    self.motion:clearIntent(uid)
                    snapIntentRest()
                end
                self:_bindInspection(intentHit, function(hover) self:_inspectEnemy(uid, hover) end)
            else
                p:setVisible(intentHalo, false)
                p:setVisible(intentMark, false)
                p:setVisible(intentValue, false)
                p:setText(intentValue, "")
                if rm:getSlot(secSlotId) then
                    p:setVisible(rm:get(secSlotId), false)
                    rm:retire(secSlotId)
                end
                self.motion:clearIntent(uid)
                self._intentState[uid] = nil
            end
            self:_bindInspection(p:child(slotCtrl, "hit"), function(hover) self:_inspectEnemy(uid, hover) end)

            local enemyPowersHost = p:child(slotCtrl, "powerContainer") or slotCtrl
            self:_reconcilePowerChips(enemyPowersHost, "enemy_" .. tostring(uid), enemy.statuses, uid)
        else
            self.motion:clearIntent(enemy.uid)
            self._intentState[enemy.uid] = nil
            local secSlotId = "MonsterIntentSec_" .. tostring(enemy.uid)
            if rm:getSlot(secSlotId) then
                p:setVisible(rm:get(secSlotId), false)
                rm:retire(secSlotId)
            end
            self:_reconcilePowerChips(enemyLayer, "enemy_" .. tostring(enemy.uid), {})
            self:_syncBlockBadge(blockSlotId, nil, 0, 0, 0, "battle_enemies")
            local slot = rm:get(slotId)
            if seats[enemy.uid] and slot and enemy.hp == 0 and vm.qualityTier ~= "C" then
                self.motion:pose(enemy.uid, "death", enemy.departure == "dissolve" and 0.96 or 0.74, 0.15)
                if self.motion.poses[enemy.uid] then
                    keep[slotId], keep[artSlotId] = true, true
                    for _, name in ipairs({"intentHalo", "intentMark", "intentValue", "intentHit", "name", "hpText", "hpFill",
                        "hpGhost", "hpTrack", "hit"}) do
                        p:setVisible(p:child(slot, name), false)
                    end
                    p:setInteractable(p:child(slot, "intentHit"), false)
                end
            end
        end
    end

    for slotId in pairs(self._enemySlotIds) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._enemySlotIds[slotId] = nil
        end
    end
end

function ViewBattle:_projectPotions(page, vm)
    local p = self.projector
    for i = 1, 3 do
        local potion = vm.potions[i]
        local slotCtrl = p:child(page, "topBar/potionSlot" .. tostring(i))
        if slotCtrl and potion then
            local icon = p:child(slotCtrl, "icon")
            local hit = p:child(slotCtrl, "hit")
            if icon then
                local sprite = ICONS.potion[potion.id] or ICONS.potion.skill_potion
                p:setImage(icon, type(sprite) == "table" and sprite.id or sprite)
                p:setImageColor(icon, potion.empty and COLOR_EMPTY_POTION or COLOR_WHITE)
            end
            p:setVisible(slotCtrl, not potion.locked)
            if hit then
                p:setInteractable(hit, not potion.empty)
            end
        end
    end
end

function ViewBattle:_projectOrbs(page, vm)
-- @FEATURE_START:ineffaCharacter
    local rm = self.resourceMgr
    local p = self.projector
    local orbArcHost = p:child(page, "heroAnchor/orbArcHost")
    if not orbArcHost then
        return
    end
    p:setVisible(orbArcHost, vm.orbs.enabled)
    if not vm.orbs.enabled then
        return
    end
    local keep = {}
    local function part(id, template)
        keep[id], self._orbSlotIds[id] = true, true
        return rm:get(id) or rm:mount({
            id = id, scope = "battle", pageId = "PageBattle", group = "battle_orbs",
            confirmDestroy = true, templateId = template, parent = orbArcHost,
        })
    end
    for i, orb in ipairs(vm.orbs.slots) do
        local id = "BattleOrb_" .. i
        local icon = part(id, "BattleStatusChip")
        local row = math.floor((i - 1) / 5)
        local column = (i - 1) % 5
        local slotsInRow = math.min(5, vm.orbs.maxSlots - row * 5)
        local x, y = (column - (slotsInRow - 1) / 2) * 34, row * 35
        p:setPos(icon, x, y)
        if orb.empty then
            p:setImage(icon, 100006)
            p:setImageColor(icon, COLOR_ORB_EMPTY)
        else
            p:setImage(icon, ICONS.orb[orb.kind] or 102003)
            p:setImageColor(icon, ORB_TONES[orb.kind] or COLOR_WHITE)
            local label = part(id .. "_stack", "BattleStatusStack")
            p:setPos(label, x - 1, y - 8)
            p:setText(label, formatWhole(orb.passive))
        end
    end
    for slotId in pairs(self._orbSlotIds) do
        if not keep[slotId] then
            rm:retire(slotId)
            self._orbSlotIds[slotId] = nil
        end
    end
-- @FEATURE_END:ineffaCharacter
end

function ViewBattle:spawnVfxCues(cues, audio)
    local page = self.resourceMgr:get("PageBattle")
    if not page or not cues then return 0 end
    local layer = self.projector:child(page, "vfxLayer") or page
    local readouts = self.projector:child(page, "readoutLayer")
    local heard, leads = {}, {}
    local crowded = self.input.vm and #self.input.vm.enemies >= 3 and #self._handSlots >= 7
    Material.link(cues, self.motion.actors, self.resourceMgr, self.projector, page)
    for _, cue in ipairs(cues) do
        -- One synchronized sweep can hit several actors at once. Share its sound at contact.
        local key = table.concat({tostring(cue.sourceId), cue.kind, tostring(cue.sound), tostring(cue.beat),
            tostring(cue.cardUid), tostring(cue.trigger), tostring(cue.orbGroup)}, ":")
        local wave = table.concat({ tostring(cue.sourceId), cue.kind, tostring(cue.cardUid),
            tostring(cue.trigger), tostring(cue.beat) }, ":")
        local grouped = cue.sound and cue.kind ~= "guard" and cue.kind ~= "bite" and not cue.orbMode
        local otherTarget = grouped and leads[wave] and leads[wave] ~= cue.targetId
        local deathKey = wave .. ":death"
        local deathAudio
        if not heard[deathKey] and cue.contactBeats then
            for _, receipt in ipairs(cue.contactBeats) do
                if receipt.enemyDied then
                    deathAudio = audio
                    heard[deathKey] = true
                    break
                end
            end
        end
        local registered = self.motion:add(cue, layer, not heard[key] and audio or nil, readouts, otherTarget, crowded, deathAudio)
        local hold = self.heroHealthHold
        if hold and hold.hits[cue.id] and registered ~= cue then
            if registered then
                hold.hits[registered.id] = (hold.hits[registered.id] or 0) + hold.hits[cue.id]
                hold.hits[cue.id] = nil
            else
                self.motion.finishHeroHealth()
            end
        end
        if grouped and not leads[wave] then leads[wave] = cue.targetId end
        heard[key] = true
    end
    return #cues
end

function ViewBattle:render(vm, dirtyMask)
    if not vm.active then
        return
    end
    local page = self.resourceMgr:get("PageBattle")
    if not page then
        return
    end
    local wetEncounter = false
    if vm.act == 1 then
        for _, enemy in ipairs(vm.enemies) do
            local id = enemy.id
            if id == "jaw_worm" or id == "fungi_beast" or id:find("slime", 1, true) or id:find("louse", 1, true) then
                wetEncounter = true
                break
            end
        end
    end
    self._activeCharId = vm.characterId or (vm.hero and vm.hero.id) or self._activeCharId or "geo_traveler"
    self.motion:setRain(page, wetEncounter and vm.controls.canEndTurn and vm.qualityTier ~= "C", vm.qualityTier)
    self.input.vm, self.input.open = vm, vm.controls.canEndTurn or vm.controls.chooseDrawReturn
    local mask = dirtyMask or DIRTY.ALL
    if bitHas(mask, DIRTY.HUD) then
        self:_projectHud(page, vm)
    end
    if bitHas(mask, DIRTY.HAND) then
        self:_projectHand(page, vm)
    end
    if bitHas(mask, DIRTY.ENEMIES) then
        self:_projectEnemies(page, vm)
    end
    if bitHas(mask, DIRTY.POTIONS) then
        self:_projectPotions(page, vm)
    end
    if bitHas(mask, DIRTY.ORBS) then
        self:_projectOrbs(page, vm)
    end
    self:_projectDetail()
end

return ViewBattle
