import {preLuaTimeoutPolicySource} from './lua-timeout-policy-source-inverse.mjs';
import {preBetaSource,prepareBetaRetirement} from './beta-integration-source.mjs';
import {preDeckBrowseSource} from './deck-browse-source-inverse.mjs';
import {preAcceptedDevelopSource} from './delivery-source-composition.mjs';
import {preGameUiExtractionSource,gameUiExtractionReader} from './game-ui-extraction-source-inverse.mjs';
import {preCiHostTimingSource} from './ci-host-timing-source-inverse.mjs';
import {preCiWindowsShapeSource} from './ci-windows-shape-source-inverse.mjs';
import {preCiCompleteCalibrationSource} from './ci-complete-calibration-source-inverse.mjs';
// Exact test-only projection of the reviewed combined slice. Runtime never imports this.
import assert from 'node:assert/strict';
import {readFileSync,existsSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const bytes=readFileSync(new URL('../fixtures/pr372-integration-sources.json',import.meta.url),'utf8').replaceAll('\r\n','\n');
assert.equal(hash(bytes),'ea2f161779f99bc4f81c25c9087eeeb911951d52b5ff85bafec112b4c9e00995','complete combined source identity');
export const integrationSources=JSON.parse(bytes).sources;
export function preIntegrationSource(path,source,target='base',{readSource}={}){
 source=preLuaTimeoutPolicySource(path,source);
 source=preCiCompleteCalibrationSource(path,source);
 source=preCiHostTimingSource(path,source);
 source=preCiWindowsShapeSource(path,source);
 source=preGameUiExtractionSource(path,source,{readSource});
 readSource=gameUiExtractionReader(readSource);
 if(target==='feature379')return preBetaSource(path,source,target,{readSource});
 source=preBetaSource(path,source,'history',{readSource});
 source=preAcceptedDevelopSource(path,source,{readSource});
 source=preDeckBrowseSource(path,source);
 source=preAcceptedDevelopSource(path,source,{readSource});
 const binding=integrationSources[path];
 if(!binding||typeof source!=='string')return source;
 const normalized=source.replaceAll('\r\n','\n');
 if(hash(normalized)!==binding.sha256||!Object.hasOwn(binding.targets,target))return source;
 for(const [linked,b] of Object.entries(integrationSources)){
  if(linked.startsWith('src/lua/')&&b.targets.base?.absent===true){
   const current=preAcceptedDevelopSource(linked,readSource(linked),{readSource}).replaceAll('\r\n','\n');
   assert.equal(hash(current),b.sha256,'unreviewed combined linked module: '+linked);
  }
 }
 const prior=binding.targets[target];
 if(prior.absent)return null;
 const lines=normalized.split('\n');
 for(const h of [...prior.hunks].reverse()){
  assert.deepEqual(lines.slice(h.at,h.at+h.current.length),h.current,'exact combined source hunk: '+path);
  lines.splice(h.at,h.current.length,...h.prior);
 }
 const previous=lines.join('\n');
 assert.equal(hash(previous),prior.sha256,'complete target source: '+path);
 return previous;
}
export function prepareIntegrationRetirement(directory,{sourceRoot=process.cwd()}={}){
 const retireBeta=prepareBetaRetirement(directory,{sourceRoot});
 assert.notEqual(resolve(directory),resolve(sourceRoot),'integration retirement requires separate destination');
 const targets=[];
 for(const [path,b] of Object.entries(integrationSources)){
  if(!path.startsWith('src/lua/')||b.targets.base?.absent!==true)continue;
  const target=join(directory,path);if(!existsSync(target))continue;
  assert.equal(hash(preAcceptedDevelopSource(path,readFileSync(target,'utf8'),{readSource:p=>readFileSync(join(sourceRoot,p),'utf8')}).replaceAll('\r\n','\n')),b.sha256,'unreviewed integration module: '+path);targets.push(target);
 }
 return ()=>{prepareBetaRetirement(directory,{sourceRoot});retireBeta();for(const target of targets)if(existsSync(target))rmSync(target);};
}
