// Explicit opt-in contract: node --test tests/helpers/hotfix-v212-capacity-admission.cases.mjs
// Older Release suites retain their historical replay entry and test inventory.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {assertIntegrationSuccessorsCurrent,releaseCapacityPriorRead} from './fork-preflight-source.mjs';
import {beforeHotfixCapacitySource} from './hotfix-v212-capacity-source.mjs';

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

test('the actual integration consumer can explicitly validate live Hotfix without falling into old admission',()=>{
 const outcome=options=>{
  try{assertIntegrationSuccessorsCurrent(read,options);return null;}
  catch(error){return error.message;}
 };
 const live=outcome({capacityAdmission:current});
 assert.equal(live,outcome(undefined),'both paths reach the same remaining checks on authentic current owners');
 if(live!==null)assert.match(live,/^fresh complete integration source:/);
});
