-- Top-level UI Controller for Project Reborn.
-- Coordinates Session, Commands, Projector, ResourceMgr, ViewMenu, ViewBattle, and update(dt).
-- Guarantees:
--   - 0 native calls / 0 property writes on idle frames (when session.version unchanged & no active VFX/retries).
--   - Single-Active-Page transitions through ResourceMgr.
--   - UI NEVER mutates domain state directly; only dispatches commands & projects ViewModels.
-- Zero lazy require() calls.

local Session = require("app.session")
local Commands = require("app.commands")
local VmMenu = require("app.vm_menu")
local VmBattle = require("app.vm_battle")
local VmMap = require("app.vm_map")
local VmNode = require("app.vm_node")
local Projector = require("ui.projector")
local ResourceMgr = require("ui.resource_mgr")
local ViewMenu = require("ui.view_menu")
local ViewBattle = require("ui.view_battle")
local ViewMap = require("ui.view_map")
local ViewNode = require("ui.view_node")

local DataRules = require("content.data_rules")

local DIRTY = Session.DIRTY

local Controller = {}
Controller.__index = Controller

local SCREEN_TO_PAGE = {
    menu = "PageMenu",
    char_select = "PageCharSelect",
    map = "PageMap",
    battle = "PageBattle",
    node = "PageNode",
    settled = "PageSettled",
}

local DEFAULT_BGM = {
    map = { id = 10040, loop = true, volume = 45 },
    battle = { id = 10044, loop = true, volume = 45 },
    elite = { id = 10071, loop = true, volume = 45 },
    boss = { id = 10140, loop = true, volume = 45 },
    victory = { id = 10152, loop = false, volume = 40 },
    defeat = { id = 10179, loop = false, volume = 40 },
}

function Controller.new(opts)
    assert(type(opts) == "table", "Controller.new requires opts table")
    assert(opts.stageRoot ~= nil, "Controller.new requires stageRoot")
    assert(type(opts.nativeApi) == "table", "Controller.new requires nativeApi")

    local session = opts.session or Session.new(opts.sessionOpts)
    local projector = opts.projector or Projector.new(opts.nativeApi)
    local resourceMgr = opts.resourceMgr or ResourceMgr.new(opts.nativeApi, projector)

    local self = setmetatable({
        session = session,
        stageRoot = opts.stageRoot,
        cover = opts.cover,
        nativeApi = opts.nativeApi,
        projector = projector,
        resourceMgr = resourceMgr,
        viewMenu = nil,
        viewBattle = nil,
        viewMap = nil,
        viewNode = nil,
        lastRenderedVersion = 0,
        lastRenderedScreen = nil,
        _activeBgmTrackId = nil,
        _activeBgmVolume = nil,
        destroyed = false,
    }, Controller)

    local function dispatchFn(cmd, payload)
        if self.coverPhase then return false, "page_in_transition" end
        return self:dispatch(cmd, payload, true)
    end

    self.viewMenu = ViewMenu.new(self.stageRoot, self.projector, self.resourceMgr, dispatchFn)
    self.viewBattle = ViewBattle.new(self.stageRoot, self.projector, self.resourceMgr, dispatchFn)
    self.viewMap = ViewMap.new(self.stageRoot, self.projector, self.resourceMgr, dispatchFn)
    self.viewNode = ViewNode.new(self.stageRoot, self.projector, self.resourceMgr, dispatchFn)

    if self.cover then
        self.retryHit = projector:child(self.cover, "blocker")
        self.retryClick = function()
            if self.coverPhase == "failed" and not self.destroyed then
                self.projector:setVisible(self.projector:child(self.cover, "retry"), false)
                self.coverPhase = "waiting"
                self.session:restoreDirty(DIRTY.ALL)
            end
        end
        self.nativeApi.addCursorListener(self.retryHit, "click", self.retryClick)
        self:_beginCover("waiting")
        local ok, err = pcall(self.sync, self)
        if not ok then
            self.lastError = tostring(err)
            self:_beginCover("failed")
        end
    else
        self:sync()
    end
    return self
end

-- Only active transitions touch the static root cover. The session owns the route.
function Controller:_shade(alpha, pulse)
    local p, root = self.projector, self.cover
    p:setImageColor(p:child(root, "veil"), 0.018, 0.014, 0.025, alpha)
    local glow = math.max(0, (alpha - 0.35) / 0.65)
    p:setImageColor(p:child(root, "halo"), 0.47, 0.34, 0.79, glow * (0.36 + 0.18 * pulse))
    p:setImageColor(p:child(root, "crystal"), 0.65, 0.53, 0.91, glow)
    p:setImageColor(p:child(root, "facet"), 0.97, 0.92, 1, glow)
    p:setImageColor(p:child(root, "spark"), 0.84, 0.71, 1, glow * (0.7 + 0.3 * pulse))
end

function Controller:_beginCover(phase)
    if not self.cover then return end
    self.coverPhase, self.coverTime = phase, 0
    self.projector:setVisible(self.projector:child(self.cover, "retry"), phase == "failed")
    self:_shade(phase == "out" and 0 or 1, 0)
    self.projector:setVisible(self.cover, true)
end

function Controller:_endCover()
    if not self.coverPhase then return end
    self.coverPhase = nil
    self.projector:setVisible(self.cover, false)
end

function Controller:_stepCover(dt)
    local phase = self.coverPhase
    if not phase or phase == "failed" or dt <= 0 then return end
    self.coverTime = self.coverTime + dt
    if phase == "waiting" then
        if self.session.qualityTier ~= "C" then self:_shade(1, math.sin(self.coverTime * 5)) end
    else
        local t = math.min(1, self.coverTime / (phase == "out" and 0.14 or 0.22))
        local eased = t*t*(3 - 2*t)
        self:_shade(phase == "out" and eased or 1 - eased, 0)
        if t == 1 then
            if phase == "out" then
                self.coverPhase, self.coverTime = "waiting", 0
            else
                self:_endCover()
            end
        end
    end
end

function Controller:dispatch(commandName, payload, fromView)
    if self.destroyed then
        return false, "controller_destroyed"
    end
    local ok, result = Commands.dispatch(self.session, commandName, payload)
    if ok then
        if self.coverPhase and not fromView then self:_endCover() end
        if fromView and self.cover and self.resourceMgr:activePage() ~= self:_targetPageForScreen(self.session.screen) then
            self:_beginCover("out")
            return ok, result
        end
        local syncOk, syncErr = pcall(self.sync, self)
        if not syncOk then
            if commandName == "setQualityTier" then
                self.session:setQualityTierRaw(self.resourceMgr:activeQualityTier())
                self.session:restoreDirty(DIRTY.NONE)
                self.lastRenderedVersion = self.session.version
            end
            return false, tostring(syncErr)
        end
    end
    return ok, result
end

function Controller:_targetPageForScreen(screen)
    if screen == "battle" and self.session.relicsOpen then return "PageRelics" end
    if screen == "battle" and VmBattle.usesChoicePage(self.session) then return "PageChoice" end
    if screen == "deck" then
        -- Combat hands can fill the live budget. The deck owns the whole screen in battle.
        if self.session.returnScreen == "battle" or self.session.roomDeckChoice then return "PageDeck" end
        return self.resourceMgr:activePage()
            or (self.session.battle and "PageBattle")
            or (self.session.node and "PageNode")
            or "PageMap"
    end
    return SCREEN_TO_PAGE[screen] or "PageMenu"
end

function Controller:_mountSimplePage(pageId, templateId)
    return assert(self.resourceMgr:mount({
        id = pageId,
        scope = "page",
        pageId = pageId,
        confirmDestroy = true,
        templateId = templateId or pageId,
        parent = self.stageRoot,
    }))
end

function Controller:_resolveDesiredBgm()
    local audio = self.session.audio or { bgmVolume = 1.0, muted = false }
    if audio.muted or (audio.bgmVolume or 0) <= 0 then
        return nil, nil, 0, false
    end

    local screen = self.session.screen
    local trackKey = "map"
    if screen == "battle" or (screen == "deck" and self.session.battle ~= nil) then
        local tier = self.session.battle and self.session.battle.tier or "normal"
        if tier == "boss" then
            trackKey = "boss"
        elseif tier == "elite" then
            trackKey = "elite"
        else
            trackKey = "battle"
        end
    elseif screen == "settled" then
        if self.session.settlementVictory == true then
            trackKey = "victory"
        elseif self.session.settlementVictory == false then
            trackKey = "defeat"
        end
    end

    local tableSrc = (DataRules and DataRules.bgm) or DEFAULT_BGM
    local entry = tableSrc[trackKey] or DEFAULT_BGM[trackKey] or DEFAULT_BGM.map
    if not entry or not entry.id then
        return nil, nil, 0, false
    end
    local baseVol = entry.volume or 45
    local scaledVol = math.floor(baseVol * (audio.bgmVolume or 1.0) + 0.5)
    return trackKey, entry.id, scaledVol, entry.loop ~= false
end

-- Dirty-checked BGM sync: ONLY invokes nativeApi when trackId or active volume actually changes.
function Controller:_syncBgm()
    local api = self.nativeApi
    if not api then
        return
    end
    local trackKey, trackId, volume, loop = self:_resolveDesiredBgm()
    if trackId == nil then
        if self._activeBgmTrackId ~= nil then
            if type(api.stopBgm) == "function" then
                api.stopBgm()
            end
            self._activeBgmTrackId = nil
            self._activeBgmVolume = nil
        end
        return
    end
    if trackId ~= self._activeBgmTrackId or volume ~= self._activeBgmVolume then
        if type(api.playBgm) == "function" then
            api.playBgm(trackId, { cue = trackKey, volume = volume, loop = loop })
        end
        self._activeBgmTrackId = trackId
        self._activeBgmVolume = volume
    end
end

function Controller:_ensureActivePage(screen, menuVm, battleVm, mapVm, nodeVm)
    local targetPage = self:_targetPageForScreen(screen)
    if self.resourceMgr:activePage() == targetPage and not self.resourceMgr:hasPendingTransition() then
        return true
    end

    if self.resourceMgr:activePage() == "PageBattle" and targetPage ~= "PageBattle" then
        if targetPage == "PageChoice" then self.viewBattle:rememberChoiceHand() end
        self.viewBattle.flight:clear()
        if self.viewBattle.motion then self.viewBattle.motion:cancel() end
        self.viewBattle.input.open = false
        self.viewBattle.input:reset()
        self.viewBattle.waitingQuality, self.viewBattle.waitingDeal, self.viewBattle.waitingForFlight = nil, nil, false
        self.viewBattle._handSlots = {}
        self.viewBattle.input.vm, self.viewBattle.input.layoutTime = nil, nil
    end
    if self.resourceMgr:activePage() == "PageChoice" and targetPage ~= "PageChoice" then
        self.viewBattle.choiceVm = nil
        self.viewBattle.waitingChoiceCards = false
        if targetPage ~= "PageBattle" then self.viewBattle.choiceOrigins = nil end
    end
    local ok, status = self.resourceMgr:transitionPage(targetPage, function()
        if targetPage == "PageMenu" then
            self.viewMenu:mountMenuPage(menuVm)
        elseif targetPage == "PageCharSelect" then
            self.viewMenu:mountCharSelectPage(menuVm)
        elseif targetPage == "PageMap" then
            self.viewMap:mountMapPage(mapVm)
        elseif targetPage == "PageBattle" then
            self.viewBattle:mountBattlePage(battleVm)
        elseif targetPage == "PageDeck" then
            local page = self:_mountSimplePage(targetPage)
            self.projector:setImageColor(self.projector:child(page, "backdrop"), 15/255, 17/255, 23/255, 1)
            self.viewNode:projectDeck(nodeVm.deck)
        elseif targetPage == "PageRelics" then
            local page = self:_mountSimplePage(targetPage, "OverlayRelics")
            self.projector:setImageColor(self.projector:child(page, "veil"), 15/255, 17/255, 23/255, 1)
            self.viewNode:projectRelics(nodeVm.relics)
        elseif targetPage == "PageChoice" then
            local page = self:_mountSimplePage(targetPage, "OverlayChoice")
            self.projector:setImageColor(self.projector:child(page, "veil"), 15/255, 17/255, 23/255, 1)
        elseif targetPage == "PageNode" then
            self.viewNode:mountNodePage(nodeVm)
        elseif targetPage == "PageSettled" then
            self.viewMenu:mountSettledPage()
        else
            self:_mountSimplePage(targetPage)
        end
    end, function()
        local pageCtrl = self.resourceMgr:get(targetPage)
        if pageCtrl then
            self.projector:setVisible(pageCtrl, true)
            self.pageNeedsProjection = true
        end
    end)

    if not ok then
        error("failed page transition to " .. tostring(targetPage) .. ": " .. tostring(status), 0)
    end
    return status ~= "awaiting_confirm_destroy"
end

function Controller:sync()
    if self.destroyed or self.coverPhase == "out" or self.coverPhase == "failed" then
        return false
    end
    local version, pendingMask = self.session:peekDirty()
    local screenChanged = (self.session.screen ~= self.lastRenderedScreen)
    if version == self.lastRenderedVersion
        and pendingMask == DIRTY.NONE
        and not screenChanged
        and not self.viewBattle.waitingQuality
        and not self.viewBattle.waitingForFlight
        and not self.resourceMgr:hasPendingTransition()
    then
        return false
    end

    local _, dirtyMask = self.session:consumeDirty()
    local screen = self.session.screen
    local rm = self.resourceMgr

    if screen ~= "battle" or self.session:hasModalOverlay() then
        self.viewBattle.flight:clear()
        self.viewBattle.input.open = false
        self.viewBattle.input:reset()
        self.session:drainVfxCues()
        if screen ~= "battle" then self.viewBattle.choiceOrigins = nil end
    end
    local menuVm = VmMenu.build(self.session)
    local battleVm = (screen == "battle" or self.session.battle ~= nil) and VmBattle.build(self.session, self.viewBattle.eventCursor) or nil
    local mapVm = (screen == "map" or (screen == "deck" and rm:activePage() == "PageMap")) and VmMap.build(self.session) or nil
    local needsNodeVm = (screen == "node")
        or (screen == "deck")
        or (self.session.relicsOpen == true)
        or (self.session.settingsOpen == true)
        or (rm:owned("OverlayDeck") > 0)
        or (rm:owned("OverlayRelics") > 0)
    local nodeVm = needsNodeVm and VmNode.build(self.session) or nil

    local motion = self.viewBattle.motion
    if motion and (screen ~= "battle" or self.session.pauseOpen or self.session.exitOpen
        or self.session.settingsOpen or self.session.relicsOpen or
        (battleVm and self.viewBattle._renderedTier ~= battleVm.qualityTier)) then
        motion:cancel()
    end
    local ready = self:_ensureActivePage(screen, menuVm, battleVm, mapVm, nodeVm)
    if self.viewBattle.waitingQuality or self.viewBattle.waitingForFlight then dirtyMask = Session.bitOr(dirtyMask, DIRTY.HAND) end
    if ready and self.pageNeedsProjection then
        -- The native destroy confirmation may finish on a later update.
        self.pageNeedsProjection = nil
        dirtyMask = DIRTY.ALL
    end

    if ready then
        if rm:activePage() == "PageBattle" and screen == "battle" and battleVm then
            local cues = self.session:drainVfxCues()
            self.viewBattle:prepareHeroHealth(battleVm, cues, not self.session:hasModalOverlay() and self.session.settlementState == "idle")
            self.viewBattle:render(battleVm, dirtyMask)
            self.viewBattle:replayChoiceExhaust(battleVm)
            if cues then
                self.viewBattle:spawnVfxCues(cues, self.session.audio)
            end
        elseif screen == "map" and mapVm then
            self.viewMap:render(mapVm, dirtyMask)
        elseif rm:activePage() == "PageChoice" and battleVm and battleVm.choice then
            self.session:drainVfxCues()
            self.viewBattle:projectChoice(battleVm.choice)
        end

        -- Render Menu/Pause/Exit/Settled BEFORE ViewNode so Settings projects cleanly into mounted OverlayPause.
        if self.viewMenu:render(menuVm, dirtyMask) == false then
            self.session:restoreDirty(DIRTY.OVERLAY)
        end

        if nodeVm then
            self.viewNode:render(nodeVm, dirtyMask)
        end

        self:_syncBgm()
        self.lastRenderedVersion = self.session.version
        self.lastRenderedScreen = screen
        if self.coverPhase == "waiting" then
            self.coverPhase, self.coverTime = "in", 0
        end
    else
        -- Page transition blocked waiting for confirmDestroy; keep dirty state so sync runs once ready.
        if not self.coverPhase then self:_beginCover("waiting") end
        self.session:restoreDirty(dirtyMask)
    end

    return true
end

-- Idle fast path: 0 native calls, 0 property writes when version unchanged & no pending VFX/retries/save/toasts.
function Controller:update(dt)
    if self.destroyed then
        return false
    end
    local coverWasActive = self.coverPhase ~= nil
    self:_stepCover(math.max(0, dt or 0))
    local motion = self.viewBattle.motion
    local hasMotion = motion and (motion.rain ~= nil or #motion.hits > 0 or next(motion.poses) ~= nil
        or (motion.intents and next(motion.intents) ~= nil))
    if hasMotion and dt and dt > 0 then motion:tick(dt) end
    local hasSaveTimer = self.session.settlementState == "saving"
    local hasResourceWork = self.resourceMgr:hasPendingWork()
    local hasAchToast = self.session:hasActiveAchievementToast()
    local isDirty = (self.session.version ~= self.lastRenderedVersion) or (self.session.dirtyMask ~= DIRTY.NONE)

    local handMoved = self.viewBattle.input:update(math.max(0, dt or 0))
    if not handMoved and not hasSaveTimer and not hasResourceWork and not hasAchToast and not isDirty then
        return coverWasActive or hasMotion == true
    end

    if hasSaveTimer then
        self.session:tickSaveTimeout(dt)
    end

    if hasAchToast then
        self.session:tickAchievements(dt)
    end

    local resourceChanged = false
    if hasResourceWork then
        if self.coverPhase == "waiting" then
            local ok, result = pcall(self.resourceMgr.update, self.resourceMgr, dt)
            if not ok then
                self.lastError = tostring(result)
                self:_beginCover("failed")
                return false
            end
            resourceChanged = result
        else
            resourceChanged = self.resourceMgr:update(dt)
        end
    end

    if resourceChanged then
        self.viewBattle:refreshFeet(true)
        if self.viewBattle.waitingChoiceCards and self.resourceMgr:activePage() == "PageChoice" then
            self.session:markDirty(DIRTY.HAND)
        end
        if self.viewBattle.waitingStatusChips and self.session.screen == "battle" then
            self.viewBattle.waitingStatusChips = false
            self.session:markDirty(Session.bitOr(DIRTY.HUD, DIRTY.ENEMIES))
        end
        if self.viewBattle.waitingEnemyArt and self.session.screen == "battle" then self.session:markDirty(DIRTY.ENEMIES) end
        if self.viewNode.waitingRelicItems and self.session.relicsOpen then self.session:markDirty(DIRTY.RELICS) end
        if self.resourceMgr.clipRetry then
            self.resourceMgr.clipRetry = nil
            self.viewBattle:refreshArtClips()
        end
    end
    if resourceChanged or self.session.version ~= self.lastRenderedVersion or self.session.dirtyMask ~= DIRTY.NONE then
        if self.coverPhase == "waiting" then
            local ok, err = pcall(self.sync, self)
            if not ok then
                self.lastError = tostring(err)
                self:_beginCover("failed")
            end
        else
            self:sync()
        end
        return true
    end
    return resourceChanged or handMoved or hasMotion == true
end

function Controller:destroy()
    if self.destroyed and self.resourceMgr:totalOwned() == 0 then
        return true
    end
    self.destroyed = true
    self:_endCover()
    if self.retryHit then
        self.nativeApi.removeCursorListener(self.retryHit, "click", self.retryClick)
        self.retryHit, self.retryClick = nil, nil
    end
    if self.viewBattle.motion then self.viewBattle.motion:cancel() end
    if self._activeBgmTrackId ~= nil and self.nativeApi and type(self.nativeApi.stopBgm) == "function" then
        local okStop, stopErr = pcall(self.nativeApi.stopBgm)
        if not okStop then
            self.lastError = "stop_bgm_on_destroy_failed:" .. tostring(stopErr)
        end
        self._activeBgmTrackId = nil
        self._activeBgmVolume = nil
    end
    local released = self.resourceMgr:releaseAll()
    if released then
        self.projector:invalidateRoot(self.stageRoot)
    end
    return released
end

return Controller
