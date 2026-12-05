import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// The registry owns official built-in asset IDs (sound / UI VFX). The pinned snapshot proves they
// exist in the ugc-tool catalog; ui_theme.json binds cues to IDs; Lua never carries a literal ID.
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const registry = () => read('data/presentation/official_asset_registry.json');
const snapshot = () => read('tests/fixtures/official-asset-catalog-snapshot.json');
const theme = () => read('data/presentation/ui_theme.json');
const auditions = /^(?:unverified|owner-accepted-\d{4}-\d{2}-\d{2})$/;

function luaSources() {
  return Object.fromEntries(readdirSync('src/lua').filter(name => name.endsWith('.lua'))
    .map(name => [name.slice(0, -4), readFileSync(join('src/lua', name), 'utf8')]));
}
// Comments and strings cannot reference an ID, so only code tokens count.
function stripLua(source) {
  return source.replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, '').replace(/--[^\n]*/g, '')
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
}

export function auditRegistry({ registry, snapshot, theme, lua, layers }) {
  const errors = [];
  const filled = value => typeof value === 'string' && value.trim().length > 0;
  for (const [kind, table] of [['sound', registry.sound], ['uiVfx', registry.uiVfx]]) {
    for (const [id, entry] of Object.entries(table ?? {})) {
      const label = `${kind}.${id}`;
      if (!/^\d{4,9}$/.test(id)) errors.push(`${label}: id is not a catalog number`);
      if (!filled(entry.name) || !filled(entry.use)) errors.push(`${label}: needs semantic name and use`);
      if (entry.catalog !== 'verified') errors.push(`${label}: catalog status must be verified`);
      const pinned = snapshot[kind]?.[id];
      if (!pinned) errors.push(`${label}: not in the pinned catalog snapshot`);
      else if (pinned.name !== entry.name) errors.push(`${label}: name differs from the catalog`);
      if (kind === 'sound') {
        if (!auditions.test(entry.audition ?? '')) errors.push(`${label}: audition status invalid`);
        if (pinned && pinned.seconds !== entry.seconds) errors.push(`${label}: duration differs from the catalog`);
      } else if (entry.mount !== 'unverified' && !filled(entry.mountEvidence)) {
        errors.push(`${label}: UI VFX mount state must be unverified or carry mountEvidence`);
      }
    }
  }
  const bound = new Map();
  for (const [cue, id] of Object.entries(theme.sound ?? {})) bound.set(String(id), [...(bound.get(String(id)) ?? []), cue]);
  for (const [id, cues] of bound) {
    if (!registry.sound?.[id]) errors.push(`theme.sound ${cues.join(',')} binds ${id} which is not registered`);
    else for (const cue of cues) {
      if (!registry.sound[id].use.split(/,\s*/).includes(cue)) errors.push(`sound.${id}: use does not mention cue ${cue}`);
    }
  }
  for (const id of Object.keys(registry.sound ?? {})) if (!bound.has(id)) errors.push(`sound.${id}: registered but bound to no cue`);
  const everyId = [...Object.keys(registry.sound ?? {}), ...Object.keys(registry.uiVfx ?? {})];
  for (const [module, source] of Object.entries(lua)) {
    const code = stripLua(source);
    for (const id of everyId) if (new RegExp(`(?<![\\w.])${id}(?![\\w.])`).test(code)) errors.push(`${module}: magic asset id ${id}`);
    if (/PlayAudio2D\s*\(\s*\d/.test(code)) errors.push(`${module}: PlayAudio2D with a numeric literal`);
    if (layers[module] === 'core' && /require\s*\(?\s*["']abyss_(?:theme|official_assets?)["']/.test(source)) {
      errors.push(`${module}: core logic depends on presentation assets`);
    }
  }
  return errors;
}

const state = () => ({ registry: registry(), snapshot: snapshot(), theme: theme(), lua: luaSources(),
  layers: read('config/architecture.json').layers });

test('every official asset ID is catalog-verified, commented, bound to a cue and absent from Lua code', () => {
  assert.deepEqual(auditRegistry(state()), []);
});

test('the pinned snapshot records the exact catalog the IDs were searched in', () => {
  const pinned = snapshot(), source = registry().sources.soundCatalog;
  assert.match(pinned.catalogVersion, /^[0-9a-f]{64}$/);
  assert.equal(source.catalogVersion, pinned.catalogVersion);
  assert.match(source.tool, /ugc-asset-search/);
  assert.match(registry().sources.uiVfxCatalog.origin, /^https:\/\/oss\.xiaomol444\.xyz\/ugc-tool-data\/Public\/UIVfx\/data\.json$/);
});

test('presentation sound cue block_break uses the shield-shatter contact sound', () => {
  assert.equal(theme().sound.block_break, 40201);
  assert.match(registry().sound['40201'].name, /护盾碎裂/);
  assert.ok(registry().sound['40201'].seconds <= 1.5, 'a contact cue must not leave a long tail');
});

test('the audit rejects each class of violation instead of passing vacuously', () => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const mutants = {
    'missing comment': s => { s.registry.sound['40201'].use = ' '; },
    'unknown to catalog': s => { s.registry.sound['99999'] = { ...s.registry.sound['40201'] }; },
    'renamed entry': s => { s.registry.sound['40201'].name = 'invented'; },
    'unbound theme id': s => { s.theme.sound.invented = 99998; },
    'bad audition status': s => { s.registry.sound['40201'].audition = 'heard it'; },
    'dead entry': s => { delete s.theme.sound.block_break; },
    'magic id in Lua': s => { s.lua.abyss_feedback += '\nlocal x = 40201'; },
    'literal PlayAudio2D': s => { s.lua.abyss_ui += '\ngame.PlayAudio2D(123)'; },
    'core logic requires theme': s => { s.lua.abyss_combat += '\nlocal T = require("abyss_theme")'; },
    'unverified UI VFX without proof': s => { s.registry.uiVfx['10001124'].mount = 'verified'; },
  };
  for (const [label, mutate] of Object.entries(mutants)) {
    const s = clone({ registry: registry(), snapshot: snapshot(), theme: theme(), layers: read('config/architecture.json').layers });
    s.lua = luaSources();
    mutate(s);
    assert.ok(auditRegistry(s).length > 0, label);
  }
  assert.equal(state().layers.abyss_combat, 'core', 'the core-layer mutant targets a real core module');
});

test('commented-out or quoted IDs are not counted as magic IDs', () => {
  const s = state();
  s.lua = { abyss_feedback: '-- 40201\nlocal a = "40201" --[[ 40201 ]]\nreturn a' };
  assert.deepEqual(auditRegistry(s).filter(error => error.includes('magic')), []);
});
