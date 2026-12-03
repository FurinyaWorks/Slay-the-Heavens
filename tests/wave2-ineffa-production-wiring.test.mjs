import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
  ineffaSelectionPath,
  ineffaSelectionForeground,
  ineffaBattleNativePath,
  ineffaBattleNative,
  ineffaSlotIconPath,
  approvedBattleNative,
  writePortraitModule,
  portraitInventory,
  portraitRuntimeInventory,
  portraitRuntimeInputs,
  attachOfficialPortraits,
} from '../scripts/official-portraits.mjs';
import { lumineSelectionBackground } from '../scripts/lumine-selection-background.mjs';
import { gameLayout } from '../scripts/game-ui-layout.mjs';
import { battleLayout, enemyPowerTemplate } from '../scripts/ui-layout.mjs';
import { monsterActorTemplate } from '../scripts/monster-art.mjs';
import { readyArtTemplates } from '../scripts/art/ready-card-runtime.mjs';
import { withViewport } from '../scripts/viewport-layout.mjs';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';
import { officialAssetsTheme, applyOfficialAssets } from '../scripts/official-assets-layout.mjs';
import { applyOfficialNoncombatLayout } from '../scripts/noncombat-v25-layout.mjs';
import { attachEntranceLayers } from '../scripts/ui-entrance-layout.mjs';
import { assertNativeUiCapacity, buildUI } from '../scripts/build-ui.mjs';
import { buildUiTheme } from '../scripts/build-ui-theme.mjs';
import { buildLuaData, toLua } from '../scripts/build-lua-data.mjs';
import { deckCardTemplate, battlePileCardTemplate } from '../scripts/deck-ui-layout.mjs';
import {
  transparentCardIconsPath,
  defectTransparentCardIconsPath,
  transparentCardIconsProfile,
} from '../scripts/art/transparent-card-icons.mjs';
import {
  prepareReadyCardAssets,
  writeReadyCardAssets,
  readyArtSourceInputs,
  readyArtRuntimeInventory,
  bindReadyArtTemplates,
} from '../scripts/art/ready-card-runtime.mjs';
import { artFeatureReceipt, artBuildOptionsFromReceipt } from '../scripts/art-features.mjs';
import {
  refinedReleaseOfficialAssetsProfile,
  refinedReleaseOfficialAssetFlags,
  officialAssetFlagsFor,
} from '../scripts/official-assets-profile.mjs';
import { sourceInputs } from '../scripts/build-native-candidate.mjs';
import { auditAssetInputs } from '../scripts/audit-native-candidate.mjs';
import { candidateScriptFiles, qualityPageMaterialModules } from '../scripts/native-candidate-scripts.mjs';
import { refinedReleaseMonsterRegistry } from '../scripts/refined-release-monsters.mjs';
import { fileRecord } from '../scripts/evidence-files.mjs';
import { runLua } from '../scripts/test-lua.mjs';

const children = node => node?.controls ?? node?.children ?? [];
const child = (node, name) => children(node).find(c => c.name === name);
const sha256 = value => createHash('sha256').update(value).digest('hex');

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('character selection composition mounts ineffaSelectionForeground, figure hosts, 84-primitive slot icon, and >=2 infoMotion slots', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const layout = withViewport(gameLayout(), theme);
  attachOfficialPortraits(layout, { selectionAvatar: true, battlePortrait: true });
  applyOfficialNoncombatLayout(layout, theme);
  // Idempotency check
  applyOfficialNoncombatLayout(layout, theme);

  const stage = child(layout, 'stage');
  attachEntranceLayers(stage, theme, true); // even legacy boolean=true must keep >= 2 slots
  assertNativeUiCapacity(layout);

  const panel = child(stage, 'characterPanel');
  const names = children(panel).map(c => c.name);
  assert.equal(names.filter(n => n === 'lumineSelectionBackground').length, 1);
  assert.equal(names.filter(n => n === 'ineffaSelectionForeground').length, 1);
  assert(names.indexOf('lumineSelectionBackground') < names.indexOf('v25Background'));
  assert.equal(names.indexOf('ineffaSelectionForeground'), names.indexOf('v25Background') + 1);
  assert(names.indexOf('ineffaSelectionForeground') < names.indexOf('details'));
  assert(names.indexOf('ineffaSelectionForeground') < names.indexOf('v25Roster'));
  assert(names.indexOf('ineffaSelectionForeground') < names.indexOf('cancel'));
  assert(names.indexOf('ineffaSelectionForeground') < names.indexOf('confirm'));

  for (const hostName of ['lumineSelectionBackground', 'ineffaSelectionForeground']) {
    const host = child(panel, hostName);
    assert.deepEqual(host.position, [0, 0]);
    assert.deepEqual(host.size, [1280, 720]);
    assert.equal(host.visible, false);
    const figure = child(host, 'figure');
    assert(figure, `${hostName} must have figure child`);
    assert.deepEqual(figure.size, [1280, 720]);
    assert.equal(figure.visible, false);
  }

  // infoMotion must have >= 2 slots to prevent dual-character switching crash
  const infoMotion = child(child(panel, 'details'), 'infoMotion');
  assert(children(infoMotion).length >= 2, `expected >= 2 infoMotion slots, got ${children(infoMotion).length}`);

  // Ineffa slot icon in v25Roster/locked1/defectEmblem: 84 primitives, chunked <= 60, hidden by default
  const locked1 = child(child(panel, 'v25Roster'), 'locked1');
  const defectEmblem = child(locked1, 'defectEmblem');
  assert.equal(defectEmblem.visible, false, 'defectEmblem starts hidden so competition-two-act stays 0-regression');
  const slotIcon = child(defectEmblem, 'ineffaSlotIcon');
  assert(slotIcon && slotIcon.kind === 'container');
  const parts = children(slotIcon);
  assert.equal(parts.length, 2);
  assert.equal(children(parts[0]).length, 60);
  assert.equal(children(parts[1]).length, 24);
  const allFacets = parts.flatMap(children);
  assert.equal(allFacets.length, 84);
  assert.equal(allFacets.filter(f => f.fill?.from === 'right' && f.fill?.amount === 0.5).length, 24);
  assert(allFacets.every(f => f.raycastTarget === false));
});

test('official-portraits preserves frozen Lumine SHA256s and appends SHA256-verified Ineffa selectionVariants & battleVariants', t => {
  const dir = makeTempDir(t, 'abyss-wave2-portraits-');
  const lumineSel = lumineSelectionBackground();
  const lumineBattle = approvedBattleNative();
  const ineffaSel = ineffaSelectionForeground();
  const ineffaBattle = ineffaBattleNative();

  assert.equal(lumineSel.count, 1600);
  assert.equal(lumineBattle.count, 464);
  assert.equal(lumineBattle.jsonSha256, 'a0c792109a74f71be0a52d9a59f39828e1d4818ce8d1bba915606b984d89f831');
  assert.equal(ineffaSel.count, 1121);
  assert.equal(ineffaSel.width, 1280);
  assert.equal(ineffaSel.height, 720);
  assert.equal(ineffaSel.transparent, true);
  assert.equal(ineffaBattle.count, 499);
  assert.equal(ineffaBattle.width, 133);
  assert.equal(ineffaBattle.height, 133);
  assert.equal(ineffaBattle.transparent, true);

  const source = writePortraitModule(dir, {
    officialAssets: true,
    selectionAvatar: true,
    battlePortrait: true,
    imageTemplateIndex: 41,
    containerTemplateIndex: 73,
    selectionHalfImageTemplateIndex: 99,
  });
  assert.match(source, /selectionHalfImagePrefabId=99/);
  assert.match(source, /lowpolyLumine=/);
  assert.match(source, /battleApprovedNative=/);
  assert.match(source, /selectionVariants=/);
  assert.match(source, /ineffaSelectionForeground/);
  assert.match(source, /battleVariants=/);

  const inv = portraitRuntimeInventory(dir);
  assert.equal(inv.selectionUses, 'lowpolyLumine');
  assert.equal(inv.assets.find(a => a.asset === 'lowpolyLumine').images, 1600);
  assert.equal(inv.assets.find(a => a.asset === 'traveler-geo/portraits/lumine-native-v1').images, 464);

  // Tampering with Ineffa selectionVariants or battleVariants must be rejected
  const file = join(dir, 'abyss_traveler_portrait_assets.lua');
  writeFileSync(file, source.replace('["count"]=1121', '["count"]=1120'));
  assert.throws(() => portraitRuntimeInventory(dir), /official selection schema/);
  writeFileSync(file, source.replace('["count"]=499', '["count"]=498'));
  assert.throws(() => portraitRuntimeInventory(dir), /Official battle drawing differs/);

  const inputs = portraitRuntimeInputs({ selectionAvatar: true, battlePortrait: true });
  assert(inputs.includes(ineffaSelectionPath));
  assert(inputs.includes(ineffaBattleNativePath));
  assert(inputs.includes(ineffaSlotIconPath));
});

test('Lua runtime end-to-end: Lumine <-> Ineffa selection & battle portrait lifecycles and GameUI switching', t => {
  const dir = makeTempDir(t, 'abyss-wave2-lua-portraits-');
  // Base buildUI provides abyss_presentation.lua without requiring LFS portrait PNGs
  buildUI(dir);
  buildLuaData('data', join(dir, 'abyss_data.lua'));

  // Build real official layout with Ineffa hosts & >= 2 infoMotion slots
  const sourceTheme = JSON.parse(readFileSync('data/presentation/ui_theme.json', 'utf8').replace(/^\uFEFF/, ''));
  const theme = officialAssetsTheme(sourceTheme, { includeEnemyLowCostArt: false });
  const battle = battleLayout();
  const layout = withViewport(gameLayout(), theme);
  const templates = [deckCardTemplate(), ...readyArtTemplates(), monsterActorTemplate(null), enemyPowerTemplate()];
  attachOfficialPortraits(layout, { selectionAvatar: true, battlePortrait: true });
  applyOfficialAssets([battle, layout, ...templates], theme, { includeEnemyLowCostArt: false });
  templates.push(battlePileCardTemplate(layout, templates[0]));
  const stage = child(layout, 'stage');
  attachEntranceLayers(stage, theme, 2);
  for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);

  const officialThemePath = join(dir, 'official-assets-theme.json');
  writeFileSync(officialThemePath, JSON.stringify(theme));
  buildUiTheme(officialThemePath, undefined, join(dir, 'abyss_theme.lua'));
  writeFileSync(join(dir, 'abyss_ui_layout.lua'), `return ${toLua(layout.controls)}\n`, 'utf8');
  writeFileSync(join(dir, 'abyss_ui_templates.lua'),
    `return ${toLua(Object.fromEntries(templates.map(tpl => [tpl.name, tpl])))}\n`, 'utf8');

  // Generate real official abyss_traveler_portrait_assets.lua (no art-render-v2.json -> no LFS PNG check)
  rmSync(join(dir, 'art-render-v2.json'), { force: true });
  writePortraitModule(dir, {
    officialAssets: true,
    selectionAvatar: true,
    battlePortrait: true,
    imageTemplateIndex: 41,
    containerTemplateIndex: 73,
    selectionHalfImageTemplateIndex: 99,
  });

  const runner = join(dir, 'run_wave2_portraits.lua');
  writeFileSync(runner, `
package.path = ${toLua(dir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;')} .. package.path
dofile('tests/lua/wave2_ineffa_portraits.lua')
`);
  const result = runLua(runner, { timeout: 60000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /WAVE2_INEFFA_PORTRAITS_PASS/);
});

test('150 transparent 120x82 card icons (75 Traveler Geo + 75 Ineffa) wiring, receipt verification, and cards=false exclusion', t => {
  const dir = makeTempDir(t, 'abyss-wave2-150-cards-');
  const defectProvenance = {
    sourceRepo: 'FurinyaWorks/Slay-the-Heavens',
    sourceCommit: 'wave2-ineffa-icons-v1',
  };

  // cards=true under officialAssets packs all 150 unique cards
  const prepared150 = prepareReadyCardAssets({
    officialAssets: true,
    includeDefect: true,
    defectProvenance,
  });
  assert.equal(Object.keys(prepared150).length, 150);
  assert(prepared150.strike && prepared150.bash && prepared150.cleave);
  assert(prepared150.strike_blue && prepared150.defend_blue && prepared150.zap && prepared150.dualcast && prepared150.electrodynamics);

  writeReadyCardAssets(dir, {
    prepared: prepared150,
    officialAssets: true,
    includeDefect: true,
    defectProvenance,
  });
  const inv150 = readyArtRuntimeInventory(dir);
  assert.equal(inv150.renderProfile, transparentCardIconsProfile);
  assert.deepEqual(inv150.canvas, [120, 82]);
  assert.equal(inv150.transparentForeground, true);
  assert.equal(inv150.assetCount, 150);
  assert.equal(inv150.maxShapesPerPool, 59);
  assert.equal(inv150.peakDynamicControls, 600);

  // sourceInputs includes both packs when officialAssets && cards=true, and excludes both when cards=false
  const inputsOn = sourceInputs(process.cwd(), {
    officialAssets: true,
    refinedReleaseMonsterArt: true,
    artFeatures: officialAssetFlagsFor({ refinedReleaseMonsterArt: true, cards: true }),
  }).map(r => r.path);
  assert(inputsOn.includes(transparentCardIconsPath));
  assert(inputsOn.includes(defectTransparentCardIconsPath));
  assert(!inputsOn.some(p => p.includes('runtime-candidate/rectangles.json')));

  const inputsOff = sourceInputs(process.cwd(), {
    officialAssets: true,
    refinedReleaseMonsterArt: true,
    artFeatures: refinedReleaseOfficialAssetFlags,
  }).map(r => r.path);
  assert(!inputsOff.includes(transparentCardIconsPath));
  assert(!inputsOff.includes(defectTransparentCardIconsPath));

  // Build valid 150-card official v3 receipt and verify artBuildOptionsFromReceipt + auditAssetInputs
  const geoRec = fileRecord(resolve(transparentCardIconsPath), process.cwd());
  const defRec = fileRecord(resolve(defectTransparentCardIconsPath), process.cwd());
  const monsterRec = fileRecord(resolve(refinedReleaseMonsterRegistry), process.cwd());
  const v3CardsFlags = officialAssetFlagsFor({ refinedReleaseMonsterArt: true, cards: true });
  const receipt150 = {
    sourceCommit: 'a'.repeat(40),
    candidate: { sha256: 'b'.repeat(64) },
    officialAssetsProfile: refinedReleaseOfficialAssetsProfile,
    refinedReleaseMonsterArt: true,
    artFeatures: artFeatureReceipt(v3CardsFlags),
    readyCardArt: {
      enabled: true,
      ...inv150,
      imageTemplateIndex: 1001,
      containerTemplateIndex: 1002,
      halfImageTemplateIndex: 1003,
      inputs: [
        { path: transparentCardIconsPath, sha256: geoRec.sha256, bytes: geoRec.bytes },
        { path: defectTransparentCardIconsPath, sha256: defRec.sha256, bytes: defRec.bytes },
      ],
    },
    nativeMonsterArt: {
      enabled: true,
      assetCount: 42,
      bindingCount: 42,
      capacity: 115,
      allocation: 'per-drawable-actor-instance',
      inputs: [{ path: refinedReleaseMonsterRegistry, sha256: monsterRec.sha256, bytes: monsterRec.bytes }],
    },
    officialPortraits: {
      ...portraitInventory(refinedReleaseOfficialAssetFlags, { officialAssets: true }),
      imageTemplateIndex: 1001,
      containerTemplateIndex: 1002,
      selectionHalfImageTemplateIndex: 1003,
      inputs: portraitRuntimeInputs(refinedReleaseOfficialAssetFlags).map(path => ({ path, sha256: 'c'.repeat(64), bytes: 1 })),
    },
  };

  const parsed = artBuildOptionsFromReceipt(receipt150);
  assert.equal(parsed.officialAssets, true);
  assert.equal(parsed.refinedReleaseMonsterArt, true);
  assert.equal(parsed.artFeatures.cards, true);

  const audited = auditAssetInputs(receipt150);
  assert(audited.paths.includes(transparentCardIconsPath));
  assert(audited.paths.includes(defectTransparentCardIconsPath));
  assert(audited.paths.includes(ineffaSelectionPath));
  assert(audited.paths.includes(ineffaBattleNativePath));
  assert(audited.paths.includes(ineffaSlotIconPath));

  // Negative controls: 150 cards with only 1 input must fail closed; cards=false excludes both
  const missingDefectInput = structuredClone(receipt150);
  missingDefectInput.readyCardArt.inputs = [missingDefectInput.readyCardArt.inputs[0]];
  assert.throws(() => artBuildOptionsFromReceipt(missingDefectInput), /transparent 120x82 icons pack/);

  const badCount = structuredClone(receipt150);
  badCount.readyCardArt.assetCount = 149;
  assert.throws(() => artBuildOptionsFromReceipt(badCount), /transparent 120x82 icons/);

  const receiptOff = structuredClone(receipt150);
  receiptOff.artFeatures = artFeatureReceipt(refinedReleaseOfficialAssetFlags);
  delete receiptOff.readyCardArt;
  const auditedOff = auditAssetInputs(receiptOff);
  assert(!auditedOff.paths.includes(transparentCardIconsPath));
  assert(!auditedOff.paths.includes(defectTransparentCardIconsPath));

  // Lua runtime binds and renders cards from BOTH Traveler Geo and Ineffa out of the single 150-card asset module
  buildUI(dir);
  buildLuaData('data', join(dir, 'abyss_data.lua'));
  writeReadyCardAssets(dir, { prepared: prepared150, officialAssets: true, includeDefect: true, defectProvenance });
  bindReadyArtTemplates(dir, { image: { templateIndex: 41 }, group: { templateIndex: 73 }, half: { templateIndex: 99 } }, { enabled: true, requireHalf: true });
  const luaVerify = join(dir, 'verify_150_cards.lua');
  writeFileSync(luaVerify, `
package.path = ${toLua(dir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;')} .. package.path
local Data = require('abyss_data')
local Profiles = require('abyss_character_profiles')
local Assets = require('abyss_ready_card_assets')
local Presentation = require('abyss_presentation')
local Display = require('abyss_card_display')
local CharPres = require('abyss_character_presentation')
local count = 0
for _ in pairs(Assets) do count = count + 1 end
assert(count == 150, 'expected 150 transparent card assets, got ' .. count)
Display.bindNativeAssets(Presentation, Assets)
assert(Presentation.strike and Presentation.strike.nativeArt == Assets.strike)
assert(Presentation.cleave and Presentation.cleave.nativeArt == Assets.cleave)
local defectData = Profiles.prepare(Data, 'defect')
local defectPres = CharPres.prepare(Presentation, defectData)
assert(defectPres.strike_blue and defectPres.strike_blue.nativeArt == Assets.strike_blue)
assert(defectPres.zap and defectPres.zap.nativeArt == Assets.zap)
assert(defectPres.dualcast and defectPres.dualcast.nativeArt == Assets.dualcast)
assert(defectPres.electrodynamics and defectPres.electrodynamics.nativeArt == Assets.electrodynamics)
print('CARDS_150_BIND_PASS')
`);
  const luaRes = runLua(luaVerify, { timeout: 30000 });
  assert.equal(luaRes.status, 0, luaRes.stdout + luaRes.stderr);
  assert.match(luaRes.stdout, /CARDS_150_BIND_PASS/);
});

test('qualityMaterials is explicitly forwarded to candidateScriptFiles in build-native-candidate and audit-native-candidate', t => {
  const dir = makeTempDir(t, 'abyss-wave2-quality-scripts-');
  buildUI(dir);
  buildLuaData('data', join(dir, 'abyss_data.lua'));

  const withQuality = new Set(candidateScriptFiles('src/lua', dir, undefined, { releaseCandidate: false, qualityMaterials: true }).map(r => r.name));
  const withoutQuality = new Set(candidateScriptFiles('src/lua', dir, undefined, { releaseCandidate: false, qualityMaterials: false }).map(r => r.name));
  for (const mod of qualityPageMaterialModules) {
    assert(withQuality.has(mod), `qualityMaterials=true must package ${mod}`);
    assert(!withoutQuality.has(mod), `qualityMaterials=false must exclude ${mod}`);
  }

  // Verify both build-native-candidate.mjs and audit-native-candidate.mjs explicitly forward {releaseCandidate, qualityMaterials}
  const candSrc = readFileSync('scripts/build-native-candidate.mjs', 'utf8');
  const auditSrc = readFileSync('scripts/audit-native-candidate.mjs', 'utf8');
  assert.match(candSrc, /candidateScriptFiles\([\s\S]*?\{releaseCandidate,\s*qualityMaterials\}/);
  assert.match(auditSrc, /candidateScriptFiles\([\s\S]*?\{releaseCandidate,\s*qualityMaterials\}/);

  // Verify build-ui.mjs does not pass singleCharacter=true to attachEntranceLayers
  const buildUiSrc = readFileSync('scripts/build-ui.mjs', 'utf8');
  assert.doesNotMatch(buildUiSrc, /attachEntranceLayers\([^)]*experimentalCharacters\s*===\s*false\s*\)/);
  assert.equal(readyArtSourceInputs(process.cwd(), { officialAssets: true, includeDefect: true }).length, 2);
});
