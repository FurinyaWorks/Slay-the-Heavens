import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gameLayout } from '../scripts/game-ui-layout.mjs';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';
import { officialAssetsTheme, applyOfficialAssets } from '../scripts/official-assets-layout.mjs';
import { buildUiTheme } from '../scripts/build-ui-theme.mjs';
import { toLua } from '../scripts/build-lua-data.mjs';
import { deckCardTemplate, battlePileCardTemplate, splitDeckBrowserCard } from '../scripts/deck-ui-layout.mjs';
import { assertNativeUiCapacity } from '../scripts/build-ui.mjs';
import { nativeCandidateBuildArgs, qualityMaterialsArgs } from '../scripts/build-native-candidate.mjs';
import { nativeAudioBuildArgs } from '../scripts/build-native-audio-game.mjs';
import { loadTransparentCardIconsPack, loadDefectTransparentCardIconsPack } from '../scripts/art/transparent-card-icons.mjs';
import { runLua } from '../scripts/test-lua.mjs';

const all = node => [node, ...(node.children ?? node.controls ?? []).flatMap(all)];
const child = (node, name) => (node.children ?? node.controls ?? []).find(c => c.name === name);
const count = node => all(node).length;

function hexRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('A1 visual token invariants: class separation, Ineffa Uncommon orb isolation, and neutral distinction', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const ref = theme.officialAssets.stsCardReference;

  // Traveler Geo warm stone/bronze body vs Rare bright gold separation
  const [gr, gg, gb] = hexRgb(ref.character.outer);
  assert(gr > gb + 15, 'Traveler Geo outer body must remain warm stone-brown');
  assert(relativeLuminance(ref.character.bevel) < relativeLuminance(ref.rarity.rare.banner) - 0.35,
    'Traveler Geo common matte bronze bevel must stay clearly darker than Rare bright gold banner');

  // Ineffa cold steel-blue body vs Colorless charcoal vs Status neutral gray
  const ineffa = ref.classProfiles.ineffa;
  const colorless = ref.classProfiles.colorless;
  const status = theme.officialAssets.battleCardBodyMaterials.status;
  const [ir, ig, ib] = hexRgb(ineffa.body.outer);
  assert(ib > ir + 30 && ib > ig, 'Ineffa outer body must read clearly as cold steel-blue');
  assert(ir < 80, 'Ineffa frame must never introduce red accents');
  const [cr, cg, cb] = hexRgb(colorless.body.outer);
  assert(Math.max(cr, cg, cb) - Math.min(cr, cg, cb) <= 12, 'Colorless body must remain neutral charcoal');
  const [sr, sg, sb] = hexRgb(status.outerBevel);
  assert(sr === sg && sg === sb, 'Status body must remain pure neutral gray');
  assert(relativeLuminance(status.outerBevel) > relativeLuminance(colorless.body.outer) + 0.05,
    'Status lighter gray must stay visually distinct from darker Colorless charcoal');

  // Ineffa cost orb anti-collision: dark navy isolation border + bright silver ring + cool cyan core
  assert(relativeLuminance(ineffa.cost.rim) < 0.04, 'Ineffa cost orb isolation border must stay deep blue-black');
  assert(relativeLuminance(ineffa.cost.face) > 0.75, 'Ineffa cost orb outer ring must stay bright silver-white');
  const [or, og, ob] = hexRgb(ineffa.cost.light);
  assert(ob > or + 100 && og > or + 80, 'Ineffa cost orb core must stay cool ice-cyan');
  assert(relativeLuminance(ineffa.cost.light) < 0.62,
    'Ineffa cost orb core luminance stays bounded so white/green/red cost numerals remain legible');
});

for (const [tier, expectedMaterial, expectedFace] of [['A', 85, 132], ['B', 71, 118], ['C', 38, 85]]) {
  test(`A1 CP1 tier ${tier} preserves exact zero-extra-control budget and dispatches Geo/Ineffa/Colorless/Status/Curse cleanly`, t => {
    const dir = mkdtempSync(join(tmpdir(), `class-frames-${tier}-`));
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const theme = officialAssetsTheme(nativeTheme, { cardFaceTier: tier });
    const geometry = theme.officialAssets.stsCardReference.geometry;
    theme.officialAssets.stsCardReference.geometryByTier = { [tier]: geometry };
    const tree = gameLayout();
    const deck = deckCardTemplate(theme);
    applyOfficialAssets([tree, deck], theme);

    const face = all(tree).find(n => n.name === 'card1' && child(n, 'nativePlayableRim')?.children.length);
    const chrome = child(face, 'stsReferenceChrome');
    const back = child(face, 'stsReferenceBack');
    const rim = child(face, 'nativePlayableRim');
    assert.equal(count(chrome) + count(back) + count(rim), expectedMaterial);
    assert.equal(count(face), expectedFace);
    assert.equal(child(child(face, 'stsReferenceCost'), 'costMaterial').children.length, 3);
    assertNativeUiCapacity(face);

    const pile = battlePileCardTemplate(tree, deck);
    const parts = splitDeckBrowserCard(pile);
    for (const root of [pile, ...parts]) {
      assert(count(root) <= 72);
      assertNativeUiCapacity(root);
    }

    const themeFile = join(dir, 'theme.json');
    writeFileSync(themeFile, JSON.stringify(theme));
    buildUiTheme(themeFile, 'data', join(dir, 'abyss_theme.lua'));
    writeFileSync(join(dir, 'face.lua'), 'return ' + toLua(face));
    writeFileSync(join(dir, 'chunks.lua'), 'return ' + toLua([pile, ...parts]));

    const luaPath = join(dir, 'verify_class_frames.lua');
    writeFileSync(luaPath, `
package.path = ${toLua(dir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;')} .. package.path
local Skin = require('abyss_card_skin')
local Theme = require('abyss_theme')
local ref = Theme.officialAssets.stsCardReference

local function hexToRgba(hex)
  if not hex then return nil end
  local h = hex:gsub('^#', '')
  return {r=tonumber(h:sub(1,2),16), g=tonumber(h:sub(3,4),16), b=tonumber(h:sub(5,6),16), a=255}
end

local function control(spec)
  local c = {name=spec.name, children={}, order={}, visible=spec.visible~=false, kind=spec.kind,
    position=spec.position, size=spec.size, scale=spec.scale or {1,1}, imageId=spec.image,
    enableMask=spec.fill~=nil, rotation=spec.rotation or 0, pivot=spec.pivot or {.5,.5},
    imageColor=hexToRgba(spec.colour)}
  function c:GetChild(name) return self.children[name] end
  function c:GetChildren() return self.order end
  function c:SetVisible(v) self.visible = v end
  function c:SetSizeDelta(x,y) self.size = {x,y} end
  function c:SetLocalScale(x,y,z) self.scale = {x,y,z} end
  function c:SetLocalRotation(x,y,z) self.rotation = z end
  function c:SetAnchoredPosition(x,y) self.position = {x,y} end
  function c:SetImage(source,id) assert(source=='static'); self.imageId = id end
  function c:SetFillUnused() self.fill = false; self.enableMask = false end
  function c:SetFillHorizontal(dir,amount) assert(dir=='right' and amount==.5); self.fill = true; self.enableMask = true end
  function c:SetPivot(x,y) self.pivot = {x,y} end
  for _,s in ipairs(spec.children or {}) do
    local item = control(s); c.children[item.name] = item; c.order[#c.order+1] = item
  end
  return c
end

local function sameColor(a, b, label)
  assert(a and b and a.r == b.r and a.g == b.g and a.b == b.b,
    (label or 'color') .. ' mismatch: got ' .. tostring(a and a.r) .. ',' .. tostring(a and a.g) .. ',' .. tostring(a and a.b)
    .. ' expected ' .. tostring(b and b.r) .. ',' .. tostring(b and b.g) .. ',' .. tostring(b and b.b))
end

local api = {imageSource='static', imageFillRight='right', color=function(r,g,b,a) return {r=r,g=g,b=b,a=a or 255} end}
local box = control(require('face'))
local back = box:GetChild('stsReferenceBack')
local chrome = box:GetChild('stsReferenceChrome')
local costMat = box:GetChild('stsReferenceCost'):GetChild('costMaterial')
local bodyRoot = ${tier === 'C' ? 'back' : "back:GetChild('body')"}
local paperWell = assert(bodyRoot:GetChild('paperWell'))
local bodyOuter = assert(bodyRoot:GetChild(${tier === 'C' ? "'bodyFit'" : "'bodyFit_vertical'"}))
local well1 = assert(back:GetChild('portraits'):GetChild('well1'))
local bannerFront = assert(chrome:GetChild('banner'):GetChild(${tier === 'C' ? "'front_upper'" : "'front'"}))
local bannerSample = ${tier === 'C' ? 'bannerFront' : "bannerFront:GetChild('upper')"}

local function expectedBody(kind)
  if kind == 'ineffa' or kind == 'colorless' then return ref.classProfiles[kind].body end
  if kind == 'status' or kind == 'curse' then
    local n = Theme.officialAssets.battleCardBodyMaterials[kind]
    return {outer=n.outerBevel, shade=n.paperBevel, body=n.innerWell, bevel=n.leftCatchlight}
  end
  return ref.character
end

local function expectedCost(kind)
  return ref.classProfiles[kind] and ref.classProfiles[kind].cost or ref.cost
end

local function expectedWell(kind, cardType)
  local shape = (cardType == 'attack' or cardType == 'skill' or cardType == 'power') and cardType or 'skill'
  local profile = ref.classProfiles[kind]
  if profile and profile.artWells then return profile.artWells[shape] end
  local neutral = Theme.officialAssets.battleCardBodyMaterials[cardType]
  return neutral and neutral.artWell or Theme.cardSkin.artWells[shape]
end

-- 1. Full cross-matrix (2 classes x 3 rarities x 3 types = 18 cards)
for _, cls in ipairs({{'geo', 'red'}, {'ineffa', 'blue'}}) do
  for _, rarity in ipairs({'common', 'uncommon', 'rare'}) do
    for _, cardType in ipairs({'attack', 'skill', 'power'}) do
      local def = {id='probe_'..cls[1]..'_'..cardType, color=cls[2], type=cardType, rarity=rarity, cost=1}
      Skin.apply(box, def, api, {cost=1, baseCost=1, surfaceScope='battle'})
      local b = expectedBody(cls[1])
      local c = expectedCost(cls[1])
      sameColor(bodyOuter.imageColor, b.outer, cls[1]..'/outer')
      sameColor(paperWell.imageColor, b.body, cls[1]..'/body')
      sameColor(costMat:GetChild('rim').imageColor, c.rim, cls[1]..'/cost.rim')
      sameColor(costMat:GetChild('field').imageColor, c.face, cls[1]..'/cost.face')
      sameColor(costMat:GetChild('light').imageColor, c.light, cls[1]..'/cost.light')
      sameColor(bannerSample.imageColor, ref.rarity[rarity].banner, cls[1]..'/'..rarity..'/banner')
      if cardType == 'attack' then
        sameColor(well1.imageColor, expectedWell(cls[1], 'attack'), cls[1]..'/attack.well')
      end
    end
  end
end

-- 2. Same-type & same-rarity cross-class slot recycling (catches missing class in qualityMaterial cache!)
local sequence = {
  {'geo',       {id='strike',        name='球状闪电', color='red',       type='attack', rarity='common',   cost=1}},
  {'ineffa',    {id='strike_blue',   name='打击',     color='blue',      type='attack', rarity='common',   cost=1}},
  {'colorless', {id='swift_strike',  name='迅击',     color='colorless', type='attack', rarity='common',   cost=0}},
  {'status',    {id='slimed',        name='黏液',     color='colorless', type='status', rarity='common',   cost=1}},
  {'status',    {id='wound',         name='伤口',     color=nil,         type='status', rarity='common',   cost=-2}},
  {'curse',     {id='ascenders_bane',name='进阶之灾', color=nil,         type='curse',  rarity='curse',    cost=-2}},
  {'ineffa',    {id='consume',       name='消耗',     color='blue',      type='skill',  rarity='uncommon', cost=2}},
  {'colorless', {id='apotheosis',    name='升华',     color='colorless', type='skill',  rarity='rare',     cost=2}},
  {'geo',       {id='cleave',        name='顺劈斩',   color=nil,         type='attack', rarity='common',   cost=1}},
}
for _, item in ipairs(sequence) do
  local kind, def = item[1], item[2]
  Skin.apply(box, def, api, {cost=def.cost, baseCost=def.cost, surfaceScope='battle'})
  local b = expectedBody(kind)
  local c = expectedCost(kind)
  sameColor(bodyOuter.imageColor, b.outer, 'recycle '..def.id..' outer')
  sameColor(paperWell.imageColor, b.body, 'recycle '..def.id..' body')
  sameColor(costMat:GetChild('rim').imageColor, c.rim, 'recycle '..def.id..' cost.rim')
  sameColor(costMat:GetChild('field').imageColor, c.face, 'recycle '..def.id..' cost.face')
  sameColor(costMat:GetChild('light').imageColor, c.light, 'recycle '..def.id..' cost.light')
  assert(costMat.visible == (def.cost ~= -2), 'cost visibility for '..def.id)
  if def.type == 'attack' then
    sameColor(well1.imageColor, expectedWell(kind, 'attack'), 'recycle '..def.id..' attack well')
  end
end

-- 3. Interrupted cost tint write must not poison state.costKind cache
local lightPart = costMat:GetChild('light')
local savedColor = lightPart.imageColor
local failOnce = true
setmetatable(lightPart, {
  __newindex = function(self, k, v)
    if k == 'imageColor' and failOnce then failOnce = false; error('injected cost tint failure') end
    rawset(self, k, v)
  end,
})
rawset(lightPart, 'imageColor', nil)
local ok = pcall(Skin.apply, box, {id='ball_lightning', color='blue', type='attack', rarity='common', cost=1}, api, {cost=1, baseCost=1})
assert(not ok, 'expected injected cost tint error')
setmetatable(lightPart, nil)
Skin.apply(box, {id='ball_lightning', color='blue', type='attack', rarity='common', cost=1}, api, {cost=1, baseCost=1})
sameColor(lightPart.imageColor, expectedCost('ineffa').light, 'retry after interrupted cost tint')

-- 3b. Mid-write ownership loss (look.owns() -> false) must not commit partial body/cost cache
Skin.apply(box, {id='cleave', color='red', type='attack', rarity='common', cost=1}, api, {cost=1, baseCost=1})
local ticks = 0
Skin.apply(box, {id='ball_lightning', color='blue', type='attack', rarity='common', cost=1}, api, {
  cost=1, baseCost=1,
  owns=function() ticks = ticks + 1; return ticks <= 4 end,
})
-- Next owned apply of the same class must repaint fully (not skip via poisoned cache)
Skin.apply(box, {id='ball_lightning', color='blue', type='attack', rarity='common', cost=1}, api, {
  cost=1, baseCost=1, owns=function() return true end,
})
sameColor(bodyOuter.imageColor, expectedBody('ineffa').outer, 'retry after owns interruption outer')
sameColor(paperWell.imageColor, expectedBody('ineffa').body, 'retry after owns interruption body')
sameColor(costMat:GetChild('rim').imageColor, expectedCost('ineffa').rim, 'retry after owns interruption cost rim')
sameColor(costMat:GetChild('field').imageColor, expectedCost('ineffa').face, 'retry after owns interruption cost face')
sameColor(costMat:GetChild('light').imageColor, expectedCost('ineffa').light, 'retry after owns interruption cost light')

-- 4. Cost-down green & insufficient-energy dim preserve orb separation and cost visibility
Skin.apply(box, {id='zap', color='blue', type='skill', rarity='basic', cost=0}, api, {cost=0, baseCost=1, surfaceScope='battle'})
assert(box:GetChild('costDirection').text == '↓' and box:GetChild('costHalo').visible)
sameColor(box:GetChild('cost').fontColor, Theme.cardSkin.costTone.down, 'ineffa cost down ink')
Skin.apply(box, {id='meteor_strike', color='blue', type='attack', rarity='rare', cost=5}, api, {cost=5, baseCost=5, dim=true, blockReason='insufficient_energy', surfaceScope='battle'})
assert(box:GetChild('blockedVeil').visible and costMat.visible and box:GetChild('cost').visible)
sameColor(box:GetChild('cost').fontColor, Theme.cardSkin.costTone.up, 'ineffa insufficient energy ink')

-- 5. Read-only browser card template starts Geo and switches cleanly to Ineffa & Colorless
local originals = require('chunks')
local pile = control(originals[1]):GetChild('face')
local chunks = {}
for i = 2, #originals do local c = control(originals[i]); chunks[c.name] = c end
local pBack = chunks.AbyssDeckBrowserBack
local pBody = ${tier === 'C' ? 'pBack' : "pBack:GetChild('body')"}
local pOuter = assert(pBody:GetChild(${tier === 'C' ? "'bodyFit'" : "'bodyFit_vertical'"}))
local pCost = pile:GetChild('stsReferenceCost'):GetChild('costMaterial')
Skin.apply(pile, {id='ball_lightning', color='blue', type='attack', rarity='common', cost=1}, api,
  {cost=1, baseCost=1, templateKind='attack', templateMaterials=true, referenceParts=chunks, surfaceScope='deck'})
sameColor(pOuter.imageColor, expectedBody('ineffa').outer, 'browser ineffa outer')
sameColor(pCost:GetChild('rim').imageColor, expectedCost('ineffa').rim, 'browser ineffa cost rim')
sameColor(pBack:GetChild('portraits'):GetChild('well1').imageColor, expectedWell('ineffa', 'attack'), 'browser ineffa well')

Skin.apply(pile, {id='swift_strike', color='colorless', type='attack', rarity='uncommon', cost=0}, api,
  {cost=0, baseCost=0, templateKind='attack', templateMaterials=true, referenceParts=chunks, surfaceScope='deck'})
sameColor(pOuter.imageColor, expectedBody('colorless').outer, 'browser colorless outer')
sameColor(pCost:GetChild('field').imageColor, expectedCost('colorless').face, 'browser colorless cost face')

Skin.apply(pile, {id='cleave', color='red', type='attack', rarity='common', cost=1}, api,
  {cost=1, baseCost=1, templateKind='attack', templateMaterials=true, referenceParts=chunks, surfaceScope='deck'})
sameColor(pOuter.imageColor, expectedBody('geo').outer, 'browser geo restore outer')
sameColor(pCost:GetChild('light').imageColor, expectedCost('geo').light, 'browser geo restore cost light')

-- 6. resetReference clears caches cleanly
Skin.resetReference(box)
Skin.apply(box, {id='consume', color='blue', type='skill', rarity='uncommon', cost=2}, api, {cost=2, baseCost=2, surfaceScope='battle'})
sameColor(bodyOuter.imageColor, expectedBody('ineffa').outer, 'after resetReference ineffa outer')

print('CLASS_CARD_FRAMES_OK_' .. ${toLua(tier)})
`);
    const res = runLua(luaPath, { timeout: 30000 });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, new RegExp(`CLASS_CARD_FRAMES_OK_${tier}`));
  });
}

test('A3 formal build convergence: default v3 enables 75 cards & qualityMaterials while preserving opt-outs and Ineffa RC gate', () => {
  for (const parse of [nativeAudioBuildArgs, nativeCandidateBuildArgs]) {
    // Default formal production command needs zero extra flags
    const formal = parse(['base.gil']).options;
    assert.equal(formal.officialAssets, true);
    assert.equal(formal.refinedReleaseMonsterArt, true);
    assert.equal(formal.nativePageLifecycle, true);
    assert.equal(formal.artFeatures.cards, true);
    assert.equal(formal.qualityMaterials, true);
    assert.equal(formal.ineffaCharacter, undefined);

    // Release candidate default also enables cards + qualityMaterials while blocking ineffaCharacter
    const rc = parse(['base.gil', '--release-candidate']).options;
    assert.equal(rc.officialAssets, true);
    assert.equal(rc.refinedReleaseMonsterArt, true);
    assert.equal(rc.nativePageLifecycle, true);
    assert.equal(rc.artFeatures.cards, true);
    assert.equal(rc.qualityMaterials, true);
    assert.equal(rc.releaseCandidate, true);
    assert.throws(() => parse(['base.gil', '--release-candidate', '--feature=ineffa-character=true']), /ineffa character/i);

    // Non-release Ineffa candidate automatically gets 150 cards + qualityMaterials + ineffaCharacter
    const ineffa = parse(['base.gil', '--feature=ineffa-character=true']).options;
    assert.equal(ineffa.ineffaCharacter, true);
    assert.equal(ineffa.artFeatures.cards, true);
    assert.equal(ineffa.qualityMaterials, true);

    // Explicit opt-outs work cleanly
    for (const offFlag of ['--no-quality-materials', '--quality-materials=false']) {
      const noQ = parse(['base.gil', offFlag]).options;
      assert.equal(noQ.qualityMaterials, undefined, offFlag);
      assert.equal(noQ.artFeatures.cards, true, offFlag);
    }
    const noCards = parse(['base.gil', '--art-cards=false']).options;
    assert.equal(noCards.artFeatures.cards, false);
    assert.equal(noCards.qualityMaterials, true);

    // Legacy and v2 paths remain isolated
    const v2 = parse(['base.gil', '--official-assets']).options;
    assert.equal(Boolean(v2.refinedReleaseMonsterArt), false);
    assert.equal(v2.qualityMaterials, undefined);
    assert.equal(Boolean(v2.artFeatures.cards), false);

    const legacy = parse(['base.gil', '--art-version=legacy']).options;
    assert.equal(Boolean(legacy.officialAssets), false);
    assert.equal(legacy.qualityMaterials, undefined);
    assert.equal(legacy.artFeatures.cards, false);
  }

  // Duplicate/invalid quality material flags fail closed
  assert.throws(() => qualityMaterialsArgs(['--quality-materials', '--no-quality-materials']), /Duplicate/);
  assert.throws(() => qualityMaterialsArgs(['--quality-materials=maybe']), /Invalid/);
});

test('A4 combined full-screen card budget accounting across both 75-card packs and 10-card peak hand', () => {
  const geo = loadTransparentCardIconsPack();
  const ineffa = loadDefectTransparentCardIconsPack();
  assert.equal(geo.pack.cardCount, 75);
  assert.equal(ineffa.pack.cardCount, 75);
  assert(geo.maxShapes <= 56 && ineffa.maxShapes <= 54);
  const peakArtControlsPer10Hand = 10 * (Math.max(geo.maxShapes, ineffa.maxShapes) + 1);
  assert.equal(peakArtControlsPer10Hand, 10 * (geo.maxShapes + 1));
  assert.equal(peakArtControlsPer10Hand, 570);
  assert(peakArtControlsPer10Hand <= 600);

  // Verify Ineffa preallocated orb arc count stays separate (52 controls) without double-counting
  const layout = gameLayout();
  const orbArc = all(layout).find(n => n.name === 'orbArc');
  assert(orbArc, 'expected preallocated Ineffa orbArc container');
  assert(count(orbArc) <= 60, `orbArc direct/total controls ${count(orbArc)}`);
});
