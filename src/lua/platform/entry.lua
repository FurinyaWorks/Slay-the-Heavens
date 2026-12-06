-- Miliastra script bootstrap for Project Reborn (OnStart, OnUpdate, OnDestroy).
-- Strictly top of the unidirectional DAG: platform -> ui -> app -> domain -> content.
-- Zero lazy require() calls inside functions.

local NativeApi = require("platform.native_api")
local Viewport = require("platform.viewport")
local Session = require("app.session")
local Projector = require("ui.projector")
local ResourceMgr = require("ui.resource_mgr")
local Controller = require("ui.controller")

local Entry = {}

local activeState = {
    nativeApi = nil,
    projector = nil,
    resourceMgr = nil,
    session = nil,
    controller = nil,
    root = nil,
    stage = nil,
    canvasW = nil,
    canvasH = nil,
    isMobile = nil,
    pendingDestroy = nil,
    lastDestroyError = nil,
}

function Entry.start(opts)
    if activeState.controller then
        -- Reconnect may deliver OnStart before the previous OnDestroy.
        -- Keep its retire trace and let the caller retry if native teardown is deferred.
        assert(Entry.destroy())
    end
    opts = opts or {}
    local nativeApi = opts.nativeApi or NativeApi.new({
        env = opts.env,
        saveAdapter = opts.saveAdapter,
    })

    local root = opts.root or nativeApi.getScriptRoot()
    local width, height = nativeApi.getCanvasSize()
    local isMobile = nativeApi.isMobile()

    local projector = Projector.new(nativeApi)
    local stage = Viewport.apply(root, width, height, isMobile, projector)
    local resourceMgr = ResourceMgr.new(nativeApi, projector)

    local sessionOpts = opts.sessionOpts or {}
    local session = opts.session or Session.new({
        flags = sessionOpts.flags or opts.flags,
        qualityTier = sessionOpts.qualityTier or opts.qualityTier,
        ascension = sessionOpts.ascension or opts.ascension,
        seed = sessionOpts.seed or opts.seed,
        characterId = sessionOpts.characterId or opts.characterId,
        domain = sessionOpts.domain or opts.domain,
        content = sessionOpts.content or opts.content,
        settleFn = sessionOpts.settleFn or nativeApi.settle,
        saveAdapter = sessionOpts.saveAdapter or nativeApi.saveAdapter,
        audioFn = sessionOpts.audioFn or nativeApi.playAudio2D,
        maxSettleRetries = sessionOpts.maxSettleRetries ~= nil and sessionOpts.maxSettleRetries or opts.maxSettleRetries,
        saveTimeoutSeconds = sessionOpts.saveTimeoutSeconds or opts.saveTimeoutSeconds,
    })

    local controller = Controller.new({
        stageRoot = stage,
        cover = projector:child(root, "pageReveal"),
        nativeApi = nativeApi,
        projector = projector,
        resourceMgr = resourceMgr,
        session = session,
    })

    activeState.nativeApi = nativeApi
    activeState.projector = projector
    activeState.resourceMgr = resourceMgr
    activeState.session = session
    activeState.controller = controller
    activeState.root = root
    activeState.stage = stage
    activeState.canvasW = width
    activeState.canvasH = height
    activeState.isMobile = isMobile
    activeState.pendingDestroy = nil
    activeState.lastDestroyError = nil

    nativeApi.enableUpdate(true)
    return controller, session
end

function Entry.update(dt)
    local ctrl = activeState.controller
    if not ctrl or ctrl.destroyed then
        return false
    end

    -- Check canvas resize without issuing native writes unless dimensions actually changed.
    local api = activeState.nativeApi
    if api and activeState.root then
        local w, h = api.getCanvasSize()
        local mobile = api.isMobile()
        if w ~= activeState.canvasW or h ~= activeState.canvasH or mobile ~= activeState.isMobile then
            Viewport.apply(activeState.root, w, h, mobile, activeState.projector)
            ctrl.viewBattle:refreshFeet(false)
            activeState.canvasW = w
            activeState.canvasH = h
            activeState.isMobile = mobile
        end
    end

    return ctrl:update(dt)
end

function Entry.destroy()
    local ctrl = activeState.controller
    local session = activeState.session
    local api = activeState.nativeApi
    local rm = activeState.resourceMgr
    local released = true
    local destroyErr = nil

    if session then session:interruptSave() end
    if ctrl then
        local ok, res = pcall(ctrl.destroy, ctrl)
        if not ok then
            released = false
            destroyErr = "controller_destroy_error:" .. tostring(res)
        elseif res == false then
            released = false
            local remaining = rm and rm:totalOwned() or -1
            destroyErr = "controller_destroy_deferred:remaining=" .. tostring(remaining)
        end
    end

    if not released then
        activeState.lastDestroyError = destroyErr
        activeState.pendingDestroy = {
            controller = ctrl,
            resourceMgr = rm,
            nativeApi = api,
            error = destroyErr,
        }
        return false, destroyErr
    end

    if api then
        api.enableUpdate(false)
    end
    activeState.nativeApi = nil
    activeState.projector = nil
    activeState.resourceMgr = nil
    activeState.session = nil
    activeState.controller = nil
    activeState.root = nil
    activeState.stage = nil
    activeState.canvasW = nil
    activeState.canvasH = nil
    activeState.isMobile = nil
    activeState.pendingDestroy = nil
    activeState.lastDestroyError = nil
    return true, nil
end

function Entry.getController()
    return activeState.controller
end

function Entry.getSession()
    return activeState.session
end

function Entry.getResourceMgr()
    return activeState.resourceMgr
end

function Entry.getLastDestroyError()
    return activeState.lastDestroyError
end

function Entry.getPendingDestroy()
    return activeState.pendingDestroy
end

-- Installs Miliastra script lifecycle globals (OnStart, OnUpdate, OnDestroy).
function Entry.installGlobals(opts)
    local target = (type(opts) == "table" and type(opts.target) == "table") and opts.target or _G
    local startOpts = (type(opts) == "table" and opts.game ~= nil and opts.env == nil and opts.nativeApi == nil)
        and { env = opts } or opts
    target.OnStart = function()
        return Entry.start(startOpts)
    end
    target.OnUpdate = function(dt)
        return Entry.update(dt)
    end
    target.OnDestroy = function()
        return Entry.destroy()
    end
end

-- Auto-install Miliastra globals when loaded inside the live Miliastra runtime.
if _G.game ~= nil then
    Entry.installGlobals()
end

return Entry
