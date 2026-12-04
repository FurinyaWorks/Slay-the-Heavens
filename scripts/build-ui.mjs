import {prepareRefinedReleaseMonsterArt,refinedReleaseMonsterRegistry} from './refined-release-monsters.mjs';
import {validateOfficialAssets,candidateAssetsArgs,officialAssetFlagsFor} from './official-assets-profile.mjs';
import {applyOfficialAssets,officialAssetsTheme} from './official-assets-layout.mjs';
import {prepareNodeCardMaterials,prepareNodeRoomScenery} from './node-ui-layout.mjs';
import {pageMaterialBindingModule,prepareChapterMaterials,prepareMapEdges,prepareTitleMaterials,prepareRewardMaterials,prepareRelicShapes,pageMaterialBindingSource} from './page-material-templates.mjs';
import {preparePotionPopupMaterial} from './potion-popup-material.mjs';
import {cardQualityBindingModule,prepareCardQuality,cardQualityBindingSource,browserQualityManifest,validateQualityMaterials} from './card-quality-templates.mjs';
import {prepareOverlayPager,qualityBrowserTemplates} from './deck-ui-layout.mjs';
import {chapterBattleScenes} from './v220-chapter-battle-scenes.mjs';
import {assertOfficialRunContracts} from './official-run-layout.mjs';
import {resolveArtFeatures,artFeatureArgs,writeArtFeatures,artFeatureModule} from './art-features.mjs';
import {portraitRuntimeInputs,portraitSources,attachOfficialPortraits,attachLowpolyScenes,writePortraitModule} from './official-portraits.mjs';
import {selectionHalfImage} from './lumine-selection-background.mjs';
import {attachReadyCardHosts,readyArtTemplates,writeReadyCardAssets,prepareReadyCardAssets,readyArtGroupTemplate,readyArtImageTemplate,writeReadyArtBinding,readyArtSourceInputs} from './art/ready-card-runtime.mjs';
import { backgroundInputs, backgroundSources, backgroundModule, attachOfficialBackground, writeBackgroundModule } from './official-background.mjs';
import {prepareMonsterArt,attachMonsterArt,monsterActorTemplate,monsterActorTiers,writeMonsterActorBinding,monsterArtPayloadSource} from './monster-art.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { toLua } from './build-lua-data.mjs';
import { battleLayout, enemyPowerTemplate } from './ui-layout.mjs';
import { attachEntranceLayers, trimReleaseSelection } from './ui-entrance-layout.mjs';
import { gameLayout } from './game-ui-layout.mjs';
import { withViewport, anchorBattlePeriphery } from './viewport-layout.mjs';
import { buildUiTheme } from './build-ui-theme.mjs';
import { buildMapUI } from './map-ui-layout.mjs';
import { deckCardTemplate, battlePileCardTemplate, plainBrowserCardTemplate, deckBrowserBindingModule, deckBrowserBindingSource, deckBrowserParts, splitDeckBrowserCard, removeLegacyDeckSort } from './deck-ui-layout.mjs';
import { contentFiles } from './validate-data.mjs';
import { loadReleaseNotes, releaseInputPaths, releaseBuildArgs } from './release-notes.mjs';
import { nativeCardArtArgs, prepareNativeCardArt, attachNativeCardArt, bindNativeArtPresentation, nativeArtReceipt } from './card-art-samples.mjs';
import {loadPerformancePack} from './art/performance-pack.mjs';
import {writeLightweightProfile} from './lightweight-2d-profile.mjs';
import {compactBoundedCardFaces} from './lightweight-card-layout.mjs';
import {resolveUiProfileOptions,uiProfileArgs,uiProfileModule,uiProfileSource} from './ui-profile.mjs';
import {validateV25Chrome,v25ChromeArgs} from './v25-profile.mjs';
import {applyV25BattleChrome} from './v25-battle-chrome.mjs';
import {applyV25TurnNoticeLayout} from './v25-turn-notice-layout.mjs';
import {prepareV25UiMasks,attachV25UiMasks} from './v25-ui-mask-assets.mjs';
import {v25Theme,applyV25BattleLayout,rebuildV25CardFaces} from './v25-layout.mjs';
import {applyV25BattleScene} from './v25-battle-scene.mjs';
import {applyV25PortraitProfile} from './v25-portrait-profile.mjs';
import {applyV25CharacterLayout} from './v25-character-layout.mjs';
import {applyV25MapLayout} from './v25-map-layout.mjs';
import {isNativeRectMask} from './art/native-image-mask.mjs';
import {applyV25MenuLayout} from './v25-menu-layout.mjs';
import {applyV25ResultLayout} from './v25-result-layout.mjs';
import {applyV25NodeLayout,applyV25RewardLayout} from './v25-node-layout.mjs';
import {prepareV25CardTemplates} from './v25-card-templates.mjs';
import {writeV25CardBinding,v25CardModule} from './v25-card-binding.mjs';
import {eventArtRegistry,loadEventArt} from './lowcost-art.mjs';

export function assertNativeUiCapacity(layout) {
  const checkFonts = (control, path) => {
    if(control.opacity!==undefined&&control.kind!=='image')throw Error(`${path}: opacity requires an image control`);
    if(control.image!==undefined&&(!Number.isSafeInteger(control.image)||control.image<0))throw Error(`${path}: image requires a resolved numeric resource ID`);
    for(const [key,value] of [['colour',control.colour],['text.colour',control.text?.colour],['text.background',control.text?.background],['text.outlineColour',control.text?.outlineColour]]){
      if(value!==undefined&&!/^#[0-9a-fA-F]{6}$/.test(value))throw Error(`${path}: ${key} requires six RGB digits (#rrggbb); use its separate opacity field`);
    }
    for (const key of ['fontSize', 'minFontSize']) {
      const value = control.text?.[key];
      if (value !== undefined && (!Number.isInteger(value) || value < 14)) {
        throw new Error(`${path}: text.${key} must be an integer at least 14, got ${value}`);
      }
    }
  };
  const visit = (controls, path) => {
    if (controls.length > 60) throw new Error(`${path}: ${controls.length} direct children exceeds the platform limit of 60`);
    for (const control of controls) {
      const childPath = `${path}/${control.name}`;
      checkFonts(control, childPath);
      if (control.children?.length && control.kind !== 'container' && control.kind !== 'presetButton' && !isNativeRectMask(control)) {
        throw new Error(`${childPath}: only a container, presetButton or transparent rectangular image mask may hold child controls`);
      }
      visit(control.children ?? [], childPath);
    }
  };
  checkFonts(layout, layout.name ?? 'native UI');
  visit(layout.controls ?? layout.children ?? [], layout.name ?? 'native UI');
}

function rejectInputOutputAliases(outputDirectory, extraInputs = []) {
  // Discover optional source identities without reading/decoding disabled drawings.
  const optionalInputs=[],visited=new Set();
  function optionalSources(directory){
    if(!existsSync(directory)||lstatSync(directory).isSymbolicLink())return;
    const identity=realpathSync.native(directory);if(visited.has(identity))return;visited.add(identity);
    for(const entry of readdirSync(directory,{withFileTypes:true})){
      const path=join(directory,entry.name);
      if(entry.isDirectory())optionalSources(path);
      else if(entry.isFile()||entry.isSymbolicLink()){
        if(!existsSync(path))continue;
        if(!statSync(path).isDirectory())optionalInputs.push(path);
      }
    }
  }
  optionalSources('art');
  const inputs = [...extraInputs,...optionalInputs, ...contentFiles.map(file => resolve('data', `${file}.json`)),
    resolve('data/presentation/ui_theme.json'), ...(existsSync('data/presentation/native-monster-art.json')?[resolve('data/presentation/native-monster-art.json')]:[]), resolve('data/presentation/traveler.zh-CN.json'),
    resolve('data/presentation/narrative.zh-CN.json'),
    resolve('data/presentation/constellation-geometry.json'),
    fileURLToPath(new URL('../data/presentation/constellation-geometry.json', import.meta.url)),
    // Imported battle/native layout modules read this theme relative to their source.
    fileURLToPath(new URL('../data/presentation/ui_theme.json', import.meta.url)),
    fileURLToPath(new URL('./ui-profile.mjs', import.meta.url)),
    fileURLToPath(new URL('./official-assets-profile.mjs', import.meta.url)),
    fileURLToPath(new URL('./official-assets-layout.mjs', import.meta.url)),
    fileURLToPath(new URL('./v220-chapter-battle-scenes.mjs', import.meta.url)),
    fileURLToPath(new URL('./v220-battle-scene-geometry.mjs', import.meta.url)),
    fileURLToPath(new URL('./art/lightweight-2d-assets.mjs', import.meta.url)), ...releaseInputPaths()];
  const identities = inputs.map(input => ({ input, realPath: realpathSync.native(input),
    stat: statSync(input, { bigint: true }) }));
  const outputs = ['abyss_theme.lua', 'abyss_chapter_battle_scene_data.lua', 'map-ui.json', 'abyss_map_layout.lua', 'abyss_map_controls.lua',
    'abyss_narrative.lua', 'abyss_presentation.lua', 'battle-ui.json', 'game-ui.json', 'abyss_ui_layout.lua',
    'game-ui-templates.json', 'abyss_ui_templates.lua', `${deckBrowserBindingModule}.lua`, 'native-card-art-receipt.json', 'lightweight-2d.json', 'v25-theme.json', 'official-assets-theme.json', `${uiProfileModule}.lua`, `${backgroundModule}.lua`,
    'abyss_ready_card_binding.lua','abyss_ready_card_assets.lua','abyss_traveler_portrait_assets.lua',`${artFeatureModule}.lua`,'abyss_monster_art_data.lua','abyss_monster_actor_binding.lua','abyss_component_binding.lua','art-performance.json','art-render-v2.json'];
  outputs.push(`${v25CardModule}.lua`, `${pageMaterialBindingModule}.lua`,
    `${cardQualityBindingModule}.lua`, browserQualityManifest);
  for (const file of outputs) {
    const output = join(outputDirectory, file);
    let outputStat, outputRealPath;
    try {
      // Match the actual IO identity, as in the standalone Lua exporters.
      outputStat = statSync(output, { bigint: true });
      outputRealPath = realpathSync.native(output);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    for (const { input, realPath, stat } of identities) {
      if (outputRealPath === realPath || (outputStat.dev === stat.dev && outputStat.ino === stat.ino)) {
        throw new Error(`Output must not overwrite an input file: ${input}`);
      }
    }
  }
}

export function buildUI(outputDirectory = 'build/lua', python = process.env.ABYSS_PYTHON || 'python', options = {}) {
  // Preflight the entire batch before any generated file can be changed.
  const qualityMaterials=validateQualityMaterials(options);
  const officialAssets=validateOfficialAssets(options);
  const eventArt=officialAssets?loadEventArt(eventArtRegistry,
    JSON.parse(readFileSync('data/release/launch-content.json','utf8')).events.map(event=>event.id)):null;
  if(eventArt?.unavailable.length)
    throw Error('Invalid production event artwork: '+eventArt.unavailable.join(', '));
  if(officialAssets)options={...options,artFeatures:{...officialAssetFlagsFor({refinedReleaseMonsterArt:options.refinedReleaseMonsterArt===true,cards:options.artFeatures?.cards===true})}};
  const v25BattleChrome=validateV25Chrome(options);
  if(v25BattleChrome&&options.performanceArt)throw Error('V25 reference mode cannot use compact art sampling');
  const v25Cards=options.v25CardAssets?prepareV25CardTemplates(options.v25CardAssets,{root:process.cwd()}):null;
  const v25Masks=options.v25UiMasks?prepareV25UiMasks(options.v25UiMasks):null;
  const {nativePageLifecycle, ineffaCharacter}=resolveUiProfileOptions(options);
  if(options.legacyCardFrames===true&&options.lightweight2d!==true)throw Error('Legacy card comparison requires the bounded 2D experiment');
  const flags = resolveArtFeatures(options);
  const portraitFlags = officialAssets ? {...flags, cards: false} : flags;
  if(v25BattleChrome&&flags.selectionAvatar!==flags.battlePortrait)throw Error('V25 portraits require paired selection and battle source assets');
  const art = prepareNativeCardArt(options.nativeCardArt?.count===0?undefined:options.nativeCardArt);
  const readyArt = flags.cards && !art;
  const compact=options.performanceArt===true&&Object.values(flags).some(Boolean);
  const officialDefectCardProvenance = Object.freeze({
    sourceRepo: 'FurinyaWorks/Slay-the-Heavens',
    sourceCommit: 'wave2-ineffa-icons-v1',
  });
  const includeDefectCards = officialAssets && ineffaCharacter;
  const readyAssets = readyArt ? prepareReadyCardAssets({compact,officialAssets,includeDefect:includeDefectCards,defectProvenance:officialDefectCardProvenance}) : {};
  const performance=compact?loadPerformancePack():null;
  if(flags.menuBackground)backgroundSources();
  portraitSources(process.cwd(),portraitFlags);
  rejectInputOutputAliases(outputDirectory, [...(v25Cards?.inputs.map(row=>row.path)??[]),...(v25Masks?.inputs.map(row=>row.path)??[]),...(flags.menuBackground?backgroundInputs:[]),...portraitRuntimeInputs({...portraitFlags,ineffaCharacter}), ...(readyArt?readyArtSourceInputs(process.cwd(),{officialAssets,includeDefect:includeDefectCards}):[]), ...(art?.inputPaths??[]),...(eventArt?[eventArtRegistry]:[])].map(path=>resolve(path)));
  // The optional-art identity scan above also protects grass sources before decoding.
  const refined=options.refinedReleaseMonsterArt===true;
  const refinedSource=refined?prepareRefinedReleaseMonsterArt(JSON.parse(readFileSync(refinedReleaseMonsterRegistry,'utf8'))):null;
  if(refinedSource)refinedSource.hostOrigin=[0,0];
  const tiers=refined?monsterActorTiers(refinedSource):null;
  const monsterArt=tiers?tiers.artData:flags.monsters?prepareMonsterArt(options.monsterArt):null;
  if(flags.monsters&&!monsterArt)throw Error('Enabled monster artwork requires its registry');
  const releaseNotes = loadReleaseNotes({ releaseCandidate: options.releaseCandidate, workKey: options.workKey,
    sourceIdentity: options.sourceIdentity });
  const sourceTheme = JSON.parse(readFileSync('data/presentation/ui_theme.json', 'utf8').replace(/^\uFEFF/, ''));
  const theme=officialAssets?officialAssetsTheme(sourceTheme,{includeEnemyLowCostArt:!refined}):v25BattleChrome?v25Theme(sourceTheme):sourceTheme;
  if(qualityMaterials)theme.qualityMaterials=true;
  if(eventArt)theme.lowCostArt.event=eventArt;
  const battle = battleLayout(), layout = withViewport(gameLayout(undefined, options), theme);
  const templates = [deckCardTemplate()];
  if(officialAssets&&flags.selectionAvatar)templates.push(selectionHalfImage());
  if(v25Cards)templates.push(...v25Cards.templates);
  if(v25Masks)templates.push(...v25Masks.templates);
  if(v25BattleChrome){
    applyV25BattleLayout(battle,theme);applyV25BattleLayout(layout,theme);
    rebuildV25CardFaces(layout,theme);
    for(const template of templates)rebuildV25CardFaces(template,theme);
  }
  if(flags.menuBackground)attachOfficialBackground(layout, templates);
  attachOfficialPortraits(layout,flags);attachLowpolyScenes(layout,flags);
  const genericTemplates=readyArtTemplates();
  templates.push(...(flags.cards||flags.menuBackground||flags.selectionAvatar||flags.battlePortrait?genericTemplates:genericTemplates.filter(t=>t.name===readyArtGroupTemplate)),
    ...(tiers?tiers.templates:[monsterActorTemplate(monsterArt)]),enemyPowerTemplate());
  if((v25Cards||v25Masks)&&!templates.some(t=>t.name===readyArtImageTemplate))templates.push(genericTemplates.find(t=>t.name===readyArtImageTemplate));
  if(readyArt){
    const hostOptions=officialAssets?{size:[120,82]}:undefined;
    attachReadyCardHosts(battle,hostOptions);attachReadyCardHosts(layout,hostOptions);attachReadyCardHosts(templates[0],hostOptions);
  }
  if (art) { attachNativeCardArt(battle,art,{battleOnly:true}); attachNativeCardArt(layout,art); }
  attachMonsterArt(battle,monsterArt);attachMonsterArt(layout,monsterArt);
  if(v25BattleChrome){
    applyV25BattleChrome(battle,theme);applyV25BattleChrome(layout,theme);
    applyV25TurnNoticeLayout(battle,theme);applyV25TurnNoticeLayout(layout,theme);
    applyV25BattleScene(battle,theme);applyV25BattleScene(layout,theme);
    applyV25PortraitProfile(layout,theme);
    applyV25CharacterLayout(layout,theme);
    attachV25UiMasks(layout,v25Masks);
    applyV25MapLayout(layout,theme);
    applyV25NodeLayout(layout,theme);
    applyV25RewardLayout(battle,theme);
    applyV25ResultLayout(layout,theme);
    applyV25MenuLayout(layout,theme);
  }
  if(options.lightweight2d===true&&!options.legacyCardFrames){
    compactBoundedCardFaces(battle);compactBoundedCardFaces(layout,templates);
  }
  const chapterScenes = refined ? chapterBattleScenes(theme) : undefined;
  if(officialAssets){
    applyOfficialAssets([battle,layout,...templates],theme,{chapterScenes,includeEnemyLowCostArt:!refined,ineffaCharacter});
    templates.push(battlePileCardTemplate(layout,templates[0]));
  }else if(!v25BattleChrome){
    applyV25RewardLayout(battle,theme);
    applyV25RewardLayout(layout,theme);
  }
  if (!officialAssets) templates.push(plainBrowserCardTemplate(templates[0]));
  const child = (node, name) => (node.controls ?? node.children ?? []).find(control => control.name === name);
  const stage = child(layout, 'stage') ?? layout;
  const nodePanel = child(stage, 'nodePanel');
  const releaseSelection = officialAssets && options.experimentalCharacters === false;
  const selectionLanes = releaseSelection ? (qualityMaterials && !ineffaCharacter ? 1 : 2) : 8;
  attachEntranceLayers(stage, theme, selectionLanes);
  const picker = child(nodePanel, 'pickerView');
  const forgeCard = structuredClone(child(child(picker, 'forgeGrid'), 'card1'));
  Object.assign(forgeCard, { name: 'AbyssForgeCard', position: [0, 0], visible: true });
  forgeCard.children = forgeCard.children.filter(control => control.name !== 'matchBack');
  templates.push(forgeCard);
  if (officialAssets) assertOfficialRunContracts([battle, layout, ...templates]);
  anchorBattlePeriphery(stage, theme.canvas.base[0], officialAssets);
  const browserParts=officialAssets&&nativePageLifecycle?deckBrowserParts:[];
  const browser=templates.find(t=>t.name==='AbyssBattlePileCard');
  let browserVariants;
  if(qualityMaterials){
    if(options.experimentalCharacters===false)trimReleaseSelection(stage,ineffaCharacter);
    removeLegacyDeckSort(layout);
    templates.push(...prepareCardQuality(layout,theme));
    prepareNodeCardMaterials(layout,templates);
    prepareNodeRoomScenery(layout,templates);
    prepareMapEdges(layout,templates);
    prepareTitleMaterials(layout,templates);
    prepareRewardMaterials(layout,templates);
    prepareRelicShapes(layout,templates);
    prepareChapterMaterials(layout,templates);
    if(options.experimentalCharacters===false)prepareOverlayPager(stage,templates);
    preparePotionPopupMaterial(layout,templates);
    browserVariants=qualityBrowserTemplates(browser,theme);
    templates.push(...browserVariants.templates);
  }
  if(browserParts.length)templates.push(...splitDeckBrowserCard(browser));
  for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);
  const rendered = spawnSync(python, ['tools/render_traveler_cards.py', 'data/cards.json', 'data/presentation/traveler.zh-CN.json'],
    { encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024, env: { ...process.env, PYTHONUTF8: '1' } });
  if (rendered.status !== 0) throw new Error(rendered.stderr || rendered.error?.message || 'Presentation renderer failed');
  const source = JSON.parse(rendered.stdout);
  const cards = Object.fromEntries(source.cards.map(card => [card.id, card]));
  if (art) bindNativeArtPresentation(cards,art);

  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(join(outputDirectory,'abyss_component_binding.lua'),'-- Original-component comparison is opt-in.\nreturn {schemaVersion=1,enabled=false}\n');
  writeV25CardBinding(outputDirectory);
  writeFileSync(join(outputDirectory,pageMaterialBindingModule+'.lua'),pageMaterialBindingSource());
  writeFileSync(join(outputDirectory,cardQualityBindingModule+'.lua'),cardQualityBindingSource());
  const browserManifest=join(outputDirectory,browserQualityManifest);
  if(browserVariants)writeFileSync(browserManifest,JSON.stringify(browserVariants.partsByTier));
  else rmSync(browserManifest,{force:true});
  const {scene: _chapterSceneLayout, ...chapterSceneData} = chapterScenes ?? {};
  if(qualityMaterials){
    const [,gallery,collector]=chapterSceneData.rows;
    chapterSceneData.collectorChanges=collector.flatMap((row,i)=>JSON.stringify(row)===JSON.stringify(gallery[i])?[]:[[i+1,row]]);
    chapterSceneData.rows.pop();
  }
  writeFileSync(join(outputDirectory,'abyss_chapter_battle_scene_data.lua'),
    'return '+toLua(chapterSceneData)+'\n');
  writeFileSync(join(outputDirectory, deckBrowserBindingModule+'.lua'), deckBrowserBindingSource(0,browserParts));
  writeFileSync(join(outputDirectory,uiProfileModule+'.lua'),uiProfileSource({nativePageLifecycle,ineffaCharacter}));
  if(options.lightweight2d===true)writeLightweightProfile(outputDirectory);
  else rmSync(join(outputDirectory,'lightweight-2d.json'),{force:true});
  if(performance)writeFileSync(join(outputDirectory,'art-performance.json'),JSON.stringify(performance));
  else rmSync(join(outputDirectory,'art-performance.json'),{force:true});
  writeFileSync(join(outputDirectory,'art-render-v2.json'),JSON.stringify({profile:'native-v2',hiddenBuild:true,cache:true,revealGroupsPerFrame:4}));
  writeArtFeatures(outputDirectory,flags);writeMonsterActorBinding(outputDirectory);
  writeBackgroundModule(outputDirectory,{enabled:flags.menuBackground});writePortraitModule(outputDirectory,{...portraitFlags,v25BattleChrome,officialAssets,ineffaCharacter});
  writeReadyArtBinding(outputDirectory,officialAssets&&readyArt?{halfImageTemplateIndex:0}:undefined);writeReadyCardAssets(outputDirectory,{prepared:readyAssets,officialAssets,includeDefect:includeDefectCards,defectProvenance:officialDefectCardProvenance});
  const variantTheme=join(outputDirectory,'v25-theme.json');
  if(v25BattleChrome)writeFileSync(variantTheme,JSON.stringify(theme));
  else rmSync(variantTheme,{force:true});
  const officialTheme=join(outputDirectory,'official-assets-theme.json');
  if(officialAssets)writeFileSync(officialTheme,JSON.stringify(theme));
  else rmSync(officialTheme,{force:true});
  buildUiTheme(officialAssets?officialTheme:v25BattleChrome?variantTheme:undefined, undefined, join(outputDirectory, 'abyss_theme.lua'));
  buildMapUI(outputDirectory);
  writeFileSync(join(outputDirectory,'abyss_monster_art_data.lua'),monsterArtPayloadSource(monsterArt));
  const narrative = JSON.parse(readFileSync('data/presentation/narrative.zh-CN.json', 'utf8'));
  narrative.codeVersion = releaseNotes.build.version;
  writeFileSync(join(outputDirectory, 'abyss_narrative.lua'), `-- Generated from the approved narrative copy source.\nreturn ${toLua(narrative)}\n`, 'utf8');
  writeFileSync(join(outputDirectory, 'abyss_presentation.lua'), `-- Generated from the checked Traveler presentation.\nreturn ${toLua(cards)}\n`, 'utf8');
  writeFileSync(join(outputDirectory, 'battle-ui.json'), JSON.stringify(battle, null, 2) + '\n', 'utf8');
  writeFileSync(join(outputDirectory, 'game-ui.json'), JSON.stringify(layout, null, 2) + '\n', 'utf8');
  writeFileSync(join(outputDirectory, 'abyss_ui_layout.lua'), `-- Native layout fixture generated from the import tree.\nreturn ${toLua(layout.controls)}\n`, 'utf8');
  writeFileSync(join(outputDirectory, 'game-ui-templates.json'), JSON.stringify(templates, null, 2) + '\n', 'utf8');
  writeFileSync(join(outputDirectory, 'abyss_ui_templates.lua'), `-- Native template fixtures generated from the import tree.\nreturn ${toLua(Object.fromEntries(templates.map(template => [template.name, template])))}\n`, 'utf8');
  if (art) writeFileSync(join(outputDirectory,'native-card-art-receipt.json'),JSON.stringify(nativeArtReceipt(art),null,2)+'\n');
  else rmSync(join(outputDirectory,'native-card-art-receipt.json'),{force:true});
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const official=candidateAssetsArgs(process.argv.slice(2));
    const chrome=v25ChromeArgs(official.args);
    const profile=uiProfileArgs(chrome.args),args = profile.args, experimentalCharacters = args.includes('--experimental-characters'),lightweight2d=args.includes('--lightweight-2d'),legacyCardFrames=args.includes('--legacy-card-frames');
    const features=artFeatureArgs(args.filter(arg => !['--experimental-characters','--lightweight-2d','--legacy-card-frames'].includes(arg)));
    const native = nativeCardArtArgs(features.args);
    const { paths, options } = releaseBuildArgs(native.args);
    if (paths.length > 1) throw new Error('Expected at most one output directory');
    buildUI(paths[0], undefined, {officialAssets:official.officialAssets,refinedReleaseMonsterArt:official.refinedReleaseMonsterArt===true, v25BattleChrome:chrome.v25BattleChrome,v25CardAssets:chrome.v25CardAssets,v25UiMasks:chrome.v25UiMasks, experimentalCharacters, lightweight2d, legacyCardFrames, nativePageLifecycle:profile.nativePageLifecycle, ineffaCharacter:profile.ineffaCharacter, ...options, artFeatures:features.artFeatures, nativeCardArt:native.nativeCardArt, readyCardArt:native.readyCardArt });
    console.log('Native battle UI and Traveler display module built.');
  }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
