import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {bindBrowserQuality, browserQualityManifest, cardQualityBindingSource} from '../scripts/card-quality-templates.mjs';
import {bindPageMaterials, pageMaterialNames} from '../scripts/page-material-templates.mjs';

const children = node => node.children ?? node.controls ?? [];
const child = (node, name) => children(node).find(part => part.name === name);
const count = node => 1 + children(node).reduce((sum, part) => sum + count(part), 0);

test('quality materials extract static mounts only on explicit opt-in and emit disabled bindings', t => {
  const dir = mkdtempSync(join(tmpdir(), 'page-material-templates-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const options = {officialAssets: true, nativePageLifecycle: true, refinedReleaseMonsterArt: true};
  const read = name => readFileSync(join(dir, name), 'utf8');
  const mount = (layout, path) => path.reduce(child, child(layout, 'stage'));
  const paths = [
    ['menuPanel', 'menuRuinsScene', 'menuRedBackground'],
    ['menuPanel', 'v25MainMenu', 'sts1TitleLogo'],
    ['battlePanel', 'statusInfo', 'powerTips'],
    ['battlePanel', 'goldReward', 'normal', 'rewardIcon'],
    ['battlePanel', 'card1', 'stsReferenceChrome'],
  ];
  function build(extra) {
    buildUI(dir, undefined, {...options, ...extra});
    assert.equal(read('abyss_card_quality_binding.lua'), cardQualityBindingSource());
    assert.match(read('abyss_page_material_binding.lua'), /\["groups"\]=false/);
    const layout = JSON.parse(read('game-ui.json'));
    const templates = JSON.parse(read('game-ui-templates.json'));
    const battle = JSON.parse(read('battle-ui.json'));
    for (const tree of [layout, battle, ...templates]) assertNativeUiCapacity(tree);
    return {layout, battle, templates};
  }
  const enabled = build({qualityMaterials: true});
  assert.ok(existsSync(join(dir, browserQualityManifest)));
  const browserManifest = JSON.parse(read(browserQualityManifest));
  for (const path of paths) assert.deepEqual(children(mount(enabled.layout, path)), [], path.join('/'));
  const disabled = build();
  assert.equal(existsSync(join(dir, browserQualityManifest)), false);
  for (const path of paths) assert.ok(children(mount(disabled.layout, path)).length, path.join('/'));
  assert.deepEqual(pageMaterialNames(disabled.templates), []);
  assert.equal(disabled.templates.length, 16);
  assert.equal(enabled.templates.length, 78);
  const registrations = enabled.templates.map((part, i) => [part.name, i + 1]);
  const indices = Object.fromEntries(registrations);
  const occupied = registrations.map(([, index]) => index);
  assert.equal(Object.keys(indices).length, enabled.templates.length);
  const browser = bindBrowserQuality(browserManifest, indices, occupied, enabled.templates);
  const browserRoles = ['AbyssDeckBrowserBack', 'AbyssDeckBrowserBanner', 'AbyssDeckBrowserFrame0',
    'AbyssDeckBrowserFrame1', 'AbyssDeckBrowserFrame2'];
  assert.deepEqual(Object.keys(browserManifest), ['A', 'B', 'C']);
  for (const parts of Object.values(browser)) assert.deepEqual(parts.map(part => part.role), browserRoles);
  const [frame1, frame2] = browser.A.slice(3);
  assert.deepEqual([frame1.path, frame2.path], [
    ['face', 'stsReferenceChrome', 'frame', 'batch1'],
    ['face', 'stsReferenceChrome', 'frame', 'batch2'],
  ]);
  for (const frame of [frame1, frame2]) {
    assert.equal(frame.name, 'AbyssQualityBrowserEmptyFrame');
    assert.equal(frame.nodes, 1);
  }
  assert.equal(frame1.templateIndex, frame2.templateIndex);
  assert.equal(Object.hasOwn(indices, 'AbyssQualityADeckBrowserFrame1'), false);
  const binding = bindPageMaterials(indices, occupied, enabled.templates);
  assert.deepEqual(binding.groups.map(group => group.parts.length), [18, 11]);
  assert.equal(binding.relicShape.nodes, 1);
  assert.deepEqual(Object.keys(binding.roomScenery).sort(), [
    'AbyssNodeCampScene', 'AbyssNodeNeowFigure', 'AbyssNodeShopCloth', 'AbyssNodeShopRoom',
    'AbyssNodeTreasureClosed', 'AbyssNodeTreasureField', 'AbyssNodeTreasureOpen', 'AbyssNodeTreasurePaper',
  ]);
  assert.equal(pageMaterialNames(enabled.templates).length, 32 + Object.keys(binding.roomScenery).length);
  assert.throws(() => bindPageMaterials(indices, [...occupied, binding.rewardBag.templateIndex], enabled.templates),
    /Invalid native page material binding AbyssRewardGoldBag/);
  const staticControls = [disabled, enabled].map(build => count(build.layout) - 1);
  assert.deepEqual(staticControls, [26923, 12721]);
  assert.ok(staticControls[0] - staticControls[1] > 13000, 'quality materials must trim over 13,000 permanent controls');
  t.diagnostic(`Static game controls ${staticControls.join(' → ')}. Standalone battle controls ${[disabled, enabled].map(build => count(build.battle) - 1).join(' → ')}.`);
});
