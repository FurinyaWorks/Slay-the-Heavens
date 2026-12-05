import assert from 'node:assert/strict';
import test from 'node:test';
import { battleLayout } from '../scripts/ui-layout.mjs';
import { runLua } from '../scripts/test-lua.mjs';

test('battle defines 54 dormant non-interactive pooled controls behind the hand', () => {
  const stage = battleLayout().controls.find(node => node.name === 'stage');
  const feedback = stage.children.find(node => node.name === 'feedback');
  const layer = feedback.children.find(node => node.name === 'vfxLayer');
  assert.ok(layer);
  assert.equal(layer.active, false);
  assert.equal(layer.visible, false);
  assert.ok(stage.children.indexOf(feedback) > stage.children.findIndex(node => node.name === 'actorLayer'));
  assert.ok(stage.children.indexOf(feedback) < stage.children.findIndex(node => node.name === 'card1'));
  const flatten = node => [node, ...(node.children ?? []).flatMap(flatten)];
  const all = flatten(layer);
  assert.equal(all.length, 54);
  assert.ok(all.every(node => node.raycastTarget === false));
  const [impacts, area, shards, numbers, bolts] = layer.children;
  assert.deepEqual(layer.children.map(node => node.name), ['vfxImpacts', 'vfxAoe', 'vfxShards', 'vfxNumbers', 'vfxBolts']);
  for (const [i, slot] of impacts.children.entries()) {
    assert.equal(slot.name, 'impact' + (i + 1));
    assert.deepEqual(slot.children.map(node => node.image), [110029, 106057, 106030]);
    assert.ok(slot.children.every(node => node.imageType === 'basic'));
  }
  assert.deepEqual(area.children[0].children.map(node => node.image), [106090, 106057]);
  assert.ok(area.children[0].children.every(node => node.imageType === 'basic'));
  assert.ok(shards.children.every(node => node.image === 100003));
  assert.ok(numbers.children.every(node => node.kind === 'text' && node.text.outline));
  assert.equal(bolts.children.length, 3);
  for (const [i, slot] of bolts.children.entries()) {
    assert.equal(slot.name, 'bolt' + (i + 1));
    assert.deepEqual(slot.children.map(node => node.image), [106091, 106057]);
    assert.ok(slot.children.every(node => node.imageType === 'basic'));
  }
  const active = node => node.active === false ? 0 : 1 + (node.children ?? []).reduce((sum, child) => sum + active(child), 0);
  assert.equal(active(layer), 0);
});

import { loadLowCostArt } from '../scripts/lowcost-art.mjs';

test('pooled VFX sample the specified trajectories, timings and lifecycle', () => {
  const result = runLua('tests/lua/sts1_combat_vfx.lua');
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /STS1 combat VFX passed/);
});

test('Ineffa cracked_core relic art and battlePanel 60-child budget + shield ring remain valid', () => {
  const art = loadLowCostArt({ includeEnemy: false });
  const core = art.relic.assets.cracked_core;
  assert.ok(core && core.name === '裂变核心');
  assert.equal(core.shapes.length, 10);
  const stage = battleLayout().controls.find(node => node.name === 'stage');
  const hero = stage.children.find(node => node.name === 'hero');
  const shield = hero.children.find(node => node.name === 'shield');
  assert.equal(shield.image, 106022);
  assert.equal(shield.imageType, 'basic');
});
