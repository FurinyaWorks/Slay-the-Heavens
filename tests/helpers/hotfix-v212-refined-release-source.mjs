// Exact frozen Hotfix provenance. Only the historical guard receives this read view.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const sha256=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
const evidence=readFileSync(new URL('./hotfix-v212-refined-release-source.json.gz',import.meta.url));
assert.equal(sha256(evidence),'b0f04d1c86b3bbe3d4d8f83a2dea18c19ece8c5438f5a7f94c48ff0320e60f32','exact Hotfix refined Release provenance');
const {schemaVersion,base,owners,unchanged,preflight}=JSON.parse(gunzipSync(evidence));
assert.equal(schemaVersion,1);
assert.equal(base,'9abb1f5075837d024dae5727600a03f401fee9be');
const paths=Object.keys(owners), companionPaths=Object.keys(unchanged);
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


function uniformText(source){
 if(typeof source!=='string')return null;
 const lf=source.replaceAll('\r\n','\n');
 return !lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))?lf:null;
}
const matches=(source,{sha256:sha,gitBlob})=>source!==null&&sha256(source)===sha&&blob(source)===gitBlob;
assert.deepEqual(audioPolicySuccessor.before,owners[audioPath][0].after,'audio policy predecessor matches the linked Hotfix cohort');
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
 // An old, unmodified detached view is still authenticated by the original guard.
 if(!requireCurrent&&!paths.some(path=>matches(uniformText(observed.get(path)),owners[path][0].after)))return read;
 const audioSteps=matches(uniformText(observed.get(audioPath)),audioPolicySuccessor.after)
  ?[audioPolicySuccessor,...owners[audioPath]]:owners[audioPath];
 for(const path of [...paths,...companionPaths]){
  if(missing.has(path))throw new Error('missing linked Hotfix refined Release owner: '+path,{cause:missing.get(path)});
  const identity=path===audioPath?audioSteps[0].after:Object.hasOwn(owners,path)?owners[path][0].after:unchanged[path];
  assert(matches(uniformText(observed.get(path)),identity),'fresh complete integration source: refined Release '+path);
 }
 return (path,encoding)=>{
  if(!observed.has(path))return read(path,encoding);
  const raw=rawRead(path,encoding);
  assert.equal(raw,observed.get(path),'Hotfix refined Release owner changed during reread: '+path);
  return Object.hasOwn(owners,path)?project(path,raw,path===audioPath?audioSteps:owners[path]):raw;
 };
}
