import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildUI} from '../scripts/build-ui.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import {bindPageMaterials, pageMaterialBindingSource} from '../scripts/page-material-templates.mjs';
import {runLua} from '../scripts/test-lua.mjs';

test('native UI mounts title, reward and power tip templates and retires them on departure', t => {
  const directory = mkdtempSync(join(tmpdir(), 'abyss-battle-materials-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  buildUI(directory, undefined, {
    officialAssets: true, nativePageLifecycle: true, refinedReleaseMonsterArt: true, qualityMaterials: true,
  });
  const templates = JSON.parse(readFileSync(join(directory, 'game-ui-templates.json'), 'utf8'));
  const indices = Object.fromEntries(templates.map(({name}, index) => [name, index + 1]));
  const binding = bindPageMaterials(indices, Object.values(indices), templates);
  writeFileSync(join(directory, 'abyss_page_material_binding.lua'), pageMaterialBindingSource(binding));
  // This slice uses authored card faces while card-quality callers remain staged.
  const layout = JSON.parse(readFileSync(join(directory, 'game-ui.json'), 'utf8'));
  const child = (parent, name) => (parent.children ?? parent.controls).find(part => part.name === name);
  const stage = child(layout, 'stage');
  const battle = child(stage, 'battlePanel');
  const restore = (face, role, suffix) => {
    child(face, role).children = templates.find(part => part.name === 'AbyssCardQualityhistory' + suffix).children;
  };
  for (let i = 1; i <= 10; i++) {
    const face = child(battle, 'card' + i);
    restore(face, 'stsReferenceBack', 'Back');
    restore(face, 'stsReferenceChrome', 'Chrome');
    restore(face, 'nativePlayableRim', 'Rim');
  }
  const focus = child(child(child(stage, 'deckPanel'), 'cardFocus'), 'face');
  restore(focus, 'stsReferenceBack', 'Back');
  restore(focus, 'stsReferenceChrome', 'Chrome');
  writeFileSync(join(directory, 'abyss_ui_layout.lua'), 'return ' + toLua(layout.controls));
  const fixture = `package.path = ${JSON.stringify(directory.replaceAll('\\', '/') + '/?.lua;')} .. package.path
dofile('tests/lua/support/battle_material_callers.lua')`;
  const script = join(directory, 'battle_material_callers.lua');
  writeFileSync(script, fixture);
  const result = runLua(script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
