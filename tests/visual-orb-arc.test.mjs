import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { battleLayout, enemyUnitTemplate } from '../scripts/ui-layout.mjs';
import { gameLayout } from '../scripts/game-ui-layout.mjs';
import { assertNativeUiCapacity, buildUI } from '../scripts/build-ui.mjs';
import { runLua } from '../scripts/test-lua.mjs';

const descendants = node => [node, ...(node.children ?? node.controls ?? []).flatMap(descendants)];

test('orbArc is dormant-by-default on hero with 10 pre-allocated slots within <= 55 control budget', () => {
  const battle = battleLayout();
  const stage = battle.controls.find(c => c.name === 'stage');
  const hero = stage.children.find(c => c.name === 'hero');
  const arc = hero.children.find(c => c.name === 'orbArc');
  assert.ok(arc, 'hero must host orbArc container');
  assert.equal(arc.visible, false, 'orbArc must be dormant by default');
  assert.equal(arc.children.length, 10, 'orbArc must pre-allocate 10 orb slots');
  for (let i = 1; i <= 10; i++) {
    const slot = arc.children[i - 1];
    assert.equal(slot.name, `orb${i}`);
    assert.equal(slot.visible, false, `orb${i} must be hidden at idle`);
    const names = slot.children.map(c => c.name);
    assert.deepEqual(names, i === 1 ? ['glow', 'ring', 'core', 'value', 'hit'] : ['ring', 'core', 'value', 'hit']);
  }
  const totalOrbControls = descendants(arc).length;
  assert.equal(totalOrbControls, 52, '1 orbArc + 10 slots (52 controls total)');
  assert.ok(totalOrbControls <= 55, `orbArc budget ${totalOrbControls} must be <= 55`);
  // Enemies must never receive orb controls.
  assert.equal(descendants(enemyUnitTemplate()).some(n => n.name === 'orbArc'), false);
  // battlePanel direct child count must remain <= 59 so official scene hosts stay <= 60.
  const game = gameLayout();
  const panel = game.controls.find(c => c.name === 'battlePanel');
  assert.ok(panel.children.length <= 59, `battlePanel children ${panel.children.length} exceeds 59`);
  assertNativeUiCapacity(battle);
  assertNativeUiCapacity(game);
});

test('officialAssets build preserves <= 60 direct children on battlePanel with orbArc present', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orb-arc-official-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  buildUI(dir, undefined, { officialAssets: true });
  const game = JSON.parse(readFileSync(join(dir, 'game-ui.json'), 'utf8'));
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json'), 'utf8'));
  for (const tree of [game, ...templates]) assertNativeUiCapacity(tree);
  const stage = game.controls.find(c => c.name === 'stage');
  const battle = stage.children.find(c => c.name === 'battlePanel');
  assert.ok(battle.children.length <= 60, `official battlePanel children ${battle.children.length} > 60`);
  const hero = battle.children.find(c => c.name === 'hero');
  assert.ok(hero.children.some(c => c.name === 'orbArc'), 'orbArc must survive officialAssets build');
});

test('visual orb arc Lua runtime suite verifies Ironclad 0-cost, STS1 geometry, Focus/Dark/Loop/Evoke, tooltips, and teardown', () => {
  const result = runLua('tests/lua/visual_orb_arc.lua');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /VISUAL_ORB_ARC_PASS 6/);
});
