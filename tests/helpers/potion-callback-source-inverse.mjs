// Proposal facade: the original epoch module and its oracle are byte-for-byte frozen.
export * from './epochs/potion/tests/helpers/potion-callback-source-inverse.mjs';
import { prePotionCallbackSource as original } from './epochs/potion/tests/helpers/potion-callback-source-inverse.mjs';
import {sourceEpoch} from './combined-epoch/source-epoch.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {exactSourceMatches,sourceConfigLayoutMatches} from './source-fingerprint.mjs';
const config='config/architecture.json';
// Potion Callback admits only primary-input layout for this exact #1080 owner.
const releaseConfig=Object.freeze({
 sha256:'4a622b868cadc22316cb7396ed31178bbe32ca58e15cbf6596f53cca4c755bf9',
 gitBlob:'7e5927ec6626673d9c06023bf1999b4ded03723d',
});
const releaseConfigTokens='c1ee54706a79c23ccfb712c291282a07203011e7f8c8551f0248aa370b33bbf3';
function exactReleaseConfig(raw){
 if(!exactSourceMatches(raw,releaseConfig))return false;
 const lf=raw.replaceAll('\r\n','\n');
 return raw===lf||raw===lf.replaceAll('\n','\r\n');
}
const live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
export function prePotionCallbackSource(path,source,{readSource=live}={}){
 readSource=readers.get(readSource)??readSource;
 if(path===config&&!exactReleaseConfig(source)&&sourceConfigLayoutMatches(source,releaseConfigTokens)){
  assert.equal(typeof readSource,'function','combined linked owner reader');
  const read=readSource;
  readSource=(owner,...args)=>{
   const raw=read(owner,...args);
   if(owner===config)assert(exactReleaseConfig(raw),'combined linked owner identity: '+config);
   return raw;
  };
  source=readSource(config);
 }
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'potion',readSource});
 return original(path,projected,{readSource:(typeof readSource==='function'?sourceEpoch.combinedReader(readSource,'potion'):readSource)});
}
const readers=new WeakMap();
export function potionCallbackReader(readSource=live){
 if(readers.has(readSource))return readSource;
 const reader=path=>prePotionCallbackSource(path,readSource(path),{readSource});
 readers.set(reader,readSource);return reader;
}
