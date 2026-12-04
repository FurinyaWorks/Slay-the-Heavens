import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildLuaData, luaString, toLua } from '../scripts/build-lua-data.mjs';
import { buildUI } from '../scripts/build-ui.mjs';
import { candidateScriptFiles } from '../scripts/native-candidate-scripts.mjs';
import { packNativeScript, nativeScriptStorageProfile } from '../scripts/native-script-storage.mjs';
import { launchStubbedModules, launchAllowedClassRelicSources } from '../scripts/launch-slimming-stubs.mjs';
import { buildNativeCandidate } from '../scripts/build-native-candidate.mjs';
import { monsterActorTemplateName, monsterPowerTemplateName } from '../scripts/monster-art.mjs';

const require = createRequire(import.meta.url);
const countNodes = node => 1 + (node.controls ?? node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);

function buildIsolated(t, uiOptions) {
  const dir = mkdtempSync(join(tmpdir(), 'abyss-s1-11-slim-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  buildLuaData('data', join(dir, 'abyss_data.lua'));
  buildUI(dir, undefined, uiOptions);
  return dir;
}

function packBundle(generatedDir, profile) {
  const scripts = candidateScriptFiles('src/lua', generatedDir);
  const packed = new Map();
  let rawBytes = 0, packedBytes = 0;
  for (const { name, sourceFile } of scripts) {
    const source = readFileSync(sourceFile, 'utf8').replace(/^\uFEFF/, '');
    const out = packNativeScript(name, source, profile);
    rawBytes += Buffer.byteLength(source);
    packedBytes += Buffer.byteLength(out);
    packed.set(name, out);
  }
  return { scripts, packed, rawBytes, packedBytes };
}

test('launch dual-class 3-act slimming reduces packed Lua and refined monster template payloads while preserving legacy profiles', t => {
  const refinedDir = buildIsolated(t, { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true });
  const legacyOfficialDir = buildIsolated(t, { officialAssets: true, refinedReleaseMonsterArt: false, nativePageLifecycle: true });

  const v3Refined = packBundle(refinedDir, 'competition-lua-v3');
  const v4Refined = packBundle(refinedDir, nativeScriptStorageProfile);
  const v3Legacy = packBundle(legacyOfficialDir, 'competition-lua-v3');
  const losslessRefined = packBundle(refinedDir, 'lossless-lua-v2');

  assert.equal(nativeScriptStorageProfile, 'competition-lua-v4');
  assert.equal(v4Refined.scripts.length, 404);
  assert(!v4Refined.packed.has('abyss_map_edge_pool'));
  const qualityScripts = candidateScriptFiles('src/lua', refinedDir, undefined, { qualityMaterials: true });
  assert(qualityScripts.some(({ name }) => name === 'abyss_map_edge_pool'));
  assert(!launchStubbedModules.includes('abyss_map_edge_pool'));
  assert(v4Refined.packed.has('abyss_selection_portrait_lifecycle'));
  assert(!launchStubbedModules.includes('abyss_selection_portrait_lifecycle'));
  // Same-profile savings: v3 -> v4 module stubs + AST pruning (>280KB) + lowCostArt.enemy theme trim (~37KB) = >315KB total
  const luaSavedStubAndPrune = v3Refined.packedBytes - v4Refined.packedBytes;
  const themeEnemyArtSaved = Buffer.byteLength(v3Legacy.packed.get('abyss_theme')) - Buffer.byteLength(v4Refined.packed.get('abyss_theme'));
  assert(luaSavedStubAndPrune > 275_000, `expected >275KB stub/prune savings vs v3, got ${luaSavedStubAndPrune}`);
  assert(themeEnemyArtSaved > 30_000, `expected >30KB packed abyss_theme savings from omitting lowCostArt.enemy, got ${themeEnemyArtSaved}`);
  assert(luaSavedStubAndPrune + themeEnemyArtSaved > 310_000, `expected >310KB combined packed Lua savings, got ${luaSavedStubAndPrune + themeEnemyArtSaved}`);

  // lowCostArt.enemy omitted in refined build, preserved in legacy official build
  const refinedThemeRaw = readFileSync(join(refinedDir, 'abyss_theme.lua'), 'utf8');
  const legacyThemeRaw = readFileSync(join(legacyOfficialDir, 'abyss_theme.lua'), 'utf8');
  const refinedTheme = JSON.parse(readFileSync(join(refinedDir, 'official-assets-theme.json'), 'utf8'));
  const legacyTheme = JSON.parse(readFileSync(join(legacyOfficialDir, 'official-assets-theme.json'), 'utf8'));
  assert(Buffer.byteLength(legacyThemeRaw) - Buffer.byteLength(refinedThemeRaw) > 80_000, 'refined theme must drop lowCostArt.enemy (~91KB raw)');
  assert.equal(refinedTheme.lowCostArt.enemy, undefined, 'refined theme must omit lowCostArt.enemy');
  assert.ok(refinedTheme.lowCostArt.relic, 'refined theme must keep lowCostArt.relic');
  assert.ok(refinedTheme.lowCostArt.event, 'refined theme must keep lowCostArt.event');
  assert.ok(legacyTheme.lowCostArt.enemy, 'non-refined official theme must retain lowCostArt.enemy');

  // portraitArt skipped on AbyssMonsterActor in refined build, retained in non-refined official build
  const refinedTemplates = JSON.parse(readFileSync(join(refinedDir, 'game-ui-templates.json'), 'utf8'));
  const legacyTemplates = JSON.parse(readFileSync(join(legacyOfficialDir, 'game-ui-templates.json'), 'utf8'));
  const refinedActor = refinedTemplates.find(row => row.name === monsterActorTemplateName);
  const legacyActor = legacyTemplates.find(row => row.name === monsterActorTemplateName);
  assert.equal(refinedActor.children.find(child => child.name === 'portraitArt'), undefined);
  assert.equal(countNodes(refinedActor), 36);
  assert.equal(legacyActor.children.find(child => child.name === 'portraitArt')?.children.length, 32);
  assert.equal(countNodes(legacyActor), 69);

  // battlePixel stripped from packed portrait module, preserved in lossless profile
  assert(!v4Refined.packed.get('abyss_traveler_portrait_assets').includes('battlePixel'));
  assert(v4Refined.packed.get('abyss_traveler_portrait_assets').includes('battleApprovedNative'));
  assert(v4Refined.packed.get('abyss_traveler_portrait_assets').includes('lowpolyLumine'));
  assert(losslessRefined.packed.get('abyss_traveler_portrait_assets').includes('battlePixel'));

  // classRelicSources keeps Defect and drops Silent/Watcher in launch build, keeps all 3 in lossless
  const slimData = v4Refined.packed.get('abyss_data');
  const fullData = losslessRefined.packed.get('abyss_data');
  assert.deepEqual(launchAllowedClassRelicSources, ['defect']);
  assert(Buffer.byteLength(fullData) - Buffer.byteLength(slimData) > 10_000, 'pruning Silent/Watcher classRelicSources must save >10KB');

  // Critically retained modules must NEVER be in the stub list
  for (const required of [
    'abyss_warrior_cards', 'abyss_warrior_strength_cards', 'abyss_warrior_status_cards',
    'abyss_defect_cards', 'abyss_defect_utility_cards', 'abyss_defect_engine_cards', 'abyss_defect_final_cards',
    'abyss_orbs', 'abyss_orb_powers', 'abyss_class_potions', 'abyss_class_card_pools',
    'abyss_act1_events', 'abyss_act2_ai', 'abyss_act2_events', 'abyss_act3_ai', 'abyss_act3_bosses',
    'abyss_act3_enemies', 'abyss_act3_events', 'abyss_act3_powers', 'abyss_awakened_one',
    'abyss_time_eater', 'abyss_giant_head', 'abyss_nemesis', 'abyss_reptomancer', 'abyss_darklings',
    'abyss_colorless_cards', 'abyss_retained_cards', 'abyss_discard', 'abyss_v25_menu_view', 'abyss_v25_turn_notice',
  ]) {
    assert(!launchStubbedModules.includes(required), `required module must not be stubbed: ${required}`);
  }
});

test('slimmed competition-lua-v4 bundle boots and executes Act 1-3 Ironclad and Defect gameplay without src/lua fallback', async t => {
  const generatedDir = buildIsolated(t, { officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true });
  const { packed } = packBundle(generatedDir, nativeScriptStorageProfile);

  const slimRuntimeDir = mkdtempSync(join(tmpdir(), 'abyss-s1-11-runtime-'));
  t.after(() => rmSync(slimRuntimeDir, { recursive: true, force: true }));
  for (const [name, source] of packed.entries()) {
    writeFileSync(join(slimRuntimeDir, `${name}.lua`), source, 'utf8');
  }

  const luaCli = require.resolve('fengari-node-cli/src/lua-cli.js');
  const searchPath = `${slimRuntimeDir.replaceAll('\\', '/')}/?.lua`;
  const probe = (name, body) => {
    const path = join(slimRuntimeDir, `${name}.lua`);
    writeFileSync(path, body + '\nprint("SLIM_PROBE_PASS")\n', 'utf8');
    const result = spawnSync(process.execPath, [luaCli, path], {
      env: { ...process.env, LUA_PATH: searchPath, LUA_PATH_5_3: searchPath, LUA_INIT: '', LUA_INIT_5_3: '' },
      encoding: 'utf8',
      timeout: 60_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /SLIM_PROBE_PASS/, result.stdout + result.stderr);
    return result.stdout;
  };

  probe('gameplay', `
local Data = require('abyss_data')
local Theme = require('abyss_theme')
local Portraits = require('abyss_traveler_portrait_assets')
local Run = require('abyss_run')
local Nodes = require('abyss_nodes')
local Combat = require('abyss_combat')
local CardSkin = require('abyss_card_skin')
local V25Assets = require('abyss_v25_card_assets')
local V25Tex = require('abyss_v25_texture_runtime')
local LowCostArt = require('abyss_lowcost_art')
local Act4 = require('abyss_act4_enemies')
local Profiles = require('abyss_character_profiles')

-- 1. Verify pruned data/theme/portrait payloads
assert(Data.relicSource and Data.relicSource.queues, 'Ironclad relicSource must remain')
assert(Data.classRelicSources and Data.classRelicSources.defect, 'Defect classRelicSources must remain')
assert(Data.classRelicSources.silent == nil and Data.classRelicSources.watcher == nil, 'Silent/Watcher classRelicSources must be pruned')
assert(Theme.lowCostArt and Theme.lowCostArt.relic and Theme.lowCostArt.event, 'Relic and event lowCostArt must remain')
assert(Theme.lowCostArt.enemy == nil, 'Redundant lowCostArt.enemy must be omitted')
assert(Portraits.battlePixel == nil, 'Dead battlePixel must be pruned')
assert(Portraits.battleApprovedNative and Portraits.battleApprovedNative.count == 464)
assert(Portraits.lowpolyLumine and Portraits.lowpolyLumine.count == 1600)
assert(Portraits.avatar96 and Portraits.avatar96.count == 457)

-- 2. Verify disabled V25 runtime & CardSkin surface boot cleanly
local tex = V25Tex.new(V25Assets, { instantiate = function() end, destroy = function() end })
assert(tex:presentationReady('battlePanel') == true)
assert(CardSkin.configureSurface(V25Assets, tex:surfaceApi()) == true)
CardSkin.beginFrame()
CardSkin.endFrame()
assert(CardSkin.clearSurface() == true)
assert(LowCostArt.paint(nil, 'enemy', 'jaw_worm', 100, {}) == false)

-- 3. Ironclad (Geo Traveler) across Acts 1-3 + Colorless Dark Shackles (shackled restoration)
local Act2Enemies = require('abyss_act2_enemies')
local Act3Enemies = require('abyss_act3_enemies')
local Act3Bosses = require('abyss_act3_bosses')
local geo = Run.new(Data, 20261201, { campaign = true, campaignProfile = 'full-source', experimental = true, character = 'ironclad' })
assert(geo.character == 'ironclad' and geo.act == 1 and geo.maxHp == 80)
local ok, err = Run.startCombat(geo, 'raven_adept_solo')
assert(ok, tostring(err))
local c = geo.combat
local strike = nil
for _, card in ipairs(c.hand) do if card.cardId == 'strike' then strike = card; break end end
assert(strike, 'expected Strike in Ironclad opening hand')
assert(Combat.play(c, strike.uid, 1))
-- Verify Dark Shackles / shackled strength restoration still executes cleanly on enemy turn end
local enemy = c.enemies[1]
local baseStr = enemy.statuses.strength or 0
enemy.statuses.strength = baseStr - 9
enemy.statuses.shackled = 9
assert(Combat.endTurn(c))
assert((enemy.statuses.strength or 0) >= baseStr, 'Dark Shackles shackled strength restore must work')
assert(enemy.statuses.shackled == nil or enemy.statuses.shackled == 0)

-- Act 2 & Act 3 combats + Act 3 events for Ironclad
local function runEncounter(run, enc, label)
  assert(enc and (enc.enemies or enc.sourceEncounter), 'missing encounter ' .. label)
  local enemies = enc.enemies or (enc.sourceEncounter == 'Awakened One' and {'raven_adept', 'raven_adept', 'awakened_one'})
  local battle = Combat.new(run.data, {
    enemies = enemies, deck = run.deck, hp = run.hp, maxHp = run.maxHp,
    relics = run.relics, seed = 4242, act = run.act, experimental = true,
  })
  assert(battle and #battle.enemies >= 1, 'battle init failed: ' .. label)
  assert(Combat.endTurn(battle), 'endTurn failed: ' .. label)
end
for _, row in ipairs({
  { 2, Act2Enemies.resolve('Chosen', 'normal'), 'act2_chosen' },
  { 3, Act3Enemies.resolve('Orb Walker', 'normal'), 'act3_orb_walker' },
  { 3, Act3Enemies.resolve('Giant Head', 'elite'), 'act3_giant_head' },
  { 3, Act3Bosses.resolve('Awakened One', 'boss'), 'act3_awakened_one' },
  { 3, Act3Bosses.resolve('Donu and Deca', 'boss'), 'act3_donu_deca' },
  { 3, Act3Bosses.resolve('Time Eater', 'boss'), 'act3_time_eater' },
}) do
  local runA = Run.new(Data, 4242 + row[1], { campaign = true, campaignProfile = 'full-source', experimental = true, character = 'ironclad' })
  runA.act = row[1]
  runEncounter(runA, row[2], 'ironclad_' .. row[3])
end
local Map = require('abyss_map')
local EncounterQueue = require('abyss_encounter_queue')
local EventPool = require('abyss_event_pool')
local evRun = Run.new(Data, '7777', { campaign = true, campaignProfile = 'full-source', experimental = true, character = 'ironclad' })
local evMap = Map.generate(Data, '7777', 3)
evRun.act, evRun.floor = 3, 34
evRun.encounters = EncounterQueue.new(evRun.runSeed, 3)
evRun.unknown.pools = EventPool.new('full', true, 3)
local evId = Map.available(evMap)[1].id
for _, node in ipairs(evMap.nodes) do if node.id == evId then node.type = 'event'; node.eventId = 'falling' end end
local opened, openErr = Nodes.enter(evRun, evMap, evId)
assert(opened, 'Act 3 event falling failed: ' .. tostring(openErr))

-- 4. Defect (Ineffa) across Acts 1-3 + Orbs + Akabeko Vigor consumption
local defect = Run.new(Data, 20261202, { campaign = true, campaignProfile = 'full-source', experimental = true, character = 'defect' })
assert(defect.character == 'defect' and defect.maxHp == 75)
assert(defect.relics[1] == 'cracked_core')
defect.relics[#defect.relics + 1] = 'akabeko'
local dOk, dErr = Run.startCombat(defect, 'raven_adept_solo')
assert(dOk, tostring(dErr))
local dc = defect.combat
assert(dc.orbs and dc.orbs.slots == 3 and #dc.orbs.balls >= 1, 'Cracked Core must channel Lightning orb')
assert((dc.player.statuses.vigor or 0) == 8, 'Akabeko must grant 8 Vigor to Defect')
local dStrike = nil
for _, card in ipairs(dc.hand) do if card.cardId == 'strike_blue' then dStrike = card; break end end
if dStrike then
  local hpBefore = dc.enemies[1].hp
  assert(Combat.play(dc, dStrike.uid, 1))
  assert(dc.enemies[1].hp <= hpBefore - 14, 'Akabeko Vigor must boost Defect Strike damage')
  assert((dc.player.statuses.vigor or 0) == 0, 'Akabeko Vigor must be consumed after Defect attack')
end
local zap = nil
for _, card in ipairs(dc.hand) do if card.cardId == 'zap' then zap = card; break end end
if zap then assert(Combat.play(dc, zap.uid)) end
assert(Combat.endTurn(dc))

for _, row in ipairs({
  { 2, Act2Enemies.resolve('Spheric Guardian', 'normal'), 'act2_sphere' },
  { 3, Act3Enemies.resolve('Orb Walker', 'normal'), 'act3_orb_walker' },
  { 3, Act3Bosses.resolve('Time Eater', 'boss'), 'act3_time_eater' },
}) do
  local runD = Run.new(Data, 5150 + row[1], { campaign = true, campaignProfile = 'full-source', experimental = true, character = 'defect' })
  runD.act = row[1]
  runEncounter(runD, row[2], 'defect_' .. row[3])
end

-- 5. Fail-closed verification on deferred classes/acts/features
for _, deferred in ipairs({ 'watcher', 'silent' }) do
  local okPrep = pcall(Profiles.prepare, Data, deferred)
  assert(not okPrep, deferred .. ' must fail closed in slimmed launch bundle')
end
local act4Enc, act4Why = Act4.resolve('The Heart', 'boss')
assert(act4Enc == nil and act4Why == 'act4_unavailable')
`);

  for (const character of ['ironclad', 'defect']) {
    await t.test(`Prismatic Shard generates three valid combat rewards for ${character}`, () => {
      probe('prismatic', `
local Run = require('abyss_run')
local run = Run.new(require('abyss_data'), 42, {
  campaign = true, campaignProfile = 'full-source', experimental = true, character = '${character}',
})
assert(Run.obtainRelic(run, 'PrismaticShard'))
assert(Run.startCombat(run, 'raven_adept_solo'))
for _, enemy in ipairs(run.combat.enemies) do enemy.hp = 0 end
assert(Run.finishCombat(run))
assert(#run.rewards.cards == 3)
local cards, seen, colors = {}, {}, { red = true, blue = true, colorless = true }
local rarities = { common = true, uncommon = true, rare = true }
for _, card in ipairs(run.data.cards.cards) do cards[card.id] = card end
for _, id in ipairs(run.rewards.cards) do
  local card = assert(cards[id], 'unknown reward: ' .. id)
  assert(colors[card.color] and rarities[card.rarity], 'invalid Prismatic reward: ' .. id)
  assert(not seen[id], 'duplicate Prismatic reward: ' .. id)
  seen[id] = true
end
`);
    });
  }

  await t.test('every launch stub can be required and excluded entry points fail closed', () => {
    probe('stubs', `
local failures = {}
for _, name in ipairs(${toLua(launchStubbedModules)}) do
  local ok, module = pcall(require, name)
  if not ok or type(module) ~= 'table' then failures[#failures + 1] = name .. ': ' .. tostring(module) end
end
assert(#failures == 0, table.concat(failures, '\\n'))
for _, entry in ipairs({
  { 'abyss_watcher_cards', 'withFoundationCards' },
  { 'abyss_silent_potions', 'register' },
  { 'abyss_component_bridge', 'new' },
}) do
  local method = require(entry[1])[entry[2]]
  assert(type(method) == 'function')
  local ok, reason = pcall(method)
  assert(not ok and tostring(reason):find('unavailable', 1, true))
end
`);
  });

  await t.test('packed native entry starts the release-three-act host', () => {
    const uiPath = luaString(join(slimRuntimeDir, 'abyss_ui.lua').replaceAll('\\', '/'));
    const fixtureModules = ['abyss_ui_layout', 'abyss_ui_templates'].map(name =>
      `package.preload.${name} = assert(loadfile(${luaString(join(generatedDir, `${name}.lua`).replaceAll('\\', '/'))}))`);
    const output = probe('native', `
${fixtureModules.join('\n')}
local F = dofile('tests/lua/support/game_ui_fixture.lua')
local actors = F.monsterActors()
package.loaded.abyss_monster_actor_binding = {
  enabled = true, templateIndex = actors.templateIndex,
  containerTemplateIndex = actors.containerTemplateIndex, powerTemplateIndex = actors.powerTemplateIndex,
}
local GameUI = require('abyss_game_ui')
local new = GameUI.new
local host
GameUI.new = function(root, data, presentation, click, platform)
  assert(platform.campaign and platform.campaignProfile == 'release-three-act')
  host = new(root, data, presentation, click, platform)
  return host
end
local canvas = F.control({ children = F.Layout })
local stage = canvas:GetChild('stage')
for _, name in ipairs({ 'nodePanel', 'choicePanel' }) do
  local page = stage:GetChild(name)
  page.active = true
  function page:SetActive(active)
    F.setEngineActive(self, active)
    self.active = active
  end
end
script = {
  object = canvas,
  GetParam = function() return false end,
  EnableUpdate = function(self, enabled) self.updating = enabled end,
}
Enum = { CursorEventType = { CursorClick = 'click' }, ImageSource = { StaticReference = 'static' } }
Color = function(r, g, b, a) return { r = r, g = g, b = b, a = a } end
game = {
  GetUICanvasSize = function() return 1280, 720 end,
  GetCursorUIPos = function() return 0, 0 end,
  InstantiateClientUIControl = actors.instantiate,
  DestroyClientUIControl = actors.destroy,
}
require('abyss_component_bridge')
dofile(${uiPath})
OnStart()
assert(script.updating and host and host.mode == 'menu', 'native entry must boot to the menu')
assert(not stage:GetChild('nodePanel').active and not stage:GetChild('choicePanel').active)
`);
    assert.match(output, /ABYSS_UI ready/);
    assert.doesNotMatch(output, /ABYSS_UI failed/);
  });
});

test('buildNativeCandidate packages refined dual-class slimmed candidate cleanly with MILIASTRA_ALLOW_LIVE_WRITE=0', async t => {
  const tmpRoot = resolve('.artifacts/test-tmp');
  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'abyss-s1-11-cand-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const baseMap = join(dir, 'base.gil');
  writeFileSync(baseMap, 'mock base map');
  let nextIndex = 1000;
  const indices = new Map(), sources = new Map(), templates = new Map();
  const client = {
    readResource: async () => ({ contents: [] }),
    callTool: async ({ name, arguments: args }) => {
      const data = {};
      if (name === 'scene_add_client_template') {
        const idx = ++nextIndex;
        indices.set(args.template.name, idx);
        templates.set(args.template.name, args.template);
        data.templateIndex = idx;
      }
      if (name === 'scene_set_client_script') sources.set(args.name, readFileSync(args.sourceFile, 'utf8'));
      if (name === 'scene_list_client_scripts') data.scripts = [...sources].map(([n, s]) => ({ name: n, file: n + '.lua', ...(args.includeSource ? { source: s } : {}) }));
      if (name === 'inspect_map') data.graphs = [{ id: 1, name: '_GSTS_ABYSS_SETTLEMENT', type: 20000, writable: true }];
      if (name === 'scene_list_signals') data.signals = ['ABYSS_WIN', 'ABYSS_LOSE'];
      if (name === 'write_graphs') data.written = [1];
      if (name === 'scene_check_client') Object.assign(data, { ok: true, errors: 0, warnings: 0, checked: [...sources.keys()] });
      return { structuredContent: data };
    },
  };

  const receipt = await buildNativeCandidate({
    baseMap,
    output: join(dir, 'out'),
    client,
    officialAssets: true,
    refinedReleaseMonsterArt: true,
    nativePageLifecycle: true,
  });

  assert.equal(receipt.statuses.staticCheck, 'pass');
  assert.equal(receipt.liveWriteEnabled, false);
  assert.equal(receipt.nativeScriptStorage.profile, nativeScriptStorageProfile);
  assert.equal(templates.get(monsterActorTemplateName).children.find(c => c.name === 'portraitArt'), undefined);
  assert.ok(templates.has(monsterPowerTemplateName));
  assert(!sources.get('abyss_traveler_portrait_assets').includes('battlePixel'));
  assert(!sources.get('abyss_theme').includes('lowCostArt={enemy='));
  assert(sources.get('abyss_theme').includes('lowCostArt={event='));
  for (const mod of launchStubbedModules) {
    assert(sources.has(mod), `stubbed module must still be registered: ${mod}`);
    assert(Buffer.byteLength(sources.get(mod)) < 1024, `stubbed module should be compact: ${mod}`);
  }
});
