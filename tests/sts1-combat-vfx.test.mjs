import assert from 'node:assert/strict';
import test from 'node:test';
import { battleLayout } from '../scripts/ui-layout.mjs';
import { runLua } from '../scripts/test-lua.mjs';

test('battle defines 44 dormant non-interactive pooled controls behind the hand', () => {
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
  assert.equal(all.length, 44);
  assert.ok(all.every(node => node.raycastTarget === false));
  const [impacts, area, shards, numbers] = layer.children;
  assert.deepEqual(layer.children.map(node => node.name), ['vfxImpacts', 'vfxAoe', 'vfxShards', 'vfxNumbers']);
  for (const [i, slot] of impacts.children.entries()) {
    assert.equal(slot.name, 'impact' + (i + 1));
    assert.deepEqual(slot.children.map(node => node.image), [100001, 106057, 106057]);
  }
  assert.deepEqual(area.children[0].children.map(node => node.image), [100001, 106095]);
  assert.ok(shards.children.every(node => node.image === 100003));
  assert.ok(numbers.children.every(node => node.kind === 'text' && node.text.outline));
  const active = node => node.active === false ? 0 : 1 + (node.children ?? []).reduce((sum, child) => sum + active(child), 0);
  assert.equal(active(layer), 0);
});

test('pooled VFX sample the specified trajectories, timings and lifecycle', () => {
  const result = runLua('tests/lua/sts1_combat_vfx.lua');
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /STS1 combat VFX passed/);
});
