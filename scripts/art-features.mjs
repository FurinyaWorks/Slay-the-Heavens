import {officialAssetsFromReceipt,officialAssetsProfile,refinedReleaseMonsterArtFromReceipt} from './official-assets-profile.mjs';
import {uiProfileFlagsFromReceipt} from './ui-profile.mjs';
import {prepareMonsterArt} from './monster-art.mjs';
import {prepareRefinedReleaseMonsterArt,refinedReleaseMonsterRegistry} from './refined-release-monsters.mjs';
import {portraitInventory,portraitRuntimeInputs} from './official-portraits.mjs';
import {lightweightInventory,lightweightProfile} from './lightweight-2d-profile.mjs';
import {v25ChromeFromReceipt,v25CardAssetsFromReceipt,v25UiMasksFromReceipt,validateV25TextureReceipt} from './v25-profile.mjs';
import {transparentCardIconsPath,defectTransparentCardIconsPath,transparentCardIconsProfile} from './art/transparent-card-icons.mjs';
// Candidate-local developer flags. Never player settings or a remote service.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
export const artFeatureKeys=Object.freeze(['cards','menuBackground','selectionAvatar','battlePortrait','monsters']);
const cliKeys=['cards','menu-background','selection-avatar','battle-portrait','monsters'];
export const artFeatureModule='abyss_art_features';
export function normalizeArtFeatures(overrides={}) {
 if(!overrides||typeof overrides!=='object'||Array.isArray(overrides)||![Object.prototype,null].includes(Object.getPrototypeOf(overrides)))throw Error('Invalid art features: expected a boolean-key object');
 if(Reflect.ownKeys(overrides).some(key=>!artFeatureKeys.includes(key)||typeof overrides[key]!=='boolean'))throw Error('Invalid art feature: unknown key or non-boolean value');
 return Object.fromEntries(artFeatureKeys.map(key=>[key,overrides[key]??false]));
}
export function resolveArtFeatures({artFeatures,readyCardArt,nativeCardArt}={}) {
 const flags=normalizeArtFeatures(artFeatures);
 if(nativeCardArt!==undefined){
  if(!nativeCardArt||typeof nativeCardArt!=='object'||Array.isArray(nativeCardArt)
   ||Reflect.ownKeys(nativeCardArt).some(key=>!['registry','hosts','count'].includes(key)))throw Error('Invalid native art feature options');
  if(nativeCardArt.count!==undefined&&(![0,1,5,10].includes(nativeCardArt.count)||nativeCardArt.hosts!==undefined))throw Error('Invalid native art feature count/hosts');
  if(nativeCardArt.count!==0&&(nativeCardArt.registry===undefined||nativeCardArt.count===undefined&&!Array.isArray(nativeCardArt.hosts)))throw Error('Invalid native art feature registry/hosts');
 }

 if(readyCardArt!==undefined&&typeof readyCardArt!=='boolean')throw Error('Invalid art feature readyCardArt boolean');
 const legacyOff=readyCardArt===false||nativeCardArt?.count===0;
 const legacyOn=nativeCardArt!==undefined&&nativeCardArt?.count!==0;
 if(legacyOff&&(legacyOn||artFeatures?.cards===true)||legacyOn&&artFeatures?.cards===false)throw Error('Conflicting cards art feature options');
 if(legacyOn)flags.cards=true;
 if(legacyOff)flags.cards=false;
 return flags;
}
export function artFeatureArgs(argv) {
 const args=[],artFeatures={};
 for(const arg of argv) {
  if(!arg.startsWith('--art-')){args.push(arg);continue;}
  const match=/^--art-([a-z-]+)=(true|false)$/.exec(arg),index=match?cliKeys.indexOf(match[1]):-1;
  if(index<0)throw Error('Invalid art feature option: use a known --art-<category>=true|false');
  const key=artFeatureKeys[index];if(Object.hasOwn(artFeatures,key))throw Error('Duplicate art feature option: '+key);
  artFeatures[key]=match[2]==='true';
 }
 return {args,artFeatures};
}
// Defaults for explicit developer profiles. API/build-ui defaults stay off.
// Explicit artwork flags win, and legacy card-art switches keep deciding cards.
export const candidateArtDefaults=Object.freeze({cards:false,menuBackground:true,selectionAvatar:true,battlePortrait:true});
export function withCandidateArtDefaults(explicit={},{cardsDecided=false}={}) {
 const out={...explicit};
 for(const [key,value]of Object.entries(candidateArtDefaults))if(!Object.hasOwn(out,key)&&!(key==='cards'&&cardsDecided))out[key]=value;
 return out;
}
export function artFeatureBuildArgs(flags){const normalized=normalizeArtFeatures(flags);return artFeatureKeys.map((key,i)=>`--art-${cliKeys[i]}=${normalized[key]}`);}
export function artFeaturesSource(flags) {
 const values=normalizeArtFeatures(flags);
 return `-- Generated developer-controlled candidate configuration; rebuild to change.\nreturn {schemaVersion=2,flags={${artFeatureKeys.map(key=>`${key}=${values[key]}`).join(',')}}}\n`;
}
export function writeArtFeatures(directory,flags){const source=artFeaturesSource(flags);writeFileSync(join(directory,artFeatureModule+'.lua'),source);return source;}
export function artFeatureReceipt(flags) {
 const config={schemaVersion:2,flags:normalizeArtFeatures(flags)};
 return {...config,configSha256:createHash('sha256').update(JSON.stringify(config)).digest('hex')};
}
export function verifyArtFeatureReceipt(receipt) {
 if(!receipt||receipt.schemaVersion!==2||Reflect.ownKeys(receipt).some(k=>!['schemaVersion','flags','configSha256'].includes(k))
  ||!receipt.flags||Reflect.ownKeys(receipt.flags).length!==artFeatureKeys.length)throw Error('Invalid art feature receipt');
 const expected=artFeatureReceipt(receipt.flags);
 if(receipt.configSha256!==expected.configSha256)throw Error('Art feature receipt config digest mismatch');
 return expected.flags;
}
function validateRefinedReleaseMonsterReceipt(actual,deferExperimentalInventory){
 const expected={enabled:true,assetCount:42,bindingCount:42,allocation:'per-drawable-actor-instance'};
 const input=actual?.inputs?.[0];
 if(!actual||typeof actual!=='object'||Array.isArray(actual)
  ||Reflect.ownKeys(actual).some(key=>![...Object.keys(expected),'capacity','inputs'].includes(key))
  ||Object.entries(expected).some(([key,value])=>actual[key]!==value)
  ||!Number.isInteger(actual.capacity)||actual.capacity<1||actual.capacity>115
  ||!Array.isArray(actual.inputs)||actual.inputs.length!==1
  ||!input||typeof input!=='object'||Reflect.ownKeys(input).length!==3||input.path!==refinedReleaseMonsterRegistry
  ||typeof input.sha256!=='string'||!/^[a-f0-9]{64}$/.test(input.sha256)
  ||!Number.isSafeInteger(input.bytes)||input.bytes<1)
  throw Error('Refined release monster artwork receipt has invalid inventory');
 // Audit first checks the receipt shape, then reloads this module from the
 // receipt's pinned source snapshot for exact bytes and compiled geometry.
 if(deferExperimentalInventory)return;
 const bytes=readFileSync(new URL('../'+refinedReleaseMonsterRegistry,import.meta.url));
 if(bytes.length!==input.bytes||createHash('sha256').update(bytes).digest('hex')!==input.sha256)
  throw Error('Refined release monster artwork input differs from receipt');
 const art=prepareRefinedReleaseMonsterArt(JSON.parse(bytes));
 if(Object.keys(art.assets).length!==actual.assetCount||Object.keys(art.bindings).length!==actual.bindingCount
  ||art.poolCapacity!==actual.capacity||art.surfaceAllocation!==actual.allocation)
  throw Error('Refined release monster artwork inventory differs from receipt');
}
export function artBuildOptionsFromReceipt(receipt,{deferExperimentalInventory=false}={}) {
 validateV25TextureReceipt(receipt);
 const v25BattleChrome=v25ChromeFromReceipt(receipt);
 const v25CardAssets=v25CardAssetsFromReceipt(receipt);
 const v25UiMasks=v25UiMasksFromReceipt(receipt);
 const officialAssets=officialAssetsFromReceipt(receipt),refinedReleaseMonsterArt=refinedReleaseMonsterArtFromReceipt(receipt);
 const ineffaCharacter=uiProfileFlagsFromReceipt(receipt).ineffaCharacter;
 const flags=verifyArtFeatureReceipt(receipt?.artFeatures),native=receipt.nativeCardArt;
 const lightweight2d=receipt.experimentalProfile===lightweightProfile;
 if(receipt.experimentalProfile!==undefined&&!lightweight2d||lightweight2d&&(!flags.menuBackground||!flags.selectionAvatar||!flags.battlePortrait||flags.cards||flags.monsters))throw Error('Invalid experimental artwork profile');
 if(receipt.experimentalUi!==undefined&&(!lightweight2d||!['legacy-card-frames','flat-card-frames'].includes(receipt.experimentalUi)))throw Error('Invalid experimental UI profile');
 if(flags.cards!==Boolean(native||receipt.readyCardArt?.enabled===true)||native&&receipt.readyCardArt)
  throw Error('Card artwork receipt conflicts with art features');
 if(officialAssets&&flags.cards){
  const actual=receipt.readyCardArt;
  const halfIndex=actual?.halfImageTemplateIndex;
  const expectedCount=ineffaCharacter?150:75;
  if(actual?.renderProfile!==transparentCardIconsProfile||actual.transparentForeground!==true
   ||actual.assetCount!==expectedCount||!Array.isArray(actual.canvas)||actual.canvas[0]!==120||actual.canvas[1]!==82)
   throw Error('Official card artwork receipt must declare transparent 120x82 icons');
  if(!Number.isSafeInteger(halfIndex)||halfIndex<=0
   ||halfIndex===actual.imageTemplateIndex||halfIndex===actual.containerTemplateIndex
   ||(receipt.officialPortraits&&halfIndex!==receipt.officialPortraits.selectionHalfImageTemplateIndex))
   throw Error('Official card artwork receipt requires matching half-triangle template binding');
  const expectedPaths=ineffaCharacter?[transparentCardIconsPath,defectTransparentCardIconsPath]:[transparentCardIconsPath];
  if(!Array.isArray(actual.inputs)||actual.inputs.length!==expectedPaths.length
   ||expectedPaths.some((expected,i)=>typeof actual.inputs[i]?.path!=='string'
    ||actual.inputs[i].path.replaceAll('\\','/')!==expected
    ||typeof actual.inputs[i].sha256!=='string'||!/^[a-f0-9]{64}$/.test(actual.inputs[i].sha256)
    ||!Number.isSafeInteger(actual.inputs[i].bytes)||actual.inputs[i].bytes<1))
   throw Error('Official card artwork receipt inputs must bind the transparent 120x82 icons pack');
 }
 if(flags.monsters!==Boolean(receipt.nativeMonsterArt))throw Error('Monster artwork receipt conflicts with art features');
 if(refinedReleaseMonsterArt)validateRefinedReleaseMonsterReceipt(receipt.nativeMonsterArt,deferExperimentalInventory);
 else if(receipt.nativeMonsterArt){
  const actual=receipt.nativeMonsterArt;
  const registry=JSON.parse(readFileSync(new URL('../data/presentation/native-monster-art.json',import.meta.url),'utf8'));
  const art=prepareMonsterArt(registry);
  const records=[...art.sourceInputs.slice(0,2),...Object.values(art.additionalAssets??{}).flatMap(asset=>asset.sourceInputs)];
  const expected={enabled:true,assetCount:Object.keys(art.assets).length,bindingCount:Object.keys(art.bindings).length,
   capacity:art.poolCapacity,allocation:'per-drawable-actor-instance'};
  if(Reflect.ownKeys(actual).some(key=>![...Object.keys(expected),'inputs'].includes(key))
   ||Object.entries(expected).some(([key,value])=>actual[key]!==value)
   ||!Array.isArray(actual.inputs)||actual.inputs.length!==records.length
   ||records.some(record=>actual.inputs.filter(row=>row?.path===record.path&&row.sha256===record.sha256&&Number.isInteger(row.bytes)&&row.bytes>0).length!==1))
   throw Error('Monster artwork inventory differs from art features');
 }
 if(flags.menuBackground!==Boolean(receipt.officialBackground))throw Error('Background artwork receipt conflicts with art features');
 const portraitFlags=officialAssets?{...flags,cards:false}:flags;
 if((portraitFlags.selectionAvatar||portraitFlags.battlePortrait||portraitFlags.cards||portraitFlags.menuBackground)!==Boolean(receipt.officialPortraits))throw Error('Portrait artwork receipt conflicts with art features');
 if(receipt.officialPortraits){
  const actual=receipt.officialPortraits;
  const expected=lightweight2d?(deferExperimentalInventory?{renderProfile:lightweightProfile}:lightweightInventory()):portraitInventory(portraitFlags,{v25:v25BattleChrome,officialAssets:refinedReleaseMonsterArt||receipt.officialAssetsProfile===officialAssetsProfile});
  for(const [key,value]of Object.entries(expected))if(JSON.stringify(actual[key])!==JSON.stringify(value))throw Error('Portrait artwork inventory differs from art features: '+key);
  const paths=portraitRuntimeInputs({...portraitFlags,ineffaCharacter});
  if(!Array.isArray(actual.inputs)||actual.inputs.length!==paths.length||paths.some(path=>actual.inputs.filter(row=>
   typeof row?.path==='string'&&(row.path.replaceAll('\\','/')===path||row.path.replaceAll('\\','/').endsWith('/'+path))).length!==1))
   throw Error('Portrait artwork input inventory differs from art features');
 }

 if(native&&(typeof native.registry?.path!=='string'||!native.registry.path||!Array.isArray(native.hosts)||!native.hosts.length))throw Error('Invalid static card artwork receipt');
 return {artFeatures:flags,...(officialAssets?{officialAssets:true}:{}),...(refinedReleaseMonsterArt?{refinedReleaseMonsterArt:true}:{}),...(ineffaCharacter?{ineffaCharacter:true}:{}),...(receipt.toolchainIdentity?{toolchainIdentity:receipt.toolchainIdentity}:{}),...(v25CardAssets?{v25CardAssets}:{}),...(v25UiMasks?{v25UiMasks}:{}),...(v25BattleChrome?{v25BattleChrome:true}:{}),...(lightweight2d?{lightweight2d:true}:{}),...(receipt.experimentalUi==='legacy-card-frames'?{legacyCardFrames:true}:{}),...(native?{nativeCardArt:{registry:native.registry.path,hosts:[...native.hosts]}}:{})};
}
export function readArtFeatures(directory) {
 const source=readFileSync(join(directory,artFeatureModule+'.lua'),'utf8');
 const match=/return \{schemaVersion=2,flags=\{cards=(true|false),menuBackground=(true|false),selectionAvatar=(true|false),battlePortrait=(true|false),monsters=(true|false)\}\}\n$/.exec(source);
 if(!match)throw Error('Invalid generated art feature configuration');
 const flags=Object.fromEntries(artFeatureKeys.map((key,i)=>[key,match[i+1]==='true']));
 if(source!==artFeaturesSource(flags))throw Error('Noncanonical generated art feature configuration');
 return flags;
}
