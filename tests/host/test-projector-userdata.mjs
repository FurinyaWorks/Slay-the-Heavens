#!/usr/bin/env node
// Live Miliastra Runtime Contract & Userdata Projector Verification Suite.
// Exercises:
//   1. Real Lua 5.3 `userdata` controls (via Fengari lua_newuserdata) whose __index throws
//      on mock-only properties (kind, imageId, anchoredPositionX, sizeDeltaX, localScaleX,
//      rotation, interactable) against src/lua/ui/projector.lua.
//   2. Auto-installation of _G.OnStart / _G.OnUpdate / _G.OnDestroy when _G.game ~= nil.
//   3. Strict 2-arg numeric prefabId contract on game.InstantiateClientUIControl(prefabId, parent).
//   4. BGM ServerSignal ("ABYSS_BGM_*") & SFX PlayAudio2D error surfacing (no silent swallowing).
//   5. ResourceMgr partial-art orphan retirement, bounded destroy retry diagnostics, rollback
//      failure lastError surfacing, and Entry.destroy() deferred trace retention.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const ROOT = resolve(import.meta.dirname, '..', '..');

function runLuaWithUserdataFactory(script, { contentDir = resolve(ROOT, 'build/reborn/lua') } = {}) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);

  // Register a real Lua 5.3 userdata factory: MAKE_USERDATA(mt) -> userdata with metatable mt
  lua.lua_pushjsfunction(L, state => {
    lua.lua_newuserdata(state, 0);
    if (lua.lua_istable(state, 1)) {
      lua.lua_pushvalue(state, 1);
      lua.lua_setmetatable(state, -2);
    }
    return 1;
  });
  lua.lua_setglobal(L, to_luastring('MAKE_USERDATA'));

  const luaPath = `${contentDir.replaceAll('\\', '/')}/?.lua;${resolve(ROOT, 'src/lua').replaceAll('\\', '/')}/?.lua`;
  const setup = `package.path = ${JSON.stringify(luaPath)}\n`;
  if (lauxlib.luaL_dostring(L, to_luastring(setup + script)) !== lua.LUA_OK) {
    const err = to_jsstring(lua.lua_tostring(L, -1));
    throw new Error(`Lua contract test failed:\n${err}`);
  }
}

// Normalized art rows and theme swatches share one byte-valued native boundary.
runLuaWithUserdataFactory(`
local Native = require("platform.native_api")
local Projector = require("ui.projector")
local function pack(r, g, b, a)
    return ((a * 256.0 + r) * 256 + g) * 256 + b
end
for _, ctor in ipairs({pack, {FromRGBA = pack}}) do
    local api = Native.new({env = {Color = ctor}})
    local projector, object = Projector.new(api), {}
    assert(api.color(0, 0, 0, 0) == 0)
    assert(api.color(1, 1, 1) == 4294967295.0)
    assert(projector:setImageColor(object, {r=1, g=0.5, b=0, a=0.5}))
    assert(object.imageColor == pack(255, 128, 0, 128))
    assert(not projector:setImageColor(object, 1, 0.5, 0, 0.5))
    assert(projector:setFontColor(object, 0, 0, 0, 0))
    assert(not projector:setFontColor(object, {r=0, g=0, b=0, a=0}))
end
`)

// 1. Userdata Projector & CursorArea Fallback Test
runLuaWithUserdataFactory(`
local Projector = require("ui.projector")

local function makeStrictUserdataControl(opts)
    opts = opts or {}
    local state = {
        alive = true,
        children = {},
        calls = {},
        props = {},
        throwOnInteractable = opts.throwOnInteractable == true,
    }
    local methods = {
        GetChild = function(_, name)
            state.calls.GetChild = (state.calls.GetChild or 0) + 1
            return state.children[name]
        end,
        SetVisible = function(_, v)
            state.calls.SetVisible = (state.calls.SetVisible or 0) + 1
            state.props.visible = v
        end,
        SetActive = function(_, v)
            state.calls.SetActive = (state.calls.SetActive or 0) + 1
            state.props.active = v
        end,
        SetImage = function(_, src, id)
            state.calls.SetImage = (state.calls.SetImage or 0) + 1
            state.props.image = { src, id }
        end,
        SetAnchoredPosition = function(_, x, y)
            state.calls.SetAnchoredPosition = (state.calls.SetAnchoredPosition or 0) + 1
            state.props.pos = { x, y }
        end,
        SetSizeDelta = function(_, w, h)
            state.calls.SetSizeDelta = (state.calls.SetSizeDelta or 0) + 1
            state.props.size = { w, h }
        end,
        SetLocalScale = function(_, sx, sy, sz)
            state.calls.SetLocalScale = (state.calls.SetLocalScale or 0) + 1
            state.props.scale = { sx, sy, sz }
        end,
        SetLocalRotation = function(_, rx, ry, rz)
            state.calls.SetLocalRotation = (state.calls.SetLocalRotation or 0) + 1
            state.props.rot = { rx, ry, rz }
        end,
    }
    local mt = {
        __index = function(_, key)
            if key == "alive" then return state.alive end
            if methods[key] then return methods[key] end
            -- Simulate strict C#/Miliastra userdata throwing on mock-only properties!
            error("Miliastra userdata has no readable property: " .. tostring(key), 0)
        end,
        __newindex = function(_, key, val)
            if key == "interactable" and state.throwOnInteractable then
                error("CursorArea userdata has no interactable property", 0)
            end
            if key == "text" or key == "imageColor" or key == "fontColor" or key == "interactable" or key == "raycastTarget" then
                state.props[key] = val
                state.calls["write_" .. key] = (state.calls["write_" .. key] or 0) + 1
                return
            end
            error("Miliastra userdata has no writable property: " .. tostring(key), 0)
        end,
    }
    local ud = MAKE_USERDATA(mt)
    assert(type(ud) == "userdata", "expected real Lua userdata, got " .. type(ud))
    return ud, state
end

local root, rootState = makeStrictUserdataControl()
local panel, panelState = makeStrictUserdataControl()
local label, labelState = makeStrictUserdataControl()
local cursorArea, cursorState = makeStrictUserdataControl({ throwOnInteractable = true })
rootState.children.panel = panel
panelState.children.label = label
panelState.children.hit = cursorArea

local api = {
    setVisible = function(c, v) return c:SetVisible(v) end,
    setActive = function(c, v) return c:SetActive(v) end,
    setImage = function(c, id) return c:SetImage("static", id) end,
    setAnchoredPosition = function(c, x, y) return c:SetAnchoredPosition(x, y) end,
    setSizeDelta = function(c, w, h) return c:SetSizeDelta(w, h) end,
    setLocalScale = function(c, sx, sy, sz) return c:SetLocalScale(sx, sy, sz) end,
    setLocalRotation = function(c, rx, ry, rz) return c:SetLocalRotation(rx, ry, rz) end,
    color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
}

local proj = Projector.new(api)

-- Child lookup & cache hit on userdata
local foundLabel = proj:child(root, "panel/label")
assert(foundLabel == label, "child lookup failed on userdata")
assert(proj:child(root, "panel/label") == label, "cached child lookup failed")
assert(rootState.calls.GetChild == 1, "expected 1 GetChild call due to caching")

-- Dirty-checked projection on strict userdata (must never crash on missing mock properties)
assert(proj:setVisible(label, true) == true)
assert(proj:setVisible(label, true) == false, "duplicate setVisible must be skipped")
assert(labelState.calls.SetVisible == 1)

assert(proj:setActive(label, true) == true)
assert(proj:setActive(label, true) == false)

assert(proj:setText(label, "HP 80/80") == true)
assert(proj:setText(label, "HP 80/80") == false)
assert(labelState.props.text == "HP 80/80" and labelState.calls.write_text == 1)

assert(proj:setImage(label, 100001) == true)
assert(proj:setImage(label, 100001) == false)

assert(proj:setImageColor(label, 1, 0.5, 0.2, 1) == true)
assert(proj:setImageColor(label, 1, 0.5, 0.2, 1) == false)

assert(proj:setFontColor(label, 0.9, 0.9, 0.9, 1) == true)
assert(proj:setFontColor(label, 0.9, 0.9, 0.9, 1) == false)

assert(proj:setPos(label, 12, -34) == true)
assert(proj:setPos(label, 12, -34) == false)

assert(proj:setSize(label, 200, 48) == true)
assert(proj:setSize(label, 200, 48) == false)

assert(proj:setScale(label, 1.2, 1.2, 1) == true)
assert(proj:setScale(label, 1.2, 1.2, 1) == false)

assert(proj:setRotZ(label, 15) == true)
assert(proj:setRotZ(label, 15) == false)

-- CursorArea userdata without interactable falls back cleanly to raycastTarget
local foundHit = proj:child(root, "panel/hit")
assert(foundHit == cursorArea)
assert(proj:setInteractable(cursorArea, false) == true)
assert(cursorState.props.raycastTarget == false)
assert(proj:setInteractable(cursorArea, false) == false)

-- Dead userdata control is safely rejected
labelState.alive = false
assert(proj:setVisible(label, false) == false)
proj:invalidateRoot(root)
`);

// 2. Live Miliastra Globals Auto-Install, 2-Arg PrefabId Contract, BGM ServerSignal, SFX Error Surfacing,
//    ResourceMgr Orphan/Retry/Rollback Safety, and Entry.destroy() Deferred Trace
runLuaWithUserdataFactory(`
local MockHost = require("platform.mock_host")
local UiSpec = require("content.ui_spec")
local NativeApi = require("platform.native_api")
local ResourceMgr = require("ui.resource_mgr")

-- Verify 2-arg numeric prefabId contract on game.InstantiateClientUIControl
local host = MockHost.new({ uiSpec = UiSpec })
local origInst = host.env.game.InstantiateClientUIControl
local observedArgCounts = {}
local observedPrefabTypes = {}
host.env.game.InstantiateClientUIControl = function(...)
    local n = select("#", ...)
    local a1, a2 = ...
    observedArgCounts[#observedArgCounts + 1] = n
    observedPrefabTypes[#observedPrefabTypes + 1] = type(a1)
    assert(n == 2, "InstantiateClientUIControl must receive exactly 2 args, got " .. tostring(n))
    assert(type(a1) == "number" and a1 >= 10001, "first arg must be numeric prefabId >= 10001, got " .. tostring(a1))
    return origInst(a1, a2)
end

-- Auto-install OnStart/OnUpdate/OnDestroy when _G.game ~= nil
_G.game = host.env.game
_G.Enum = host.env.Enum
_G.Color = host.env.Color
_G.script = host.env.script

local Entry = require("platform.entry")
assert(type(_G.OnStart) == "function", "OnStart must auto-install when _G.game ~= nil")
assert(type(_G.OnUpdate) == "function", "OnUpdate must auto-install when _G.game ~= nil")
assert(type(_G.OnDestroy) == "function", "OnDestroy must auto-install when _G.game ~= nil")

local ctrl, sess = _G.OnStart()
assert(ctrl ~= nil and sess ~= nil)
assert(#observedArgCounts > 0, "expected InstantiateClientUIControl calls on start")

-- Verify BGM ServerSignal & SFX PlayAudio2D via NativeApi
local api = NativeApi.new({ env = host.env })
local okBgm, sigBgm = api.playBgm("boss")
assert(okBgm == true and sigBgm == "ABYSS_BGM_BOSS" and host.currentBgm == 10140)
local okStop, sigStop = api.stopBgm()
assert(okStop == true and sigStop == "ABYSS_BGM_STOP" and host.currentBgm == nil)
assert(api.playSfx(40305) >= 1 and host.audioLog[#host.audioLog] == 40305)

-- Verify stopBgm & playSfx surface errors instead of silently returning true when APIs missing
local brokenApi = NativeApi.new({ env = { game = {} } })
local okStopFail = pcall(brokenApi.stopBgm)
assert(okStopFail == false, "stopBgm must error when ServerSignal is unavailable")
local okSfxFail = pcall(brokenApi.playSfx, 40305)
assert(okSfxFail == false, "playSfx must error when PlayAudio2D is unavailable")

-- Verify Entry.destroy() preserves deferred destroy error trace instead of silently dropping
host:injectDestroyDeferral(2)
local okDestroy1, errDestroy1 = _G.OnDestroy()
assert(okDestroy1 == false and type(errDestroy1) == "string" and errDestroy1:find("controller_destroy_deferred", 1, true) ~= nil,
    "expected deferred destroy error, got ok=" .. tostring(okDestroy1) .. " err=" .. tostring(errDestroy1))
assert(Entry.getLastDestroyError() == errDestroy1)
assert(Entry.getPendingDestroy() ~= nil)
-- Retry destroy until clear
local okDestroy2 = _G.OnDestroy()
local okDestroy3 = okDestroy2 or _G.OnDestroy()
assert(okDestroy3 == true and Entry.getPendingDestroy() == nil and Entry.getLastDestroyError() == nil)

-- Verify ResourceMgr partial-art orphan retirement & bounded destroy retry diagnostics
local rm = ResourceMgr.new(api, nil)
-- Force failure during art tree instantiation AND defer cleanup destroy
local failHost = MockHost.new({ uiSpec = UiSpec })
local failApi = NativeApi.new({ env = failHost.env })
local rmFail = ResourceMgr.new(failApi, nil)
local stage = failHost.root:GetChild("stage")
-- Allow ArtGroup60 root + 1st batch container, fail on first primitive, and defer cleanup destroy
local calls = 0
local baseInst = failApi.instantiate
failApi.instantiate = function(tpl, parent)
    calls = calls + 1
    if calls == 3 then
        error("simulated_mid_art_oom", 0)
    end
    return baseInst(tpl, parent)
end
failHost:injectDestroyDeferral(100)
local artCtrl, artErr = rmFail:mountArt({
    id = "TestOrphanArt",
    scope = "page",
    artKey = "title_logo",
    parent = stage,
})
assert(artCtrl == nil and tostring(artErr):find("simulated_mid_art_oom", 1, true) ~= nil)
assert(rmFail:totalOwned() == 1, "failed partial art cleanup must enqueue into _retiring instead of leaking")
assert(rmFail:lastError() ~= nil and #rmFail:destroyErrors() >= 1)

-- Advance past MAX_DESTROY_RETRIES so bounded retry halts with explicit diagnostic error
for _ = 1, ResourceMgr.MAX_DESTROY_RETRIES + 2 do
    rmFail:update(ResourceMgr.RETRY_INTERVAL)
end
assert(rmFail:hasPendingWork() == false, "bounded destroy retry must stop looping after MAX_DESTROY_RETRIES")
assert(tostring(rmFail:lastError()):find("destroy_retry_exhausted", 1, true) ~= nil,
    "expected destroy_retry_exhausted diagnostic, got " .. tostring(rmFail:lastError()))

-- Verify rollback failure records explicit lastError and surfaces (false, err)
local rbHost = MockHost.new({ uiSpec = UiSpec })
local rbApi = NativeApi.new({ env = rbHost.env })
local rmRb = ResourceMgr.new(rbApi, nil)
local rbStage = rbHost.root:GetChild("stage")
rbHost:injectInstantiateFailure(2, "double_oom")
local okSw, errSw = rmRb:switchQualityTier("B", { { id = "card_1", parent = rbStage } })
assert(okSw == false and tostring(errSw):find("rollback_failed", 1, true) ~= nil,
    "expected rollback_failed error, got " .. tostring(errSw))
assert(rmRb:lastError() == errSw)
`);

console.log('[reborn:projector-userdata] PASS | userdata Projector + live globals + 2-arg prefabId + BGM/SFX signals + ResourceMgr/Entry safety verified');

runLuaWithUserdataFactory(`
local Mock = require("platform.mock_host")
local spec = require("content.ui_spec")
local Entry = require("platform.entry")
local host = Mock.new({uiSpec=spec})
local ctrl, session = Entry.start({env=host.env})
local rm, p = ctrl.resourceMgr, ctrl.projector
local cover = ctrl.cover
local function click(root,path) p:child(root,path).listeners.click() end
assert(ctrl.coverPhase=="in" and rm:get("PageMenu"))
Entry.update(0.23)
click(rm:get("PageMenu"),"btnStart/hit")
assert(ctrl.coverPhase=="out" and session.screen=="char_select" and rm:activePage()=="PageMenu")
Entry.update(0.07)
assert(p:child(cover,"veil").imageColor.a > 0.4 and p:child(cover,"veil").imageColor.a < 0.6)
Entry.update(0.07)
assert(ctrl.coverPhase=="in" and rm:activePage()=="PageCharSelect")
Entry.update(0.22)
assert(not ctrl.coverPhase and not cover.visible)
click(rm:get("PageCharSelect"),"btnBack/hit")
host:injectInstantiateFailure(1, "failed cover probe")
Entry.update(0.15)
assert(ctrl.coverPhase=="failed" and not rm:activePage() and p:child(cover,"retry").visible)
click(cover,"blocker")
Entry.update(0.01)
assert(ctrl.coverPhase=="in" and rm:get("PageMenu"))
Entry.update(0.23)
click(rm:get("PageMenu"),"btnStart/hit")
host:injectDestroyDeferral(2)
Entry.update(0.15)
assert(ctrl.coverPhase=="waiting" and rm:hasPendingTransition() and not rm:get("PageCharSelect"))
Entry.update(0.1)
assert(ctrl.coverPhase=="waiting")
Entry.update(0.25)
assert(ctrl.coverPhase=="in" and rm:get("PageCharSelect"))
-- A later authoritative route must cancel the old reveal without replaying its mount.
assert(ctrl:dispatch("returnToMenu", {}))
assert(not ctrl.coverPhase and rm:activePage()=="PageMenu")
click(rm:get("PageMenu"),"btnStart/hit")
assert(ctrl.coverPhase=="out")
assert(Entry.destroy())
assert(not cover.visible and not ctrl.coverPhase)
assert(p:child(cover,"blocker").listeners.click==nil)
host:injectInstantiateFailure(1, "failed on reentry")
local second = Entry.start({env=host.env})
assert(second.coverPhase=="failed")
click(cover,"blocker")
Entry.update(0.01)
assert(second.coverPhase=="in" and second.resourceMgr:get("PageMenu"))
local reconnected = Entry.start({env=host.env})
assert(second.destroyed and second.resourceMgr:totalOwned()==0)
assert(reconnected.coverPhase=="in" and reconnected.resourceMgr:get("PageMenu"))
assert(Entry.destroy())
assert(p:child(cover,"blocker").listeners.click==nil)
`);
