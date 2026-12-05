import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {toLua} from '../scripts/build-lua-data.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {bindPageMaterials,pageMaterialNames} from '../scripts/page-material-templates.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {applyOfficialAssets, officialAssetsTheme} from '../scripts/official-assets-layout.mjs';
import {verifyPerformanceLayoutSource} from '../scripts/runtime-baseline/release-performance-layout.mjs';
import {runLua} from '../scripts/test-lua.mjs';
import {candidateBattleScene, controlCount, groundY} from '../scripts/v220-battle-scene-geometry.mjs';
import {chapterBattleSceneHost, chapterBattleScenes, fitSceneToSlots} from '../scripts/v220-chapter-battle-scenes.mjs';

const nativeTheme = JSON.parse(readFileSync(new URL('../data/presentation/ui_theme.json', import.meta.url), 'utf8'));
const children = node => node.controls ?? node.children ?? [];
const child = (node, name) => children(node).find(item => item.name === name);
const all = node => [node, ...children(node).flatMap(all)];
const images = node => node.kind === 'image' ? [node] : children(node).flatMap(images);
const isBasicShape = id => id >= 100001 && id <= 100006;

test('candidateBattleScene generates Acts 1, 2 and 3 with distinct spatial & colour identity and rejects other acts', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const [act1, act2, act3] = [1, 2, 3].map(act => candidateBattleScene(act, theme));

  assert.equal(groundY, 493);
  assert.deepEqual(act3.children.map(layer => layer.name), ['Depth', 'Ruins', 'Paving']);
  for (const invalid of [0, 4, -1, '3', null, undefined]) {
    assert.throws(() => candidateBattleScene(invalid, theme), /Expected act 1, 2 or 3/);
  }

  const act3Images = images(act3);
  const stretchImages = act3Images.filter(image => !isBasicShape(image.image));
  assert.deepEqual(
    stretchImages.map(image => [image.name, image.image]),
    [
      ['CelestialDomeGlow', 106057],
      ['AltarCelestialGlow', 106057],
      ['AbyssCanopy', 106095],
      ['NearDepth', 106095],
    ],
    'Act 3 stretch primitives align with the 4 existing stretch slots',
  );
  assert(act3Images.some(image => image.name.startsWith('WestNearDebris')), 'Act 3 preserves WestNearDebris');
  assert(act3Images.some(image => image.name.startsWith('EastNearDebris')), 'Act 3 preserves EastNearDebris');
  assert(act3Images.some(image => image.name === 'ContinuousStone'), 'Act 3 uses shared paving floor');

  const avgRgb = scene => {
    const list = images(scene);
    return [1, 3, 5].map(offset => list.reduce((sum, img) => sum + parseInt(img.colour.slice(offset, offset + 2), 16), 0) / list.length);
  };
  const [rgb1, rgb2, rgb3] = [act1, act2, act3].map(avgRgb);
  assert(rgb1[0] > rgb1[2], 'Act 1 basalt seal remains warm-dominant');
  assert(rgb2[1] > rgb2[0], 'Act 2 jade aqueduct remains cool-green-dominant');
  assert(rgb3[2] > rgb3[0] && rgb3[2] > rgb3[1], 'Act 3 beyond celestial ruins is cool abyssal violet-blue dominant');
});

test('chapterBattleScenes maps Act 3 into the existing 250-slot pool with 0 new controls and zero Act 1/2/Collector regression', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const plan = chapterBattleScenes(theme);
  const slots = images(plan.scene);

  assert.equal(plan.slotCount, 250);
  assert.equal(plan.batchSize, 60);
  assert.equal(slots.length, 250);
  assert.equal(controlCount(plan.scene), 256);
  assert(controlCount(plan.scene) <= 261, 'total control count stays within background budget');
  assert.equal(plan.scene.children.length, 5);
  assert(plan.scene.children.every(batch => batch.children.length <= 60));

  // Act 1 (zero startup rewrite), Act 2 (188 slots), Collector throne (206 slots) — net P_vis reduction!
  assert.equal(plan.rows.length, 3);
  assert.deepEqual(plan.rows.slice(0, 2).map(rows => rows.filter(Boolean).length), [211, 188]);
  assert.equal(slots.filter(slot => slot.visible === false).length, 39);

  // Act 3 is exported as a 1-indexed Lua array [false, false, act3Rows]
  assert(Array.isArray(plan.actRows), 'actRows must be an array so toLua emits integer Lua keys');
  assert.equal(plan.actRows[0], false);
  assert.equal(plan.actRows[1], false);
  const act3Rows = plan.actRows[2];
  assert(Array.isArray(act3Rows) && act3Rows.length === 250);
  const activeAct3 = act3Rows.filter(Boolean);
  assert(activeAct3.length >= 200 && activeAct3.length <= 250, `expected rich Act 3 scene, got ${activeAct3.length} active slots`);

  const stretchSlotIndices = slots.map((slot, i) => !isBasicShape(slot.image) ? i : -1).filter(i => i >= 0);
  assert.deepEqual(stretchSlotIndices, [
    1, 2, 3, 45, 46, 47, 48, 49, 50, 51,
    154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165,
    220, 221, 222, 223, 224, 225,
    242, 243, 244, 245, 246, 247, 248, 249,
  ]);
  for (const [i, row] of act3Rows.entries()) {
    if (row) {
      assert.equal(isBasicShape(row[0]), isBasicShape(slots[i].image), `slot ${i} renderer family must match`);
    }
  }

  // Significant visual divergence from both Act 1 and Act 2
  const diffFromAct1 = act3Rows.filter((row, i) => JSON.stringify(row) !== JSON.stringify(plan.rows[0][i])).length;
  const diffFromAct2 = act3Rows.filter((row, i) => JSON.stringify(row) !== JSON.stringify(plan.rows[1][i])).length;
  assert(diffFromAct1 >= 200, `Act 3 must differ substantially from Act 1 (${diffFromAct1}/250)`);
  assert(diffFromAct2 >= 200, `Act 3 must differ substantially from Act 2 (${diffFromAct2}/250)`);

  // Collector throne & 42 release monster stances remain intact
  const layout = gameLayout();
  applyOfficialAssets([layout], theme, {chapterScenes: plan});
  const stage = child(layout, 'stage') ?? layout;
  const battle = child(stage, 'battlePanel');
  const scene = child(battle, chapterBattleSceneHost);
  assert.equal(all(scene).length, 256);
  assert.deepEqual(child(battle, 'hero').position, [-324, -35]);
  const contact = theme.layout.enemyRow.groundContact;
  assert.equal(Object.keys(contact.feet).length, 35);
  assert.equal(Object.keys(contact.classification).length, 42);
  assert.equal(contact.classification.collector, 'perched');
  assert.equal(Object.values(contact.classification).filter(stance => stance === 'hovering').length, 5);

  const collectorChanged = plan.rows[2].filter((row, i) => JSON.stringify(row) !== JSON.stringify(plan.rows[1][i])).filter(Boolean);
  assert(collectorChanged.length > 0 && collectorChanged.every(row => isBasicShape(row[0])));
});

test('fitSceneToSlots throws at build time when a scene overflows or cannot match slot renderer families', () => {
  const basic = name => ({name, image: 100001});
  const stretch = name => ({name, image: 106057});
  const slots = [[basic('s0')], [stretch('s1')], [basic('s2')]];

  const ok = fitSceneToSlots(slots, [basic('a'), stretch('b')]);
  assert.deepEqual(ok.map(item => item?.name), ['a', 'b', undefined]);

  assert.throws(
    () => fitSceneToSlots(slots, [basic('a'), basic('b'), stretch('c')]),
    /cannot fit existing 3-slot pool/,
  );
  assert.throws(
    () => fitSceneToSlots(slots, [stretch('a'), stretch('b')]),
    /cannot fit existing 3-slot pool/,
  );
});

test('toLua() output renders Act 3 via Lua abyss_chapter_battle_scene without Act 2 fallback or Collector collision', t => {
  const theme = officialAssetsTheme(nativeTheme);
  const plan = chapterBattleScenes(theme);
  const {scene, ...chapterSceneData} = plan;
  const dir = mkdtempSync(join(tmpdir(), 'act3-battle-scene-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));

  const dataPath = join(dir, 'abyss_chapter_battle_scene_data.lua');
  writeFileSync(dataPath, 'return ' + toLua(chapterSceneData) + '\n', 'utf8');

  const slotsMeta = images(scene).map(slot => ({image: slot.image, visible: slot.visible}));
  const entryPath = join(dir, 'verify_act3_scene.lua');
  writeFileSync(entryPath, `
local Scene = require('abyss_chapter_battle_scene')
local data = dofile(${toLua(dataPath)})
local slotsMeta = ${toLua(slotsMeta)}

assert(data.slotCount == 250 and data.batchSize == 60)
assert(type(data.actRows) == 'table', 'actRows table missing')
assert(data.actRows[1] == false and data.actRows[2] == false, 'actRows[1..2] must be false placeholders')
assert(type(data.actRows[3]) == 'table', 'toLua must emit numeric key data.actRows[3]')
assert(data.actRows['3'] == nil, 'actRows must not use string key "3"')
assert(#data.actRows[3] == 250, 'actRows[3] must span all 250 slots')

local platform = {
  imageSource = 1,
  imageTypes = { basic = 1, stretch = 2 },
  imageFillRight = 3,
  color = function(r, g, b, a) return { r, g, b, a } end,
}

local writes = 0
local controls = {}
local batches = {}
for b = 1, 5 do
  batches['paintBatch' .. b] = {
    GetChild = function(_, name)
      local idx = tonumber(name:match('^paintSlot(%d+)$'))
      return assert(controls[idx], 'missing ' .. name)
    end
  }
end
for i, meta in ipairs(slotsMeta) do
  local c = {
    imageId = meta.image,
    imageType = meta.image > 100006 and platform.imageTypes.stretch or nil,
    visible = meta.visible,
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
  controls[i] = c
end

local host = {
  visible = true,
  GetChild = function(_, name) return assert(batches[name], 'missing ' .. name) end,
  SetVisible = function(self, v) writes = writes + 1; self.visible = v end,
}

local loads = 0
local swap = assert(Scene.bind(host, platform, function() loads = loads + 1; return data end))

-- Act 1: zero startup redraws
assert(swap(1) and writes == 0 and loads == 0)

local function assertMatches(rows, label)
  local visibleCount = 0
  for i = 1, 250 do
    local row = rows[i]
    local c = controls[i]
    if row then
      visibleCount = visibleCount + 1
      assert(c.visible == true, label .. ' slot ' .. i .. ' must be visible')
      assert(c.imageId == row[1], label .. ' slot ' .. i .. ' imageId mismatch')
      assert(c.pos[1] == row[2] and c.pos[2] == row[3], label .. ' slot ' .. i .. ' position mismatch')
      assert(c.size[1] == row[4] and c.size[2] == row[5], label .. ' slot ' .. i .. ' size mismatch')
      assert(c.imageColor[1] == row[12] and c.imageColor[2] == row[13] and c.imageColor[3] == row[14] and c.imageColor[4] == row[15], label .. ' slot ' .. i .. ' color mismatch')
    else
      assert(c.visible == false, label .. ' slot ' .. i .. ' must be hidden')
    end
  end
  return visibleCount
end

-- Switch to Act 3: must render Act 3 (NOT Act 2 fallback!)
assert(swap(3) and loads == 1 and host.visible)
local act3Visible = assertMatches(data.actRows[3], 'act3')
assert(act3Visible == ${plan.actRows[2].filter(Boolean).length}, 'unexpected Act 3 visible count: ' .. act3Visible)
-- Confirm Act 3 sky color differs from Act 2 sky color on slot 1
assert(controls[1].imageColor[3] ~= data.rows[2][1][14] or controls[1].imageColor[1] ~= data.rows[2][1][12], 'Act 3 must not fall back to Act 2')

-- Repeated swap(3) is a no-op
local priorWrites = writes
assert(swap(3) and writes == priorWrites)

-- Switch to Act 2 and Collector throne, then back to Act 3
local act2Expected = ${plan.rows[1].filter(Boolean).length}
local collectorExpected = ${plan.rows[2].filter(Boolean).length}
assert(swap(2) and assertMatches(data.rows[2], 'act2') == act2Expected)
assert(swap('act2_collector') and assertMatches(data.rows[3], 'collector') == collectorExpected)
assert(swap(3) and assertMatches(data.actRows[3], 'act3_return') == act3Visible)

-- Undefined Act 4 safely falls back to Act 2 (never Collector throne)
assert(swap(4) and assertMatches(data.rows[2], 'act4_fallback') == act2Expected)

-- Non-table sentinel in actRows[3] falls back cleanly to rows.act3 or Act 2
local sentinelData = {
  slotCount = 250, batchSize = 60,
  rows = { data.rows[1], data.rows[2], data.rows[3], act3 = data.actRows[3] },
  actRows = { false, false, true },
}
local swapFallback = assert(Scene.bind(host, platform, function() return sentinelData end))
assert(swapFallback(3) and assertMatches(data.actRows[3], 'sentinel_to_rows_act3') == act3Visible)
sentinelData.rows.act3 = false
assert(swapFallback(2) and assertMatches(data.rows[2], 'reset_act2') == act2Expected)
assert(swapFallback(3) and assertMatches(data.rows[2], 'sentinel_to_act2_fallback') == act2Expected)

print('ACT3_BATTLE_SCENE_LUA_PASS')
`, 'utf8');

  const result = runLua(entryPath);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /ACT3_BATTLE_SCENE_LUA_PASS/);
});

test('release-performance-layout authenticates the updated chapter scene and geometry sources without changing sceneSlots', () => {
  const root = new URL('..', import.meta.url);
  const contract = verifyPerformanceLayoutSource('2.2.0', path => readFileSync(new URL(path, root)));
  assert.equal(contract.sceneSlots, 249);
});

test('production chapter-scene lease reuses the authored paint batches and releases them between battles', t => {
  const dir=mkdtempSync(join(tmpdir(),'chapter-scene-lease-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildUI(dir,undefined,{officialAssets:true,refinedReleaseMonsterArt:true,nativePageLifecycle:true,qualityMaterials:true});
  const templateList=JSON.parse(readFileSync(join(dir,'game-ui-templates.json'),'utf8'));
  const layout=JSON.parse(readFileSync(join(dir,'game-ui.json'),'utf8'));
  const stage=child(layout,'stage');
  const mount=child(child(stage,'battlePanel'),chapterBattleSceneHost);
  assert.deepEqual(mount.children,[]);
  assert.equal(mount.visible,false);
  const materialNames=pageMaterialNames(templateList);
  const indices=Object.fromEntries(materialNames.map((name,i)=>[name,i+1]));
  const {chapterScene}=bindPageMaterials(indices,Object.values(indices),templateList);
  const actual=chapterScene.parts.map(part=>templateList.find(row=>row.name===part.name));
  const {scene,rows}=chapterBattleScenes(officialAssetsTheme(nativeTheme,{includeEnemyLowCostArt:false}));
  assert.deepEqual(actual.map((batch,i)=>({...batch,name:scene.children[i].name})),scene.children);
  assert.equal(chapterScene.parts.reduce((sum,part)=>sum+part.nodes,0),255);

  const entry=join(dir,'lease.lua');
  writeFileSync(entry,`
local Scene=require('abyss_chapter_battle_scene')
local Title=require('abyss_title_material')
local Reveal=require('abyss_page_reveal')
local data=dofile(${toLua(join(dir,'abyss_chapter_battle_scene_data.lua'))})
local binding=${toLua(chapterScene)}
local authored=${toLua(actual)}
local collector=${toLua(rows[2])}
assert(#data.rows==2 and #data.collectorChanges>0 and #data.collectorChanges<250)
local swap,failDestroy,failCreate,queuedClose
local function control(spec)
    local c={name=spec.name,visible=spec.visible~=false,imageId=spec.image,children={},alive=true}
    for _,child in ipairs(spec.children or {})do c.children[child.name]=control(child)end
    function c:GetChild(name)assert(self.alive);return self.children[name] end
    function c:GetChildren()
        assert(self.alive)
        local result={};for _,child in pairs(self.children)do result[#result+1]=child end;return result
    end
    function c:SetVisible(value) assert(self.alive);self.visible=value end
    function c:SetAsLastSibling() assert(self.alive) end
    function c:SetImage(_,image)
        assert(self.alive);self.imageId=image
        if queuedClose then queuedClose=nil;assert(swap()==false) end
    end
    for _,name in ipairs({'SetPivot','SetLocalScale','SetLocalRotation','SetSizeDelta','SetAnchoredPosition',
        'SetFillUnused','SetFillHorizontal'})do c[name]=function(self)assert(self.alive)end end
    return c
end
local mount=control({name='chapterBattleScene',visible=false})
local stage=control({name='stage',children={{name='battlePanel'}}})
stage.children.battlePanel.children.chapterBattleScene=mount
local function instantiate(index,parent,name)
    assert(parent==mount)
    for i,part in ipairs(binding.parts)do if part.templateIndex==index then
        local root=control(authored[i]);parent.children[name]=root
        if failCreate then failCreate=nil;return false end -- Attached before failing: reclaim it too.
        return root
    end end
    error('bad template index')
end
local function retire(root)
    if failDestroy then return false end
    local children=root:GetChildren()
    for _,image in ipairs(children)do image.alive=false end
    root.alive=false;mount.children[root.name]=nil
end
local material=Title.new(stage,{groups={binding}},instantiate,retire)
material.parts=binding.parts
swap=Scene.bind(mount,{chapterMaterial=material,imageTypes={stretch=2},color=function(...)return {...}end},function()return data end)
assert(not mount.visible and #mount:GetChildren()==0)
failCreate=true
assert(swap(1) and mount.visible and #mount:GetChildren()==5)
assert(not data.rows[3])
assert(swap('act2_collector') and #data.rows[3]==#collector)
for i,row in ipairs(collector)do
    local actual=data.rows[3][i]
    if row then for j,value in ipairs(row)do assert(actual[j]==value) end else assert(actual==false) end
end
failDestroy=true
assert(not swap() and #mount:GetChildren()==5 and not mount.visible)
assert(not swap(2) and not material.wanted and material.dirty and #mount:GetChildren()==5)
local covered,reason,progress=Scene.ready(material)
assert(covered==false and reason==nil and progress=='chapter:waiting')
local cover=control({name='cover'})
local gate=Reveal.new(cover,function()return Scene.ready(material)end)
local intent={page='battlePanel',mode='battle',phase='combat'}
assert(not gate:step(intent,1/60) and cover.visible and gate.state=='preparing' and gate.error==nil)
local retries,released=Scene.retryRelease(material,14)
assert(retries==0 and not released and not material.wanted and material.dirty)
failDestroy=nil
retries,released=Scene.retryRelease(material,14)
assert(retries==0 and released and not material.dirty and #mount:GetChildren()==0)
assert(not gate:step(intent,1/60) and cover.visible and gate.state=='preparing')
assert(swap(3) and #mount:GetChildren()==5)
assert(not gate:step(intent,1/60) and gate:step(intent,1/60) and not cover.visible and gate.state=='visible')
queuedClose=true
assert(swap(2) and #mount:GetChildren()==0 and not mount.visible)
assert(swap(1) and mount.visible and #mount:GetChildren()==5)
print('CHAPTER_BATTLE_SCENE_LEASE_PASS')
`,'utf8');
  const result=runLua(entry);
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,/CHAPTER_BATTLE_SCENE_LEASE_PASS/);
});
