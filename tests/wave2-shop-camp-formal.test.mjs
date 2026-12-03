import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { assertNativeUiCapacity } from '../scripts/build-ui.mjs';
import { buildLuaData, luaString, toLua } from '../scripts/build-lua-data.mjs';
import { buildUiTheme } from '../scripts/build-ui-theme.mjs';
import { nativeTheme } from '../scripts/native-ui-theme.mjs';
import { battleLayout } from '../scripts/ui-layout.mjs';
import { gameLayout } from '../scripts/game-ui-layout.mjs';
import { withViewport } from '../scripts/viewport-layout.mjs';
import { deckCardTemplate, battlePileCardTemplate } from '../scripts/deck-ui-layout.mjs';
import { officialAssetsTheme, applyOfficialAssets } from '../scripts/official-assets-layout.mjs';
import { assertOfficialRunContracts } from '../scripts/official-run-layout.mjs';
import { prepareNodeRoomScenery, nodeRoomSceneryNames } from '../scripts/node-ui-layout.mjs';
import { shopMerchantTarget } from '../scripts/cinematic-ui-layout.mjs';
import { luaTimeoutMs } from '../scripts/ci-timeout-policy.mjs';

const require = createRequire(import.meta.url);
const parts = node => node?.controls ?? node?.children ?? [];
const child = (node, name) => parts(node).find(item => item.name === name);
const all = node => [node, ...parts(node).flatMap(all)];

test('W2-A formal official build adopts bare-goods shop, on-demand camp scenery and upgraded Liyue merchant', t => {
  const parent = resolve('.artifacts/test-tmp');
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, 'wave2-shop-camp-formal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const theme = officialAssetsTheme(nativeTheme);
  const battle = battleLayout();
  const layout = withViewport(gameLayout(), theme);
  const templates = [deckCardTemplate()];
  applyOfficialAssets([battle, layout, ...templates], theme);
  templates.push(battlePileCardTemplate(layout, templates[0]));
  const forgeCard = structuredClone(child(child(child(child(child(layout, 'stage'), 'nodePanel'), 'pickerView'), 'forgeGrid'), 'card1'));
  Object.assign(forgeCard, { name: 'AbyssForgeCard', position: [0, 0], visible: true });
  forgeCard.children = forgeCard.children.filter(control => control.name !== 'matchBack');
  templates.push(forgeCard);
  assertOfficialRunContracts([battle, layout, ...templates]);
  prepareNodeRoomScenery(layout, templates);

  // Theme contracts: shop & camp merged, referenceButtons & referenceIdentity excluded
  assert.equal(theme.layout.nativeNode.shop.referenceBareGoods, true);
  assert.equal(theme.layout.nativeNode.referenceButtons, undefined);
  assert.equal(theme.layout.nativeNode.referenceIdentity, undefined);
  assert.deepEqual(theme.layout.nativeNode.shop.columns, theme.layout.merchant.official.shelfColumns);
  assert.deepEqual(theme.layout.nativeNode.shop.cardRows, [121, 121, 121, 121, 121, -159, -159]);
  assert.deepEqual(theme.layout.nativeNode.shop.priceRows, [-6, -6, -6, -6, -6, -286, -286]);
  assert.equal(theme.layout.nativeNode.shop.referenceRemovalName, '卡牌移除\n服务！');
  assert.equal(theme.layout.nativeNode.shop.referenceRemovalInk, '#EED689');
  assert.equal(theme.layout.nativeNode.shop.referenceRemovalBorder, '#7D7C81');
  assert.deepEqual(theme.layout.nativeNode.camp.tiles, [[-105, 111], [111, 111]]);
  assert.ok(theme.layout.nativeNode.camp.reference?.restEdge);
  assert.ok(theme.layout.nativeNode.camp.reference?.forgeEdge);

  const stage = child(layout, 'stage');
  const nodePanel = child(stage, 'nodePanel');
  const shopView = child(nodePanel, 'shopView');
  const campView = child(nodePanel, 'campView');
  const shopRoom = child(nodePanel, 'shopRoom');

  // Shop bare goods & removal contracts
  for (const category of ['relic', 'potion']) {
    for (let i = 1; i <= 3; i++) {
      const tile = child(shopView, `${category}${i}`);
      assert.ok(child(tile, 'v25BareGoods'), `${category}${i} missing v25BareGoods`);
      assert.ok(child(tile, 'v25GoodsFocus'), `${category}${i} missing v25GoodsFocus`);
      assert.equal(child(tile, 'border').visible, false);
      const veil = child(tile, 'veil');
      assert.equal(veil.visible, false);
      assert.equal(veil.opacity, 0, `${category}${i}/veil must not render an opaque box over bare goods`);
    }
  }
  const removalDesc = child(child(shopView, 'removal'), 'description');
  assert.equal(removalDesc.text.autoSize, true);
  assert.equal(removalDesc.text.minFontSize, theme.font.minimum);

  // On-demand camp scenery template (zero permanent camp scene controls in layout)
  assert.ok(nodeRoomSceneryNames.includes('AbyssNodeCampScene'));
  const campSceneHost = child(campView, 'v25CampScene');
  assert.deepEqual(parts(campSceneHost).map(c => c.name), ['roomMaterial']);
  assert.deepEqual(parts(child(campSceneHost, 'roomMaterial')), []);
  const campSceneTemplate = templates.find(entry => entry.name === 'AbyssNodeCampScene');
  assert.ok(campSceneTemplate, 'missing AbyssNodeCampScene template');
  for (const part of ['logs', 'fireOuter', 'fireInner', 'fireCore']) {
    assert.ok(all(campSceneTemplate).some(n => n.name === part), `AbyssNodeCampScene missing ${part}`);
  }

  // shopPrompt must remain the last child of shopRoom
  assert.equal(parts(shopRoom).at(-1)?.name, 'shopPrompt', 'shopPrompt must be the last child of shopRoom');

  // Upgraded Liyue traveling merchant contracts inside AbyssNodeShopRoom template
  assert.deepEqual(shopMerchantTarget, [195, -154, 220, 236]);
  const shopRoomTemplate = templates.find(entry => entry.name === 'AbyssNodeShopRoom');
  assert.ok(shopRoomTemplate, 'missing AbyssNodeShopRoom template');
  const vendor = child(shopRoomTemplate, 'vendor');
  assert.ok(vendor, 'missing vendor in AbyssNodeShopRoom');
  assert.deepEqual(vendor.position, [195, -154]);
  assert.ok(vendor.size[0] <= 220 && vendor.size[1] <= 236, 'vendor bounds must stay inside shopMerchantTarget');
  assert.ok(parts(vendor).length <= 50, `vendor direct children ${parts(vendor).length} exceeds 50`);
  for (const node of all(vendor)) {
    assert.ok(['image', 'container'].includes(node.kind), `vendor/${node.name} must be passive image/container`);
    assert.ok(parts(node).length <= 50, `vendor/${node.name} direct children exceeds 50`);
    assert.equal(node.focusable, undefined);
    assert.equal(node.script, undefined);
  }
  for (const part of ['douli', 'robe', 'head', 'travelPack', 'sideLantern', 'seatAndLegs']) {
    assert.ok(child(vendor, part), `upgraded Liyue vendor missing ${part}`);
  }

  for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);

  // Generate isolated Lua fixtures for runtime verification without writing to shared build/
  buildLuaData('data', join(dir, 'abyss_data.lua'));
  const officialThemePath = join(dir, 'official-assets-theme.json');
  writeFileSync(officialThemePath, JSON.stringify(theme), 'utf8');
  buildUiTheme(officialThemePath, undefined, join(dir, 'abyss_theme.lua'));
  writeFileSync(join(dir, 'abyss_ui_layout.lua'), `return ${toLua(layout.controls)}\n`, 'utf8');
  writeFileSync(
    join(dir, 'abyss_ui_templates.lua'),
    `return ${toLua(Object.fromEntries(templates.map(entry => [entry.name, entry])))}\n`,
    'utf8',
  );
  const narrative = JSON.parse(readFileSync('data/presentation/narrative.zh-CN.json', 'utf8'));
  writeFileSync(join(dir, 'abyss_narrative.lua'), `return ${toLua(narrative)}\n`, 'utf8');
  const python = process.env.ABYSS_PYTHON || 'python3';
  const rendered = spawnSync(python, ['tools/render_traveler_cards.py', 'data/cards.json', 'data/presentation/traveler.zh-CN.json'], {
    encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024, env: { ...process.env, PYTHONUTF8: '1' },
  });
  assert.equal(rendered.status, 0, rendered.stderr || rendered.error?.message || 'presentation render failed');
  const cards = Object.fromEntries(JSON.parse(rendered.stdout).cards.map(card => [card.id, card]));
  writeFileSync(join(dir, 'abyss_presentation.lua'), `return ${toLua(cards)}\n`, 'utf8');

  const modules = readdirSync(dir).filter(n => n.endsWith('.lua')).map(n => n.slice(0, -4));
  const luaDir = dir.replaceAll('\\', '/');
  const source = `package.path=${luaString(luaDir + '/?.lua;src/lua/?.lua')}
for _,name in ipairs(${toLua(modules)}) do
  package.preload[name]=assert(loadfile(${luaString(luaDir)}..'/'..name..'.lua'))
end
dofile('tests/lua/wave2_shop_camp_formal.lua')`;

  const result = spawnSync(
    process.execPath,
    [require.resolve('fengari-node-cli/src/lua-cli.js'), '-e', source],
    {
      encoding: 'utf8',
      timeout: luaTimeoutMs.heavy,
      maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, LUA_PATH: `${luaDir}/?.lua;src/lua/?.lua`, LUA_INIT: '', LUA_INIT_5_3: '' },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /WAVE2_SHOP_CAMP_FORMAL_PASS/);
});
