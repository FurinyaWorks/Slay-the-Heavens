-- Pure read-only ViewModel for Title, Character Select, Pause/Exit/Deck overlays, and Settlement.
-- Uses REAL compiled content/data_art.lua primitive counts.
-- Never mutates session or domain state. Zero lazy require() calls.

local Session = require("app.session")

local DataArt = require("content.data_art")
local Run = require("domain.run")
local Relics = require("content.data_relics")

local VmMenu = {}

local function titleBgCount()
    return (DataArt and DataArt.titleArt and DataArt.titleArt.background and DataArt.titleArt.background.count) or 1039
end

local function titleLogoCount()
    return (DataArt and DataArt.titleArt and DataArt.titleArt.logo and DataArt.titleArt.logo.count) or 657
end

local function buildCharacterEntries(session)
    local entries = {}
    -- Geo Traveler is always available.
    local geo = Session.CHARACTERS.geo_traveler
    entries[#entries + 1] = {
        id = geo.id,
        domainId = geo.domainId,
        name = geo.name,
        title = geo.title,
        maxHp = geo.maxHp,
        orbSlots = geo.orbSlots,
        selected = session.selectedCharacter == geo.id,
        selectionPortrait = geo.selectionPortrait,
        slotPortrait = geo.slotPortrait,
        battlePortrait = geo.battlePortrait,
        selectionPrimitives = geo.selectionPrimitives,
        slotPrimitives = geo.slotPrimitives,
        battlePrimitives = geo.battlePrimitives,
    }

-- @FEATURE_START:ineffaCharacter
    if session.flags.ineffaCharacter == true then
        local ineffa = Session.CHARACTERS.ineffa
        entries[#entries + 1] = {
            id = ineffa.id,
            domainId = ineffa.domainId,
            name = ineffa.name,
            title = ineffa.title,
            maxHp = ineffa.maxHp,
            orbSlots = ineffa.orbSlots,
            selected = session.selectedCharacter == ineffa.id,
            selectionPortrait = ineffa.selectionPortrait,
            slotPortrait = ineffa.slotPortrait,
            battlePortrait = ineffa.battlePortrait,
            selectionPrimitives = ineffa.selectionPrimitives,
            slotPrimitives = ineffa.slotPrimitives,
            battlePrimitives = ineffa.battlePrimitives,
        }
    end
-- @FEATURE_END:ineffaCharacter

    return entries
end

local function selectedEntry(entries, selectedId)
    for i = 1, #entries do
        if entries[i].id == selectedId then
            return entries[i]
        end
    end
    return entries[1]
end

function VmMenu.build(session)
    assert(type(session) == "table", "VmMenu.build requires session")
    local characters = buildCharacterEntries(session)
    local activeChar = selectedEntry(characters, session.selectedCharacter)
    local profile = Run.CHARACTERS[activeChar.domainId]
    local relic = Relics.byId[profile.startingRelics[1]]
    local hasActiveRun = session.run ~= nil
    local settleState = session.settlementState
    local bgCount = titleBgCount()
    local logoCount = titleLogoCount()

    return {
        version = session.version,
        screen = session.screen,
        qualityTier = session.qualityTier,
        ascension = session.ascension,
        seed = session.seed,
        hasActiveRun = hasActiveRun,
        flags = {
            ineffaCharacter = session.flags.ineffaCharacter == true,
            saveEnabled = session.flags.saveEnabled == true,
        },

        title = {
            visible = session.screen == "menu",
            canStart = not (settleState == "saving" or settleState == "settling"),
            canContinue = hasActiveRun and not (settleState == "saving" or settleState == "settling"),
            canOpenCharSelect = not (settleState == "saving" or settleState == "settling"),
            bgArtKey = "title_bg",
            logoArtKey = "title_logo",
            bgPrimitives = bgCount,
            logoPrimitives = logoCount,
            artPrimitiveCount = bgCount + logoCount,
        },

        charSelect = {
            visible = session.screen == "char_select",
            selectedId = activeChar.id,
            selectedName = activeChar.name,
            selectedTitle = activeChar.title,
            selectedMaxHp = activeChar.maxHp,
            startingGold = profile.startingGold,
            relicName = relic.name,
            relicDescription = relic.description,
            selectedPortrait = activeChar.selectionPortrait,
            selectedPrimitives = activeChar.selectionPrimitives,
            lumineSlotArtKey = "lumine_slot",
            ineffaSlotArtKey = session.flags.ineffaCharacter == true and "ineffa_slot" or nil,
            ascension = session.ascension,
            seed = session.seed,
            characters = characters,
        },

        pause = {
            visible = session.pauseOpen == true,
            settingsOpen = session.settingsOpen == true,
            qualityTier = session.qualityTier,
            bgmVolume = (session.audio and session.audio.bgmVolume) or 1.0,
            sfxVolume = (session.audio and session.audio.sfxVolume) or 1.0,
            muted = (session.audio and session.audio.muted) == true,
            canResume = settleState ~= "saving" and settleState ~= "settling",
            canOpenExit = settleState ~= "saving" and settleState ~= "settling",
            canReturnMenu = settleState ~= "saving" and settleState ~= "settling",
        },

        exit = {
            visible = session.exitOpen == true,
            isSaving = settleState == "saving",
            error = session.settlementError,
            canConfirm = settleState ~= "saving" and settleState ~= "settling",
            canCancel = settleState ~= "saving",
        },

        deck = {
            visible = session.screen == "deck",
            cardCount = (session.run and session.run.deck) and #session.run.deck or 0,
            cards = (session.run and session.run.deck) or {},
        },

        settlement = {
            visible = session.screen == "settled" or settleState ~= "idle",
            state = settleState,
            victory = session.settlementVictory,
            error = session.settlementError,
            attempts = session.settlementAttempts,
            canRetry = settleState == "error",
            canCancel = settleState == "error",
            canReturnMenu = settleState == "settled" or settleState == "error",
            score = (session.run and session.run.result and session.run.result.score) or (session.run and session.run.score) or 0,
            floor = session.run and session.run.floor or 0,
            act = session.run and session.run.act or 1,
        },
    }
end

return VmMenu
