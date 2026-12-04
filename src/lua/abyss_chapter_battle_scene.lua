local M = {}

function M.ready(material)
    if not material.wanted then return false,nil,'chapter:waiting' end
    local ready,reason,cursor=material:ready()
    return ready,reason,'chapter:'..tostring(cursor)
end

function M.retryRelease(material,updates)
    if not material or material.wanted or not material.dirty then return 0 end
    if updates<14 then return updates+1 end
    return 0,material:release()
end

local function isBasicShape(image)
    return image >= 100001 and image <= 100006
end

local function paint(control, row, platform)
    local basicShape = isBasicShape(row[1])
    assert(isBasicShape(control.imageId) == basicShape, 'chapter scene renderer family differs')
    assert(control:SetImage(platform.imageSource, row[1]) ~= false)
    if not basicShape then
        control.imageType = platform.imageTypes.stretch
        assert(control.imageType == platform.imageTypes.stretch, 'chapter scene image mode rejected')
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

local function paintChapter(host, rows, size, batchSize, platform, parts)
    for first = 1, size, batchSize do
        local index = 1 + math.floor((first - 1) / batchSize)
        local name = parts and parts[index].name or 'paintBatch' .. index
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
            local collector={table.unpack(data.rows[2])}
            for _,change in ipairs(data.collectorChanges)do collector[change[1]]=change[2] end
            data.rows[3]=collector
        end
        return data.rows and (data.rows.act2_collector or data.rows[3]), 'act2_collector'
    end
    if type(key) == 'number' and key >= 3 then
        local rows = data.actRows and data.actRows[key]
        if type(rows) ~= 'table' then
            rows = data.rows and data.rows['act' .. key]
        end
        if type(rows) == 'table' then return rows, key end
        -- Fall back safely to Act 2 until a dedicated Act 3+ scene asset is loaded.
        -- Never misread the legacy rows[3] Collector throne slot as Act 3.
        return data.rows and data.rows[2], 2
    end
    return data.rows and data.rows[key], key
end

local function mountChapter(material)
    if not material.wanted and material.dirty and not material:release() then return false end
    material:request(true)
    for _=1,6 do
        material:step()
        if material.published then return true end
    end
    return false
end

function M.bind(host, platform, loadData)
    if not host then return nil end
    local material=platform.chapterMaterial
    local data
    local chapter = 1 -- Act I is authored in the native layout.
    local failedChapter
    local function publish(rows)
        assert(host:SetVisible(false) ~= false)
        paintChapter(host, rows, data.slotCount, data.batchSize, platform, material and material.parts)
        assert(host:SetVisible(true) ~= false)
    end
    local function selectChapter(nextChapter)
        if not nextChapter then return not material or material:release() end
        if material and not material.published then
            if not mountChapter(material) then return false end
            chapter,failedChapter=1,nil -- Each lease starts with the authored Act I image states.
        end
        if chapter == nextChapter then
            failedChapter = nil
            return true
        end
        if failedChapter == nextChapter then return false end
        local started, resolved
        local ok, reason = pcall(function()
            if not data then data = (loadData or sceneData)() end
            local rows
            rows, resolved = resolveRows(data, nextChapter)
            assert(rows)
            if chapter == resolved then return end
            started = true
            publish(rows)
        end)
        if not ok then
            -- Restore the previous art in place only if every slot can be
            -- repainted. Until the act changes, retain the neutral backing or
            -- recovered scene without retrying from every UI refresh.
            local previous = chapter and data and resolveRows(data, chapter)
            if started and not (previous and pcall(publish, previous)) then
                chapter = nil
                pcall(function() host:SetVisible(false) end)
            end
            failedChapter = nextChapter
            print('chapter_battle_scene_paint_failed ' .. tostring(reason))
            return false
        end
        chapter, failedChapter = resolved, nil
        return true
    end
    if not material then return selectChapter end
    local painting,queued=false,nil
    return function(nextChapter)
        if painting then queued={nextChapter};return false end
        local result
        repeat
            queued=nil
            painting=true
            local ok,value=pcall(selectChapter,nextChapter)
            painting=false
            if not ok then error(value,0) end
            result=value
            nextChapter=queued and queued[1]
        until not queued
        return result
    end
end

return M
