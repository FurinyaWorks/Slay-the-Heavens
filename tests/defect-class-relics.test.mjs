import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLuaData } from '../scripts/build-lua-data.mjs';
import { runLua } from '../scripts/test-lua.mjs';

const DEFECT_SEVEN = [
  { id: 'symbiotic_virus', sourceId: 'Symbiotic Virus', name: '共生病毒', rarity: 'uncommon' },
  { id: 'gold_plated_cables', sourceId: 'Cables', name: '镀金线缆', rarity: 'uncommon' },
  { id: 'emotion_chip', sourceId: 'Emotion Chip', name: '情感芯片', rarity: 'rare' },
  { id: 'runic_capacitor', sourceId: 'Runic Capacitor', name: '符文电容器', rarity: 'shop' },
  { id: 'inserter', sourceId: 'Inserter', name: '机械臂', rarity: 'boss' },
  { id: 'frozen_core', sourceId: 'FrozenCore', name: '冻结核心', rarity: 'boss' },
  { id: 'nuclear_battery', sourceId: 'Nuclear Battery', name: '核能电池', rarity: 'boss' },
];

test('all 7 missing authentic STS1 Defect class relics exist in data/relics.json with exact source identities and rarities', () => {
  const relics = JSON.parse(readFileSync('data/relics.json', 'utf8')).relics;
  const byId = new Map(relics.map(r => [r.id, r]));
  for (const spec of DEFECT_SEVEN) {
    const entry = byId.get(spec.id);
    assert.ok(entry, `missing relic ${spec.id}`);
    assert.equal(entry.sourceId, spec.sourceId);
    assert.equal(entry.name, spec.name);
    assert.equal(entry.rarity, spec.rarity);
    assert.equal(entry.trigger, 'hooks');
    assert.deepEqual(entry.effects, []);
    assert.ok(typeof entry.description === 'string' && entry.description.length > 0);
  }
});

test('all 7 Defect class relics pass full Lua combat, lifecycle, synergy, cap and pool-isolation suite', () => {
  buildLuaData();
  const result = runLua('tests/lua/defect_class_relics.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /DEFECT_CLASS_RELICS_PASS 11/);
});
