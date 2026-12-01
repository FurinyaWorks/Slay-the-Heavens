// Existing media and native state evidence: exact manifest-only LFS I/O.
import assert from 'node:assert/strict';
import {copyFileSync, mkdirSync, readFileSync, lstatSync, realpathSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve, relative, isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {lfsArguments,lfsEnvironment,prepareRuntimePreviews,runtimePreviewPaths,runtimePreviewObjects} from './ci-reviewed-lfs.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync(new URL('../config/ci-media-lfs.json',import.meta.url));
assert.equal(hash(bytes),'ab0b40141201fef8b4137a12d2c96b32bd85021b19e164d8f3572e6381d268c0','exact media and evidence manifest');
const {nativeUiReplayExtension,...manifest}=JSON.parse(bytes);
assert.equal(hash(JSON.stringify(manifest,null,2)+'\n'),'2c8470c78d11cddfa0a33c234f624175636fa5f42fa2a9a558eb92425507ce00','complete pre-migration manifest');
assert.equal(manifest.schemaVersion,1);
const {productionBackflowExtension,checkoutExtension,replayArchiveExtension,...sharedManifest}=manifest;
assert.equal(hash(JSON.stringify({...sharedManifest,replayArchiveExtension},null,2)+'\n'),
 '80e6bae0a63426858864d5d13d50b86e7fa2369a4b89715b2f0d264b8068092e','complete develop replay contract');
assert.equal(hash(JSON.stringify({...sharedManifest,checkoutExtension},null,2)+'\n'),
 '0508e496bbe91cd11f9a81e7b1ff8064c6b8e935fd63d81ffaff718e60c9dcf8','exact checkout contract after TASK-116 review');
assert.equal(hash(JSON.stringify(sharedManifest,null,2)+'\n'),
 'a744f84701e638657569cf3211443adbace935c28435b2742ebc28b2a666e89d','complete pre-checkout media contract');
const original={...sharedManifest};delete original.evidenceExtension;delete original.archiveExtension;delete original.helperExtension;
assert.equal(hash(JSON.stringify(original,null,2)+'\n'),'732a8b8b64611a2a3f714bf41a7c2bc1f458b1a6f9dfb86f5d37d0dc0c3a715a','complete original media contract');
const freeze=row=>Object.freeze({...row,oldBinaryGitBlobs:Object.freeze(row.oldBinaryGitBlobs)});
export const originalMediaFiles=Object.freeze(manifest.files.map(freeze));
export const evidenceFiles=Object.freeze(manifest.evidenceExtension.files.map(freeze));
export const archiveFiles=Object.freeze(manifest.archiveExtension.files.map(freeze));
export const helperArchiveFiles=Object.freeze(manifest.helperExtension.files.map(freeze));
export const replayArchiveFiles=Object.freeze(manifest.replayArchiveExtension.files.map(freeze));
export const checkoutFiles=Object.freeze(checkoutExtension.files.map(freeze));
export const productionBackflowFiles=Object.freeze(productionBackflowExtension.files.map(freeze));
export const nativeUiReplayFiles=Object.freeze(nativeUiReplayExtension.files.map(freeze));
const replayByPath=new Map(replayArchiveFiles.map(row=>[row.path,row]));
const sharedReplayFiles=checkoutFiles.filter(row=>replayByPath.has(row.path));
for(const row of sharedReplayFiles){
 const {sourceCommit:publishedSource,...published}=row;
 const {sourceCommit:developSource,...develop}=replayByPath.get(row.path);
 assert.notEqual(publishedSource,developSource);
 assert.deepEqual(published,develop,'shared replay archive payload and provenance: '+row.path);
}
export const mediaFiles=Object.freeze([...originalMediaFiles,...evidenceFiles,...archiveFiles,...helperArchiveFiles,
 ...replayArchiveFiles,...checkoutFiles.filter(row=>!replayByPath.has(row.path)),...productionBackflowFiles,...nativeUiReplayFiles]);
const mediaMap=new Map(mediaFiles.map(row=>[row.path,row]));
export const mediaByPath=Object.freeze({size:mediaMap.size,has:path=>mediaMap.has(path),get:path=>mediaMap.get(path)});
export const maxMediaPayloadBytes=117369505;
export const maxEvidencePayloadBytes=37495268;
export const maxArchivePayloadBytes=6584075;
export const maxHelperArchivePayloadBytes=5435595;
export const maxReplayArchivePayloadBytes=20312962;
export const maxCheckoutPayloadBytes=26443831;
export const maxProductionBackflowPayloadBytes=11402323;
const maxNativeUiReplayPayloadBytes=2974415;
const sharedReplayPayloadBytes=18767343;
assert.equal(manifest.maxPayloadBytes,maxMediaPayloadBytes);
assert.equal(manifest.evidenceExtension.maxPayloadBytes,maxEvidencePayloadBytes);
assert.equal(manifest.evidenceExtension.sourceCommit,'f34723b6d54b6153de8a333a8abcc77884737f8f');
assert.equal(evidenceFiles.length,76);
assert.equal(manifest.archiveExtension.sourceCommit,'9f2f44e4c79789fbcb64a515938765dbc240f830');
assert.equal(manifest.archiveExtension.maxPayloadBytes,maxArchivePayloadBytes);
assert.deepEqual(archiveFiles.map(row=>row.path),['docs/evidence/m7-reward-query-cards-graph-20261107.jsonl.gz','docs/evidence/m9-ci-20261103/raw-ci.json.gz','docs/evidence/pr621-deck-sort-20261111/validation.tar.gz']);
assert.equal(manifest.helperExtension.sourceCommit,'dfd45d6ce3f466592700aea94d224b4c660be960');
assert.equal(manifest.helperExtension.maxPayloadBytes,maxHelperArchivePayloadBytes);
assert.deepEqual(helperArchiveFiles.map(row=>row.path),['tests/helpers/closeout-ci-source.json.gz','tests/helpers/release-source-epoch.json.gz']);
assert.equal(manifest.replayArchiveExtension.sourceCommit,'00229683d0d38660c98ced2f4a41e89d84fc5e4e');
assert.equal(manifest.replayArchiveExtension.maxPayloadBytes,maxReplayArchivePayloadBytes);
assert.deepEqual(replayArchiveFiles.map(row=>row.path),[
 'tests/fixtures/integration-ci-epochs.json.gz',
 'tests/fixtures/pr323-historical-fixtures.json.gz',
 'tests/helpers/closeout-source-epoch.json.gz',
 'tests/helpers/component-ui-source-epoch.json.gz',
 'tests/helpers/integrated-ci-source.json.gz',
 'tests/helpers/rebased-release-source.json.gz',
 'tests/helpers/sts-style-prior-runtime.json.gz',
]);
assert.equal(checkoutExtension.sourceCommit,'6492e8dccbcf847a0eba7ad3995da50257032e08');
assert.equal(checkoutExtension.maxPayloadBytes,maxCheckoutPayloadBytes);
assert.equal(checkoutFiles.length,13);
assert(checkoutFiles.every(row=>/^(?:(?:docs|experiments)\/.+\.(?:gz|png)|tests\/(?:fixtures|helpers)\/.+\.json\.gz)$/.test(row.path)
 &&row.sourceCommit===checkoutExtension.sourceCommit),'exact published checkout paths and provenance');
assert.equal(productionBackflowExtension.sourceCommit,'d96c9f0d7958148ec1bb027f14a3214da81d06b4');
assert.equal(productionBackflowExtension.maxPayloadBytes,maxProductionBackflowPayloadBytes);
assert.equal(productionBackflowFiles.length,55);
assert(productionBackflowFiles.every(row=>/^docs\/evidence\/.+\.(gz|xz|png)$/.test(row.path)
 &&row.sourceCommit===productionBackflowExtension.sourceCommit),'exact production evidence paths and provenance');
assert.equal(nativeUiReplayExtension.sourceCommit,'3a061a76b5eb917ac0f4213c01a9cbafd28d1824');
assert.equal(nativeUiReplayExtension.maxPayloadBytes,maxNativeUiReplayPayloadBytes);
assert.deepEqual(nativeUiReplayFiles.map(row=>row.path),['sdk-A','sdk-diff','sdk-tween'].map(name=>'docs/evidence/native-ui-ab-20261111/'+name+'.json.gz'));
assert(nativeUiReplayFiles.every(row=>row.sourceCommit===nativeUiReplayExtension.sourceCommit));
assert.equal(mediaByPath.size,mediaFiles.length);
const unique=new Map();
for(const row of mediaFiles){
 assert(typeof row.path==='string'&&!isAbsolute(row.path)&&!/[\\\s,:*?\[\]\0]/u.test(row.path)&&row.path.split('/').every(p=>p!=='.'&&p!=='..'&&p!==''),'exact safe media path');
 const scoped=evidenceFiles.includes(row)?/^docs\/evidence\/.+\.json\.gz$/.test(row.path)&&row.sourceCommit===manifest.evidenceExtension.sourceCommit
  :archiveFiles.includes(row)?row.sourceCommit===manifest.archiveExtension.sourceCommit
  :helperArchiveFiles.includes(row)?row.sourceCommit===manifest.helperExtension.sourceCommit
  :replayArchiveFiles.includes(row)?row.sourceCommit===replayArchiveExtension.sourceCommit
  :checkoutFiles.includes(row)||productionBackflowFiles.includes(row)||nativeUiReplayFiles.includes(row)||/\.(png|jpe?g|gif)$/i.test(row.path);
 assert(scoped&&/^[0-9a-f]{64}$/.test(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>0);
 assert(row.oldBinaryGitBlobs.length>0&&row.oldBinaryGitBlobs.every(id=>/^[0-9a-f]{40}$/.test(id))&&typeof row.category==='string');
 if(unique.has(row.sha256))assert.equal(unique.get(row.sha256),row.bytes);unique.set(row.sha256,row.bytes);
}
const payload=rows=>[...new Map(rows.map(row=>[row.sha256,row.bytes])).values()].reduce((a,b)=>a+b,0);
assert.equal(payload(originalMediaFiles),maxMediaPayloadBytes,'distinct original media payload');
assert.equal(new Set(evidenceFiles.map(row=>row.sha256)).size,58);
assert.equal(payload(evidenceFiles),maxEvidencePayloadBytes,'distinct exact evidence payload');
assert.equal(payload(archiveFiles),maxArchivePayloadBytes,'distinct exact existing history payload');
assert.equal(payload(helperArchiveFiles),maxHelperArchivePayloadBytes,'distinct exact existing helper history payload');
assert.equal(payload(replayArchiveFiles),maxReplayArchivePayloadBytes,'distinct exact existing replay archive payload');
assert.equal(payload(checkoutFiles),maxCheckoutPayloadBytes,'distinct exact checkout payload');
assert.equal(payload(productionBackflowFiles),maxProductionBackflowPayloadBytes,'distinct exact production evidence payload');
assert.equal(payload(nativeUiReplayFiles),maxNativeUiReplayPayloadBytes,'distinct native UI replay payload');
assert.equal(payload(sharedReplayFiles),sharedReplayPayloadBytes,'shared replay and checkout payload');
const maxStoragePayloadBytes=maxMediaPayloadBytes+maxEvidencePayloadBytes+maxArchivePayloadBytes+maxHelperArchivePayloadBytes
 +maxReplayArchivePayloadBytes+maxCheckoutPayloadBytes-sharedReplayPayloadBytes+maxProductionBackflowPayloadBytes+maxNativeUiReplayPayloadBytes;
assert.equal([...unique.values()].reduce((a,b)=>a+b,0),maxStoragePayloadBytes,'distinct exact storage payload');
export const mediaPointer=row=>Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${row.sha256}\nsize ${row.bytes}\n`);
export function validateMediaPointers(pointers){
 assert.equal(pointers.size,mediaFiles.length,'complete media pointer inventory');
 for(const row of mediaFiles)assert(Buffer.isBuffer(pointers.get(row.path))&&pointers.get(row.path).equals(mediaPointer(row)),'exact frozen media index pointer: '+row.path);
 return {files:mediaFiles.length,objects:unique.size,bytes:maxStoragePayloadBytes};
}
export function validateMediaIndex(root,env=process.env){
 const staged=spawnSync('git',['ls-files','--stage','-z'],{cwd:root,env:lfsEnvironment({...env,CI_LFS_TOKEN:''}),windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});
 assert(!staged.error&&staged.status===0,'complete media index modes');
 const modes=new Map();
 for(const line of staged.stdout.toString('utf8').split('\0').filter(Boolean)){
  const match=/^(\d+) [0-9a-f]{40} ([0-3])\t(.+)$/.exec(line);assert(match,'ordinary staged entry');
  if(mediaByPath.has(match[3])){assert.equal(match[2],'0','no conflicted media pointer');assert(!modes.has(match[3]),'one media pointer stage');modes.set(match[3],match[1]);}
 }
 for(const row of mediaFiles)assert.equal(modes.get(row.path),'100644','ordinary media index mode: '+row.path);
 const result=spawnSync('git',['cat-file','--batch'],{cwd:root,env:lfsEnvironment({...env,CI_LFS_TOKEN:''}),
  input:mediaFiles.map(row=>':'+row.path+'\n').join(''),windowsHide:true,timeout:30000,maxBuffer:1024*1024});
 if(result.error||result.status!==0)throw Error('Cannot read complete media index pointers');
 const output=result.stdout;let offset=0;const pointers=new Map();
 for(const row of mediaFiles){
  const end=output.indexOf(10,offset);assert(end>=0,'complete media object header');
  const match=/^[0-9a-f]{40} blob ([0-9]+)$/.exec(output.subarray(offset,end).toString());assert(match&&Number(match[1])<=200,'small media pointer blob: '+row.path);
  const length=Number(match[1]);offset=end+1;pointers.set(row.path,output.subarray(offset,offset+length));offset+=length;assert.equal(output[offset++],10);
 }
 assert.equal(offset,output.length);validateMediaPointers(pointers);
}
function mediaPath(root,row){
 const path=resolve(root,row.path),rel=relative(root,path);
 assert(rel&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../')&&!rel.startsWith('..\\'),'media stays inside checkout');
 const stat=lstatSync(path);assert(stat.isFile()&&!stat.isSymbolicLink(),'media must be a regular checkout file: '+row.path);
 assert.equal(realpathSync.native(path),path,'media cannot alias another destination');return path;
}
export function verifyMediaAssets(root){
 for(const row of mediaFiles){const data=readFileSync(mediaPath(root,row));assert.equal(data.length,row.bytes,'exact media size: '+row.path);assert.equal(hash(data),row.sha256,'complete media bytes: '+row.path);}
 return {files:mediaFiles.length,objects:unique.size,bytes:maxStoragePayloadBytes};
}
function bundleMedia(root, directory, env){
 root=realpathSync.native(root);
 const result=prepareMediaAssets({root,env});
 const runtimePreviews=prepareRuntimePreviews({root,needed:true,env});
 mkdirSync(directory);
 const pathsByOid=new Map(mediaFiles.map(row=>[row.sha256,row.path]));
 for(const [index,path] of runtimePreviewPaths.entries()){
  const [oid]=runtimePreviewObjects[index];
  pathsByOid.set(oid,path);
 }
 for(const [oid,path] of pathsByOid)copyFileSync(mediaPath(root,{path}),resolve(directory,oid));
 return {...result,runtimePreviews};
}

function restoreMediaBundle(root, directory, needed){
 const bundle=realpathSync.native(directory);
 for(const path of needed){
  const row=mediaByPath.get(path);
  const source=resolve(bundle,row.sha256);
  const info=lstatSync(source);
  assert(info.isFile()&&!info.isSymbolicLink()&&info.size===row.bytes,'exact bundled media object: '+path);
  const data=readFileSync(source);
  assert.equal(hash(data),row.sha256,'complete bundled media bytes: '+path);
  writeFileSync(mediaPath(root,row),data);
 }
 return {status:'restored',...verifyMediaAssets(root)};
}

export function prepareMediaAssets({root=process.cwd(),env=process.env}={}){
 root=realpathSync.native(root);validateMediaIndex(root,env);
 const needed=[];
 for(const row of mediaFiles){const data=readFileSync(mediaPath(root,row));if(data.equals(mediaPointer(row)))needed.push(row.path);else{assert.equal(data.length,row.bytes,'changed media size');assert.equal(hash(data),row.sha256,'changed media content: '+row.path);}}
 if(!needed.length)return {status:'cached',...verifyMediaAssets(root)};
 if(env.CI_MEDIA_BUNDLE)return restoreMediaBundle(root,env.CI_MEDIA_BUNDLE,needed);
 const batches=[];let batch=[],length=0;
 for(const path of needed){if(length+path.length+1>12000){batches.push(batch);batch=[];length=0;}batch.push(path);length+=path.length+1;}if(batch.length)batches.push(batch);
 const deadline=Date.now()+90000;
 for(const paths of batches){
  const remaining=deadline-Date.now();assert(remaining>0,'bounded media preparation deadline');
  const prefix=lfsArguments.slice(0,lfsArguments.indexOf('--include'));
  const result=spawnSync('git',[...prefix,'--include',paths.join(','),'--exclude',''],{cwd:root,env:lfsEnvironment(env),windowsHide:true,timeout:remaining,maxBuffer:1024*1024});
  if(result.error||result.status!==0)throw Error('Exact existing media LFS materialization failed; no verified media result');
 }
 return {status:'materialized',...verifyMediaAssets(root)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [option,directory]=process.argv.slice(2);
  assert(process.argv.length===2||process.argv.length===4&&option==='--bundle'&&directory,'expected --bundle <directory> or no arguments');
  const result=option==='--bundle'?bundleMedia(process.cwd(),directory,process.env):prepareMediaAssets();
  console.log(JSON.stringify(result));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
