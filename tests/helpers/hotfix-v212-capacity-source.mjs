// Exact v2.1.2 history only, never an input to the production build or CI planner.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {beforeV212HistoricalSource,v212HistoricalProof} from './v212-historical-source.mjs';

// #1169 changed two complete build owners. The fixed Git checkpoint keeps
// those predecessors separate from the actual current raw admission.
const approvedBuildSuccessors=v212HistoricalProof.historicalCheckpoints.capacityHotfix.files;
const priorBuildSource=(path,source)=>beforeV212HistoricalSource(path,source,undefined,'capacityHotfix');

// In order: #906 release-text change, #902 backflow and #955 lazy decoding.
const bindings = {
 "scripts/build-native-candidate.mjs": [
  {
   "path": "scripts/build-native-candidate.mjs",
   "beforeSha256": "eb2fed2400193b12e283c674a9fc261570fe862fcfc8b971ea012487acf1b2ca",
   "beforeBlob": "c8e702c3f9ea37ec8b5a8fff4c8381adcca2d5c8",
   "afterSha256": "4ed6a796853761019f491ac65008722b7bc73caed0521719fcdb42d12d016ccb",
   "afterBlob": "919dd994fb44a430b464c2b96fa8a221889e0c66",
   "hunks": [
    {
     "at": 24,
     "before": "import {embeddedScripts} from './native-script-inventory.mjs';\nimport {runNativeClientCheck} from './native-client-check.mjs';",
     "after": "import {embeddedScripts} from './native-script-inventory.mjs';\nimport {assertClientScriptText} from './check-release-text.mjs';\nimport {runNativeClientCheck} from './native-client-check.mjs';"
    },
    {
     "at": 340,
     "before": "    const moduleDigests={},pendingScripts=[];\n    for(const [name,source] of modules) {\n      const original=readFileSync(fileRecord(source).path,'utf8').replace(/^\\uFEFF/,'');\n      const compact=packNativeScript(name,original,receipt.nativeScriptStorage?.profile);",
     "after": "    const moduleDigests={},pendingScripts=[];\n    const scriptInputs=[...modules].map(([name,path])=>({name,source:readFileSync(path,'utf8').replace(/^\\uFEFF/,'')}));\n    assertClientScriptText(scriptInputs,'candidate-source');\n    for(const {name,source:original} of scriptInputs) {\n      const compact=packNativeScript(name,original,receipt.nativeScriptStorage?.profile);"
    },
    {
     "at": 402,
     "before": "    for(const row of readback.scripts)if(typeof row.source!=='string'||sha256(row.source)!==moduleDigests[row.name])throw new Error(`Candidate content digest mismatch: ${row.name}`);\n    for(const record of receipt.outputs)if(fileRecord(record.path,workspace).sha256!==record.sha256)throw new Error('Packaged output changed during build');",
     "after": "    for(const row of readback.scripts)if(typeof row.source!=='string'||sha256(row.source)!==moduleDigests[row.name])throw new Error(`Candidate content digest mismatch: ${row.name}`);\n    receipt.scriptText=assertClientScriptText(readback.scripts,'candidate.gil');\n    for(const record of receipt.outputs)if(fileRecord(record.path,workspace).sha256!==record.sha256)throw new Error('Packaged output changed during build');"
    }
   ]
  },
  {
   "path": "scripts/build-native-candidate.mjs",
   "beforeSha256": "49aebe0b04f9f97e0d3da3f27534e0e1505f2304cfc636bba66ce27c9d1ecb0d",
   "beforeBlob": "c22c9fbc2f5e5a4cf326ca6efdf6eaac4531978c",
   "afterSha256": "eb2fed2400193b12e283c674a9fc261570fe862fcfc8b971ea012487acf1b2ca",
   "afterBlob": "c8e702c3f9ea37ec8b5a8fff4c8381adcca2d5c8",
   "hunks": [
    {
     "at": 2,
     "before": "import {validateOfficialAssets,candidateAssetsArgs,matchesOfficialAssetFlags,officialAssetsProfile,refinedReleaseOfficialAssetsProfile,officialAssetFlagsFor} from './official-assets-profile.mjs';\nimport {selectionHalfTemplate} from './lumine-selection-background.mjs';",
     "after": "import {validateOfficialAssets,candidateAssetsArgs,matchesOfficialAssetFlags,officialAssetsProfile,refinedReleaseOfficialAssetsProfile,officialAssetFlagsFor} from './official-assets-profile.mjs';\nimport {deckBrowserTemplateName,deckBrowserBindingModule,deckBrowserBindingSource,deckBrowserParts} from './deck-ui-layout.mjs';\nimport {selectionHalfTemplate} from './lumine-selection-background.mjs';"
    },
    {
     "at": 36,
     "before": "export const generatedRuntimeModules = {\n  abyss_component_binding:'scripts/build-ui.mjs',",
     "after": "export const generatedRuntimeModules = {\n  [deckBrowserBindingModule]:'scripts/build-ui.mjs',\n  abyss_component_binding:'scripts/build-ui.mjs',"
    },
    {
     "at": 247,
     "before": "    for(const uri of ['miliastra://workflow','miliastra://platform-rules'])writeExclusive(join(workspace,`${uri.split('//')[1]}.json`),await client.readResource({uri}));\n    const readyTemplates={},v25TemplateIndices={},maskTemplateIndices={},allTemplateIds=[],monsterTierResults={};let monsterTemplate,monsterPowerTemplate,cachedUi=refinedTiers?null:reusableUi(base,generated,{privateTemplates:!!(v25Cards||v25Masks||officialAssets&&flags.selectionAvatar),galleryImageTypes:toolchainIdentity?.galleryImageTypes});\n    if(cachedUi){",
     "after": "    for(const uri of ['miliastra://workflow','miliastra://platform-rules'])writeExclusive(join(workspace,`${uri.split('//')[1]}.json`),await client.readResource({uri}));\n    const browserTemplateIndices={},readyTemplates={},v25TemplateIndices={},maskTemplateIndices={},allTemplateIds=[],monsterTierResults={};let deckTemplate,monsterTemplate,monsterPowerTemplate,cachedUi=refinedTiers?null:reusableUi(base,generated,{privateTemplates:!!(v25Cards||v25Masks||officialAssets&&flags.selectionAvatar),galleryImageTypes:toolchainIdentity?.galleryImageTypes});\n    if(cachedUi){"
    },
    {
     "at": 252,
     "before": "        ||new Set([actors.templateIndex,actors.powerTemplateIndex,actors.containerTemplateIndex]).size!==3\n        ||actors.containerTemplateIndex!==cachedUi.templateResults[readyArtGroupTemplate]?.templateIndex)cachedUi=null;\n      else {cachedUi.templateResults[monsterActorTemplateName]={templateIndex:actors.templateIndex};cachedUi.templateResults[monsterPowerTemplateName]={templateIndex:actors.powerTemplateIndex};}",
     "after": "        ||new Set([actors.templateIndex,actors.powerTemplateIndex,actors.containerTemplateIndex]).size!==3\n        ||actors.containerTemplateIndex!==cachedUi.templateResults[readyArtGroupTemplate]?.templateIndex\n        ||(modules.has(deckBrowserBindingModule)&&(!cachedUi.templateResults[deckBrowserTemplateName]||\n          deckBrowserParts.some(part=>templates.some(t=>t.name===part.name)&&!cachedUi.templateResults[part.name]))))cachedUi=null;\n      else {cachedUi.templateResults[monsterActorTemplateName]={templateIndex:actors.templateIndex};cachedUi.templateResults[monsterPowerTemplateName]={templateIndex:actors.powerTemplateIndex};}"
    },
    {
     "at": 263,
     "before": "      if(v25Cards?.templates.some(row=>row.name===template.name))v25TemplateIndices[template.name]=result.templateIndex;\n      if(template.name===monsterActorTemplateName)monsterTemplate=result;",
     "after": "      if(v25Cards?.templates.some(row=>row.name===template.name))v25TemplateIndices[template.name]=result.templateIndex;\n      if(template.name===deckBrowserTemplateName)deckTemplate=result;\n      if(deckBrowserParts.some(part=>part.name===template.name))browserTemplateIndices[template.name]=result.templateIndex;\n      if(template.name===monsterActorTemplateName)monsterTemplate=result;"
    },
    {
     "at": 275,
     "before": "      }\n    }",
     "after": "      }\n    }\n    if(modules.has(deckBrowserBindingModule)){\n      const index=deckTemplate?.templateIndex;\n      if(!Number.isSafeInteger(index)||index<=0||allTemplateIds.filter(id=>id===index).length!==1)\n        throw Error('Deck browser requires one candidate-local template index');\n      const parts=officialAssets&&nativePageLifecycle?deckBrowserParts.map(part=>({...part,templateIndex:browserTemplateIndices[part.name]})):[];\n      if(parts.some(part=>!Number.isSafeInteger(part.templateIndex)||part.templateIndex<=0||\n          allTemplateIds.filter(id=>id===part.templateIndex).length!==1))\n        throw Error('Deck browser chunks require distinct candidate-local template indices');\n      writeFileSync(join(generated,deckBrowserBindingModule+'.lua'),deckBrowserBindingSource(index,parts));\n      receipt.deckBrowser={templateIndex:index,maxFaces:10,parts};\n    }"
    }
   ]
  }
 ],
 "scripts/build-ui.mjs": [
  {
   "path": "scripts/build-ui.mjs",
   "beforeSha256": "a25f7382a7290bd6aa81ec488d5bf1c1372f6f551cd9ff26697bb21b0c9b3780",
   "beforeBlob": "0bbde0456edfd3eadc34739dc68ec30668b7c9e1",
   "afterSha256": "5acfb9f226bb58d735840471bf9c03727a498efc1f80a03ecd69d56f6d1e1a7e",
   "afterBlob": "78a929ecb636795d67ee3cd0668553f1f14b384b",
   "hunks": [
    {
     "at": 19,
     "before": "import { buildMapUI } from './map-ui-layout.mjs';\nimport { deckCardTemplate, battlePileCardTemplate } from './deck-ui-layout.mjs';\nimport { contentFiles } from './validate-data.mjs';",
     "after": "import { buildMapUI } from './map-ui-layout.mjs';\nimport { deckCardTemplate, battlePileCardTemplate, plainBrowserCardTemplate, deckBrowserBindingModule, deckBrowserBindingSource, deckBrowserParts, splitDeckBrowserCard } from './deck-ui-layout.mjs';\nimport { contentFiles } from './validate-data.mjs';"
    },
    {
     "at": 103,
     "before": "    'abyss_narrative.lua', 'abyss_presentation.lua', 'battle-ui.json', 'game-ui.json', 'abyss_ui_layout.lua',\n    'game-ui-templates.json', 'abyss_ui_templates.lua', 'native-card-art-receipt.json', 'lightweight-2d.json', 'v25-theme.json', 'official-assets-theme.json', `${uiProfileModule}.lua`, `${backgroundModule}.lua`,\n    'abyss_ready_card_binding.lua','abyss_ready_card_assets.lua','abyss_traveler_portrait_assets.lua',`${artFeatureModule}.lua`,'abyss_monster_art_data.lua','abyss_monster_actor_binding.lua','abyss_component_binding.lua','art-performance.json','art-render-v2.json'];",
     "after": "    'abyss_narrative.lua', 'abyss_presentation.lua', 'battle-ui.json', 'game-ui.json', 'abyss_ui_layout.lua',\n    'game-ui-templates.json', 'abyss_ui_templates.lua', `${deckBrowserBindingModule}.lua`, 'native-card-art-receipt.json', 'lightweight-2d.json', 'v25-theme.json', 'official-assets-theme.json', `${uiProfileModule}.lua`, `${backgroundModule}.lua`,\n    'abyss_ready_card_binding.lua','abyss_ready_card_assets.lua','abyss_traveler_portrait_assets.lua',`${artFeatureModule}.lua`,'abyss_monster_art_data.lua','abyss_monster_actor_binding.lua','abyss_component_binding.lua','art-performance.json','art-render-v2.json'];"
    },
    {
     "at": 203,
     "before": "  }\n  const child = (node, name) => (node.controls ?? node.children).find(control => control.name === name);",
     "after": "  }\n  if (!officialAssets) templates.push(plainBrowserCardTemplate(templates[0]));\n  const child = (node, name) => (node.controls ?? node.children).find(control => control.name === name);"
    },
    {
     "at": 211,
     "before": "  if (officialAssets) assertOfficialRunContracts([battle, layout, ...templates]);\n  for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);",
     "after": "  if (officialAssets) assertOfficialRunContracts([battle, layout, ...templates]);\n  const browserParts=officialAssets&&nativePageLifecycle?deckBrowserParts:[];\n  if(browserParts.length)templates.push(...splitDeckBrowserCard(templates.find(t=>t.name==='AbyssBattlePileCard')));\n  for (const tree of [battle, layout, ...templates]) assertNativeUiCapacity(tree);"
    },
    {
     "at": 224,
     "before": "  writeV25CardBinding(outputDirectory);\n  writeFileSync(join(outputDirectory,uiProfileModule+'.lua'),uiProfileSource(nativePageLifecycle));",
     "after": "  writeV25CardBinding(outputDirectory);\n  writeFileSync(join(outputDirectory, deckBrowserBindingModule+'.lua'), deckBrowserBindingSource(0,browserParts));\n  writeFileSync(join(outputDirectory,uiProfileModule+'.lua'),uiProfileSource(nativePageLifecycle));"
    }
   ]
  }
 ],
 "scripts/monster-art.mjs": [
  {
   "path": "scripts/monster-art.mjs",
   "beforeSha256": "197dee095766bb3069e908ab9df90f0568a69854707e86d01024f1cc336999ce",
   "beforeBlob": "5d17fc2c6036ac186f5ca0d832616723ba286e7d",
   "afterSha256": "d6831a6d2f350da4176e3540494519dfaf92476703e9dadc272a5aab08a3c03f",
   "afterBlob": "c4f6c64d7f204198c9d60f5cb427d55ce8d8f0fe",
   "hunks": [
    {
     "at": 21,
     "before": "    [id,{...asset,slots:asset.slots.map(compactMonsterSlot).join(';')}]))};\n  // Retain every numeric spelling and restore independent mutable arrays once\n  // at module load, before the existing renderer receives the original schema.\n  return `${header}local art=${toLua(packed)}\nfor _,asset in pairs(art.assets) do\n local slots={}\n for row in string.gmatch(asset.slots,\"[^;]+\") do\n  local v={}",
     "after": "    [id,{...asset,slots:asset.slots.map(compactMonsterSlot).join(';')}]))};\n  // Retain every numeric spelling. Decode each drawing once, when its\n  // renderer first asks for slots, rather than decoding the catalogue at startup.\n  return `${header}local art=${toLua(packed)}\nlocal function decodeSlots(source)\n local slots={}\n for row in string.gmatch(source,\"[^;]+\") do\n  local v={}"
    },
    {
     "at": 33,
     "before": " end\n asset.slots=slots\nend",
     "after": " end\n return slots\nend\nlocal encodedSlots={}\nlocal lazySlots={__index=function(asset,key)\n if key~=\"slots\" then return nil end\n local slots=decodeSlots(encodedSlots[asset])\n asset.slots=slots\n encodedSlots[asset]=nil\n return slots\nend}\nfor _,asset in pairs(art.assets) do\n encodedSlots[asset]=asset.slots\n asset.slots=nil\n setmetatable(asset,lazySlots)\nend"
    }
   ]
  }
 ]
};

// Preserve earlier preflight receipts when they read the modified adapter itself.
const preflight = {
 "path": "tests/helpers/fork-preflight-source.mjs",
 "beforeSha256": "b16943254dfa3ada95c85ca8b3d90a88cff56a4f670311b5f0e1480c66b1aee3",
 "beforeBlob": "ad98167b44ccb439734fec00f26955b109a61057",
 "afterSha256": "eafaf6c283dccb4a8600fb889e263344535c72b48e5fb09a9ba12b6dd963ace6",
 "afterBlob": "fb9dc176dc120ebc943f07e27d811e2da308e100",
 "hunks": [
  {
   "at": 0,
   "before": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeIllustrationTestSource,beforeReleaseReplayCiSource} from './release-replay-continuations.mjs';",
   "after": "import {prePosix16ReceiptSource} from './posix15-shape-source-inverse.mjs';\nimport {beforeHotfixCapacityPreflightSource,beforeHotfixCapacitySource,hotfixCapacityChangedPaths,isHotfixCapacitySuccessor,uniformCapacityText} from './hotfix-v212-capacity-source.mjs';\nimport {beforeIllustrationTestSource,beforeReleaseReplayCiSource} from './release-replay-continuations.mjs';"
  },
  {
   "at": 79,
   "before": " 'd3f739fafbf65fab9015fef7bbf37b08aebd9669fa38df56b38d2bc00a4deb07','ee9f461337e8ae4c84735f0b5461f2be643ef5cd');\nconst beforeCapacitySource=(path,source)=>capacity.project(path,capacitySuccessor.project(path,source));\nfunction assertCapacitySources(read){\n const inputs=Object.keys(capacity.files).map(path=>[path,read(path,'utf8')]);\n const isCurrent=([path,source])=>beforeCapacitySource(path,source)!==source;\n if(!inputs.some(isCurrent))return false;",
   "after": " 'd3f739fafbf65fab9015fef7bbf37b08aebd9669fa38df56b38d2bc00a4deb07','ee9f461337e8ae4c84735f0b5461f2be643ef5cd');\nconst currentHotfixCapacity='current-hotfix-v2.1.2';\nconst legacyCapacity='historical-release';\nfunction beforeCapacitySource(path,source){\n return capacity.project(path,capacitySuccessor.project(path,beforeHotfixCapacitySource(path,source)));\n}\nfunction assertCapacitySources(read,admission){\n assert([currentHotfixCapacity,legacyCapacity].includes(admission),'known Release capacity admission');\n const inputs=Object.keys(capacity.files).map(path=>[path,read(path,'utf8')]);\n const isCurrent=([path,source])=>beforeCapacitySource(path,source)!==source;\n // Explicit current mode may never fall into the historical all-predecessor\n // path, even if every hotfix source was replaced before the first read.\n const hotfix=admission===currentHotfixCapacity||inputs.some(([path,source])=>isHotfixCapacitySuccessor(path,source));\n if(hotfix){\n  const observed=new Map();\n  for(const [path,source] of inputs){\n   const lf=uniformCapacityText(source),after=capacitySuccessor.files[path]?.after;\n   const exact=hotfixCapacityChangedPaths.includes(path)?isHotfixCapacitySuccessor(path,source):\n    lf!==null&&after&&hash(lf)===after.sha256&&blob(lf)===after.gitBlob;\n   assert(exact&&isCurrent([path,source]),'fresh Release capacity source: '+path);\n   observed.set(path,lf);\n  }\n  return observed;\n }\n // Frozen callers deliberately inject predecessor views. Preserve the original\n // legacy decision and reread semantics when no hotfix owner is present.\n if(!inputs.some(isCurrent))return false;"
  },
  {
   "at": 108,
   "before": "}\nfunction beforeCapacityRead(read,requireCurrent=false){\n return (path,encoding)=>{\n  const source=read(path,encoding),prior=beforeCapacitySource(path,source);\n  if(requireCurrent&&Object.hasOwn(capacity.files,path))assert.notEqual(prior,source,'fresh Release capacity source: '+path);\n  return prior;\n };\n}",
   "after": "}\nfunction beforeCapacityRead(read,guard=false){\n return (path,encoding)=>{\n  const source=read(path,encoding),prior=beforeCapacitySource(path,source);\n  if(guard&&Object.hasOwn(capacity.files,path))assert(prior!==source&&\n    (guard===true||uniformCapacityText(source)===guard.get(path)), 'fresh Release capacity source: '+path);\n  return prior;\n };\n}\n\nexport function releaseCapacityPriorRead(read=readFileSync,{admission=legacyCapacity}={}){\n const guard=assertCapacitySources(read,admission);\n return beforeCapacityRead(shopEntryPreflightRead(read),guard);\n}"
  },
  {
   "at": 310,
   "before": "function beforeReleaseUiBuildSource(path,source){\n source=beforeCheckoutStorageSource(path,source);\n if(path==='tests/build-ui-input-protection.test.mjs'&&typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))==='350b6053009eb11736bca1646c4193d15413e7a3d3971ac7de55250f78d01138'){",
   "after": "function beforeReleaseUiBuildSource(path,source){\n source=beforeCheckoutStorageSource(path,beforeHotfixCapacityPreflightSource(path,source));\n if(path==='tests/build-ui-input-protection.test.mjs'&&typeof source==='string'&&!source.includes('\\r\\r\\n')&&hash(normalize(source))==='350b6053009eb11736bca1646c4193d15413e7a3d3971ac7de55250f78d01138'){"
  },
  {
   "at": 520,
   "before": "}\nexport function assertIntegrationSuccessorsCurrent(read=readFileSync){\n const originalRead=read;",
   "after": "}\nexport function assertIntegrationSuccessorsCurrent(read=readFileSync,{capacityAdmission=legacyCapacity}={}){\n const originalRead=read;"
  },
  {
   "at": 524,
   "before": " read=releaseRewardDisplayPriorRead((path,...args)=>beforeCharacterSelectionSource(path,prior(path,...args)));\n const requireCurrent=assertCapacitySources(read);\n read=beforeCapacityRead(shopEntryPreflightRead(read),requireCurrent);\n assertRefinedReleaseSourcesCurrent(read);",
   "after": " read=releaseRewardDisplayPriorRead((path,...args)=>beforeCharacterSelectionSource(path,prior(path,...args)));\n read=releaseCapacityPriorRead(read,{admission:capacityAdmission});\n assertRefinedReleaseSourcesCurrent(read);"
  },
  {
   "at": 538,
   "before": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,source);\n source=beforeCharacterSelectionSource(path,source);",
   "after": " if(Object.hasOwn(Object.prototype,path))return source;\n source=prePosix16ReceiptSource(path,beforeHotfixCapacityPreflightSource(path,source));\n source=beforeCharacterSelectionSource(path,source);"
  }
 ]
};

export function uniformCapacityText(source){
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
}
const sha256=source=>createHash('sha256').update(source).digest('hex');
const gitBlob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const exact=(source,sha,blob)=>sha256(source)===sha&&gitBlob(source)===blob;
function project(path,source,chain){
 if(!chain)return source;
 const lf=uniformCapacityText(source),entry=chain[0];
 if(lf===null||!exact(lf,entry.afterSha256,entry.afterBlob))return source;
 let prior=lf;
 for(const step of chain){
  assert(exact(prior,step.afterSha256,step.afterBlob),'complete hotfix capacity continuation: '+path);
  prior=restoreExactFixtureHunks(step,path,prior);
  assert(exact(prior,step.beforeSha256,step.beforeBlob),'exact hotfix capacity predecessor: '+path);
 }
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}
export const hotfixCapacityChangedPaths=Object.freeze(Object.keys(bindings));
export const hotfixCapacityCurrentDiscriminators=Object.freeze(Object.keys(approvedBuildSuccessors));
export function isHotfixCapacitySuccessor(path,source){
 if(!Object.hasOwn(bindings,path))return false;
 const raw=uniformCapacityText(source),successor=approvedBuildSuccessors[path];
 if(successor&&(raw===null||!exact(raw,successor.after.sha256,successor.after.gitBlob)))return false;
 const lf=uniformCapacityText(priorBuildSource(path,source)),entry=bindings[path][0];
 return lf!==null&&exact(lf,entry.afterSha256,entry.afterBlob);
}
export function beforeHotfixCapacitySource(path,source){
 return project(path,priorBuildSource(path,source),Object.hasOwn(bindings,path)?bindings[path]:null);
}
export function beforeHotfixCapacityPreflightSource(path,source){
 return path===preflight.path?project(path,source,[preflight]):source;
}
