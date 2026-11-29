// Proposal facade: the original epoch module and its oracle are byte-for-byte frozen.
export * from './epochs/develop/tests/helpers/relic-query-source-inverse.mjs';
import { preRelicQuerySource as original } from './epochs/develop/tests/helpers/relic-query-source-inverse.mjs';
import {sourceEpoch} from './combined-epoch/source-epoch.mjs';
import {v212CurrentSourceEpoch} from './v212-historical-source.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const currentDefault=v212CurrentSourceEpoch({...sourceEpoch,preCombinedSource(path,source,{readSource}){
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'develop',readSource});
 return original(path,projected,{readSource:owner=>sourceEpoch.proof.targets.develop.files[owner]?.source??null});
}},{sourceRoot:fileURLToPath(new URL('../../',import.meta.url))});
export function preRelicQuerySource(path,source,{readSource=live}={}){
 readSource=readers.get(readSource)??readSource;
 // Explicit readers retain the original immutable epoch. Only this exact
 // module-local default admits the actual runtime through the fresh full gate.
 if(readSource===live){
  const previous=currentDefault.preCombinedSource(path,source,{target:'develop',readSource});
  if(previous!==source)return previous;
 }
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'develop',readSource});
 return original(path,projected,{readSource:(typeof readSource==='function'?sourceEpoch.combinedReader(readSource,'develop'):readSource)});
}
const readers=new WeakMap();
export function relicQueryReader(readSource=live){
 if(readers.has(readSource))return readSource;
 const reader=path=>preRelicQuerySource(path,readSource(path),{readSource});
 readers.set(reader,readSource);return reader;
}
