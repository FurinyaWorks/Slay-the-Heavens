import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI, assertNativeUiCapacity} from '../scripts/build-ui.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import {runLua} from '../scripts/test-lua.mjs';
import {previewImageMaskFields} from '../scripts/native-candidate-preview.mjs';
import {
  approvedGeoCardAnchors,
  loadTravelerGeoCardIcons,
  validateTravelerGeoCardIcons,
} from '../scripts/art/traveler-geo-card-icons.mjs';
import {
  readyArtHalfImageTemplate,
  readyArtHalfTemplate,
  readyArtRuntimeInventory,
  prepareReadyCardAssets,
  bindReadyArtTemplates,
  readyArtModule,
} from '../scripts/art/ready-card-runtime.mjs';

test('75 Geo Traveler card icons resolve cleanly with exact 6 SHA-locked anchors and fail-closed validation', () => {
  const pack = loadTravelerGeoCardIcons();
  const cards = JSON.parse(readFileSync('data/cards.json', 'utf8')).cards
    .filter(c => !['status', 'curse'].includes(c.type));
  assert.equal(pack.cardCount, 75);
  assert.equal(Object.keys(pack.cards).length, 75);
  assert.equal(pack.minControlsPerCard, 22);
  assert.equal(pack.maxControlsPerCard, 59);
  assert.equal(pack.totalControls, 2919);
  assert.equal(pack.maskedControls, 924);
  const byType = {attack: 0, skill: 0, power: 0};
  for (const c of Object.values(pack.cards)) byType[c.type]++;
  assert.deepEqual(byType, {attack: 32, skill: 29, power: 14});

  for (const [id, expected] of Object.entries(approvedGeoCardAnchors)) {
    const actual = pack.cards[id];
    assert.ok(actual, `missing anchor ${id}`);
    assert.equal(actual.sourceAssetSha256, expected.sourceAssetSha256);
    assert.equal(actual.rows.length, expected.iconCount);
    assert.equal(actual.rows.filter(r => r[20] === 1).length, expected.maskedCount);
    assert.equal(actual.usesMask, expected.maskedCount > 0);
  }

  const badAnchor = structuredClone(pack);
  badAnchor.cards.strike.sourceAssetSha256 = '0'.repeat(64);
  assert.throws(() => validateTravelerGeoCardIcons(badAnchor, cards), /anchor mismatch/i);

  const badMask = structuredClone(pack);
  badMask.cards.anger.rows[0][0] = 100001;
  badMask.cards.anger.rows[0][20] = 1;
  assert.throws(() => validateTravelerGeoCardIcons(badMask, cards), /mask/i);

  const prepared = prepareReadyCardAssets();
  assert.equal(Object.keys(prepared).length, 75);
  for (const id of Object.keys(pack.cards)) {
    assert.equal(prepared[id].runtime, true);
    assert.equal(prepared[id].renderProfile, 'geo-icon-v1');
    assert.equal(prepared[id].rows.length, pack.cards[id].rows.length);
  }
});

test('cards=false vs cards=true build toggles half-mask template, compact payload, and native UI capacity', t => {
  const dirOff = mkdtempSync(join(tmpdir(), 'geo-icons-off-'));
  const dirOn = mkdtempSync(join(tmpdir(), 'geo-icons-on-'));
  t.after(() => {
    rmSync(dirOff, {recursive: true, force: true});
    rmSync(dirOn, {recursive: true, force: true});
  });

  buildUI(dirOff, undefined, {artFeatures: {cards: false}});
  const templatesOff = JSON.parse(readFileSync(join(dirOff, 'game-ui-templates.json'), 'utf8'));
  assert.equal(templatesOff.some(tpl => tpl.name === readyArtHalfImageTemplate), false);
  assert.equal(readyArtRuntimeInventory(dirOff), undefined);
  assert.ok(readFileSync(join(dirOff, 'abyss_ready_card_assets.lua'), 'utf8').length < 256);

  buildUI(dirOn, undefined, {artFeatures: {cards: true}});
  const layoutOn = JSON.parse(readFileSync(join(dirOn, 'game-ui.json'), 'utf8'));
  const battleOn = JSON.parse(readFileSync(join(dirOn, 'battle-ui.json'), 'utf8'));
  const templatesOn = JSON.parse(readFileSync(join(dirOn, 'game-ui-templates.json'), 'utf8'));
  for (const tree of [battleOn, layoutOn, ...templatesOn]) assertNativeUiCapacity(tree);

  const halfTpl = templatesOn.find(tpl => tpl.name === readyArtHalfImageTemplate);
  assert.deepEqual(halfTpl, readyArtHalfTemplate());
  const maskFields = previewImageMaskFields(halfTpl);
  assert.equal(maskFields.enableMask, true);
  assert.equal(maskFields.enableFill, true);

  const inventory = readyArtRuntimeInventory(dirOn);
  assert.equal(inventory.renderProfile, 'geo-icon-v1');
  assert.equal(inventory.assetCount, 75);
  assert.equal(inventory.maxShapesPerPool, 59);
  assert.equal(inventory.maxGroupsPerPool, 1);
  assert.equal(inventory.peakDynamicControls, 600);
  assert.equal(inventory.maskedControlsTotal, 924);

  const packedLuaBytes = readFileSync(join(dirOn, 'abyss_ready_card_assets.lua')).length;
  assert.ok(packedLuaBytes > 100_000 && packedLuaBytes < 500_000, `unexpected packed Lua bytes: ${packedLuaBytes}`);

  bindReadyArtTemplates(dirOn, {image: {templateIndex: 1101}, group: {templateIndex: 1102}, half: {templateIndex: 1103}});
  const bindingLua = readFileSync(join(dirOn, readyArtModule), 'utf8');
  assert.match(bindingLua, /imageTemplateIndex=1101,containerTemplateIndex=1102,enabled=true,halfImageTemplateIndex=1103/);
  assert.throws(
    () => bindReadyArtTemplates(dirOn, {image: {templateIndex: 1101}, group: {templateIndex: 1102}, half: {templateIndex: 1101}}),
    /must differ/,
  );
});

test('Lua runtime routes usesMask shapes to enableFill=true template, calls SetFillUnused for full rows, fits 10-card worst-case hand, and renders all 75 cards & UI pages', t => {
  const dir = mkdtempSync(join(tmpdir(), 'geo-icons-lua-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  buildUI(dir, undefined, {artFeatures: {cards: true}});

  const script = join(dir, 'verify_geo_icons.lua');
  const luaCode = `
package.path='src/lua/?.lua;build/lua/?.lua;'..package.path
for _,name in ipairs({'abyss_presentation','abyss_ui_layout','abyss_ui_templates'}) do
  package.loaded[name]=dofile(${toLua(dir)}..'/'..name..'.lua')
end
local assets=dofile(${toLua(join(dir, 'abyss_ready_card_assets.lua'))})
local Display=require('abyss_card_display')
local Runtime=require('abyss_card_art_runtime')
Display.bindNativeAssets(package.loaded.abyss_presentation, assets)

local IMAGE_TPL, HALF_TPL, GROUP_TPL = 41, 59, 73
local counts = {image=0, half=0, group=0, fillH=0, fillUnused=0}
local function makeControl(kind, parent, tpl)
  local c = {kind=kind, parent=parent, templateIndex=tpl, alive=true, visible=true, children={},
    enableMask=(tpl==HALF_TPL), enableFill=(tpl==HALF_TPL)}
  function c:GetChild(name) assert(self.alive); return self.children[name] end
  function c:SetVisible(v) assert(self.alive); self.visible=v end
  function c:SetImage(src, id) assert(self.alive and src=='static'); self.image=id end
  function c:SetAnchorMin(x,y) assert(self.alive); self.anchorMin={x,y} end
  function c:SetAnchorMax(x,y) assert(self.alive); self.anchorMax={x,y} end
  function c:SetPivot(x,y) assert(self.alive); self.pivot={x,y} end
  function c:SetSizeDelta(w,h) assert(self.alive); self.size={w,h} end
  function c:SetLocalScale(x,y,z) assert(self.alive); self.scale={x,y,z} end
  function c:SetLocalRotation(x,y,z) assert(self.alive); self.rotation={x,y,z} end
  function c:SetAnchoredPosition(x,y) assert(self.alive); self.position={x,y} end
  function c:SetFillHorizontal(side, amt)
    assert(self.alive and self.templateIndex==HALF_TPL and self.enableFill==true, 'SetFillHorizontal requires enableFill=true half template')
    assert(side=='right' and amt==.5, 'invalid horizontal fill')
    counts.fillH=counts.fillH+1; self.fill={side,amt}
  end
  function c:SetFillUnused()
    assert(self.alive and self.templateIndex==IMAGE_TPL, 'SetFillUnused expected on full-width image row')
    counts.fillUnused=counts.fillUnused+1; self.fill=nil
  end
  return c
end
local function makeFace()
  local box=makeControl('container')
  box.children.art=makeControl('image',box)
  box.children.artSamples=makeControl('container',box)
  box.children.artSamples.visible=false
  return box
end
local function destroyTree(c)
  for _,ch in pairs(c.children) do destroyTree(ch) end
  c.alive=false
end
local function instantiate(tpl, parent)
  assert(tpl==IMAGE_TPL or tpl==HALF_TPL or tpl==GROUP_TPL, 'unexpected template '..tostring(tpl))
  if tpl==IMAGE_TPL then counts.image=counts.image+1
  elseif tpl==HALF_TPL then counts.half=counts.half+1
  else counts.group=counts.group+1 end
  local c=makeControl(tpl==GROUP_TPL and 'container' or 'image', parent, tpl)
  parent.children[#parent.children+1]=c
  return c
end
local platform={imageSource='static', imageTypes={basic=17,stretch=23}, imageFillRight='right', color=function(...)return {...}end}
local function drain() for _=1,30 do Runtime.update() end end

-- 1. Fail-closed when halfImageTemplateIndex is omitted for masked cards.
Runtime.configure({instantiate=instantiate, destroy=destroyTree, imageTemplateIndex=IMAGE_TPL, containerTemplateIndex=GROUP_TPL})
local failFace=makeFace()
local ok, reason=Display.writeNativeArt(failFace, {id='strike'}, assets.strike, platform, failFace:GetChild('art'), 1)
assert(not ok and reason=='native art half-mask template missing', 'masked card must fail closed without half template')
assert(failFace:GetChild('art').visible and not failFace:GetChild('artSamples').visible)

-- 2. Configure with distinct halfImageTemplateIndex and test 10-card worst-case hand (10x cleave = 59 shapes each).
Runtime.configure({instantiate=instantiate, destroy=destroyTree, imageTemplateIndex=IMAGE_TPL, halfImageTemplateIndex=HALF_TPL, containerTemplateIndex=GROUP_TPL})
local hand={}
for i=1,10 do
  hand[i]=makeFace()
  Display.writeNativeArt(hand[i], {id='cleave'}, assets.cleave, platform, hand[i]:GetChild('art'), i)
end
drain()
local st=Runtime.status()
assert(st.livePools==10, 'expected 10 live pools, got '..st.livePools)
assert(st.liveControls==600, '10x cleave worst-case hand must use exactly 600 live controls, got '..st.liveControls)
assert(counts.half==220 and counts.fillH==220, 'expected 220 half-masked shapes')
assert(counts.image==370 and counts.fillUnused==370, 'expected 370 full-width shapes calling SetFillUnused')
assert(counts.group==10, 'each card fits in exactly one <=60-child group')
for i=1,10 do
  assert(hand[i]:GetChild('artSamples').visible and not hand[i]:GetChild('art').visible)
  assert(#hand[i]:GetChild('artSamples').children==1 and #hand[i]:GetChild('artSamples').children[1].children==59)
end
Runtime.clear()
assert(Runtime.status().livePools==0 and Runtime.status().liveControls==0, '10-card hand release leaked controls')

-- 3. Sweep ALL 75 Geo Traveler cards end-to-end and verify exact total shape & mask counts.
counts={image=0, half=0, group=0, fillH=0, fillUnused=0}
local seen=0
local face=makeFace()
for id, meta in pairs(assets) do
  seen=seen+1
  Display.writeNativeArt(face, {id=id}, meta, platform, face:GetChild('art'), seen)
  drain()
  assert(face:GetChild('artSamples').visible and not face:GetChild('art').visible, 'failed to render '..id)
  Display.clearNativeArt(face, face:GetChild('art'))
  assert(Runtime.status().livePools==0)
end
assert(seen==75, 'expected 75 cards, rendered '..seen)
assert(counts.half==924 and counts.fillH==924, 'expected 924 masked rows across 75 cards, got '..counts.half)
assert(counts.image==1995 and counts.fillUnused==1995, 'expected 1995 full rows across 75 cards, got '..counts.image)
assert(counts.group==75, 'expected 75 single-group pools across 75 cards')

-- 4. Verify real UI pages (battle hand with 6 anchors, battle reward, shop, deck browser, card inspect).
local F=dofile('tests/lua/support/game_ui_fixture.lua')
local Native=dofile('tests/lua/support/native_art_controls.lua')
dofile('tests/lua/support/native_runtime_controls.lua').install(F, Runtime)
local Run, Map, Nodes = require('abyss_run'), require('abyss_map'), require('abyss_nodes')
local BattleUI, DeckUI, NodeUI = require('abyss_battle_ui'), require('abyss_deck_ui'), require('abyss_node_ui')
local uiPlatform=F.withMonsterActors({imageSource='static', imageTypes={basic=17,stretch=23}, imageFillRight='right', color=function(...)return {...}end})
local root=Native.decorate(F.Viewport.apply(F.control({children=F.Layout}), 1280, 720))

local run=Run.new(F.Data, 42)
local anchors={'strike','cleave','defend','flame_barrier','shrug_it_off','barricade'}
run.deck={}
for i,id in ipairs(anchors) do run.deck[i]={uid=i, cardId=id, upgraded=false} end
assert(Run.startCombat(run, 'raven_adept_solo'))
run.combat.hand={}
for i,id in ipairs(anchors) do run.combat.hand[i]={uid=100+i, cardId=id, upgraded=false} end
local battle=BattleUI.new(root:GetChild('battlePanel'), run.data, F.Presentation, 'click', uiPlatform, {embedded=true})
battle.run=run; battle:render(); drain()
for i=1,6 do
  local cf=root:GetChild('battlePanel'):GetChild('card'..i)
  assert(cf:GetChild('artSamples').visible and not cf:GetChild('art').visible, 'battle anchor failed: '..anchors[i])
end
for _,enemy in ipairs(run.combat.enemies) do enemy.hp=0 end
assert(Run.finishCombat(run)); run.rewards.cards={'strike','defend','barricade'}; run.rewards.cardUpgrades={false,false,false}
battle:render(); battle.rewardScreen='cards'; battle:render(); drain()
assert(root:GetChild('battlePanel'):GetChild('card1'):GetChild('artSamples').visible, 'reward card art failed')
battle:setActive(false); assert(Runtime.status().livePools==0)

local deck=DeckUI.new(root:GetChild('deckPanel'), F.Presentation, 'click', uiPlatform, function()end)
assert(deck:open(run)); deck:update(); drain()
local grid=root:GetChild('deckPanel'):GetChild('grid')
assert(grid.items[0]:GetChild('face'):GetChild('artSamples').visible, 'deck browser card art failed')
assert(deck:showCardDetails(run.deck[4])); drain()
assert(root:GetChild('deckPanel'):GetChild('cardFocus'):GetChild('face'):GetChild('artSamples').visible, 'card inspect art failed')
assert(deck:close()); assert(Runtime.status().livePools==0)

local shopRun=Run.new(F.Data, 42)
local map=Map.generate(shopRun.data, 42)
for _=1,17 do
  local choices, found = Map.available(map), false
  for _,node in ipairs(choices) do if node.type=='shop' then assert(Nodes.enter(shopRun,map,node.id)); found=true; break end end
  if found then break end; assert(Map.choose(map, assert(choices[1]).id))
end
shopRun.nodeFlow.cards[1].id='shrug_it_off'
local node=NodeUI.new(root:GetChild('nodePanel'), shopRun, map, F.Presentation, 'click', function()end, uiPlatform)
assert(node:press('merchant/talk'))
dofile('tests/lua/support/shop_timeline.lua')(node)
drain()
assert(root:GetChild('nodePanel'):GetChild('shopView'):GetChild('card1'):GetChild('artSamples').visible, 'shop card art failed')
Runtime.clear(); assert(Runtime.status().livePools==0)
print('GEO_CARD_ICONS_ASSEMBLY_LUA_PASS 75/75 anchors=6 worst10=600 masked=924 full=1995')
`;
  writeFileSync(script, luaCode);
  const result = runLua(script, {timeout: 30000});
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /GEO_CARD_ICONS_ASSEMBLY_LUA_PASS 75\/75 anchors=6 worst10=600 masked=924 full=1995/);
});
