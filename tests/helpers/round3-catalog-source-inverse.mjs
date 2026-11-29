// Proposal facade: the original epoch module and its oracle are byte-for-byte frozen.
export * from './epochs/develop/tests/helpers/round3-catalog-source-inverse.mjs';
import { preRound3CatalogSource as original } from './epochs/develop/tests/helpers/round3-catalog-source-inverse.mjs';
import {sourceEpoch} from './combined-epoch/source-epoch.mjs';
import {v212CurrentSourceEpoch,v212HistoricalProof} from './v212-historical-source.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const currentDefault=v212CurrentSourceEpoch({...sourceEpoch,preCombinedSource(path,source,{readSource}){
 return projectRound3(path,source,{readSource});
}},{sourceRoot:fileURLToPath(new URL('../../',import.meta.url))});
function unusedOriginalFacade(path,source,{readSource=live}={}){
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'develop',readSource});
 return original(path,projected,{readSource:sourceEpoch.combinedReader(readSource,'develop')});
}

import assert from 'node:assert/strict';
import {existsSync,realpathSync,rmSync,statSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {round3CatalogProof} from './epochs/develop/tests/helpers/round3-catalog-source-inverse.mjs';
import {preIntegrationSource as legacyIntegration} from './epochs/develop/tests/helpers/pr372-integration-source.mjs';
import {preNativeMonsterArtSource as legacyMonster} from './epochs/develop/tests/helpers/native-monster-art-source-inverse.mjs';
import {preRelicRound3CompositionSource as legacyComposition} from './epochs/develop/tests/helpers/relic-round3-composition.mjs';
import {preColorlessCatalogSource as originalColorless,prepareColorlessCatalogRetirement,colorlessCatalogSourceProof} from './epochs/colorless/tests/helpers/colorless-catalog-source-inverse.mjs';
import {preparePotionCallbackRetirement,potionCallbackSourceProof} from './epochs/potion/tests/helpers/potion-callback-source-inverse.mjs';
import {prepareActorPresenceRetirement,actorPresenceSourceProof} from './epochs/actor/tests/helpers/actor-presence-source-inverse.mjs';
const hash=s=>createHash('sha256').update(s.replaceAll('\r\n','\n')).digest('hex');
function projectRound3(path,source,{readSource=live}={}){
 source=sourceEpoch.preCombinedSource(path,source,{target:'develop',readSource});
 readSource=sourceEpoch.combinedReader(readSource,'develop');
 source=legacyIntegration(path,source,'base',{readSource});
 source=legacyMonster(path,source,{readSource});
 source=legacyComposition(path,source,'round3');
 const binding=round3CatalogProof.files[path];
 if(!binding||typeof source!=='string'||hash(source)!==binding.afterSha256)return source;
 const added='src/lua/abyss_combat_catalog.lua',linked=readSource(added);
 assert.equal(hash(linked),round3CatalogProof.files[added].afterSha256,'catalog linked module identity');
 if(path===added)return null;
 const lines=source.replaceAll('\r\n','\n').split('\n');
 for(const hunk of [...binding.hunks].reverse()){
  assert.deepEqual(lines.slice(hunk.at,hunk.at+hunk.after.length),hunk.after,'exact catalog inverse hunk');
  lines.splice(hunk.at,hunk.after.length,...hunk.before);
 }
 const previous=lines.join('\n');assert.equal(hash(previous),binding.beforeSha256,'complete pre-catalog identity');return previous;
}
const inside=(root,path)=>{const r=relative(root,path);return r!==''&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('../')&&!r.startsWith('..\\');};
const retirementOwners=[
 ['src/lua/abyss_colorless_catalog.lua','colorless',colorlessCatalogSourceProof,'unreviewed colorless catalog module destination'],
 ['src/lua/abyss_relic_potion_hooks.lua','potion',potionCallbackSourceProof,'unreviewed potion callback module destination'],
 ['src/lua/abyss_actor_presence.lua','actor',actorPresenceSourceProof,'unreviewed Actor presence module destination'],
 ['src/lua/abyss_combat_catalog.lua','colorless',round3CatalogProof,'complete retirement catalog identity'],
];
function prepareCurrentRound3Retirement(directory,sourceRoot){
 const destination=realpathSync.native(directory),source=realpathSync.native(sourceRoot);
 assert(destination!==source&&!inside(destination,source),'separate retirement destination');
 const raw=path=>readFileSync(join(source,path),'utf8'),current=v212CurrentSourceEpoch(sourceEpoch,{sourceRoot:source});
 const anchor='config/architecture.json',directoryIdentity=statSync(destination),initial=new Map();
 const validateRoot=()=>{
  const text=raw(anchor),lf=text.replaceAll('\r\n','\n');
  assert(text===lf||text===lf.replaceAll('\n','\r\n'),'current retirement source line endings');
  assert.equal(hash(text),v212HistoricalProof.currentRuntime[anchor].sha256,'current retirement source identity');
  assert.equal(current.preCombinedSource(anchor,text,{target:'colorless',readSource:raw}),sourceEpoch.proof.targets.colorless.files[anchor].source,'current retirement complete source admission');
 };
 const targets=preparing=>{
  validateRoot();
  assert.equal(realpathSync.native(directory),destination,'retirement destination changed');
  const directoryNow=statSync(destination);
  assert(directoryNow.dev===directoryIdentity.dev&&directoryNow.ino===directoryIdentity.ino,'retirement destination changed');
  const liveLua=realpathSync.native(join(source,'src/lua')),result=[];
  // Preserve the original prepare/cleanup error order, while validating every
  // destination before any deletion, including the no-catalog path.
  const ordered=preparing?retirementOwners:[retirementOwners.at(-1),...retirementOwners.slice(0,-1)];
  for(const row of ordered){
   const [path]=row,target=join(directory,path);
   if(!existsSync(target)){assert(preparing||!initial.has(path),'retirement target missing after preparation: '+path);continue;}
   const actual=realpathSync.native(target),now=statSync(actual),live=realpathSync.native(join(source,path)),liveStat=statSync(live);
   if(!preparing){const before=initial.get(path);assert(before&&before.actual===actual&&before.dev===now.dev&&before.ino===now.ino,'retirement target changed');}
   assert(inside(destination,actual)&&actual!==live&&!inside(liveLua,actual),'retirement target aliases live source');
   assert.equal(now.nlink,1,'retirement requires single link');
   assert(now.dev!==liveStat.dev||now.ino!==liveStat.ino,'retirement inode aliases live source');
   if(preparing)initial.set(path,{actual,dev:now.dev,ino:now.ino});
   result.push({row,actual});
  }
  for(const {row:[path,target,proof,message],actual}of result){
   const text=readFileSync(actual,'utf8'),canonical=sourceEpoch.proof.current[path]?.source;
   const projected=text.replaceAll('\r\n','\n')===canonical
    ?sourceEpoch.preCombinedSource(path,text,{target,readSource:owner=>sourceEpoch.proof.current[owner]?.source??null})
    :current.preCombinedSource(path,text,{target,readSource:raw});
   const previous=path==='src/lua/abyss_combat_catalog.lua'
    ?originalColorless(path,projected,{readSource:owner=>sourceEpoch.proof.targets.colorless.files[owner]?.source??null}):projected;
   assert.equal(hash(previous),proof.files[path].afterSha256,message);
  }
  validateRoot();return result.map(row=>row.actual);
 };
 targets(true);
 return ()=>{const verified=targets(false);for(const path of verified)rmSync(path);};
}
export function prepareRound3CatalogModuleRetirement(directory,{sourceRoot=process.cwd()}={}){
 const anchor=join(sourceRoot,'config/architecture.json');
 if(existsSync(anchor)&&hash(readFileSync(anchor,'utf8'))===v212HistoricalProof.currentRuntime['config/architecture.json'].sha256)
  return prepareCurrentRound3Retirement(directory,sourceRoot);
 const destination=realpathSync.native(directory),source=realpathSync.native(sourceRoot);
 assert(destination!==source&&!inside(destination,source),'separate retirement destination');
 // Capture all witness retirement closures now, including the no-catalog path.
 const extras=[prepareColorlessCatalogRetirement,preparePotionCallbackRetirement,prepareActorPresenceRetirement]
  .map(prepare=>prepare(directory,{sourceRoot}));
 const path='src/lua/abyss_combat_catalog.lua',target=join(directory,path),livePath=join(sourceRoot,path);
 const retireExtras=()=>{for(const retire of extras)retire();};
 if(!existsSync(target))return retireExtras;
 const actual=realpathSync.native(target),initial=statSync(actual),liveLua=realpathSync.native(join(sourceRoot,'src/lua'));
 const raw=p=>readFileSync(join(sourceRoot,p),'utf8');
 const check=()=>{
  assert.equal(realpathSync.native(directory),destination,'retirement destination changed');
  assert.equal(realpathSync.native(target),actual,'retirement target changed');
  const now=statSync(actual),liveStat=statSync(livePath);
  assert(inside(destination,actual)&&actual!==realpathSync.native(livePath)&&!inside(liveLua,actual),'retirement target aliases live source');
  assert.equal(now.dev,initial.dev);assert.equal(now.ino,initial.ino);assert.equal(now.nlink,1,'retirement requires single link');
  assert(now.dev!==liveStat.dev||now.ino!==liveStat.ino,'retirement inode aliases live source');
  const input=sourceEpoch.preCombinedSource(path,readFileSync(target,'utf8'),{target:'colorless',readSource:raw});
  const previous=originalColorless(path,input,{readSource:sourceEpoch.combinedReader(raw,'colorless')});
  assert.equal(hash(previous),round3CatalogProof.files[path].afterSha256,'complete retirement catalog identity');
 };
 check();return ()=>{check();retireExtras();rmSync(target);};
}

export function preRound3CatalogSource(path,source,{readSource=live}={}){
 if(readSource===live){
  const previous=currentDefault.preCombinedSource(path,source,{target:'develop',readSource});
  if(previous!==source)return previous;
 }
 return projectRound3(path,source,{readSource});
}
