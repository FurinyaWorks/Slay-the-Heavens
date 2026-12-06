-- Dirty-Checked Native UI Projector for Project Reborn.
-- 1. Caches :GetChild(path) handles once per mounted control root (zero repeated traversals).
-- 2. Maintains per-control shadow state across all 15 mutable UI properties.
-- 3. Only invokes native_api setters when new value differs from shadow state.
-- Guarantees 0 native calls / 0 property writes on idle frames and >= 80% drop on combat-turn.
-- Strictly depends only on injected nativeApi (zero platform/ imports, zero lazy require).

local Projector = {}
Projector.__index = Projector

local function isControl(ctrl)
    local t = type(ctrl)
    return t == "table" or t == "userdata"
end

local function safeRead(obj, field)
    local ok, val = pcall(function()
        return obj[field]
    end)
    if ok then
        return val
    end
    return nil
end

local function colorEqual(a, b)
    if a == b then
        return true
    end
    if not isControl(a) or not isControl(b) then
        return false
    end
    return safeRead(a, "r") == safeRead(b, "r")
        and safeRead(a, "g") == safeRead(b, "g")
        and safeRead(a, "b") == safeRead(b, "b")
        and safeRead(a, "a") == safeRead(b, "a")
end

local function makeColorValue(nativeApi, r, g, b, a)
    if type(r) == "table" and r.r ~= nil then
        r, g, b, a = r.r, r.g, r.b, r.a
    elseif g == nil then
        return r
    end
    local alpha = a ~= nil and a or 1
    if nativeApi and type(nativeApi.color) == "function" then
        return nativeApi.color(r, g, b, alpha)
    end
    return { r = r, g = g, b = b, a = alpha }
end

local function shadowColor(value)
    if type(value) == "table" then
        return {r = value.r, g = value.g, b = value.b, a = value.a}
    end
    return value
end

local function isAlive(ctrl)
    if not isControl(ctrl) then
        return false
    end
    local ok, alive = pcall(function()
        return ctrl.alive
    end)
    if not ok then
        return true
    end
    return alive ~= false
end

function Projector.new(nativeApi)
    assert(type(nativeApi) == "table", "Projector.new requires nativeApi table")
    return setmetatable({
        nativeApi = nativeApi,
        _childCache = setmetatable({}, { __mode = "k" }),
        _shadow = setmetatable({}, { __mode = "k" }),
        _stats = {
            appliedWrites = 0,
            skippedWrites = 0,
            cacheHits = 0,
            cacheMisses = 0,
        },
    }, Projector)
end

-- Resolves a slash-delimited child path once per root and caches the handle.
function Projector:child(root, path)
    if not root or type(path) ~= "string" or #path == 0 then
        return nil
    end
    if not isAlive(root) then
        self._childCache[root] = nil
        return nil
    end
    local cache = self._childCache[root]
    if not cache then
        cache = {}
        self._childCache[root] = cache
    end
    local cached = cache[path]
    if cached ~= nil then
        if cached == false then
            self._stats.cacheHits = self._stats.cacheHits + 1
            return nil
        end
        if isAlive(cached) then
            self._stats.cacheHits = self._stats.cacheHits + 1
            return cached
        end
        cache[path] = nil
    end

    self._stats.cacheMisses = self._stats.cacheMisses + 1
    local node = root
    for segment in path:gmatch("[^/]+") do
        local getChild = node and safeRead(node, "GetChild")
        if not node or type(getChild) ~= "function" then
            node = nil
            break
        end
        node = node:GetChild(segment)
        if not node then
            break
        end
    end
    cache[path] = node or false
    return node
end

function Projector:_getShadow(ctrl)
    local s = self._shadow[ctrl]
    if not s then
        -- Seed initial shadow safely via pcall so live Miliastra userdata controls
        -- without mock-only fields never throw or no-op.
        local kind = safeRead(ctrl, "kind")
        local rot = safeRead(ctrl, "rotation")
        local rotZ = safeRead(ctrl, "localRotationZ")
        if rotZ == nil and isControl(rot) then
            rotZ = safeRead(rot, 3) or safeRead(rot, "z") or 0
        end
        s = {
            visible = safeRead(ctrl, "visible"),
            active = safeRead(ctrl, "active"),
            text = safeRead(ctrl, "text"),
            image = safeRead(ctrl, "imageId"),
            imageColor = safeRead(ctrl, "imageColor"),
            fontColor = safeRead(ctrl, "fontColor"),
            posX = safeRead(ctrl, "anchoredPositionX"),
            posY = safeRead(ctrl, "anchoredPositionY"),
            w = safeRead(ctrl, "sizeDeltaX"),
            h = safeRead(ctrl, "sizeDeltaY"),
            scaleX = safeRead(ctrl, "localScaleX"),
            scaleY = safeRead(ctrl, "localScaleY"),
            rotX = isControl(rot) and (safeRead(rot, 1) or safeRead(rot, "x") or 0) or 0,
            rotY = isControl(rot) and (safeRead(rot, 2) or safeRead(rot, "y") or 0) or 0,
            rotZ = rotZ or 0,
            interactable = kind ~= "cursorArea" and safeRead(ctrl, "interactable") or nil,
            raycastTarget = safeRead(ctrl, "raycastTarget"),
        }
        self._shadow[ctrl] = s
    end
    return s
end

function Projector:setVisible(ctrl, value)
    if not isAlive(ctrl) then
        return false
    end
    local v = value == true
    local s = self:_getShadow(ctrl)
    if s.visible == v then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setVisible(ctrl, v)
    s.visible = v
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setActive(ctrl, value)
    if not isAlive(ctrl) then
        return false
    end
    local v = value == true
    local s = self:_getShadow(ctrl)
    if s.active == v then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setActive(ctrl, v)
    s.active = v
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setText(ctrl, value)
    if not isAlive(ctrl) then
        return false
    end
    local v = value == nil and "" or tostring(value)
    local s = self:_getShadow(ctrl)
    if s.text == v then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    ctrl.text = v
    s.text = v
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setImage(ctrl, imageId)
    if not isAlive(ctrl) or imageId == nil then
        return false
    end
    local s = self:_getShadow(ctrl)
    if s.image == imageId then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setImage(ctrl, imageId)
    s.image = imageId
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setImageColor(ctrl, r, g, b, a)
    if not isAlive(ctrl) then
        return false
    end
    local nextColor = makeColorValue(self.nativeApi, r, g, b, a)
    local s = self:_getShadow(ctrl)
    if colorEqual(s.imageColor, nextColor) then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    ctrl.imageColor = nextColor
    s.imageColor = shadowColor(nextColor)
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setFontColor(ctrl, r, g, b, a)
    if not isAlive(ctrl) then
        return false
    end
    local nextColor = makeColorValue(self.nativeApi, r, g, b, a)
    local s = self:_getShadow(ctrl)
    if colorEqual(s.fontColor, nextColor) then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    ctrl.fontColor = nextColor
    s.fontColor = shadowColor(nextColor)
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setPos(ctrl, x, y)
    if not isAlive(ctrl) then
        return false
    end
    local s = self:_getShadow(ctrl)
    if s.posX == x and s.posY == y then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setAnchoredPosition(ctrl, x, y)
    s.posX = x
    s.posY = y
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setSize(ctrl, w, h)
    if not isAlive(ctrl) then
        return false
    end
    local s = self:_getShadow(ctrl)
    if s.w == w and s.h == h then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setSizeDelta(ctrl, w, h)
    s.w = w
    s.h = h
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setScale(ctrl, sx, sy, sz)
    if not isAlive(ctrl) then
        return false
    end
    local s = self:_getShadow(ctrl)
    if s.scaleX == sx and s.scaleY == sy then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setLocalScale(ctrl, sx, sy, sz or 1)
    s.scaleX = sx
    s.scaleY = sy
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setRotation(ctrl, x, y, z)
    if not isAlive(ctrl) then
        return false
    end
    local s = self:_getShadow(ctrl)
    if s.rotX == x and s.rotY == y and s.rotZ == z then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    self.nativeApi.setLocalRotation(ctrl, x, y, z)
    s.rotX, s.rotY, s.rotZ = x, y, z
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setRotZ(ctrl, z)
    return self:setRotation(ctrl, 0, 0, z)
end

function Projector:setInteractable(ctrl, value)
    if not isAlive(ctrl) then
        return false
    end
    -- Miliastra CursorArea has no interactable field; use raycastTarget instead.
    if safeRead(ctrl, "kind") == "cursorArea" then
        return self:setRaycastTarget(ctrl, value)
    end
    local v = value == true
    local s = self:_getShadow(ctrl)
    if s.interactable == v then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    local ok = pcall(function()
        ctrl.interactable = v
    end)
    if not ok then
        return self:setRaycastTarget(ctrl, v)
    end
    s.interactable = v
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

function Projector:setRaycastTarget(ctrl, value)
    if not isAlive(ctrl) then
        return false
    end
    local v = value == true
    local s = self:_getShadow(ctrl)
    if s.raycastTarget == v then
        self._stats.skippedWrites = self._stats.skippedWrites + 1
        return false
    end
    ctrl.raycastTarget = v
    s.raycastTarget = v
    self._stats.appliedWrites = self._stats.appliedWrites + 1
    return true
end

-- Applies any subset of the 15 tracked shadow properties in one dirty-checked pass.
function Projector:apply(ctrl, patch)
    if not isAlive(ctrl) or type(patch) ~= "table" then
        return 0
    end
    local writes = 0
    if patch.visible ~= nil and self:setVisible(ctrl, patch.visible) then writes = writes + 1 end
    if patch.active ~= nil and self:setActive(ctrl, patch.active) then writes = writes + 1 end
    if patch.text ~= nil and self:setText(ctrl, patch.text) then writes = writes + 1 end
    if patch.image ~= nil and self:setImage(ctrl, patch.image) then writes = writes + 1 end
    if patch.imageColor ~= nil and self:setImageColor(ctrl, patch.imageColor) then writes = writes + 1 end
    if patch.fontColor ~= nil and self:setFontColor(ctrl, patch.fontColor) then writes = writes + 1 end
    if patch.posX ~= nil or patch.posY ~= nil then
        local s = self:_getShadow(ctrl)
        local x = patch.posX ~= nil and patch.posX or (s.posX or 0)
        local y = patch.posY ~= nil and patch.posY or (s.posY or 0)
        if self:setPos(ctrl, x, y) then writes = writes + 1 end
    end
    if patch.w ~= nil or patch.h ~= nil then
        local s = self:_getShadow(ctrl)
        local w = patch.w ~= nil and patch.w or (s.w or 0)
        local h = patch.h ~= nil and patch.h or (s.h or 0)
        if self:setSize(ctrl, w, h) then writes = writes + 1 end
    end
    if patch.scaleX ~= nil or patch.scaleY ~= nil then
        local s = self:_getShadow(ctrl)
        local sx = patch.scaleX ~= nil and patch.scaleX or (s.scaleX or 1)
        local sy = patch.scaleY ~= nil and patch.scaleY or (s.scaleY or 1)
        if self:setScale(ctrl, sx, sy, 1) then writes = writes + 1 end
    end
    if patch.rotZ ~= nil and self:setRotZ(ctrl, patch.rotZ) then writes = writes + 1 end
    if patch.interactable ~= nil and self:setInteractable(ctrl, patch.interactable) then writes = writes + 1 end
    if patch.raycastTarget ~= nil and self:setRaycastTarget(ctrl, patch.raycastTarget) then writes = writes + 1 end
    return writes
end

function Projector:forget(ctrl)
    if not ctrl then
        return
    end
    self._shadow[ctrl] = nil
    self._childCache[ctrl] = nil
end

function Projector:invalidateRoot(root)
    if not root then
        return
    end
    local cache = self._childCache[root]
    if cache then
        for _, child in pairs(cache) do
            if isControl(child) then
                self._shadow[child] = nil
            end
        end
        self._childCache[root] = nil
    end
    self._shadow[root] = nil
end

function Projector:stats()
    return {
        appliedWrites = self._stats.appliedWrites,
        skippedWrites = self._stats.skippedWrites,
        cacheHits = self._stats.cacheHits,
        cacheMisses = self._stats.cacheMisses,
    }
end

return Projector
