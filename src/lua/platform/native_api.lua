-- Thin Miliastra Native API adapter for Project Reborn.
-- Wraps InstantiateClientUIControl, DestroyClientUIControl, SetImage(StaticReference, id),
-- SetVisible, SetActive, SetAnchoredPosition, SetSizeDelta, SetLocalScale, SetLocalRotation,
-- ServerSignal, PlayAudio2D, and optional saveAdapter hook.
-- NEVER swallows errors silently. Zero lazy require() calls.

local Viewport = require("platform.viewport")
local UiSpec = require("content.ui_spec")
local DataRules = require("content.data_rules")

local NativeApi = {}

-- Exact signal names defined by _GSTS_ABYSS_BGM in bgm-manifest.json.
local BGM_CUE_TO_SIGNAL = {
    map = "ABYSS_BGM_MAP",
    title = "ABYSS_BGM_MAP",
    shop = "ABYSS_BGM_MAP",
    rest = "ABYSS_BGM_MAP",
    battle = "ABYSS_BGM_BATTLE",
    elite = "ABYSS_BGM_ELITE",
    boss = "ABYSS_BGM_BOSS",
    victory = "ABYSS_BGM_VICTORY",
    defeat = "ABYSS_BGM_DEFEAT",
    stop = "ABYSS_BGM_STOP",
}

local DEFAULT_BGM_ID_TO_SIGNAL = {
    [10040] = "ABYSS_BGM_MAP",
    [10044] = "ABYSS_BGM_BATTLE",
    [10071] = "ABYSS_BGM_ELITE",
    [10140] = "ABYSS_BGM_BOSS",
    [10152] = "ABYSS_BGM_VICTORY",
    [10179] = "ABYSS_BGM_DEFEAT",
}

local function buildBgmIdToSignal()
    local map = {}
    for id, sig in pairs(DEFAULT_BGM_ID_TO_SIGNAL) do
        map[id] = sig
    end
    if type(DataRules) == "table" and type(DataRules.bgm) == "table" then
        for cue, entry in pairs(DataRules.bgm) do
            if type(entry) == "table" and type(entry.id) == "number" then
                local sig = BGM_CUE_TO_SIGNAL[cue]
                if sig then
                    map[entry.id] = sig
                end
            end
        end
    end
    return map
end

local BGM_ID_TO_SIGNAL = buildBgmIdToSignal()

local function resolveBgmSignal(trackOrCue, opts)
    if type(opts) == "table" and type(opts.signal) == "string" and #opts.signal > 0 then
        return opts.signal
    end
    if type(opts) == "table" and type(opts.cue) == "string" then
        local sig = BGM_CUE_TO_SIGNAL[opts.cue]
        if sig then
            return sig
        end
    end
    if type(trackOrCue) == "string" then
        if trackOrCue:sub(1, 10) == "ABYSS_BGM_" then
            return trackOrCue
        end
        return BGM_CUE_TO_SIGNAL[trackOrCue]
    end
    if type(trackOrCue) == "number" then
        return BGM_ID_TO_SIGNAL[trackOrCue]
    end
    return nil
end

local function resolveGame(env)
    return (env and env.game) or _G.game
end

local function resolveEnum(env)
    return (env and env.Enum) or _G.Enum
end

local function resolveColor(env)
    return (env and env.Color) or _G.Color
end

local function resolveScript(env)
    return (env and env.script) or _G.script
end

function NativeApi.new(opts)
    opts = opts or {}
    local env = opts.env or nil
    local prefabMap = opts.templatePrefabIds or (type(UiSpec) == "table" and UiSpec.templatePrefabIds) or {}
    local api = {}

    api.saveAdapter = opts.saveAdapter or nil
    api.templatePrefabIds = prefabMap

    local function staticImageSource()
        local enumTbl = resolveEnum(env)
        if enumTbl and enumTbl.ImageSource and enumTbl.ImageSource.StaticReference ~= nil then
            return enumTbl.ImageSource.StaticReference
        end
        return "static"
    end

    local function cursorEventValue(eventName)
        local enumTbl = resolveEnum(env)
        local map = enumTbl and enumTbl.CursorEventType
        if map then
            if eventName == "enter" and map.CursorEnter ~= nil then return map.CursorEnter end
            if eventName == "exit" and map.CursorExit ~= nil then return map.CursorExit end
            if eventName == "click" and map.CursorClick ~= nil then return map.CursorClick end
            if eventName == "down" and map.CursorDown ~= nil then return map.CursorDown end
            if eventName == "up" and map.CursorUp ~= nil then return map.CursorUp end
            if eventName == "drag" and map.CursorDrag ~= nil then return map.CursorDrag end
            if eventName == "endDrag" and map.CursorEndDrag ~= nil then return map.CursorEndDrag end
        end
        return eventName
    end

    local function sendServerSignal(signalName, callerLabel)
        local g = assert(resolveGame(env), callerLabel .. ": game global unavailable")
        assert(type(g.ServerSignal) == "function", callerLabel .. ": ServerSignal unavailable")
        local signal = assert(g.ServerSignal(signalName),
            callerLabel .. ": ServerSignal returned nil for " .. tostring(signalName))
        assert(type(signal.SendSignal) == "function",
            callerLabel .. ": SendSignal unavailable for " .. tostring(signalName))
        signal:SendSignal()
        return true, signalName
    end

    function api.resolvePrefabId(templateId)
        if type(templateId) == "number" then
            return templateId
        end
        if type(templateId) == "string" then
            return prefabMap[templateId]
        end
        return nil
    end

    function api.instantiate(templateId, parent)
        local g = assert(resolveGame(env), "NativeApi.instantiate: game global unavailable")
        assert(type(g.InstantiateClientUIControl) == "function",
            "NativeApi.instantiate: InstantiateClientUIControl unavailable")
        assert(templateId ~= nil, "NativeApi.instantiate: templateId is required")
        assert(parent ~= nil, "NativeApi.instantiate: parent control is required")
        local prefabId = api.resolvePrefabId(templateId)
        assert(type(prefabId) == "number",
            "NativeApi.instantiate: unresolved numeric prefabId for " .. tostring(templateId))
        local ctrl = g.InstantiateClientUIControl(prefabId, parent)
        assert(ctrl ~= nil, "NativeApi.instantiate: native returned nil for " .. tostring(templateId))
        return ctrl
    end

    function api.destroy(control)
        local g = assert(resolveGame(env), "NativeApi.destroy: game global unavailable")
        assert(type(g.DestroyClientUIControl) == "function",
            "NativeApi.destroy: DestroyClientUIControl unavailable")
        assert(control ~= nil, "NativeApi.destroy: control is required")
        return g.DestroyClientUIControl(control)
    end

    function api.setImage(control, imageId)
        assert(control ~= nil, "NativeApi.setImage: control is required")
        assert(imageId ~= nil, "NativeApi.setImage: imageId is required")
        return control:SetImage(staticImageSource(), imageId)
    end

    function api.setVisible(control, visible)
        assert(control ~= nil, "NativeApi.setVisible: control is required")
        return control:SetVisible(visible == true)
    end

    function api.setActive(control, active)
        assert(control ~= nil, "NativeApi.setActive: control is required")
        assert(type(control.SetActive) == "function", "NativeApi.setActive: SetActive unavailable")
        return control:SetActive(active == true)
    end

    function api.setAnchoredPosition(control, x, y)
        assert(control ~= nil, "NativeApi.setAnchoredPosition: control is required")
        return control:SetAnchoredPosition(x, y)
    end

    function api.setSizeDelta(control, w, h)
        assert(control ~= nil, "NativeApi.setSizeDelta: control is required")
        return control:SetSizeDelta(w, h)
    end

    function api.setLocalScale(control, sx, sy, sz)
        assert(control ~= nil, "NativeApi.setLocalScale: control is required")
        return control:SetLocalScale(sx, sy, sz ~= nil and sz or 1)
    end

    function api.setLocalRotation(control, rx, ry, rz)
        assert(control ~= nil, "NativeApi.setLocalRotation: control is required")
        return control:SetLocalRotation(rx or 0, ry or 0, rz or 0)
    end

    function api.setAsLastSibling(control)
        assert(control ~= nil, "NativeApi.setAsLastSibling: control is required")
        return control:SetAsLastSibling()
    end

    function api.addCursorListener(control, eventName, handler)
        assert(control ~= nil, "NativeApi.addCursorListener: control is required")
        assert(type(handler) == "function", "NativeApi.addCursorListener: handler must be function")
        if type(control.AddCursorEventListener) ~= "function" then
            error("NativeApi.addCursorListener: AddCursorEventListener unavailable", 0)
        end
        return control:AddCursorEventListener(cursorEventValue(eventName), handler)
    end

    function api.removeCursorListener(control, eventName, handler)
        assert(control ~= nil, "NativeApi.removeCursorListener: control is required")
        if type(control.RemoveCursorEventListener) ~= "function" then
            return false
        end
        return control:RemoveCursorEventListener(cursorEventValue(eventName), handler)
    end

    -- UI theme and art channels are normalized; Miliastra Color constructors take bytes.
    local function channelByte(value)
        return math.floor(math.max(0, math.min(1, value)) * 255 + 0.5)
    end

    function api.color(r, g, b, a)
        local c = resolveColor(env)
        local alpha = a ~= nil and a or 1
        if type(c) == "function" or (type(c) == "table" and getmetatable(c) and getmetatable(c).__call) then
            return c(channelByte(r), channelByte(g), channelByte(b), channelByte(alpha))
        end
        if type(c) == "table" and type(c.FromRGBA) == "function" then
            return c.FromRGBA(channelByte(r), channelByte(g), channelByte(b), channelByte(alpha))
        end
        return { r = r, g = g, b = b, a = alpha }
    end

    function api.settle(victory)
        local signalName = victory and "ABYSS_WIN" or "ABYSS_LOSE"
        return sendServerSignal(signalName, "NativeApi.settle")
    end

    function api.playAudio2D(audioId)
        local g = assert(resolveGame(env), "NativeApi.playAudio2D: game global unavailable")
        assert(audioId ~= nil, "NativeApi.playAudio2D: audioId is required")
        if type(g.PlayAudio2D) ~= "function" then
            error("NativeApi.playAudio2D: PlayAudio2D unavailable", 0)
        end
        return g.PlayAudio2D(audioId)
    end

    function api.playBgm(trackId, bgmOpts)
        assert(trackId ~= nil or (type(bgmOpts) == "table" and bgmOpts.cue ~= nil),
            "NativeApi.playBgm: trackId or cue is required")
        local signalName = resolveBgmSignal(trackId, bgmOpts)
        assert(signalName ~= nil, "NativeApi.playBgm: unknown BGM track/cue " .. tostring(trackId))
        return sendServerSignal(signalName, "NativeApi.playBgm")
    end

    function api.stopBgm()
        return sendServerSignal("ABYSS_BGM_STOP", "NativeApi.stopBgm")
    end

    function api.playSfx(sfxId)
        assert(sfxId ~= nil, "NativeApi.playSfx: sfxId is required")
        return api.playAudio2D(sfxId)
    end

    function api.getCanvasSize()
        local g = assert(resolveGame(env), "NativeApi.getCanvasSize: game global unavailable")
        assert(type(g.GetUICanvasSize) == "function", "NativeApi.getCanvasSize: GetUICanvasSize unavailable")
        return g.GetUICanvasSize()
    end

    function api.pointerStage(event)
        if not event or type(event.GetUIPos) ~= "function" then return nil end
        local x, y = event:GetUIPos()
        local width, height = api.getCanvasSize()
        return Viewport.toStage(x, y, width, height)
    end

    function api.isMobile()
        local g = resolveGame(env)
        local enumTbl = resolveEnum(env)
        if not g or type(g.GetDevice) ~= "function" then
            return false
        end
        local device = g.GetDevice()
        local devices = enumTbl and enumTbl.Device
        if not devices then
            return device == "mobile" or device == "mobileController"
        end
        return device == devices.Mobile or device == devices.MobileController
    end

    function api.getScriptRoot()
        local s = assert(resolveScript(env), "NativeApi.getScriptRoot: script global unavailable")
        assert(s.object ~= nil, "NativeApi.getScriptRoot: script.object unavailable")
        return s.object
    end

    function api.enableUpdate(enabled)
        local s = resolveScript(env)
        if s and type(s.EnableUpdate) == "function" then
            s:EnableUpdate(enabled == true)
        end
    end

    return api
end

return NativeApi
