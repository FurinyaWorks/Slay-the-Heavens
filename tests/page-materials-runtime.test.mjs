import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkArchitecture} from '../scripts/check-architecture.mjs';
import {buildUI} from '../scripts/build-ui.mjs';
import {luaString, toLua} from '../scripts/build-lua-data.mjs';
import {bindPageMaterials} from '../scripts/page-material-templates.mjs';
import {bindCardQuality} from '../scripts/card-quality-templates.mjs';
import {candidateScriptFiles, stagedPageMaterialModules} from '../scripts/native-candidate-scripts.mjs';
import {runLua} from '../scripts/test-lua.mjs';

const cases = {
  title: 'title publication, page switching and engine teardown dispatch',
  delayedParent: 'complete delayed material waits without repeated descendant reads and validates again on attachment',
  scenery: 'room scenery retires the departing page before mounting the next',
  cards: 'node cards reuse, replace and recycle the correct native roots',
  nodeTeardown: 'node teardown isolates failed live roots while regular page retirement stays strict',
  power: 'power tips trim the displayed prefix and recover an attached allocation failure',
  rewards: 'reward states and relic shapes mount, recycle and retire together',
  disabled: 'disabled binding preserves authored art without allocating native controls',
};

for (const [caseName, description] of Object.entries(cases)) {
  test(description, () => {
    const result = runLua('tests/lua/page_materials_runtime.lua', {caseName});
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
}

test('the default native package keeps opt-in page material owners staged', () => {
  const staged = new Set(stagedPageMaterialModules);
  const {edges, nodes} = checkArchitecture();
  for (const name of staged) assert.ok(nodes.includes(name), name);
  assert.deepEqual(edges.filter(({from, to}) => staged.has(to) && !staged.has(from))
    .map(({from,to}) => [from,to]).sort(), [
    ['abyss_card_quality_factory', 'abyss_node_ui_materials'],
    ['abyss_deck_grid', 'abyss_title_material'],
    ['abyss_potion_popup_material', 'abyss_material_mount'],
    ['abyss_ui', 'abyss_choice_material'],
    ['abyss_ui', 'abyss_exit_dialog_material'],
    ['abyss_ui', 'abyss_map_edge_pool'],
    ['abyss_ui', 'abyss_menu_action_material'],
    ['abyss_ui', 'abyss_node_ui_scenery'], ['abyss_ui', 'abyss_power_tip_material'], ['abyss_ui', 'abyss_relic_shapes'],
    ['abyss_ui', 'abyss_reward_material'], ['abyss_ui', 'abyss_run_menu_material'],
    ['abyss_ui', 'abyss_title_material'],
    ['abyss_ui', 'abyss_title_material'],
  ]);
  assert.deepEqual(candidateScriptFiles('src/lua', 'build/lua', []).filter(({name}) => staged.has(name)), []);
});

test('opt-in caller ports mount and retire the generated node, shop, camp, relic and title assets', t => {
  const dir = mkdtempSync(join(tmpdir(), 'page-material-callers-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  buildUI(dir, undefined, {officialAssets: true, nativePageLifecycle: true, refinedReleaseMonsterArt: true, qualityMaterials: true});
  const templates = JSON.parse(readFileSync(join(dir, 'game-ui-templates.json'), 'utf8'));
  const indices = Object.fromEntries(templates.map(({name}, i) => [name, i + 1]));
  const occupied = Object.values(indices);
  const launcher = join(dir, 'callers.lua');
  writeFileSync(launcher, [
    `package.path=${luaString(dir.replaceAll('\\', '/') + '/?.lua;')}..package.path`,
    `local materials=${toLua(bindPageMaterials(indices, occupied, templates))}`,
    `local cards=${toLua(bindCardQuality(indices, occupied, templates))}`,
    "assert(loadfile('tests/lua/support/page_material_callers.lua'))(materials,cards)",
  ].join('\n'));
  const result = runLua(launcher, {timeout: 30000});
  assert.equal(result.status, 0, result.stderr || result.stdout);
});
