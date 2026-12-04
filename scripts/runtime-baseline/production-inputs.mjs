import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const productionPhases = ['begin', 'cold-start', 'selection-open', 'neow-open', 'start-map', 'first-fight', 'ten-card-hand', 'consecutive-play',
  'deck-cold-open', 'deck-close', 'deck-warm-open', 'pause-resume', 'exit', 'reenter'];
export const act2ProductionPhases = ['act2-begin', 'act2-terminal-setup', 'act2-transition', 'act2-three-enemies',
  'act2-full-hand', 'act2-overlapping-effects', 'act2-enemy-turn', 'act2-exit'];
// Visible Act II rows in the approved V3 chapter scene. Changes to the
// formal scenery update this workload contract with the reviewed layout.
export const formalAct2SceneSlots = 249;

// Build with each worktree's own production generators and source files.
export async function prepareProductionInputs(directory) {
  const modules = [
    'build-lua-data', 'build-ui', 'build-native-audio-game', 'official-portraits',
    'monster-art', 'refined-release-monsters', 'deck-ui-layout',
    'card-quality-templates', 'page-material-templates', 'art/ready-card-runtime',
  ];
  const [
    {buildLuaData, toLua}, {buildUI}, {nativeAudioBuildArgs}, {bindPortraitTemplates},
    {bindMonsterActorTemplates, monsterActorTiers},
    {prepareRefinedReleaseMonsterArt, refinedReleaseMonsterRegistry},
    {deckBrowserBindingSource, deckBrowserParts, deckBrowserTemplateName},
    {bindCardQuality, bindBrowserQuality, browserQualityManifest, cardQualityBindingSource},
    {bindPageMaterials, pageMaterialBindingSource},
    {bindReadyArtTemplates},
  ] = await Promise.all(modules.map(name => import(pathToFileURL(resolve('scripts', name + '.mjs')))));
  const {options} = nativeAudioBuildArgs(['offline.gil', '--work-key=offline-performance']);
  assert(options.officialAssets && options.refinedReleaseMonsterArt && options.nativePageLifecycle,
    'Production performance requires the refined native audio build preset');
  buildLuaData('data', join(directory, 'abyss_data.lua'));
  buildUI(directory, undefined, {...options, experimentalCharacters: false});

  // The generator leaves template IDs unbound until import. Use the same binding
  // writers with local IDs, backed by the actual generated template definitions.
  const templates = JSON.parse(readFileSync(join(directory, 'game-ui-templates.json'), 'utf8'));
  const names = templates.map(({name}) => name);
  const indices = new Map(names.map((name, i) => [name, i + 1]));
  const binding = name => ({templateIndex: assertIndex(name)});
  function assertIndex(name) {
    const index = indices.get(name);
    assert(index, 'Generated template missing: ' + name);
    return index;
  }
  const registry = JSON.parse(readFileSync(refinedReleaseMonsterRegistry, 'utf8'));
  const {templateByDefinition} = monsterActorTiers(prepareRefinedReleaseMonsterArt(registry));
  bindMonsterActorTemplates(directory, {
    actor: binding('AbyssMonsterActor'), group: binding('AbyssReadyCardGroup'), power: binding('AbyssMonsterPower'),
    templateIndexByDefinition: Object.fromEntries(Object.entries(templateByDefinition)
      .map(([definition, name]) => [definition, assertIndex(name)])),
  });
  const image = binding('AbyssReadyCardImage');
  const group = binding('AbyssReadyCardGroup');
  const half = binding('AbyssSelectionHalfTriangle');
  bindPortraitTemplates(directory, {image, container: group, half},
    {...options.artFeatures, cards: false, officialAssets: true});
  if (options.artFeatures.cards) bindReadyArtTemplates(directory, {image, group, half}, {requireHalf: true});
  if (options.qualityMaterials) {
    const byName = Object.fromEntries(indices);
    const occupied = [...indices.values()];
    const browser = JSON.parse(readFileSync(join(directory, browserQualityManifest), 'utf8'));
    writeFileSync(join(directory, 'abyss_page_material_binding.lua'),
      pageMaterialBindingSource(bindPageMaterials(byName, occupied, templates)));
    writeFileSync(join(directory, 'abyss_card_quality_binding.lua'), cardQualityBindingSource(
      bindCardQuality(byName, occupied, templates), bindBrowserQuality(browser, byName, occupied, templates)));
  }
  writeFileSync(join(directory, 'abyss_deck_browser_binding.lua'), deckBrowserBindingSource(
    assertIndex(deckBrowserTemplateName), deckBrowserParts.map(part => ({...part, templateIndex: assertIndex(part.name)}))));
  writeFileSync(join(directory, 'performance_templates.lua'), 'return ' + toLua(names) + '\n');
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 3, 'provide an existing output directory');
  const options = await prepareProductionInputs(resolve(process.argv[2]));
  console.log(JSON.stringify(options));
}
