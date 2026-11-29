import {historicalTest as test} from './helpers/historical-baseline-inputs.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {preEvent488Source as inverse} from './helpers/event-488-source-inverse.mjs';
import {restoreExactFixtureHunks} from './helpers/exact-fixture-hunks.mjs';
import {deliverySourceProof as proof,preDeliveryTargetSource as project,tryDeliverySource,verifiedDeliverySources} from './helpers/delivery-source-composition.mjs';
const path='src/lua/abyss_drug_dealer_event.lua';
const active='src/lua/abyss_augmenter_event.lua';
const hash=s=>createHash('sha256').update(s).digest('hex');
const blob=s=>createHash('sha1').update(`blob ${Buffer.byteLength(s)}\0`).update(s).digest('hex');
const readCheckout=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// #949 → #946 → #906, exact Git owners. The active event remains unchanged;
// only the already-sealed #488 delivery fixture receives its original source.
const successors=[
 {"beforeSha256":"0ee023336b642e7a84953aa8c7c8b0606dceb906315c41ea77a9b08aeaa48b3b","beforeBlob":"abed4901fd7c36ec7c4a6dd8f0f11ef4bbce20b0","afterSha256":"ca4d519093d25ee44e13a2a01b080013e36b83046c3c99b3444a89b3986bd8a1","afterBlob":"bb279be3d33f7e5619d686518ced1052191ad645","hunks":[{"at":37,"before":"        row('mutagens','领取增幅晶核','获得增幅晶核；已拥有时获得头环。')}end","after":"        row('claim_core','领取增幅晶核','获得增幅晶核；已拥有时获得头环。')}end"},{"at":90,"before":"local function mutagens(run,event)\n    local id='MutagenicStrength'\n    for _,held in ipairs(run.relics)do if held==id or Hooks.localId(held)=='mutagenic_strength'then id='Circlet';break end end","after":"local function claim_core(run,event)\n    local id='AugmentationCore'\n    for _,held in ipairs(run.relics)do if held==id or Hooks.localId(held)=='augmentation_core'then id='Circlet';break end end"},{"at":113,"before":"    elseif choice=='mutagens'then ok,why=mutagens(run,event)","after":"    elseif choice=='claim_core'then ok,why=claim_core(run,event)"}]},
 {"beforeSha256":"7016246af1ddc7caff78fcb5743ae6ad4ccb6d91c56cba340a33479edc5053de","beforeBlob":"c5ff0d887ab82140bf1d226017b7c215cd48237c","afterSha256":"0ee023336b642e7a84953aa8c7c8b0606dceb906315c41ea77a9b08aeaa48b3b","afterBlob":"abed4901fd7c36ec7c4a6dd8f0f11ef4bbce20b0","hunks":[{"at":38,"before":"    if event.stage=='choose_card'then return {row('transform','转化两张卡牌','按选择顺序转化两张卡牌，不能跳过或少选。',true,'drug_dealer_transform')}end","after":"    if event.stage=='choose_card'then return {row('transform','转化两张卡牌','按选择顺序转化两张卡牌，不能跳过或少选。',true,'augmenter_transform')}end"}]},
 {"beforeSha256":"050e3ff36e02d4abf878248f4fac2a4bff3b6b8fbb3021965156f67cb901ff83","beforeBlob":"3bd23b9a658acdcaa520e44333e56df321554062","afterSha256":"7016246af1ddc7caff78fcb5743ae6ad4ccb6d91c56cba340a33479edc5053de","afterBlob":"c5ff0d887ab82140bf1d226017b7c215cd48237c","hunks":[{"at":0,"before":"-- DrugDealer (Augmenter), PC A0 at319009d5. The transform branch requires","after":"-- Augmenter, PC A0 at319009d5. The transform branch requires"},{"at":32,"before":"    event.stage,event.body='intro','一位增幅师提供三种实验方案。'","after":"    event.stage,event.body='intro','一位炼金术士提出三种元素调校方案。'"},{"at":35,"before":"    if event.stage=='intro'then return {row('jax','服用激素','获得1张J.A.X.。'),\n        row('test_subject','成为实验对象','必须选择2张可清除卡牌，将它们转化。',event.canTransform),\n        row('mutagens','注射诱变剂','获得突变力量；已拥有时获得Circlet。')}end","after":"    if event.stage=='intro'then return {row('jax','研习增幅术','获得1张「元素增幅」。'),\n        row('test_subject','调校卡牌','必须选择2张可清除卡牌，将它们转化。',event.canTransform),\n        row('mutagens','领取增幅晶核','获得增幅晶核；已拥有时获得头环。')}end"},{"at":87,"before":"    event.stage,event.body='result','实验完成，两张卡牌已经转化。'","after":"    event.stage,event.body='result','调校完成，两张卡牌已经转化。'"},{"at":116,"before":"    event.choice,event.stage,event.body=choice,'result','你完成了增幅实验。'","after":"    event.choice,event.stage,event.body=choice,'result','你完成了元素调校。'"}]},
];
function readRenamedEvent(readRaw=readCheckout){
 assert.throws(()=>readRaw(path),{code:'ENOENT'},'legacy delivery owner must stay absent: '+path);
 const source=readRaw(active),lf=typeof source==='string'?source.replaceAll('\r\n','\n'):null;
 const label='fresh renamed delivery owner: '+active;
 assert(lf!==null&&!lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n')),label);
 let prior=lf;
 for(const step of successors){
  assert(hash(prior)===step.afterSha256&&blob(prior)===step.afterBlob,label);
  prior=restoreExactFixtureHunks({path,...step},path,prior);
  assert.equal(blob(prior),step.beforeBlob,'exact renamed delivery predecessor Git blob');
 }
 return source===lf?prior:prior.replaceAll('\n','\r\n');
}
const current=readRenamedEvent().replaceAll('\r\n','\n');
const read=p=>p===path?readRenamedEvent():readFileSync(p,'utf8');
test('exact new event source reconstructs the immutable prior source and unknown bytes stay unknown',()=>{
 const raw=readCheckout(active),lf=raw.replaceAll('\r\n','\n');
 const rawWith=source=>p=>p===active?source:readCheckout(p);
 for(const eol of [s=>s,s=>s.replaceAll('\n','\r\n')]){
  assert.equal(readRenamedEvent(rawWith(eol(lf))),eol(current.replaceAll('\r\n','\n')));
  for(const drift of [eol(lf+'\n'), eol(lf.replace("'claim_core'","'mutagens'")),
   lf.replace('\n','\r\r\n'),lf.replace('\n','\r\n'),Buffer.from(raw),null])
   assert.throws(()=>readRenamedEvent(rawWith(drift)),/fresh renamed delivery owner/);
  assert.throws(()=>readRenamedEvent(p=>p===path?eol(current):rawWith(eol(lf))(p)),/legacy delivery owner must stay absent/);
 }
 const old=inverse(path,current);
 assert.equal(hash(old),proof.targets.develop.files[path].afterSha256);
 assert.equal(inverse(path,current.replaceAll('\n','\r\n')),old);
 assert.equal(inverse(path,old),old);
 for(const bad of [current+'\n',current.slice(1),current+current])assert.equal(inverse(path,bad),bad);
 assert.equal(inverse('other',current),current);assert.equal(inverse(path,null),null);
});
test('recognized delivery source rereads current linked event and rejects subsequent drift',()=>{
 for(const target of ['develop','legacyMulti']){
  const files=proof.targets[target].files,host=Object.keys(files).find(p=>files[p].beforeSha256!==null);
  // For develop, project through its outer events layer before testing the inner target.
  let hostSource=read(host);if(target==='develop')hostSource=project(host,hostSource,'developEvents');
  let count=0,drift=false;const reader=p=>{if(p===path){count++;return read(p)+(drift?'\n':'');}return read(p);};
  project(host,hostSource,target,{readSource:reader});assert.ok(count>0);
  drift=true;assert.throws(()=>project(host,hostSource,target,{readSource:reader}),/delivery linked source identity/);assert.ok(count>1);
 }
});
test('verified historical closure projects exact current event and rejects drift',()=>{
 for(const target of ['develop','legacyMulti','pre379']){
  assert.equal(verifiedDeliverySources(target,{readSource:read}).find(([p])=>p===path)[1],null);
  assert.throws(()=>verifiedDeliverySources(target,{readSource:p=>read(p)+(p===path?'\n':'')}),/unreviewed current|delivery linked source identity/);
 }
});

test('direct and optional delivery entry points project the same exact current event',()=>{
 for(const target of ['develop','legacyMulti']){
  assert.equal(tryDeliverySource(path,current,target,{readSource:read}),null);
  assert.equal(project(path,current,target,{readSource:read}),null);
  const drift=current+'\n';
  assert.equal(tryDeliverySource(path,drift,target,{readSource:read}),undefined);
  assert.equal(project(path,drift,target,{readSource:read}),drift);
 }
});
