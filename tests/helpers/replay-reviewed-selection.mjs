import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,copyFileSync,cpSync,symlinkSync,realpathSync,readdirSync} from 'node:fs';
import {join,dirname,resolve,relative,isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {sourceEpoch} from './closeout-source-epoch.mjs';
import {integratedCiProof,assertIntegratedCurrent} from './integrated-ci-source.mjs';
import {beforeCurrentProductionSource} from './character-preparation-source.mjs';
import {historicalReleaseBuildInput} from './fork-preflight-source.mjs';
import {stsStylePriorRuntime} from './sts-style-prior-runtime.mjs';
import {stageReleaseReplayDependencies} from './release-selection-replay-dependencies.mjs';
import {beforeCharacterSelectionSource} from './sts1-menu-ci-source.mjs';
import {v212HistoricalProof,beforeV212HistoricalSource,v212HistoricalRead,withV212RuntimeBatch,beforeV212RuntimeInventory} from './v212-historical-source.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex'),norm=s=>s.replaceAll('\r\n','\n');
const reviewedContracts=Object.freeze({
 'tests/sts-character-reference.test.mjs':5,
 'tests/official-assets-legibility.test.mjs':10,
 'tests/sts-card-reference.test.mjs':13,
 'tests/official-assets.test.mjs':6,
});
const releaseOwners=readFileSync(new URL('../fixtures/release-selection-replay-successors.json',import.meta.url));
assert.equal(hash(releaseOwners),'6e98d1458c606172c0d7f9f9010189995b0db25573a5ebc0d35103c252b4938f','exact Release selection successor view');
const {head,files:successors}=JSON.parse(releaseOwners);
assert.equal(head,'dd7b9cdc1e86094965dbf50f89b92aebbe2c8381');
function historicalSelectionOwner(path,source,row,read){
 source=beforeCharacterSelectionSource(path,source);
 if(!Object.hasOwn(successors,path))return beforeCurrentProductionSource(path,source,read);
 const successor=successors[path];
 assert.equal(hash(norm(source)),successor.currentSha,'fresh Release selection owner: '+path);
 assert.equal(row.sha256,successor.predecessorSha,'frozen predecessor identity: '+path);
 return row.source;
}
const readLiveOwner=path=>readFileSync(path,'utf8');
function currentRuntimeScope(callback){
 const root=resolve(process.cwd()),read=(path,encoding)=>readFileSync(join(root,path),encoding);
 const inventory=()=>['config/architecture.json',...readdirSync(join(root,'src/lua'),{recursive:true})
  .filter(path=>path.endsWith('.lua')).map(path=>'src/lua/'+path.replaceAll('\\','/'))].sort();
 return withV212RuntimeBatch(()=>{
  beforeV212RuntimeInventory(inventory(),read);
  const result=callback(read,root);
  beforeV212RuntimeInventory(inventory(),read);
  return result;
 },{read});
}
export function readReviewedSelectionSource(path,read=readLiveOwner){
 assert(Object.hasOwn(sourceEpoch.proof.current,path),'registered historical selection owner: '+path);
 const row=sourceEpoch.proof.current[path];
 if(row===null)return null;
 const live=read(path);
 assert(typeof live==='string'&&!live.includes('\r\r\n')&&
  (read===readLiveOwner||norm(live)===norm(readLiveOwner(path))),'fresh current production owner: '+path);
 if(read===readLiveOwner){
  // Only the actual default filesystem entry selects current admission. An
  // explicit reader retains the original live-byte guard and historical domain.
  assert(Object.hasOwn(v212HistoricalProof.currentRuntime,path),'fresh current production owner: '+path);
  return currentRuntimeScope(raw=>{
   assert.equal(norm(raw(path,'utf8')),norm(live),'fresh current production owner: '+path);
   const source=beforeV212HistoricalSource(path,live,raw,true);
   assert.equal(hash(norm(source)),row.sha256,'fresh current production owner: '+path);
   return source;
  });
 }
 const source=historicalSelectionOwner(path,live,row,read);
 assert.equal(hash(norm(source)),row.sha256,'fresh current production owner: '+path);
 return source;
}
export function replayReviewedSelection(script='tests/sts-character-reference.test.mjs'){
 assert(Object.hasOwn(reviewedContracts,script),'exact reviewed selection contract');
 return currentRuntimeScope((read,root)=>replayAuthenticatedSelection(script,read,root));
}
function replayAuthenticatedSelection(script,readCurrent,root){
 const expected=reviewedContracts[script];
 assertIntegratedCurrent(readCurrent);
 // Retired owners are available only inside this admitted, bounded historical
 // replay. The independent complete receipt and original target remain fixed.
 const historicalRead=v212HistoricalRead(readCurrent,readCurrent,true);
 for(const [path,row]of Object.entries(sourceEpoch.proof.current)){
  const source=historicalRead(path,'utf8');
  assert.equal(hash(norm(source)),row.sha256,'fresh current production owner: '+path);
 }
 assert.equal(integratedCiProof.sources.release,'900527d931df941eed642a9667ccde92f76b73db');
 const original=integratedCiProof.files[script].views.release;assert(original,'complete original selection contract');
 const directory=mkdtempSync(join(tmpdir(),'abyss-reviewed-selection-'));
 const started=Date.now(),remaining=()=>{const ms=60000-(Date.now()-started);assert(ms>0,'original selection replay deadline');return ms;};
 try{
  const paths=execFileSync('git',['ls-files','scripts','data','config','tools','tests/helpers'],{encoding:'utf8'}).trim().split('\n');
  for(const path of paths){
   assert(!isAbsolute(path)&&!path.split('/').includes('..'));const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});
   const predecessor=historicalReleaseBuildInput(path,readFileSync);
   if(predecessor===undefined)copyFileSync(path,target);
   else writeFileSync(target,predecessor);
  }
  cpSync(join(root,'tests/fixtures'),join(directory,'tests/fixtures'),{recursive:true});
  for(const [path,row]of Object.entries(integratedCiProof.files)){
   if(!row.views.release||path.startsWith('src/'))continue;
   const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,row.views.release.source);
  }
  // This retired layout is absent from live Git discovery, but the exact
  // archived exit layout still imports it. Restore only its frozen runtime dependency.
  const controls='scripts/controls-guide-layout.mjs';
  const savedControls=stsStylePriorRuntime.files[controls];
  assert.equal(hash(savedControls.source),'0dd26ffbe94d487478a961c1fd90c8ff348a3615347102a1478f3f7fa56a444f');
  writeFileSync(join(directory,controls),savedControls.source);
  stageReleaseReplayDependencies(directory);
  for(const [path,row]of Object.entries(sourceEpoch.proof.targets.releaseReviewed.files)){
   if(!row)continue;const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,row.source);
  }
  // The full official-assets view authenticates all releaseBuild input files.
  // Materialize exact committed predecessors, never today's release inputs.
  for(const path of ['package.json','package-lock.json','.release-please-manifest.json','CHANGELOG.md','data/release/publications.json']){
   const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});
   const original=integratedCiProof.files[path]?.views.release;
   assert(original,'complete frozen release build input: '+path);
   writeFileSync(target,original.source);
  }
  for(const path of ['art','node_modules']){
   mkdirSync(dirname(join(directory,path)),{recursive:true});symlinkSync(join(root,path),join(directory,path),process.platform==='win32'?'junction':'dir');
  }
  const target=join(directory,script);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,original.source);
  assert.equal(hash(readFileSync(target)),original.sha256,'unaltered complete historical assertions');
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,['--test','--test-reporter=tap',script],{cwd:directory,encoding:'utf8',timeout:remaining(),maxBuffer:4*1024*1024,windowsHide:true,env});
  assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);
  assert.match(result.stdout,new RegExp('^# tests '+expected+'$','m'),'complete original selection contracts execute');
  assert.match(result.stdout,new RegExp('^# pass '+expected+'$','m'));assert.match(result.stdout,/^# fail 0$/m);assert.match(result.stdout,/^# skipped 0$/m);
  return result.stdout;
 }finally{
  const actual=realpathSync(directory),within=relative(resolve(tmpdir()),actual);
  assert(within&&!isAbsolute(within)&&!within.startsWith('..')&&within.startsWith('abyss-reviewed-selection-'));
  rmSync(actual,{recursive:true,force:true});
 }
}
