import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {copyIntegrationSourceClosure} from './helpers/copy-integration-source-closure.mjs';
import {copyCurrentSourceFixture} from './helpers/isolated-current-source.mjs';
import {sourceEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {pointerInputPath,readRetiredController,retiredControllerPath} from './helpers/input-retirement-source.mjs';
import {preCoreLifecycleSource as frozenCore,coreLifecycleSourceProof} from './helpers/epochs/develop/tests/helpers/core-lifecycle-source-inverse.mjs';
import {preGameUiExtractionSource as frozenGameUi} from './helpers/epochs/develop/tests/helpers/game-ui-extraction-source-inverse.mjs';
import * as epoch from './helpers/epochs/develop/tests/helpers/relic-query-source-inverse.mjs';
import {preInventoryResponsibilitiesSource} from './helpers/inventory-responsibilities-source-inverse.mjs';
import {preM7FinalSource} from './helpers/epochs/develop/tests/helpers/m7-core-final-source-inverse.mjs';
import {preWatcherExecutionSource} from './helpers/watcher-final-execution-source-inverse.mjs';
const normalize=s=>s.replaceAll('\r\n','\n');
const hash=s=>createHash('sha256').update(s).digest('hex');
// Exercise the unchanged N35 chain on authenticated historical inputs, without
// projecting today's wider facade for each of its thousands of raw reads. Only
// immutable fixture bytes are retained; every original guard still runs afresh.
// The separate detached current matrix below authenticates today's real files.
const target=sourceEpoch.proof.targets.develop;
assert.equal(target.commit,'d8a57cae2a867200ca8e588abc0d368e6cdb3799');
const targetRead=p=>target.files[p]?.source;
const historical=Object.freeze(Object.fromEntries(Object.keys(target.files).map(p=>[p,preM7FinalSource(p,targetRead(p),{readSource:targetRead})])));
const read=p=>{
 if(Object.hasOwn(historical,p))return historical[p];
 assert(p.startsWith('tests/helpers/'),'original context must not borrow a live owner: '+p);
 return normalize(readFileSync(p,'utf8'));
};
const bindHistorical=consume=>(path,source,options={})=>consume(path,source,{readSource:read,...options});
const preCoreLifecycleSource=bindHistorical(frozenCore),preGameUiExtractionSource=bindHistorical(frozenGameUi);
const historicalProject=bindHistorical(epoch.preRelicQuerySource);
const bytes=readFileSync('tests/helpers/relic-query-baseline-391306af.json.gz');
assert.equal(hash(bytes),'df89de0002fee32b9300489b95432ce4287c467435af804f481241ee3c3bbdf2');
const frozen=JSON.parse(gunzipSync(bytes));
const original=Object.fromEntries(Object.values(frozen.files).map(file=>[file.path,file.source]));
const runtimeNames=['abyss_actor','abyss_card_actions','abyss_colorless_cards','abyss_combat','abyss_combat_effect_cards','abyss_combat_effect_dispatch','abyss_combat_native_play','abyss_combat_queued_play','abyss_defect_engine_cards','abyss_defect_utility_cards','abyss_effects_damage','abyss_end_turn_powers','abyss_exhaust','abyss_hp_loss','abyss_inventory','abyss_original_v4_health','abyss_player_revive','abyss_potion_fairy','abyss_potion_generation','abyss_silent_tactics_cards','abyss_watcher_final_cards','abyss_watcher_flow_cards','abyss_writhing_mass'];
const runtimeArchive=readFileSync('tests/helpers/relic-lifecycle-baseline-391306af.json.gz');
assert.equal(hash(runtimeArchive),'30c35c0b2298dc33ee3227a5dfc7aa32b5e0959fe11dbe30aef17a5af1ce5067');
const runtimeBytes=gunzipSync(runtimeArchive);assert.equal(hash(runtimeBytes),'0c1593569f1b3f849a15ade6981ebb56fe194e9a6b118f12749084d73ac15476');
const runtimeCorpus=JSON.parse(runtimeBytes);assert.equal(runtimeCorpus.revision,'391306af70d9f5c6fb510223e113fcb7dcb755df');
const runtimeOld=Object.fromEntries(runtimeNames.map(name=>{const file=runtimeCorpus.files[name];assert.equal(hash(file.source),file.sha256);return[file.path,file.source];}));
const query='src/lua/abyss_relic_queries.lua',purge='src/lua/abyss_purge_candidates.lua',livingWall='src/lua/abyss_living_wall.lua',config='config/architecture.json';
const combatHooks='src/lua/abyss_relic_combat_hooks.lua',family='src/lua/abyss_relic_family_combat.lua';
const actor='src/lua/abyss_actor.lua';
const old={...original,[livingWall]:read('tests/helpers/query-living-wall-before.lua'),...runtimeOld};
const paths=[...Object.keys(old),config],owners=[...Object.keys(original),query,livingWall,purge,...Object.keys(runtimeOld),combatHooks,family,config];
const inverse=()=>{assert.deepEqual(Object.keys(epoch.relicQuerySourceProof.files),owners,'one complete thirty-five-owner relic epoch');return historicalProject;};
for(const path of owners)assert.equal(hash(read(path)),epoch.relicQuerySourceProof.files[path].afterSha256,'authenticated original N35 after source: '+path);
const publicPrior=(path,source,options)=>preCoreLifecycleSource(path,source,options);

test('complete final lifecycle epoch restores all thirty existing Lua owners and exact 391 architecture without inventing witness history',()=>{
 const prior=inverse();assert.deepEqual(Object.keys(epoch.relicQuerySourceProof.files),owners);
 for(const path of paths){
  const source=read(path),expected=path===config?prior(path,source):old[path];
  assert.notEqual(hash(source),hash(expected),'an actual changed complete source must enter the new epoch');
  assert.equal(prior(path,source),expected);assert.equal(prior(path,source.replaceAll('\n','\r\n')),expected);
  assert.equal(publicPrior(path,source),publicPrior(path,expected),'all older source guards still run');
 }
 const previous=prior(config,read(config));
 assert.equal(hash(old[livingWall]),'6216528eecca0c6e2be5db454a39547b124c3302948f8347ae6535a78328311c');
 assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(old[livingWall])+'\0').update(old[livingWall]).digest('hex'),'5afe2f952d7fb29d201afa8b67bc361c59e4dbdf');
 assert.equal(hash(previous),'68d46e73d734f9684326b24ba040706d768349ce9a552daf52006bb900bfaabf');
 assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(previous)+'\0').update(previous).digest('hex'),'ad1880710f0b186d3532517d8f51496622141963');
 for(const source of [JSON.stringify(JSON.parse(read(config))),JSON.stringify(JSON.parse(read(config)),null,'\t'),read(config)+'\n\t '])assert.equal(prior(config,source),previous);
 assert.equal(JSON.parse(previous).deferredImports.filter(row=>row.from==='abyss_boss_relics'&&row.to==='abyss_living_wall').length,1,'the original unique Boss deferred edge is restored');
 for(const witness of [query,purge,combatHooks,family]){
  assert.equal(Object.hasOwn(epoch.relicQuerySourceProof.files[witness],'beforeSource'),false);
  assert.equal(Object.hasOwn(epoch.relicQuerySourceProof.files[witness],'beforeSha256'),false);
  assert.equal(prior(witness,read(witness),{readSource(){assert.fail('witness-only input cannot read owners');}}),read(witness));
 }
 for(const path of ['src/lua/abyss_actor.lua','src/lua/abyss_combat.lua'])
  assert.equal(hash(old[path]),coreLifecycleSourceProof.files[path].afterSha256,'restore exact 391 identity before entering the unchanged old core proof');
 const host='src/lua/abyss_game_ui.lua';
 const cases=[['direct',prior,actor,35],['core',preCoreLifecycleSource,actor,144],['GameUI host',preGameUiExtractionSource,host,151],['GameUI config',preGameUiExtractionSource,config,295]];
 for(const [name,consume,path,expected]of cases){
  let reads=0;consume(path,read(path),{readSource:p=>{reads++;return read(p);}});
  assert.equal(reads,expected,'unchanged N35/k2 fresh owner contract: '+name);
 }
});

test('foreign, original, partial, duplicate and escaped-token sources retain their bytes without reading any linked owner',()=>{
 const prior=inverse();let reads=0;const options={readSource(){reads++;throw Error('must not read');}};
 const originals={...old,[config]:prior(config,read(config))};
 for(const path of paths){
  const source=read(path),variants=[originals[path],null,false,17,{},'',source.slice(1),source+source,source+(path===config?'\n-- foreign\n':'\n')];
  if(path===config){
   variants.push(source.replace('"abyss_relic_queries":','"abyss_relic_queries": "core", "abyss_relic_queries":'),source.replace('"abyss_relic_queries"','"abyss_relic_queri\\u0065s"'));
   variants.push(source.replace('"abyss_purge_candidates":','"abyss_purge_candidates": "core", "abyss_purge_candidates":'),source.replace('"abyss_purge_candidates"','"abyss_purge_candidat\\u0065s"'));
   const changed=JSON.parse(source);changed.dependencyBoundaries.reverse();variants.push(JSON.stringify(changed));
  }
  for(const input of variants)assert.equal(prior(path,input,options),input);
  assert.equal(prior('foreign/'+path,source,options),source);
 }
 assert.equal(reads,0);
});

test('each direct and common source call freshly binds all thirty-five raw owners after warm successes, failures and reader wrapping',()=>{
 const prior=inverse(),originals={...old,[config]:prior(config,read(config))};
 const source=read(actor);
 for(const consume of [prior,publicPrior]){
  // Check warm rejection through every entry, and run all reader faults at
  // every linked owner through Actor, which also enters the older core guard.
  for(const host of paths){
   const input=read(host),reads=[];
   consume(host,input,{readSource:path=>{reads.push(path);return read(path);}});
   assert.deepEqual(consume===prior?reads:reads.slice(0,owners.length),owners,'fresh owner inventory: '+host);
   assert.throws(()=>consume(host,input,{readSource:p=>p===config?read(p)+'\n':read(p)}),/relic query linked owner identity/);
  }
  const expected=consume(actor,source);
  for(const linked of owners){
   let mode='good',reads=[];
   const readSource=p=>{reads.push(p);if(p===linked){if(mode==='throw')throw Error('reader sentinel');if(mode==='missing')return undefined;if(mode==='null')return null;if(mode==='drift')return read(p)+'\n';if(mode==='old')return originals[p];}return read(p);};
   assert.equal(consume(actor,source,{readSource}),expected);assert.deepEqual(consume===prior?reads:reads.slice(0,35),owners);
   for(mode of ['throw','missing','null','drift','old']){
    reads=[];assert.throws(()=>consume(actor,source,{readSource}),/relic query linked/);assert.ok(reads.includes(linked));
   }
   mode='good';reads=[];assert.equal(consume(actor,source,{readSource}),expected);assert.deepEqual(consume===prior?reads:reads.slice(0,35),owners);
  }
 }
 for(const linked of [owners[0],config]){
  let drift=false;
  const reader=p=>read(p)+(drift&&p===linked?'\n':'');
  const nested=epoch.relicQueryReader(epoch.relicQueryReader(reader));
  assert.equal(prior(actor,source,{readSource:nested}),originals[actor]);
  drift=true;assert.throws(()=>prior(actor,source,{readSource:nested}),/relic query linked owner identity/);
  drift=false;assert.equal(prior(actor,source,{readSource:nested}),originals[actor]);
  }
 assert.throws(()=>prior(paths[0],read(paths[0]),{readSource:null}),/linked reader/);
 for(const boundary of [36,72,108]){
  let reads=0;
  assert.throws(()=>publicPrior(actor,source,{readSource:p=>read(p)+(++reads>=boundary?'\n':'')}),/linked owner/,'a same-call stateful reader must expose drift after an earlier complete owner scan');
 }
});

test('real isolated thirty-five-owner files reject warm source edits, configuration reformatting and deletion without borrowing the live tree',async()=>{
 const source=Object.fromEntries(owners.map(path=>[path,read(path)]));
 for(const path of owners)assert.equal(hash(source[path]),epoch.relicQuerySourceProof.files[path].afterSha256,'exact original N35 owner: '+path);
 const expected={...old,[config]:inverse()(config,source[config])};
 const cwd=process.cwd(),directory=mkdtempSync(join(tmpdir(),'relic-query-source-'));
 try{
  copyIntegrationSourceClosure(directory);
  const detached=await import(pathToFileURL(join(directory,'tests/helpers/epochs/develop/tests/helpers/relic-query-source-inverse.mjs')).href);
  assert.deepEqual(detached.relicQuerySourceProof,epoch.relicQuerySourceProof);
  const prior=detached.preRelicQuerySource;
  for(const path of owners){const target=join(directory,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,source[path]);}
  process.chdir(directory);
  for(const host of paths)assert.equal(prior(host,source[host]),expected[host]);
  for(const linked of owners){
   writeFileSync(linked,source[linked]+'\n');assert.throws(()=>prior(actor,source[actor]),{message:'relic query linked owner identity: '+linked});
   writeFileSync(linked,source[linked]);assert.equal(prior(actor,source[actor]),expected[actor]);
   rmSync(linked);assert.throws(()=>prior(actor,source[actor]),/relic query linked owner missing/);
   writeFileSync(linked,source[linked]);assert.equal(prior(actor,source[actor]),expected[actor]);
  }
  writeFileSync(config,JSON.stringify(JSON.parse(source[config])));
  for(const host of paths)
   assert.throws(()=>prior(host,source[host]),/relic query linked owner identity/,'layout-equivalent inputs never excuse drift in the linked real file');
 }finally{process.chdir(cwd);rmSync(directory,{recursive:true,force:true});}
});


function checkoutBlob(path,expectedHead=process.env.GITHUB_SHA){
 const head=execFileSync('git',['--no-replace-objects','rev-parse','--verify','HEAD^{commit}'],{encoding:'utf8'}).trim();
 if(expectedHead!==undefined)assert.equal(head,expectedHead,'reviewed checkout HEAD mismatch');
 return execFileSync('git',['--no-replace-objects','cat-file','blob',head+':'+path]);
}

function assertCheckoutBytes(path,expected){
 const bytes=readFileSync(path);
 const crlf=Buffer.from(expected.toString('utf8').replaceAll('\n','\r\n'));
 assert(bytes.equals(expected)||bytes.equals(crlf),'reviewed checkout bytes changed: '+path);
 return bytes;
}

test('the isolated current relic facade reads all owners per entry and rejects real filesystem drift',async()=>{
 const hpLoss='src/lua/abyss_hp_loss.lua';
 const committed=checkoutBlob(hpLoss);
 assert.throws(()=>checkoutBlob(hpLoss,'0'.repeat(40)),/reviewed checkout HEAD mismatch/);
 assertCheckoutBytes(hpLoss,committed);
 const directory=mkdtempSync(join(tmpdir(),'relic-query-current-source-'));
 try{
  const raw=copyCurrentSourceFixture(directory);
  const hpLossCopy=join(directory,hpLoss);
  const copied=assertCheckoutBytes(hpLossCopy,committed);
  writeFileSync(hpLossCopy,Buffer.concat([copied,Buffer.from('\n-- unexpected owner bytes\n')]));
  assert.throws(()=>assertCheckoutBytes(hpLossCopy,committed),/reviewed checkout bytes changed/);
  rmSync(hpLossCopy);
  assert.throws(()=>assertCheckoutBytes(hpLossCopy,committed),{code:'ENOENT'});
  // The checkout check above uses the current Git object. This detached
  // historical inverse still receives the independently sealed N35 input.
  const historicalHpLoss=read(hpLoss);
  assert.equal(hash(historicalHpLoss),epoch.relicQuerySourceProof.files[hpLoss].afterSha256);
  writeFileSync(hpLossCopy,historicalHpLoss);
  const {preRelicQuerySource:prior}=await import(pathToFileURL(join(directory,'tests/helpers/relic-query-source-inverse.mjs')).href);
  const {sourceEpoch:detachedEpoch}=await import(pathToFileURL(join(directory,'tests/helpers/combined-epoch/source-epoch.mjs')).href);
  assert.deepEqual(detachedEpoch.proof,sourceEpoch.proof);
  const currentOwners=[...new Set([...detachedEpoch.proof.owners,hpLoss])];
  const source=Object.fromEntries([...new Set([...paths,...currentOwners,pointerInputPath])].filter(path=>path!==retiredControllerPath).map(path=>[path,raw(path)]));
  assert.throws(()=>raw(retiredControllerPath),{code:'ENOENT'});
  const retired=readRetiredController(raw);
  assert(retired.restored,'the pointer input must authenticate the retired controller');
  const expected={...old,[config]:inverse()(config,read(config))};
  for(const host of paths){
   const reads=new Set();
   assert.equal(prior(host,source[host],{readSource:path=>{reads.add(path);return raw(path);}}),expected[host]);
   assert.deepEqual(currentOwners.filter(path=>!reads.has(path)),[],'fresh current owner inventory: '+host);
  }
  for(const linked of new Set([...currentOwners,pointerInputPath])){
   const target=join(directory,linked);
   if(linked===retiredControllerPath){
    writeFileSync(target,retired.source);
    assert.throws(()=>prior(actor,source[actor]),/linked owner identity: src\/lua\/abyss_controller\.lua/);
    rmSync(target);
    assert.equal(prior(actor,source[actor]),expected[actor]);
    continue;
   }
   const required=linked===pointerInputPath?retiredControllerPath:linked;
   writeFileSync(target,source[linked]+'\n');
   assert.throws(()=>prior(actor,source[actor]),error=>{assert.match(error.message,linked===pointerInputPath?/linked owner missing/:/linked owner identity/);assert(error.message.includes(required));return true;});
   rmSync(target);
   assert.throws(()=>prior(actor,source[actor]),error=>{assert.match(error.message,/linked owner missing/);assert(error.message.includes(required));return true;});
   writeFileSync(target,source[linked]);assert.equal(prior(actor,source[actor]),expected[actor]);
  }
  writeFileSync(join(directory,config),JSON.stringify(JSON.parse(source[config])));
  for(const host of paths){
   assert.throws(()=>prior(host,source[host]),/linked owner identity: config\/architecture\.json/,'input layout permission cannot excuse drift in the actual detached configuration');
  }
 }finally{rmSync(directory,{recursive:true,force:true});}
});
