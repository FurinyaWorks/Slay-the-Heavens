-- Menu, Character Select, Pause/Exit/Deck Overlay, and Settlement UI View.
-- Pure projection of vm_menu onto REAL compiled content/ui_spec.lua templates & data_art primitives.
-- NEVER mutates domain state directly; submits user input only via dispatchFn.
-- Zero lazy require() calls.

local Session = require("app.session")

local DIRTY = Session.DIRTY
local bitHas = Session.bitHas

local ViewMenu = {}
ViewMenu.__index = ViewMenu

function ViewMenu.new(stageRoot, projector, resourceMgr, dispatchFn)
    assert(stageRoot ~= nil, "ViewMenu.new requires stageRoot")
    assert(type(projector) == "table", "ViewMenu.new requires projector")
    assert(type(resourceMgr) == "table", "ViewMenu.new requires resourceMgr")
    assert(type(dispatchFn) == "function", "ViewMenu.new requires dispatchFn")
    return setmetatable({
        stageRoot = stageRoot,
        projector = projector,
        resourceMgr = resourceMgr,
        dispatch = dispatchFn,
        _bound = setmetatable({}, { __mode = "k" }),
        _mountedCharPortraitKey = nil,
    }, ViewMenu)
end

function ViewMenu:_bindClick(ctrl, handler)
    if not ctrl or self._bound[ctrl] then
        return
    end
    local api = self.projector.nativeApi
    if api and type(api.addCursorListener) == "function" then
        api.addCursorListener(ctrl, "click", handler)
        self._bound[ctrl] = true
    end
end

function ViewMenu:mountMenuPage(vm)
    local rm = self.resourceMgr
    local p = self.projector
    local page = assert(rm:mount({
        id = "PageMenu",
        scope = "page",
        pageId = "PageMenu",
        confirmDestroy = true,
        templateId = "PageMenu",
        parent = self.stageRoot,
    }))

    -- Title background (1,039 primitives) & logo (657 primitives) strictly scoped to PageMenu
    -- so transitioning away or opening Pause overlay in-run NEVER retains Title art.
    local bgHost = p:child(page, "titleBackgroundHost") or page
    assert(rm:mountArt({
        id = "TitleBackground",
        scope = "page",
        pageId = "PageMenu",
        confirmDestroy = true,
        artKey = vm.title.bgArtKey or "title_bg",
        parent = bgHost,
    }))

    local logoHost = p:child(page, "titleLogoHost") or page
    assert(rm:mountArt({
        id = "TitleLogo",
        scope = "page",
        pageId = "PageMenu",
        confirmDestroy = true,
        artKey = vm.title.logoArtKey or "title_logo",
        parent = logoHost,
    }))

    self:_bindClick(p:child(page, "btnStart/hit"), function() self.dispatch("openCharSelect", {}) end)
    self:_bindClick(p:child(page, "btnContinue/hit"), function() self.dispatch("reenterRun", {}) end)
    self:_bindClick(p:child(page, "btnQuit/hit"), function() self.dispatch("openExit", {}) end)
    return page
end

function ViewMenu:mountCharSelectPage(vm)
    local rm = self.resourceMgr
    local p = self.projector
    local page = assert(rm:mount({
        id = "PageCharSelect",
        scope = "page",
        pageId = "PageCharSelect",
        confirmDestroy = true,
        templateId = "PageCharSelect",
        parent = self.stageRoot,
    }))

    -- Mount roster slot icons (Lumine 457 prims; Ineffa 84 prims ONLY when enabled).
    local lumineSlotHost = p:child(page, "rosterBar/slotLumine/slotIconLumine")
    if lumineSlotHost then
        assert(rm:mountArt({
            id = "CharSlotLumine",
            scope = "char_select",
            pageId = "PageCharSelect",
            confirmDestroy = true,
            artKey = vm.charSelect.lumineSlotArtKey or "lumine_slot",
            parent = lumineSlotHost,
        }))
    end

-- @FEATURE_START:ineffaCharacter
    if vm.flags.ineffaCharacter == true and vm.charSelect.ineffaSlotArtKey then
        local ineffaSlotHost = p:child(page, "rosterBar/slotIneffa/slotIconIneffa")
        if ineffaSlotHost then
            assert(rm:mountArt({
                id = "CharSlotIneffa",
                scope = "char_select",
                pageId = "PageCharSelect",
                confirmDestroy = true,
                artKey = vm.charSelect.ineffaSlotArtKey,
                parent = ineffaSlotHost,
            }))
        end
    end
-- @FEATURE_END:ineffaCharacter

    self._mountedCharPortraitKey = nil
    self:_syncCharSelectPortrait(page, vm)

    self.selectionSettings = vm.charSelect
    for name, delta in pairs({ btnDec = -1, btnInc = 1 }) do
        self:_bindClick(p:child(page, "ascensionBar/" .. name .. "/hit"), function()
            self.dispatch("setAscension", { ascension = math.max(0, math.min(14, self.selectionSettings.ascension + delta)) })
        end)
    end
    self:_bindClick(p:child(page, "ascensionBar/btnToggle/hit"), function()
        self.dispatch("setAscension", { ascension = self.selectionSettings.ascension == 0 and 1 or 0 })
    end)
    self:_bindClick(p:child(page, "seedBar/btnReroll/hit"), function()
        local last = tonumber(self.selectionSettings.seed) or 1
        self.dispatch("setSeed", { seed = math.floor(last % 9999999) + 1 })
    end)
    self:_bindClick(p:child(page, "btnConfirm/hit"), function() self.dispatch("startRun", { openingBlessing = true }) end)
    self:_bindClick(p:child(page, "btnBack/hit"), function() self.dispatch("returnToMenu", {}) end)
    self:_bindClick(p:child(page, "rosterBar/slotLumine/hit"), function() self.dispatch("selectCharacter", { characterId = "geo_traveler" }) end)
-- @FEATURE_START:ineffaCharacter
    self:_bindClick(p:child(page, "rosterBar/slotIneffa/hit"), function() self.dispatch("selectCharacter", { characterId = "ineffa" }) end)
-- @FEATURE_END:ineffaCharacter
    return page
end

function ViewMenu:_syncCharSelectPortrait(page, vm)
    local desiredKey = vm.charSelect.selectedPortrait
    if self._mountedCharPortraitKey == desiredKey and self.resourceMgr:get("CharSelectPortrait") then
        return
    end
    -- Retire previous selection foreground before mounting new one.
    self.resourceMgr:retire("CharSelectPortrait")
    if self.resourceMgr:owned("CharSelectPortrait") == 0 then
        local portraitHost = self.projector:child(page, "selectionArtHost") or page
        assert(self.resourceMgr:mountArt({
            id = "CharSelectPortrait",
            scope = "char_select",
            pageId = "PageCharSelect",
            confirmDestroy = true,
            artKey = desiredKey,
            parent = portraitHost,
        }))
        self._mountedCharPortraitKey = desiredKey
    end
end

function ViewMenu:mountSettledPage()
    local rm = self.resourceMgr
    local p = self.projector
    -- Reuse compiled PageNode shell template for run settlement & error recovery.
    local page = assert(rm:mount({
        id = "PageSettled",
        scope = "page",
        pageId = "PageSettled",
        confirmDestroy = true,
        templateId = "PageNode",
        parent = self.stageRoot,
    }))
    self:_bindClick(p:child(page, "contentPanel/btnSkip/hit"), function() self.dispatch("returnToMenu", {}) end)
    self:_bindClick(p:child(page, "contentPanel/btnProceed/hit"), function()
        if self.settlementAction then self.dispatch(self.settlementAction, {}) end
    end)
    return page
end

function ViewMenu:_projectMenuPage(vm)
    local page = self.resourceMgr:get("PageMenu")
    if not page then
        return
    end
    local p = self.projector
    p:setVisible(page, true)
    p:setInteractable(p:child(page, "btnStart/hit"), vm.title.canStart)
    p:setVisible(p:child(page, "btnContinue"), vm.hasActiveRun)
    p:setInteractable(p:child(page, "btnContinue/hit"), vm.title.canContinue)
    p:setText(p:child(page, "versionText"), "Reborn v1 · " .. tostring(vm.qualityTier))
end

function ViewMenu:_projectCharSelectPage(vm)
    local page = self.resourceMgr:get("PageCharSelect")
    if not page then
        return
    end
    self:_syncCharSelectPortrait(page, vm)
    local p = self.projector
    p:setVisible(page, true)
    local isIneffa = false
-- @FEATURE_START:ineffaCharacter
    isIneffa = vm.charSelect.selectedId == "ineffa"
-- @FEATURE_END:ineffaCharacter
    local portrait = p:child(page, "selectionArtHost")
    local zoom = isIneffa and 1.8 or 12
    p:setPos(portrait, isIneffa and -440 or 260, isIneffa and -375 or -445)
    p:setScale(portrait, zoom, zoom, 1)
    self.selectionSettings = vm.charSelect
    p:setText(p:child(page, "detailPanel/goldValue"), "金币 " .. tostring(vm.charSelect.startingGold))
    p:setText(p:child(page, "detailPanel/relicBox/relicName"), "初始遗物 · " .. vm.charSelect.relicName)
    p:setText(p:child(page, "detailPanel/relicBox/relicDesc"), vm.charSelect.relicDescription)
    p:setText(p:child(page, "ascensionBar/descText"), vm.charSelect.ascension == 0 and "标准难度" or "进阶挑战")
    p:setText(p:child(page, "detailPanel/charName"), vm.charSelect.selectedName)
    p:setText(p:child(page, "detailPanel/charRole"), vm.charSelect.selectedTitle or "")
    p:setText(p:child(page, "detailPanel/hpValue"), "生命 " .. tostring(vm.charSelect.selectedMaxHp or 80))
    p:setText(p:child(page, "ascensionBar/levelText"), "A" .. tostring(vm.charSelect.ascension) .. " / 14")
    p:setText(p:child(page, "seedBar/seedValue"), tostring(vm.charSelect.seed))
-- @FEATURE_START:ineffaCharacter
    local ineffaSlot = p:child(page, "rosterBar/slotIneffa")
    if ineffaSlot then
        local selected = vm.charSelect.selectedId == "ineffa"
        p:setText(p:child(page, "detailPanel/charLore"), selected and "激发充能球，以雷电和精密机关对抗高塔中的敌人。"
            or "以磐岩与烈焰之势直面高塔。")
        p:setImageColor(p:child(page, "worldBase"), selected and 0.11 or 0.22, selected and 0.18 or 0.06, selected and 0.23 or 0.05, 1)
        p:setImageColor(p:child(page, "worldMist"), selected and 0.25 or 0.90, selected and 0.75 or 0.53, selected and 0.77 or 0.24, 0.82)
        p:setImageColor(p:child(page, "worldShard"), selected and 0.23 or 0.56, selected and 0.40 or 0.21, selected and 0.46 or 0.09, 1)
        p:setImageColor(p:child(page, "worldRim"), selected and 0.37 or 0.80, selected and 0.54 or 0.35, selected and 0.55 or 0.14, 1)
        p:setImageColor(p:child(page, "emberSweep"), selected and 0.20 or 0.82, selected and 0.54 or 0.35, selected and 0.59 or 0.10, 1)
        p:setImageColor(p:child(page, "emberStreak"), selected and 0.11 or 0.34, selected and 0.24 or 0.09, selected and 0.30 or 0.07, 1)
        p:setImageColor(p:child(page, "emberTip"), selected and 0.09 or 0.31, selected and 0.22 or 0.08, selected and 0.27 or 0.07, 1)
        local gold, dim = {r=0.95,g=0.80,b=0.53,a=1}, {r=0.29,g=0.23,b=0.26,a=1}
        p:setImageColor(p:child(page, "rosterBar/slotLumine/border"), selected and dim or gold)
        p:setImageColor(p:child(ineffaSlot, "border"), selected and gold or dim)
        p:setVisible(ineffaSlot, vm.flags.ineffaCharacter == true)
        p:setInteractable(p:child(ineffaSlot, "hit"), vm.flags.ineffaCharacter == true)
    end
-- @FEATURE_END:ineffaCharacter
end

function ViewMenu:_projectSettledPage(vm)
    local page = self.resourceMgr:get("PageSettled")
    if not page then
        return
    end
    local p = self.projector
    p:setVisible(page, true)
    local titleText = "结算中"
    if vm.settlement.state == "saving" then
        titleText = "保存进度中..."
    elseif vm.settlement.state == "settling" then
        titleText = "提交结算中..."
    elseif vm.settlement.state == "settled" then
        titleText = vm.settlement.victory and "凯旋胜利" or "冒险结束"
    elseif vm.settlement.state == "error" then
        titleText = "结算异常"
    end
    p:setText(p:child(page, "contentPanel/roomBadge"), "结算")
    p:setText(p:child(page, "contentPanel/roomTitle"), titleText)
    p:setText(p:child(page, "contentPanel/roomBody"), vm.settlement.error or ("第 " .. tostring(vm.settlement.act) .. " 幕 · 层数 " .. tostring(vm.settlement.floor) .. " · 得分 " .. tostring(vm.settlement.score)))
    p:setText(p:child(page, "contentPanel/statusText"), "状态: " .. tostring(vm.settlement.state))
    local canRetry = vm.settlement.canRetry
    local canProceed = canRetry or vm.settlement.canReturnMenu
    self.settlementAction = canRetry and "retrySettlement" or (canProceed and "returnToMenu" or nil)
    p:setText(p:child(page, "contentPanel/btnSkip/label"), "返回主菜单")
    p:setVisible(p:child(page, "contentPanel/btnSkip"), vm.settlement.canCancel)
    p:setInteractable(p:child(page, "contentPanel/btnSkip/hit"), vm.settlement.canCancel)
    p:setText(p:child(page, "contentPanel/btnProceed/label"), canRetry and "重试结算" or "返回主菜单")
    p:setVisible(p:child(page, "contentPanel/btnProceed"), canProceed)
    p:setInteractable(p:child(page, "contentPanel/btnProceed/hit"), canProceed)
end

function ViewMenu:_projectOverlays(vm)
    local rm = self.resourceMgr
    local p = self.projector

    local showPause = vm.pause.visible
    if vm.screen == "battle" and (vm.exit.visible or showPause) then
        -- Replace the pause dialog with its confirmation before allocating the other panel.
        local outgoing = vm.exit.visible and "OverlayPause" or "OverlayExit"
        if rm:owned(outgoing) > 0 and not rm:closeOverlay(outgoing) then return false end
        showPause = showPause and not vm.exit.visible
    end
    -- Pause overlay: mounts ONLY lightweight OverlayPause (<= 30 controls), NEVER Title art.
    -- Closing pause immediately destroys OverlayPause (Zero Pause Retention).
    -- Settings controls (BGM/SFX/Quality Tier A/B/C) live directly inside OverlayPause.
    if showPause then
        self._pauseSettingsOpen = vm.pause.settingsOpen == true
        self._pauseTier = vm.pause.qualityTier or "A"
        self._pauseBgm = vm.pause.bgmVolume or 1.0
        self._pauseSfx = vm.pause.sfxVolume or 1.0

        local overlay = rm:get("OverlayPause")
        if not overlay then
            overlay = rm:openOverlay("OverlayPause", "OverlayPause", self.stageRoot)
            if overlay then
                self:_bindClick(p:child(overlay, "btnResume/hit"), function()
                    self.dispatch("togglePause", { open = false })
                end)
                self:_bindClick(p:child(overlay, "btnBgm/hit"), function()
                    local nextBgm = self._pauseBgm > 0 and 0.0 or 1.0
                    self.dispatch("setAudioVolume", { kind = "bgm", val = nextBgm })
                end)
                self:_bindClick(p:child(overlay, "btnSfx/hit"), function()
                    local nextSfx = self._pauseSfx > 0 and 0.0 or 1.0
                    self.dispatch("setAudioVolume", { kind = "sfx", val = nextSfx })
                end)
                self:_bindClick(p:child(overlay, "btnTierA/hit"), function()
                    self.dispatch("setQualityTier", { tier = "A" })
                end)
                self:_bindClick(p:child(overlay, "btnTierB/hit"), function()
                    self.dispatch("setQualityTier", { tier = "B" })
                end)
                self:_bindClick(p:child(overlay, "btnTierC/hit"), function()
                    self.dispatch("setQualityTier", { tier = "C" })
                end)
                self:_bindClick(p:child(overlay, "btnAudio/hit"), function()
                    self.dispatch("openSettings", {})
                end)
                self:_bindClick(p:child(overlay, "btnAbandon/hit"), function()
                    self.dispatch("openExit", {})
                end)
                self:_bindClick(p:child(overlay, "btnTitle/hit"), function()
                    self.dispatch("returnToMenu", {})
                end)
            end
        end
        if overlay then
            p:setVisible(overlay, true)
            if not vm.pause.settingsOpen then
                p:setText(p:child(overlay, "title"), "游戏暂停 · 画质 " .. tostring(vm.pause.qualityTier))
                local bgmPct = math.floor((vm.pause.bgmVolume or 0) * 100 + 0.5)
                local sfxPct = math.floor((vm.pause.sfxVolume or 0) * 100 + 0.5)
                local btnBgmLbl = p:child(overlay, "btnBgm/label")
                if btnBgmLbl then
                    p:setText(btnBgmLbl, (vm.pause.muted or bgmPct == 0) and "音乐：关闭" or ("音乐：" .. tostring(bgmPct) .. "%"))
                end
                local btnSfxLbl = p:child(overlay, "btnSfx/label")
                if btnSfxLbl then
                    p:setText(btnSfxLbl, (vm.pause.muted or sfxPct == 0) and "音效：关闭" or ("音效：" .. tostring(sfxPct) .. "%"))
                end
            end
            p:setInteractable(p:child(overlay, "btnResume/hit"), vm.pause.canResume)
            p:setInteractable(p:child(overlay, "btnAbandon/hit"), vm.pause.canOpenExit)
        end
    elseif rm:owned("OverlayPause") > 0 then
        self._pauseSettingsOpen = false
        rm:closeOverlay("OverlayPause")
    end

    -- Exit overlay: lightweight dialog (17 controls) destroyed immediately on cancel/confirm.
    if vm.exit.visible then
        local overlay = rm:get("OverlayExit")
        if not overlay then
            overlay = rm:openOverlay("OverlayExit", "OverlayExit", self.stageRoot)
            if overlay then
                self:_bindClick(p:child(overlay, "btnConfirm/hit"), function() self.dispatch("confirmExit", {}) end)
                self:_bindClick(p:child(overlay, "btnCancel/hit"), function() self.dispatch("cancelExit", {}) end)
            end
        end
        if overlay then
            p:setVisible(overlay, true)
            local statusText = vm.exit.isSaving and "正在保存..." or (vm.exit.error or "确认离开并结算当前冒险？")
            p:setText(p:child(overlay, "message"), statusText)
            p:setInteractable(p:child(overlay, "btnConfirm/hit"), vm.exit.canConfirm)
            p:setInteractable(p:child(overlay, "btnCancel/hit"), vm.exit.canCancel)
        end
    elseif rm:owned("OverlayExit") > 0 then
        rm:closeOverlay("OverlayExit")
    end
end

function ViewMenu:render(vm, dirtyMask)
    local mask = dirtyMask or DIRTY.ALL
    if bitHas(mask, DIRTY.MENU) then
        if vm.screen == "menu" then
            self:_projectMenuPage(vm)
        elseif vm.screen == "char_select" then
            self:_projectCharSelectPage(vm)
        elseif vm.screen == "settled" then
            self:_projectSettledPage(vm)
        end
    end
    if bitHas(mask, DIRTY.OVERLAY) or bitHas(mask, DIRTY.MENU) or bitHas(mask, DIRTY.SETTINGS) then
        return self:_projectOverlays(vm)
    end
end

return ViewMenu
