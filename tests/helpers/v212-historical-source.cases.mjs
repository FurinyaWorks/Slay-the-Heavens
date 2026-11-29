import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {sourceEpoch} from './closeout-source-epoch.mjs';
import {integrationClosureBytes} from './copy-integration-source-closure.mjs';
import {beforeV212HistoricalSource,beforeV212Wiring,v212HistoricalRead,beforeV212Inventory,beforeV212RuntimeInventory,assertV212RawInventory,v212HistoricalProof,withV212RuntimeBatch,v212MenuCheckpoint,v212MenuPriorInventory,v212CalibrationCheckpoint,v212CurrentSourceEpoch} from './v212-historical-source.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');

test('v2.1.2 original art helper materialization binds the complete Git closure and freshly rejects changed inputs',async()=>{
 const {v212OriginalArtHelperSources}=await import('./v212-original-art-helpers.mjs');
 const sources=v212OriginalArtHelperSources(),checkpoint=v212HistoricalProof.historicalCheckpoints.originalArt98;
 assert.equal(checkpoint.commit,'98fef95d047652aa6a8880241ddff28ef320a484');
 assert.equal(Object.keys(sources).length,99);
 assert.deepEqual(Object.keys(sources),Object.keys(checkpoint.helperInventory));
 for(const [path,source]of Object.entries(sources)){
  assert.equal(hash(source),checkpoint.helperInventory[path].sha256,path);
  assert.equal(createHash('sha1').update(`blob ${source.length}\0`).update(source).digest('hex'),checkpoint.helperInventory[path].gitBlob,path);
 }
 for(const changed of ['tests/fixtures/ready-art-original-helper-sources.json','tests/fixtures/art-feature-original-helper-sources.json',
  'tests/helpers/art-perf-source-composition.mjs','tests/helpers/pr323-accepted-source-inverse.mjs','tests/fixtures/open-pr-source-composition.json.gz']){
  let mode='good';
  const read=path=>{
   if(path===changed&&mode==='missing')throw Object.assign(new Error('missing original input'),{code:'ENOENT'});
   const bytes=readFileSync(path);
   return path===changed&&mode==='drift'?Buffer.concat([bytes,Buffer.from('\n')]):bytes;
  };
  assert.deepEqual(v212OriginalArtHelperSources(read),sources);
  for(mode of ['drift','missing'])assert.throws(()=>v212OriginalArtHelperSources(read));
  mode='good';assert.deepEqual(v212OriginalArtHelperSources(read),sources,'warm recovery freshly validates every helper input');
 }
 const path='tests/helpers/pr323-accepted-source-inverse.mjs',original=Buffer.from(sources[path]);
 sources[path].fill(0);
 assert.deepEqual(v212OriginalArtHelperSources()[path],original,'a returned copy cannot authorize or alter the next materialization');
 assert.throws(()=>v212OriginalArtHelperSources(null),/original helper raw reader/);
});

test('v2.1.2 current admission authenticates actual raw inputs before historical projection and again before return',()=>{
 const current=v212CurrentSourceEpoch(sourceEpoch),path='config/architecture.json',source=readFileSync(path,'utf8');
 const expected=sourceEpoch.proof.targets.develop.files[path].source,reads=[];
 const raw=(file,encoding)=>{reads.push(file);return readFileSync(file,encoding);};
 const project=(input=source,readSource=raw)=>current.preCombinedSource(path,input,{target:'develop',readSource});
 assert.equal(project(),expected);assert.deepEqual(reads,[...current.owners,...current.owners]);
 reads.length=0;assert.equal(project(source.replaceAll('\n','\r\n')),expected);assert.deepEqual(reads,[...current.owners,...current.owners]);
 for(const input of [sourceEpoch.proof.current[path].source,expected,source+'\n',source.slice(1),source.replace('\n','\r\n'),null,{},17]){
  reads.length=0;assert.equal(project(input),input);assert.deepEqual(reads,[],'old and foreign inputs never borrow current authorization');
 }
 assert.throws(()=>project(source,file=>sourceEpoch.proof.current[file]?.source??null),/linked runtime identity/);
 for(const reader of [null,false,0,{},[]])assert.throws(()=>project(source,reader),/current runtime reader/);
 for(const target of ['foreign','',null,undefined,'__proto__'])assert.throws(()=>current.preCombinedSource(path,source,{target,readSource:raw}),/unknown source target/);
 let visits=0;
 assert.throws(()=>project(source,(file,encoding)=>{
  const text=readFileSync(file,encoding);
  return file===path&&++visits===2?text+'\n':text;
 }),/linked runtime identity/,'exit rechecks the actual source after entry succeeded');
 reads.length=0;assert.equal(project(),expected);assert.deepEqual(reads,[...current.owners,...current.owners],'a failed call grants nothing to the next reader');
 // Current admission is synchronous: delayed work cannot outlive the exit check.
 for(const project of [async()=>expected,()=>Promise.resolve(expected),()=>({then(){}})]){
  assert.throws(()=>v212CurrentSourceEpoch({...sourceEpoch,preCombinedSource:project})
   .preCombinedSource(path,source,{target:'develop',readSource:raw}),/synchronous current source projection/);
 }
 reads.length=0;assert.equal(project(),expected);assert.deepEqual(reads,[...current.owners,...current.owners],'rejected asynchronous projections grant no next-call authorization');
 const foreign='src/lua/v212_unregistered_runtime_probe.lua';let created=false;
 try{writeFileSync(foreign,'return {}\n',{flag:'wx'});created=true;assert.throws(()=>project(),/complete raw v2.1.2 runtime discovery/);}
 finally{if(created)unlinkSync(foreign);}
 reads.length=0;assert.equal(project(),expected);assert.deepEqual(reads,[...current.owners,...current.owners]);
 const sourceRoot=mkdtempSync(join(tmpdir(),'v212-current-root-'));
 try{
  for(const owner of current.owners){const target=join(sourceRoot,owner);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,readFileSync(owner));}
  const isolated=v212CurrentSourceEpoch(sourceEpoch,{sourceRoot});
  const projectIsolated=()=>isolated.preCombinedSource(path,source,{target:'develop'});
  assert.equal(projectIsolated(),expected,'an explicit current source root owns both discovery and default fresh reads');
  const owner=current.owners.at(-1),file=join(sourceRoot,owner),original=readFileSync(file);
  writeFileSync(file,Buffer.concat([original,Buffer.from('\n')]));
  assert.throws(projectIsolated,/linked runtime identity/,'a clean working directory cannot authorize a changed detached owner');
  writeFileSync(file,original);assert.equal(projectIsolated(),expected);
  unlinkSync(file);assert.throws(projectIsolated,/complete raw v2.1.2 runtime discovery/);
  writeFileSync(file,original);assert.equal(projectIsolated(),expected);
  const added=join(sourceRoot,foreign);writeFileSync(added,'return {}\n');
  assert.throws(projectIsolated,/complete raw v2.1.2 runtime discovery/);unlinkSync(added);
  const mutating=v212CurrentSourceEpoch({...sourceEpoch,preCombinedSource(...args){
   const result=sourceEpoch.preCombinedSource(...args);writeFileSync(file,Buffer.concat([original,Buffer.from('\n')]));return result;
  }},{sourceRoot});
  assert.throws(()=>mutating.preCombinedSource(path,source,{target:'develop'}),/linked runtime identity/,'exit validation remains bound to the same detached root');
  writeFileSync(file,original);assert.equal(projectIsolated(),expected,'a failed detached projection grants no retry authorization');
 }finally{rmSync(sourceRoot,{recursive:true,force:true});}
});

test('v2.1.2 historical continuation accepts exact Git sources and rejects unknown, partial and mixed-ending inputs',()=>{
 const path='scripts/check-lua-static.mjs',raw=readFileSync(path,'utf8'),row=v212HistoricalProof.files[path];
 const prior=beforeV212HistoricalSource(path,raw);
 assert.equal(hash(prior),row.before.sha256);
 assert.notEqual(prior,raw);
 assert.equal(beforeV212HistoricalSource(path,raw.replaceAll('\n','\r\n')),prior.replaceAll('\n','\r\n'));
 for(const drift of [raw+'\n',raw.slice(1),raw.slice(0,-1),raw.replace('\n','\r\n'),null,{},17])assert.equal(beforeV212HistoricalSource(path,drift),drift);
 for(const invalid of [null,undefined,false,17,{}])assert.equal(v212HistoricalRead(()=>invalid)(path,'utf8'),invalid,'invalid reader values cannot acquire a historical source');
 for(const foreign of ['__proto__','constructor','foreign/'+path])assert.equal(beforeV212HistoricalSource(foreign,raw),raw);
 for(const file of Object.keys(v212HistoricalProof.wiring)){
  const source=readFileSync(file,'utf8'),before=beforeV212HistoricalSource(file,source);
  assert.equal(beforeV212Wiring(file,source),v212HistoricalProof.wiring[file].before.source,'complete own-wiring Git predecessor: '+file);
  for(const drift of [source+'\n',source.slice(1),source.replace('\n','\r\n')])assert.equal(beforeV212Wiring(file,drift),drift,'unknown own-wiring stays visible: '+file);
  assert.equal(beforeV212HistoricalSource(file,source.replaceAll('\n','\r\n')),before.replaceAll('\n','\r\n'),'wiring preserves homogeneous CRLF: '+file);
 }
 const copied='tests/helpers/refined-release-source.mjs',copySource=readFileSync(copied,'utf8'),copySha='3b55f033d708eed73deb6f0507f9b178f536dff3c2063aa619d9a92fb018a3e0';
 for(const source of [copySource,copySource.replaceAll('\n','\r\n')])assert.equal(hash(integrationClosureBytes(copied,Buffer.from(source))),copySha,'original isolated helper copy identity');
 for(const source of [copySource+'\n',copySource.slice(1)])assert.notEqual(hash(integrationClosureBytes(copied,Buffer.from(source))),copySha,'helper copier keeps foreign wiring visible');
 for(const [name,checkpoint]of Object.entries(v212HistoricalProof.historicalCheckpoints)){
  const read=v212HistoricalRead(readFileSync,readFileSync,name);
  assert(Object.isFrozen(checkpoint)&&Object.isFrozen(checkpoint.files));
  for(const [path,row]of Object.entries(checkpoint.files)){
   assert.equal(read(path,'utf8'),row.before.source,'complete named Git input: '+name+'/'+path);
   if(row.after===null){
    assert.throws(()=>readFileSync(path,'utf8'),{code:'ENOENT'},'explicit retired checkpoint path: '+path);
    const denied=Object.assign(Error('reader denied'),{code:'EACCES'});
    assert.throws(()=>v212HistoricalRead(()=>{throw denied;},readFileSync,name)(path,'utf8'),error=>error===denied,'only an explicit missing retired file can select its predecessor');
    continue;
   }
   const raw=readFileSync(path,'utf8');
   for(const drift of [raw+'\n',raw.slice(1),raw.replace('\n','\r\n')]){
    const foreign=v212HistoricalRead((file,encoding)=>file===path?drift:readFileSync(file,encoding),readFileSync,name);
    assert.equal(foreign(path,'utf8'),drift,'a named historical view cannot hide unknown bytes');
   }
  }
  if(checkpoint.runtimeInventory){
   assert.equal(checkpoint.commit,'fdfe03927a73c7c534f3614c1b1766093b010c60');
   assert.equal(Object.keys(checkpoint.runtimeInventory).length,354,'complete #896 Git runtime inventory');
   withV212RuntimeBatch(()=>{for(const [path,row]of Object.entries(checkpoint.runtimeInventory)){
    const source=read(path,'utf8');assert.equal(hash(source),row.sha256,'complete checkpoint source: '+path);
    assert.equal(createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex'),row.gitBlob,'checkpoint Git blob: '+path);
   }});
  }
  const outside='scripts/check-lua-static.mjs';
  assert.equal(read(outside,'utf8'),readFileSync(outside,'utf8'),'named historical views retain their exact path scope');
 }
 for(const name of ['unknown','__proto__','constructor'])assert.throws(()=>v212HistoricalRead(readFileSync,readFileSync,name),/known historical Git checkpoint/);
 for(const view of [null,{},17])assert.throws(()=>v212HistoricalRead(readFileSync,readFileSync,view),/known historical source view/);
 const checkpointPath='src/lua/abyss_deck_ui.lua',checkpointDrift=(file,encoding)=>readFileSync(file,encoding)+(file==='src/lua/abyss_game_ui_view.lua'?'\n':'');
 const checked=v212HistoricalRead(readFileSync,checkpointDrift,'mapDeckHotfix');
 assert.throws(()=>checked(checkpointPath,'utf8'),/linked runtime identity/,'named runtime checkpoints retain the fresh actual closure');
 const receipt=v212HistoricalProof.runtimeReceipt;
 assert.equal(hash(JSON.stringify(sourceEpoch.proof.current)),'8c8d8f321825ef176854520c2750a3769c76f8f226cf3961f8862d0e3a70c82b','unchanged independent runtime receipt');
 assert.equal(receipt.sourceEpochCurrentSha256,hash(JSON.stringify(sourceEpoch.proof.current)));
 for(const [file,binding]of Object.entries(receipt.files)){
  assert.equal(binding.before.source,sourceEpoch.proof.current[file].source,'original complete runtime receipt: '+file);
  assert.equal(binding.before.sha256,sourceEpoch.proof.current[file].sha256,file);
 }
});

test('v2.1.2 inventory retains new raw tests and rejects missing, duplicate, unknown or changed additions',()=>{
 const p=v212HistoricalProof.inventory;
 for(const kind of ['js','lua']){
  const after=p.after[kind],prior=beforeV212Inventory(after,kind);
  assert.deepEqual(prior,p.before[kind]);
  assertV212RawInventory(after,kind);
  const added=after.find(path=>!prior.includes(path));assert(added);
  for(const bad of [after.slice(1),[...after,after[0]],[...after,'tests/foreign.test.mjs'],after.filter(path=>path!==added),prior])assert.throws(()=>assertV212RawInventory(bad,kind),/inventory/);
  assert.throws(()=>beforeV212Inventory(after,kind,(path,encoding)=>readFileSync(path,encoding)+(path===added?'\n':'')),/added inventory source/);
 }
 const checkpoint=v212MenuCheckpoint();
 assert.equal(checkpoint.commit,'dd410cdfba19475b99ae3e2aa89a5d1aa36d2e7c');
 assert.equal(checkpoint.inventory.js.length,895);assert.equal(checkpoint.inventory.lua.length,1439);
 assert(Object.isFrozen(checkpoint)&&Object.isFrozen(checkpoint.inventory)&&Object.isFrozen(checkpoint.inventory.js)&&Object.isFrozen(checkpoint.sources));
 assert.throws(()=>checkpoint.inventory.js.pop(),TypeError);
 for(const kind of ['js','lua']){
  const paths=checkpoint.inventory[kind];
  assert.deepEqual(v212MenuPriorInventory(paths,kind),p.before[kind]);
  for(const bad of [paths.slice(1),[...paths,paths[0]],[...paths,'foreign'],p.before[kind]])assert.throws(()=>v212MenuPriorInventory(bad,kind),/checkpoint.*discovery/);
  if(p.after[kind].length!==paths.length)assert.throws(()=>v212MenuPriorInventory(p.after[kind],kind),/checkpoint.*discovery/);
 }
 for(const path of checkpoint.algorithmInputs){
  assert.throws(()=>v212MenuCheckpoint((file,encoding)=>readFileSync(file,encoding)+(file===path?'\n':'')),/checkpoint scheduling source/);
  assert.throws(()=>v212MenuCheckpoint((file,encoding)=>{if(file===path)throw Error('missing checkpoint input');return readFileSync(file,encoding);}),/missing checkpoint input/);
 }
 assert.equal(v212MenuCheckpoint().commit,checkpoint.commit,'warm or rejected checkpoint reads retain no authorization');
 const calibration=v212CalibrationCheckpoint();
 assert.equal(calibration.commit,'41a99579e41ea685a1d71d9ce6e6e603839968db');
 assert.equal(calibration.tree,'65f5bb53e19fd6055488b928865804e132285fc2');
 assert.equal(calibration.inventory.js.length,725);assert.equal(calibration.inventory.lua.length,1356);
 assert(calibration.inventory.js.includes('tests/relic-view-controller-click.test.mjs'),'the original observation tree retains the subsequently retired test');
 assert(Object.isFrozen(calibration)&&Object.isFrozen(calibration.inventory)&&Object.isFrozen(calibration.inventory.lua));
 assert.throws(()=>calibration.inventory.js.pop(),TypeError);
 assert.throws(()=>v212CalibrationCheckpoint((file,encoding)=>readFileSync(file,encoding)+'\n'),/checkpoint scheduling source/);
 const rawRuntime=Object.keys(v212HistoricalProof.currentRuntime).sort();
 assert.deepEqual(beforeV212RuntimeInventory(rawRuntime),Object.keys(sourceEpoch.proof.current).sort());
 for(const drift of [rawRuntime.slice(1),[...rawRuntime,rawRuntime[0]],[...rawRuntime,'src/lua/foreign.lua'],Object.keys(sourceEpoch.proof.current)])assert.throws(()=>beforeV212RuntimeInventory(drift),/raw.*runtime discovery/);
 assert.throws(()=>beforeV212RuntimeInventory(rawRuntime,(path,encoding)=>readFileSync(path,encoding)+'\n'),/linked runtime identity/);
});

test('v2.1.2 production predecessors require a fresh complete runtime closure after warm reads',()=>{
 const path='src/lua/abyss_effects.lua',raw=readFileSync(path,'utf8');
 const read=v212HistoricalRead();assert.notEqual(read(path,'utf8'),raw);
 const retired=Object.entries(v212HistoricalProof.files).find(([file,row])=>file.startsWith('src/lua/')&&row.after===null);
 assert(retired);assert.equal(read(retired[0],'utf8'),retired[1].before.source,'only an explicitly retired Git path is reconstructed');
 const recreated=v212HistoricalRead((file,encoding)=>file===retired[0]?'foreign replacement\n':readFileSync(file,encoding));
 assert.equal(recreated(retired[0],'utf8'),'foreign replacement\n','a recreated path is never replaced with archived evidence');
 assert.throws(()=>read('tests/unregistered-historical-file.mjs','utf8'),/ENOENT/);
 const other='src/lua/abyss_game_ui_view.lua';
 const drift=(file,encoding)=>readFileSync(file,encoding)+(file===other?'\n':'');
 assert.throws(()=>beforeV212HistoricalSource(path,raw,drift),/v2.1.2 linked runtime identity/);
 assert.throws(()=>beforeV212HistoricalSource(path,raw,(file,encoding)=>{if(file===other)throw Object.assign(new Error('missing'),{code:'ENOENT'});return readFileSync(file,encoding);}),/v2.1.2 linked runtime missing/);
 let changed=false;
 const changing=(file,encoding)=>readFileSync(file,encoding)+(changed&&file===other?'\n':'');
 assert.throws(()=>withV212RuntimeBatch(()=>{changed=true;},{read:changing}),/v2.1.2 linked runtime identity/);
 assert.throws(()=>withV212RuntimeBatch(()=>{throw Error('projection failed');}),/projection failed/);
 assert.throws(()=>withV212RuntimeBatch(()=>{}, {read:drift}),/v2.1.2 linked runtime identity/);
 assert.equal(withV212RuntimeBatch(()=>42),42,'exceptions do not retain batch authorization');
 assert.throws(()=>withV212RuntimeBatch(()=>withV212RuntimeBatch(()=>{}, {read:drift})),/different runtime batch reader/);
 assert.throws(()=>withV212RuntimeBatch(()=>{}, {identity:'foreign'}),/runtime batch identity/);
 assert.throws(()=>withV212RuntimeBatch(async()=>{}),/synchronous runtime batch/);
 assert.throws(()=>withV212RuntimeBatch(()=>Promise.resolve()),/synchronous runtime batch/);
 assert.equal(withV212RuntimeBatch(()=>withV212RuntimeBatch(()=>7)),7,'same-reader synchronous nesting is bounded by the outer validation');
});
