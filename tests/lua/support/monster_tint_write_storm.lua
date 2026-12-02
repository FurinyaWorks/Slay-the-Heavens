-- Quantitative regression guard for MonsterArt.tint & LowCostArt.pose write storms.
-- Verifies:
--   1. >= 85% imageColor write reduction and 0 shape GetChild lookups across a 108-frame death fade
--   2. Exact rest (alpha=1) colors and hidden state (alpha<=0 -> SetVisible(false) with 0 tint writes)
--   3. Zero stale control proxy retention after clear() / onEngineDestroy() / hide()
local Art = require('abyss_monster_art')
local LowCost = require('abyss_lowcost_art')
local Theme = require('abyss_theme')

local function makeControl(name, parent, metrics)
 local c = {
  name = name,
  parent = parent,
  visible = true,
  alive = true,
  children = {},
  x = 0,
  y = 0,
  localScaleX = 1,
  localScaleY = 1,
 }
 local rawImageColor = nil
 local mt = {
  __index = function(self, key)
   if key == 'imageColor' then return rawImageColor end
   return rawget(self, key)
  end,
  __newindex = function(self, key, value)
   if key == 'imageColor' then
    if metrics then
     assert(not metrics.forbidNative, 'native imageColor write after teardown on ' .. name)
     metrics.imageColorWrites = metrics.imageColorWrites + 1
    end
    rawImageColor = value
    return
   end
   rawset(self, key, value)
  end,
 }
 setmetatable(c, mt)
 function c:GetChild(childName)
  if metrics then
   assert(not metrics.forbidNative, 'native GetChild after teardown on ' .. name .. '/' .. childName)
   if metrics.trackGetChild and metrics.trackGetChild[name] then
    metrics.shapeGetChild = metrics.shapeGetChild + 1
   end
  end
  return assert(self.children[childName], 'missing child ' .. name .. '/' .. childName)
 end
 function c:SetVisible(v)
  if metrics then assert(not metrics.forbidNative, 'native SetVisible after teardown on ' .. name) end
  local wasVisible = self.visible
  self.visible = v
  if v and not wasVisible and self.onReveal then self.onReveal() end
  return true
 end
 function c:SetAnchoredPosition(x, y)
  if metrics then assert(not metrics.forbidNative, 'native SetAnchoredPosition after teardown') end
  self.x, self.y = x, y
  return true
 end
 function c:SetLocalScale(sx, sy)
  if metrics then assert(not metrics.forbidNative, 'native SetLocalScale after teardown') end
  self.localScaleX, self.localScaleY = sx, sy
  return true
 end
 function c:SetLocalRotation(...)
  self.rotation = {...}
  return true
 end
 function c:SetAnchorMin(...) self.anchorMin = {...}; return true end
 function c:SetAnchorMax(...) self.anchorMax = {...}; return true end
 function c:SetPivot(...) self.pivot = {...}; return true end
 function c:SetSizeDelta(...) self.size = {...}; return true end
 function c:SetImage(src, id) self.imageSource, self.imageId = src, id; return true end
 function c:SetFillUnused() self.filled = false; return true end
 function c:SetFillHorizontal() self.filled = true; return true end
 return c
end

local function addChild(parent, name, metrics)
 local child = makeControl(name, parent, metrics)
 parent.children[name] = child
 return child
end

-- ============================================================================
-- Part 1: MonsterArt 597-shape 108-frame death fade + hidden + teardown checks
-- ============================================================================
do
 local SLOT_COUNT = 597
 local FRAMES = 108
 local trackGetChild = { monsterArt = true, monsterSamples = true }
 local metrics = { imageColorWrites = 0, shapeGetChild = 0, trackGetChild = trackGetChild, forbidNative = false }

 local stage = makeControl('stage', nil, nil)
 local box = addChild(stage, 'enemy1', nil)
 addChild(box, 'portrait', nil)
 local monsterArt = addChild(box, 'monsterArt', metrics)
 monsterArt.visible = false
 local monsterSamples = addChild(monsterArt, 'monsterSamples', metrics)

 local slots = {}
 for index = 1, SLOT_COUNT do
  local gIdx = math.floor((index - 1) / 60)
  local gName = string.format('group%03d', gIdx)
  trackGetChild[gName] = true
  local group = monsterSamples.children[gName] or addChild(monsterSamples, gName, metrics)
  local sName = string.format('shape%04d', index - 1)
  addChild(group, sName, metrics)
  slots[index] = {
   image = 100002,
   imageType = 'basic',
   position = {0, 0},
   size = {8, 8},
   pivot = {0.5, 0.5},
   anchorMin = {0.5, 0.5},
   anchorMax = {0.5, 0.5},
   scale = {1, 1},
   rotation = {0, 0, 0},
   colour = {200, 180, 160, 255},
  }
 end
 -- Fill tail up to 600 to match real template capacity.
 for index = SLOT_COUNT + 1, 600 do
  local gName = string.format('group%03d', math.floor((index - 1) / 60))
  local group = monsterSamples.children[gName]
  addChild(group, string.format('shape%04d', index - 1), metrics)
 end

 local data = {
  enabled = true,
  canvas = {106, 106},
  bindings = { acid_slime_m = 'acid_slime_m' },
  assets = {
   acid_slime_m = {
    enemyId = 'acid_slime_m',
    cardId = 'acid_slime_m',
    capacity = 600,
    slots = slots,
   },
  },
 }
 local platform = {
  imageSource = 'static',
  imageTypes = { basic = 1, stretch = 2 },
  color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
 }
 local surfaces = {
  find = function(_, id) return id == 'e1' and box or nil end,
 }
 local view = Art.new(stage, platform, data, surfaces)
 local rows = { { id = 'e1', actor = { id = 'e1', definitionId = 'acid_slime_m' } } }
 local restTone = { r = 236, g = 230, b = 218, a = 255 }

 view:select(rows)
 assert(view:write(box, 0, 0, 106, restTone), 'initial MonsterArt write must succeed')
 local firstShape = monsterSamples:GetChild('group000'):GetChild('shape0000')
 assert(monsterArt.visible, 'MonsterArt must be visible at rest')
 assert(firstShape.imageColor.r == math.floor(200 * 236 / 255), 'exact rest R')
 assert(firstShape.imageColor.g == math.floor(180 * 230 / 255), 'exact rest G')
 assert(firstShape.imageColor.b == math.floor(160 * 218 / 255), 'exact rest B')
 assert(firstShape.imageColor.a == 255, 'exact rest A')

 -- Measure 108-frame exponential death fade (exact AbstractMonster recurrence: 1 - 3*dt at 60fps).
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 local alpha = 1.0
 local dt = 1 / 60
 local distinctAlphas = {}
 local distinctCount = 0
 for _ = 1, FRAMES do
  alpha = math.max(0, alpha * (1 - 3 * dt))
  Art.pose(box, 0, 0, 1, 1, restTone, alpha)
  local a = firstShape.imageColor.a
  if not distinctAlphas[a] then
   distinctAlphas[a] = true
   distinctCount = distinctCount + 1
  end
 end
 local baselineWrites = FRAMES * SLOT_COUNT
 local baselineGetChild = FRAMES * (1 + 2 * SLOT_COUNT)
 local writeReduction = (1 - metrics.imageColorWrites / baselineWrites) * 100
 assert(metrics.shapeGetChild == 0,
  'expected 0 shape GetChild lookups during 108-frame fade, got ' .. metrics.shapeGetChild)
 assert(metrics.imageColorWrites <= math.floor(baselineWrites * 0.15),
  string.format('MonsterArt fade writes %d exceeded 15%% of baseline %d (reduction=%.1f%%)',
   metrics.imageColorWrites, baselineWrites, writeReduction))
 assert(distinctCount >= 6, 'death fade must still step visibly across frames, got ' .. distinctCount)
 assert(firstShape.imageColor.a <= 12, 'death fade must reach near-transparent tail, got a=' .. firstShape.imageColor.a)
 local monsterExpWrites = metrics.imageColorWrites

 -- Verify hidden state (alpha <= 0) sets visible=false with 0 tint writes and 0 GetChild calls.
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 for _ = 1, 10 do
  Art.pose(box, 0, 0, 1, 1, restTone, 0)
 end
 assert(not monsterArt.visible, 'alpha <= 0 must hide MonsterArt root')
 assert(metrics.imageColorWrites == 0, 'hidden MonsterArt must not write imageColor, got ' .. metrics.imageColorWrites)
 assert(metrics.shapeGetChild == 0, 'hidden MonsterArt must not call GetChild, got ' .. metrics.shapeGetChild)

 -- Verify exact rest restoration on alpha == 1, including dimmed aimOpacity = 0.4.
 Art.pose(box, 0, 0, 1, 1, restTone, 1)
 assert(monsterArt.visible, 'alpha == 1 must restore visibility')
 assert(firstShape.imageColor.a == 255, 'alpha == 1 must restore exact full alpha')
 local poolDim = assert(view.pools[box])
 poolDim.aimOpacity = 0.4
 Art.pose(box, 0, 0, 1, 1, restTone, 0.8)
 assert(firstShape.imageColor.a == math.floor(255 * 0.32), 'dimmed 0.8 pose alpha expected 81')
 Art.pose(box, 0, 0, 1, 1, restTone, 1)
 assert(firstShape.imageColor.a == math.floor(255 * 0.4),
  'dimmed alpha == 1 must restore exact endpoint 102, got ' .. tostring(firstShape.imageColor.a))
 poolDim.aimOpacity = 1
 Art.pose(box, 0, 0, 1, 1, restTone, 1)

 -- Verify tint failure invalidates cached shapes and tint state cleanly and recovers on retry.
 local origColor = platform.color
 local colorCalls = 0
 platform.color = function(r, g, b, a)
  colorCalls = colorCalls + 1
  if colorCalls == 3 then error('simulated native color write fault') end
  return origColor(r, g, b, a)
 end
 local okFault = pcall(Art.pose, box, 0, 0, 1, 1, { r = 200, g = 180, b = 160, a = 255 }, 0.7)
 platform.color = origColor
 assert(not okFault, 'simulated tint fault must propagate')
 assert(poolDim.shapes == nil and poolDim.shapesAsset == nil and poolDim.tintOpacity == nil,
  'tint failure must invalidate cached shapes and tint state')
 Art.pose(box, 0, 0, 1, 1, restTone, 1)
 assert(poolDim.shapes ~= nil and firstShape.imageColor.a == 255,
  'subsequent pose after tint fault must re-resolve shapes and restore exact color')

 -- Verify clear() drops cached shape handles completely.
 local poolRef = assert(view.pools[box], 'active pool entry expected')
 assert(poolRef.shapes ~= nil and #poolRef.shapes == SLOT_COUNT, 'cached shapes expected while bound')
 view:clear()
 assert(poolRef.shapes == nil and poolRef.shapesAsset == nil and poolRef.tintOpacity == nil,
  'clear() must release cached shape handles and tint state')
 assert(next(view.pools) == nil, 'clear() must empty pool map')
 -- Post-clear pose must be a no-op with 0 native calls.
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 Art.pose(box, 0, 0, 1, 1, restTone, 0.5)
 assert(metrics.imageColorWrites == 0 and metrics.shapeGetChild == 0, 'pose after clear() must be a no-op')

 -- Verify onEngineDestroy() releases all cached shape/sample handles with ZERO native calls.
 view:select(rows)
 assert(view:write(box, 0, 0, 106, restTone))
 local poolRef2 = assert(view.pools[box])
 assert(poolRef2.shapes ~= nil, 'rebound pool must cache shapes')
 metrics.forbidNative = true
 view:onEngineDestroy()
 Art.forgetBox(box)
 assert(poolRef2.shapes == nil and poolRef2.shapesAsset == nil and poolRef2.root == nil and poolRef2.samples == nil,
  'onEngineDestroy() must release all cached native control references')
 assert(next(view.pools) == nil, 'onEngineDestroy() must empty pools')
 Art.pose(box, 0, 0, 1, 1, restTone, 0.5)
 metrics.forbidNative = false

 -- Also verify Byrd retainByrdSamplePool + sameGroundedPose + teardown cleanup (#1225 / #1229).
 local byrdMetrics = { imageColorWrites = 0, shapeGetChild = 0, trackGetChild = { monsterArt = true, monsterSamples = true }, forbidNative = false }
 local byrdBox = addChild(stage, 'byrd1', nil)
 addChild(byrdBox, 'portrait', nil)
 local byrdArt = addChild(byrdBox, 'monsterArt', byrdMetrics)
 byrdArt.visible = false
 local byrdSamples = addChild(byrdArt, 'monsterSamples', byrdMetrics)
 local byrdGroup = addChild(byrdSamples, 'group000', byrdMetrics)
 byrdMetrics.trackGetChild.group000 = true
 local byrdSlots = {}
 for i = 1, 26 do
  addChild(byrdGroup, string.format('shape%04d', i - 1), byrdMetrics)
  byrdSlots[i] = {
   image = 100002, imageType = 'basic', position = {0, 0}, size = {8, 8},
   pivot = {0.5, 0.5}, anchorMin = {0.5, 0.5}, anchorMax = {0.5, 0.5},
   scale = {1, 1}, rotation = {0, 0, 0}, colour = {180, 170, 210, 255},
  }
 end
 local byrdData = {
  enabled = true,
  status = 'refined-release',
  canvas = {106, 106},
  bindings = { byrd = 'byrd' },
  assets = {
   byrd = { enemyId = 'byrd', cardId = 'byrd', capacity = 26, grounded = true, slots = byrdSlots },
  },
 }
 local byrdSurfaces = { find = function(_, id) return id == 'b1' and byrdBox or nil end }
 local byrdView = Art.new(stage, platform, byrdData, byrdSurfaces)
 local byrdRows = { { id = 'b1', actor = { id = 'b1', definitionId = 'byrd', statuses = { flight = 0 } } } }
 byrdView:select(byrdRows)
 local byrdPool = assert(byrdView.pools[byrdBox])
 assert(byrdPool.samples == byrdSamples, 'retainByrdSamplePool must retain monsterSamples for refined-release Byrd')
 assert(byrdView:write(byrdBox, 0, 0, 106, restTone), 'Byrd write must succeed')
 byrdMetrics.imageColorWrites = 0
 byrdMetrics.shapeGetChild = 0
 for _ = 1, 60 do
  Art.pose(byrdBox, 0, 0, 1, 1, restTone, 1)
 end
 assert(byrdMetrics.imageColorWrites == 0 and byrdMetrics.shapeGetChild == 0,
  'grounded Byrd idle must emit 0 color writes and 0 GetChild calls')
 byrdMetrics.forbidNative = true
 byrdView:onEngineDestroy()
 assert(byrdPool.samples == nil and byrdPool.shapes == nil and byrdPool.root == nil,
  'Byrd onEngineDestroy must clear retained samples and cached shapes without native calls')
 byrdMetrics.forbidNative = false

 print(string.format('MONSTER_ART_STORM_PASS shapes=%d frames=%d writes=%d baseline=%d reduction=%.2f%% getchild=%d baseline_getchild=%d steps=%d',
  SLOT_COUNT, FRAMES, monsterExpWrites, baselineWrites, writeReduction, 0, baselineGetChild, distinctCount))
end

-- ============================================================================
-- Part 2: LowCostArt.pose 108-frame death fade + hidden + hide() cleanup checks
-- ============================================================================
do
 local FRAMES = 108
 local originalLowCost = Theme.lowCostArt
 if not (Theme.lowCostArt and Theme.lowCostArt.enemy) then
  local synthShapes = {}
  for i = 1, 24 do
   synthShapes[i] = { image = 100001, x = 0, y = 0, w = 10, h = 10, rotation = 0, colour = { r = 210, g = 180, b = 150, a = 255 } }
  end
  Theme.lowCostArt = { enemy = { capacity = 24, canvas = 100, assets = { synth_enemy = { shapes = synthShapes } } } }
 end
 local enemyId, enemyAsset
 for id, asset in pairs(Theme.lowCostArt.enemy.assets) do
  if not enemyAsset or #asset.shapes > #enemyAsset.shapes then
   enemyId, enemyAsset = id, asset
  end
 end
 assert(enemyId and #enemyAsset.shapes > 0, 'expected lowCostArt enemy asset')
 local SHAPE_COUNT = #enemyAsset.shapes
 local CAPACITY = Theme.lowCostArt.enemy.capacity

 local metrics = { imageColorWrites = 0, shapeGetChild = 0, trackGetChild = { portraitArt = true }, forbidNative = false }
 local actor = makeControl('enemyActor', nil, nil)
 local portrait = addChild(actor, 'portrait', nil)
 local portraitArt = addChild(actor, 'portraitArt', metrics)
 portraitArt.visible = false
 for i = 0, CAPACITY - 1 do
  addChild(portraitArt, 'shape' .. i, metrics)
 end

 local platform = {
  imageSource = 'static',
  imageFillRight = 9,
  color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end,
 }
 local restTone = { r = 236, g = 230, b = 218, a = 255 }

 assert(LowCost.paint(portrait, 'enemy', enemyId, 160, platform), 'LowCostArt paint must succeed')
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 1)
 local firstShape = portraitArt.children.shape0
 local c0 = enemyAsset.shapes[1].colour
 assert(portraitArt.visible, 'LowCostArt must be visible at rest')
 assert(firstShape.imageColor.r == math.floor(c0.r * 236 / 255), 'LowCostArt exact rest R')
 assert(firstShape.imageColor.a == (c0.a or 255), 'LowCostArt exact rest A')

 -- Measure 108-frame exponential death fade.
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 local alpha = 1.0
 local dt = 1 / 60
 for _ = 1, FRAMES do
  alpha = math.max(0, alpha * (1 - 3 * dt))
  LowCost.pose(actor, 0, 0, 1, 1, restTone, alpha)
 end
 local baselineWrites = FRAMES * SHAPE_COUNT
 local baselineGetChild = FRAMES * SHAPE_COUNT
 local writeReduction = (1 - metrics.imageColorWrites / baselineWrites) * 100
 assert(metrics.shapeGetChild == 0,
  'expected 0 shape GetChild lookups in LowCostArt.pose during 108-frame fade, got ' .. metrics.shapeGetChild)
 assert(metrics.imageColorWrites <= math.floor(baselineWrites * 0.15),
  string.format('LowCostArt fade writes %d exceeded 15%% of baseline %d (reduction=%.1f%%)',
   metrics.imageColorWrites, baselineWrites, writeReduction))
 local lowCostWrites = metrics.imageColorWrites

 -- Verify alpha <= 0 hides pool with 0 tint writes and 0 shape GetChild lookups.
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 for _ = 1, 10 do
  LowCost.pose(actor, 0, 0, 1, 1, restTone, 0)
 end
 assert(not portraitArt.visible, 'alpha <= 0 must hide LowCostArt pool')
 assert(metrics.imageColorWrites == 0, 'hidden LowCostArt must not write imageColor, got ' .. metrics.imageColorWrites)
 assert(metrics.shapeGetChild == 0, 'hidden LowCostArt must not call shape GetChild, got ' .. metrics.shapeGetChild)

 -- Verify exact rest restoration on alpha == 1, including dimmed multiplier 0.4.
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 1)
 assert(portraitArt.visible, 'alpha == 1 must show LowCostArt pool')
 assert(firstShape.imageColor.a == (c0.a or 255), 'alpha == 1 must restore exact LowCostArt alpha')
 LowCost.dim(portrait, 0.4)
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 0.8)
 assert(firstShape.imageColor.a == math.floor((c0.a or 255) * 0.32),
  'dimmed LowCostArt 0.8 pose expected 81, got ' .. tostring(firstShape.imageColor.a))
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 1)
 assert(firstShape.imageColor.a == math.floor((c0.a or 255) * 0.4),
  'dimmed LowCostArt alpha == 1 must restore exact endpoint 102, got ' .. tostring(firstShape.imageColor.a))
 LowCost.dim(portrait, 1)

 LowCost.pose(actor, 0, 0, 1, 1, restTone, 1)

 -- Sample each reveal inside SetVisible, before any subsequent tint write can mask it.
 local phase, trace, reveals = '', {}, {}
 local function record(moment)
  local alpha = firstShape.imageColor.a
  trace[#trace + 1] = string.format('%s %s %s=%d', phase, moment,
   portraitArt.visible and 'visible' or 'hidden(stored)', alpha)
 end
 portraitArt.onReveal = function()
  record('reveal')
  local alphas = {}
  for i = 1, SHAPE_COUNT do alphas[i] = portraitArt.children['shape' .. (i - 1)].imageColor.a end
  reveals[#reveals + 1] = { phase = phase, alphas = alphas }
 end
 phase = 'pose(.5)'
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 0.5)
 record('returned')
 assert(portraitArt.visible and firstShape.imageColor.a == math.floor((c0.a or 255) * 0.5))
 phase = 'pose(0)'
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 0)
 record('returned')
 assert(not portraitArt.visible, 'zero pose must hide the portrait art')
 metrics.imageColorWrites = 0
 phase = 'same-material paint'
 assert(LowCost.paint(portrait, 'enemy', enemyId, 160, platform), 'cached LowCostArt paint must succeed')
 record('returned')
 local hiddenAfterPaint = not portraitArt.visible and not portrait.visible
 phase = 'refresh'
 LowCost.refresh(actor, restTone)
 record('returned')
 local hiddenAfterRefresh = not portraitArt.visible and not portrait.visible
 local hiddenTintWrites = metrics.imageColorWrites
 phase = 'pose(1)'
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 1)
 record('returned')
 portraitArt.onReveal = nil
 print('LOWCOST_ART_VISIBILITY ' .. table.concat(trace, ' | '))
 assert(hiddenAfterPaint and hiddenAfterRefresh, 'cached paint and refresh must keep both art and atlas hidden')
 assert(hiddenTintWrites == 0, 'cached paint and refresh at zero opacity must not write imageColor')
 assert(#reveals == 1 and reveals[1].phase == 'pose(1)', 'only the positive pose may reveal the pool')
 assert(portraitArt.visible and not portrait.visible, 'positive pose must restore the art alone')
 for i, shape in ipairs(enemyAsset.shapes) do
  assert(reveals[1].alphas[i] == (shape.colour.a or 255), 'exact alpha on reveal for shape ' .. i)
 end

 -- Verify hide() releases cached token cleanly and subsequent pose is a no-op.
 LowCost.hide(portrait)
 metrics.imageColorWrites = 0
 metrics.shapeGetChild = 0
 LowCost.pose(actor, 0, 0, 1, 1, restTone, 0.5)
 assert(metrics.imageColorWrites == 0 and metrics.shapeGetChild == 0, 'LowCostArt.pose after hide() must be a no-op')
 Theme.lowCostArt = originalLowCost

 print(string.format('LOWCOST_ART_STORM_PASS enemy=%s shapes=%d frames=%d writes=%d baseline=%d reduction=%.2f%% getchild=%d baseline_getchild=%d',
  enemyId, SHAPE_COUNT, FRAMES, lowCostWrites, baselineWrites, writeReduction, 0, baselineGetChild))
end
