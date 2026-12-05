-- Thin Miliastra Native API adapter for Project Reborn.
-- Wraps InstantiateClientUIControl, DestroyClientUIControl, SetImage(StaticReference, id),
-- SetVisible, SetActive, SetAnchoredPosition, SetSizeDelta, SetLocalScale, SetLocalRotation,
-- ServerSignal, PlayAudio2D, and optional saveAdapter hook.
-- NEVER swallows errors silently. Zero lazy require() calls.

local NativeApi = {}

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
    local api = {}

    api.saveAdapter = opts.saveAdapter or nil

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
            if eventName == "click" and map.CursorClick ~= nil then return map.CursorClick end
            if eventName == "down" and map.CursorDown ~= nil then return map.CursorDown end
            if eventName == "up" and map.CursorUp ~= nil then return map.CursorUp end
            if eventName == "drag" and map.CursorDrag ~= nil then return map.CursorDrag end
            if eventName == "endDrag" and map.CursorEndDrag ~= nil then return map.CursorEndDrag end
        end
        return eventName
    end

    function api.instantiate(templateId, parent, artKey)
        local g = assert(resolveGame(env), "NativeApi.instantiate: game global unavailable")
        assert(type(g.InstantiateClientUIControl) == "function",
            "NativeApi.instantiate: InstantiateClientUIControl unavailable")
        assert(templateId ~= nil, "NativeApi.instantiate: templateId is required")
        assert(parent ~= nil, "NativeApi.instantiate: parent control is required")
        local ctrl = g.InstantiateClientUIControl(templateId, parent, artKey)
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

    function api.color(r, g, b, a)
        local c = resolveColor(env)
        local alpha = a ~= nil and a or 1
        if type(c) == "function" or (type(c) == "table" and getmetatable(c) and getmetatable(c).__call) then
            return c(r, g, b, alpha)
        end
        if type(c) == "table" and type(c.FromRGBA) == "function" then
            return c.FromRGBA(r, g, b, alpha)
        end
        return { r = r, g = g, b = b, a = alpha }
    end

    function api.settle(victory)
        local g = assert(resolveGame(env), "NativeApi.settle: game global unavailable")
        assert(type(g.ServerSignal) == "function", "NativeApi.settle: ServerSignal unavailable")
        local signalName = victory and "ABYSS_WIN" or "ABYSS_LOSE"
        local signal = assert(g.ServerSignal(signalName),
            "NativeApi.settle: ServerSignal returned nil for " .. signalName)
        assert(type(signal.SendSignal) == "function",
            "NativeApi.settle: SendSignal unavailable for " .. signalName)
        signal:SendSignal()
        return true
    end

    function api.playAudio2D(audioId)
        local g = assert(resolveGame(env), "NativeApi.playAudio2D: game global unavailable")
        assert(audioId ~= nil, "NativeApi.playAudio2D: audioId is required")
        if type(g.PlayAudio2D) ~= "function" then
            error("NativeApi.playAudio2D: PlayAudio2D unavailable", 0)
        end
        return g.PlayAudio2D(audioId)
    end

    function api.playBgm(trackId, opts)
        local g = assert(resolveGame(env), "NativeApi.playBgm: game global unavailable")
        assert(trackId ~= nil, "NativeApi.playBgm: trackId is required")
        if type(g.PlayBgm) == "function" then
            return g.PlayBgm(trackId, opts)
        end
        if type(g.PlayAudio2D) == "function" then
            return g.PlayAudio2D(trackId)
        end
        error("NativeApi.playBgm: neither PlayBgm nor PlayAudio2D available", 0)
    end

    function api.stopBgm()
        local g = resolveGame(env)
        if g and type(g.StopBgm) == "function" then
            return g.StopBgm()
        end
        return true
    end

    function api.playSfx(sfxId, opts)
        local g = assert(resolveGame(env), "NativeApi.playSfx: game global unavailable")
        assert(sfxId ~= nil, "NativeApi.playSfx: sfxId is required")
        if type(g.PlaySfx) == "function" then
            return g.PlaySfx(sfxId, opts)
        end
        return api.playAudio2D(sfxId)
    end

    function api.getCanvasSize()
        local g = assert(resolveGame(env), "NativeApi.getCanvasSize: game global unavailable")
        assert(type(g.GetUICanvasSize) == "function", "NativeApi.getCanvasSize: GetUICanvasSize unavailable")
        return g.GetUICanvasSize()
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
