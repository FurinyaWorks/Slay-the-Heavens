import { readdirSync, statSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import {deckBrowserBindingModule} from './deck-ui-layout.mjs';
import {cardQualityBindingModule} from './card-quality-templates.mjs';
import {pageMaterialBindingModule} from './page-material-templates.mjs';

// Only outputs consumed by the game are deployable. Test bridges also write
// Lua into build/lua; discovering every .lua there ships test fixtures.
export const generatedModules = [deckBrowserBindingModule, cardQualityBindingModule, pageMaterialBindingModule, 'abyss_chapter_battle_scene_data', 'abyss_component_binding','abyss_v25_card_assets','abyss_ui_profile','abyss_art_features','abyss_monster_actor_binding','abyss_monster_art_data', 'abyss_data', 'abyss_original_v4_data', 'abyss_map_layout', 'abyss_narrative', 'abyss_presentation', 'abyss_theme', 'abyss_menu_background_asset', 'abyss_ready_card_binding', 'abyss_ready_card_assets', 'abyss_traveler_portrait_assets'];
// Legacy LCG is superseded by the StS RNG modules. Keep its source/tests;
// check:platform-load proves no production import references this exclusion.
export const excludedProductionModules = ['abyss_random'];
// Wired page material owners referenced by abyss_ui when qualityMaterials is enabled.
export const qualityPageMaterialModules = ['abyss_material_mount',
  'abyss_map_edge_pool', 'abyss_power_tip_material', 'abyss_relic_shapes', 'abyss_reward_material', 'abyss_title_material', 'abyss_node_ui_materials',
  'abyss_node_ui_scenery', 'abyss_choice_material', 'abyss_run_menu_material', 'abyss_menu_action_material', 'abyss_exit_dialog_material'];
export const stagedPageMaterialModules = [...qualityPageMaterialModules];

const developmentSaveModules = ['abyss_run_codec', 'abyss_save_store', 'abyss_save_wire'];

export function nativeUiVariables() {
  return [
    {name:'nativeMonsterArtEnabled',type:'boolean',value:true},
    {name:'nativeBgmEnabled',type:'boolean',value:false},
    {name:'experimentalCharacters',type:'boolean',value:false},
    {name:'nativeComponentControls',type:'boolean',value:false,public:true},
  ];
}

export function candidateScriptFiles(sourceDirectory = 'src/lua', generatedDirectory = 'build/lua', generated = generatedModules,
  {releaseCandidate = false, qualityMaterials = false} = {}) {
  const excluded = [
    ...excludedProductionModules,
    ...(qualityMaterials === true ? [] : qualityPageMaterialModules),
  ];
  if (releaseCandidate) excluded.push(...developmentSaveModules);
  const files = readdirSync(sourceDirectory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.lua') && !excluded.includes(basename(entry.name, '.lua')))
    .map(entry => resolve(sourceDirectory, entry.name));
  for (const name of generated) {
    if (name === pageMaterialBindingModule && qualityMaterials !== true) continue;
    if (releaseCandidate && developmentSaveModules.includes(name))
      throw Error(`Development save module cannot be generated for release: ${name}`);
    if (files.some(file => basename(file, '.lua') === name)) throw Error(`Duplicate game module: ${name}`);
    const file = resolve(generatedDirectory, `${name}.lua`);
    if (!statSync(file).isFile()) throw Error(`Missing generated game module: ${name}`);
    files.push(file);
  }
  const names = new Set();
  return files.sort().map(file => {
    const name = basename(file, '.lua');
    if (names.has(name)) throw Error(`Duplicate game module: ${name}`);
    names.add(name);
    return { name, sourceFile: file,
      ...(name === 'abyss_ui' ? { variables: nativeUiVariables() } : {}) };
  });
}
