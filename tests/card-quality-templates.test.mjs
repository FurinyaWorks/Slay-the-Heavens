import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {withViewport} from '../scripts/viewport-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {officialAssetsTheme, applyOfficialAssets} from '../scripts/official-assets-layout.mjs';
import {buildCardQualityLayers, cardTierGeometry, stsReferenceRuntimeGeometry} from '../scripts/sts-card-reference-profile.mjs';
import {deckCardTemplate, battlePileCardTemplate, splitDeckBrowserCard, qualityBrowserTemplates} from '../scripts/deck-ui-layout.mjs';
import {
  qualityNames,
  qualityTiers,
  prepareCardQuality,
  bindCardQuality,
  bindBrowserQuality,
  cardQualityBindingSource,
} from '../scripts/card-quality-templates.mjs';
import {
  prepareNodeCardMaterials,
  prepareNodeRoomScenery,
  nodeRoomSceneryNames,
} from '../scripts/node-ui-layout.mjs';

const all = node => [node, ...(node.children ?? node.controls ?? []).flatMap(all)];
const child = (node, name) => (node.children ?? node.controls ?? []).find(c => c.name === name);
const count = node => all(node).length;

const tierCounts = {
  A: [132, 18, 12, 31, 22],
  B: [118, 13, 11, 26, 19],
  C: [85, 9, 9, 12, 6],
};
const cp1MaterialNodes = {A: 85, B: 71, C: 38};

for (const [tier, expected] of Object.entries(tierCounts)) {
  test(`card quality tier ${tier} matches budgeted layer counts and native capacity`, () => {
    const theme = officialAssetsTheme(nativeTheme, {cardFaceTier: tier});
    const tree = gameLayout();
    const deck = deckCardTemplate(theme);
    const geometry = theme.officialAssets.stsCardReference.geometry;
    assert.equal(geometry.cardFaceTier, tier);
    theme.officialAssets.stsCardReference.geometryByTier = {[tier]: geometry};

    applyOfficialAssets([tree, deck], theme);
    const face = all(tree).find(n => n.name === 'card1' && child(n, 'nativePlayableRim')?.children.length);
    assert.ok(face, 'expected authored battle hand card1 with playable rim');

    const layers = buildCardQualityLayers(theme);
    for (const [name, part] of Object.entries(layers)) {
      assert.deepEqual(child(face, name), part, `${tier}/${name} must match buildCardQualityLayers`);
    }

    const chrome = child(face, 'stsReferenceChrome');
    const back = child(face, 'stsReferenceBack');
    const rim = child(face, 'nativePlayableRim');
    assert.equal(count(chrome) + count(back) + count(rim), cp1MaterialNodes[tier]);
    assert.deepEqual(geometry.portrait.viewport, [120, 82]);
    assert.deepEqual(
      [count(face), count(child(chrome, 'frame')), count(child(chrome, 'banner')), count(back), count(rim)],
      expected,
    );
    assert.equal(count(face) - expected.slice(1).reduce((a, b) => a + b, 0), 49);
    assert.equal(all(back).filter(n => n.kind === 'image' && n.name.startsWith('cornerBevel')).length, 4);
    assert.deepEqual(child(face, 'hit').size, [150, 210]);
    assert.equal(child(face, 'hit').kind, 'cursorArea');
    assert.deepEqual(face.size, [150, 210]);
    assert.equal(all(face).filter(n => n.kind === 'text').length, 6);
    assert.equal(child(child(face, 'stsReferenceCost'), 'costMaterial').children.length, 3);
    assertNativeUiCapacity(face);

    const pile = battlePileCardTemplate(tree, deck);
    const parts = splitDeckBrowserCard(pile);
    assert.equal(parts.length, 5);
    for (const root of [pile, ...parts]) {
      assert(count(root) <= 72, `${tier} chunk ${root.name} exceeded 72 controls: ${count(root)}`);
      assertNativeUiCapacity(root);
    }
    assert.equal(count(child(child(pile, 'face'), 'nativePlayableRim')), 1);
  });
}

test('default officialAssetsTheme without cardFaceTier preserves historical geometry', () => {
  const theme = officialAssetsTheme(nativeTheme);
  assert.deepEqual(theme.officialAssets.stsCardReference.geometry, stsReferenceRuntimeGeometry);
  assert.equal(theme.officialAssets.stsCardReference.geometry.cardFaceTier, undefined);
  assert.throws(() => cardTierGeometry('D'), /Unsupported native card face tier/);
});

test('qualityBrowserTemplates splits tier A/B/C browser parts within per-frame node budget', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const tree = gameLayout();
  const deck = deckCardTemplate(theme);
  applyOfficialAssets([tree, deck], theme);
  const browser = battlePileCardTemplate(tree, deck);
  const {templates, partsByTier} = qualityBrowserTemplates(browser, theme);

  assert.deepEqual(Object.keys(partsByTier), ['A', 'B', 'C']);
  assert.ok(templates.some(t => t.name === 'AbyssQualityBrowserEmptyFrame'));
  for (const template of templates) {
    assert(count(template) <= 72, `${template.name} exceeded 72 controls`);
    assertNativeUiCapacity(template);
  }

  const indices = Object.fromEntries(templates.map((t, i) => [t.name, 100 + i]));
  const occupied = Object.values(indices);
  const bound = bindBrowserQuality(partsByTier, indices, occupied, templates);
  assert.deepEqual(Object.keys(bound), ['A', 'B', 'C']);
  for (const tier of ['A', 'B', 'C']) {
    assert.equal(bound[tier].length, 5);
    assert.equal(new Set(bound[tier].map(p => p.role)).size, 5);
  }

  assert.throws(
    () => bindBrowserQuality(partsByTier, indices, [...occupied, 100], templates),
    /Missing or aliased browser material template/,
  );
  assert.throws(
    () => qualityBrowserTemplates({...browser, name: 'WrongName'}, theme),
    /final official pile face/,
  );
});

test('packaged CP1 preserves ordered paint through neutral container removal', () => {
  const theme = officialAssetsTheme(nativeTheme);
  const layout = withViewport(gameLayout(), theme);
  applyOfficialAssets([layout, deckCardTemplate(theme)], theme);
  const qualityTemplates = prepareCardQuality(layout, theme);
  assert.deepEqual(qualityTemplates.map(entry => entry.name), qualityNames);
  const removed = {history: [], A: ['batch1', 'batch2', 'pulseEdge2', 'pulseEdge3', 'pulseEdge4'],
    B: ['batch1', 'batch2'], C: ['batch1', 'batch2']};
  const lifted = {history: [], A: ['body', 'batch0', 'front'], B: ['body', 'batch0', 'front'], C: ['batch0']};
  for (const [index, tier] of qualityTiers.entries()) {
    const reference = theme.officialAssets.stsCardReference;
    const variant = {...theme, officialAssets: {...theme.officialAssets, stsCardReference: {
      ...reference, geometry: reference.geometryByTier[tier] ?? reference.geometry,
    }}};
    const authored = Object.values(buildCardQualityLayers(variant));
    const removedNames = [];
    const liftedNames = [];
    function compareWithoutWrappers(node) {
      if (!node.children) return;
      node.children = node.children.flatMap(control => {
        if (removed[tier].includes(control.name)) {
          assert.deepEqual(control.children, []);
          removedNames.push(control.name);
          return [];
        }
        if (lifted[tier].includes(control.name)) {
          const {name, children, ...transform} = control;
          assert.deepEqual({...transform, position: transform.position ?? [0, 0]},
            {kind: 'container', size: node.size, position: [0, 0]});
          liftedNames.push(name);
          return name === 'front' ? children.map(part => ({...part, name: 'front_' + part.name})) : children;
        }
        compareWithoutWrappers(control);
        return [control];
      });
    }
    for (const [role, root] of authored.entries()) {
      compareWithoutWrappers(root);
      const packaged = qualityTemplates[index * 3 + role];
      assert.deepEqual(packaged.children, root.children, packaged.name);
    }
    assert.deepEqual(removedNames, removed[tier]);
    assert.deepEqual(liftedNames, lifted[tier]);
  }
  const indices = Object.fromEntries(qualityNames.map((name, index) => [name, index + 1]));
  const boundTiers = bindCardQuality(indices, Object.values(indices), qualityTemplates);
  assert.deepEqual(qualityTiers.slice(1).map(tier => boundTiers[tier].reduce((sum, part) => sum + part.nodes, 0)),
    [77, 66, 35]);
});

test('prepareCardQuality, prepareNodeCardMaterials and prepareNodeRoomScenery work cleanly on official buildUI output', t => {
  const dir = mkdtempSync(join(tmpdir(), 'card-quality-templates-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));

  buildUI(dir, undefined, {
    officialAssets: true,
    nativePageLifecycle: true,
    refinedReleaseMonsterArt: true,
  });

  const layout = JSON.parse(readFileSync(join(dir, 'game-ui.json'), 'utf8'));
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json'), 'utf8'));
  const theme = JSON.parse(readFileSync(join(dir, 'official-assets-theme.json'), 'utf8'));
  const beforeControls = count(layout);
  const stage = child(layout, 'stage');
  const battle = child(stage, 'battlePanel');
  const handBefore = Array.from({length: 10}, (_, i) => structuredClone(child(battle, 'card' + (i + 1))));
  const nodePanel = child(stage, 'nodePanel');
  const roomCardMounts = (node, path) => {
    if (node.name === 'stsReferenceBack' || node.name === 'stsReferenceChrome') return [{path, node}];
    return (node.children ?? []).flatMap(item => roomCardMounts(item, `${path}/${item.name}`));
  };
  const authoredMounts = roomCardMounts(nodePanel, 'nodePanel');
  assert.equal(authoredMounts.length, 52);
  for (const {path, node} of authoredMounts) assert.ok(node.children.length > 0, path);

  const qualityTemplates = prepareCardQuality(layout, theme);
  assert.deepEqual(qualityTemplates.map(entry => entry.name), qualityNames);
  assert.deepEqual(Object.keys(theme.officialAssets.stsCardReference.geometryByTier), qualityTiers.slice(1));
  templates.push(...qualityTemplates);

  for (let i = 1; i <= 10; i++) {
    const face = child(battle, 'card' + i);
    const before = handBefore[i - 1];
    const mounts = ['stsReferenceBack', 'stsReferenceChrome', 'nativePlayableRim'];
    for (const role of mounts) {
      assert.deepEqual(child(face, role).children, [], `battlePanel/card${i}/${role} should be emptied`);
      child(before, role).children = [];
    }
    assert.equal(count(before) - count(face), 18, `battlePanel/card${i} legacy decoration nodes`);
    assert.deepEqual(face.children.filter(control => control.visible !== false),
      before.children.filter(control => control.visible !== false));
    for (const role of ['hit', 'glow', 'blockedVeil', 'costHalo', 'costDirection']) {
      assert.deepEqual(child(face, role), child(before, role), `battlePanel/card${i}/${role}`);
    }
  }
  const focus = child(child(child(stage, 'deckPanel'), 'cardFocus'), 'face');
  assert.deepEqual(child(focus, 'stsReferenceBack').children, []);
  assert.deepEqual(child(focus, 'stsReferenceChrome').children, []);

  prepareNodeCardMaterials(layout, templates);
  prepareNodeRoomScenery(layout, templates);

  const demandRooms = [
    ['AbyssNodeMatchBoardContent', ['pickerView', 'forgeGrid'], 24],
    ['AbyssNodePickerContent', ['pickerView'], 12],
    ['AbyssNodeShopShelfContent', ['shopView'], 14],
  ];
  const fixedMounts = roomCardMounts(nodePanel, 'nodePanel');
  assert.deepEqual(fixedMounts.map(({path}) => path), [
    'nodePanel/eventView/previewCard/stsReferenceBack',
    'nodePanel/eventView/previewCard/stsReferenceChrome',
  ]);
  const packedMounts = demandRooms.flatMap(([name, path, expected]) => {
    const definition = templates.find(entry => entry.name === name);
    assert.ok(definition && nodeRoomSceneryNames.includes(name), name);
    assert.equal(roomCardMounts(path.reduce(child, nodePanel), path.join('/')).length, 0, name);
    const mounts = roomCardMounts(definition, ['nodePanel', ...path].join('/'));
    assert.equal(mounts.length, expected, name);
    return mounts;
  });
  const emptiedMounts = [...fixedMounts, ...packedMounts];
  const sortedPaths = mounts => mounts.map(({path}) => path).sort();
  assert.deepEqual(sortedPaths(emptiedMounts), sortedPaths(authoredMounts));
  for (const {path, node} of emptiedMounts) assert.deepEqual(node.children, [], path);

  const forge = templates.find(entry => entry.name === 'AbyssForgeCard');
  assert.deepEqual(child(forge, 'stsReferenceBack').children, []);
  assert.deepEqual(child(forge, 'stsReferenceChrome').children, []);

  for (const sceneryName of nodeRoomSceneryNames) {
    assert.ok(templates.some(entry => entry.name === sceneryName), `missing ${sceneryName}`);
  }
  const shopRoom = child(nodePanel, 'shopRoom');
  assert.equal(shopRoom.children[0].name, 'roomMaterial');
  assert.equal(shopRoom.children.at(-1).name, 'shopPrompt');

  const afterControls = count(layout);
  assert(beforeControls - afterControls > 10000, `expected >10000 static controls saved, saved ${beforeControls - afterControls}`);

  for (const tree of [layout, ...templates]) assertNativeUiCapacity(tree);

  const indices = Object.fromEntries(templates.map((entry, i) => [entry.name, i + 1]));
  const occupied = Object.values(indices);
  const boundTiers = bindCardQuality(indices, occupied, templates);
  assert.deepEqual(Object.keys(boundTiers), qualityTiers);
  for (const tier of qualityTiers) assert.equal(boundTiers[tier].length, 3);

  assert.throws(
    () => bindCardQuality(indices, [...occupied, indices[qualityNames[0]]], templates),
    /Missing or aliased card quality template/,
  );

  assert.match(cardQualityBindingSource(), /\["tiers"\]=false/);
  const boundLua = cardQualityBindingSource(boundTiers);
  assert.match(boundLua, /AbyssCardQualityABack/);
  assert.match(boundLua, /AbyssCardQualityCRim/);
});
