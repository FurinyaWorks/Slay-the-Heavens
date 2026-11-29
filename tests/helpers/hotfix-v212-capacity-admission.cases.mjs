// Explicit opt-in contract: node --test tests/helpers/hotfix-v212-capacity-admission.cases.mjs
// Older Release suites retain their historical replay entry and test inventory.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {assertIntegrationSuccessorsCurrent,releaseCapacityPriorRead} from './fork-preflight-source.mjs';
import {beforeHotfixCapacitySource} from './hotfix-v212-capacity-source.mjs';
import {v212HistoricalProof,beforeV212Wiring} from './v212-historical-source.mjs';
import {hotfixRefinedPriorRead} from './hotfix-v212-refined-release-source.mjs';

const current='current-hotfix-v2.1.2';
const read=(path,encoding='utf8')=>readFileSync(new URL('../../'+path,import.meta.url),encoding);
const rows=JSON.parse(gunzipSync(read('tests/helpers/release-capacity-source.json.gz',null))).files;
const second=JSON.parse(gunzipSync(read('tests/helpers/release-capacity-successor-source.json.gz',null))).files;
const paths=Object.keys(rows);
assert.equal(paths.length,5);
const record=map=>Object.fromEntries(paths.map(path=>[path,map(path)]));
const frozen=record(path=>rows[path].before.source);
const exact=record(path=>read(path));
const earlier=record(path=>second[path]?.before.source??beforeHotfixCapacitySource(path,exact[path]));
const readFrom=values=>(path,encoding)=>Object.hasOwn(values,path)?values[path]:read(path,encoding);
const eols=[source=>source,source=>source.replaceAll('\n','\r\n')];
const failure=path=>({message:'fresh Release capacity source: '+path});

test('explicit Hotfix admission binds every owner on first sample and reread',()=>{
 for(const eol of eols){
  const live=record(path=>eol(exact[path]));
  const history=releaseCapacityPriorRead(readFrom(live),{admission:current});
  for(const path of paths){
   assert.equal(history(path,'utf8'),eol(frozen[path]),path);
   assert.throws(()=>releaseCapacityPriorRead(readFrom({...live,[path]:earlier[path]}),{admission:current}),failure(path));
   let reads=0;
   const later=releaseCapacityPriorRead((p,encoding)=>p===path&&++reads===2?earlier[path]:readFrom(live)(p,encoding),{admission:current});
   assert.throws(()=>later(path,'utf8'),failure(path));
   assert.equal(reads,2);
  }
 }
});

test('current mode refuses all-old samples while archived callers keep their original replay semantics',()=>{
 const mixed={...earlier,[paths.at(-1)]:exact[paths.at(-1)]};
 for(const values of [frozen,earlier,mixed]){
  const source=readFrom(values),old=releaseCapacityPriorRead(source);
  for(const path of paths)assert.equal(old(path,'utf8'),frozen[path],path);
  assert.throws(()=>assertIntegrationSuccessorsCurrent(source,{capacityAdmission:current}),failure(paths[0]));
 }
 assert.throws(()=>releaseCapacityPriorRead(read,{admission:'auto'}),/known Release capacity admission/);
});

test('current capacity rejects both predecessor mixes and the complete earlier build cohort on cold and warm reads',()=>{
 const checkpoint=v212HistoricalProof.historicalCheckpoints.capacityHotfix;
 assert.equal(checkpoint.commit,'e82f2c21e3dbb0f9f944b2e8b5d27b8c7582c03c');
 assert.equal(checkpoint.afterCommit,v212HistoricalProof.afterCommit);
 const changed=Object.keys(checkpoint.files);
 assert.deepEqual(changed,['scripts/build-native-candidate.mjs','scripts/build-ui.mjs']);
 for(const eol of eols){
  const live=record(path=>eol(exact[path]));
  const previous=record(path=>eol(checkpoint.files[path]?.before.source??exact[path]));
  const legacy=releaseCapacityPriorRead(readFrom(previous));
  for(const path of paths)assert.equal(legacy(path,'utf8'),eol(frozen[path]),'complete genuine legacy cohort: '+path);
  for(const stale of [[changed[0]],[changed[1]],changed]){
   const mixed={...live,...Object.fromEntries(stale.map(path=>[path,previous[path]]))};
   assert.throws(()=>releaseCapacityPriorRead(readFrom(mixed),{admission:current}),failure(stale[0]));
   let warmed=false;const visits=new Map();
   const raw=(path,encoding)=>{
    visits.set(path,(visits.get(path)??0)+1);
    return readFrom(warmed?mixed:live)(path,encoding);
   };
   const history=releaseCapacityPriorRead(raw,{admission:current});warmed=true;
   assert.throws(()=>history(stale[0],'utf8'),failure(stale[0]));
   assert.equal(visits.get(stale[0]),2,'the actual second raw read rejects a previously accepted owner');
  }
 }
});

test('the actual integration consumer can explicitly validate live Hotfix without falling into old admission',()=>{
 const outcome=options=>{
  try{assertIntegrationSuccessorsCurrent(read,options);return null;}
  catch(error){return error.message;}
 };
 const live=outcome({capacityAdmission:current});
 assert.equal(live,outcome(undefined),'both paths reach the same remaining checks on authentic current owners');
 if(live!==null)assert.match(live,/^fresh complete integration source:/);
});

test('refined current admission rejects previous Git owners on cold and warm reads while preserving the complete legacy cohort',()=>{
 const checkpoint=v212HistoricalProof.historicalCheckpoints.refinedHotfix;
 assert.equal(checkpoint.commit,'e82f2c21e3dbb0f9f944b2e8b5d27b8c7582c03c');
 assert.equal(checkpoint.afterCommit,v212HistoricalProof.afterCommit);
 const paths=Object.keys(checkpoint.files),changed=paths.filter(path=>checkpoint.files[path].before.sha256!==checkpoint.files[path].after.sha256);
 assert.equal(paths.length,14);
 assert.deepEqual(changed,['scripts/audit-native-candidate.mjs','scripts/build-native-audio-game.mjs',
  'scripts/build-native-bgm-candidate.mjs','scripts/native-candidate-preview.mjs','src/lua/abyss_monster_art.lua','tests/lua/game_ui.lua']);
 for(const eol of eols){
  const live=Object.fromEntries(paths.map(path=>[path,eol(path==='tests/helpers/replay-reviewed-selection.mjs'?beforeV212Wiring(path,read(path)):read(path))]));
  const previous=Object.fromEntries(paths.map(path=>[path,eol(checkpoint.files[path].before.source)]));
  const source=values=>(path,encoding)=>Object.hasOwn(values,path)?values[path]:read(path,encoding);
  const legacy=hotfixRefinedPriorRead(source(previous),source(previous));
  const current=hotfixRefinedPriorRead(read,source(live),true);
  for(const path of paths)assert.equal(current(path,'utf8'),legacy(path,'utf8'),'original complete refined projection: '+path);
  let previewReads=0;
  const legacyOnly=(path,encoding)=>{
   if(path==='scripts/native-candidate-preview.mjs'){
    previewReads++;throw Object.assign(new Error('legacy has no new companion'),{code:'ENOENT'});
   }
   return source(previous)(path,encoding);
  };
  const oldReader=hotfixRefinedPriorRead(legacyOnly,legacyOnly);
  for(const path of paths.filter(path=>path!=='scripts/native-candidate-preview.mjs'))
   assert.equal(oldReader(path,'utf8'),legacy(path,'utf8'));
  assert.equal(previewReads,0,'pure legacy admission and reads retain only the original thirteen owners');
  for(const stale of [...changed.map(path=>[path]),changed]){
   const mixed={...live,...Object.fromEntries(stale.map(path=>[path,previous[path]]))};
   assert.throws(()=>hotfixRefinedPriorRead(read,source(mixed),true),
    {message:'fresh complete integration source: refined Release '+stale[0]});
   let warmed=false;const visits=new Map();
   const raw=(path,encoding)=>{
    visits.set(path,(visits.get(path)??0)+1);
    return source(warmed?mixed:live)(path,encoding);
   };
   const reader=hotfixRefinedPriorRead(read,raw,true);warmed=true;
   assert.throws(()=>reader(stale[0],'utf8'),error=>error.code==='ERR_ASSERTION'&&
    error.message.startsWith('Hotfix refined Release owner changed during reread: '+stale[0]+'\n'));
   assert.equal(visits.get(stale[0]),2,'fresh second raw owner read rejects predecessor substitution');
  }
 }
});
