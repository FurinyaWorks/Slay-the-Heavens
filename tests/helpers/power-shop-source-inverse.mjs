// Proposal facade: the original epoch module and its oracle are byte-for-byte frozen.
export * from './epochs/powerShop/tests/helpers/power-shop-source-inverse.mjs';
import { prePowerShopSource as original } from './epochs/powerShop/tests/helpers/power-shop-source-inverse.mjs';
import {sourceEpoch} from './combined-epoch/source-epoch.mjs';
import {v212CurrentSourceEpoch} from './v212-historical-source.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const live=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const currentDefault=v212CurrentSourceEpoch({...sourceEpoch,preCombinedSource(path,source,{readSource}){
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'powerShop',readSource});
 return original(path,projected,{readSource:owner=>sourceEpoch.proof.targets.powerShop.files[owner]?.source??null});
}},{sourceRoot:fileURLToPath(new URL('../../',import.meta.url))});
export function prePowerShopSource(path,source,{readSource=live}={}){
 if(readSource===live){
  const previous=currentDefault.preCombinedSource(path,source,{target:'powerShop',readSource});
  if(previous!==source)return previous;
 }
 const projected=sourceEpoch.preCombinedSource(path,source,{target:'powerShop',readSource});
 return original(path,projected,{readSource:(typeof readSource==='function'?sourceEpoch.combinedReader(readSource,'powerShop'):readSource)});
}
