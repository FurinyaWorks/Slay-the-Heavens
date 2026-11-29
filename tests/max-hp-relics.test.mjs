import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync}from'node:fs';
import {tmpdir}from'node:os';
import {dirname,join}from'node:path';
import {spawnSync}from'node:child_process';
import {javaShuffle,tiers}from'../tools/oracles/sts1_relic_queues.mjs';
import {buildLuaData}from'../scripts/build-lua-data.mjs';
import {runLua}from'../scripts/test-lua.mjs';
import {currentMaxHpOracleId,maxHpCatalogOwners,maxHpOracleFiles,maxHpOraclePaths,readMaxHpOracleInputs,requireMaxHpOracleInputDigests}from'./helpers/max-hp-relic-oracle-inputs.mjs';
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const {generator:oracle,json:vectorJson}=maxHpOracleFiles;
const vectors=json(vectorJson);
requireMaxHpOracleInputDigests(vectors);
const lock=json('tests/fixtures/max-hp-relics-source.json');
test('fixed-source max HP identities, rarity, truthful full catalogue and unaccepted platform/live records',()=>{
 assert.equal(lock.sourceCommit,'319009d5df0a82d9fb0f23cc22322286c6a87ec0');assert.equal(Object.keys(lock.files).length,9);
 const relics=json('data/relics.json').relics,inventory=json('data/release/launch-content.json');
 const catalog=json('docs/rules/evidence/sts1-relic-pool-catalog.json');
 for(const[id,fact]of Object.entries(lock.facts)){
  const definition=relics.find(d=>d.id===id);assert.equal(definition?.sourceId,fact.sourceId);assert.equal(definition.rarity,fact.rarity);
  assert.equal(definition.trigger,'hooks');assert.deepEqual(definition.effects,[]);
  const row=catalog.relics.find(d=>d.id===fact.sourceId);assert.equal(row.projectId,id);assert.equal(row.status,'existing-local-effect-not-full-pool-parity');
  if(id!=='strawberry'){
   const entry=inventory.relics.find(d=>d.id===id);assert.equal(entry?.profile,'maxHpRelics');
   assert.equal(inventory.profiles[entry.profile].live.status,'pending-natural-acquisition-and-execution');
   if(id==='lees_waffle')for(const catalog of [json('data/catalogs/sts1-relic-queues.json'),...Object.values(json('data/catalogs/sts1-class-relic-queues.json'))]){
    assert.ok(catalog.queues.shop.includes(fact.sourceId));for(const tier of ['common','uncommon','rare','boss'])assert.ok(!catalog.queues[tier].includes(fact.sourceId));
   }
  }
 }
});
test('independent source-method numeric and full-queue inputs reproduce without production imports',()=>{
 const {inputs,live}=readMaxHpOracleInputs(vectors,path=>readFileSync(path,'utf8'));
 const [shared,classes]=Object.keys(maxHpCatalogOwners);
 const catalog=files=>({ironclad:JSON.parse(files.get(shared)),...JSON.parse(files.get(classes))});
 const historical=catalog(inputs),current=catalog(live);
 for(const row of vectors.cases.channels)for(const[i,tier]of tiers.entries()){
  const original=row.queues[tier],seed=row.rawLongHex[i];
  assert.deepEqual(original,javaShuffle(historical[row.character].queues[tier],seed));
  assert.deepEqual(javaShuffle(current[row.character].queues[tier],seed),original.map(id=>currentMaxHpOracleId(tier,id)));
 }
 const root=mkdtempSync(join(tmpdir(),'sth-max-hp-source-oracle-'));
 try {
  for(const p of maxHpOraclePaths){
   const target=join(root,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,inputs.get(p));
  }
  const result=spawnSync('python',['-B','-X','utf8',oracle,'--check'],{cwd:root,encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stdout+result.stderr);assert.match(result.stdout,/160 health; 28 full source channel cases/);
 } finally {rmSync(root,{recursive:true,force:true});}
});
test('Max HP oracle rejects unregistered or missing manifest input keys before reading any file',()=>{
 const dependencies=vectors.inputs,required='docs/rules/CHARACTER_PROFILES.md';
 const omitted={...dependencies};delete omitted[required];
 const unregistered='unregistered-oracle-input.json';
 const negative=[
  [{...dependencies,[unregistered]:dependencies[required]},/exact Max HP oracle input keys/],
  [omitted,/exact Max HP oracle input keys/],
  [{...omitted,[unregistered]:dependencies[required]},/exact Max HP oracle input keys/],
  [{...dependencies,[required]:'not-a-digest'},/valid Max HP oracle input digest/],
 ];
 for(const [inputs,message]of negative){
  let reads=0;
  assert.throws(()=>readMaxHpOracleInputs({...vectors,inputs},()=>{reads++;throw Error('unexpected file read');}),message);
  assert.equal(reads,0);
 }
});
// Preserve the complete health matrix while each independent fixture retains
// the runner's original 30-second deadline and full rollback snapshots.
for(const[fixture,marker]of [
 ['health','HEALTH_PASS 5'],
 ['health_invalid_strawberry_pear','HEALTH_INVALID_PASS 1'],
 ['health_invalid_mango_waffle','HEALTH_INVALID_PASS 1'],
 ['health_lifecycle','HEALTH_LIFECYCLE_PASS 4'],
 ['health_rollback','HEALTH_ROLLBACK_PASS 1'],
 ...['ironclad','silent','defect','watcher'].map(c=>[c,'CHANNELS_PASS '+c+' 7'])
]){
 test(`max HP relic source ${fixture}`,()=>{
  buildLuaData();const result=runLua(`tests/lua/max_hp_relics_${fixture}.lua`);
  assert.equal(result.status,0,result.stdout+result.stderr);assert.match(result.stdout,new RegExp('MAX_HP_RELICS_'+marker));
 });
}
