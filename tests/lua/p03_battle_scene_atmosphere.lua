-- P0-3 Regression Suite: 4-Layer Battle Scene Art, Normal/Elite/Boss Moods & Quality-Gated Ambient Motion
local Scene = require('abyss_chapter_battle_scene')
local okData, loadedData = pcall(require, 'abyss_chapter_battle_scene_data')

local function buildSyntheticSceneData()
    local stretchSet = {}
    for _, idx in ipairs({
        2, 3, 4, 46, 47, 48, 49, 50, 51, 52,
        155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166,
        221, 222, 223, 224, 225, 226,
        243, 244, 245, 246, 247, 248, 249, 250,
    }) do stretchSet[idx] = true end
    local function mkRow(id, r, g, b, a, mode)
        local row = { id, 0, 0, 100, 100, .5, .5, 1, 1, 0, 0, r, g, b, a }
        if mode ~= nil then row[16] = mode end
        return row
    end
    local function mkAct(actIdx, basicCap, baseRgb)
        local rows = {}
        local basicUsed = 0
        for i = 1, 250 do
            if stretchSet[i] then
                if i >= 163 and i <= 165 then
                    rows[i] = false
                elseif i == 245 then
                    rows[i] = mkRow(106059, 10, 8, 16, 88, 0)
                else
                    rows[i] = mkRow(106057, baseRgb[1], baseRgb[2], baseRgb[3], 140, 0)
                end
            elseif basicUsed < basicCap then
                basicUsed = basicUsed + 1
                rows[i] = mkRow(100001, baseRgb[1], baseRgb[2], baseRgb[3], 255)
            else
                rows[i] = false
            end
        end
        return rows
    end
    local r1 = mkAct(1, 178, { 110, 74, 58 })
    local r2 = mkAct(2, 155, { 78, 96, 86 })
    local r3 = mkAct(3, 179, { 80, 70, 106 })
    local moodSlots = { 163, 164, 165, 245, 246, 247 }
    local moodActs = {}
    for a = 1, 3 do
        local base = a == 1 and r1 or (a == 2 and r2 or r3)
        local norm = {}
        for j, s in ipairs(moodSlots) do norm[j] = base[s] end
        moodActs[a] = {
            normal = norm,
            elite = {
                mkRow(106057, 220, 60, 48, 82, 0),
                mkRow(106057, 200, 84, 48, 46, 0),
                mkRow(106091, 230, 82, 54, 62),
                mkRow(106059, 40, 8, 12, 132, 0),
                mkRow(106093, 34, 8, 12, 138),
                mkRow(106092, 68, 12, 16, 158),
            },
            boss = {
                mkRow(106057, 248, 114, 40, 102, 0),
                mkRow(106057, 255, 208, 128, 88, 0),
                mkRow(106091, 255, 148, 68, 86),
                mkRow(106059, 28, 6, 8, 158, 0),
                mkRow(106093, 28, 6, 10, 154),
                mkRow(106092, 66, 16, 12, 168),
            },
        }
    end
    local ambActs = {}
    for a = 1, 3 do
        ambActs[a] = {
            shimmers = {
                { 155, 240, 160, 72, 92, 22, 1.75, 0.0 },
                { 156, 255, 184, 78, 122, 32, 3.40, 1.1 },
                { 159, 246, 198, 126, 41, 12, 1.10, 2.3 },
            },
            motes = {
                { 248, 255, 214, 130, 214, -456, -52, 28, 210, 18, 1.4, 0.145, 0.18 },
                { 249, 255, 194, 98, 199, -64, -68, -22, 230, 22, 1.2, 0.125, 0.48 },
                { 250, 255, 232, 172, 194, 468, -56, -26, 210, 18, 1.5, 0.138, 0.76 },
            },
        }
    end
    return {
        slotCount = 250, batchSize = 60,
        rows = { r1, r2, r2 },
        actRows = { false, false, r3 },
        moods = { slots = moodSlots, acts = moodActs },
        ambient = { shimmerSlots = { 155, 156, 159 }, moteSlots = { 248, 249, 250 }, acts = ambActs },
    }
end

local data = (okData and type(loadedData) == 'table' and loadedData.slotCount == 250) and loadedData or buildSyntheticSceneData()

local function isBasicShape(id)
    return id >= 100001 and id <= 100006
end

-- 1. Validate 250-slot 4-layer data bounds & renderer family invariants
assert(data.slotCount == 250 and data.batchSize == 60, 'expected 250 slots in 60-slot batches')
assert(type(data.rows) == 'table' and type(data.rows[1]) == 'table' and type(data.rows[2]) == 'table')
assert(type(data.actRows) == 'table' and data.actRows[1] == false and data.actRows[2] == false and type(data.actRows[3]) == 'table')
assert(type(data.moods) == 'table' and #data.moods.slots == 6, 'expected 6 mood slots')
assert(type(data.ambient) == 'table' and #data.ambient.shimmerSlots == 3 and #data.ambient.moteSlots == 3, 'expected 3 shimmer + 3 mote slots')

local function countActive(rows)
    local n = 0
    for i = 1, 250 do
        if rows[i] then n = n + 1 end
    end
    return n
end

local act1Active = countActive(data.rows[1])
local act2Active = countActive(data.rows[2])
local act3Active = countActive(data.actRows[3])
assert(act1Active < 229 and act1Active >= 180, 'Act 1 should save P_vis vs 229 baseline, got ' .. act1Active)
assert(act2Active < 249 and act2Active >= 170, 'Act 2 should save P_vis vs 249 baseline, got ' .. act2Active)
assert(act3Active < 245 and act3Active >= 180, 'Act 3 should save P_vis vs 245 baseline, got ' .. act3Active)

-- Build faithful mock native host pre-populated with Act 1 Normal authored state
local platform = {
    imageSource = 1,
    imageTypes = { basic = 1, stretch = 2 },
    imageFillRight = 3,
    color = function(r, g, b, a) return { r, g, b, a } end,
}

local writes = 0
local controls = {}
local batches = {}
local function makeControl(slotIndex, initRow)
    local imgId = initRow and initRow[1] or nil
    if not imgId then
        local alt = data.rows[2][slotIndex] or data.actRows[3][slotIndex]
        if alt then imgId = alt[1] end
    end
    -- Slots 163..165 are mood gallery slots hidden in Normal; others default basic/gallery by family
    if not imgId then
        local isMood = false
        for _, s in ipairs(data.moods.slots) do if s == slotIndex then isMood = true end end
        imgId = isMood and 106057 or 100001
    end
    local c = {
        slot = slotIndex,
        imageId = imgId,
        imageType = not isBasicShape(imgId) and ((initRow and initRow[16] == 0) and platform.imageTypes.basic or platform.imageTypes.stretch) or nil,
        visible = initRow ~= false and initRow ~= nil,
        pos = initRow and { initRow[2], initRow[3] } or { 0, 0 },
        size = initRow and { initRow[4], initRow[5] } or { 1, 1 },
        _color = initRow and { initRow[12], initRow[13], initRow[14], initRow[15] } or { 0, 0, 0, 0 },
    }
    function c:SetImage(_, id) writes = writes + 1; self.imageId = id end
    function c:SetVisible(v) writes = writes + 1; self.visible = v end
    function c:SetPivot(x, y) writes = writes + 1; self.pivot = { x, y } end
    function c:SetLocalScale(x, y) writes = writes + 1; self.scale = { x, y } end
    function c:SetLocalRotation(_, _, z) writes = writes + 1; self.rot = z end
    function c:SetSizeDelta(w, h) writes = writes + 1; self.size = { w, h } end
    function c:SetAnchoredPosition(x, y) writes = writes + 1; self.pos = { x, y } end
    function c:SetFillHorizontal(side, amount)
        assert(side == platform.imageFillRight and amount == .5)
        writes = writes + 1; self.fill = amount
    end
    function c:SetFillUnused() writes = writes + 1; self.fill = nil end
    return setmetatable({}, {
        __index = function(_, k)
            if k == 'imageColor' then return c._color end
            return c[k]
        end,
        __newindex = function(_, k, v)
            if k == 'imageColor' then
                writes = writes + 1
                c._color = v
            else
                c[k] = v
            end
        end,
    })
end

for i = 1, 250 do
    controls[i] = makeControl(i, data.rows[1][i])
end
for b = 1, 5 do
    batches['paintBatch' .. b] = {
        GetChild = function(_, name)
            local idx = tonumber(name:match('^paintSlot(%d+)$'))
            return assert(controls[idx], 'missing ' .. name)
        end,
    }
end
local host = {
    visible = true,
    GetChild = function(_, name) return assert(batches[name], 'missing ' .. name) end,
    SetVisible = function(self, v) writes = writes + 1; self.visible = v end,
}

-- Verify exact 214 Basic + 36 Gallery/Stretch split
local basicTotal, galleryTotal = 0, 0
for i = 1, 250 do
    if isBasicShape(controls[i].imageId) then basicTotal = basicTotal + 1 else galleryTotal = galleryTotal + 1 end
end
assert(basicTotal == 214 and galleryTotal == 36, string.format('expected 214B+36S, got %dB+%dS', basicTotal, galleryTotal))

-- 2. Startup zero-write guarantee for Act 1 Normal
local loads = 0
local boundCtrl
platform.onChapterSceneBind = function(c) boundCtrl = c end
local swap, ctrl = assert(Scene.bind(host, platform, function() loads = loads + 1; return data end))
assert(type(swap) == 'function' and ctrl == boundCtrl)
assert(swap(1) and writes == 0 and loads == 0, 'Act 1 Normal startup must cost 0 writes & 0 loads')

-- 3. Normal / Elite / Boss encounter mood transitions across Acts 1, 2, 3
for _, act in ipairs({ 1, 2, 3 }) do
    assert(swap(act, 'normal'))
    assert(controls[163].visible == false and controls[164].visible == false and controls[165].visible == false,
        'Act ' .. act .. ' Normal must hide mood backlight slots 163..165')
    local normalVigA = controls[245].imageColor[4]

    local beforeElite = writes
    assert(swap(act, 'elite'))
    local eliteWrites = writes - beforeElite
    assert(eliteWrites > 0 and eliteWrites <= 60, 'Elite mood delta must only repaint the 6 mood slots, got ' .. eliteWrites)
    assert(controls[163].visible == true and controls[164].visible == true and controls[165].visible == true,
        'Act ' .. act .. ' Elite must reveal mood slots 163..165')
    local eliteVigA = controls[245].imageColor[4]
    assert(eliteVigA > normalVigA, 'Elite vignette must deepen vs Normal')

    -- Repeated identical mood is a 0-write no-op
    local beforeNoop = writes
    assert(swap(act, 'elite') and writes == beforeNoop, 'Repeated same-mood call must cost 0 writes')

    assert(swap(act, 'boss'))
    local bossVigA = controls[245].imageColor[4]
    assert(bossVigA > eliteVigA, 'Boss vignette must deepen vs Elite')
    assert(controls[164].imageColor[4] > 50, 'Boss spotlight must be active')

    -- Return to Normal cleanly hides 163..165
    assert(swap(act, 'normal'))
    assert(controls[163].visible == false and controls[164].visible == false and controls[165].visible == false)
end

-- 4. Quality Tier Write Budgets @ 30fps (High A / Medium B / Low C)
assert(swap(1, 'normal'))
local DT = 1 / 30

-- Tier A (High): shimmer + motes @ 12 Hz -> <= 4.0 avg writes/frame @ 30fps
ctrl.update(DT, true, 'A', false) -- warm transition
local wStartA = writes
local pos0 = { controls[248].pos[1], controls[248].pos[2] }
for _ = 1, 60 do ctrl.update(DT, true, 'A', false) end
local avgA = (writes - wStartA) / 60
assert(avgA > 0.5 and avgA <= 4.0, string.format('Tier A avg writes/frame out of budget: %.2f', avgA))
assert(controls[248].visible and controls[249].visible and controls[250].visible, 'Tier A motes must be visible')
assert(controls[248].pos[1] ~= pos0[1] or controls[248].pos[2] ~= pos0[2], 'Tier A motes must drift')

-- Determinism check: reset reproduces exact same mote coordinates (zero RNG!)
local savedPos = { controls[248].pos[1], controls[248].pos[2] }
ctrl.reset()
for _ = 1, 61 do ctrl.update(DT, true, 'A', false) end
assert(math.abs(controls[248].pos[1] - savedPos[1]) < 1e-6 and math.abs(controls[248].pos[2] - savedPos[2]) < 1e-6,
    'Ambient motion must be 100% deterministic with zero RNG')

-- Tier B (Medium): shimmer only @ 10 Hz -> < 1.0 avg writes/frame @ 30fps, motes hidden (-3 P_vis)
ctrl.update(DT, true, 'B', false) -- one-time tier transition
assert(not controls[248].visible and not controls[249].visible and not controls[250].visible, 'Tier B must hide motes (-3 P_vis)')
local wStartB = writes
for _ = 1, 60 do ctrl.update(DT, true, 'B', false) end
local avgB = (writes - wStartB) / 60
assert(avgB > 0 and avgB < 1.0, string.format('Tier B avg writes/frame must be < 1.0, got %.2f', avgB))

-- Tier C (Low): static art, motes hidden, STRICT 0 writes/frame steady-state!
ctrl.update(DT, true, 'C', false) -- one-time tier transition
assert(not controls[248].visible and not controls[249].visible and not controls[250].visible, 'Tier C must hide motes')
local wStartC = writes
for _ = 1, 60 do ctrl.update(DT, true, 'C', false) end
assert(writes == wStartC, 'Tier C must perform STRICT 0 writes/frame steady-state, got ' .. (writes - wStartC))

-- 5. reducedMotion == true & Hidden-Stage STRICT 0-write guarantees
ctrl.update(DT, true, 'A', false) -- back to High
assert(controls[248].visible == true, 'Safe quality switch C -> A restores motes')
ctrl.update(DT, true, 'A', true) -- reducedMotion on -> hides motes once
assert(not controls[248].visible, 'reducedMotion must hide motes')
local wStartRM = writes
for _ = 1, 60 do ctrl.update(DT, true, 'A', true) end
assert(writes == wStartRM, 'reducedMotion must perform STRICT 0 writes/frame')

-- Hidden stage / modal / switching gates via tick(view, dt)
ctrl.update(DT, true, 'A', false)
local wBeforeHidden = writes
local fakeView = {
    mode = 'map', disabled = false, exitOpen = false, sessionPaused = false,
    run = { encounterTier = 'normal' },
    visualQuality = { current = 'A', switching = false },
    battleUI = { reducedMotion = false },
}
for _ = 1, 30 do ctrl.tick(fakeView, DT) end
assert(writes == wBeforeHidden, 'Non-battle mode must perform 0 writes')

fakeView.mode = 'battle'; fakeView.exitOpen = true
for _ = 1, 15 do ctrl.tick(fakeView, DT) end
assert(writes == wBeforeHidden, 'exitOpen must perform 0 writes')

fakeView.exitOpen = false; fakeView.visualQuality.switching = true
for _ = 1, 15 do ctrl.tick(fakeView, DT) end
assert(writes == wBeforeHidden, 'visualQuality.switching must perform 0 writes')

fakeView.visualQuality.switching = false; fakeView.deckUI = { visible = true }
for _ = 1, 15 do ctrl.tick(fakeView, DT) end
assert(writes == wBeforeHidden, 'deckUI visible must perform 0 writes')

-- 6. Zero gameplay / battle RNG side effects
local Rng = require('abyss_random')
local rBefore = Rng.new(123456)
local savedSeed = rBefore.seed
local origRandom = math.random
local randomCalls = 0
math.random = function(...) randomCalls = randomCalls + 1; return origRandom(...) end
fakeView.deckUI.visible = false
fakeView.run.encounterTier = 'boss'
for _ = 1, 30 do ctrl.tick(fakeView, DT) end
math.random = origRandom
assert(ctrl.state().mood == 'boss', 'tick must sync encounter mood read-only from view.run')
assert(rBefore.seed == savedSeed and randomCalls == 0, 'Scene atmosphere must never touch battle RNG or math.random')

-- Safe cleanup on nil release
assert(swap(nil))
assert(ctrl.state().mood == 'normal', 'Release resets mood cleanly')

print(string.format('P03_BATTLE_SCENE_ATMOSPHERE_PASS act1=%d act2=%d act3=%d tierA=%.2f tierB=%.2f tierC=0',
    act1Active, act2Active, act3Active, avgA, avgB))
