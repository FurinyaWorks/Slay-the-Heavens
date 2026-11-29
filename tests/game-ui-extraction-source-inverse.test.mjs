import {copyIntegrationSourceClosure} from './helpers/copy-integration-source-closure.mjs';
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,mkdtempSync,rmSync,symlinkSync,linkSync} from 'node:fs';
import {join,dirname,resolve,relative,isAbsolute} from 'node:path';
import {availableParallelism,tmpdir} from 'node:os';
import {hasTestNameFilter,runIsolatedTest} from './helpers/isolated-historical-cases.mjs';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {gameUiExtractionProof as proof,gameUiExtractionAddedPaths as added,preGameUiExtractionSource as project,preNativePageSource,gameUiExtractionReader,prepareGameUiExtractionModuleRetirement as prepare} from './helpers/game-ui-extraction-source-inverse.mjs';
import {preCoreLifecycleSource} from './helpers/core-lifecycle-source-inverse.mjs';
import {preRelicQuerySource} from './helpers/relic-query-source-inverse.mjs';
import {sourceEpoch,preNoncombatDemandEpoch,preCursesEpoch as portraitDemandEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {sourceSlice} from './helpers/closeout-source-epoch.mjs';
import {beforePc13ThenV2UiHudSource} from './helpers/pc13-reward-cover-source.mjs';
import {beforeLumineSource} from './helpers/lumine-portrait-source.mjs';
import {pointerInputPath,readRetiredController,retiredControllerPath} from './helpers/input-retirement-source.mjs';
const cases=[];
const test=(name,body)=>cases.push([name,body]);
// Keep the existing two/four-owner contracts in their original source epochs.
const nativeRead=p=>preNativePageSource(p,readFileSync(p,'utf8').replaceAll('\r\n','\n'));
const read=p=>preRelicQuerySource(p,nativeRead(p),{readSource:nativeRead});
const host='src/lua/abyss_game_ui.lua',architecture='config/architecture.json';
const paths=Object.keys(proof.files);
const currentRaw=p=>readFileSync(p,'utf8');
function cursesPriorReader(){
 const cohort=new Map();
 return p=>{
  if(!cohort.has(p)){
   const current=p===retiredControllerPath?readRetiredController(currentRaw).source:currentRaw(p);
   const source=p===architecture?sourceEpoch.preCombinedSource(p,current,{target:'cursesPrior',readSource:currentRaw}):sourceSlice(p,current,'cursesPrior',currentRaw);
   cohort.set(p,beforeLumineSource(p,beforePc13ThenV2UiHudSource(p,source,currentRaw),currentRaw));
  }
  return cohort.get(p);
 };
}
// The authenticated portrait continuation rereads glow once after the base scan.
// Info content and the battle HUD belong to that scan and still reject raw drift.
const portraitRereads=['src/lua/abyss_battle_card_glow.lua'];
const portraitLinkedOwners=new Set([...portraitRereads,
 'src/lua/abyss_battle_info_content.lua','src/lua/abyss_battle_render_hud.lua']);
test('portrait demand layer authenticates fresh complete owners and rejects warm drift before entering the prior epoch',()=>{
 const sourceEpoch=portraitDemandEpoch;
 const path='src/lua/abyss_traveler_portraits.lua',raw=cursesPriorReader();
 const source=raw(path).replaceAll('\r\n','\n'),target=sourceEpoch.proof.targets.noncombatDemandPrior;
 assert.equal(sourceEpoch.proof.currentCommit,'6702ed26d779eec4d237aa991471b0344c3c3f92');
 assert.equal(target.commit,'bd9fc7ee15bca14a9ad7fe43f6fc9d1c35aa4bf9');
 assert.equal(target.files[path].source,preNoncombatDemandEpoch.proof.current[path].source);
 const expectedReads=[...sourceEpoch.proof.owners,...portraitRereads];
 let reads=[];const reader=p=>{reads.push(p);return raw(p);};
 for(const input of [source,source.replaceAll('\n','\r\n')]){
  reads=[];assert.equal(sourceEpoch.preCombinedSource(path,input,{target:'noncombatDemandPrior',readSource:reader}),target.files[path].source);
  assert.deepEqual(reads,expectedReads);
 }
 for(const input of [source+'\n',source.slice(1),target.files[path].source,null,{}]){
  reads=[];assert.equal(sourceEpoch.preCombinedSource(path,input,{target:'noncombatDemandPrior',readSource:p=>{reads.push(p);throw Error('foreign linked read');}}),input);assert.deepEqual(reads,[]);
 }
 let live=source;const mutable=p=>p===path?live:raw(p);
 assert.equal(sourceEpoch.preCombinedSource(path,source,{target:'noncombatDemandPrior',readSource:mutable}),target.files[path].source);
 for(const drift of [source+'\n',null]){live=drift;assert.throws(()=>sourceEpoch.preCombinedSource(path,source,{target:'noncombatDemandPrior',readSource:mutable}),/combined linked owner identity/);}
 for(const [index,owner] of expectedReads.entries()){
  if(!portraitLinkedOwners.has(owner))continue;
  const occurrence=expectedReads.slice(0,index+1).filter(path=>path===owner).length;
  let seen=0;
  const late=p=>p===owner&&++seen===occurrence?null:raw(p);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,source,{target:'noncombatDemandPrior',readSource:late}),
   error=>error.message.includes(owner)&&/linked owner/.test(error.message));
  assert.equal(seen,occurrence);
 }
});
test('noncombat committed source layer authenticates all linked owners and rejects each new owner drift',()=>{
 const sourceEpoch=portraitDemandEpoch;
 const epoch=preNoncombatDemandEpoch;
 const changed=['src/lua/abyss_character_select_view.lua','src/lua/abyss_game_ui_input.lua','src/lua/abyss_game_ui_menu_view.lua','src/lua/abyss_v25_menu_view.lua'];
 const current=epoch.proof.current,target=epoch.proof.targets.noncombatPrior;
 assert.equal(epoch.proof.currentCommit,'31886413b6140f7f666aa89e2ac3d9673c9524dd');
 assert.equal(target.commit,'3a061a76b5eb917ac0f4213c01a9cbafd28d1824');
 const raw=cursesPriorReader();
 const live=p=>sourceEpoch.preCombinedSource(p,raw(p),{target:'noncombatDemandPrior',readSource:raw});
 for(const path of changed){
  const source=live(path),fresh=[];let reads=0;
  assert.equal(epoch.preCombinedSource(path,source,{target:'noncombatPrior',readSource:p=>{fresh.push(p);return live(p);}}),target.files[path].source);
  assert.deepEqual(fresh,[...epoch.proof.owners,...portraitRereads],'every frozen owner and continuation is read freshly');
  for(const input of [source+'\n',source.slice(1),target.files[path].source,null,{}]){
   reads=0;assert.equal(epoch.preCombinedSource(path,input,{target:'noncombatPrior',readSource:()=>{reads++;throw Error('foreign read');}}),input);
   assert.equal(reads,0,'old and foreign input cannot authorize linked reads');
  }
  for(const owner of changed)for(const value of [live(owner)+'\n',null])
   assert.throws(()=>epoch.preCombinedSource(path,source,{target:'noncombatPrior',readSource:p=>p===owner?value:live(p)}),/combined linked owner identity/);
 }
});
const lifecycleSources=['src/lua/abyss_actor.lua','src/lua/abyss_combat.lua','src/lua/abyss_actor_power_rules.lua'];
const lifecycleHelpers=['tests/helpers/core-lifecycle-source-inverse.mjs','tests/helpers/actor-lifecycle-before.lua','tests/helpers/combat-lifecycle-before.json','tests/helpers/relic-query-source-inverse.mjs','tests/helpers/relic-query-baseline-391306af.json.gz','tests/helpers/query-living-wall-before.lua','tests/helpers/relic-lifecycle-baseline-391306af.json.gz','tests/helpers/relic-lifecycle-architecture-source-inverse.json','tests/helpers/m7-core-final-source-inverse.mjs','tests/helpers/m7-core-final-before.json.gz','tests/helpers/reward-query-boundary-source-inverse.mjs','tests/helpers/reward-query-boundary-before.json','tests/helpers/actor-presence-source-inverse.mjs','tests/helpers/actor-presence-source-proof.json','tests/helpers/colorless-catalog-before-2ad07111.json.gz','tests/helpers/end-turn-responsibilities-source-inverse.mjs','tests/fixtures/end-turn-responsibilities-before.lua','tests/helpers/potion-callback-source-inverse.mjs','tests/helpers/potion-callback-source-proof.json','tests/helpers/colorless-catalog-source-inverse.mjs','tests/helpers/colorless-catalog-source-proof.json','tests/helpers/defect-plan-source-inverse.mjs','tests/helpers/defect-plan-before.lua','tests/helpers/act1-choice-source-inverse.mjs','tests/helpers/act1-choice-before.lua','tests/helpers/inventory-responsibilities-source-inverse.mjs','tests/fixtures/inventory-responsibilities-before.lua','tests/helpers/session-reward-source-inverse.mjs','tests/helpers/session-reward-source-proof.json','tests/helpers/watcher-final-execution-source-inverse.mjs','tests/helpers/watcher-final-execution-before.lua','tests/helpers/power-shop-source-inverse.mjs','tests/helpers/power-shop-before-2c85.json.gz'];
const lifecycleReads=4;
const originalInputs=()=>Object.fromEntries(paths.map(path=>[path,preCoreLifecycleSource(path,read(path),{readSource:nativeRead})]));
function copy(root,path){const target=join(root,path);mkdirSync(dirname(target),{recursive:true});if(path===architecture||lifecycleSources.includes(path))writeFileSync(target,read(path));else copyFileSync(path,target);}
// Freeze the old read-count probes after explicit native-epoch admission. The
// retirement tests below still copy actual current modules, not these old bytes.
function copyHistorical(root,path){
 copy(root,path);
 // Historical read-count fixtures use the byte-preserved helper epoch matching
 // their admitted old owners. Current full-closure retirement is checked below.
 if(path.startsWith('tests/helpers/')){
  const epoch=path==='tests/helpers/game-ui-extraction-source-inverse.mjs'?'native':'develop';
  const frozen='tests/helpers/epochs/'+epoch+'/'+path;
  try{copyFileSync(frozen,join(root,path));}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 if(path.startsWith('src/lua/'))writeFileSync(join(root,path),read(path));
}
function isolated(t){const root=mkdtempSync(join(tmpdir(),'game-ui-source-proof-'));copyIntegrationSourceClosure(root);t.after(()=>rmSync(root,{recursive:true,force:true}));return root;}

test('one complete extraction restores immutable full Host/config and authenticates each fresh owner',()=>{
 assert.equal(proof.baseCommit,'78e4e746a7f05754f0d838999c466cd88630368c');
 assert.equal(proof.files[host].beforeSource,read('tests/fixtures/game-ui-host/old-host.lua'));
 assert.equal(proof.files[host].beforeSha256,JSON.parse(read('tests/fixtures/game-ui-host/identity.json')).sha256);
 const original=originalInputs();let originalReads=0;
 const readOriginal=p=>{originalReads++;return original[p];};
 for(const path of paths)for(const input of [original[path],original[path].replaceAll('\n','\r\n')])
  assert.equal(project(path,input,{readSource:readOriginal}),proof.files[path].beforeSource);
 assert.equal(originalReads,paths.length*paths.length*2,'the independent original Host epoch still performs exactly 98 reads');
 let reads=0;const readSource=p=>{reads++;return read(p);};
 for(const path of paths){
  const source=read(path),before=proof.files[path].beforeSource;
  assert.equal(project(path,source,{readSource}),before);
  assert.equal(project(path,source.replaceAll('\n','\r\n'),{readSource}),before);
 }
 // Original Host epoch: 98 reads. Each of its 14 validations now encounters
 // one new config (4 fresh owners), and the two config inputs add 4 each.
 assert.equal(reads,paths.length*paths.length*2+paths.length*lifecycleReads*2+lifecycleReads*2);
 for(const source of [JSON.stringify(JSON.parse(read(architecture))),JSON.stringify(JSON.parse(read(architecture)),null,'\t')]){
  const prior=reads;assert.equal(project(architecture,source,{readSource}),proof.files[architecture].beforeSource);
  assert.equal(reads-prior,paths.length+lifecycleReads*2,'layout-equivalent architecture rereads the exact outer and inner owner closures');
 }
 for(const readSource of [null,{},'invalid',()=>undefined,()=>null,()=>Buffer.from('source'),()=>{throw Error('reader sentinel');}])
  assert.throws(()=>project(host,read(host),{readSource}),/linked reader|linked owner|reader sentinel/);
 assert.ok(Object.isFrozen(proof)&&Object.isFrozen(proof.files)&&Object.isFrozen(proof.files[host]));
});

test('foreign and old epochs perform zero linked reads, including duplicate keys and escaped JSON tokens',()=>{
 let reads=0;const readSource=()=>{reads++;throw Error('must not read');};
 const source=read(host),config=read(architecture),policy=JSON.parse(config);
 const foreign=structuredClone(policy);foreign.layers.abyss_game_ui_input='core';
 const unknown=structuredClone(policy);unknown.unreviewed=true;
 const configVariants=[JSON.stringify(foreign),JSON.stringify(unknown),config.replace('"abyss_game_ui_input":','"abyss_game_ui_input": "ui", "abyss_game_ui_input":'),config.replace('"abyss_game_ui_input"','"abyss_game_ui_inp\\u0075t"')];
 for(const [path,input]of [[host,source+source],[host,source.slice(1)],[host,source+'\n'],[host,proof.files[host].beforeSource],[architecture,proof.files[architecture].beforeSource],['foreign/'+host,source],[host,null],[host,{}],...configVariants.map(s=>[architecture,s])])
  assert.equal(project(path,input,{readSource}),input);
 assert.equal(reads,0);
});

test('configuration owner names never waive complete tokens or fresh linked validation',()=>{
 const config=read(architecture),names=added.map(path=>path.split('/').at(-1).slice(0,-4));
 const oldWithNames=JSON.parse(proof.files[architecture].beforeSource);oldWithNames.note=names;
 const escapedWithNames=config.replace('"abyss_game_ui_input"','"abyss_game_ui_inp\\u0075t"').replace(/\n}\s*$/,
  ',\n  "note": '+JSON.stringify(names)+'\n}\n');
 let reads=0;const forbid=()=>{reads++;throw Error('foreign config must not read owners');};
 for(const source of [proof.files[architecture].beforeSource,JSON.stringify(oldWithNames),escapedWithNames])
  assert.equal(project(architecture,source,{readSource:forbid}),source);
 assert.equal(reads,0);
 for(const source of [config,JSON.stringify(JSON.parse(config)),JSON.stringify(JSON.parse(config),null,'\t')]){
  let current=read;
  const readSource=path=>{reads++;return current(path);};
  assert.equal(project(architecture,source,{readSource}),proof.files[architecture].beforeSource);
  current=path=>read(path)+(path===added.at(-1)?'\n-- fresh owner drift\n':'');
  assert.throws(()=>project(architecture,source,{readSource}),/linked owner/);
 }
 assert.equal(reads,(paths.length+lifecycleReads*2)*6,'exact and layout-equivalent config admission rereads all owners each time');
});

test('nested linked readers keep fresh raw identities across composed historical boundaries',()=>{
 const original=originalInputs();let originalReads=0;
 const originalReader=gameUiExtractionReader(p=>{originalReads++;return original[p];});
 for(let i=0;i<2;i++){
  assert.equal(project(host,original[host],{readSource:originalReader}),proof.files[host].beforeSource);
  assert.equal(originalReader(host),proof.files[host].beforeSource);
 }
 assert.equal(originalReads,paths.length*4+2,'the independent original nested-reader epoch still performs exactly 30 reads');
 let reads=0;const raw=p=>{reads++;return read(p);};
 const reader=gameUiExtractionReader(raw);
 assert.equal(gameUiExtractionReader(reader),reader);
 for(let i=0;i<2;i++){
  assert.equal(project(host,read(host),{readSource:reader}),proof.files[host].beforeSource);
  assert.equal(reader(host),proof.files[host].beforeSource);
 }
 // Original nested-reader epoch: 30 reads; four linked config projections
 // each add exactly the four final lifecycle owners, giving 46.
 assert.equal(reads,paths.length*4+2+lifecycleReads*4);
});

test('actual current Host reaches every direct and transitive consumer with frozen historical results',async()=>{
 const consumers=[
  ['compendium-source-inverse','preCompendiumSource'],
  ['round2-ui-source-inverse','preRound2UiSource'],
  ['relic-art-composition','preRelicArtCompositionSource','relic'],
  ['relic-art-composition','preRelicArtCompositionSource','art'],
  ['relic-round2-composition','preRelicRound2CompositionSource','relic'],
  ['relic-round2-composition','preRelicRound2CompositionSource','round2'],
  ['deck-browse-source-inverse','preDeckBrowseSource'],
  ['deck-delivery-source-composition','preDeckDeliverySource','delivery'],
  ['deck-delivery-source-composition','preDeckDeliverySource','deck'],
  ['delivery-source-composition','preAcceptedDevelopSource'],
  ['pr372-integration-source','preIntegrationSource'],
  ['multi-monster-art-source-inverse','preMultiMonsterArtSource'],
  ['native-monster-art-source-inverse','preNativeMonsterArtSource'],
  ['art-perf-source-composition','projectArtPerfSource','art'],
  ['art-perf-source-composition','projectArtPerfSource','perf'],
  ['battle-life-source-inverse','preBattleLifeSource'],
 ];
 for(const [module,name,target]of consumers){
  const fn=(await import('./helpers/'+module+'.mjs'))[name];
  for(const path of [host,architecture]){
   const current=read(path),old=proof.files[path].beforeSource;
   const expected=fn(path,old,target),actual=fn(path,current,target);
   assert.equal(actual,expected,module+' '+target+' '+path);
   assert.notEqual(actual,current,'the current extraction must be consumed: '+module+' '+path);
  }
 }
});

test('injected readers at shared consumer seams never fall back to live owners',async()=>{
 const {preDeckDeliverySource}=await import('./helpers/deck-delivery-source-composition.mjs');
 const {preIntegrationSource}=await import('./helpers/pr372-integration-source.mjs');
 const {preRound2UiSource}=await import('./helpers/round2-ui-source-inverse.mjs');
 const consumers=[
  readSource=>preDeckDeliverySource(host,read(host),'delivery',{readSource}),
  readSource=>preIntegrationSource(host,read(host),'base',{readSource}),
  readSource=>preRound2UiSource(host,read(host),{readSource}),
 ];
 for(const consume of consumers){
  assert.equal(typeof consume(read),'string');
  for(const owner of paths){
   assert.throws(()=>consume(path=>path===owner?read(path)+'\n-- injected drift\n':read(path)),/linked owner/);
   assert.throws(()=>consume(path=>{if(path===owner)throw Error('injected missing '+owner);return read(path);}),/injected missing/);
  }
  for(const invalid of [null,{},'invalid'])assert.throws(()=>consume(invalid),/linked reader/);
 }
});

test('actual detached filesystem owners reject warm drift and deletion separately for every module',async t=>{
 const root=isolated(t);
 for(const path of [...paths,...lifecycleSources,...lifecycleHelpers,'tests/helpers/game-ui-extraction-source-inverse.mjs','tests/helpers/game-ui-extraction-source-layer.json'])copyHistorical(root,path);
 const {preGameUiExtractionSource:detached}=await import(pathToFileURL(join(root,'tests/helpers/game-ui-extraction-source-inverse.mjs')));
 for(const input of [host,architecture])for(const owner of paths){
  const source=read(input),file=join(root,owner),original=read(owner),expected=detached(input,source);
  writeFileSync(file,original+'\n-- warm linked drift\n');
  assert.throws(()=>detached(input,source),/linked owner/);
  writeFileSync(file,original);assert.equal(detached(input,source),expected);
  rmSync(file);assert.throws(()=>detached(input,source),/ENOENT/);
  writeFileSync(file,original);assert.equal(detached(input,source),expected);
 }
});

test('retirement verifies the full isolated destination before deleting, and revalidates deferred cleanup',t=>{
 const root=isolated(t);for(const path of added)copy(root,path);
 const sourceRoot=process.cwd();
 assert.throws(()=>prepare(sourceRoot,{sourceRoot}),/isolated historical/);
 const last=added.at(-1),file=join(root,last),original=read(last);
 writeFileSync(file,original+'\n-- foreign\n');assert.throws(()=>prepare(root,{sourceRoot}),/retirement module/);
 for(const path of added)assert.doesNotThrow(()=>readFileSync(join(root,path)));
 writeFileSync(file,original);const retire=prepare(root,{sourceRoot});
 writeFileSync(file,original+'\n-- changed after prepare\n');assert.throws(retire,/retirement module/);
 for(const path of added)assert.doesNotThrow(()=>readFileSync(join(root,path)));
 writeFileSync(file,original);retire();for(const path of added)assert.throws(()=>readFileSync(join(root,path)),/ENOENT/);
 // Current native view bytes are admissible only with a fresh complete three-
 // owner source snapshot, and deferred deletion must reauthenticate it.
 const live=join(root,'native-live'),destination=join(root,'native-copy');
 const nativeOwners=[architecture,host,'src/lua/abyss_game_ui_view.lua'];
 // Preserve the independent original three-owner native source epoch. Current
 // combined owners receive their own complete fresh-closure checks below.
 for(const path of nativeOwners){const target=join(live,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,sourceEpoch.proof.targets.native.files[path].source);}
 for(const path of added){const target=join(destination,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,sourceEpoch.proof.targets.native.files[path].source);}
 const nativeRetire=prepare(destination,{sourceRoot:live});
 for(const owner of nativeOwners){
  const path=join(live,owner),original=readFileSync(path,'utf8');
  writeFileSync(path,original+'\n');assert.throws(nativeRetire,/retirement module/);
  for(const module of added)assert.doesNotThrow(()=>readFileSync(join(destination,module)));
  writeFileSync(path,original);
 }
 nativeRetire();for(const path of added)assert.throws(()=>readFileSync(join(destination,path)),/ENOENT/);
});

test('retirement refuses a disappeared prepared destination without deleting any remaining module',t=>{
 const root=mkdtempSync(join(tmpdir(),'game-ui-prepared-missing-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const path of added){
  const target=join(root,path),accepted=sourceEpoch.proof.targets.develop.files[path];
  assert.equal(accepted.sha256,proof.files[path].afterSha256,'reviewed retirement fixture: '+path);
  mkdirSync(dirname(target),{recursive:true});writeFileSync(target,accepted.source);
 }
 const cleanup=prepare(root),missing=added[0];rmSync(join(root,missing));
 assert.throws(cleanup,/retirement module missing after preparation/);
 for(const path of added.slice(1))assert.doesNotThrow(()=>readFileSync(join(root,path)),'no partial retirement after a prepared destination disappears');
 // An independently prepared absent destination remains a legitimate scope.
 prepare(root)();for(const path of added)assert.throws(()=>readFileSync(join(root,path)),/ENOENT/);
});

test('combined retirement freshly authenticates every changed source owner and refuses hard-link aliases',t=>{
 const build=resolve('build');mkdirSync(build,{recursive:true});
 const root=mkdtempSync(join(build,'combined-retirement-'));
 t.after(()=>{const rel=relative(build,root);assert(rel&&!isAbsolute(rel)&&!rel.startsWith('..'));rmSync(root,{recursive:true,force:true});});
 const live=join(root,'combined-live'),destination=join(root,'combined-copy');
 const visits=new Set();
 const readClosure=path=>{visits.add(path);return currentRaw(path);};
 for(const path of added){
  const accepted=sourceEpoch.proof.targets.develop.files[path];
  assert.equal(accepted.sha256,proof.files[path].afterSha256,'exact retirement predecessor identity: '+path);
  const projected=sourceEpoch.preCombinedSource(path,currentRaw(path),{target:'develop',readSource:readClosure});
  assert.equal(projected.replaceAll('\r\n','\n'),accepted.source,'exact live retirement owner: '+path);
 }
 assert(sourceEpoch.proof.owners.every(path=>visits.has(path)),'complete current linked owner set');
 assert(visits.has(pointerInputPath),'complete live pointer replacement');
 const owners=[...visits].filter(path=>path!==retiredControllerPath);
 for(const path of owners){const target=join(live,path);mkdirSync(dirname(target),{recursive:true});copyFileSync(path,target);}
 for(const path of added){const target=join(destination,path);mkdirSync(dirname(target),{recursive:true});copyFileSync(path,target);}
 const retire=prepare(destination,{sourceRoot:live});
 const restoredController=join(live,retiredControllerPath);
 writeFileSync(restoredController,readRetiredController(currentRaw).source);
 assert.throws(retire,/retirement module/,'even an exact retired controller cannot be reintroduced');
 rmSync(restoredController);
 for(const owner of owners){
  const file=join(live,owner),original=readFileSync(file,'utf8');
  writeFileSync(file,original+'\n-- late combined owner drift\n');assert.throws(retire,/retirement module/);
  for(const path of added)assert.doesNotThrow(()=>readFileSync(join(destination,path)),'no deletion before complete source admission');
  writeFileSync(file,original);rmSync(file);assert.throws(retire,/retirement module/);writeFileSync(file,original);
 }
 retire();for(const path of added)assert.throws(()=>readFileSync(join(destination,path)),/ENOENT/);
 const hardCopy=join(root,'hard-copy'),path=added[0],target=join(hardCopy,path);
 mkdirSync(dirname(target),{recursive:true});linkSync(resolve(path),target);
 assert.throws(()=>prepare(hardCopy,{sourceRoot:process.cwd()}),/single link|aliases source/);
 assert.equal(readFileSync(target,'utf8'),readFileSync(path,'utf8'));
});

test('retirement rejects a destination or nested owner junction aliasing the live source',t=>{
 const root=isolated(t),alias=join(root,'live');
 symlinkSync(process.cwd(),alias,'junction');
 assert.throws(()=>prepare(alias,{sourceRoot:process.cwd()}),/isolated historical/);
 const destination=join(root,'destination');mkdirSync(join(destination,'src'),{recursive:true});
 symlinkSync(join(process.cwd(),'src/lua'),join(destination,'src/lua'),'junction');
 assert.throws(()=>prepare(destination,{sourceRoot:process.cwd()}),/aliases source/);
});

test('retirement accepts real repository-local historical copies and preserves every live owner',t=>{
 const build=resolve('build');mkdirSync(build,{recursive:true});
 const root=mkdtempSync(join(build,'history-destination-test-'));
 t.after(()=>{const rel=relative(build,root);assert(rel&&!isAbsolute(rel)&&!rel.startsWith('..'));rmSync(root,{recursive:true,force:true});});
 const before=new Map(added.map(path=>[path,readFileSync(path)]));
 for(const path of added)copy(root,path);
 writeFileSync(join(root,'keep.txt'),'unrelated historical owner');
 const retire=prepare(root);
 assert(added.every(path=>readFileSync(join(root,path)).equals(before.get(path))),'preparation is read-only');
 retire();for(const path of added)assert.throws(()=>readFileSync(join(root,path)),/ENOENT/);
 assert.equal(readFileSync(join(root,'keep.txt'),'utf8'),'unrelated historical owner');
 for(const path of added)assert(readFileSync(path).equals(before.get(path)),`live owner unchanged: ${path}`);
});

test('retirement rejects live Lua directories and source ancestors before any deletion',()=>{
 const sourceRoot=process.cwd(),before=new Map(added.map(path=>[path,readFileSync(path)]));
 for(const directory of [sourceRoot,dirname(sourceRoot),join(sourceRoot,'src'),join(sourceRoot,'src/lua')])
  assert.throws(()=>prepare(directory,{sourceRoot}),/isolated historical/);
 for(const path of added)assert(readFileSync(path).equals(before.get(path)),`protected live owner unchanged: ${path}`);
});

test('repository-local cleanup rejects nested symlink escapes and revalidates all targets before deletion',t=>{
 const build=resolve('build');mkdirSync(build,{recursive:true});
 const root=mkdtempSync(join(build,'history-destination-test-'));
 t.after(()=>{const rel=relative(build,root);assert(rel&&!isAbsolute(rel)&&!rel.startsWith('..'));rmSync(root,{recursive:true,force:true});});
 const live=new Map(added.map(path=>[path,readFileSync(path)]));
 const escaped=join(root,'escaped');mkdirSync(join(escaped,'src'),{recursive:true});
 symlinkSync(resolve('src/lua'),join(escaped,'src/lua'),'junction');
 assert.throws(()=>prepare(escaped),/aliases source/);
 const destination=join(root,'copy');for(const path of added)copy(destination,path);
 const retire=prepare(destination),last=added.at(-1),file=join(destination,last);
 writeFileSync(file,read(last)+'\n-- late destination drift\n');assert.throws(retire,/retirement module/);
 for(const path of added.slice(0,-1))assert(readFileSync(join(destination,path)).equals(live.get(path)),'no earlier deletion before the last owner is validated');
 // Directory junctions exercise the same escape on Windows without requiring
 // developer-mode privileges to create individual file symbolic links.
 rmSync(join(destination,'src/lua'),{recursive:true});symlinkSync(resolve('src/lua'),join(destination,'src/lua'),'junction');
 assert.throws(retire,/aliases source/);
 rmSync(destination,{recursive:true});symlinkSync(process.cwd(),destination,'junction');
 assert.throws(retire,/destination changed after preparation/);
 for(const path of added)assert(readFileSync(path).equals(live.get(path)),`symlink escape preserved live owner: ${path}`);
});

test('real filesystem traces distinguish foreign/old inputs from fresh equivalent and warm owner reads',t=>{
 const root=isolated(t),reads={},opens={};
 for(const mode of ['foreign','old','equivalent','warm-drift','warm-missing']){
  const directory=join(root,mode);mkdirSync(directory);
  copyIntegrationSourceClosure(directory);
  for(const path of [...paths,...lifecycleSources,...lifecycleHelpers,'tests/helpers/game-ui-extraction-source-inverse.mjs','tests/helpers/game-ui-extraction-source-layer.json','tests/helpers/game-ui-extraction-read-probe.mjs'])copyHistorical(directory,path);
  const trace=join(root,mode+'.trace.json');
  const result=spawnSync(process.execPath,['--trace-event-file-pattern='+trace,'tests/helpers/game-ui-extraction-read-probe.mjs',mode],{cwd:directory,encoding:'utf8',timeout:30000,maxBuffer:1024*1024,windowsHide:true});
  assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);
  const events=JSON.parse(readFileSync(trace,'utf8')).traceEvents.filter(event=>event.ph==='B');
  reads[mode]=events.filter(event=>event.name==='fs.sync.read').length;
  opens[mode]=events.filter(event=>event.name==='fs.sync.open').length;
  if(process.env.ABYSS_SOURCE_EVIDENCE_DIR){
   const evidence=process.env.ABYSS_SOURCE_EVIDENCE_DIR;mkdirSync(evidence,{recursive:true});
   copyFileSync(trace,join(evidence,'game-ui-'+mode+'.trace.json'));
   writeFileSync(join(evidence,'game-ui-'+mode+'.stdout.log'),result.stdout);writeFileSync(join(evidence,'game-ui-'+mode+'.stderr.log'),result.stderr);
  }
 }
 assert.equal(reads.foreign,0);assert.equal(reads.old,0);
 assert.equal(reads.equivalent,paths.length*2+lifecycleReads*4);
 assert.equal(reads['warm-drift'],paths.length+lifecycleReads*2);assert.equal(reads['warm-missing'],paths.length-1+lifecycleReads*2);
 assert.deepEqual(opens,{foreign:0,old:0,equivalent:paths.length*2+lifecycleReads*4,'warm-drift':paths.length+lifecycleReads*2,'warm-missing':paths.length+lifecycleReads*2});
 process.stdout.write('GAME_UI_EXTRACTION_FS_READS '+JSON.stringify({reads,opens})+'\n');
});

// Windows job 137561143801 spent almost 42 minutes in this one file. The
// expensive cases and their independent filesystem fixtures can run in pairs.
const firstLane=new Set([
 'actual current Host reaches every direct and transitive consumer with frozen historical results',
 'one complete extraction restores immutable full Host/config and authenticates each fresh owner',
 'portrait demand layer authenticates fresh complete owners and rejects warm drift before entering the prior epoch',
 'retirement verifies the full isolated destination before deleting, and revalidates deferred cleanup',
 'retirement rejects live Lua directories and source ancestors before any deletion',
]);
const lanes=[cases.filter(([name])=>firstLane.has(name)),cases.filter(([name])=>!firstLane.has(name))];
assert.equal(lanes[0].length,firstLane.size,'all first-lane cases are registered');
assert.equal(new Set(cases.map(([name])=>name)).size,cases.length,'every registered case is unique');
const laneFlag='--isolated-game-ui-source-lane';
if(process.argv[2]===laneFlag){
 const lane=lanes[Number(process.argv[3])];assert(lane,'registered GameUI source lane');
 for(const entry of lane)nodeTest(...entry);
}else if(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'
 &&availableParallelism()>=2&&!hasTestNameFilter()){
 nodeTest('Windows GameUI source replays',async()=>{
  const outcomes=await Promise.allSettled(lanes.map((lane,index)=>runIsolatedTest(import.meta.url,[laneFlag,String(index)],[],lane.length)));
  for(const result of outcomes){
   if(result.status==='rejected')throw result.reason;
   process.stdout.write(result.value);
  }
 });
}else{
 for(const entry of cases)nodeTest(...entry);
}
