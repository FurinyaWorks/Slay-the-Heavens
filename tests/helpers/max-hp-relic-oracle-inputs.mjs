// Keep the source oracle independently reproducible on its exact pre-#949
// inputs. These read views are never used by the game or its Lua fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const maxHpOracleFiles=Object.freeze({
 generator:'tools/oracles/sts1_max_hp_relics.py',
 lua:'tests/fixtures/max-hp-relics-vectors.lua',
 json:'tests/fixtures/max-hp-relics-vectors.json',
});
const dependencies=Object.freeze([
 'docs/rules/CHARACTER_PROFILES.md',
 'data/catalogs/sts1-relic-queues.json',
 'data/catalogs/sts1-class-relic-queues.json',
 'tests/fixtures/max-hp-relics-source.json',
 'tools/oracles/sts1_combat_shuffle.py',
 'tools/oracles/sts1_combat_gold.py',
 'tools/oracles/sts1_treasure.py',
 'tools/oracles/sts1_class_relic_pools.py',
]);
export const maxHpOraclePaths=Object.freeze([...Object.values(maxHpOracleFiles),...dependencies]);

export const maxHpCatalogOwners=Object.freeze({
 'data/catalogs/sts1-relic-queues.json':{
  afterSha:'885091634415c830636361950213738c24e062c591b29b227c479ece625cef36',
  afterBlob:'28cc5b1f7f4158daeed81da1aad8d600c9d6fb08',
  beforeBlob:'513a30e3f500c666f1f4f825f5a5ae170f2d6a3c',occurrences:2,
 },
 'data/catalogs/sts1-class-relic-queues.json':{
  afterSha:'60bfe3ac6381f8a3fbb6040ff99aaa1892d8de5fa4db309a99e376eb8bf7cb99',
  afterBlob:'8458614e8b3c5e336c9d96f2079b0b0016546a54',
  beforeBlob:'ec97a3feb97ec66982c00b06f4445cc8b6db9424',occurrences:6,
 },
});
// ca97847a (#946) -> 55d6396c (#949) kept both positions and all other bytes.
const aliases=[['rare','Gambling Chip','Tactical Badge'],['boss','SlaversCollar','ArenaCollar']];
export const maxHpSourceSha=source=>createHash('sha256').update(source).digest('hex');
const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
export function maxHpOracleLf(source){
 const lf=source.replaceAll('\r\n','\n');
 assert.ok(!lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n')),'uniform source oracle line endings');
 return lf;
}

export function beforeMaxHpOracleCatalog(path,source,expectedSha){
 assert.ok(Object.hasOwn(maxHpCatalogOwners,path),'known Max HP oracle catalogue');
 const binding=maxHpCatalogOwners[path],lf=maxHpOracleLf(source);
 assert.equal(maxHpSourceSha(lf),binding.afterSha,'exact current complete Max HP catalogue: '+path);
 assert.equal(blob(lf),binding.afterBlob,'current Max HP catalogue Git blob: '+path);
 let previous=lf;
 for(const [,oldId,currentId]of aliases){
  const words=previous.split(JSON.stringify(currentId));
  assert.equal(words.length-1,binding.occurrences,'exact #949 full catalogue identity: '+currentId);
  previous=words.join(JSON.stringify(oldId));
 }
 assert.equal(maxHpSourceSha(previous),expectedSha,'original oracle catalogue hash: '+path);
 assert.equal(blob(previous),binding.beforeBlob,'original oracle catalogue Git blob: '+path);
 return previous;
}

export function currentMaxHpOracleId(tier,id){
 const row=aliases.find(([,oldId])=>oldId===id);
 if(!row)return id;
 assert.equal(tier,row[0],'exact historical Max HP relic tier: '+id);
 return row[2];
}

// The manifest may supply digests, never filenames. Validate the complete key
// set and all digest shapes before invoking the caller's first file read.
export function requireMaxHpOracleInputDigests(vectors){
 const manifest=vectors.inputs;
 assert.ok(manifest&&typeof manifest==='object'&&!Array.isArray(manifest),'exact Max HP oracle input keys');
 assert.ok(Reflect.ownKeys(manifest).length===dependencies.length&&dependencies.every(path=>Object.hasOwn(manifest,path)),
  'exact Max HP oracle input keys');
 const digests=new Map();
 for(const path of dependencies){
  const hash=Object.getOwnPropertyDescriptor(manifest,path).value;
  assert.match(hash,/^[0-9a-f]{64}$/,'valid Max HP oracle input digest: '+path);
  digests.set(path,hash);
 }
 assert.match(vectors.generatorSha256,/^[0-9a-f]{64}$/,'valid Max HP oracle generator digest');
 assert.match(vectors.luaSha256,/^[0-9a-f]{64}$/,'valid Max HP oracle Lua vector digest');
 return digests;
}

export function readMaxHpOracleInputs(vectors,readText){
 const digests=requireMaxHpOracleInputDigests(vectors);
 const {generator,lua,json}=maxHpOracleFiles;
 const inputs=new Map(),live=new Map();
 for(const path of maxHpOraclePaths){
  const source=maxHpOracleLf(readText(path));
  if(Object.hasOwn(maxHpCatalogOwners,path)){
   live.set(path,source);inputs.set(path,beforeMaxHpOracleCatalog(path,source,digests.get(path)));
  }else{
   const expected=path===generator?vectors.generatorSha256:path===lua?vectors.luaSha256:digests.get(path);
   // The unchanged Python --check authenticates the complete JSON vector.
   if(path!==json)assert.equal(maxHpSourceSha(source),expected,path);
   inputs.set(path,source);
  }
 }
 return {inputs,live};
}
