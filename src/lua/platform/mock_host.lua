-- Exact Paired Offline Host Simulator for Project Reborn (excluded from production GIL pack).
-- Loads REAL compiled content/ui_spec.lua (S, T, D = S + T, all 25 templates) and
-- mirrors scripts/runtime-baseline/host.lua + observer.lua accounting identically so
-- Baseline vs Reborn measurements (S, T, D, live L, peak P + peakPhase, endingLive,
-- nativeCalls, propertyWrites, requireCalls, confirmDestroyRetries) are 100% apples-to-apples.
-- Every instantiated UI control and 2D art primitive is a real observed control.
-- Zero lazy require() calls.

local CompiledUiSpec = require("content.ui_spec")

local MockHost = {}
MockHost.__index = MockHost

-- Exact native method set observed by scripts/runtime-baseline/observer.lua.
local OBSERVED_METHODS = {
    SetVisible = true,
    SetSizeDelta = true,
    SetLocalScale = true,
    SetAnchoredPosition = true,
    SetImage = true,
    SetAnchorMin = true,
    SetAnchorMax = true,
    SetPivot = true,
    SetLocalRotation = true,
    SetAsLastSibling = true,
    AddCursorEventListener = true,
    AddKeyEventListener = true,
    AddNavigationEventListener = true,
    SetControllerNavigation = true,
    RefreshItems = true,
    GetChild = true,
    GetChildren = true,
    SetActive = true,
}

local function indexTemplates(rawTemplates)
    local byName = {}
    if type(rawTemplates) ~= "table" then
        return byName
    end
    if #rawTemplates > 0 then
        for i = 1, #rawTemplates do
            local tpl = rawTemplates[i]
            if type(tpl) == "table" and type(tpl.name) == "string" then
                byName[tpl.name] = tpl
            end
        end
    else
        for k, v in pairs(rawTemplates) do
            byName[k] = v
        end
    end
    return byName
end

local function countTreeNodes(node)
    local total = 1
    local children = node.children or node.controls or {}
    for i = 1, #children do
        total = total + countTreeNodes(children[i])
    end
    return total
end

local function computeTemplateControls(templatesByName)
    local total = 0
    for _, tpl in pairs(templatesByName) do
        total = total + countTreeNodes(tpl)
    end
    return total
end

local function copyHistogram(src)
    local out = {}
    for k, v in pairs(src) do
        out[k] = v
    end
    return out
end

local function deltaHistogram(curr, prev)
    local out = {}
    for k, v in pairs(curr) do
        local d = v - (prev[k] or 0)
        if d ~= 0 then
            out[k] = d
        end
    end
    return out
end

function MockHost.new(opts)
    opts = opts or {}
    local rawSpec = assert(opts.uiSpec or CompiledUiSpec,
        "MockHost.new requires compiled content.ui_spec")
    local layout = assert(rawSpec.layout, "uiSpec.layout is required")
    local templatesByName = indexTemplates(rawSpec.templates)
    local templatesByPrefabId = {}
    if type(rawSpec.templatePrefabIds) == "table" then
        for name, pid in pairs(rawSpec.templatePrefabIds) do
            if templatesByName[name] then
                templatesByPrefabId[pid] = templatesByName[name]
            end
        end
    end
    local templateCount = (rawSpec.stats and rawSpec.stats.T) or computeTemplateControls(templatesByName)

    local self = setmetatable({
        width = opts.width or 1280,
        height = opts.height or 720,
        device = opts.device or "desktop",
        uiSpec = {
            layout = layout,
            templates = templatesByName,
            templatesByPrefabId = templatesByPrefabId,
            templatePrefabIds = rawSpec.templatePrefabIds or {},
            stats = rawSpec.stats,
        },

        -- Definition-time Miliastra counts (S static, T templates, D = S + T)
        S = 0,
        T = templateCount,
        D = 0,
        -- Runtime control lifecycle counters
        totalCreated = 0,
        totalReleased = 0,
        dynamicCreated = 0,
        dynamicReleased = 0,
        live = 0,
        peak = 0,
        peakPhase = "boot",
        currentPhaseLabel = "boot",
        maxDirectChildrenSeen = 0,

        counts = {
            requireCalls = 0,
            moduleLoads = 0,
            nativeCalls = 0,
            propertyWrites = 0,
            confirmDestroyRetries = 0,
            methods = {},
            properties = {},
        },

        phases = {},
        _phaseCreated = 0,
        _phaseReleased = 0,
        _phasePeak = 0,
        _prevCounts = {
            requireCalls = 0,
            moduleLoads = 0,
            nativeCalls = 0,
            propertyWrites = 0,
            confirmDestroyRetries = 0,
            methods = {},
            properties = {},
        },

        _serial = 0,
        _liveControls = {},
        _engineAlive = setmetatable({}, { __mode = "k" }),
        _engineActive = setmetatable({}, { __mode = "k" }),
        _deferredOnce = setmetatable({}, { __mode = "k" }),

        _deferDestroyRemaining = 0,
        _instantiateFailRemaining = 0,
        _instantiateFailMsg = "injected_instantiate_failure",
        _settleFailRemaining = 0,
        _settleFailMsg = "injected_settle_failure",

        signals = {},
        bgmSignals = {},
        allSignals = {},
        audioLog = {},
        currentBgm = nil,
        bgmLog = {},
        sfxLog = {},

        root = nil,
        env = nil,
        _origRequire = nil,
    }, MockHost)

    self:_buildControlMetatable()
    self.root = self:_instantiateStaticRoot(layout)
    self.D = self.S + self.T
    self:_buildEnv()
    return self
end

function MockHost:_buildControlMetatable()
    local counts = self.counts
    local engineAlive = self._engineAlive
    local engineActive = self._engineActive

    local rawMethods = {}
    function rawMethods:GetChild(name)
        if engineAlive[self] == false then
            error("GetChild on invalid object", 0)
        end
        return rawget(self, "_fields").children[name]
    end
    function rawMethods:GetChildren()
        if engineAlive[self] == false then
            error("GetChildren on invalid object", 0)
        end
        local out = {}
        for _, child in pairs(rawget(self, "_fields").children) do
            out[#out + 1] = child
        end
        return out
    end
    function rawMethods:SetVisible(value)
        assert(type(value) == "boolean", "SetVisible expects boolean")
        rawget(self, "_fields").visible = value
    end
    function rawMethods:SetActive(value)
        assert(engineAlive[self] ~= false, "SetActive on invalid object")
        assert(type(value) == "boolean", "SetActive expects boolean")
        engineActive[self] = value
    end
    function rawMethods:SetAnchoredPosition(x, y)
        local f = rawget(self, "_fields")
        f.x, f.y, f.anchoredPositionX, f.anchoredPositionY = x, y, x, y
    end
    function rawMethods:SetSizeDelta(w, h)
        local f = rawget(self, "_fields")
        f.size = { w, h }
        f.sizeDeltaX, f.sizeDeltaY = w, h
    end
    function rawMethods:SetLocalScale(sx, sy, sz)
        local f = rawget(self, "_fields")
        f.scale = { sx, sy, sz }
        f.localScaleX, f.localScaleY = sx, sy
    end
    function rawMethods:SetLocalRotation(rx, ry, rz)
        rawget(self, "_fields").rotation = { rx, ry, rz }
    end
    function rawMethods:SetImage(source, id)
        assert(source == "static" and type(id) == "number", "SetImage expects StaticReference and numeric id")
        rawget(self, "_fields").imageId = id
    end
    function rawMethods:SetAnchorMin(x, y) rawget(self, "_fields").anchorMin = { x, y } end
    function rawMethods:SetAnchorMax(x, y) rawget(self, "_fields").anchorMax = { x, y } end
    function rawMethods:SetPivot(x, y) rawget(self, "_fields").pivot = { x, y } end
    function rawMethods:SetAsLastSibling() rawget(self, "_fields").raised = true end
    function rawMethods:AddCursorEventListener(event, fn)
        local f = rawget(self, "_fields")
        assert(f.kind ~= "container", "Native containers do not support AddCursorEventListener; use a cursorArea")
        f.listeners = f.listeners or {}
        assert(not f.listeners[event], "duplicate cursor listener: " .. tostring(event))
        f.listeners[event] = fn
        if event == "click" then f.click = fn end
    end
    function rawMethods:RemoveCursorEventListener(event, fn)
        local f = rawget(self, "_fields")
        if engineAlive[self] == false or not f.listeners or f.listeners[event] ~= fn then
            return false
        end
        f.listeners[event] = nil
        if event == "click" then f.click = nil end
        return true
    end
    function rawMethods:AddKeyEventListener(event, fn)
        local f = rawget(self, "_fields")
        f.keyListeners = f.keyListeners or {}
        f.keyListeners[event] = fn
    end
    function rawMethods:AddNavigationEventListener(event, fn)
        local f = rawget(self, "_fields")
        f.navigationListeners = f.navigationListeners or {}
        f.navigationListeners[event] = fn
    end
    function rawMethods:SetControllerNavigation(direction, mode, target)
        local f = rawget(self, "_fields")
        f.navigation = f.navigation or {}
        f.navigation[direction] = { mode = mode, target = target }
    end
    function rawMethods:RefreshItems(amount, fn)
        assert(engineAlive[self] ~= false, "RefreshItems on invalid object")
        local f = rawget(self, "_fields")
        f.itemCount, f.refreshCallback = amount, fn
    end

    local wrappedMethods = {}
    for name, fn in pairs(rawMethods) do
        if OBSERVED_METHODS[name] then
            wrappedMethods[name] = function(...)
                counts.nativeCalls = counts.nativeCalls + 1
                counts.methods[name] = (counts.methods[name] or 0) + 1
                return fn(...)
            end
        else
            wrappedMethods[name] = fn
        end
    end

    local function activeInHierarchy(ctrl)
        local nodeCtrl = ctrl
        while nodeCtrl do
            if engineActive[nodeCtrl] == false then
                return false
            end
            nodeCtrl = rawget(nodeCtrl, "_fields").parent
        end
        return true
    end

    self._controlMt = {
        __index = function(ctrl, key)
            local f = rawget(ctrl, "_fields")
            assert(key ~= "interactable" or f.kind ~= "cursorArea",
                "Native CursorArea has no interactable field")
            if key == "alive" then
                return engineAlive[ctrl] ~= false
            end
            if key == "active" then
                return engineActive[ctrl] ~= false
            end
            if key == "activeInHierarchy" then
                return activeInHierarchy(ctrl)
            end
            local val = f[key]
            if val ~= nil then
                return val
            end
            return wrappedMethods[key]
        end,
        __newindex = function(ctrl, key, value)
            local f = rawget(ctrl, "_fields")
            assert(key ~= "interactable" or f.kind ~= "cursorArea",
                "Native CursorArea has no interactable field")
            assert(key ~= "alive" and key ~= "activeInHierarchy", "read-only native property")
            counts.propertyWrites = counts.propertyWrites + 1
            counts.properties[key] = (counts.properties[key] or 0) + 1
            f[key] = value
        end,
    }
end

function MockHost:_registerLive(ctrl, isStatic)
    self._serial = self._serial + 1
    assert(not self._liveControls[ctrl], "duplicate control allocation")
    self._liveControls[ctrl] = isStatic and "static" or "dynamic"
    self._engineAlive[ctrl] = true
    self._engineActive[ctrl] = true

    if isStatic then
        self.S = self.S + 1
    else
        self.dynamicCreated = self.dynamicCreated + 1
    end
    self.totalCreated = self.totalCreated + 1
    self.live = self.live + 1
    self._phaseCreated = self._phaseCreated + 1
    if self.live > self._phasePeak then
        self._phasePeak = self.live
    end
    if self.live > self.peak then
        self.peak = self.live
        self.peakPhase = self.currentPhaseLabel
    end
end

function MockHost:_trackChildCount(parentFields)
    if parentFields.childCount > self.maxDirectChildrenSeen then
        self.maxDirectChildrenSeen = parentFields.childCount
    end
end

function MockHost:_instantiateStaticRoot(layout)
    -- Script canvas root holds layout.controls (S = exact static controls inside layout.controls).
    local fields = {
        name = layout.name or "SlayTheAbyss",
        kind = "container",
        children = {},
        childCount = 0,
        parent = nil,
        visible = true,
        text = "",
        raycastTarget = false,
        sizeDeltaX = 1280,
        sizeDeltaY = 720,
        anchoredPositionX = 0,
        anchoredPositionY = 0,
        localScaleX = 1,
        localScaleY = 1,
        rotation = { 0, 0, 0 },
        interactable = true,
    }
    local rootCtrl = {}
    rawset(rootCtrl, "_fields", fields)
    setmetatable(rootCtrl, self._controlMt)
    self._engineAlive[rootCtrl] = true
    self._engineActive[rootCtrl] = true

    local controls = layout.controls or layout.children or {}
    for i = 1, #controls do
        local childSpec = controls[i]
        local childCtrl = self:_instantiateSpec(childSpec, rootCtrl, true)
        fields.children[childSpec.name] = childCtrl
        fields.childCount = fields.childCount + 1
    end
    self:_trackChildCount(fields)
    return rootCtrl
end

function MockHost:_instantiateSpec(spec, parent, isStatic)
    local rot = { 0, 0, 0 }
    if type(spec.rotation) == "number" then
        rot = { 0, 0, spec.rotation }
    elseif type(spec.rotation) == "table" then
        rot = { spec.rotation[1] or 0, spec.rotation[2] or 0, spec.rotation[3] or 0 }
    end

    local fields = {
        name = spec.name or "node",
        kind = spec.kind or "container",
        children = {},
        childCount = 0,
        parent = parent,
        visible = spec.visible ~= false,
        text = (spec.text and spec.text.content) or "",
        imageId = spec.image,
        raycastTarget = spec.raycastTarget ~= false,
        sizeDeltaX = spec.size and spec.size[1] or 0,
        sizeDeltaY = spec.size and spec.size[2] or 0,
        anchoredPositionX = (spec.position and spec.position[1]) or 0,
        anchoredPositionY = (spec.position and spec.position[2]) or 0,
        localScaleX = 1,
        localScaleY = 1,
        rotation = rot,
    }
    if fields.kind ~= "cursorArea" then
        fields.interactable = true
    end

    local ctrl = {}
    rawset(ctrl, "_fields", fields)
    setmetatable(ctrl, self._controlMt)
    self:_registerLive(ctrl, isStatic)

    local children = spec.children or {}
    for i = 1, #children do
        local childSpec = children[i]
        local childCtrl = self:_instantiateSpec(childSpec, ctrl, isStatic)
        fields.children[childSpec.name] = childCtrl
        fields.childCount = fields.childCount + 1
    end
    self:_trackChildCount(fields)

    return ctrl
end

function MockHost:_destroyRecursive(ctrl)
    if self._engineAlive[ctrl] == false then
        return
    end
    local f = rawget(ctrl, "_fields")
    for k, child in pairs(f.children) do
        self:_destroyRecursive(child)
        f.children[k] = nil
    end
    f.childCount = 0
    self._engineAlive[ctrl] = false
    assert(ctrl.alive == false, "control release was not confirmed")
    local kind = self._liveControls[ctrl]
    if kind then
        self._liveControls[ctrl] = nil
        if kind == "dynamic" then
            self.dynamicReleased = self.dynamicReleased + 1
        end
        self.totalReleased = self.totalReleased + 1
        self.live = self.live - 1
        self._phaseReleased = self._phaseReleased + 1
    end
end

-- Simulates Miliastra tearing down the root canvas after OnDestroy().
function MockHost:destroyRoot()
    if self.root then
        self:_destroyRecursive(self.root)
    end
    return self.live
end

function MockHost:_buildEnv()
    local host = self
    local counts = self.counts

    local Enum = {
        ImageSource = { StaticReference = "static" },
        ImageType = { Basic = "basic", Stretch = "stretch" },
        CursorEventType = {
            CursorClick = "click",
            CursorDown = "down",
            CursorUp = "up",
            CursorDrag = "drag",
            CursorEndDrag = "endDrag",
        },
        Device = {
            Desktop = "desktop",
            Mobile = "mobile",
            MobileController = "mobileController",
        },
    }

    local function makeColor(r, g, b, a)
        return { r = r / 255, g = g / 255, b = b / 255, a = (a or 255) / 255 }
    end
    local Color = setmetatable({ FromRGBA = makeColor }, {
        __call = function(_, r, g, b, a)
            return makeColor(r, g, b, a)
        end,
    })

    local scriptObj = {
        object = self.root,
        updating = false,
        EnableUpdate = function(s, enabled)
            s.updating = enabled == true
        end,
    }

    local gameObj = {
        GetUICanvasSize = function()
            return host.width, host.height
        end,
        GetDevice = function()
            return host.device
        end,
        InstantiateClientUIControl = function(templateId, parent)
            counts.nativeCalls = counts.nativeCalls + 1
            counts.methods.InstantiateClientUIControl = (counts.methods.InstantiateClientUIControl or 0) + 1
            if host._instantiateFailRemaining > 0 then
                host._instantiateFailRemaining = host._instantiateFailRemaining - 1
                error(host._instantiateFailMsg, 0)
            end
            local spec = host.uiSpec.templatesByPrefabId[templateId] or host.uiSpec.templates[templateId]
            assert(spec, "unknown templateId/prefabId: " .. tostring(templateId))
            assert(parent ~= nil, "InstantiateClientUIControl requires parent")
            local box = host:_instantiateSpec(spec, parent, false)
            local pf = rawget(parent, "_fields")
            local key = pf.children[spec.name] and (spec.name .. "_" .. tostring(host._serial)) or spec.name
            pf.children[key] = box
            pf.childCount = pf.childCount + 1
            host:_trackChildCount(pf)
            return box
        end,
        DestroyClientUIControl = function(ctrl)
            counts.nativeCalls = counts.nativeCalls + 1
            counts.methods.DestroyClientUIControl = (counts.methods.DestroyClientUIControl or 0) + 1
            if not ctrl or host._engineAlive[ctrl] == false then
                return true
            end
            if host._deferredOnce[ctrl] then
                counts.confirmDestroyRetries = counts.confirmDestroyRetries + 1
            end
            if host._deferDestroyRemaining > 0 then
                host._deferDestroyRemaining = host._deferDestroyRemaining - 1
                host._deferredOnce[ctrl] = true
                return false
            end
            host._deferredOnce[ctrl] = nil
            local f = rawget(ctrl, "_fields")
            if f.parent then
                local pf = rawget(f.parent, "_fields")
                for k, child in pairs(pf.children) do
                    if child == ctrl then
                        pf.children[k] = nil
                        pf.childCount = math.max(0, (pf.childCount or 1) - 1)
                        break
                    end
                end
            end
            host:_destroyRecursive(ctrl)
            return true
        end,
        ServerSignal = function(signalName)
            counts.nativeCalls = counts.nativeCalls + 1
            counts.methods.ServerSignal = (counts.methods.ServerSignal or 0) + 1
            local bgmTrackBySignal = {
                ABYSS_BGM_MAP = 10040,
                ABYSS_BGM_BATTLE = 10044,
                ABYSS_BGM_ELITE = 10071,
                ABYSS_BGM_BOSS = 10140,
                ABYSS_BGM_VICTORY = 10152,
                ABYSS_BGM_DEFEAT = 10179,
            }
            return {
                SendSignal = function()
                    local isSettle = signalName == "ABYSS_WIN" or signalName == "ABYSS_LOSE"
                    if isSettle and host._settleFailRemaining > 0 then
                        host._settleFailRemaining = host._settleFailRemaining - 1
                        error(host._settleFailMsg, 0)
                    end
                    host.allSignals[#host.allSignals + 1] = signalName
                    if type(signalName) == "string" and signalName:sub(1, 10) == "ABYSS_BGM_" then
                        host.bgmSignals[#host.bgmSignals + 1] = signalName
                        if signalName == "ABYSS_BGM_STOP" then
                            host.currentBgm = nil
                        else
                            local trackId = bgmTrackBySignal[signalName]
                            host.currentBgm = trackId or signalName
                            host.bgmLog[#host.bgmLog + 1] = {
                                signal = signalName,
                                trackId = trackId,
                            }
                        end
                    else
                        host.signals[#host.signals + 1] = signalName
                    end
                    return true
                end,
            }
        end,
        PlayAudio2D = function(audioId)
            counts.nativeCalls = counts.nativeCalls + 1
            counts.methods.PlayAudio2D = (counts.methods.PlayAudio2D or 0) + 1
            host.audioLog[#host.audioLog + 1] = audioId
            host.sfxLog[#host.sfxLog + 1] = { sfxId = audioId }
            return #host.audioLog
        end,
    }

    self.env = {
        game = gameObj,
        Enum = Enum,
        Color = Color,
        script = scriptObj,
    }
end

function MockHost:injectDestroyDeferral(count)
    self._deferDestroyRemaining = count or 1
end

function MockHost:injectInstantiateFailure(count, errMsg)
    self._instantiateFailRemaining = count or 1
    self._instantiateFailMsg = errMsg or "injected_instantiate_failure"
end

function MockHost:injectSettleFailure(count, errMsg)
    self._settleFailRemaining = count or 1
    self._settleFailMsg = errMsg or "injected_settle_failure"
end

function MockHost:createSaveAdapter(opts)
    opts = opts or {}
    local adapter = {
        saves = {},
        pendingAck = nil,
        mode = opts.mode or "sync_ok",
        failError = opts.failError or "disk_full",
    }
    function adapter:save(snapshot, ackFn)
        self.saves[#self.saves + 1] = snapshot
        if self.mode == "sync_ok" then
            ackFn(true, nil)
        elseif self.mode == "sync_fail" then
            ackFn(false, self.failError)
        elseif self.mode == "async_manual" or self.mode == "hang" then
            self.pendingAck = ackFn
        end
    end
    function adapter:resolve(ok, err)
        local fn = self.pendingAck
        self.pendingAck = nil
        if fn then
            fn(ok, err)
        end
    end
    return adapter
end

function MockHost:installRequireHook()
    if self._origRequire then
        return
    end
    local orig = _G.require
    local counts = self.counts
    self._origRequire = orig
    _G.require = function(name)
        counts.requireCalls = counts.requireCalls + 1
        local wasLoaded = package.loaded[name] ~= nil
        local value = orig(name)
        if not wasLoaded then
            counts.moduleLoads = counts.moduleLoads + 1
        end
        return value
    end
end

function MockHost:restoreRequireHook()
    if self._origRequire then
        _G.require = self._origRequire
        self._origRequire = nil
    end
end

function MockHost:setPhaseLabel(label)
    self.currentPhaseLabel = label
end

function MockHost:mark(label)
    local c = self.counts
    local prev = self._prevCounts
    local row = {
        phase = label,
        created = self._phaseCreated,
        released = self._phaseReleased,
        peak = math.max(self._phasePeak, self.live),
        endingLive = self.live,
        requireCalls = c.requireCalls - prev.requireCalls,
        moduleLoads = c.moduleLoads - prev.moduleLoads,
        nativeCalls = c.nativeCalls - prev.nativeCalls,
        propertyWrites = c.propertyWrites - prev.propertyWrites,
        confirmDestroyRetries = c.confirmDestroyRetries - prev.confirmDestroyRetries,
        methods = deltaHistogram(c.methods, prev.methods),
        properties = deltaHistogram(c.properties, prev.properties),
    }
    self.phases[#self.phases + 1] = row

    self.currentPhaseLabel = label
    self._phaseCreated = 0
    self._phaseReleased = 0
    self._phasePeak = self.live
    self._prevCounts = {
        requireCalls = c.requireCalls,
        moduleLoads = c.moduleLoads,
        nativeCalls = c.nativeCalls,
        propertyWrites = c.propertyWrites,
        confirmDestroyRetries = c.confirmDestroyRetries,
        methods = copyHistogram(c.methods),
        properties = copyHistogram(c.properties),
    }
    return row
end

function MockHost:summary()
    return {
        S = self.S,
        T = self.T,
        D = self.D,
        totalCreated = self.totalCreated,
        totalReleased = self.totalReleased,
        dynamicCreated = self.dynamicCreated,
        dynamicReleased = self.dynamicReleased,
        live = self.live,
        peak = self.peak,
        peakPhase = self.peakPhase,
        endingLive = self.live,
        maxDirectChildrenSeen = self.maxDirectChildrenSeen,
        nativeCalls = self.counts.nativeCalls,
        propertyWrites = self.counts.propertyWrites,
        requireCalls = self.counts.requireCalls,
        moduleLoads = self.counts.moduleLoads,
        confirmDestroyRetries = self.counts.confirmDestroyRetries,
        currentBgm = self.currentBgm,
        bgmCount = #self.bgmLog,
        sfxCount = #self.sfxLog,
        methods = copyHistogram(self.counts.methods),
        properties = copyHistogram(self.counts.properties),
        phases = self.phases,
    }
end

return MockHost
