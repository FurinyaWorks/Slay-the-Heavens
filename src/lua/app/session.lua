-- Single SSOT session controller for Project Reborn.
-- Unidirectional DAG: app/ depends only on domain/content.
-- Never imports ui/ or platform/. Zero lazy require() calls.

local DataRules = require("content.data_rules")
local DataArt = require("content.data_art")

local Session = {}
Session.__index = Session

Session.SCREENS = {
    menu = true,
    char_select = true,
    map = true,
    battle = true,
    node = true,
    deck = true,
    settled = true,
}

Session.QUALITY_TIERS = {
    A = true,
    B = true,
    C = true,
}

Session.SETTLEMENT_STATES = {
    idle = true,
    saving = true,
    settling = true,
    settled = true,
    error = true,
}

local function artCount(tbl, fallback)
    return (type(tbl) == "table" and type(tbl.count) == "number") and tbl.count or fallback
end

-- Supported characters only: Geo Traveler (default) + flag-gated secondary hero.
Session.CHARACTERS = {
    geo_traveler = {
        id = "geo_traveler",
        domainId = "ironclad",
        name = "荧 · 岩旅行者",
        title = "铁甲战魂体系 · 三幕攀登",
        maxHp = 80,
        orbSlots = 0,
        flag = nil,
        selectionPortrait = "lumine_selection",
        slotPortrait = "lumine_slot",
        battlePortrait = "lumine_battle",
        selectionPrimitives = artCount(DataArt and DataArt.lumine and DataArt.lumine.selection, 1600),
        slotPrimitives = artCount(DataArt and DataArt.lumine and DataArt.lumine.slot, 457),
        battlePrimitives = artCount(DataArt and DataArt.lumine and DataArt.lumine.battle133, 464),
    },
-- @FEATURE_START:ineffaCharacter
    ineffa = {
        id = "ineffa",
        domainId = "defect",
        name = "伊涅芙 · 机偶",
        title = "充能机关体系 · 三幕攀登",
        maxHp = 75,
        orbSlots = 3,
        flag = "ineffaCharacter",
        selectionPortrait = "ineffa_selection",
        slotPortrait = "ineffa_slot",
        battlePortrait = "ineffa_battle",
        selectionPrimitives = artCount(DataArt and DataArt.ineffa and DataArt.ineffa.selection, 1121),
        slotPrimitives = artCount(DataArt and DataArt.ineffa and DataArt.ineffa.slot, 84),
        battlePrimitives = artCount(DataArt and DataArt.ineffa and DataArt.ineffa.battle133, 499),
    },
-- @FEATURE_END:ineffaCharacter
}

function Session.toDomainCharacter(characterId)
-- @FEATURE_START:ineffaCharacter
    if characterId == "ineffa" or characterId == "defect" then
        return "defect"
    end
-- @FEATURE_END:ineffaCharacter
    return "ironclad"
end

function Session.fromDomainCharacter(domainCharId)
-- @FEATURE_START:ineffaCharacter
    if domainCharId == "defect" or domainCharId == "ineffa" then
        return "ineffa"
    end
-- @FEATURE_END:ineffaCharacter
    return "geo_traveler"
end

-- Dirty section bitmask (powers of 2; universal Lua 5.1/5.3 arithmetic helpers).
local DIRTY = {
    NONE = 0,
    HUD = 1,
    HAND = 2,
    ENEMIES = 4,
    POTIONS = 8,
    ORBS = 16,
    MENU = 32,
    OVERLAY = 64,
    MAP = 128,
    NODE = 256,
    DECK = 512,
    RELICS = 1024,
    SETTINGS = 2048,
    ACHIEVEMENTS = 4096,
    ALL = 8191,
}
Session.DIRTY = DIRTY

local function bitHas(mask, flag)
    if flag == 0 then
        return mask == 0
    end
    return math.floor(mask / flag) % 2 == 1
end

local function bitOr(a, b)
    local result = 0
    local bit = 1
    local x, y = a or 0, b or 0
    while x > 0 or y > 0 do
        local rx = x % 2
        local ry = y % 2
        if rx == 1 or ry == 1 then
            result = result + bit
        end
        x = math.floor(x / 2)
        y = math.floor(y / 2)
        bit = bit * 2
    end
    return result
end

local function bitAnd(a, b)
    local result = 0
    local bit = 1
    local x, y = a or 0, b or 0
    while x > 0 and y > 0 do
        if (x % 2 == 1) and (y % 2 == 1) then
            result = result + bit
        end
        x = math.floor(x / 2)
        y = math.floor(y / 2)
        bit = bit * 2
    end
    return result
end

Session.bitHas = bitHas
Session.bitOr = bitOr
Session.bitAnd = bitAnd

local function validateAscension(value)
    return type(value) == "number" and value == math.floor(value) and value >= 0 and value <= 14
end

local function normalizeSeed(value)
    if type(value) == "number" and value == value and math.abs(value) < math.huge then
        return tostring(math.floor(value))
    end
    if type(value) == "string" and #value > 0 then
        return value
    end
    return nil
end

function Session.new(opts)
    opts = opts or {}
    local rawFlags = opts.flags or {}
    local compiledFeatures = (DataRules and DataRules.features) or {}
    local compiledIneffa = compiledFeatures.ineffaCharacter == true
    local compiledSave = compiledFeatures.saveEnabled == true
    local ineffaEnabled = false
-- @FEATURE_START:ineffaCharacter
    if rawFlags.ineffaCharacter ~= nil then
        -- Never allow enabling Ineffa when compiled content excluded her assets.
        ineffaEnabled = (rawFlags.ineffaCharacter == true) and (DataArt == nil or DataArt.ineffa ~= nil)
    else
        ineffaEnabled = compiledIneffa and (DataArt == nil or DataArt.ineffa ~= nil)
    end
-- @FEATURE_END:ineffaCharacter
    local saveEnabled
    if rawFlags.saveEnabled ~= nil then
        saveEnabled = rawFlags.saveEnabled == true
    else
        saveEnabled = compiledSave
    end
    local flags = {
        ineffaCharacter = ineffaEnabled,
        saveEnabled = saveEnabled,
    }

    local qualityTier = opts.qualityTier or "A"
    assert(Session.QUALITY_TIERS[qualityTier], "invalid qualityTier: " .. tostring(qualityTier))

    local ascension = opts.ascension ~= nil and opts.ascension or 0
    assert(validateAscension(ascension), "ascension must be integer 0..14")

    local seed = normalizeSeed(opts.seed) or "1"

    local rawChar = opts.characterId or "geo_traveler"
    local selectedCharacter = Session.CHARACTERS[rawChar] and rawChar or Session.fromDomainCharacter(rawChar)
    if not Session.CHARACTERS[selectedCharacter] then
        error("unsupported characterId: " .. tostring(opts.characterId))
    end
-- @FEATURE_START:ineffaCharacter
    if selectedCharacter == "ineffa" and not flags.ineffaCharacter then
        selectedCharacter = "geo_traveler"
    end
-- @FEATURE_END:ineffaCharacter

    local self = setmetatable({
        screen = "menu",
        returnScreen = nil,
        flags = flags,
        qualityTier = qualityTier,
        ascension = ascension,
        seed = seed,
        selectedCharacter = selectedCharacter,
        pauseOpen = false,
        exitOpen = false,
        relicsOpen = false,
        settingsOpen = false,

        -- Audio & UI browsing SSOT
        audio = {
            bgmVolume = 1.0,
            sfxVolume = 1.0,
            muted = false,
        },
        deckBrowser = {
            filter = "all",
            sortMode = "obtain",
            page = 1,
            pageSize = 10,
            upgradePreview = false,
        },
        relicGallery = {
            selectedIndex = 1,
        },
        mapScroll = 0,
        achievements = {
            unlocked = {},
            queue = {},
            activeToast = nil,
            toastRemaining = 0,
        },

        -- Settlement & conditional save state machine
        settlementState = "idle",
        settlementVictory = nil,
        settlementError = nil,
        settlementAttempts = 0,
        settlementKey = nil,
        settledKeys = {},
        maxSettleRetries = opts.maxSettleRetries ~= nil and opts.maxSettleRetries or 2,
        saveTimeoutSeconds = opts.saveTimeoutSeconds or 5.0,
        savePending = nil,

        -- Injected domain/content/platform hooks (strict unidirectional DAG)
        domain = opts.domain or nil,
        content = opts.content or nil,
        settleFn = opts.settleFn or nil,
        saveAdapter = opts.saveAdapter or nil,
        audioFn = opts.audioFn or nil,

        -- Active domain state references (owned by domain, held here as SSOT)
        run = nil,
        battle = nil,
        node = nil,
        vfxQueue = {},
        nextVfxSeq = 1,
        runSerial = 0,

        -- Monotonic version + dirty section bitmask
        version = 1,
        dirtyMask = DIRTY.MENU,
    }, Session)

    return self
end

function Session:isCharacterAvailable(characterId)
    local spec = Session.CHARACTERS[characterId]
    if not spec then
        return false, "unsupported_character"
    end
    if spec.flag and self.flags[spec.flag] ~= true then
        return false, "character_flag_disabled"
    end
    return true, nil
end

function Session:markDirty(bits)
    if not bits or bits == 0 then
        return false
    end
    self.dirtyMask = bitOr(self.dirtyMask, bits)
    self.version = self.version + 1
    return true
end

function Session:peekDirty()
    return self.version, self.dirtyMask
end

function Session:consumeDirty()
    local v = self.version
    local mask = self.dirtyMask
    self.dirtyMask = DIRTY.NONE
    return v, mask
end

function Session:restoreDirty(mask)
    if mask == nil or mask == DIRTY.NONE then
        self.dirtyMask = DIRTY.NONE
        return self.dirtyMask
    end
    self.dirtyMask = bitOr(self.dirtyMask, mask)
    return self.dirtyMask
end

function Session:setQualityTierRaw(tier)
    if not Session.QUALITY_TIERS[tier] then
        return false, "invalid_quality_tier"
    end
    self.qualityTier = tier
    return true, nil
end

function Session:setScreen(nextScreen, dirtyBits)
    assert(Session.SCREENS[nextScreen], "invalid screen: " .. tostring(nextScreen))
    if self.screen == nextScreen then
        return false
    end
    local prevScreen = self.screen
    self.screen = nextScreen
    local defaultBits = DIRTY.MENU
    if nextScreen == "battle" then
        defaultBits = bitOr(DIRTY.HUD, bitOr(DIRTY.HAND, bitOr(DIRTY.ENEMIES, bitOr(DIRTY.POTIONS, DIRTY.ORBS))))
    elseif nextScreen == "map" then
        defaultBits = bitOr(DIRTY.MAP, bitOr(DIRTY.HUD, DIRTY.POTIONS))
    elseif nextScreen == "node" then
        defaultBits = bitOr(DIRTY.NODE, bitOr(DIRTY.HUD, DIRTY.POTIONS))
    elseif nextScreen == "deck" then
        defaultBits = bitOr(DIRTY.OVERLAY, DIRTY.DECK)
    elseif nextScreen == "settled" then
        defaultBits = bitOr(DIRTY.MENU, DIRTY.OVERLAY)
    end
    local bits = dirtyBits or defaultBits
    if prevScreen == "deck" then
        bits = bitOr(bits, bitOr(DIRTY.OVERLAY, DIRTY.DECK))
    end
    self:markDirty(bits)
    return true
end

function Session:setQualityTier(tier)
    if not Session.QUALITY_TIERS[tier] then
        return false, "invalid_quality_tier"
    end
    if self.qualityTier == tier then
        return true, "unchanged"
    end
    self.qualityTier = tier
    local bits = bitOr(DIRTY.OVERLAY, DIRTY.SETTINGS)
    if self.screen == "battle" then
        bits = bitOr(bits, DIRTY.HAND)
    else
        bits = bitOr(bits, DIRTY.MENU)
    end
    self:markDirty(bits)
    return true, nil
end

function Session:setAscension(level)
    if not validateAscension(level) then
        return false, "invalid_ascension"
    end
    if self.ascension == level then
        return true, "unchanged"
    end
    self.ascension = level
    self:markDirty(DIRTY.MENU)
    return true, nil
end

function Session:setSeed(seed)
    local normalized = normalizeSeed(seed)
    if not normalized then
        return false, "invalid_seed"
    end
    if self.seed == normalized then
        return true, "unchanged"
    end
    self.seed = normalized
    self:markDirty(DIRTY.MENU)
    return true, nil
end

function Session:setSelectedCharacter(characterId)
    local ok, err = self:isCharacterAvailable(characterId)
    if not ok then
        return false, err
    end
    if self.selectedCharacter == characterId then
        return true, "unchanged"
    end
    self.selectedCharacter = characterId
    self:markDirty(DIRTY.MENU)
    return true, nil
end

function Session:hasModalOverlay()
    return self.pauseOpen or self.exitOpen or self.relicsOpen or self.settingsOpen
end

function Session:setPauseOpen(open)
    local nextVal = open == true
    if self.pauseOpen == nextVal then
        return false
    end
    self.pauseOpen = nextVal
    if not nextVal then
        self.exitOpen = false
        self.settingsOpen = false
    end
    self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.SETTINGS))
    return true
end

function Session:setExitOpen(open)
    local nextVal = open == true
    if self.exitOpen == nextVal then
        return false
    end
    self.exitOpen = nextVal
    self:markDirty(DIRTY.OVERLAY)
    return true
end

function Session:setRelicsOpen(open)
    local nextVal = open == true
    if self.relicsOpen == nextVal then
        return false
    end
    self.relicsOpen = nextVal
    if nextVal then
        self.relicGallery.selectedIndex = math.max(1, self.relicGallery.selectedIndex or 1)
    end
    self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.RELICS))
    return true
end

function Session:selectRelic(index)
    if type(index) ~= "number" or index < 1 or index ~= math.floor(index) then
        return false, "invalid_relic_index"
    end
    if self.relicGallery.selectedIndex == index then
        return true, "unchanged"
    end
    self.relicGallery.selectedIndex = index
    self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.RELICS))
    return true, nil
end

function Session:setSettingsOpen(open)
    local nextVal = open == true
    local changed = (self.settingsOpen ~= nextVal)
    self.settingsOpen = nextVal
    if nextVal and not self.pauseOpen then
        self.pauseOpen = true
        changed = true
    end
    if not changed then
        return false
    end
    self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.SETTINGS))
    return true
end

function Session:setAudioVolume(kind, val)
    if kind == "muted" then
        local nextMuted = val == true
        if self.audio.muted == nextMuted then
            return true, "unchanged"
        end
        self.audio.muted = nextMuted
        self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.SETTINGS))
        return true, nil
    end
    if kind ~= "bgm" and kind ~= "sfx" then
        return false, "invalid_audio_kind"
    end
    if type(val) ~= "number" or val ~= val or math.abs(val) == math.huge then
        return false, "invalid_audio_value"
    end
    local normalized = val
    if normalized > 1 and normalized <= 100 then
        normalized = normalized / 100
    end
    if normalized < 0 then normalized = 0 end
    if normalized > 1 then normalized = 1 end
    normalized = math.floor(normalized * 100 + 0.5) / 100
    local field = kind == "bgm" and "bgmVolume" or "sfxVolume"
    if self.audio[field] == normalized then
        return true, "unchanged"
    end
    self.audio[field] = normalized
    self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.SETTINGS))
    return true, nil
end

Session.DECK_FILTERS = {
    all = true,
    attack = true,
    skill = true,
    power = true,
    status = true,
    curse = true,
    upgraded = true,
}

Session.DECK_SORT_MODES = {
    obtain = true,
    type = true,
    cost = true,
    name = true,
}

function Session:setDeckBrowser(opts)
    if type(opts) ~= "table" then
        return false, "invalid_payload"
    end
    local db = self.deckBrowser
    local changed = false
    if opts.filter ~= nil then
        if not Session.DECK_FILTERS[opts.filter] then
            return false, "invalid_deck_filter"
        end
        if db.filter ~= opts.filter then
            db.filter = opts.filter
            db.page = 1
            changed = true
        end
    end
    if opts.sortMode ~= nil then
        if not Session.DECK_SORT_MODES[opts.sortMode] then
            return false, "invalid_deck_sort"
        end
        if db.sortMode ~= opts.sortMode then
            db.sortMode = opts.sortMode
            db.page = 1
            changed = true
        end
    end
    if opts.upgradePreview ~= nil then
        local up = opts.upgradePreview == true
        if db.upgradePreview ~= up then
            db.upgradePreview = up
            changed = true
        end
    end
    if opts.page ~= nil then
        if type(opts.page) ~= "number" or opts.page < 1 or opts.page ~= math.floor(opts.page) then
            return false, "invalid_deck_page"
        end
        if db.page ~= opts.page then
            db.page = opts.page
            changed = true
        end
    end
    if changed then
        self:markDirty(bitOr(DIRTY.OVERLAY, DIRTY.DECK))
    end
    return true, changed and nil or "unchanged"
end

function Session:setMapScroll(value, isAbsolute)
    if type(value) ~= "number" or value ~= value then
        return false, "invalid_scroll"
    end
    local nextScroll = isAbsolute and value or ((self.mapScroll or 0) + value)
    if nextScroll < 0 then nextScroll = 0 end
    if nextScroll > 840 then nextScroll = 840 end
    if self.mapScroll == nextScroll then
        return true, "unchanged"
    end
    self.mapScroll = nextScroll
    self:markDirty(DIRTY.MAP)
    return true, nil
end

function Session:pushAchievement(ach)
    if type(ach) ~= "table" or type(ach.id) ~= "string" then
        return false
    end
    if self.achievements.unlocked[ach.id] then
        return false
    end
    self.achievements.unlocked[ach.id] = true
    local entry = {
        id = ach.id,
        name = ach.name or ach.id,
        description = ach.description or "",
    }
    if not self.achievements.activeToast then
        self.achievements.activeToast = entry
        self.achievements.toastRemaining = 3.0
    else
        self.achievements.queue[#self.achievements.queue + 1] = entry
    end
    self:markDirty(bitOr(DIRTY.ACHIEVEMENTS, DIRTY.HUD))
    return true
end

function Session:hasActiveAchievementToast()
    return self.achievements.activeToast ~= nil or #self.achievements.queue > 0
end

function Session:tickAchievements(dt)
    if not self.achievements.activeToast then
        if #self.achievements.queue > 0 then
            self.achievements.activeToast = table.remove(self.achievements.queue, 1)
            self.achievements.toastRemaining = 3.0
            self:markDirty(bitOr(DIRTY.ACHIEVEMENTS, DIRTY.HUD))
            return true
        end
        return false
    end
    local step = type(dt) == "number" and dt > 0 and dt or 0
    if step == 0 then
        return false
    end
    self.achievements.toastRemaining = self.achievements.toastRemaining - step
    if self.achievements.toastRemaining <= 0 then
        if #self.achievements.queue > 0 then
            self.achievements.activeToast = table.remove(self.achievements.queue, 1)
            self.achievements.toastRemaining = 3.0
        else
            self.achievements.activeToast = nil
            self.achievements.toastRemaining = 0
        end
        self:markDirty(bitOr(DIRTY.ACHIEVEMENTS, DIRTY.HUD))
        return true
    end
    return false
end

function Session:pushVfxCue(kind, targetId, amount, duration)
    local id = "vfx_" .. tostring(self.nextVfxSeq)
    self.nextVfxSeq = self.nextVfxSeq + 1
    local cue = {
        id = id,
        kind = kind or "hit",
        targetId = targetId,
        amount = amount or 0,
        duration = duration or 0.35,
    }
    self.vfxQueue[#self.vfxQueue + 1] = cue
    self:markDirty(DIRTY.HUD)
    return cue
end

function Session:drainVfxCues()
    if #self.vfxQueue == 0 then
        return nil
    end
    local drained = self.vfxQueue
    self.vfxQueue = {}
    return drained
end

function Session:buildPersistenceSnapshot(reason, victory)
    return {
        version = 1,
        reason = reason,
        victory = victory,
        runSerial = self.runSerial,
        characterId = self.selectedCharacter,
        ascension = self.ascension,
        seed = self.seed,
        floor = self.run and self.run.floor or 0,
        act = self.run and self.run.act or 1,
        hp = self.run and self.run.hp or 0,
        maxHp = self.run and self.run.maxHp or 0,
        gold = self.run and self.run.gold or 0,
    }
end

function Session:_settlementIdempotencyKey(victory)
    return tostring(self.runSerial) .. ":" .. (victory and "win" or "lose")
end

-- Executes platform settle -> ServerSignal("ABYSS_WIN"|"ABYSS_LOSE")
-- with idempotency guard and bounded retry on pcall failure.
function Session:_dispatchSettle(victory)
    local isVictory = victory == true
    local key = self:_settlementIdempotencyKey(isVictory)
    if self.settledKeys[key] then
        self.settlementState = "settled"
        self.settlementVictory = isVictory
        self.settlementError = nil
        self.screen = "settled"
        self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
        return true, "already_settled"
    end

    self.settlementState = "settling"
    self.settlementVictory = isVictory
    self.settlementError = nil
    self.settlementKey = key
    self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))

    if type(self.settleFn) ~= "function" then
        self.settlementState = "error"
        self.settlementError = "missing_settle_adapter"
        self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
        return false, self.settlementError
    end

    local maxAttempts = 1 + math.max(0, self.maxSettleRetries)
    local lastErr = "settle_failed"
    for _ = 1, maxAttempts do
        self.settlementAttempts = self.settlementAttempts + 1
        local ok, result = pcall(self.settleFn, isVictory)
        if ok and result ~= false then
            self.settledKeys[key] = true
            self.settlementState = "settled"
            self.settlementError = nil
            self.pauseOpen = false
            self.exitOpen = false
            self.screen = "settled"
            self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
            return true, nil
        end
        lastErr = ok and "settle_rejected" or tostring(result)
    end

    -- Explicit error recovery state: never fake success, never hang.
    self.settlementState = "error"
    self.settlementError = lastErr
    self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
    return false, lastErr
end

-- Conditional Save & Settle Stage Contract:
-- - When saveEnabled == true and persistence required: enter "saving", await onSaveAck(ok, err).
--   On failure/timeout, enter explicit "error" state (retryable/cancelable).
-- - When saveEnabled == false (default) or no write needed: bypass save immediately -> settle.
function Session:requestSettle(victory, opts)
    opts = opts or {}
    local isVictory = victory == true
    local key = self:_settlementIdempotencyKey(isVictory)

    if self.settledKeys[key] or (self.settlementState == "settled" and self.settlementKey == key) then
        return true, "already_settled"
    end
    if self.settlementState == "saving" or self.settlementState == "settling" then
        return false, "settlement_in_progress"
    end

    local requireSave = opts.requireSave ~= false
    local needsSave = (self.flags.saveEnabled == true) and requireSave
    if needsSave then
        if type(self.saveAdapter) ~= "table" or type(self.saveAdapter.save) ~= "function" then
            self.settlementState = "error"
            self.settlementVictory = isVictory
            self.settlementError = "missing_save_adapter"
            self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
            return false, self.settlementError
        end

        self.settlementState = "saving"
        self.settlementVictory = isVictory
        self.settlementError = nil
        self.savePending = {
            reason = "settle",
            victory = isVictory,
            elapsed = 0,
            timeout = opts.timeout or self.saveTimeoutSeconds,
        }
        self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))

        local snapshot = self:buildPersistenceSnapshot("settle", isVictory)
        local ok, err = pcall(self.saveAdapter.save, self.saveAdapter, snapshot, function(ackOk, ackErr)
            self:onSaveAck(ackOk, ackErr)
        end)
        if not ok then
            self.savePending = nil
            self.settlementState = "error"
            self.settlementError = tostring(err)
            self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
            return false, self.settlementError
        end
        if self.settlementState == "error" then
            return false, self.settlementError
        end
        if self.settlementState == "settled" then
            return true, "settled"
        end
        if self.settlementState == "saving" then
            return true, "saving"
        end
        return true, self.settlementState
    end

    return self:_dispatchSettle(isVictory)
end

-- Conditional save for exit-to-menu when a run is active.
function Session:requestExitPersistence()
    if self.settlementState == "saving" or self.settlementState == "settling" then
        return false, "operation_in_progress"
    end

    local needsSave = (self.flags.saveEnabled == true) and (self.run ~= nil)
    if needsSave then
        if type(self.saveAdapter) ~= "table" or type(self.saveAdapter.save) ~= "function" then
            self.settlementState = "error"
            self.settlementError = "missing_save_adapter"
            self:markDirty(DIRTY.OVERLAY)
            return false, self.settlementError
        end

        self.settlementState = "saving"
        self.settlementError = nil
        self.savePending = {
            reason = "exit",
            victory = nil,
            elapsed = 0,
            timeout = self.saveTimeoutSeconds,
        }
        self:markDirty(DIRTY.OVERLAY)

        local snapshot = self:buildPersistenceSnapshot("exit", nil)
        local ok, err = pcall(self.saveAdapter.save, self.saveAdapter, snapshot, function(ackOk, ackErr)
            self:onSaveAck(ackOk, ackErr)
        end)
        if not ok then
            self.savePending = nil
            self.settlementState = "error"
            self.settlementError = tostring(err)
            self:markDirty(DIRTY.OVERLAY)
            return false, self.settlementError
        end
        if self.settlementState == "error" then
            return false, self.settlementError
        end
        if self.settlementState == "settled" then
            return true, "settled"
        end
        if self.settlementState == "saving" then
            return true, "saving"
        end
        return true, nil
    end

    self:_completeExitToMenu()
    return true, nil
end

function Session:_completeExitToMenu()
    self.pauseOpen = false
    self.exitOpen = false
    self.relicsOpen = false
    self.settingsOpen = false
    self.battle = nil
    self.node = nil
    self.run = nil
    self.vfxQueue = {}
    self.savePending = nil
    self.settlementState = "idle"
    self.settlementError = nil
    self.settlementVictory = nil
    self.returnScreen = nil
    self.mapScroll = 0
    self.deckBrowser.filter = "all"
    self.deckBrowser.sortMode = "obtain"
    self.deckBrowser.page = 1
    self.deckBrowser.upgradePreview = false
    self.relicGallery.selectedIndex = 1
    self.screen = "menu"
    self:markDirty(bitOr(DIRTY.MENU, bitOr(DIRTY.OVERLAY, bitOr(DIRTY.RELICS, DIRTY.SETTINGS))))
end

-- Explicit persistence ack callback (sync or async).
function Session:onSaveAck(ok, err)
    if self.settlementState ~= "saving" or not self.savePending then
        return false, "no_pending_save"
    end
    local pending = self.savePending
    self.savePending = nil

    if ok == true then
        if pending.reason == "settle" then
            return self:_dispatchSettle(pending.victory)
        end
        self:_completeExitToMenu()
        return true, nil
    end

    self.settlementState = "error"
    self.settlementError = tostring(err or "save_failed")
    self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
    return false, self.settlementError
end

-- Timeout guard so saving NEVER hangs indefinitely.
function Session:tickSaveTimeout(dt)
    if self.settlementState ~= "saving" or not self.savePending then
        return false
    end
    local step = type(dt) == "number" and dt > 0 and dt or 0
    if step == 0 then
        return false
    end
    self.savePending.elapsed = self.savePending.elapsed + step
    if self.savePending.elapsed >= self.savePending.timeout then
        self.savePending = nil
        self.settlementState = "error"
        self.settlementError = "save_timeout"
        self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
        return true
    end
    return false
end

function Session:retrySettlement()
    if self.settlementState ~= "error" then
        return false, "not_in_error_state"
    end
    if self.settlementVictory ~= nil then
        local victory = self.settlementVictory
        self.settlementState = "idle"
        self.settlementError = nil
        return self:requestSettle(victory)
    end
    self.settlementState = "idle"
    self.settlementError = nil
    return self:requestExitPersistence()
end

function Session:cancelSettlement()
    if self.settlementState ~= "error" then
        return false, "not_in_error_state"
    end
    self.settlementState = "idle"
    self.settlementError = nil
    self.savePending = nil
    self.exitOpen = false
    self:markDirty(bitOr(DIRTY.MENU, DIRTY.OVERLAY))
    return true, nil
end

return Session
