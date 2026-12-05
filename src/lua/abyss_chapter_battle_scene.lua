local M = {}

local TWO_PI = math.pi * 2
local TIER_A_STEP = 1 / 12
local TIER_B_STEP = 0.1

function M.ready(material)
    if not material.wanted then return false, nil, 'chapter:waiting' end
    local ready, reason, cursor = material:ready()
    return ready, reason, 'chapter:' .. tostring(cursor)
end

function M.retryRelease(material, updates)
    if not material or material.wanted or not material.dirty then return 0 end
    if updates < 14 then return updates + 1 end
    return 0, material:release()
end

local function isBasicShape(image)
    return image >= 100001 and image <= 100006
end

local function normalizeMood(mood)
    if mood == 'boss' then return 'boss' end
    if mood == 'elite' then return 'elite' end
    return 'normal'
end

local function actIndex(chapter)
    if chapter == 'act2_collector' or chapter == 2 then return 2 end
    if type(chapter) == 'number' and chapter >= 3 then return 3 end
    return 1
end

local function clampByte(v)
    local n = math.floor(v + 0.5)
    if n < 0 then return 0 end
    if n > 255 then return 255 end
    return n
end

local function imageModeFor(row, platform)
    if row[16] == 0 and platform.imageTypes and platform.imageTypes.basic ~= nil then
        return platform.imageTypes.basic
    end
    return platform.imageTypes and platform.imageTypes.stretch
end

local function paint(control, row, platform)
    local basicShape = isBasicShape(row[1])
    assert(isBasicShape(control.imageId) == basicShape, 'chapter scene renderer family differs')
    assert(control:SetImage(platform.imageSource, row[1]) ~= false)
    if not basicShape then
        local mode = imageModeFor(row, platform)
        control.imageType = mode
        assert(control.imageType == mode, 'chapter scene image mode rejected')
    end
    assert(control:SetPivot(row[6], row[7]) ~= false)
    assert(control:SetLocalScale(row[8], row[9], 1) ~= false)
    assert(control:SetLocalRotation(0, 0, row[10]) ~= false)
    assert(control:SetSizeDelta(row[4], row[5]) ~= false)
    assert(control:SetAnchoredPosition(row[2], row[3]) ~= false)
    control.imageColor = platform.color(row[12], row[13], row[14], row[15])
    local masked = row[11] == 1
    control.enableMask = masked
    if masked then
        assert(control:SetFillHorizontal(platform.imageFillRight, .5) ~= false)
    else
        assert(control:SetFillUnused() ~= false)
    end
end

local function slotControl(host, slotIndex, batchSize, parts)
    local b = 1 + math.floor((slotIndex - 1) / batchSize)
    local batchName = parts and parts[b] and parts[b].name or ('paintBatch' .. b)
    local batch = host:GetChild(batchName)
    if not batch then return nil end
    return batch:GetChild('paintSlot' .. slotIndex)
end

local function paintChapter(host, rows, size, batchSize, platform, parts)
    for first = 1, size, batchSize do
        local b = 1 + math.floor((first - 1) / batchSize)
        local name = parts and parts[b].name or ('paintBatch' .. b)
        local batch = assert(host:GetChild(name))
        for index = first, math.min(size, first + batchSize - 1) do
            local control = assert(batch:GetChild('paintSlot' .. index))
            local row = rows[index]
            if row then paint(control, row, platform) end
            assert(control:SetVisible(row and true or false) ~= false)
        end
    end
end

local function sceneData()
    return require('abyss_chapter_battle_scene_data')
end

local function resolveRows(data, key)
    if key == 'act2_collector' then
        if data.collectorChanges and not data.rows[3] then
            local collector = {table.unpack(data.rows[2])}
            for _, change in ipairs(data.collectorChanges) do collector[change[1]] = change[2] end
            data.rows[3] = collector
        end
        return data.rows and (data.rows.act2_collector or data.rows[3]), 'act2_collector'
    end
    if type(key) == 'number' and key >= 3 then
        local rows = data.actRows and data.actRows[key]
        if type(rows) ~= 'table' then
            rows = data.rows and data.rows['act' .. key]
        end
        if type(rows) == 'table' then return rows, key end
        return data.rows and data.rows[2], 2
    end
    return data.rows and data.rows[key], key
end

local function mountChapter(material)
    if not material.wanted and material.dirty and not material:release() then return false end
    material:request(true)
    for _ = 1, 6 do
        material:step()
        if material.published then return true end
    end
    return false
end

local function effectiveQualityMode(tier, reducedMotion)
    if reducedMotion == true or tier == 'C' then return 'C' end
    if tier == 'B' then return 'B' end
    return 'A'
end

local function modalOverlayOpen(view)
    if view.exitOpen or view.sessionPaused or view.settlementBusy or view.settlementRequested then return true end
    if view.deckUI and view.deckUI.visible then return true end
    if view.choiceUI and view.choiceUI.visible then return true end
    return false
end

local function battleActive(view)
    if not view or view.disabled or view.mode ~= 'battle' then return false end
    if modalOverlayOpen(view) then return false end
    if view.pageReveal and view.pageReveal:covered() then return false end
    if view.visualQuality and view.visualQuality.switching then return false end
    return true
end

local function validDt(dt)
    local stepDt = tonumber(dt)
    if not stepDt or stepDt <= 0 or stepDt ~= stepDt or stepDt == math.huge then return nil end
    return math.min(stepDt, 0.1)
end

local function runMood(run)
    local tier = run and (run.encounterTier or (run.nodeFlow and run.nodeFlow.type))
    return normalizeMood(tier)
end

local function paintMoodSlots(host, data, chapter, mood, platform, parts)
    local moods = data and data.moods
    local actMoods = moods and moods.acts and moods.acts[actIndex(chapter)]
    local rows = actMoods and actMoods[mood]
    if not rows or not moods.slots then return false end
    local batchSize = data.batchSize or 60
    for i = 1, #moods.slots do
        local control = slotControl(host, moods.slots[i], batchSize, parts)
        if control then
            local row = rows[i]
            if row then paint(control, row, platform) end
            assert(control:SetVisible(row and true or false) ~= false)
        end
    end
    return true
end

local function resolveAmbientHandles(host, data, parts, cache)
    local ambient = data and data.ambient
    if not ambient or not ambient.shimmerSlots or not ambient.moteSlots then return false end
    local batchSize = data.batchSize or 60
    for i = 1, #ambient.shimmerSlots do
        cache.shimmers[i] = slotControl(host, ambient.shimmerSlots[i], batchSize, parts)
        cache.lastAlpha[i] = nil
    end
    for i = 1, #ambient.moteSlots do
        cache.motes[i] = slotControl(host, ambient.moteSlots[i], batchSize, parts)
    end
    cache.ready = true
    return true
end

local function restoreShimmerBaseline(cache, spec, platform, fromIdx)
    if not spec or not spec.shimmers then return end
    for i = fromIdx, #spec.shimmers do
        local ctrl = cache.shimmers[i]
        local s = spec.shimmers[i]
        if ctrl and s and cache.lastAlpha[i] ~= s[5] then
            ctrl.imageColor = platform.color(s[2], s[3], s[4], s[5])
            cache.lastAlpha[i] = s[5]
        end
    end
end

local function setMotesVisibility(cache, visible)
    if cache.motesVisible == visible then return end
    for i = 1, #cache.motes do
        local ctrl = cache.motes[i]
        if ctrl then ctrl:SetVisible(visible) end
    end
    cache.motesVisible = visible
end

local function stepShimmers(cache, spec, t, mode, platform)
    local shimmers = spec and spec.shimmers
    if not shimmers then return end
    for i = 1, #shimmers do
        -- Tier B pulses only central focal glow (#1) and primary light shaft (#3) -> <= 2 writes/tick.
        if mode == 'A' or i ~= 2 then
            local ctrl = cache.shimmers[i]
            local s = shimmers[i]
            if ctrl and s then
                local a = clampByte(s[5] + s[6] * math.sin(t * s[7] + s[8]))
                if cache.lastAlpha[i] ~= a then
                    ctrl.imageColor = platform.color(s[2], s[3], s[4], a)
                    cache.lastAlpha[i] = a
                end
            end
        end
    end
end

local function stepMotes(cache, spec, t, platform)
    local motes = spec and spec.motes
    if not motes then return end
    for i = 1, #motes do
        local ctrl = cache.motes[i]
        local m = motes[i]
        if ctrl and m then
            local u = (t * m[12] + m[13]) % 1.0
            local x = m[6] + m[8] * u + m[10] * math.sin(u * TWO_PI * m[11] + m[13])
            local y = m[7] + m[9] * u
            local env = math.sin(u * math.pi)
            local twinkle = 0.78 + 0.22 * math.sin(t * 4.2 + m[13] * 9.0)
            local a = clampByte(m[5] * env * twinkle)
            ctrl:SetAnchoredPosition(x, y)
            ctrl.imageColor = platform.color(m[2], m[3], m[4], a)
        end
    end
end

local function desiredMood(nextMood, platform)
    if nextMood ~= nil then return normalizeMood(nextMood) end
    if platform.battleMood then return normalizeMood(platform.battleMood()) end
    return 'normal'
end

function M.bind(host, platform, loadData)
    if not host then return nil end
    local material = platform.chapterMaterial
    local data
    local chapter = 1 -- Act I Normal is authored in the native layout.
    local mood = 'normal'
    local failedChapter
    local ambientMode, elapsed, accum = nil, 0, 0
    local cache = {ready = false, shimmers = {}, motes = {}, lastAlpha = {}, motesVisible = nil}

    local function ensureData()
        if not data then data = (loadData or sceneData)() end
        return data
    end

    local function clearCache()
        cache.ready = false
        cache.motesVisible = nil
        for i = 1, 3 do
            cache.shimmers[i] = nil
            cache.motes[i] = nil
            cache.lastAlpha[i] = nil
        end
        ambientMode = nil
        accum = 0
    end

    local function publish(rows)
        assert(host:SetVisible(false) ~= false)
        paintChapter(host, rows, data.slotCount, data.batchSize, platform, material and material.parts)
        assert(host:SetVisible(true) ~= false)
    end

    local function applyMood(nextMood)
        local target = normalizeMood(nextMood)
        if not chapter or target == mood then return true end
        if material and not material.published then return false end
        local ok, loaded = pcall(ensureData)
        if not ok or not loaded or not loaded.moods then
            mood = target
            return true
        end
        local painted = pcall(paintMoodSlots, host, loaded, chapter, target, platform, material and material.parts)
        if painted then mood = target end
        return painted
    end

    local function ensureMounted()
        if not material or material.published then return true end
        if not mountChapter(material) then return false end
        chapter, mood, failedChapter = 1, 'normal', nil
        clearCache()
        return true
    end

    local function recoverFailure(started, nextChapter, reason)
        local previous = chapter and data and resolveRows(data, chapter)
        if started and not (previous and pcall(publish, previous)) then
            chapter = nil
            pcall(function() host:SetVisible(false) end)
        end
        failedChapter = nextChapter
        print('chapter_battle_scene_paint_failed ' .. tostring(reason))
        return false
    end

    local function selectChapter(nextChapter, nextMood)
        if not nextChapter then
            clearCache(); mood = 'normal'
            return not material or material:release()
        end
        if not ensureMounted() then return false end
        local targetMood = desiredMood(nextMood, platform)
        if chapter == nextChapter then
            failedChapter = nil
            if targetMood ~= mood then applyMood(targetMood) end
            return true
        end
        if failedChapter == nextChapter then return false end
        local started, resolved
        local ok, reason = pcall(function()
            ensureData()
            local rows
            rows, resolved = resolveRows(data, nextChapter)
            assert(rows)
            if chapter == resolved then return end
            started = true
            publish(rows)
        end)
        if not ok then return recoverFailure(started, nextChapter, reason) end
        chapter, mood, failedChapter = resolved, 'normal', nil
        clearCache()
        if targetMood ~= 'normal' then applyMood(targetMood) end
        return true
    end

    local function applyQualityTransition(mode, spec)
        if mode == 'C' then
            setMotesVisibility(cache, false)
            restoreShimmerBaseline(cache, spec, platform, 1)
        elseif mode == 'B' then
            setMotesVisibility(cache, false)
            if spec and spec.shimmers and cache.shimmers[2] then
                local s = spec.shimmers[2]
                if cache.lastAlpha[2] ~= s[5] then
                    cache.shimmers[2].imageColor = platform.color(s[2], s[3], s[4], s[5])
                    cache.lastAlpha[2] = s[5]
                end
            end
        else
            setMotesVisibility(cache, true)
        end
        ambientMode = mode
        accum = 0
    end

    local function prepareAmbientSpec()
        local ok, loaded = pcall(ensureData)
        if not ok or not loaded or not loaded.ambient then return nil end
        if not cache.ready and not resolveAmbientHandles(host, loaded, material and material.parts, cache) then
            return nil
        end
        return loaded.ambient.acts and loaded.ambient.acts[actIndex(chapter)]
    end

    local function updateAmbient(dt, active, tier, reducedMotion)
        if not active or not chapter or host.visible == false then return false end
        if material and not material.published then clearCache(); return false end
        local stepDt = validDt(dt)
        if not stepDt then return false end
        local mode = effectiveQualityMode(tier, reducedMotion)
        if mode == 'C' and ambientMode == 'C' then return false end
        local spec = prepareAmbientSpec()
        if not spec then return false end
        if ambientMode ~= mode then applyQualityTransition(mode, spec) end
        if mode == 'C' then return false end
        elapsed = elapsed + stepDt
        accum = accum + stepDt
        local interval = mode == 'A' and TIER_A_STEP or TIER_B_STEP
        if accum < interval then return false end
        accum = accum % interval
        stepShimmers(cache, spec, elapsed, mode, platform)
        if mode == 'A' then stepMotes(cache, spec, elapsed, platform) end
        return true
    end

    local swap = selectChapter
    if material then
        local painting, queued = false, nil
        swap = function(nextChapter, nextMood)
            if painting then queued = {nextChapter, nextMood}; return false end
            local result
            repeat
                queued = nil
                painting = true
                local ok, value = pcall(selectChapter, nextChapter, nextMood)
                painting = false
                if not ok then error(value, 0) end
                result = value
                if queued then
                    nextChapter, nextMood = queued[1], queued[2]
                end
            until not queued
            return result
        end
    end

    local controller = {
        select = swap,
        setMood = applyMood,
        update = updateAmbient,
        reset = function() clearCache(); elapsed = 0 end,
        state = function()
            return {chapter = chapter, mood = mood, mode = ambientMode, motesVisible = cache.motesVisible, elapsed = elapsed}
        end,
        tick = function(view, dt)
            if not battleActive(view) then return false end
            local nextMood = runMood(view.run)
            if nextMood ~= mood then applyMood(nextMood) end
            local tier = view.visualQuality and view.visualQuality.current or 'A'
            local reduced = view.battleUI and view.battleUI.reducedMotion == true
            return updateAmbient(dt, true, tier, reduced)
        end,
    }
    if type(platform.onChapterSceneBind) == 'function' then
        platform.onChapterSceneBind(controller)
    end
    return swap, controller
end

return M
