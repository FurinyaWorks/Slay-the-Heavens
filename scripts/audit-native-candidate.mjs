import {refinedMonsterTierNames,monsterPowerTemplateName,monsterActorBindingModule,monsterActorTemplateName} from './monster-art.mjs';
import {normalizeArtFeatures,artFeatureBuildArgs,artBuildOptionsFromReceipt} from './art-features.mjs';
import {portraitRuntimeInputs,portraitModule} from './official-portraits.mjs';
import {lightweightInputs} from './lightweight-2d-profile.mjs';
import {uiProfileFromReceipt,uiProfileFlagsFromReceipt} from './ui-profile.mjs';
import {cardQualityBindingModule, validateQualityMaterials} from './card-quality-templates.mjs';
import {pageMaterialBindingModule} from './page-material-templates.mjs';
import {prepareAuditV25CardInputs} from './v25-card-audit-inputs.mjs';
import {prepareAuditV25UiMasks} from './v25-ui-mask-audit-inputs.mjs';
import {loadNativeUiEncoder} from './native-ui-encoder.mjs';
import {embeddedScripts} from './native-script-inventory.mjs';
import {deckBrowserTemplateName,deckBrowserBindingModule,deckBrowserBindingSource,deckBrowserParts} from './deck-ui-layout.mjs';
import {readyArtImageTemplate,readyArtGroupTemplate} from './art/ready-card-runtime.mjs';
import {convertedArtInventoryPath} from './art/converted-card-data.mjs';
import {transparentCardIconsPath,defectTransparentCardIconsPath} from './art/transparent-card-icons.mjs';
import {selectionHalfTemplate} from './lumine-selection-background.mjs';
import {backgroundInputs, backgroundModule, backgroundTemplate} from './official-background.mjs';
// Local offline tools only. Never calls a save mutation, import or playtest API.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareNativeCandidate, requireSourceSha, sha256, candidateEntrySource } from './native-candidate-audit.mjs';
import { exportedCandidatePath, newEvidenceDirectory } from './native-audit-paths.mjs';
import { releaseSourceFiles } from './release-notes.mjs';
import { mediaFiles, mediaPointer } from './ci-media-lfs.mjs';

export function auditPortraitTemplateBindings(receipt,templates,{sourceSha,candidateHash,officialAssets=false,selectionAvatar=false}={}){
  const single=name=>{const rows=templates.filter(row=>row?.template?.name===name);return rows.length===1?rows[0]:undefined;};
  const image=single(readyArtImageTemplate),container=single(readyArtGroupTemplate);
  if(receipt?.sourceCommit!==sourceSha||receipt?.candidate?.sha256!==candidateHash
    ||!Number.isSafeInteger(image?.templateIndex)||image.templateIndex<=0
    ||!Number.isSafeInteger(container?.templateIndex)||container.templateIndex<=0||image.templateIndex===container.templateIndex
    ||receipt?.officialPortraits?.imageTemplateIndex!==image.templateIndex
    ||receipt?.officialPortraits?.containerTemplateIndex!==container.templateIndex)
    throw Error('Portrait runtime requires matching same-candidate template binding');
  const half=officialAssets&&selectionAvatar?single(selectionHalfTemplate):undefined;
  if(officialAssets&&selectionAvatar&&(!Number.isSafeInteger(half?.templateIndex)||half.templateIndex<=0
    ||half.templateIndex!==receipt?.officialPortraits?.selectionHalfImageTemplateIndex
    ||templates.filter(row=>row?.templateIndex===half.templateIndex).length!==1))
    throw Error('Official selection requires matching unique same-candidate half-triangle template binding');
  return {image,container,...(half?{half}:{})};
}

export function auditReadyCardTemplateBindings(receipt,templates,{sourceSha,candidateHash,officialAssets=false}={}){
  const single=name=>{const rows=templates.filter(row=>row?.template?.name===name);return rows.length===1?rows[0]:undefined;};
  const image=single(readyArtImageTemplate),group=single(readyArtGroupTemplate);
  if(receipt?.sourceCommit!==sourceSha||receipt?.candidate?.sha256!==candidateHash
    ||!Number.isSafeInteger(image?.templateIndex)||image.templateIndex<=0
    ||!Number.isSafeInteger(group?.templateIndex)||group.templateIndex<=0||image.templateIndex===group.templateIndex
    ||image.templateIndex!==receipt?.readyCardArt?.imageTemplateIndex
    ||group.templateIndex!==receipt?.readyCardArt?.containerTemplateIndex)
    throw Error('Ready artwork requires matching same-candidate binding and templates');
  const half=officialAssets?single(selectionHalfTemplate):undefined;
  if(officialAssets&&(!Number.isSafeInteger(half?.templateIndex)||half.templateIndex<=0
    ||half.templateIndex===image.templateIndex||half.templateIndex===group.templateIndex
    ||half.templateIndex!==receipt?.readyCardArt?.halfImageTemplateIndex
    ||templates.filter(row=>row?.templateIndex===half.templateIndex).length!==1))
    throw Error('Official transparent card icons require matching unique same-candidate half-triangle template binding');
  return {image,group,...(half?{half}:{})};
}

const hasCardQuality = receipt => Object.hasOwn(receipt ?? {}, 'cardQuality');

export function auditCardQualityBinding(receipt, {quality, toLua, templates, browserQuality, readbacks, readTemplate}) {
  // The native candidate writer replaces the placeholder emitted by buildUI.
  const enabled = hasCardQuality(receipt);
  let tiers = false, browser;
  const runtimeTemplates = [];
  if (enabled) {
    const names = [...new Set([...quality.qualityNames, ...Object.values(browserQuality ?? {}).flat().map(part => part.name)])];
    const indices = receipt.cardQuality?.templateIndices;
    if (!indices || typeof indices !== 'object' || Array.isArray(indices)
      || Object.keys(indices).length !== names.length || names.some(name => !Object.hasOwn(indices, name)))
      throw Error('Card quality receipt differs from the pinned template inventory');

    // The producer checks each material ID against every registered template.
    const byName = new Map(readbacks.filter(row => row?.template?.name).map(row => [row.template.name, row]));
    const occupied = templates.map(({name}) => {
      const row = byName.get(name) ?? readTemplate(name);
      if (row?.template?.name !== name) throw Error('Missing native template readback: ' + name);
      byName.set(name, row);
      return row.templateIndex;
    });
    for (const name of names) {
      const row = byName.get(name);
      if (!row || row.templateIndex !== indices[name])
        throw Error('Card quality template index differs from native readback: ' + name);
      runtimeTemplates.push(row);
    }
    tiers = quality.bindCardQuality(indices, occupied, templates);
    browser = quality.bindBrowserQuality(browserQuality, indices, occupied, templates);
  }
  return {source: 'return ' + toLua({enabled, tiers, ...(browser && {browser})}) + '\n', runtimeTemplates};
}

export function auditUiBuildArgs(receipt,{registryPath,deferExperimentalInventory=false,v25CardAssetsPath,v25UiMasksPath}={}) {
  const options=receipt===undefined?{artFeatures:normalizeArtFeatures()}:artBuildOptionsFromReceipt(receipt,{deferExperimentalInventory});
  const uiFlags=uiProfileFlagsFromReceipt(receipt);
  if (hasCardQuality(receipt)) {
    const qualityOptions = {
      ...options, qualityMaterials: true, nativePageLifecycle: uiFlags.nativePageLifecycle,
      ...(uiFlags.ineffaCharacter ? {ineffaCharacter: true} : {}),
      workKey: receipt.release?.workKey,
    };
    validateQualityMaterials({...qualityOptions, releaseCandidate: Boolean(receipt.release?.notesSha256)});
    const build = "import {buildUI} from './scripts/build-ui.mjs'; buildUI(undefined, undefined, JSON.parse(process.argv[1]));";
    return ['--input-type=module', '-e', build, JSON.stringify(qualityOptions)];
  }
  return ['scripts/build-ui.mjs',...artFeatureBuildArgs(options.artFeatures),...(options.officialAssets?['--official-assets']:[]),...(options.refinedReleaseMonsterArt?['--refined-release-monsters']:[]),...(options.v25UiMasks?[`--v25-ui-masks=${v25UiMasksPath??options.v25UiMasks}`]:[]),...(options.v25CardAssets?[`--v25-card-assets=${v25CardAssetsPath??options.v25CardAssets}`]:[]),...(options.v25BattleChrome?['--v25-battle-chrome']:[]),...(uiFlags.nativePageLifecycle?['--native-page-lifecycle']:[]),...(uiFlags.ineffaCharacter?['--feature=ineffa-character=true']:[]),...(options.lightweight2d?['--lightweight-2d']:[]),...(options.legacyCardFrames?['--legacy-card-frames']:[]),...(options.nativeCardArt?
    [`--native-card-art-registry=${registryPath??options.nativeCardArt.registry}`,...options.nativeCardArt.hosts.map(host=>`--native-card-art-host=${host}`)]:[])];
}

// Choose only from pinned Git paths, never read the current checkout's artwork.
export function auditAssetInputs(receipt,{deferExperimentalInventory=false}={}) {
  const options=receipt===undefined?{artFeatures:normalizeArtFeatures()}:artBuildOptionsFromReceipt(receipt,{deferExperimentalInventory});
  const flags=options.artFeatures,portable=new Map();
  const safePath=value=>typeof value==='string'&&value&&!value.startsWith('-')&&!value.startsWith(':')&&!value.includes('\0')&&!isAbsolute(value)&&!value.split(/[\\/]/).includes('..')&&!/^[A-Za-z]:/.test(value);
  for(const record of receipt?.nativeCardArt?.inputs??[]){
    const original=record.path?.replaceAll('\\','/');
    const matches=(receipt.inputs??[]).filter(row=>safePath(row.path)&&row.sha256===record.sha256&&row.bytes===record.bytes
      &&(original===row.path||original?.endsWith('/'+row.path)));
    if(matches.length!==1)throw Error('Static artwork lacks unambiguous portable source provenance');
    portable.set(record.path,matches[0].path);
  }
  const registryPath=options.nativeCardArt?portable.get(receipt.nativeCardArt.registry.path):undefined;
  if(options.nativeCardArt&&!registryPath)throw Error('Static registry lacks portable source provenance');
  const portraitFlags=options.officialAssets?{...flags,cards:false}:flags;
  const ineffaCharacter=Boolean(options.ineffaCharacter);
  const officialCardPaths=ineffaCharacter?[transparentCardIconsPath,defectTransparentCardIconsPath]:[transparentCardIconsPath];
  return {paths:[...(flags.monsters?receipt.nativeMonsterArt.inputs.map(row=>row.path):[]),...(flags.menuBackground?backgroundInputs:[]),...(flags.cards&&!options.nativeCardArt?(options.officialAssets?officialCardPaths:['art/cards/traveler-geo',convertedArtInventoryPath]):[]),
    ...portraitRuntimeInputs({...portraitFlags,ineffaCharacter}),...(options.lightweight2d?lightweightInputs:[]),...portable.values()],registryPath,portable};
}
export function prepareAuditStaticRegistry(snapshot,receipt,selection) {
  if(!selection.registryPath)return;
  for(const record of receipt.nativeCardArt.inputs){
    const bytes=readFileSync(join(snapshot,selection.portable.get(record.path)));
    if(bytes.length!==record.bytes||sha256(bytes)!==record.sha256)throw Error('Pinned static artwork differs from receipt source provenance');
  }
  const path=join(snapshot,selection.registryPath),registry=JSON.parse(readFileSync(path,'utf8'));
  if(!Array.isArray(registry.sourceInputs))throw Error('Static registry lacks source inputs');
  for(const input of registry.sourceInputs){
    const fingerprints=receipt.nativeCardArt.inputs.filter(record=>record.sha256===input.sha256);
    const locators=fingerprints.filter(record=>record.path.replaceAll('\\','/')===input.path?.replaceAll('\\','/')||selection.portable.get(record.path)===input.path);
    const matches=locators.length?locators:fingerprints;
    if(matches.length!==1)throw Error('Static registry source cannot be rebased to pinned snapshot');
    input.path=selection.portable.get(matches[0].path);
  }
  // Only filesystem locators change; all original registry/source bytes were checked above.
  writeFileSync(path,JSON.stringify(registry));
}

const usage = 'node scripts/audit-native-candidate.mjs --source <full-commit-SHA> --candidate <full-game.gil> --output <new-directory> [--receipt <candidate.json>] [--bgm]';
function argumentsOf(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--bgm') options.bgm = true;
    else if (['--source', '--candidate', '--output', '--receipt'].includes(flag) && args[i + 1] && !args[i + 1].startsWith('--')) options[flag.slice(2)] = args[++i];
    else throw new Error(`Invalid argument ${flag}. Usage: ${usage}`);
  }
  requireSourceSha(options.source);
  if (!options.candidate || !options.output) throw new Error(`Usage: ${usage}`);
  return options;
}

function restoreArchivedMedia(repo, snapshot, assetInputs) {
  for (const row of mediaFiles) {
    if (!assetInputs.some(path => row.path === path || row.path.startsWith(path + '/'))) continue;
    const archived = join(snapshot, row.path);
    const bytes = readFileSync(archived);
    if (bytes.length === row.bytes && sha256(bytes) === row.sha256) continue;
    if (!bytes.equals(mediaPointer(row))) throw Error('Pinned media differs from its reviewed SHA-256: ' + row.path);
    const hydrated = readFileSync(join(repo, row.path));
    if (hydrated.length !== row.bytes || sha256(hydrated) !== row.sha256) {
      throw Error('Hydrate the reviewed media for the pinned source checkout: ' + row.path);
    }
    writeFileSync(archived, hydrated);
  }
}

export async function auditNativeCandidate(options) {
  const sourceSha = requireSourceSha(options.source);
  const mapPath = exportedCandidatePath(options.candidate);
  const output = newEvidenceDirectory(options.output);
  if (existsSync(output)) throw new Error('Output must be a new directory; existing evidence is preserved');
  const before = sha256(readFileSync(mapPath));
  const buildReceipt = options.receipt === undefined ? undefined : JSON.parse(readFileSync(options.receipt, 'utf8'));
  mkdirSync(output, { recursive: true });
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const save = (name, value) => { writeFileSync(join(output, name), JSON.stringify(value, null, 2) + '\n'); return value; };
  function run(command, args, settings = {}) {
    const result = spawnSync(command, args, { cwd: repo, maxBuffer: 50 * 1024 * 1024, ...settings });
    if (result.status !== 0) throw new Error(`${command}: ${result.error?.message || result.stderr?.toString()}`);
    return result.stdout;
  }
  let report;
  try {
    const artOptions=buildReceipt===undefined?{artFeatures:normalizeArtFeatures()}:artBuildOptionsFromReceipt(buildReceipt,{deferExperimentalInventory:true});
    const flags=artOptions.artFeatures,dynamicCards=flags.cards&&!artOptions.nativeCardArt,portraits=flags.selectionAvatar||flags.battlePortrait;
    if(buildReceipt&&(buildReceipt.sourceCommit!==sourceSha||buildReceipt.candidate?.sha256!==before))throw Error('Art features require matching same-candidate receipt');
    const resolved = run('git', ['rev-parse', `${sourceSha}^{commit}`], { encoding: 'utf8' }).trim();
    if (resolved !== sourceSha) throw new Error('Source SHA did not resolve to that exact commit');
    const toolRoot = process.env.MILIASTRA_MCP_ROOT || 'D:/MiliastraTools/genshin-miliastra-mcp';
    const load = path => import(pathToFileURL(join(toolRoot, path)));
    const { Client } = await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
    const { StdioClientTransport } = await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js');
    const client = new Client({ name: 'abyss-candidate-readback', version: '1' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(toolRoot, 'src/server.mjs')],
      env: { ...process.env, MILIASTRA_WORKSPACE: output, MILIASTRA_ALLOW_LIVE_WRITE: '0' } }));
    try {
      for (const uri of ['miliastra://workflow', 'miliastra://platform-rules']) save(`${uri.split('//')[1]}.json`, await client.readResource({ uri }));
    } finally { await client.close(); }
    const {native,identity}=await loadNativeUiEncoder(toolRoot);
    if(buildReceipt?.toolchainIdentity)for(const key of ['adapter','sourceSha256','sourceBytes','helperSha256','helperBytes','anchorCount']){
      if(buildReceipt.toolchainIdentity[key]!==identity[key])throw Error('Native UI encoder identity differs: '+key);
    }
    save('native-ui-encoder.json',identity);
    const { getClientUi, checkClientScripts } = native;
    const { inspectFile } = await load('src/adapter.mjs');
    const { container, fields, one } = await load('src/scene/wire.mjs');
    const scripts = save('scripts.json', embeddedScripts({ mapPath, includeSource: true },{container,fields,one}));
    const ui = save('ui.json', getClientUi({ mapPath, ui: 'SlayTheAbyss' }));
    const template = save('template.json', getClientUi({ mapPath, template: 'AbyssDeckCard' }));
    const background = flags.menuBackground
      ? save('background-template.json', getClientUi({mapPath,template:backgroundTemplate})) : undefined;
    const runtimeNames=[...(flags.cards||portraits||flags.menuBackground||buildReceipt?.v25CardAssets||buildReceipt?.v25UiMasks?[readyArtImageTemplate]:[]),readyArtGroupTemplate,monsterActorTemplateName,monsterPowerTemplateName,
      ...(artOptions.refinedReleaseMonsterArt?refinedMonsterTierNames(buildReceipt):[]),
      ...(artOptions.officialAssets&&flags.selectionAvatar?[selectionHalfTemplate]:[]),...Object.keys(buildReceipt?.v25CardAssets?.templateIndices??{}),...Object.keys(buildReceipt?.v25UiMasks?.templateIndices??{}),...(buildReceipt?.deckBrowser?[deckBrowserTemplateName,...deckBrowserParts.filter(part=>buildReceipt.deckBrowser.parts?.some(row=>row.name===part.name)).map(part=>part.name)]:[])];
    const runtimeTemplates=runtimeNames.map(name=>save(name+'.json',getClientUi({mapPath,template:name})));
    const inspected = save('inspect.json', inspectFile(mapPath));
    const checked = save('static-check.json', checkClientScripts({ mapPath }));
    const uiRecord = fields(one(container(readFileSync(mapPath)), 50)).find(field => field.id === 1
      && field.wire === 2 && one(field.data, 2).toString('utf8') === 'abyss_ui');
    const records = fields(uiRecord.data).filter(field => [7, 8].includes(field.id) && field.wire === 2
      && one(field.data, 2).toString('utf8') === 'nativeBgmEnabled').map(field => ({ section: field.id,
      name: 'nativeBgmEnabled', type: Number(one(field.data, 3, 0)), code: Number(one(field.data, 10, 0)),
      value: fields(one(one(field.data, 4), 106)).some(value => value.id === 1 && value.value === 1n), encodedHex: field.raw.toString('hex') }));
    const parameters = save('parameters.json', { script: 'abyss_ui', records });
    const snapshot = join(output, 'source'); mkdirSync(snapshot);
    const selection=auditAssetInputs(buildReceipt,{deferExperimentalInventory:true}),assetInputs=selection.paths,registryPath=selection.registryPath;
    run('tar', ['-xf', '-', '-C', snapshot], { input: run('git', ['archive', sourceSha, '--',
      'src/lua', 'data', 'scripts', 'tools', ...releaseSourceFiles, ...assetInputs]) });
    restoreArchivedMedia(repo, snapshot, assetInputs);
    prepareAuditStaticRegistry(snapshot,buildReceipt,selection);
    const v25Private=artOptions.v25CardAssets?prepareAuditV25CardInputs({snapshot,receipt:buildReceipt,root:repo}):null;
    const v25Masks=artOptions.v25UiMasks?await prepareAuditV25UiMasks({snapshot,receipt:buildReceipt,root:repo}):null;
    if(v25Masks)save('v25-ui-mask-locators.json',v25Masks.locatorRebase);
    if(v25Private)save('v25-private-locators.json',v25Private.locatorRebase);
    // Geometry identity belongs to the requested source epoch, never the tool checkout.
    if(artOptions.lightweight2d||artOptions.refinedReleaseMonsterArt){
      const pinned=await import(pathToFileURL(join(snapshot,'scripts/art-features.mjs')));
      pinned.artBuildOptionsFromReceipt(buildReceipt);
    }
    for (const script of ['build-lua-data.mjs', 'build-ui.mjs']) writeFileSync(join(output, `${script}.log`),
      run(process.execPath, script==='build-ui.mjs'?auditUiBuildArgs(buildReceipt,{registryPath,deferExperimentalInventory:true,v25CardAssetsPath:v25Private?.v25CardAssetsPath,v25UiMasksPath:v25Masks?.v25UiMasksPath}):[`scripts/${script}`], { cwd: snapshot }));
    const { candidateScriptFiles } = await import(pathToFileURL(join(snapshot, 'scripts/native-candidate-scripts.mjs')));
    // Reproduce the actual producer's module recipe at the pinned source epoch.
    const {generatedRuntimeModules}=await import(pathToFileURL(join(snapshot,'scripts/build-native-candidate.mjs')));
    const releaseCandidate = Boolean(buildReceipt?.release?.notesSha256);
    const qualityMaterials = hasCardQuality(buildReceipt);
    const deployment = candidateScriptFiles(join(snapshot, 'src/lua'), join(snapshot, 'build/lua'),
      Object.keys(generatedRuntimeModules), {releaseCandidate, qualityMaterials});
    const uiBgmParameter = deployment.find(script => script.name === 'abyss_ui')?.variables?.find(variable => variable.name === 'nativeBgmEnabled');
    if(flags.menuBackground) {
      if(buildReceipt?.sourceCommit!==sourceSha || buildReceipt?.candidate?.sha256!==before
        || buildReceipt?.officialBackground?.templateIndex!==background?.templateIndex)
        throw Error('Official background requires matching same-candidate receipt and template readback');
      const {bindBackgroundTemplate}=await import(pathToFileURL(join(snapshot,'scripts/official-background.mjs')));
      bindBackgroundTemplate(join(snapshot,'build/lua'),background,{root:snapshot,containerTemplateIndex:runtimeTemplates?.[1]?.templateIndex});
    }
    const sharedReceipt=dynamicCards?buildReceipt?.readyCardArt:flags.cards||portraits?buildReceipt?.officialPortraits:buildReceipt?.officialBackground;
    if((flags.cards||portraits||flags.menuBackground)&&(runtimeTemplates[0]?.templateIndex!==sharedReceipt?.imageTemplateIndex||runtimeTemplates[1]?.templateIndex!==sharedReceipt?.containerTemplateIndex))throw Error('Artwork requires matching shared template binding');
    const portraitFlags=artOptions.officialAssets?{...flags,cards:false}:flags;
    if(dynamicCards) {
      const readyBindings=auditReadyCardTemplateBindings(buildReceipt,runtimeTemplates,{sourceSha,candidateHash:before,
        officialAssets:artOptions.officialAssets});
      const {bindReadyArtTemplates}=await import(pathToFileURL(join(snapshot,'scripts/art/ready-card-runtime.mjs')));
      bindReadyArtTemplates(join(snapshot,'build/lua'),readyBindings,{enabled:buildReceipt.readyCardArt.enabled,
        requireHalf:artOptions.officialAssets});
    }
    if(portraits||portraitFlags.cards||flags.menuBackground) {
      const portraitBindings=auditPortraitTemplateBindings(buildReceipt,runtimeTemplates,{sourceSha,candidateHash:before,
        officialAssets:artOptions.officialAssets,selectionAvatar:flags.selectionAvatar});
      const {bindPortraitTemplates}=await import(pathToFileURL(join(snapshot,'scripts/official-portraits.mjs')));
      bindPortraitTemplates(join(snapshot,'build/lua'),portraitBindings,{root:snapshot,...portraitFlags,v25BattleChrome:artOptions.v25BattleChrome,officialAssets:artOptions.officialAssets,ineffaCharacter:Boolean(artOptions.ineffaCharacter)});
    }
    if(!deployment.some(module=>module.name===monsterActorBindingModule))throw Error('Missing monster actor runtime binding');
    {
      const power=runtimeTemplates?.find(row=>row.template?.name===monsterPowerTemplateName);
      const actor=runtimeTemplates?.find(row=>row.template?.name===monsterActorTemplateName);
      const group=runtimeTemplates?.find(row=>row.template?.name===readyArtGroupTemplate);
      if(buildReceipt?.sourceCommit!==sourceSha||buildReceipt?.candidate?.sha256!==before
        ||power?.templateIndex!==buildReceipt?.monsterActors?.powerTemplateIndex
        ||actor?.templateIndex!==buildReceipt?.monsterActors?.templateIndex
        ||group?.templateIndex!==buildReceipt?.monsterActors?.containerTemplateIndex)
        throw Error('Monster actors require matching same-candidate binding and template readback');
      const {bindMonsterActorTemplates,monsterActorTiers}=await import(pathToFileURL(join(snapshot,'scripts/monster-art.mjs')));
      let templateIndexByDefinition;
      if(artOptions.refinedReleaseMonsterArt){
        const {prepareRefinedReleaseMonsterArt,refinedReleaseMonsterRegistry}=await import(pathToFileURL(join(snapshot,'scripts/refined-release-monsters.mjs')));
        const tierPlan=monsterActorTiers(prepareRefinedReleaseMonsterArt(JSON.parse(readFileSync(join(snapshot,refinedReleaseMonsterRegistry),'utf8'))));
        const names=tierPlan.templates.map(template=>template.name).filter(name=>name!==monsterActorTemplateName);
        const indexes=new Map(names.map(name=>[name,runtimeTemplates.find(row=>row.template?.name===name)?.templateIndex]));
        if(Object.keys(buildReceipt.monsterActors?.tiers??{}).length!==names.length||new Set(indexes.values()).size!==names.length||
          [...indexes].some(([name,index])=>!Number.isSafeInteger(index)||index!==buildReceipt.monsterActors.tiers[name]?.templateIndex))
          throw Error('Refined monster tier receipt differs from native readback');
        templateIndexByDefinition=Object.fromEntries(Object.entries(tierPlan.templateByDefinition).map(([id,name])=>[id,indexes.get(name)]));
        if(JSON.stringify(templateIndexByDefinition)!==JSON.stringify(buildReceipt.monsterActors.templateIndexByDefinition))
          throw Error('Refined monster definition binding differs from pinned roster');
      }
      bindMonsterActorTemplates(join(snapshot,'build/lua'),{actor,group,power,templateIndexByDefinition});
    }
    if(v25Private||v25Masks){
      if(buildReceipt.v25TextureRuntime){
        const runtime=buildReceipt.v25TextureRuntime;
        if(runtime.profile!=='source-rgba-packed-v1'
          ||runtime.imageTemplateIndex!==runtimeTemplates.find(row=>row.template?.name===readyArtImageTemplate)?.templateIndex
          ||runtime.containerTemplateIndex!==runtimeTemplates.find(row=>row.template?.name===readyArtGroupTemplate)?.templateIndex)
          throw Error('Packed V25 textures require same-candidate shared templates');
      }
      const {writeV25CardBinding}=await import(pathToFileURL(join(snapshot,'scripts/v25-card-binding.mjs')));
      writeV25CardBinding(join(snapshot,'build/lua'),v25Private?.prepared,buildReceipt.v25CardAssets?.templateIndices,
        {masks:v25Masks?.prepared,maskIndices:buildReceipt.v25UiMasks?.templateIndices,
          imageTemplateId:runtimeTemplates.find(row=>row.template?.name===readyArtImageTemplate)?.templateIndex,
          groupTemplateId:runtimeTemplates.find(row=>row.template?.name===readyArtGroupTemplate)?.templateIndex});
    }
    const browserBinding=deployment.find(({name})=>name===deckBrowserBindingModule);
    if(browserBinding){
      const browser=runtimeTemplates.find(row=>row.template?.name===deckBrowserTemplateName);
      if(buildReceipt?.deckBrowser?.maxFaces!==10||!Number.isSafeInteger(browser?.templateIndex)||
        browser.templateIndex<=0||browser.templateIndex!==buildReceipt.deckBrowser.templateIndex)
        throw Error('Deck browser template and candidate binding differ from native readback');
      const expected=artOptions.officialAssets&&uiProfileFromReceipt(buildReceipt)?deckBrowserParts:[];
      const parts=expected.map(part=>({...part,templateIndex:runtimeTemplates.find(row=>row.template?.name===part.name)?.templateIndex}));
      if(JSON.stringify(buildReceipt.deckBrowser.parts)!==JSON.stringify(parts)||
        parts.some(part=>!Number.isSafeInteger(part.templateIndex)||part.templateIndex<=0)||
        new Set([browser.templateIndex,...parts.map(part=>part.templateIndex)]).size!==parts.length+1)
        throw Error('Deck browser chunk identities differ from native readback');
      writeFileSync(browserBinding.sourceFile,deckBrowserBindingSource(browser.templateIndex,parts));
    }
    const generated = join(snapshot, 'build/lua');
    const expectedTemplates = JSON.parse(readFileSync(join(generated, 'game-ui-templates.json'), 'utf8'));
    const qualityBinding = deployment.find(({name}) => name === cardQualityBindingModule);
    const pageBinding = deployment.find(({name}) => name === pageMaterialBindingModule);
    const templateReadbacks = new Map([template, background, ...runtimeTemplates]
      .filter(row => row?.template?.name).map(row => [row.template.name, row]));
    const readTemplate = name => {
      if (!templateReadbacks.has(name)) {
        templateReadbacks.set(name, getClientUi({mapPath, template: name}));
      }
      return templateReadbacks.get(name);
    };
    let qualityTemplates = [];
    if (qualityBinding) {
      const quality = await import(pathToFileURL(join(snapshot, 'scripts/card-quality-templates.mjs')));
      const {toLua} = await import(pathToFileURL(join(snapshot, 'scripts/build-lua-data.mjs')));
      const manifest = join(generated, quality.browserQualityManifest);
      const binding = auditCardQualityBinding(buildReceipt, {
        quality, toLua, templates: expectedTemplates,
        browserQuality: hasCardQuality(buildReceipt) && existsSync(manifest)
          ? JSON.parse(readFileSync(manifest, 'utf8')) : undefined,
        readbacks: [template, background, ...runtimeTemplates],
        readTemplate,
      });
      writeFileSync(qualityBinding.sourceFile, binding.source);
      qualityTemplates = binding.runtimeTemplates;
      for (const row of qualityTemplates) runtimeTemplates.push(save(row.template.name + '.json', row));
    } else if (hasCardQuality(buildReceipt)) {
      throw Error('Card quality receipt requires the pinned candidate binding module');
    }
    const expectedPageTemplates = [];
    if (pageBinding) {
      const page = await import(pathToFileURL(join(snapshot, 'scripts/page-material-templates.mjs')));
      const occupied = expectedTemplates.map(({name}) => {
        const row = readTemplate(name);
        if (row?.template?.name !== name) throw Error('Missing native template readback: ' + name);
        return row.templateIndex;
      });
      const indices = Object.fromEntries(page.pageMaterialNames(expectedTemplates).map(name => {
        const row = readTemplate(name);
        runtimeTemplates.push(save(name + '.json', row));
        expectedPageTemplates.push({
          template: expectedTemplates.find(template => template.name === name), templateIndex: row.templateIndex,
        });
        return [name, row.templateIndex];
      }));
      writeFileSync(pageBinding.sourceFile, page.pageMaterialBindingSource(page.bindPageMaterials(indices, occupied, expectedTemplates)));
    }
    const storageProfile=buildReceipt?.nativeScriptStorage?.profile;
    const pack=storageProfile
      ? (await import(pathToFileURL(join(snapshot,'scripts/native-script-storage.mjs')))).packNativeScript
      : (_name,source)=>source;
    const modules = deployment.map(({ name, sourceFile }) => {
      const source = pack(name,readFileSync(sourceFile, 'utf8').replace(/^\uFEFF/,''),storageProfile);
      return { name, source: name === 'abyss_ui' ? candidateEntrySource(source, buildReceipt, before) : source };
    });
    const expectedUi = JSON.parse(readFileSync(join(snapshot, 'build/lua/game-ui.json'), 'utf8'));
    const expectedTemplate = expectedTemplates.find(template => template.name === 'AbyssDeckCard');
    const expectedRuntimeTemplates=runtimeNames.map(name=>({
      template:expectedTemplates.find(row=>row.name===name),templateIndex:name===deckBrowserTemplateName?buildReceipt.deckBrowser.templateIndex:buildReceipt?.deckBrowser?.parts?.find(part=>part.name===name)?.templateIndex??buildReceipt?.v25CardAssets?.templateIndices[name]??buildReceipt?.v25UiMasks?.templateIndices[name]??(name===monsterPowerTemplateName?buildReceipt?.monsterActors?.powerTemplateIndex:
        name===monsterActorTemplateName?buildReceipt?.monsterActors?.templateIndex:buildReceipt?.monsterActors?.tiers?.[name]?.templateIndex??(name===selectionHalfTemplate?
        buildReceipt?.officialPortraits?.selectionHalfImageTemplateIndex:name===readyArtImageTemplate?
        buildReceipt?.v25TextureRuntime?.imageTemplateIndex??sharedReceipt?.imageTemplateIndex:
        buildReceipt?.v25TextureRuntime?.containerTemplateIndex??sharedReceipt?.containerTemplateIndex??buildReceipt?.monsterActors?.containerTemplateIndex))}));
    for (const {template: {name}} of qualityTemplates) expectedRuntimeTemplates.push({
      template: expectedTemplates.find(row => row.name === name),
      templateIndex: buildReceipt.cardQuality.templateIndices[name],
    });
    expectedRuntimeTemplates.push(...expectedPageTemplates);
    const expectedBackgroundTemplate = expectedTemplates.find(template => template.name === backgroundTemplate);
    const expectedBackground = expectedBackgroundTemplate ? {template:expectedBackgroundTemplate,
      templateIndex:buildReceipt?.officialBackground?.templateIndex} : undefined;
    const graphNames = [['settlement-graph.mjs', 'settlementGraphSource', 'ABYSS_SETTLEMENT']];
    if (options.bgm) graphNames.push(['native-bgm-graph.mjs', 'nativeBgmGraphSource', 'ABYSS_BGM']);
    const graphs = [];
    for (const [file, method, name] of graphNames) {
      const generator = await import(pathToFileURL(join(snapshot, 'scripts', file)));
      const source = generator[method]({ id: inspected.graphs.find(graph => graph.name === `_GSTS_${name}`)?.id || 1, name });
      graphs.push({ name: `_GSTS_${name}`, signals: [...source.matchAll(/\.onSignal\('([^']+)'/g)].map(match => match[1]), generatedSourceSha256: sha256(source) });
    }
    report = compareNativeCandidate({ actual: { scripts, ui, template, background, runtimeTemplates, inspected, parameters, checked },
      expected: { modules, ui: expectedUi, template: expectedTemplate, background:expectedBackground, runtimeTemplates:expectedRuntimeTemplates, graphs, uiBgmParameter }, sourceSha,
      candidateBefore: before, candidateAfter: sha256(readFileSync(mapPath)), bgm: options.bgm });
    report.artFeatures=buildReceipt?.artFeatures;
    if(registryPath)report.staticArtPathRebase='Pinned source hashes checked; source locator paths rebased to isolated snapshot only';
    report.expectedGraphs = graphs;
    report.graphCheckScope = 'Graph identity, server type, nonempty payload, monitored signal names and enabled mount; compiled node parameters/semantics are not certified.';
  } catch (error) {
    report = { ok: false, sourceCommit: sourceSha, issues: [{ code: 'AUDIT_ERROR', detail: error.message }],
      candidate: { sha256Before: before, sha256After: sha256(readFileSync(mapPath)) }, playtest: 'NOT_TESTED', officialImport: 'NOT_TESTED', audio: 'NOT_TESTED' };
  }
  report.candidate.path = mapPath;
  report.evidenceDirectory = output;
  if (buildReceipt) report.buildMarker = { buildId: buildReceipt.buildId, candidateSha256: before,
    receiptSha256: sha256(readFileSync(options.receipt)) };
  report.liveWriteEnabled = false;
  report.checkedAt = new Date().toISOString();
  save('audit.json', report);
  save('sourcehash.json', { sourceCommit: sourceSha, candidate: report.candidate, modules: report.modules ?? [] });
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length === 3 && process.argv[2] === '--help') { console.log(usage); process.exit(0); }
  try {
    const options = argumentsOf(process.argv.slice(2));
    const report = await auditNativeCandidate(options);
    console.log(JSON.stringify({ ok: report.ok, report: join(report.evidenceDirectory, 'audit.json'), candidate: report.candidate,
      issues: report.issues, playtest: 'NOT_TESTED', audio: 'NOT_TESTED' }, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (error) { console.log(JSON.stringify({ ok: false, issues: [{ code: 'AUDIT_INPUT_ERROR', detail: error.message }], playtest: 'NOT_TESTED' })); process.exitCode = 1; }
}
