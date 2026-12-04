import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
  loadTransparentCardIconsPack,
  loadDefectTransparentCardIconsPack,
  validateTransparentCardIconsPack,
  expectedTravelerGeoCardRoster,
  expectedDefectCardRoster,
  prepareTransparentCardIconAssets,
  transparentCardIconSourceInputs,
  transparentCardIconsPath,
  defectTransparentCardIconsPath,
  transparentCardIconsProfile,
} from '../scripts/art/transparent-card-icons.mjs';
import {
  attachReadyCardHosts,
  bindReadyArtTemplates,
  readyArtRuntimeInventory,
  readyArtSourceInputs,
  writeReadyCardAssets,
} from '../scripts/art/ready-card-runtime.mjs';
import {
  officialAssetsProfile,
  refinedReleaseOfficialAssetsProfile,
  officialAssetFlags,
  refinedReleaseOfficialAssetFlags,
  officialAssetFlagsFor,
  matchesOfficialAssetFlags,
  validateOfficialAssets,
  officialAssetsFromReceipt,
} from '../scripts/official-assets-profile.mjs';
import { artBuildOptionsFromReceipt, artFeatureReceipt } from '../scripts/art-features.mjs';
import { buildUI, assertNativeUiCapacity } from '../scripts/build-ui.mjs';
import { buildNativeCandidate, nativeCandidateBuildArgs, sourceInputs } from '../scripts/build-native-candidate.mjs';
import { nativeAudioBuildArgs } from '../scripts/build-native-audio-game.mjs';
import { verifyUiCandidateInputs } from '../scripts/verify-ui-acceptance.mjs';
import { runLua } from '../scripts/test-lua.mjs';
import { buildLuaData, toLua } from '../scripts/build-lua-data.mjs';
import { battleLayout } from '../scripts/ui-layout.mjs';
import { gameLayout } from '../scripts/game-ui-layout.mjs';
import { withViewport } from '../scripts/viewport-layout.mjs';
import { deckCardTemplate, battlePileCardTemplate, qualityBrowserTemplates, splitDeckBrowserCard } from '../scripts/deck-ui-layout.mjs';
import { applyOfficialAssets, officialAssetsTheme } from '../scripts/official-assets-layout.mjs';
import { assertOfficialRunContracts } from '../scripts/official-run-layout.mjs';
import { chapterBattleScenes } from '../scripts/v220-chapter-battle-scenes.mjs';
import { prepareCardQuality } from '../scripts/card-quality-templates.mjs';
import { bindPageMaterials, pageMaterialBindingSource } from '../scripts/page-material-templates.mjs';
import { packNativeScript } from '../scripts/native-script-storage.mjs';

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function collectNodes(tree, predicate, path = '', out = []) {
  const current = path ? `${path}/${tree.name ?? ''}` : (tree.name ?? '');
  if (predicate(tree, current)) out.push({ path: current, node: tree });
  for (const child of tree.controls ?? tree.children ?? []) collectNodes(child, predicate, current, out);
  return out;
}

function stripArtSamples(node) {
  const clone = structuredClone(node);
  function visit(cur) {
    if (Array.isArray(cur.controls)) {
      cur.controls = cur.controls.filter(c => c.name !== 'artSamples');
      cur.controls.forEach(visit);
    }
    if (Array.isArray(cur.children)) {
      cur.children = cur.children.filter(c => c.name !== 'artSamples');
      cur.children.forEach(visit);
    }
  }
  visit(clone);
  return clone;
}

function portraitPngsMaterialized() {
  for (const rel of [
    'art/characters/traveler-geo/portraits/avatar96/preview-native-1x.png',
    'art/characters/traveler-geo/portraits/battle133/preview-native-1x.png',
  ]) {
    const head = readFileSync(rel).subarray(0, 8).toString('hex');
    if (head !== '89504e470d0a1a0a') return false;
  }
  return true;
}

test('75 transparent 120x82 Traveler Geo card icons match data/cards.json 1:1 with strict geometry & provenance', () => {
  const roster = expectedTravelerGeoCardRoster();
  const { pack, maxShapes, totalShapes, totalMasked, bytes } = loadTransparentCardIconsPack();
  assert.equal(pack.cardCount, 75);
  assert.deepEqual(pack.canvas, [120, 82]);
  assert.equal(pack.transparentForeground, true);
  assert.equal(pack.renderProfile, transparentCardIconsProfile);
  assert.equal(pack.sourceRepo, 'FurinyaDev/Slay-the-Heavens-Fork-A');
  assert.equal(pack.sourceCommit, '70141cebad49493c956143157ed869de987097e1');

  const types = { attack: 0, skill: 0, power: 0 };
  const counts = [];
  for (const [id, entry] of Object.entries(pack.cards)) {
    types[entry.type]++;
    counts.push(entry.rows.length);
    assert.equal(entry.type, roster[id], `card type mismatch for ${id}`);
  }
  counts.sort((a, b) => a - b);
  assert.deepEqual(types, { attack: 32, skill: 29, power: 14 });
  assert.equal(counts[0], 22);
  assert.equal(counts[Math.floor(counts.length / 2)], 38);
  assert.equal(maxShapes, 56);
  assert(maxShapes <= 60, `maxShapes must remain within 60-control budget, got ${maxShapes}`);
  assert.equal(totalShapes, 2809);
  assert.equal(totalMasked, 534);
  assert(bytes < 426 * 1024, `pack must remain lightweight (<426KB), got ${bytes}`);

  // Tamper negative controls
  const missingCard = structuredClone(pack);
  delete missingCard.cards.strike;
  assert.throws(() => validateTransparentCardIconsPack(missingCard, roster), /ID inventory/);

  const opaqueBacking = structuredClone(pack);
  opaqueBacking.cards.strike.rows[0] = [100001, 0, 0, 120, 82, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0, 85, 28, 36, 255, 0, 0, 0];
  assert.throws(() => validateTransparentCardIconsPack(opaqueBacking, roster), /Opaque backing plate/);

  const outOfBounds = structuredClone(pack);
  outOfBounds.cards.strike.rows[0][1] = 80;
  assert.throws(() => validateTransparentCardIconsPack(outOfBounds, roster), /leaves 120x82 canvas/);

  const badMask = structuredClone(pack);
  badMask.cards.strike.rows[0][0] = 100001;
  badMask.cards.strike.rows[0][20] = 1;
  assert.throws(() => validateTransparentCardIconsPack(badMask, roster), /half-triangle mask/);

  const badHash = structuredClone(pack);
  badHash.cards.strike.geometrySha256 = '0'.repeat(64);
  assert.throws(() => validateTransparentCardIconsPack(badHash, roster), /geometry hash mismatch/);
});

test('A2 profile decoupling: --art-cards=true preserves officialAssets v3, 42 refined monsters, lifecycle and quality materials', async () => {
  assert.deepEqual(officialAssetFlagsFor({ refinedReleaseMonsterArt: true, cards: true }), {
    ...refinedReleaseOfficialAssetFlags,
    cards: true,
  });
  assert.equal(matchesOfficialAssetFlags({ cards: true }), true);
  assert.equal(matchesOfficialAssetFlags({ cards: true }, { refinedReleaseMonsterArt: true }), true);
  assert.equal(validateOfficialAssets({ officialAssets: true, artFeatures: { cards: true } }), true);
  assert.equal(validateOfficialAssets({ officialAssets: true, refinedReleaseMonsterArt: true, artFeatures: { cards: true } }), true);

  for (const [label, argv, expected] of [
    ['formal default', ['base.gil'], { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true, cards: true, qualityMaterials: true }],
    ['default cards-on', ['base.gil', '--art-cards=true'], { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true, cards: true, qualityMaterials: true }],
    ['cards-on + no-quality-materials', ['base.gil', '--art-cards=true', '--no-quality-materials'], { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true, cards: true, qualityMaterials: undefined }],
    ['cards-on + quality-materials', ['base.gil', '--art-cards=true', '--quality-materials'], { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true, cards: true, qualityMaterials: true }],
    ['official-assets + cards-on', ['base.gil', '--official-assets', '--art-cards=true'], { officialAssets: true, refinedReleaseMonsterArt: false, nativePageLifecycle: true, cards: true, qualityMaterials: undefined }],
    ['refined-release-monsters + cards-on + quality', ['base.gil', '--refined-release-monsters', '--art-cards=true', '--quality-materials'], { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true, cards: true, qualityMaterials: true }],
  ]) {
    const cand = nativeCandidateBuildArgs(argv).options;
    const audio = nativeAudioBuildArgs(argv).options;
    assert.equal(cand.officialAssets, expected.officialAssets, `candidate ${label} officialAssets`);
    assert.equal(cand.refinedReleaseMonsterArt, expected.refinedReleaseMonsterArt, `candidate ${label} refinedReleaseMonsterArt`);
    assert.equal(cand.nativePageLifecycle, expected.nativePageLifecycle, `candidate ${label} nativePageLifecycle`);
    assert.equal(cand.artFeatures.cards, expected.cards, `candidate ${label} cards`);
    assert.equal(cand.qualityMaterials, expected.qualityMaterials, `candidate ${label} qualityMaterials`);

    assert.equal(audio.officialAssets, expected.officialAssets, `audio ${label} officialAssets`);
    assert.equal(Boolean(audio.refinedReleaseMonsterArt), expected.refinedReleaseMonsterArt, `audio ${label} refinedReleaseMonsterArt`);
    assert.equal(audio.nativePageLifecycle, expected.nativePageLifecycle, `audio ${label} nativePageLifecycle`);
    assert.equal(audio.artFeatures.cards, expected.cards, `audio ${label} cards`);
    assert.equal(audio.qualityMaterials, expected.qualityMaterials, `audio ${label} qualityMaterials`);
  }

  // Incompatible combinations fail explicitly instead of silently falling back
  assert.throws(() => nativeAudioBuildArgs(['base.gil', '--art-version=legacy', '--official-assets']), /Conflicting UI profile options/);
  assert.throws(() => nativeAudioBuildArgs(['base.gil', '--official-assets', '--native-card-art-registry=x.json', '--native-card-art-count=1']), /Official assets require a separate candidate/);
  assert.throws(() => nativeAudioBuildArgs(['base.gil', '--official-assets', '--art-menu-background=true']), /Official assets/);
  assert.throws(() => nativeAudioBuildArgs(['base.gil', '--official-assets', '--art-cards=true', '--no-ready-card-art']), /Conflicting cards art feature options/);
  assert.throws(() => nativeAudioBuildArgs(['base.gil', '--art-version=legacy', '--quality-materials']), /Quality materials require official assets/);

  // Mixing deprecated 144x64 readyCardArt receipt into officialAssetsProfile must throw
  const badOfficialReceipt = {
    officialAssetsProfile,
    artFeatures: artFeatureReceipt({ ...officialAssetFlags, cards: true }),
    readyCardArt: { enabled: true, assetCount: 75, preciseAssets: 3, compactAssets: 72 },
  };
  assert.throws(() => officialAssetsFromReceipt(badOfficialReceipt), /transparent 120x82 card icons/);

  // Complete official v3 + 42 refined monsters + transparent 120x82 card icons receipt passes all validators cleanly
  const { portraitInventory, portraitRuntimeInputs } = await import('../scripts/official-portraits.mjs');
  const { refinedReleaseMonsterRegistry } = await import('../scripts/refined-release-monsters.mjs');
  const { auditAssetInputs, auditReadyCardTemplateBindings } = await import('../scripts/audit-native-candidate.mjs');
  const { fileRecord } = await import('../scripts/evidence-files.mjs');
  const v3CardsFlags = officialAssetFlagsFor({ refinedReleaseMonsterArt: true, cards: true });
  // Official portraits must never include lowpolyCardFan even when flags.cards is true
  const officialPortraitsWithCards = portraitInventory(v3CardsFlags, { officialAssets: true });
  assert.equal(officialPortraitsWithCards.assets.some(a => a.asset === 'lowpolyCardFan'), false);
  assert.deepEqual(officialPortraitsWithCards, portraitInventory(refinedReleaseOfficialAssetFlags, { officialAssets: true }));

  const monsterRecord = fileRecord(resolve(refinedReleaseMonsterRegistry), process.cwd());
  const iconsRecord = fileRecord(resolve(transparentCardIconsPath), process.cwd());
  const sourceSha = 'a'.repeat(40);
  const candidateHash = 'b'.repeat(64);
  const validOfficialV3CardsReceipt = {
    sourceCommit: sourceSha,
    candidate: { sha256: candidateHash },
    officialAssetsProfile: refinedReleaseOfficialAssetsProfile,
    refinedReleaseMonsterArt: true,
    artFeatures: artFeatureReceipt(v3CardsFlags),
    readyCardArt: {
      enabled: true,
      renderProfile: transparentCardIconsProfile,
      canvas: [120, 82],
      transparentForeground: true,
      assetCount: 75,
      maxLivePools: 10,
      maxShapesPerPool: 56,
      maxGroupsPerPool: 1,
      peakDynamicControls: 570,
      imageTemplateIndex: 1001,
      containerTemplateIndex: 1002,
      halfImageTemplateIndex: 1003,
      inputs: [{ path: transparentCardIconsPath, sha256: iconsRecord.sha256, bytes: iconsRecord.bytes }],
    },
    nativeMonsterArt: {
      enabled: true,
      assetCount: 42,
      bindingCount: 42,
      capacity: 115,
      allocation: 'per-drawable-actor-instance',
      inputs: [{ path: refinedReleaseMonsterRegistry, sha256: monsterRecord.sha256, bytes: monsterRecord.bytes }],
    },
    officialPortraits: {
      ...officialPortraitsWithCards,
      imageTemplateIndex: 1001,
      containerTemplateIndex: 1002,
      selectionHalfImageTemplateIndex: 1003,
      inputs: portraitRuntimeInputs(refinedReleaseOfficialAssetFlags).map(path => ({ path, sha256: 'a'.repeat(64), bytes: 1 })),
    },
  };
  assert.equal(officialAssetsFromReceipt(validOfficialV3CardsReceipt), true);
  const rebuiltOpts = artBuildOptionsFromReceipt(validOfficialV3CardsReceipt);
  assert.equal(rebuiltOpts.officialAssets, true);
  assert.equal(rebuiltOpts.refinedReleaseMonsterArt, true);
  assert.equal(rebuiltOpts.artFeatures.cards, true);
  assert.equal(rebuiltOpts.artFeatures.monsters, true);

  // Strict receipt checks: missing/mismatched halfImageTemplateIndex or wrong inputs must fail closed
  const badHalfReceipt = structuredClone(validOfficialV3CardsReceipt);
  badHalfReceipt.readyCardArt.halfImageTemplateIndex = 1099;
  assert.throws(() => artBuildOptionsFromReceipt(badHalfReceipt), /half-triangle template binding/);
  const missingHalfReceipt = structuredClone(validOfficialV3CardsReceipt);
  delete missingHalfReceipt.readyCardArt.halfImageTemplateIndex;
  assert.throws(() => artBuildOptionsFromReceipt(missingHalfReceipt), /half-triangle template binding/);
  const badInputReceipt = structuredClone(validOfficialV3CardsReceipt);
  badInputReceipt.readyCardArt.inputs = [{ path: 'art/cards/traveler-geo/runtime-candidate/rectangles.json', sha256: 'c'.repeat(64), bytes: 10 }];
  assert.throws(() => artBuildOptionsFromReceipt(badInputReceipt), /transparent 120x82 icons pack/);

  // Audit replay checks: auditAssetInputs archives transparent pack only, and auditReadyCardTemplateBindings enforces AbyssSelectionHalfTriangle match
  const auditedInputs = auditAssetInputs(validOfficialV3CardsReceipt);
  assert(auditedInputs.paths.includes(transparentCardIconsPath));
  assert(!auditedInputs.paths.includes('art/cards/traveler-geo'));
  assert(!auditedInputs.paths.includes('docs/legal/assets.json'));
  const readbacks = [
    { template: { name: 'AbyssReadyCardImage' }, templateIndex: 1001 },
    { template: { name: 'AbyssReadyCardGroup' }, templateIndex: 1002 },
    { template: { name: 'AbyssSelectionHalfTriangle' }, templateIndex: 1003 },
  ];
  const auditedBindings = auditReadyCardTemplateBindings(validOfficialV3CardsReceipt, readbacks, {
    sourceSha, candidateHash, officialAssets: true,
  });
  assert.equal(auditedBindings.image.templateIndex, 1001);
  assert.equal(auditedBindings.group.templateIndex, 1002);
  assert.equal(auditedBindings.half.templateIndex, 1003);
  assert.throws(() => auditReadyCardTemplateBindings(validOfficialV3CardsReceipt, readbacks.slice(0, 2), {
    sourceSha, candidateHash, officialAssets: true,
  }), /half-triangle template binding/);
  assert.throws(() => auditReadyCardTemplateBindings(validOfficialV3CardsReceipt, [
    readbacks[0], readbacks[1], { template: { name: 'AbyssSelectionHalfTriangle' }, templateIndex: 1099 },
  ], { sourceSha, candidateHash, officialAssets: true }), /half-triangle template binding/);

  // sourceInputs under officialAssets uses ONLY the transparent pack, never legacy 144x64 rectangles.json
  const officialInputs = sourceInputs(process.cwd(), {
    artFeatures: { ...refinedReleaseOfficialAssetFlags, cards: true },
    officialAssets: true,
    refinedReleaseMonsterArt: true,
  }).map(r => r.path);
  assert(officialInputs.includes(transparentCardIconsPath));
  assert(!officialInputs.some(p => p.includes('runtime-candidate/rectangles.json')));
  assert.deepEqual(readyArtSourceInputs(process.cwd(), { officialAssets: true }), [transparentCardIconsPath]);
});

test('official v3 + qualityMaterials card layout diff (cards=false vs cards=true) isolates changes strictly to 120x82 artSamples hosts across all contexts & tiers A/B/C', t => {
  const sourceTheme = JSON.parse(readFileSync('data/presentation/ui_theme.json', 'utf8').replace(/^\uFEFF/, ''));

  function composeOfficialWithQuality(cardsEnabled) {
    const theme = officialAssetsTheme(sourceTheme, { includeEnemyLowCostArt: false });
    theme.qualityMaterials = true;
    const battle = battleLayout();
    const layout = withViewport(gameLayout(), theme);
    const templates = [deckCardTemplate()];
    if (cardsEnabled) {
      attachReadyCardHosts(battle, { size: [120, 82] });
      attachReadyCardHosts(layout, { size: [120, 82] });
      attachReadyCardHosts(templates[0], { size: [120, 82] });
    }
    const chapterScenes = chapterBattleScenes(theme);
    applyOfficialAssets([battle, layout, ...templates], theme, { chapterScenes, includeEnemyLowCostArt: false });
    templates.push(battlePileCardTemplate(layout, templates[0]));
    const stage = layout.controls.find(c => c.name === 'stage');
    const picker = stage.children.find(c => c.name === 'nodePanel').children.find(c => c.name === 'pickerView');
    const forgeCard = structuredClone(picker.children.find(c => c.name === 'forgeGrid').children.find(c => c.name === 'card1'));
    Object.assign(forgeCard, { name: 'AbyssForgeCard', position: [0, 0], visible: true });
    forgeCard.children = forgeCard.children.filter(c => c.name !== 'matchBack');
    templates.push(forgeCard);
    assertOfficialRunContracts([battle, layout, ...templates]);
    const browser = templates.find(tpl => tpl.name === 'AbyssBattlePileCard');
    templates.push(...prepareCardQuality(layout, theme));
    const browserVariants = qualityBrowserTemplates(browser, theme);
    templates.push(...browserVariants.templates);
    templates.push(...splitDeckBrowserCard(browser));
    for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);
    return { battle, layout, templates, browserVariants };
  }

  const off = composeOfficialWithQuality(false);
  const on = composeOfficialWithQuality(true);

  assert.deepEqual(on.templates.map(tpl => tpl.name), off.templates.map(tpl => tpl.name));
  assert.deepEqual(on.browserVariants.partsByTier, off.browserVariants.partsByTier);
  assert.equal(collectNodes(off.layout, n => n.name === 'artSamples').length, 0);

  const onHolders = [
    ...collectNodes(on.layout, n => n.name === 'artSamples'),
    ...on.templates.flatMap(tpl => collectNodes(tpl, n => n.name === 'artSamples')),
  ];
  const requiredPaths = [
    'SlayTheAbyss/stage/battlePanel/card1/artSamples',
    'SlayTheAbyss/stage/battlePanel/card10/artSamples',
    'SlayTheAbyss/stage/nodePanel/shopView/card1/artSamples',
    'SlayTheAbyss/stage/nodePanel/shopView/card7/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/card1/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/card3/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/before/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/after/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/target/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/forgeGrid/card1/artSamples',
    'SlayTheAbyss/stage/nodePanel/pickerView/forgeGrid/card12/artSamples',
    'SlayTheAbyss/stage/nodePanel/eventView/previewCard/artSamples',
    'SlayTheAbyss/stage/deckPanel/cardFocus/face/artSamples',
    'AbyssDeckCard/face/artSamples',
    'AbyssBattlePileCard/face/artSamples',
    'AbyssForgeCard/artSamples',
  ];
  const holderPaths = new Set(onHolders.map(row => row.path));
  for (const expectedPath of requiredPaths) {
    assert(holderPaths.has(expectedPath), `missing transparent card holder at ${expectedPath}`);
  }
  for (const { path, node } of onHolders) {
    assert.deepEqual(node.size, [120, 82], `${path} size`);
    assert.deepEqual(node.position, [0, 37.5], `${path} position`);
    assert.deepEqual(node.scale, [1, 1], `${path} scale`);
    assert.equal(node.visible, false, `${path} hidden`);
    assert.deepEqual(node.children, [], `${path} empty`);
  }

  // Exact layer order on hand & browser faces: stsReferenceBack < artSamples < stsReferenceChrome
  const card1 = collectNodes(on.layout, (n, p) => p === 'SlayTheAbyss/stage/battlePanel/card1')[0].node;
  const idx = (face, name) => face.children.findIndex(c => c.name === name);
  assert(idx(card1, 'stsReferenceBack') < idx(card1, 'artSamples'));
  assert(idx(card1, 'artSamples') < idx(card1, 'stsReferenceChrome'));

  // Stripping artSamples yields an exact deepEqual match to cards=false across layout, battle & all quality templates
  assert.deepEqual(stripArtSamples(on.battle), off.battle);
  assert.deepEqual(stripArtSamples(on.layout), off.layout);
  assert.deepEqual(on.templates.map(stripArtSamples), off.templates);

  // Ready card assets & binding contract
  const dir = makeTempDir(t, 'abyss-transparent-assets-');
  const assets = writeReadyCardAssets(dir, { officialAssets: true });
  assert.equal(Object.keys(assets).length, 75);
  const inv = readyArtRuntimeInventory(dir);
  assert.equal(inv.renderProfile, transparentCardIconsProfile);
  assert.deepEqual(inv.canvas, [120, 82]);
  assert.equal(inv.transparentForeground, true);
  assert.equal(inv.assetCount, 75);
  assert.equal(inv.maxShapesPerPool, 56);
  assert.equal(inv.peakDynamicControls, 570);
  assert(inv.peakDynamicControls <= 600);
  assert.throws(() => bindReadyArtTemplates(dir, { image: { templateIndex: 41 }, group: { templateIndex: 73 } }, { requireHalf: true }), /half-triangle/);
  assert.throws(() => bindReadyArtTemplates(dir, { image: { templateIndex: 41 }, group: { templateIndex: 73 }, half: { templateIndex: 41 } }, { requireHalf: true }), /differ/);
  bindReadyArtTemplates(dir, { image: { templateIndex: 41 }, group: { templateIndex: 73 }, half: { templateIndex: 99 } }, { enabled: true, requireHalf: true });
  assert.match(readFileSync(join(dir, 'abyss_ready_card_binding.lua'), 'utf8'), /halfImageTemplateIndex=99/);
});

test('Lua runtime binds and renders all 75 transparent 120x82 icons with half-triangle masks and aspect preservation', t => {
  const dir = makeTempDir(t, 'abyss-lua-transparent-75-');
  // Base all-off buildUI generates abyss_presentation.lua and abyss_theme.lua without LFS dependencies.
  buildUI(dir);
  writeReadyCardAssets(dir, { officialAssets: true });
  bindReadyArtTemplates(dir, { image: { templateIndex: 41 }, group: { templateIndex: 73 }, half: { templateIndex: 99 } }, { enabled: true, requireHalf: true });

  const luaPath = join(dir, 'verify_75_transparent.lua');
  writeFileSync(luaPath, `
package.path = ${toLua(dir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;')} .. package.path
local Presentation = require('abyss_presentation')
local Assets = require('abyss_ready_card_assets')
local Binding = require('abyss_ready_card_binding')
local Display = require('abyss_card_display')
local Runtime = require('abyss_card_art_runtime')

assert(Binding.enabled == true and Binding.imageTemplateIndex == 41 and Binding.containerTemplateIndex == 73 and Binding.halfImageTemplateIndex == 99)
Display.bindNativeAssets(Presentation, Assets)

local boundCount = 0
local ids = {}
for id, entry in pairs(Assets) do
  boundCount = boundCount + 1
  ids[#ids + 1] = id
  assert(Presentation[id] and Presentation[id].nativeArt == entry, 'missing bound nativeArt: ' .. id)
end
assert(boundCount == 75, 'expected 75 bound cards, got ' .. boundCount)
table.sort(ids)
for _, nonPlayable in ipairs({'wound', 'dazed', 'burn', 'slimed', 'void', 'ascenders_bane'}) do
  if Presentation[nonPlayable] then
    assert(Presentation[nonPlayable].nativeArt == nil, 'status/curse must not get Traveler icon: ' .. nonPlayable)
  end
end

local created = {}
local methods = {}
function methods:GetChild(name) return self.children[name] end
function methods:SetVisible(v) self.visible = v end
function methods:SetImage(source, id) assert(source == 'static'); self.image = id end
function methods:SetAnchorMin(x, y) self.anchorMin = {x, y} end
function methods:SetAnchorMax(x, y) self.anchorMax = {x, y} end
function methods:SetPivot(x, y) self.pivot = {x, y} end
function methods:SetSizeDelta(w, h) self.sizeDeltaX, self.sizeDeltaY = w, h; self.size = {w, h} end
function methods:SetLocalScale(x, y, z) self.scale = {x, y, z} end
function methods:SetLocalRotation(x, y, z) self.rotation = {x, y, z} end
function methods:SetAnchoredPosition(x, y) self.position = {x, y} end
function methods:SetFillHorizontal(side, amount)
  assert(self.templateIndex == 99, 'SetFillHorizontal only allowed on half-triangle template')
  assert(side == 'right' and amount == .5, 'unexpected fill params')
  self.fillHorizontal = {side, amount}
end

local function makeControl(kind, parent, tpl)
  local c = setmetatable({kind = kind, alive = true, visible = true, parent = parent, templateIndex = tpl, children = {}},
    {__index = methods})
  return c
end
local function makeFace(poolW, poolH)
  local box = makeControl('container')
  box.children.art = makeControl('image', box)
  local pool = makeControl('container', box)
  pool.visible = false
  pool.sizeDeltaX, pool.sizeDeltaY = poolW, poolH
  box.children.artSamples = pool
  return box
end
local function instantiate(index, parent)
  assert(index == 41 or index == 73 or index == 99, 'unexpected template index ' .. tostring(index))
  local c = makeControl(index == 73 and 'container' or 'image', parent, index)
  parent.children[#parent.children + 1] = c
  created[#created + 1] = c
  return c
end
local function destroy(c)
  for _, child in pairs(c.children) do destroy(child) end
  c.alive = false
end
local platform = {
  imageSource = 'static',
  imageFillRight = 'right',
  imageTypes = {basic = 1, stretch = 2},
  color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
}

-- Fail-closed check: masked icons must be rejected when halfImageTemplateIndex is omitted
Runtime.configure({instantiate = instantiate, destroy = destroy, imageTemplateIndex = 41, containerTemplateIndex = 73})
local failBox = makeFace(120, 82)
local ok, reason = Display.writeNativeArt(failBox, {id = 'strike'}, Assets.strike, platform, failBox:GetChild('art'), 1)
assert(not ok and reason:find('half%-triangle'), 'expected fail-closed missing half template, got ' .. tostring(reason))
assert(failBox:GetChild('art').visible == true and failBox:GetChild('artSamples').visible == false)

-- Invalid/aliased half template must be rejected by configure
for _, badHalf in ipairs({0, -1, 41, 73}) do
  local cfgOk = pcall(Runtime.configure, {instantiate = instantiate, destroy = destroy,
    imageTemplateIndex = 41, containerTemplateIndex = 73, halfImageTemplateIndex = badHalf})
  assert(not cfgOk, 'aliased/invalid half template accepted: ' .. tostring(badHalf))
end

-- Configure properly with distinct half-triangle template from abyss_ready_card_binding
Runtime.configure({instantiate = instantiate, destroy = destroy,
  imageTemplateIndex = Binding.imageTemplateIndex, containerTemplateIndex = Binding.containerTemplateIndex,
  halfImageTemplateIndex = Binding.halfImageTemplateIndex})

local totalRendered, totalMasked = 0, 0
for idx, id in ipairs(ids) do
  local entry = Assets[id]
  local box = makeFace(120, 82)
  local ready = Display.writeNativeArt(box, {id = id}, entry, platform, box:GetChild('art'), idx)
  assert(not ready, 'initial request must defer allocation: ' .. id)
  for _ = 1, 5 do Runtime.update() end
  assert(Display.writeNativeArt(box, {id = id}, entry, platform, box:GetChild('art'), idx), 'icon did not become ready: ' .. id)
  assert(box:GetChild('art').visible == false, 'fallback must hide when ready: ' .. id)
  assert(box:GetChild('artSamples').visible == true, 'pool must show when ready: ' .. id)

  local groups = box:GetChild('artSamples').children
  assert(#groups == 1, 'every icon <=60 controls must fit in 1 group: ' .. id)
  local group = groups[1]
  assert(group.size[1] == 120 and group.size[2] == 82, 'group size must be 120x82: ' .. id)
  assert(group.scale[1] == 1 and group.scale[2] == 1, '120x82 host must use exact 1:1 scale: ' .. id)
  assert(#group.children == entry.count, 'shape count mismatch: ' .. id)

  local masked = 0
  for i, child in ipairs(group.children) do
    local row = entry.rows[i]
    if row[21] == 1 then
      masked = masked + 1
      assert(child.templateIndex == 99 and child.enableMask == true and child.fillHorizontal ~= nil, 'masked shape contract: ' .. id)
    else
      assert(child.templateIndex == 41 and child.enableMask == nil, 'unmasked shape contract: ' .. id)
    end
    assert(child.image == row[1] and child.visible == true)
  end
  assert(masked == entry.maskedCount, 'masked count mismatch: ' .. id)
  totalRendered = totalRendered + #group.children
  totalMasked = totalMasked + masked

  Display.clearNativeArt(box, box:GetChild('art'))
  assert(Runtime.status().livePools == 0, 'pool leak after release: ' .. id)
end
assert(totalRendered == 2809 and totalMasked == 534, 'total primitive mismatch')

-- Aspect-ratio preservation when hosted inside a legacy 144x64 container (no stretching!)
local legacyBox = makeFace(144, 64)
Display.writeNativeArt(legacyBox, {id = 'cleave'}, Assets.cleave, platform, legacyBox:GetChild('art'), 999)
for _ = 1, 5 do Runtime.update() end
local lg = legacyBox:GetChild('artSamples').children[1]
assert(lg.size[1] == 120 and lg.size[2] == 82, 'group retains authored 120x82 coordinates')
assert(math.abs(lg.scale[1] - 64/82) < 1e-6 and lg.scale[1] == lg.scale[2], 'non-120x82 host must scale uniformly without stretching')
Display.clearNativeArt(legacyBox, legacyBox:GetChild('art'))

-- Static/pooled control reuse: unmasked slot clears stale enableMask & calls SetFillUnused
local staticBox = makeFace(120, 82)
local sGroup = makeControl('container', staticBox:GetChild('artSamples'), 73)
staticBox:GetChild('artSamples').children.group000 = sGroup
local sShape = makeControl('image', sGroup, 99)
local resetCalls = 0
function sShape:SetFillUnused() resetCalls = resetCalls + 1; self.fillHorizontal = nil; return true end
sGroup.children.shape0000 = sShape
local staticMasked = {
  cardId = 'strike', capacity = 1, luaSha256 = 'static-masked',
  slots = {{image = 100003, imageType = 'basic', position = {0, 0}, size = {10, 10}, pivot = {.5, 0},
    anchorMin = {.5, .5}, anchorMax = {.5, .5}, scale = {1, 1}, rotation = {0, 0, 0}, colour = {255, 255, 255, 255}, half = true}},
}
local staticUnmasked = {
  cardId = 'defend', capacity = 1, luaSha256 = 'static-unmasked',
  slots = {{image = 100003, imageType = 'basic', position = {0, 0}, size = {10, 10}, pivot = {.5, .5},
    anchorMin = {.5, .5}, anchorMax = {.5, .5}, scale = {1, 1}, rotation = {0, 0, 0}, colour = {255, 255, 255, 255}, half = false}},
}
assert(Display.writeNativeArt(staticBox, {id = 'strike'}, staticMasked, platform, staticBox:GetChild('art'), 1001))
assert(sShape.enableMask == true and sShape.fillHorizontal ~= nil)
assert(Display.writeNativeArt(staticBox, {id = 'defend'}, staticUnmasked, platform, staticBox:GetChild('art'), 1002))
assert(sShape.enableMask == false and sShape.fillHorizontal == nil and resetCalls == 1, 'unmasked reuse must clear stale half mask')

print('TRANSPARENT_75_RUNTIME_PASS cards=75 shapes=' .. totalRendered .. ' masked=' .. totalMasked)
`);
  const result = runLua(luaPath, { timeout: 30000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /TRANSPARENT_75_RUNTIME_PASS cards=75 shapes=2809 masked=534/);
});

test('MCP-mock official v3 + qualityMaterials + transparent cards build produces a valid receipt passing all verifiers (when portrait LFS media is materialized)', async t => {
  if (!portraitPngsMaterialized()) {
    t.skip('Portrait preview PNGs are unhydrated Git LFS pointers in this checkout');
    return;
  }
  const work = makeTempDir(t, 'abyss-official-candidate-');
  const baseMap = join(work, 'base.gil');
  writeFileSync(baseMap, 'mock-base-gil');
  const outRoot = resolve('.artifacts/test-tmp');
  mkdirSync(outRoot, { recursive: true });
  const outDir = mkdtempSync(join(outRoot, 'transparent-cand-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));

  const registeredTemplates = new Map();
  function makeMockClient() {
    let nextId = 1001;
    const scripts = new Map();
    const templateIds = new Map();
    return {
      async readResource({ uri }) {
        return { contents: [{ uri, text: 'mock' }] };
      },
      async callTool({ name, arguments: args }) {
        if (name === 'scene_add_client_template') {
          const id = templateIds.get(args.template.name) ?? nextId++;
          templateIds.set(args.template.name, id);
          registeredTemplates.set(args.template.name, id);
          return { structuredContent: { mapPath: args.mapPath, templateIndex: id } };
        }
        if (name === 'scene_list_client_scripts') {
          return {
            structuredContent: {
              scripts: [...scripts.entries()].map(([n, src]) => ({
                name: n, file: `${n}.lua`, ...(args.includeSource ? { source: src } : {}),
              })),
            },
          };
        }
        if (name === 'scene_set_client_script') {
          scripts.set(args.name, readFileSync(args.sourceFile, 'utf8'));
          return { structuredContent: { mapPath: args.mapPath } };
        }
        if (name === 'scene_remove_client') {
          scripts.delete(args.script);
          return { structuredContent: { removed: { script: args.script }, mapPath: args.mapPath } };
        }
        if (name === 'inspect_map') {
          return { structuredContent: { graphs: [{ id: 23, name: '_GSTS_ABYSS_SETTLEMENT', type: 20000, writable: true }] } };
        }
        if (name === 'scene_list_signals') {
          return { structuredContent: { signals: ['ABYSS_WIN', 'ABYSS_LOSE'] } };
        }
        if (name === 'write_graphs') return { structuredContent: { written: [23] } };
        if (name === 'scene_check_client') {
          return { structuredContent: { ok: true, errors: 0, warnings: 0, checked: [...scripts.keys()] } };
        }
        return { structuredContent: { mapPath: args.mapPath } };
      },
      async close() {},
    };
  }

  const receiptOff = await buildNativeCandidate({
    baseMap,
    output: outDir,
    officialAssets: true,
    refinedReleaseMonsterArt: true,
    nativePageLifecycle: true,
    qualityMaterials: true,
    artFeatures: { cards: false },
    client: makeMockClient(),
  });
  const receiptOn = await buildNativeCandidate({
    baseMap,
    output: outDir,
    officialAssets: true,
    refinedReleaseMonsterArt: true,
    nativePageLifecycle: true,
    qualityMaterials: true,
    artFeatures: { cards: true },
    client: makeMockClient(),
  });

  const workspace = dirname(receiptOn.mapPath);
  const templates = JSON.parse(readFileSync(join(workspace, 'generated', 'game-ui-templates.json'), 'utf8'));
  const binding = bindPageMaterials(Object.fromEntries(registeredTemplates), [...registeredTemplates.values()], templates);
  assert.equal(Object.keys(binding.roomScenery).length, 8);
  assert.equal(readFileSync(join(workspace, 'generated', 'abyss_page_material_binding.lua'), 'utf8'),
    pageMaterialBindingSource(binding));
  const modules = receiptOn.productionManifest.modules.map(module => module.name);
  assert.ok(modules.includes('abyss_page_material_binding'));
  assert.ok(modules.includes('abyss_node_ui_scenery'));
  assert.equal(readFileSync(join(workspace, 'payload', 'abyss_page_material_binding.lua'), 'utf8'),
    packNativeScript('abyss_page_material_binding', pageMaterialBindingSource(binding), receiptOn.nativeScriptStorage.profile));

  assert.equal(receiptOn.officialAssetsProfile, refinedReleaseOfficialAssetsProfile);
  assert.equal(receiptOn.refinedReleaseMonsterArt, true);
  assert.equal(receiptOn.uiProfile.nativePageLifecycle, true);
  assert.equal(receiptOn.artFeatures.flags.cards, true);
  assert.equal(receiptOn.artFeatures.flags.monsters, true);
  assert.equal(receiptOn.nativeMonsterArt.assetCount, 42);
  assert(receiptOn.cardQuality && Object.keys(receiptOn.cardQuality.templateIndices).length >= 12);

  assert.equal(receiptOn.readyCardArt.enabled, true);
  assert.equal(receiptOn.readyCardArt.renderProfile, transparentCardIconsProfile);
  assert.deepEqual(receiptOn.readyCardArt.canvas, [120, 82]);
  assert.equal(receiptOn.readyCardArt.transparentForeground, true);
  assert.equal(receiptOn.readyCardArt.assetCount, 75);
  assert.equal(receiptOn.readyCardArt.maxShapesPerPool, 56);
  assert.equal(receiptOn.readyCardArt.peakDynamicControls, 570);
  assert(receiptOn.readyCardArt.peakDynamicControls <= 600);
  assert.equal(receiptOn.readyCardArt.halfImageTemplateIndex, receiptOn.officialPortraits.selectionHalfImageTemplateIndex);
  assert.deepEqual(receiptOn.readyCardArt.inputs.map(r => r.path), [transparentCardIconsPath]);

  assert.deepEqual(receiptOn.officialPortraits.assets, receiptOff.officialPortraits.assets);
  assert.deepEqual(receiptOn.nativeMonsterArt, receiptOff.nativeMonsterArt);
  assert.equal(receiptOff.readyCardArt, undefined);

  assert.equal(officialAssetsFromReceipt(receiptOff), true);
  assert.equal(officialAssetsFromReceipt(receiptOn), true);
  const parsedOn = artBuildOptionsFromReceipt(receiptOn);
  assert.equal(parsedOn.officialAssets, true);
  assert.equal(parsedOn.refinedReleaseMonsterArt, true);
  assert.equal(parsedOn.artFeatures.cards, true);
  assert.doesNotThrow(() => verifyUiCandidateInputs(receiptOff, receiptOff.mapPath));
  assert.doesNotThrow(() => verifyUiCandidateInputs(receiptOn, receiptOn.mapPath));
});

function buildSyntheticDefectPack(defectRoster, {
  sourceRepo = 'FurinyaWorks/Slay-the-Heavens',
  sourceCommit = '1'.repeat(40),
  duplicateGeometryFrom = null,
} = {}) {
  const sha256 = value => createHash('sha256').update(value).digest('hex');
  const cards = {};
  const ids = Object.keys(defectRoster).sort();
  for (const [index, id] of ids.entries()) {
    const x = -40 + (index % 15) * 5;
    const y = -25 + Math.floor(index / 15) * 10;
    const rows = duplicateGeometryFrom && index === 0
      ? structuredClone(duplicateGeometryFrom.rows)
      : [
          [100002, x, y, 14, 14, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0, 88, 196, 255, 255, 0, 0, 0],
          [100003, x + 4, y + 2, 10, 6, 0.5, 0, 0.5, 0.5, 0.5, 0.5, 1, 1, 30, 180, 232, 255, 255, 0, 0, 1],
        ];
    const maskedCount = rows.reduce((sum, row) => sum + row[20], 0);
    cards[id] = {
      cardId: id,
      type: defectRoster[id],
      sourceAssetSha256: sha256(`defect-src:${id}`),
      geometrySha256: sha256(JSON.stringify(rows)),
      maskedCount,
      rows,
    };
  }
  return {
    schemaVersion: 1,
    renderProfile: transparentCardIconsProfile,
    sourceRepo,
    sourceCommit,
    canvas: [120, 82],
    transparentForeground: true,
    cardCount: ids.length,
    cards,
  };
}

test('expectedDefectCardRoster exports exact 75 Defect cards with zero ID collision against 75 Traveler Geo cards', () => {
  const travelerRoster = expectedTravelerGeoCardRoster();
  const defectRoster = expectedDefectCardRoster();

  const travelerIds = new Set(Object.keys(travelerRoster));
  const defectIds = Object.keys(defectRoster);
  assert.equal(travelerIds.size, 75);
  assert.equal(defectIds.length, 75);

  // Required 4 basic Defect starter cards + 71 pool cards
  assert.equal(defectRoster.strike_blue, 'attack');
  assert.equal(defectRoster.defend_blue, 'skill');
  assert.equal(defectRoster.zap, 'skill');
  assert.equal(defectRoster.dualcast, 'skill');
  assert.equal(defectRoster.ball_lightning, 'attack');
  assert.equal(defectRoster.electrodynamics, 'power');

  const types = { attack: 0, skill: 0, power: 0 };
  for (const id of defectIds) {
    assert.equal(travelerIds.has(id), false, `Defect card ID collided with Traveler Geo: ${id}`);
    types[defectRoster[id]]++;
  }
  assert.deepEqual(types, { attack: 24, skill: 37, power: 14 });
});

test('multi-character transparent pack provenance parameterization, cross-pack zero-collision validation and Feature Flag isolation', t => {
  const work = makeTempDir(t, 'abyss-multi-char-icons-');
  const copyIntoWork = rel => {
    const dest = join(work, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(rel, dest);
  };
  copyIntoWork('data/cards.json');
  copyIntoWork('src/lua/abyss_class_card_pools.lua');
  copyIntoWork(transparentCardIconsPath);

  const defectRoster = expectedDefectCardRoster(work);
  const travelerPack = loadTransparentCardIconsPack(work).pack;

  // When Defect pack is absent, includeDefect=true cleanly excludes it and emits only 75 Traveler Geo cards
  assert.deepEqual(transparentCardIconSourceInputs({ root: work, includeDefect: true }), [transparentCardIconsPath]);
  assert.deepEqual(readyArtSourceInputs(work, { officialAssets: true, includeDefect: true }), [transparentCardIconsPath]);
  assert.equal(Object.keys(prepareTransparentCardIconAssets({ root: work, includeDefect: true })).length, 75);

  // Write valid synthetic 75-card Defect pack into temp workspace
  const defectPack = buildSyntheticDefectPack(defectRoster);
  const defectFullPath = join(work, defectTransparentCardIconsPath);
  mkdirSync(dirname(defectFullPath), { recursive: true });
  writeFileSync(defectFullPath, JSON.stringify(defectPack));

  // Parameterized provenance validation accepts custom repo/commit and rejects drift
  assert.doesNotThrow(() => validateTransparentCardIconsPack(defectPack, defectRoster, {
    provenance: { sourceRepo: defectPack.sourceRepo, sourceCommit: defectPack.sourceCommit },
    rosterLabel: '75 Defect cards',
  }));
  assert.throws(() => validateTransparentCardIconsPack(defectPack, defectRoster, {
    provenance: { sourceRepo: 'other/repo', sourceCommit: defectPack.sourceCommit },
  }), /header mismatch/);
  assert.throws(() => validateTransparentCardIconsPack(defectPack, defectRoster), /header mismatch/);
  assert.equal(loadDefectTransparentCardIconsPack(work).pack.cardCount, 75);

  // Feature Flag isolation: includeDefect=false strictly excludes Defect even when the pack exists on disk
  assert.deepEqual(transparentCardIconSourceInputs({ root: work, includeDefect: false }), [transparentCardIconsPath]);
  assert.deepEqual(readyArtSourceInputs(work, { officialAssets: true, includeDefect: false }), [transparentCardIconsPath]);
  const offAssets = prepareTransparentCardIconAssets({ root: work, includeDefect: false });
  assert.equal(Object.keys(offAssets).length, 75);
  assert.equal(offAssets.strike_blue, undefined);
  assert.equal(offAssets.zap, undefined);

  // Enabled multi-character merge yields 150 unique cards & updates readyArtRuntimeInventory dynamically
  assert.deepEqual(
    transparentCardIconSourceInputs({ root: work, includeDefect: true }),
    [transparentCardIconsPath, defectTransparentCardIconsPath],
  );
  assert.deepEqual(
    readyArtSourceInputs(work, { officialAssets: true, includeDefect: true }),
    [transparentCardIconsPath, defectTransparentCardIconsPath],
  );
  const merged = prepareTransparentCardIconAssets({ root: work, includeDefect: true });
  assert.equal(Object.keys(merged).length, 150);
  assert.equal(merged.strike.cardId, 'strike');
  assert.equal(merged.strike_blue.cardId, 'strike_blue');
  assert.equal(merged.zap.cardId, 'zap');

  const outDir = join(work, 'out');
  mkdirSync(outDir, { recursive: true });
  const written = writeReadyCardAssets(outDir, { root: work, officialAssets: true, includeDefect: true });
  assert.equal(Object.keys(written).length, 150);
  const inv = readyArtRuntimeInventory(outDir);
  assert.equal(inv.renderProfile, transparentCardIconsProfile);
  assert.equal(inv.assetCount, 150);
  assert.equal(inv.maxShapesPerPool, 56);
  assert.equal(inv.peakDynamicControls, 570);
  assert(inv.peakDynamicControls <= 600);

  // Negative control: cross-pack duplicate geometrySha256 must fail closed
  const dupPack = buildSyntheticDefectPack(defectRoster, { duplicateGeometryFrom: travelerPack.cards.strike });
  writeFileSync(defectFullPath, JSON.stringify(dupPack));
  assert.throws(
    () => prepareTransparentCardIconAssets({ root: work, includeDefect: true }),
    /Cross-pack duplicate transparent card icon geometry/,
  );
});

test('Lua runtime dynamically binds Defect (Ineffa) transparent icons via CharacterPresentation.prepare, renders through abyss_card_art_runtime, and clears cleanly on nil', t => {
  const work = makeTempDir(t, 'abyss-lua-defect-transparent-');
  const copyIntoWork = rel => {
    const dest = join(work, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(rel, dest);
  };
  copyIntoWork('data/cards.json');
  copyIntoWork('src/lua/abyss_class_card_pools.lua');
  copyIntoWork(transparentCardIconsPath);

  const defectRoster = expectedDefectCardRoster(work);
  const defectPack = buildSyntheticDefectPack(defectRoster);
  const defectFullPath = join(work, defectTransparentCardIconsPath);
  mkdirSync(dirname(defectFullPath), { recursive: true });
  writeFileSync(defectFullPath, JSON.stringify(defectPack));

  const luaDir = join(work, 'lua');
  mkdirSync(luaDir, { recursive: true });
  buildUI(luaDir);
  buildLuaData('data', join(luaDir, 'abyss_data.lua'));
  writeReadyCardAssets(luaDir, { root: work, officialAssets: true, includeDefect: true });
  bindReadyArtTemplates(luaDir, { image: { templateIndex: 41 }, group: { templateIndex: 73 }, half: { templateIndex: 99 } }, { enabled: true, requireHalf: true });

  const luaPath = join(luaDir, 'verify_defect_dynamic_binding.lua');
  writeFileSync(luaPath, `
package.path = ${toLua(luaDir.replaceAll('\\', '/') + '/?.lua;src/lua/?.lua;')} .. package.path
local Data = require('abyss_data')
local Presentation = require('abyss_presentation')
local Assets = require('abyss_ready_card_assets')
local Binding = require('abyss_ready_card_binding')
local Display = require('abyss_card_display')
local Runtime = require('abyss_card_art_runtime')
local Profiles = require('abyss_character_profiles')
local CharacterPresentation = require('abyss_character_presentation')

-- 1. Negative control: empty/invalid metadata for an unloaded ID must still fail atomically
local okInvalid = pcall(Display.bindNativeAssets, Presentation, {
  strike = Assets.strike,
  missing = {cardId = 'missing', runtime = true},
})
assert(not okInvalid and Presentation.strike.nativeArt == nil, 'invalid unloaded metadata must fail atomically')

-- 2. Startup bind with 75 Traveler Geo + 75 Defect transparent icons succeeds without crashing
assert(Presentation.strike_blue == nil and Presentation.zap == nil, 'Defect cards are absent from startup Presentation')
Display.bindNativeAssets(Presentation, Assets)
assert(Presentation.strike.nativeArt == Assets.strike, 'startup Traveler Geo card bound immediately')

-- 3. Dynamic character load via CharacterPresentation.prepare and preparePreview auto-attaches Defect nativeArt
local defectData = Profiles.prepare(Data, 'defect')
local defectPresentation = CharacterPresentation.prepare(Presentation, defectData)
local defectPreview = CharacterPresentation.preparePreview(Presentation, defectData)

local boundDefect = 0
for _, card in ipairs(defectData.cards.cards) do
  if card.color == 'blue' and (card.type == 'attack' or card.type == 'skill' or card.type == 'power') then
    assert(defectPresentation[card.id] and defectPresentation[card.id].nativeArt == Assets[card.id],
      'missing dynamic Defect nativeArt in prepare(): ' .. card.id)
    boundDefect = boundDefect + 1
  end
end
assert(boundDefect == 75, 'expected all 75 Defect playable cards bound, got ' .. boundDefect)
for _, starter in ipairs({'strike_blue', 'defend_blue', 'zap', 'dualcast'}) do
  assert(defectPreview[starter] and defectPreview[starter].nativeArt == Assets[starter],
    'missing dynamic Defect nativeArt in preparePreview(): ' .. starter)
end

-- 4. Render Defect cards (strike_blue, zap) through abyss_card_art_runtime end-to-end
local methods = {}
function methods:GetChild(name) return self.children[name] end
function methods:SetVisible(v) self.visible = v end
function methods:SetImage(source, id) assert(source == 'static'); self.image = id end
function methods:SetAnchorMin(x, y) self.anchorMin = {x, y} end
function methods:SetAnchorMax(x, y) self.anchorMax = {x, y} end
function methods:SetPivot(x, y) self.pivot = {x, y} end
function methods:SetSizeDelta(w, h) self.sizeDeltaX, self.sizeDeltaY = w, h; self.size = {w, h} end
function methods:SetLocalScale(x, y, z) self.scale = {x, y, z} end
function methods:SetLocalRotation(x, y, z) self.rotation = {x, y, z} end
function methods:SetAnchoredPosition(x, y) self.position = {x, y} end
function methods:SetFillHorizontal(side, amount)
  assert(self.templateIndex == 99 and side == 'right' and amount == .5)
  self.fillHorizontal = {side, amount}
end
local function makeControl(kind, parent, tpl)
  return setmetatable({kind = kind, alive = true, visible = true, parent = parent, templateIndex = tpl, children = {}}, {__index = methods})
end
local function makeFace()
  local box = makeControl('container')
  box.children.art = makeControl('image', box)
  local pool = makeControl('container', box)
  pool.visible = false
  pool.sizeDeltaX, pool.sizeDeltaY = 120, 82
  box.children.artSamples = pool
  return box
end
local function instantiate(index, parent)
  local c = makeControl(index == 73 and 'container' or 'image', parent, index)
  parent.children[#parent.children + 1] = c
  return c
end
local function destroy(c)
  for _, child in pairs(c.children) do destroy(child) end
  c.alive = false
end
local platform = {
  imageSource = 'static',
  imageFillRight = 'right',
  imageTypes = {basic = 1, stretch = 2},
  color = function(r, g, b, a) return {r = r, g = g, b = b, a = a} end,
}

Runtime.configure({
  instantiate = instantiate,
  destroy = destroy,
  imageTemplateIndex = Binding.imageTemplateIndex,
  containerTemplateIndex = Binding.containerTemplateIndex,
  halfImageTemplateIndex = Binding.halfImageTemplateIndex,
})

for idx, id in ipairs({'strike_blue', 'zap', 'dualcast', 'ball_lightning'}) do
  local entry = defectPresentation[id].nativeArt
  local box = makeFace()
  assert(not Display.writeNativeArt(box, {id = id}, entry, platform, box:GetChild('art'), idx))
  for _ = 1, 3 do Runtime.update() end
  assert(Display.writeNativeArt(box, {id = id}, entry, platform, box:GetChild('art'), idx), 'Defect icon failed to render: ' .. id)
  assert(box:GetChild('art').visible == false and box:GetChild('artSamples').visible == true)
  assert(#box:GetChild('artSamples').children == 1 and #box:GetChild('artSamples').children[1].children == entry.count)
  Display.clearNativeArt(box, box:GetChild('art'))
  assert(Runtime.status().livePools == 0)
end

-- 5. bindNativeAssets(Presentation, nil) clears nativeArtRegistry and Presentation with zero residue
Display.bindNativeAssets(Presentation, nil)
assert(Presentation.strike.nativeArt == nil, 'Presentation nativeArt must be cleared on nil bind')
local cleanDefect = CharacterPresentation.prepare(Presentation, defectData)
assert(cleanDefect.strike_blue.nativeArt == nil and cleanDefect.zap.nativeArt == nil,
  'nativeArtRegistry must retain zero residue after bindNativeAssets(Presentation, nil)')
assert(cleanDefect.strike == nil or cleanDefect.strike.nativeArt == nil,
  'no stale Traveler Geo nativeArt after nil clear')

print('DEFECT_DYNAMIC_BINDING_PASS bound=75')
`);
  const result = runLua(luaPath, { timeout: 30000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /DEFECT_DYNAMIC_BINDING_PASS bound=75/);
});
