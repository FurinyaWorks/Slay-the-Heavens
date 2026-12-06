// Single-Track Build, DAG, Capacity, Exclusion & Packing Verification Suite.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { createRequire } from 'node:module';
import { compileReborn, runExclusionAudit } from '../scripts/compile.mjs';
import { checkDag } from '../scripts/check-dag.mjs';
import { packRebornLua } from '../scripts/pack-lua.mjs';
import { buildRebornBundle } from '../scripts/build-bundle.mjs';
import { assertNativeUiCapacity } from '../src/ui/spec.mjs';
import { auditGuidance } from '../scripts/check-agent-guidance.mjs';

const require = createRequire(import.meta.url);
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const ROOT = resolve(import.meta.dirname, '..');

test('default bundle build (ineffa-character=false): content, UI capacity, D===S+T, DAG, packing & strict full-bundle exclusion', () => {
  const receipt = buildRebornBundle({ ineffaCharacter: false, saveEnabled: false, outDir: 'build/reborn' });
  const manifest = JSON.parse(readFileSync(join(ROOT, 'build/reborn/manifest.json'), 'utf8'));

  assert.equal(receipt.profile.ineffaCharacter, false);
  assert.equal(receipt.content.cards, 132);
  assert.deepEqual(receipt.content.cardsByClass, { ironclad: 75, colorless: 39, status: 5, curse: 13 });
  assert.equal(receipt.content.enemies, 60);
  assert.equal(receipt.content.refinedArtMonsters, 42);
  assert.equal(receipt.content.relics, 150);
  assert.equal(receipt.content.potions, 33);
  assert.equal(receipt.content.events, 49);
  assert.equal(receipt.content.achievements, 16);
  assert.equal(receipt.content.acts, 3);

  assert.ok(receipt.ui.S <= 12, `Static shell S=${receipt.ui.S} exceeds 12`);
  assert.strictEqual(receipt.ui.D, receipt.ui.S + receipt.ui.T);
  assert.strictEqual(manifest.ui.D, manifest.ui.S + manifest.ui.T);
  assert.strictEqual(receipt.ui.D, 1047);
  assert.strictEqual(receipt.ui.estimatedCombatHudControls, 709);
  assert.strictEqual(Object.keys(receipt.ui.templatePrefabIds).length, receipt.ui.templateCount);
  assert.ok(receipt.ui.maxDirectChildren <= 60, `maxDirectChildren=${receipt.ui.maxDirectChildren} exceeds 60`);
  assert.equal(receipt.ui.assertNativeUiCapacity, 'PASS');

  assert.equal(receipt.dagCheck.ok, true);
  assert.equal(receipt.dagCheck.cycles, 0);
  assert.equal(receipt.dagCheck.violations, 0);

  assert.equal(receipt.exclusionAudit.passed, true);
  assert.strictEqual(receipt.exclusionAudit.fullBundleAudit.filesAudited, receipt.bundleSummary.artifactCount);
  assert.equal(receipt.lua.moduleCount, 48);
  assert.ok(!existsSync(join(ROOT, 'build/reborn/bundle/lua/platform/mock_host.lua')), 'mock_host.lua must be excluded from bundle');
  assert.ok(!existsSync(join(ROOT, 'build/reborn/bundle/lua/domain/orbs.lua')), 'domain/orbs.lua must be excluded when ineffa-character=false');

  // Re-verify emitted UI JSONs directly with assertNativeUiCapacity & entry script contract
  const gameUi = JSON.parse(readFileSync(join(ROOT, 'build/reborn/bundle/game-ui.json'), 'utf8'));
  const templates = JSON.parse(readFileSync(join(ROOT, 'build/reborn/bundle/game-ui-templates.json'), 'utf8'));
  assert.strictEqual(gameUi.script, 'platform/entry');
  assertNativeUiCapacity(gameUi);
  function checkTextLine(node) {
    if (node.kind === 'text') {
      assert.ok(node.size[1] >= 1.45 * node.text.minFontSize + 4, `${node.name}: all text clipped`);
    }
    for (const child of node.children ?? []) checkTextLine(child);
  }
  for (const tpl of templates) {
    assertNativeUiCapacity(tpl);
    checkTextLine(tpl);
  }

  // Verify packed default bundle executes cleanly in Fengari WITHOUT domain/orbs.lua
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const bundleLua = resolve(ROOT, 'build/reborn/bundle/lua').replaceAll('\\', '/');
  const smokeLua = `
    package.path = ${JSON.stringify(`${bundleLua}/?.lua`)}
    local Run = require("domain.run")
    local run = Run.new({ seed = 42, character = "ironclad" })
    local c = run:startBattle({ "jaw_worm" })
    assert(#c.enemies == 1 and #c.hand == 5 and c.orbs == nil)
    c:playCard(1, 1)
    c:endTurn()
    assert(c.turn == 2)
  `;
  const status = lauxlib.luaL_dostring(L, to_luastring(smokeLua));
  assert.equal(status, lua.LUA_OK, status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(L, -1)));
});

test('dual bundle build (ineffa-character=true): enables Ineffa cards/relics/potions/art/orbs cleanly', () => {
  const receipt = buildRebornBundle({ ineffaCharacter: true, saveEnabled: false, outDir: 'build/reborn/ineffa' });
  const manifest = JSON.parse(readFileSync(join(ROOT, 'build/reborn/ineffa/manifest.json'), 'utf8'));

  assert.equal(receipt.profile.ineffaCharacter, true);
  assert.equal(receipt.content.cards, 207);
  assert.deepEqual(receipt.content.cardsByClass, { ironclad: 75, colorless: 39, status: 5, curse: 13, defect: 75 });
  assert.equal(receipt.content.relics, 159);
  assert.equal(receipt.content.potions, 36);
  assert.equal(receipt.content.achievements, 19);
  assert.equal(receipt.art.ineffaBattle133, 96);
  assert.equal(receipt.art.ineffaSelection, 1121);
  assert.equal(receipt.art.ineffaSlot, 84);

  assert.strictEqual(receipt.ui.D, receipt.ui.S + receipt.ui.T);
  assert.strictEqual(manifest.ui.D, manifest.ui.S + manifest.ui.T);
  assert.strictEqual(receipt.ui.D, 1054);
  assert.strictEqual(receipt.ui.estimatedCombatHudControls, 710);

  assert.equal(receipt.dagCheck.ok, true);
  assert.equal(receipt.dagCheck.cycles, 0);
  assert.equal(receipt.exclusionAudit.passed, true);
  assert.equal(receipt.lua.moduleCount, 49);
  assert.ok(existsSync(join(ROOT, 'build/reborn/ineffa/bundle/lua/domain/orbs.lua')), 'domain/orbs.lua must be included when ineffa-character=true');
});

for (const [description, fixture] of [
  ['every shipped enemy move emits only its resolved attack receipts', 'enemy-attack-cues.lua'],
  ['player attacks and orb discharges retain the resolved card, slot and target', 'player_attack_receipts.lua'],
  ['enemy intent UI covers all 60 enemies, 184 moves, 6-tier live re-tiering, <=5 widget budget & idle-300', 'enemy_intent_ui.lua'],
]) {
  test(description, () => {
    const path = join(ROOT, 'build/reborn/ineffa/lua/?.lua') + ';' + join(ROOT, 'src/lua/?.lua');
    const suite = readFileSync(join(ROOT, 'tests/host', fixture), 'utf8');
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const status = lauxlib.luaL_dostring(L, to_luastring(`package.path = ${JSON.stringify(path)};
${suite}`));
    assert.equal(status, lua.LUA_OK, status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(L, -1)));
  });
}

test('exclusion audit rejects deferred leakage (negative test)', () => {
  assert.throws(
    () => runExclusionAudit([{ relPath: 'lua/content/data_cards.lua', content: 'return { silent = true }' }], { ineffaCharacter: true }),
    /Deferred feature leakage/,
  );
  assert.throws(
    () => runExclusionAudit([{ relPath: 'lua/content/data_cards.lua', content: 'return { cracked_core = true }' }], { ineffaCharacter: false }),
    /Deferred feature leakage/,
  );
});

test('DAG checker detects upward layer violation, cycle, deferred require, unresolved require, and forbidden deferred tokens (negative test)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'reborn-dag-neg-'));
  try {
    mkdirSync(join(dir, 'domain'), { recursive: true });
    mkdirSync(join(dir, 'ui'), { recursive: true });
    mkdirSync(join(dir, 'content'), { recursive: true });

    writeFileSync(join(dir, 'domain', 'a.lua'), [
      'local b = require("domain.b")',
      'local view = require("ui.bad")',
      'local ghost = require("domain.nonexistent_mod")',
      'local function lazy() return require("domain.b") end',
      'local watcher = 1',
      'return { b = b, view = view, ghost = ghost, lazy = lazy, watcher = watcher }',
    ].join('\n'));
    writeFileSync(join(dir, 'domain', 'b.lua'), 'local a = require("domain.a")\nreturn { a = a }\n');
    writeFileSync(join(dir, 'ui', 'bad.lua'), 'return {}\n');

    const report = checkDag({ srcDir: dir, contentDir: join(dir, 'content') });
    assert.equal(report.ok, false);
    assert.ok(report.cycles.length >= 1, 'must detect cycle a <-> b');
    assert.ok(report.errors.some(e => e.includes('upward layer violation')), 'must detect domain -> ui upward violation');
    assert.ok(report.errors.some(e => e.includes('deferred require()')), 'must detect require() inside function');
    assert.ok(report.errors.some(e => e.includes("unresolved require('domain.nonexistent_mod')")), 'must detect unresolved require()');
    assert.ok(report.errors.some(e => e.includes("forbidden deferred identifier 'watcher'")), 'must detect deferred identifier');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('assertNativeUiCapacity rejects >60 direct children and fontSize < 14 (negative test)', () => {
  const tooMany = {
    name: 'bad',
    kind: 'container',
    children: Array.from({ length: 61 }, (_, i) => ({ name: `c${i}`, kind: 'image', image: 100001 })),
  };
  assert.throws(() => assertNativeUiCapacity(tooMany), /exceeds the platform limit of 60/);

  const tinyFont = {
    name: 'badFont',
    kind: 'container',
    children: [{ name: 't', kind: 'text', text: { content: 'x', fontSize: 12 } }],
  };
  assert.throws(() => assertNativeUiCapacity(tinyFont), /at least 14/);
});

test('packRebornLua minifies and preserves Lua 5.3 token identity while excluding mock_host.lua and default domain/orbs.lua', () => {
  const tmpOut = mkdtempSync(join(tmpdir(), 'reborn-pack-'));
  try {
    const report = packRebornLua({
      srcDir: resolve(ROOT, 'src/lua'),
      contentDir: resolve(ROOT, 'build/reborn/lua/content'),
      outDir: tmpOut,
      ineffaCharacter: false,
    });
    assert.equal(report.moduleCount, 48);
    assert.ok(report.packedBytes < report.rawBytes);
    assert.ok(!existsSync(join(tmpOut, 'platform/mock_host.lua')));
    assert.ok(!existsSync(join(tmpOut, 'domain/orbs.lua')));
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('agent guidance audit stays clean with untouched AGENTS.md', () => {
  const result = auditGuidance(ROOT);
  assert.deepEqual(result.errors, []);
});

test('compiled hit families retain dedicated catalogued contact sounds', t => {
  const outDir = mkdtempSync(join(tmpdir(), 'reborn-contact-sounds-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));
  compileReborn({ outDir });
  const rules = readFileSync(join(outDir, 'lua/content/data_rules.lua'), 'utf8');
  const expected = {
    hit_slash: 40176, hit_crescent: 40310, hit_bite: 20130,
    hit_geo: 40117, hit_blunt: 40186, hit_pierce: 40270, hit_projectile: 40203,
    hit_area: 40243, hit_lightning: 40136, hit_frost: 40164, hit_dark: 40056,
    block_hit: 50420, block_break: 40201,
  };
  for (const [key, id] of Object.entries(expected)) assert.ok(rules.includes(key + '=' + id), key);
});

test('7-element energy core SSOT compiles cleanly with Y-offsets, elemental trails, and strict ineffa flag hygiene', () => {
  const defaultLua = resolve(ROOT, 'build/reborn/lua').replaceAll('\\', '/');
  const dualLua = resolve(ROOT, 'build/reborn/ineffa/lua').replaceAll('\\', '/');
  const srcLua = resolve(ROOT, 'src/lua').replaceAll('\\', '/');
  const verifyLua = (contentDir, expectIneffa) => {
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const code = `
      package.path = ${JSON.stringify(`${contentDir}/?.lua;${srcLua}/?.lua`)}
      local rules = require("content.data_rules")
      local ec = assert(rules.theme.energyCores, "missing energyCores")
      local EnergyCore = require("ui.energy_core")
      assert(ec.sizes.battleOrb == 96 and ec.sizes.cardCost == 36 and ec.sizes.inlineIcon == 22)
      for _, el in ipairs({ "pyro", "geo", "electro", "dendro", "hydro", "cryo", "anemo" }) do
        local spec = assert(ec.elements[el], "missing element " .. el)
        assert(spec.assetPath == "art/ui/energy-cores/energy_" .. el .. ".png")
        assert(type(spec.trailPrimary) == "string" and type(spec.trailGlow) == "string")
        local expectY = (el == "dendro" or el == "hydro") and 0.08 or 0
        assert(math.abs((spec.digitOffsetYRatio or 0) - expectY) < 1e-6, "bad Y offset for " .. el)
      end
      assert(EnergyCore.resolveCharacterElement("geo_traveler") == "geo")
      assert(EnergyCore.resolveCardElement({ class = "ironclad" }, "geo_traveler") == "geo")
      assert(EnergyCore.resolveCardElement({ element = "pyro", class = "ironclad" }, "geo_traveler") == "pyro")
      if ${expectIneffa ? 'true' : 'false'} then
        assert(EnergyCore.resolveCharacterElement("ineffa") == "electro")
        assert(EnergyCore.resolveCardElement({ class = "defect" }, "ineffa") == "electro")
        local p, g = EnergyCore.trailColors("electro")
        assert(p.b > p.g and g.b > g.r, "electro trail must be violet-lilac, not red")
      else
        assert(ec.bindings.characterToElement.ineffa == nil, "ineffa binding leaked into default rules")
        assert(ec.bindings.classToElement.defect == nil, "defect binding leaked into default rules")
      end
    `;
    const status = lauxlib.luaL_dostring(L, to_luastring(code));
    assert.equal(status, lua.LUA_OK, status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(L, -1)));
  };
  verifyLua(defaultLua, false);
  verifyLua(dualLua, true);
});

test('7-element card frame SSOT compiles into theme.cardFrame and the shared painter recolours only existing cp1 parts', () => {
  const ssot = JSON.parse(readFileSync(join(ROOT, 'data/presentation/card-frames.json'), 'utf8'));
  const elements = ['pyro', 'geo', 'electro', 'dendro', 'hydro', 'cryo', 'anemo'];
  assert.deepEqual(Object.keys(ssot.bodies).sort(), [...elements, 'colorless', 'status', 'curse'].sort());
  for (const key of ['basic', 'common', 'uncommon', 'rare']) assert.ok(ssot.rarities[key], key);
  // Darkened matte bodies keep the bright cost core and white description text readable (cryo excepted).
  const lightness = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); return (Math.max(...c) + Math.min(...c)) / 2; };
  for (const el of elements.filter(el => el !== 'cryo')) {
    const l = lightness(ssot.bodies[el].body);
    assert.ok(l >= 0.157 - 1e-3 && l <= 0.198 + 1e-3, `${el} body lightness ${l}`);
  }
  // Banners carry the white card title: every rarity banner must keep WCAG >= 4.5:1 against white.
  const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [key, r] of Object.entries(ssot.rarities)) {
    assert.ok(1.05 / (luminance(r.banner) + 0.05) >= 4.5, `${key} banner ${r.banner} too light for white title`);
  }
  const srcLua = resolve(ROOT, 'src/lua').replaceAll('\\', '/');
  const verifyLua = (contentDir, expectIneffa) => {
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const code = `
      package.path = ${JSON.stringify(`${contentDir}/?.lua;${srcLua}/?.lua`)}
      local frame = assert(require("content.data_rules").theme.cardFrame, "missing cardFrame")
      assert(frame.classes == nil, "legacy class palette must not ship")
      local CardFrame = require("ui.card_frame")
      local roles = { "outer", "body", "shade", "bevel", "portrait", "portraitGlow", "plaque", "banner", "bannerFold",
        "bannerHighlight", "frame", "frameShadow", "frameHighlight", "costCore" }
      local function paint(card, charId)
        local parts, painted = {}, {}
        for i, role in ipairs(roles) do parts[i] = { name = "cp1_" .. role .. "_" .. i } end
        local ctrl = { GetChildren = function() return parts end }
        local p = setmetatable({ setImageColor = function(_, part, r, g, b)
          painted[part.name:match("^cp1_(%a+)_")] = string.format("#%02X%02X%02X", math.floor(r * 255 + 0.5), math.floor(g * 255 + 0.5), math.floor(b * 255 + 0.5))
        end }, { __index = function() return function() end end })
        local cache = setmetatable({}, { __mode = "k" })
        CardFrame.paint(p, cache, ctrl, card, charId)
        local first = cache[ctrl]
        CardFrame.paint(p, cache, ctrl, card, charId)
        assert(cache[ctrl] == first, "unchanged card must hit the dirty cache")
        assert(#parts == #roles, "painter must not create widgets")
        assert(painted.costCore == nil, "cost core belongs to EnergyCore")
        return painted
      end
      local geo = paint({ class = "ironclad", rarity = "rare", type = "attack" }, "geo_traveler")
      assert(geo.outer == "#2E281E" and geo.body == "#524734" and geo.bevel == "#D9CEB2" and geo.shade == "#362F23",
        "Geo Traveler (Lumine) ivory-gold override outranks the geo element body")
      assert(CardFrame.resolve({ class = "ironclad" }, "geo_traveler").element == "geo", "Lumine cost core stays geo")
      assert(paint({ class = "ironclad", element = "geo", rarity = "common" }, "geo_traveler").body == "#3F3020",
        "explicit geo element keeps the generic geo body")
      assert(geo.banner == "#94660C" and geo.frame == "#F7C948" and geo.bannerHighlight == "#FFF3B8" and geo.bannerFold == "#5E3F07")
      local hydro = paint({ class = "ironclad", element = "hydro", rarity = "uncommon", type = "skill" }, "geo_traveler")
      assert(hydro.body == "#172B4D" and hydro.frame == "#4CC9F0" and hydro.frameShadow == "#1B75A6")
      local cryo = paint({ class = "ironclad", element = "cryo", rarity = "common", type = "power" }, "geo_traveler")
      assert(cryo.body == "#334550" and cryo.banner == "#5D6773" and cryo.frame == "#C8CFD8" and cryo.frameShadow == "#6E4E1B", "power rim keeps backdrop glow ring")
      local colorless = paint({ class = "colorless", element = "pyro", rarity = "special", type = "skill" }, "geo_traveler")
      assert(colorless.body == "#3B3E44" and colorless.banner == "#4E5661", "colorless body + special->basic trim")
      assert(paint({ class = "status", rarity = "common" }, "geo_traveler").body == "#282D33")
      local curse = paint({ class = "curse", rarity = "curse" }, "geo_traveler")
      assert(curse.body == "#1E1421" and curse.banner == "#5A5064")
      local fallback = paint({ class = "mystery", rarity = "mythic" }, "geo_traveler")
      assert(fallback.body == "#524734" and fallback.banner == "#5D6773", "unknown class/rarity falls back safely")
      assert(paint({ class = "mystery", rarity = "mythic" }, nil).body == "#3F3020", "no character: default element body, no override")
      if ${expectIneffa ? 'true' : 'false'} then
        local ineffa = paint({ class = "defect", rarity = "uncommon", type = "skill" }, "ineffa")
        assert(ineffa.outer == "#121D28" and ineffa.body == "#24394D" and ineffa.bevel == "#9A845C" and ineffa.shade == "#182634",
          "Ineffa nameplate override outranks the electro body")
        assert(CardFrame.resolve({ class = "defect" }, "ineffa").element == "electro", "Ineffa cost core stays electro")
        assert(paint({ class = "colorless", rarity = "common" }, "ineffa").body == "#3B3E44", "colorless outranks character override")
      else
        assert(frame.characterBodies.ineffa == nil and frame.overrideClassBodies.defect == nil, "ineffa override leaked into default rules")
      end
    `;
    const status = lauxlib.luaL_dostring(L, to_luastring(code));
    assert.equal(status, lua.LUA_OK, status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(L, -1)));
  };
  verifyLua(resolve(ROOT, 'build/reborn/lua').replaceAll('\\', '/'), false);
  verifyLua(resolve(ROOT, 'build/reborn/ineffa/lua').replaceAll('\\', '/'), true);
});

test('native impact candidate rebuild strips the entire probe from the default bundle', t => {
  const outDir = mkdtempSync(join(tmpdir(), 'reborn-native-impact-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));
  const registry = JSON.parse(readFileSync(join(ROOT, 'data/presentation/official_asset_registry.json')));
  const { id } = registry.uiAnimation.assets.impact;
  const dir = join(outDir, 'bundle');
  const on = buildRebornBundle({ outDir, nativeImpact: true });
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json')));
  const [clip] = templates.find(template => template.name === 'VfxImpact').children;
  assert.equal(on.profile.nativeImpact, true);
  assert.equal(clip.kind, 'animation');
  assert.equal(clip.animationId, id);
  assert.equal(clip.layer, 'AboveAllControls');
  assert.equal(clip.playSoundEffect, false);
  const off = buildRebornBundle({ outDir });
  assert.equal(off.profile.nativeImpact, false);
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const content = readFileSync(join(entry.parentPath, entry.name), 'utf8');
    assert.ok(!content.includes(String(id)) && !content.includes(clip.name), entry.name);
  }
});

test('compiled card text bakes localisation placeholders and upgraded cards show upgraded text', () => {
  const srcLua = resolve(ROOT, 'src/lua').replaceAll('\\', '/');
  for (const contentDir of ['build/reborn/lua', 'build/reborn/ineffa/lua']) {
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const code = `
      package.path = ${JSON.stringify(`${resolve(ROOT, contentDir).replaceAll('\\', '/')}/?.lua;${srcLua}/?.lua`)}
      local catalog = require("content.data_cards")
      local Cards = require("domain.cards")
      local checked = 0
      for id, def in pairs(catalog.byId) do
        for _, field in ipairs({ "text", "upgradeText" }) do
          local text = def[field]
          if type(text) == "string" then
            assert(not text:find("[{}]"), id .. "." .. field .. " leaks a placeholder: " .. text)
            checked = checked + 1
          end
        end
      end
      assert(checked > 150, "expected card texts to be checked, got " .. checked)
      assert(catalog.byId.strike.text:find("6") and Cards.resolveDef(catalog, { cardId = "strike", upgraded = true }).text:find("9"),
        "upgraded Strike must describe 9 damage")
      local burnPlus = Cards.resolveDef(catalog, { cardId = "burn", upgraded = true })
      assert(burnPlus.burnDamage == 4 and burnPlus.text:find("4") and not burnPlus.text:find("2"), "Burn+ text must describe its 4 damage")
    `;
    const status = lauxlib.luaL_dostring(L, to_luastring(code));
    assert.equal(status, lua.LUA_OK, status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(L, -1)));
  }
});
