// Existing media and native state evidence: exact manifest-only LFS I/O.
import assert from 'node:assert/strict';
import {copyFileSync, mkdirSync, readFileSync, lstatSync, realpathSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve, relative, isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {lfsArguments,lfsEnvironment,prepareRuntimePreviews,runtimePreviewPaths,runtimePreviewObjects} from './ci-reviewed-lfs.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=JSON.parse(readFileSync(new URL('../config/ci-media-lfs.json',import.meta.url)));
assert.equal(manifest.schemaVersion,1);
const groups=Object.values(manifest).filter(value=>Array.isArray(value?.files));
export const helperArchiveFiles=manifest.helperExtension.files;
const mediaMap=new Map();
const unique=new Map();
for(const row of [...manifest.files,...groups.flatMap(group=>group.files)]){
 assert(typeof row.path==='string'&&!isAbsolute(row.path)&&!/[\\\s,:*?\[\]\0]/u.test(row.path)&&row.path.split('/').every(part=>part&&part!=='.'&&part!=='..'),'exact safe media path');
 assert(/^[0-9a-f]{64}$/.test(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>0,'exact media identity');
 assert(row.oldBinaryGitBlobs.length>0&&row.oldBinaryGitBlobs.every(id=>/^[0-9a-f]{40}$/.test(id))&&typeof row.category==='string','original media provenance');
 const prior=mediaMap.get(row.path);
 if(prior){
  const {sourceCommit:priorSource,...priorIdentity}=prior;
  const {sourceCommit:rowSource,...identity}=row;
  assert.deepEqual(identity,priorIdentity,'consistent media identity for '+row.path);
 }else mediaMap.set(row.path,Object.freeze({...row,oldBinaryGitBlobs:Object.freeze(row.oldBinaryGitBlobs)}));
 if(unique.has(row.sha256))assert.equal(unique.get(row.sha256),row.bytes,'consistent object size');
 unique.set(row.sha256,row.bytes);
}
export const mediaFiles=Object.freeze([...mediaMap.values()]);
export const mediaByPath=Object.freeze({has:path=>mediaMap.has(path),get:path=>mediaMap.get(path)});
const payloadBytes=[...unique.values()].reduce((sum,size)=>sum+size,0);
export const mediaPointer=row=>Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${row.sha256}\nsize ${row.bytes}\n`);
export function validateMediaPointers(pointers){
 assert.equal(pointers.size,mediaFiles.length,'complete media pointer inventory');
 for(const row of mediaFiles)assert(Buffer.isBuffer(pointers.get(row.path))&&pointers.get(row.path).equals(mediaPointer(row)),'exact frozen media index pointer: '+row.path);
 return {files:mediaFiles.length,objects:unique.size,bytes:payloadBytes};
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
 return {files:mediaFiles.length,objects:unique.size,bytes:payloadBytes};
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
