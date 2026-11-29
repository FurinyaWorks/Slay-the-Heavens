import {retiredControllerPath} from './helpers/input-retirement-source.mjs';
import {currentProductionRereads,releaseArchitectureReadTrace} from './helpers/current-production-source-reads.mjs';
import {beforePc13ThenV2UiHudSource} from './helpers/pc13-reward-cover-source.mjs';
import {preDefectActorSource} from './helpers/defect-actor-source-epoch.mjs';
import test from 'node:test';
import {officialUiRepairProof,preOfficialUiRepairSource} from './helpers/official-ui-repair-source-epoch.mjs';
import {preOfficialUiRepairEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {closeoutCiProof,closeoutRead} from './helpers/closeout-ci-source.mjs';
import {exactSourceMatches} from './helpers/source-fingerprint.mjs';
import {beforeReleaseEnemyClearance} from './helpers/release-enemy-clearance-source.mjs';
import {beforeMapDeckSource} from './helpers/release-map-deck-source.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync as diskReadFileSync,mkdtempSync,rmSync,writeFileSync,unlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sourceEpoch as currentSourceEpoch,preComponentUiEpoch as sourceEpoch,preEncounterFormationEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {preComponentUiCiSource} from './helpers/component-ui-ci-source-inverse.mjs';
import {componentUiSourceEpoch} from './helpers/component-ui-source-epoch.mjs';
import {jointUiSourceAt} from './helpers/joint-ui-source-epoch.mjs';
import {encounterFormationEpoch} from './helpers/encounter-formation-source-epoch.mjs';
import {copyIntegrationSourceClosure} from './helpers/copy-integration-source-closure.mjs';
import {closeoutPriorEpoch,ciRepairSourceEpoch,stsStyleEpoch,menuRedEpoch,sourceEpoch as closeoutEpoch} from './helpers/closeout-source-epoch.mjs';
const path='src/lua/abyss_encounter_formation.lua',proof=sourceEpoch.proof,prior=preEncounterFormationEpoch.proof;
const raw=p=>proof.current[p]?.source??null;
// The original 51-owner assertions describe the frozen Formation predecessor.
// Current UI admission is independently checked against all raw owners below.
// Original Formation assertions read its explicit frozen predecessor view.
// Actual composed raw owners are independently checked by currentSourceEpoch below.
const rawCurrent=file=>diskReadFileSync(file,'utf8');
const noncombatPriorRead=currentSourceEpoch.combinedReader(rawCurrent,'noncombatPrior');
const componentRead=file=>jointUiSourceAt(file,beforePc13ThenV2UiHudSource(file,noncombatPriorRead(file),rawCurrent),'component');
const formationRead=file=>preComponentUiCiSource(file,
 componentUiSourceEpoch.preCombinedSource(file,componentRead(file),{target:'componentPrior',readSource:componentRead}));
function prepareFormationRead(readRaw){
 const observed=new Map(),projected=new Map();
 function observe(file){
  const source=readRaw(file);
  if(observed.has(file))assert(source===observed.get(file),'fresh Formation raw owner: '+file);
  else observed.set(file,source);
  return source;
 }
 currentSourceEpoch.withCombinedProjection(path,observe(path),{target:'noncombatPrior',readSource:observe},(_,readPrior)=>{
  const mapOwner='src/lua/abyss_map_ui.lua';
  const readComponent=file=>{
   if(file===mapOwner){
    const live=observe(file);
    const checked=beforeMapDeckSource(file,live,observe);
    assert(exactSourceMatches(checked,{sha256:'fb810b72598b856b1c28b9c9fedd52642fed5052a5670a6aebe84f0d28def11b',gitBlob:'6908675cbbd22c020ea7bdea316c2b600481bc49'}),
     'exact checked Map Deck owner before replaying the sealed Component UI input');
    return componentUiSourceEpoch.proof.current[file].source;
   }
   return jointUiSourceAt(file,beforePc13ThenV2UiHudSource(file,readPrior(file),observe),'component');
  };
  componentUiSourceEpoch.withCombinedProjection(path,readComponent(path),{target:'componentPrior',readSource:readComponent},(_,read)=>{
   for(const owner of proof.owners)projected.set(owner,preComponentUiCiSource(owner,read(owner)));
  });
 });
 const read=owner=>{
  assert(projected.has(owner),'exact Formation replay owner: '+owner);
  observe(owner);
  return projected.get(owner);
 };
 // The deterministic view is based on this exact raw cohort. Each replay
 // rereads every observed source before and after use, including linked inputs
 // outside the historical owner list, and rereads each requested raw owner.
 function confirmCohort(){for(const owner of observed.keys())observe(owner);}
 return use=>{
  confirmCohort();
  try{return use(read);}finally{confirmCohort();}
 };
}
test('Encounter formation outer epoch preserves every prior binding and exact frozen production byte',()=>{
 assert.equal(encounterFormationEpoch.proof.currentCommit,'fb04fd36ab4fbdba71c0da08bf71d2899143f69b');
 assert.equal(proof.currentCommit,prior.currentCommit);
 assert.equal(proof.currentTreeCommitted,false);
 assert.match(proof.encounterFormationCurrentCommitRole,/base only/);
 assert.equal(raw(path),formationRead(path).replaceAll('\r\n','\n'));
 assert.deepEqual(encounterFormationEpoch.proof.targets.prior.files[path],prior.current[path]);
 assert.deepEqual(proof.targets.encounterFormationPrior.files,prior.current);
 for(const [name,target]of Object.entries(prior.targets))assert.deepEqual(proof.targets[name],target,name);
 for(const [file,binding]of Object.entries(prior.current))if(file!==path)assert.deepEqual(proof.current[file],binding,file);
 assert.deepEqual(proof.owners,[...prior.owners,path]);assert.equal(proof.owners.length,51);
});
test('all advertised historical targets restore Encounter formation from LF and CRLF without rewriting originals',()=>{
 for(const [target,record]of Object.entries(proof.targets)){
  const expected=record.files[path]?.source??raw(path);
  for(const source of [raw(path),raw(path).replaceAll('\n','\r\n')])assert.equal(sourceEpoch.preCombinedSource(path,source,{target,readSource:raw}),expected,target);
  let reads=0;const original=record.files[path]?.source;
  assert.equal(sourceEpoch.preCombinedSource(path,original,{target,readSource(){reads++;throw Error('unexpected read');}}),original);assert.equal(reads,0);
 }
});
test('current facade retains exact config identity and rechecks all 51 owners after warm success',()=>{
 const file='config/architecture.json',source=raw(file),target='actor';
 let calls=0;assert.equal(sourceEpoch.preCombinedSource(file,source,{target,readSource:p=>{calls++;return raw(p);}}),proof.targets.actor.files[file].source);assert.equal(calls,51);
 for(const owner of proof.owners){
  let bad=false;const readSource=p=>bad&&p===owner?raw(p)+'\n':raw(p);
  sourceEpoch.preCombinedSource(file,source,{target,readSource});bad=true;
  assert.throws(()=>sourceEpoch.preCombinedSource(file,source,{target,readSource}),/linked owner identity/,owner);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,raw(path),{target:'encounterFormationPrior',readSource:p=>p===owner?null:raw(p)}),/linked owner identity/,owner);
 }
});
test('foreign bytes never authorize reads and composed readers preserve explicit raw reader ownership',()=>{
 for(const target of Object.keys(proof.targets))for(const source of [raw(path)+'\n',raw(path).slice(1),null,undefined,{},17]){
  let reads=0;assert.equal(sourceEpoch.preCombinedSource(path,source,{target,readSource(){reads++;throw Error('unexpected read');}}),source);assert.equal(reads,0);
 }
 const reader=sourceEpoch.combinedReader(raw,'encounterFormationPrior');assert.equal(reader(path),prior.current[path].source);
 assert.equal(sourceEpoch.combinedReader(reader,'encounterFormationPrior'),reader);
 const retargeted=sourceEpoch.combinedReader(reader,'actor');assert.equal(retargeted(path),proof.targets.actor.files[path].source);
 assert.throws(()=>sourceEpoch.combinedReader(null,'actor'),/reader/);
});
test('isolated authenticated helper closure retains the exact Encounter formation epoch and rejects owner drift',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'formation-epoch-closure-'));
 try{
  copyIntegrationSourceClosure(directory);
  const isolated=(await import(pathToFileURL(join(directory,'tests/helpers/combined-epoch/source-epoch.mjs')).href)).preComponentUiEpoch;
  assert.deepEqual(isolated.proof,proof);
  assert.equal(isolated.preCombinedSource(path,raw(path),{target:'encounterFormationPrior',readSource:raw}),prior.current[path].source);
  assert.throws(()=>isolated.preCombinedSource(path,raw(path),{target:'encounterFormationPrior',readSource:p=>p===path?raw(p)+'\n':raw(p)}),/linked owner identity/);
 }finally{rmSync(directory,{recursive:true,force:true});}
});


test('unknown source targets are rejected rather than gaining an identity fallback',()=>{
 for(const target of ['unknown','',undefined,null]){
  assert.throws(()=>sourceEpoch.preCombinedSource(path,raw(path),{target,readSource:raw}),/unknown source target/);
  assert.throws(()=>sourceEpoch.combinedReader(raw,target)(path),/unknown source target/);
 }
});

test('configuration layout admission preserves exact tokens and freshly authenticates all 51 current raw owners',async()=>{
 const {preComponentUiEpoch:sourceEpoch}=await import('./helpers/combined-epoch/source-epoch.mjs');
 const proof=sourceEpoch.proof,path='config/architecture.json',source=proof.current[path].source;
 const raw=p=>proof.current[p]?.source??null,expected=proof.targets.actor.files[path].source;
 assert.equal(proof.owners.length,51);
 const layouts=[JSON.stringify(JSON.parse(source)),JSON.stringify(JSON.parse(source),null,'\t'),source+'\n\t '];
 for(const input of layouts){
  let calls=0;assert.equal(sourceEpoch.preCombinedSource(path,input,{target:'actor',readSource:p=>{calls++;return raw(p);}}),expected);
  assert.equal(calls,51);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,input,{target:'actor',readSource:null}),/reader/);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,input,{target:'actor',readSource:p=>p===path?input:raw(p)}),/linked owner identity/);
 }
 for(const owner of proof.owners){
  let drift=false;const reader=p=>drift&&p===owner?raw(p)+'\n':raw(p);
  sourceEpoch.preCombinedSource(path,layouts[0],{target:'actor',readSource:reader});drift=true;
  assert.throws(()=>sourceEpoch.preCombinedSource(path,layouts[0],{target:'actor',readSource:reader}),/linked owner identity/);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,layouts[0],{target:'actor',readSource:p=>p===owner?null:raw(p)}),/linked owner identity/);
 }
 const variants=[source.replace('"layers"','"layers": {}, "layers"'),source.replace('"layers"','"laye\\u0072s"'),JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(source)).reverse())),'\ufeff'+source,source+'-- invalid',source+'\u00a0'];
 for(const input of variants){let calls=0;assert.equal(sourceEpoch.preCombinedSource(path,input,{target:'actor',readSource(){calls++;throw Error('unexpected');}}),input);assert.equal(calls,0);}
});

test('outer foreign-source fallback preserves invalid raw-reader semantics',()=>{
 for(const target of Object.keys(proof.targets))for(const source of ['foreign source',null,{},17])for(const readSource of [null,false,0,{}])
  assert.equal(sourceEpoch.preCombinedSource(path,source,{target,readSource}),source);
});

test('live LF and CRLF raw owner reads authenticate 51 current owners on every call',()=>{
 const config='config/architecture.json',expected=proof.targets.actor.files[config].source;
 let rawDrift;
 const withFormationRead=prepareFormationRead(file=>rawCurrent(file)+(file===rawDrift?'\n':''));
 const {input,formation}=withFormationRead(read=>({input:read(config),formation:read(path)}));
 rawDrift='src/lua/abyss_battle_actions.lua';
 assert.throws(()=>withFormationRead(()=>assert.fail('drifted raw cohort authorized the old view')),/fresh Formation raw owner: src\/lua\/abyss_battle_actions.lua/);
 rawDrift=undefined;
 assert.throws(()=>withFormationRead(()=>{rawDrift='src/lua/abyss_battle_actions.lua';}),
  /fresh Formation raw owner: src\/lua\/abyss_battle_actions.lua/);
 rawDrift='src/lua/abyss_map_ui.lua';
 assert.throws(()=>withFormationRead(()=>assert.fail('drifted raw map authorized the old view')),
  /fresh Formation raw owner: src\/lua\/abyss_map_ui.lua/);
 rawDrift=undefined;
 for(const crlf of [false,true]){
  const seen=[];let corrupt=null,missing=null;
  const project=(path,input,target)=>withFormationRead(read=>{
   const live=file=>{
    seen.push(file);if(file===missing)return null;
    const bytes=read(file).replaceAll('\r\n','\n');
    return file===corrupt?bytes+'\n':crlf?bytes.replaceAll('\n','\r\n'):bytes;
   };
   return sourceEpoch.preCombinedSource(path,input,{target,readSource:live});
  });
  for(let repeat=0;repeat<2;repeat++){seen.length=0;assert.equal(project(config,input,'actor'),expected);assert.deepEqual(seen,proof.owners);}
  for(const owner of proof.owners){
   corrupt=owner;assert.throws(()=>project(config,input,'actor'),/linked owner identity/,owner);corrupt=null;
   missing=owner;assert.throws(()=>project(path,formation,'encounterFormationPrior'),/linked owner identity/,owner);missing=null;
  }
 }
});

test('outer metadata preserves the full predecessor and rejects altered predecessor metadata',async()=>{
 const {extendEncounterFormationEpoch}=await import('./helpers/encounter-formation-source-epoch.mjs');
 for(const [key,value]of Object.entries(prior))if(!['current','owners','targets'].includes(key))assert.deepEqual(proof[key],value,key);
 assert.equal(proof.encounterFormationCollectedBaseCommit,'fb04fd36ab4fbdba71c0da08bf71d2899143f69b');
 assert.equal(proof.current[path].rawGitBlob,proof.current[path].gitBlob);
 assert.equal(proof.current[path].mode,'100644');
 for(const field of ['source','sha256','gitBlob','rawGitBlob','mode']){
  const changed=structuredClone(prior);changed.current[path][field]='tampered';
  assert.throws(()=>extendEncounterFormationEpoch({...preEncounterFormationEpoch,proof:changed}),/authenticated predecessor/,field);
 }
 assert(Object.isFrozen(proof));assert(Object.isFrozen(proof.targets.encounterFormationPrior.files[path]));
 assert.throws(()=>{proof.current[path].source='foreign';},TypeError);
});

test('source and configuration reject unknown targets and malformed live readers after warm authorization',()=>{
 for(const file of [path,'config/architecture.json']){
  for(const target of ['unknown','',null,undefined,'__proto__']){
   assert.throws(()=>sourceEpoch.preCombinedSource(file,raw(file),{target,readSource:raw}),/unknown source target/);
   assert.throws(()=>sourceEpoch.preCombinedSource(file,'foreign',{target,readSource:null}),/unknown source target/);
  }
  const target=file===path?'encounterFormationPrior':'actor';
  sourceEpoch.preCombinedSource(file,raw(file),{target,readSource:raw});
  for(const readSource of [null,false,0,{},[]])assert.throws(()=>sourceEpoch.preCombinedSource(file,raw(file),{target,readSource}),/reader/);
  assert.throws(()=>sourceEpoch.preCombinedSource(file,raw(file),{target,readSource(){throw Error('unavailable');}}),/linked owner missing/);
  for(const value of [{},17,false,undefined])assert.throws(()=>sourceEpoch.preCombinedSource(file,raw(file),{target,readSource:()=>value}),/linked owner identity/);
 }
});

test('official repair adds exact complete-file identities without rewriting the battle predecessor',()=>{
 const files=officialUiRepairProof.files;
 // These committed Release owners have newer HUD, deck, viewport or test code.
 // Authenticate their raw bytes before selecting the sealed repair inputs.
 const releaseRepairOwners={
  'scripts/official-battle-hud.mjs':{sha256:'af6ffdb50e11d77cf9c2046931f3e455d3bc780fcde9b265fd003d33b1c07a9b',
   gitBlob:'9956f4ded7b99023522ffc3f59b49b11b1916e85'},
  'scripts/official-battle-pile-chrome.mjs':{sha256:'7bdc6045f843dfcc049cb9fab2a299a35f6253b08a0e61dcd93bb1cd2eb82d20',
   gitBlob:'8c9de93f2313806ea5e9ba11ac9eb32df0a6fb50'},
  'src/lua/abyss_battle_card_view.lua':{sha256:'a754a1c70a92ee789fa8c8266ee0ede46f22427b271ab464b85b8ce17d59e158',
   gitBlob:'1affa0043815bb45816077e74bd723abb8a4e8ac'},
  'src/lua/abyss_deck_ui.lua':{sha256:'1bfaa0cff56eea75e2173e90393fb76e23c8ce7a18fb336ffb394e50557df2af',
   gitBlob:'379cf49278f2cc79c892f6109c96dc2cede98b91'},
  'tests/runtime-ui-hotpaths.test.mjs':{sha256:'0db4dc2f24c5d58f3c04833576e6f8f050662c5558dc5d503918a8ebdfef0b3c',
   gitBlob:'6c19ed17128fbebb4d505bcf5567eaac135b9c5a'},
 };
 function authenticateReleaseOwner(file){
  if(!Object.hasOwn(releaseRepairOwners,file))return false;
  const raw=rawCurrent(file),lf=raw.replaceAll('\r\n','\n');
  const input=beforeReleaseEnemyClearance(file,lf);
  assert((raw===lf||raw===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(input,releaseRepairOwners[file]),
   'fresh Release repair replay owner: '+file);
  return true;
 }
 const readRepairOwner=(file,encoding)=>{
  if(!authenticateReleaseOwner(file))return diskReadFileSync(file,encoding);
  return closeoutCiProof.records[files[file].current.sha256];
 };
 const readRuntime=file=>{
  const frozen=closeoutEpoch.proof.current[file];
  if(!frozen)return null;
  authenticateReleaseOwner(file);
  // The repair predates the current runtime cohort, which is read below in its own case.
  return frozen.source;
 };
 const repairRead=closeoutRead('pr629',readRepairOwner,{readRuntime});
 for(const [file,row]of Object.entries(files)){
  const actual=repairRead(file,'utf8').replaceAll('\r\n','\n');
  assert.equal(actual,row.current.source,'raw repair source: '+file);
  for(const source of [actual,actual.replaceAll('\n','\r\n')])assert.equal(preOfficialUiRepairSource(file,source),row.before.source,file);
  for(const source of [actual+'\n',actual.slice(1),null,{},17])assert.equal(preOfficialUiRepairSource(file,source),source,file);
  if(Object.hasOwn(preOfficialUiRepairEpoch.proof.current,file))assert.deepEqual(row.before,preOfficialUiRepairEpoch.proof.current[file]);
 }
 const config=repairRead('config/architecture.json','utf8');
 assert.throws(()=>preOfficialUiRepairEpoch.preCombinedSource('config/architecture.json',config,{target:'develop',readSource:p=>repairRead(p,'utf8')}),/linked owner identity/,'removing the new layer must reject the actual repair');
 assert.equal(preOfficialUiRepairSource('unknown','foreign'),'foreign');
});

test('official repair helper closure imports in isolation and rejects new-file drift or removal',t=>{
 const root=mkdtempSync(join(tmpdir(),'official-repair-closure-')),destination=mkdtempSync(join(tmpdir(),'official-repair-copy-'));
 t.after(()=>{rmSync(root,{recursive:true,force:true});rmSync(destination,{recursive:true,force:true});});
 copyIntegrationSourceClosure(root);
 const module=pathToFileURL(join(root,'tests/helpers/combined-epoch/source-epoch.mjs')).href;
 assert.equal(closeoutPriorEpoch.proof.owners.length,96,'unchanged closeout predecessor');
 const closeout=pathToFileURL(join(root,'tests/helpers/closeout-source-epoch.mjs')).href;
 const result=spawnSync(process.execPath,['--input-type=module','-e',`const current=await import(${JSON.stringify(module)});const m={...current,sourceEpoch:(await import(${JSON.stringify(closeout)})).stsStyleEpoch};if(m.officialUiRepairIntegratedEpoch.proof.owners.length!==88)throw Error('isolated owner closure');if(m.ciRepairSourceEpoch.proof.owners.length!==97||m.sourceEpoch.proof.owners.length!==104)throw Error('combined owner closure');if(JSON.stringify(current.sourceEpoch.proof.owners)!==${JSON.stringify(JSON.stringify(currentSourceEpoch.proof.owners))})throw Error('current raw owner closure');`],{encoding:'utf8',timeout:30000,windowsHide:true});
 assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);
 for(const name of ['official-ui-repair-source-epoch.mjs','official-ui-repair-source-epoch.json.gz','shop-deck-source-epoch.json.gz']){
  const file=join(root,'tests/helpers',name),bytes=diskReadFileSync(file),changed=Buffer.from(bytes);changed[changed.length-1]^=1;
  writeFileSync(file,changed);assert.throws(()=>copyIntegrationSourceClosure(destination,{sourceRoot:root}),/fresh helper copy identity/,name);
  unlinkSync(file);assert.throws(()=>copyIntegrationSourceClosure(destination,{sourceRoot:root}),/ENOENT/,name);
  writeFileSync(file,bytes);copyIntegrationSourceClosure(destination,{sourceRoot:root});
 }
});

test('pre-feedback UI facade retains all 104 frozen owners and their original authorization contract',()=>{
 // This complete immutable view retains the old 104-owner contract. The next
 // case independently authenticates actual current disk bytes and all 118 owners.
 const currentSourceEpoch=stsStyleEpoch,diskReadFileSync=file=>stsStyleEpoch.proof.current[file]?.source??null;
 const current=currentSourceEpoch.proof,file='config/architecture.json',input=diskReadFileSync(file,'utf8'),target='develop';
 // Keep the component68 + exact28 predecessor; current admission adds merchant.
 assert.equal(closeoutPriorEpoch.proof.owners.length,96);
 assert.deepEqual(ciRepairSourceEpoch.proof.owners.filter(p=>!closeoutPriorEpoch.proof.owners.includes(p)),['src/lua/abyss_merchant.lua']);
 assert.equal(ciRepairSourceEpoch.proof.owners.length,97);
 assert.deepEqual(current.owners.filter(p=>!ciRepairSourceEpoch.proof.owners.includes(p)),['card_art_runtime','controller','game_ui_lifecycle','game_ui_overlays','game_ui_run','node_ui_lifecycle','page_reveal'].map(n=>'src/lua/abyss_'+n+'.lua'));
 assert.equal(current.owners.length,104);
 const expected=current.targets[target].files[file].source;
 for(const crlf of [false,true]){
  const reads=[];let bad=null,missing=false;
  const live=owner=>{reads.push(owner);if(owner===bad&&missing)return null;const bytes=diskReadFileSync(owner,'utf8').replaceAll('\r\n','\n');return owner===bad?bytes+'\n':crlf?bytes.replaceAll('\n','\r\n'):bytes;};
  for(let repeat=0;repeat<2;repeat++){reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),expected);assert.deepEqual(reads,current.owners);}
  for(const owner of current.owners){
   for(const absent of [false,true]){bad=owner;missing=absent;reads.length=0;assert.throws(()=>currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),/linked owner identity/,owner);assert.deepEqual(reads,current.owners.slice(0,current.owners.indexOf(owner)+1));}
   bad=null;reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),expected);assert.deepEqual(reads,current.owners);
  }
  reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,'foreign source',{target,readSource:live}),'foreign source');assert.deepEqual(reads,[]);
 }
});

test('current UI facade authenticates all 118 disk owners and their continuations in order and rejects every warm drift or removal',()=>{
 const current=currentSourceEpoch.proof,file='config/architecture.json',input=diskReadFileSync(file,'utf8'),target='develop';
 const pad=files=>Object.fromEntries(Object.keys(current.current).map(path=>[path,files[path]??null]));
 assert.deepEqual(current.targets.stsFeedbackPrior.files,pad(stsStyleEpoch.proof.current),'complete 104-owner predecessor remains available, new modules have no invented source');
 assert.deepEqual(menuRedEpoch.proof.owners,[...stsStyleEpoch.proof.owners,'src/lua/abyss_monster_power_view.lua'].sort());
 assert.equal(menuRedEpoch.proof.owners.length,105);
 const additions=['character_select','game_ui_navigation','game_ui_navigation_view','lowcost_art','merchant_pages','node_ui_reward_detail','node_ui_shop','node_ui_treasure','node_ui_treasure_list','prologue','treasure_ui'].map(name=>'src/lua/abyss_'+name+'.lua');
 const membership=['src/lua/abyss_power_membership.lua','src/lua/abyss_power_schedule.lua'];
 assert.deepEqual(current.owners,[...[...menuRedEpoch.proof.owners,...additions].sort(),...membership]);
 assert.equal(current.owners.length,118);
 const expected=current.targets[target].files[file].source,admittedReads=[];
 const record=owner=>{admittedReads.push(owner);return diskReadFileSync(owner,'utf8');};
 assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:record}),expected);
 const digest=reads=>createHash('sha256').update(JSON.stringify(reads)).digest('hex');
 assert.equal(admittedReads.length,releaseArchitectureReadTrace.count,'complete live owner read trace');
 assert.equal(digest(admittedReads),releaseArchitectureReadTrace.sha256,'ordered Release owner read trace');
 const added=[[3,5],[9,11],[16,17],[18,23],[30,32],[90,91],[115,116],
  [155,157],[221,224],[317,318],[367,370],[413,414],[479,480]];
 const original=admittedReads.filter((_,index)=>!added.some(([start,end])=>index>=start&&index<end));
 assert.equal(original.length,480);
 assert.equal(digest(original),'ad1c81a8f757224fa6520ca74d2a9b682f24925d2689141bc4b2eb1066d6a7fd','ordered Develop owner read trace');
 let position=-1;
 for(const owner of [...current.owners,...currentProductionRereads]){
  position=admittedReads.indexOf(owner,position+1);
  assert.notEqual(position,-1,'required direct or continuation owner: '+owner);
 }
 for(const crlf of [false,true]){
  const reads=[];let bad=null,missing=false;
  const live=owner=>{
   reads.push(owner);
   if(owner===bad&&missing)return null;
   if(owner===retiredControllerPath)return owner===bad?current.current[owner].source:null;
   const bytes=diskReadFileSync(owner,'utf8').replaceAll('\r\n','\n');
   return owner===bad?bytes+'\n':crlf?bytes.replaceAll('\n','\r\n'):bytes;
  };
  for(let repeat=0;repeat<2;repeat++){reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),expected);assert.deepEqual(reads,admittedReads);}
  for(const owner of current.owners){
   for(const absent of [false,true]){
    bad=owner;missing=absent;reads.length=0;
    if(owner===retiredControllerPath&&absent){
     assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),expected);
     assert.deepEqual(reads,admittedReads);
    }else{
     assert.throws(()=>currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),/linked owner identity/,owner);
     assert.deepEqual(reads,admittedReads.slice(0,admittedReads.indexOf(owner)+1));
    }
   }
   bad=null;reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,input,{target,readSource:live}),expected);assert.deepEqual(reads,admittedReads);
  }
  reads.length=0;assert.equal(currentSourceEpoch.preCombinedSource(file,'foreign source',{target,readSource:live}),'foreign source');assert.deepEqual(reads,[]);
 }
});
