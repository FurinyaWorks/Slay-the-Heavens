// Exact frozen Hotfix provenance. Only the historical guard receives this read view.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {v212HistoricalProof} from './v212-historical-source.mjs';

const sha256=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const evidence=readFileSync(new URL('./hotfix-v212-refined-release-source.json.gz',import.meta.url));
assert.equal(sha256(evidence),'b0f04d1c86b3bbe3d4d8f83a2dea18c19ece8c5438f5a7f94c48ff0320e60f32','exact Hotfix refined Release provenance');
const {schemaVersion,base,owners,unchanged,preflight}=JSON.parse(gunzipSync(evidence));
assert.equal(schemaVersion,1);
assert.equal(base,'9abb1f5075837d024dae5727600a03f401fee9be');
const paths=Object.keys(owners), companionPaths=Object.keys(unchanged);
const currentCohort=v212HistoricalProof.historicalCheckpoints.refinedHotfix.files;
const currentCompanions=['scripts/native-candidate-preview.mjs'];
const currentPaths=[...paths,...companionPaths,...currentCompanions];
assert.deepEqual(Object.keys(currentCohort),[...currentPaths].sort(),'complete approved refined Hotfix cohort');
const currentChanged=Object.keys(currentCohort).filter(path=>currentCohort[path].before.sha256!==currentCohort[path].after.sha256);
assert.equal(paths.length,12);
assert.deepEqual(companionPaths,['src/lua/abyss_monster_surfaces.lua']);
const preflightPath='tests/helpers/fork-preflight-source.mjs';

// #1132 validates production policy before any audio/output staging. This
// exact successor is reversed only inside the immutable historical read view.
const audioPath='scripts/build-native-audio-game.mjs';
const audioPolicySuccessor=Object.freeze({
 "after": {
  "sha256": "b4b638d0abae36d7b87a101143e52b700f2a74c1be0ef0730aa2c4c93ada65bb",
  "gitBlob": "5cd12a35c3e17bb3eee672f81d99fbbb65c0852f"
 },
 "before": {
  "sha256": "df278e91ae74c1bbdfddf7a509654fc73e12188358b421ddc5282a34d508a5de",
  "gitBlob": "1469e51bcd1cd1b82220a4579a07cc550029f656"
 },
 "inverse": [
  [
   12,
   1,
   []
  ],
  [
   55,
   1,
   []
  ]
 ]
});


// #1148 added the five production browser template IDs to the local native mock.
// The live mock keeps them; only the older historical receipt receives the exact predecessor.
const nativeFixturePath='tests/helpers/native-toolchain-fixture.mjs';
const nativeFixtureSuccessor=Object.freeze({"after":{"sha256":"72d1beea3def376b09a782096c5884aaa470e8b57b330e4eb119fec1df06f8b0","gitBlob":"ddaa279af71e8e58236fdf670de7c3fb3f761fbf"},"before":{"sha256":"122a5f50447393074aeaa7ab3f4bda828b343436e85b53db1baf67f93869ec92","gitBlob":"be174c8cd830feb024be05590f31426aa0cc7b49"},"inverse":[[64,3,["  AbyssSelectionHalfTriangle:1073741852,AbyssBattlePileCard:1073741853,AbyssForgeCard:1073741854};"]]]});

function uniformText(source){
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
}
const matches=(source,{sha256:sha,gitBlob})=>source!==null&&sha256(source)===sha&&blob(source)===gitBlob;
assert.deepEqual(audioPolicySuccessor.before,owners[audioPath][0].after,'audio policy predecessor matches the linked Hotfix cohort');
assert.deepEqual(nativeFixtureSuccessor.before,owners[nativeFixturePath][0].after,'native fixture predecessor matches the linked Hotfix cohort');
const nativeFixtureSteps=[nativeFixtureSuccessor,...owners[nativeFixturePath]];
function inverse(path,source,step){
 assert(matches(source,step.after),'exact new Hotfix refined Release input: '+path);
 const lines=source.split('\n');
 let end=0;
 for(const [at,remove,prior]of step.inverse){
  assert(Number.isSafeInteger(at)&&Number.isSafeInteger(remove)&&at>=end&&remove>=0&&at+remove<=lines.length&&
   Array.isArray(prior)&&prior.every(line=>typeof line==='string'&&!line.includes('\n')&&!line.includes('\r')),
   'ordered Hotfix Release historical hunk: '+path);
  end=at+remove;
 }
 for(const [at,remove,prior]of [...step.inverse].reverse())lines.splice(at,remove,...prior);
 const result=lines.join('\n');
 assert(matches(result,step.before),'exact Hotfix refined Release predecessor: '+path);
 return result;
}
function project(path,source,steps){
 let lf=uniformText(source);
 assert(lf!==null,'uniform exact Hotfix refined Release input: '+path);
 const crlf=source!==lf;
 for(const step of steps)lf=inverse(path,lf,step);
 return crlf?lf.replaceAll('\n','\r\n'):lf;
}

export function beforeHotfixRefinedPreflightSource(path,source){
 if(path!==preflightPath||!matches(uniformText(source),preflight.after))return source;
 return project(path,source,[preflight]);
}

export function hotfixRefinedPriorRead(read,rawRead=read,requireCurrent=false){
 const observed=new Map();
 const missing=new Map();
 for(const path of [...paths,...companionPaths]){
  try{observed.set(path,rawRead(path,'utf8'));}catch(error){missing.set(path,error);}
 }
 // Admit the complete actual Git cohort before exposing any old source to the
 // unchanged historical guard. A new/old mixture cannot choose an older mode.
 const current=requireCurrent||currentChanged.some(path=>matches(uniformText(observed.get(path)),currentCohort[path].after));
 if(current)for(const path of currentCompanions){
  try{observed.set(path,rawRead(path,'utf8'));}catch(error){missing.set(path,error);}
 }
 const rawObserved=new Map(observed);
 const prior=(path,source)=>{
  if(!current)return source;
  const row=currentCohort[path],lf=uniformText(source);
  assert(matches(lf,row.after),'fresh complete integration source: refined Release '+path);
  return source===lf?row.before.source:row.before.source.replaceAll('\n','\r\n');
 };
 if(current){
  for(const path of currentPaths){
   if(missing.has(path))throw new Error('missing linked Hotfix refined Release owner: '+path,{cause:missing.get(path)});
   assert(matches(uniformText(observed.get(path)),currentCohort[path].after),'fresh complete integration source: refined Release '+path);
  }
  for(const path of currentPaths)observed.set(path,prior(path,observed.get(path)));
 }
 // An old, unmodified detached view is still authenticated by the original guard.
 if(!requireCurrent&&!paths.some(path=>matches(uniformText(observed.get(path)),path===nativeFixturePath?nativeFixtureSuccessor.after:owners[path][0].after)))return read;
 const audioSteps=matches(uniformText(observed.get(audioPath)),audioPolicySuccessor.after)
  ?[audioPolicySuccessor,...owners[audioPath]]:owners[audioPath];
 for(const path of [...paths,...companionPaths]){
  if(missing.has(path))throw new Error('missing linked Hotfix refined Release owner: '+path,{cause:missing.get(path)});
  const identity=path===audioPath?audioSteps[0].after:path===nativeFixturePath?nativeFixtureSteps[0].after:
   Object.hasOwn(owners,path)?owners[path][0].after:unchanged[path];
  assert(matches(uniformText(observed.get(path)),identity),'fresh complete integration source: refined Release '+path);
 }
 return (path,encoding)=>{
  if(!observed.has(path))return read(path,encoding);
  const raw=rawRead(path,encoding);
  assert.equal(raw,rawObserved.get(path),'Hotfix refined Release owner changed during reread: '+path);
  const input=prior(path,raw);
  return Object.hasOwn(owners,path)?project(path,input,path===audioPath?audioSteps:path===nativeFixturePath?nativeFixtureSteps:owners[path]):input;
 };
}
