import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildUI} from '../scripts/build-ui.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import {bindPageMaterials} from '../scripts/page-material-templates.mjs';
import {potionPopupTemplate} from '../scripts/potion-popup-material.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const children = node => node.children ?? node.controls ?? [];
const child = (node, name) => children(node).find(part => part.name === name);
const count = node => 1 + children(node).reduce((total, part) => total + count(part), 0);
const popups = layout => {
  const stage = child(layout, 'stage');
  return [child(child(child(stage, 'battlePanel'), 'potionHelp'), 'potionPopup'), child(stage, 'potionPanel')];
};

test('production popup content is identical for battle and run hosts and leases only while in use', t => {
  const dir = mkdtempSync(join(tmpdir(), 'potion-popup-material-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const read = name => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  const profile = {officialAssets: true, refinedReleaseMonsterArt: true, nativePageLifecycle: true};
  buildUI(dir, undefined, profile);
  const original = popups(read('game-ui.json'));
  buildUI(dir, undefined, {...profile, qualityMaterials: true});
  const shells = popups(read('game-ui.json'));
  const templates = read('game-ui-templates.json');
  const asset = templates.find(t => t.name === potionPopupTemplate);
  const indices = Object.fromEntries(templates.map((t, i) => [t.name, i+1]));
  const bound = bindPageMaterials(indices, Object.values(indices), templates).potionPopup;
  assert.equal(bound.nodes, count(asset));
  assert.equal(bound.nodes, 162);
  for (const [index, shell] of shells.entries()) {
    assert.deepEqual(shell.children, []);
    assert.deepEqual({...shell, children: asset.children}, original[index]);
  }

  const entry = join(dir, 'potion.test.lua');
  writeFileSync(entry, `package.path=${toLua(dir+'/?.lua;')}..package.path\n` +
    `assert(loadfile('tests/lua/support/potion_popup_material.lua'))(${toLua(original)},${toLua(shells)},${toLua(asset)},${toLua(bound)})\n`);
  const result = runLua(entry);
  assert.equal(result.status, 0, result.stdout+result.stderr);
  assert.match(result.stdout, /POTION_POPUP_LEASE_PASS/);
});
