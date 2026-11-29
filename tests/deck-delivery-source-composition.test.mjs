import test from 'node:test';
import {historicalTest} from './helpers/historical-baseline-inputs.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {deckDeliveryProof as proof,deckDeliveryPaths,preDeckDeliverySource as project} from './helpers/deck-delivery-source-composition.mjs';
import {beforeMapDeckSource,mapDeckPriorRead} from './helpers/release-map-deck-source.mjs';
import {exactSourceMatches} from './helpers/source-fingerprint.mjs';
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
const hash=s=>createHash('sha256').update(s).digest('hex');
historicalTest('all seven current merged sources recover the exact delivery and independent M4 identities',()=>{
 for(const [target,{files}]of Object.entries(proof.targets))for(const [path,b]of Object.entries(files)){
  const source=read(path);assert.equal(hash(source),b.afterSha256);
  const before=project(path,source,target);assert.equal(hash(before),b.beforeSha256);
  assert.equal(project(path,source.replaceAll('\n','\r\n'),target),before);assert.equal(project(path,before,target),before);
 }
});
historicalTest('partial duplicated moved foreign or missing source cannot borrow either exact branch identity',()=>{
 for(const [target,{files}]of Object.entries(proof.targets))for(const path of Object.keys(files)){
  const source=read(path),lines=source.split('\n'),index=lines.findIndex((s,i)=>s&&lines[i+1]&&s!==lines[i+1]);assert.ok(index>=0);
  const swapped=[...lines];[swapped[index],swapped[index+1]]=[swapped[index+1],swapped[index]];
  for(const bad of [source+'\n',source.slice(1),source+source,swapped.join('\n')]){assert.notEqual(bad,source);assert.equal(project(path,bad,target),bad);}
  assert.equal(project('wrong/'+path,source,target),source);assert.equal(project(path,null,target),null);
 }
});
historicalTest('every integrated owner is reread after warm projections; absent drift and non-string owners reject',()=>{
 for(const target of Object.keys(proof.targets)){
  const host=Object.keys(proof.targets[target].files)[0],source=read(host);
  for(const linked of deckDeliveryPaths){
   let value=read(linked),calls=0;const readSource=p=>p===linked?(calls++,value):read(p);
   project(host,source,target,{readSource});assert.ok(calls>0);
   for(const bad of [null,undefined,value+'\n']){value=bad;assert.throws(()=>project(host,source,target,{readSource}),/linked source/);}
   assert.throws(()=>project(host,source,target,{readSource:p=>{if(p===linked)throw Error('missing');return read(p);}}),/linked source missing/);
  }
 }
});

test('historical map deck replay authenticates all four frozen Lua owners and restores their exact predecessors',()=>{
 const archive=(url,sha256)=>{
  const bytes=readFileSync(url);
  assert.equal(hash(bytes),sha256,`immutable historical input: ${url.pathname}`);
  return JSON.parse(gunzipSync(bytes));
 };
 const {files}=archive(new URL('./helpers/release-map-deck-source.json.gz',import.meta.url),
  '8e16866bcec2fdc7628cbc91f7a74f09c18b9f621c6e065b75b2c98a8172a2d4');
 const {files:mapRoom}=archive(new URL('./helpers/release-map-room-source.json.gz',import.meta.url),
  '834f71a1a70fe4858c4874497f8f7b46ae02a8f1949041aacc2d91353d190b13');
 const {production}=archive(new URL('./helpers/rebased-release-source.json.gz',import.meta.url),
  '9ae910d679bdc8386063c58043a43e496ee34b7c6f22fc1a27cbaeca7b27222d');
 const [path,other]=['src/lua/abyss_card_skin.lua','src/lua/abyss_deck_ui.lua'];
 const owners=new Map(Object.entries(files).map(([owner,{after}])=>{
  const source=(mapRoom[owner]??production[owner]).before.source;
  assert(exactSourceMatches(source,after),'original map deck source: '+owner);
  return [owner,source];
 }));
 const frozen=(owner,encoding)=>{
  assert(owners.has(owner),'unregistered map deck input: '+owner);
  const source=owners.get(owner);
  return encoding?source:Buffer.from(source);
 };
 const current=frozen(path,'utf8');
 const prior=beforeMapDeckSource(path,current,frozen);
 assert.notEqual(prior,current);
 const crlf=source=>source.replaceAll('\n','\r\n');
 assert.equal(beforeMapDeckSource(path,crlf(current),frozen),crlf(prior));
 for(const [owner,{before}] of Object.entries(files)){
  assert.deepEqual(mapDeckPriorRead(frozen)(owner),Buffer.from(before.source));
  assert.throws(()=>beforeMapDeckSource(path,current,p=>p===owner?frozen(p,'utf8')+'\n':frozen(p,'utf8')),/map deck linked owner identity/);
 }
 assert.throws(()=>beforeMapDeckSource(path,current,p=>{
  if(p===other)throw Error('missing fixture');
  return frozen(p,'utf8');
 }),/map deck linked owner missing: src\/lua\/abyss_deck_ui\.lua/);
 const doubleCr=current.replaceAll('\n','\r\r\n');
 assert.notEqual(doubleCr,current,'double CR negative must change bytes');
 assert.equal(beforeMapDeckSource(path,doubleCr,()=>assert.fail('double CR source must not read owners')),doubleCr);
 const drift=current+'\n';
 assert.equal(beforeMapDeckSource(path,drift,()=>assert.fail('unknown source read another owner')),drift);
});
