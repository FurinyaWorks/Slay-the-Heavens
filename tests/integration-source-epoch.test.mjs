import {beforePc13RewardCover,beforePc13ThenV2UiHudSource,pc13RewardCoverSourcePaths} from './helpers/pc13-reward-cover-source.mjs';
import {beforeAuthenticatedReleaseUiRestore,beforeReleaseControlsGuideRemoval,beforeReleaseUiRestore,releaseControlsGuideRemovalSourcePaths} from './helpers/release-ui-restore-source.mjs';
import {assertCharacterPreparationSources,beforeCharacterPreparationSource,beforeCurrentProductionSource,characterPreparationOwners} from './helpers/character-preparation-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,mkdirSync,writeFileSync,existsSync,linkSync,unlinkSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {beforeTravelerStatusSource,travelerStatusSourcePaths} from './helpers/traveler-status-source.mjs';
import {beforeReleaseUiCloseoutSource,ownsReleaseUiCloseoutSource,releaseUiCloseoutPriorRead} from './helpers/release-ui-closeout-source.mjs';
import {readHistoricalReleaseCheckpoint} from './helpers/release-historical-source-checkpoints.mjs';
import {readReviewedSelectionSource} from './helpers/replay-reviewed-selection.mjs';
import {beforeV212RuntimeInventory,v212HistoricalProof,v212HistoricalRead,withV212RuntimeBatch} from './helpers/v212-historical-source.mjs';
const sandbox=process.cwd();
const {sourceEpoch}=await import('./helpers/combined-epoch/source-epoch.mjs');
const proof=sourceEpoch.proof,raw=p=>proof.current[p]?.source??null;
const digest=source=>createHash('sha256').update(source).digest('hex');
const shopDeckPaths=['src/lua/abyss_deck_ui.lua','src/lua/abyss_merchant.lua','src/lua/abyss_game_ui_input.lua','src/lua/abyss_node_ui_feedback.lua','src/lua/abyss_potion_discard_ui.lua'];

// These detached oracles deliberately use the complete immutable combined
// corpus. Live discovery cannot enumerate owners retired after that corpus.
async function copyCanonicalRuntimeFixture(directory,{crlf=false}={}){
 const {copyIntegrationSourceClosure}=await import('./helpers/copy-integration-source-closure.mjs');
 copyIntegrationSourceClosure(directory);
 for(const [path,row]of Object.entries(proof.current)){
  if(row===null)continue;
  assert.equal(digest(row.source),row.sha256,'complete canonical runtime source: '+path);
  mkdirSync(dirname(join(directory,path)),{recursive:true});
  writeFileSync(join(directory,path),crlf?row.source.replaceAll('\n','\r\n'):row.source);
 }
 const actual=['config/architecture.json',...readdirSync(join(directory,'src/lua')).filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p)].sort();
 assert.deepEqual(actual,Object.keys(proof.current).filter(p=>proof.current[p]!==null).sort(),'complete historical runtime inventory');
 if(crlf)for(const entry of readdirSync(join(directory,'tests/helpers'),{recursive:true,withFileTypes:true})){
  if(entry.isFile()&&/\.(?:mjs|lua)$/.test(entry.name)){
   const path=join(entry.parentPath,entry.name);
   writeFileSync(path,readFileSync(path,'utf8').replaceAll('\r\n','\n').replaceAll('\n','\r\n'));
  }
 }
}
async function canonicalRuntimeRoot(t){
 const directory=mkdtempSync(join(tmpdir(),'integration-canonical-runtime-'));
 t.after(()=>rmSync(directory,{recursive:true,force:true}));
 await copyCanonicalRuntimeFixture(directory);return directory;
}

// The original 352 + 2 inventory describes #896. Run its unchanged oracle
// against that exact filesystem, including the original default-read facade.
function replayIntegration896(callback){
 const checkpoint=v212HistoricalProof.historicalCheckpoints.integration896;
 assert.equal(checkpoint.commit,'fdfe03927a73c7c534f3614c1b1766093b010c60');
 const directory=mkdtempSync(join(tmpdir(),'integration-896-'));
 const blob=source=>createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
 const discover=()=>['config/architecture.json',...readdirSync('src/lua',{recursive:true}).filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p.replaceAll('\\','/'))].sort();
 try{
  withV212RuntimeBatch(()=>{
   beforeV212RuntimeInventory(discover());
   const read=v212HistoricalRead(readFileSync,readFileSync,'integration896');
   const bindings={...checkpoint.runtimeInventory,...checkpoint.helperInventory,
    'scripts/deck-ui-layout.mjs':checkpoint.files['scripts/deck-ui-layout.mjs'].before};
   for(const [path,binding]of Object.entries(bindings)){
    let content;
    if(binding.lfs){
     const pointer=`version https://git-lfs.github.com/spec/v1\noid sha256:${binding.sha256}\nsize ${binding.bytes}\n`;
     assert.equal(blob(pointer),binding.gitBlob,'historical LFS pointer identity: '+path);
     assert.equal(digest(pointer),binding.pointerSha256,'historical LFS pointer bytes: '+path);
     content=readFileSync(path);
    }else if(path.endsWith('.gz')){
     content=readFileSync(path);
     assert.equal(blob(content),binding.gitBlob,'historical Git blob: '+path);
    }else{
     const source=read(path,'utf8'),lf=source.replaceAll('\r\n','\n');
     assert(source===lf||source===lf.replaceAll('\n','\r\n'),'complete historical text: '+path);
     content=Buffer.from(lf);assert.equal(blob(content),binding.gitBlob,'historical Git blob: '+path);
    }
    assert.equal(digest(content),binding.sha256,'historical complete content: '+path);
    if(binding.bytes!==undefined)assert.equal(content.length,binding.bytes,'historical content size: '+path);
    const destination=join(directory,path);mkdirSync(dirname(destination),{recursive:true});writeFileSync(destination,content);
   }
   beforeV212RuntimeInventory(discover());
  });
  const entry=join(directory,'tests/integration896-replay.mjs');
  writeFileSync(entry,`import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sourceEpoch} from './helpers/combined-epoch/source-epoch.mjs';
import {assertCharacterPreparationSources,beforeCharacterPreparationSource,characterPreparationOwners} from './helpers/character-preparation-source.mjs';
import {readReviewedSelectionSource} from './helpers/replay-reviewed-selection.mjs';
const proof=sourceEpoch.proof,raw=p=>proof.current[p]?.source??null;
const digest=source=>createHash('sha256').update(source).digest('hex');
await (${callback.toString()})();
console.log('INTEGRATION896_ORIGINAL_ORACLE_PASS');\n`);
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const output=execFileSync(process.execPath,[entry],{cwd:directory,encoding:'utf8',maxBuffer:4*1024*1024,windowsHide:true,env});
  assert.match(output,/INTEGRATION896_ORIGINAL_ORACLE_PASS/);
 }finally{rmSync(directory,{recursive:true,force:true});}
}

test('Traveler status continuation accepts exact live sources and rejects stale or foreign bytes',()=>{
 const read=readHistoricalReleaseCheckpoint('traveler').read;
 const noRead=()=>assert.fail('foreign source must not trigger a linked read');
 for(const path of travelerStatusSourcePaths){
  const live=read(path), overlap=ownsReleaseUiCloseoutSource(path);
  const current=beforeReleaseUiCloseoutSource(path,live,read,overlap);
  const readCurrent=releaseUiCloseoutPriorRead(read,overlap?path:undefined);
  const prior=beforeTravelerStatusSource(path,current,readCurrent,true);
  if(overlap){
   assert.notEqual(live,current,path);
   assert.throws(()=>beforeReleaseUiCloseoutSource(path,current,noRead,true),/Release UI closeout owner identity/,path);
   const staleRead=releaseUiCloseoutPriorRead(()=>current,path);
   assert.throws(()=>beforeTravelerStatusSource(path,current,staleRead,true),/combined linked owner missing/,path);
  }
  assert.notEqual(prior,current,path);
  assert.equal(beforeTravelerStatusSource(path,current.replaceAll('\n','\r\n'),readCurrent),prior.replaceAll('\n','\r\n'));
  for(const invalid of [prior,current+'\n',null]){
   assert.equal(beforeTravelerStatusSource(path,invalid,noRead),invalid);
   assert.throws(()=>beforeTravelerStatusSource(path,invalid,noRead,true),/fresh current production owner/);
   assert.throws(()=>beforeTravelerStatusSource(path,current,()=>invalid),/combined linked owner identity/);
  }
  assert.equal(beforeTravelerStatusSource('unrelated',current,noRead),current);
 }
});

test('runtime helper copy continuation retains every old view and rejects stale predecessor identity',async()=>{
 const {integratedCiProof,extendIntegratedHelperClosure}=await import('./helpers/integrated-ci-source.mjs');
 const {feedbackCiPatch}=await import('./helpers/sts-feedback-ci.mjs');
 const {extendFeedbackHelperClosure}=await import('./helpers/sts-feedback-source-runtime.mjs');
 const {createHash}=await import('node:crypto');
 const path='tests/helpers/combined-epoch/source-epoch-runtime.mjs';
 const original=JSON.parse(readFileSync('tests/helpers/closeout-source-closure.json','utf8'));
 const row=integratedCiProof.closure[path];assert(row,'explicit current runtime helper continuation is required');
 assert.equal(original[path],'5341c965ce41e956f153caf90c2e2097ccaee447a2d1e53a5aa666d15a238882');
 assert.equal(row.before,original[path]);assert.equal(row.after,integratedCiProof.files[path].current.sha256);
 assert.equal(row.after,'ee54191f327d412a5e37a76ff236af6f4aac692e51884a0e3afd33fe62e427e4');
 for(const view of Object.values(integratedCiProof.files[path].views)){
  assert.equal(view.sha256,row.before,'complete original runtime source view');
  assert.equal(createHash('sha256').update(view.source).digest('hex'),row.before);
 }
 const predecessor=extendFeedbackHelperClosure(original,feedbackCiPatch.helperClosure);
 assert.equal(extendIntegratedHelperClosure(predecessor)[path],row.after);
 assert.throws(()=>extendIntegratedHelperClosure({...predecessor,[path]:'0'.repeat(64)}),/exact integration copy predecessor/);
});

test('runtime helper copy freshly rejects isolated edits and deletion after warm copy success',async()=>{
 const {copyIntegrationSourceClosure}=await import('./helpers/copy-integration-source-closure.mjs');
 const {realpathSync}=await import('node:fs');const {relative,isAbsolute}=await import('node:path');
 const temp=realpathSync.native(tmpdir()),source=mkdtempSync(join(temp,'runtime-copy-current-')),target=mkdtempSync(join(temp,'runtime-copy-target-'));
 const path='tests/helpers/combined-epoch/source-epoch-runtime.mjs',helper=join(source,path);
 try{
  copyIntegrationSourceClosure(source);const bytes=readFileSync(helper);
  copyIntegrationSourceClosure(target,{sourceRoot:source});assert.deepEqual(readFileSync(join(target,path)),bytes);
  writeFileSync(helper,Buffer.concat([bytes,Buffer.from('\n')]));
  assert.throws(()=>copyIntegrationSourceClosure(target,{sourceRoot:source}),/fresh helper copy identity/);
  unlinkSync(helper);assert.throws(()=>copyIntegrationSourceClosure(target,{sourceRoot:source}),/ENOENT/);
  writeFileSync(helper,bytes);copyIntegrationSourceClosure(target,{sourceRoot:source});
 }finally{for(const directory of [source,target]){
  const actual=realpathSync.native(directory),within=relative(temp,actual);
  assert(!isAbsolute(within)&&within.startsWith('runtime-copy-')&&!within.startsWith('..'));
  rmSync(actual,{recursive:true,force:true});
 }}
});
test('shop/deck continuation retains the complete closeout predecessor and every original target',async()=>{
 const {closeoutPriorEpoch,ciRepairSourceEpoch}=await import('./helpers/closeout-source-epoch.mjs');
 const frozen=ciRepairSourceEpoch.proof;
 assert.ok(proof.targets.shopDeckPrior,'explicit complete predecessor view');
 assert.equal(proof.targets.shopDeckPrior.commit,'903bf2a31e91f10fb24763ab4cea23d586d0bb83');
 assert.deepEqual(frozen.targets.shopDeckPrior.files,closeoutPriorEpoch.proof.current);
 const {shopDeckFourSourcePrior}=await import('./helpers/closeout-source-epoch.mjs');
 assert.deepEqual(Object.keys(shopDeckFourSourcePrior.current),shopDeckPaths.slice(0,4),'PR639 four-source predecessor remains independently intact');
 for(const [path,binding]of Object.entries(shopDeckFourSourcePrior.current))assert.deepEqual(proof.targets.shopDeckFourPrior.files[path],binding);
 const {shopDeckBeforeCiRepairPrior}=await import('./helpers/closeout-source-epoch.mjs');
 assert.deepEqual(Object.keys(shopDeckBeforeCiRepairPrior.current),shopDeckPaths,'complete five-source predecessor remains independently intact');
 for(const [path,binding]of Object.entries(shopDeckBeforeCiRepairPrior.current))assert.deepEqual(proof.targets.shopDeckBeforeCiRepairPrior.files[path],binding);
 for(const [name,target]of Object.entries(closeoutPriorEpoch.proof.targets))assert.deepEqual(frozen.targets[name],target,name);
 assert.deepEqual(Object.keys(frozen.current),Object.keys(closeoutPriorEpoch.proof.current));
 assert.equal(proof.currentTreeCommitted,false,'working source hashes do not invent a committed corpus');
 for(const path of Object.keys(frozen.current))if(!shopDeckPaths.includes(path))assert.deepEqual(frozen.current[path],closeoutPriorEpoch.proof.current[path],path);
 const readLive=readReviewedSelectionSource;
 const readPredecessor=file=>beforeReleaseUiRestore(file,readLive(file));
 for(const path of shopDeckPaths){
  const predecessor=beforeAuthenticatedReleaseUiRestore(path,readLive(path),readLive);
  assert.equal(beforePc13ThenV2UiHudSource(path,predecessor,readPredecessor).replaceAll('\r\n','\n'),raw(path),path);
  for(const input of [raw(path),raw(path).replaceAll('\n','\r\n')])for(const target of Object.keys(proof.targets)){
   const before=proof.targets[target].files[path];
   const expected=before&&before.sha256!==proof.current[path].sha256?before.source:input;
   assert.equal(sourceEpoch.preCombinedSource(path,input,{target,readSource:raw}),expected,path+':'+target);
  }
 }
});
test('shop/deck source slices reject unknown drift without I/O and freshly reject every missing or changed owner',async()=>{
 const {sourceSlice}=await import('./helpers/closeout-source-epoch.mjs');
 const path=shopDeckPaths[0],source=raw(path),target='shopDeckPrior';
 assert.ok(proof.targets[target],'explicit continuation target');
 const before=proof.targets[target].files[path].source;
 assert.notEqual(source,before,'the regression uses the new complete deck source');
 for(const input of [source+'\n',source.slice(1),'\ufeff'+source,null,undefined,{},17]){
  let reads=0;assert.equal(sourceSlice(path,input,target,()=>{reads++;throw Error('unexpected');}),input);assert.equal(reads,0);
 }
 for(const other of ['foreign','__proto__','constructor',...shopDeckPaths.slice(1)]){
  let reads=0;assert.equal(sourceSlice(other,source,target,()=>{reads++;throw Error('unexpected');}),source);assert.equal(reads,0);
 }
 for(const owner of proof.owners){
  let bad=false,reads=0;
  const reader=p=>{reads++;return bad&&p===owner?raw(p)+'\n':raw(p);};
  assert.equal(sourceSlice(path,source,target,reader),before);assert.equal(reads,proof.owners.length);bad=true;
  assert.throws(()=>sourceSlice(path,source,target,reader),/linked owner identity/,owner);
  for(const missing of [null,undefined,17])assert.throws(()=>sourceSlice(path,source,target,p=>p===owner?missing:raw(p)),/linked owner identity/,owner);
  assert.throws(()=>sourceSlice(path,source,target,p=>{if(p===owner)throw Error('removed');return raw(p);}),/linked owner missing/,owner);
 }
 assert(proof.owners.includes(shopDeckPaths[1]),'new merchant owner participates in the inherited fresh closure');
 const inherited='config/architecture.json';
 assert.notEqual(raw(inherited),proof.targets.develop.files[inherited].source);
 assert.throws(()=>sourceEpoch.preCombinedSource(inherited,raw(inherited),{target:'develop',readSource:p=>p===shopDeckPaths[1]?null:raw(p)}),/linked owner identity/);
});
test('shop/deck archive collection rejects unlisted drift, missing sources and changes during collection',async()=>{
 const {collectShopDeckSourceEpoch:collect}=await import('./helpers/generate-shop-deck-source-epoch.mjs');
 const {ciRepairSourceEpoch}=await import('./helpers/closeout-source-epoch.mjs');
 const priorRaw=p=>ciRepairSourceEpoch.proof.current[p]?.source??null;
 const collectShopDeckSourceEpoch=({readSource=priorRaw}={})=>collect({readSource,inventoryPaths:()=>Object.keys(ciRepairSourceEpoch.proof.current).sort()});
 const {gunzipSync}=await import('node:zlib');
 const collected=collectShopDeckSourceEpoch({readSource:priorRaw});
 assert.deepEqual(Object.keys(collected.current),shopDeckPaths);
 for(const path of shopDeckPaths)assert.deepEqual(collected.current[path],ciRepairSourceEpoch.proof.current[path]);
 assert.deepEqual(gunzipSync(readFileSync('tests/helpers/shop-deck-source-epoch.json.gz')),Buffer.from(JSON.stringify(collected)),'registered complete source content is reproducible without Git or source edits');
 const unlisted='src/lua/abyss_actor.lua';
 assert.throws(()=>collectShopDeckSourceEpoch({readSource:p=>p===unlisted?priorRaw(p)+'\n':priorRaw(p)}),/unlisted current source drift/);
 for(const path of shopDeckPaths){
  for(const missing of [null,undefined,17])assert.throws(()=>collectShopDeckSourceEpoch({readSource:p=>p===path?missing:priorRaw(p)}),/current source required/);
  assert.throws(()=>collectShopDeckSourceEpoch({readSource:p=>{if(p===path)throw Error('source removed');return priorRaw(p);}}),/source removed/);
 }
 let reads=0;
 assert.throws(()=>collectShopDeckSourceEpoch({readSource:p=>p===shopDeckPaths[0]&&++reads>1?priorRaw(p)+'\n':priorRaw(p)}),/source changed during collection/);
});
test('historical detached shop/deck source slices use fresh local owners and cannot replace missing sources with archived text',async t=>{
 for(const crlf of [false,true]){
  const directory=mkdtempSync(join(tmpdir(),'shop-deck-epoch-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));await copyCanonicalRuntimeFixture(directory,{crlf});
  const script=`import assert from 'node:assert/strict';
   import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
   import {sourceSlice,sourceEpoch} from './tests/helpers/closeout-source-epoch.mjs';
   const path='src/lua/abyss_deck_ui.lua',owner='src/lua/abyss_merchant.lua';
   const input=readFileSync(path,'utf8'),expected=sourceEpoch.proof.targets.shopDeckPrior.files[path].source;
   const project=()=>sourceSlice(path,input,'shopDeckPrior');
   assert.equal(project(),expected);
   const source=readFileSync(owner,'utf8');writeFileSync(owner,source+'\\n');
   assert.throws(project,/linked owner identity/);
   writeFileSync(owner,source);assert.equal(project(),expected);
   unlinkSync(owner);assert.throws(project,/linked owner missing/);`;
  execFileSync(process.execPath,['--input-type=module','-e',script],{cwd:directory,encoding:'utf8',timeout:30000,windowsHide:true});
 }
});
test('fresh authorization covers the complete changed-owner union without caching',()=>{
 const required=Object.keys(proof.current).filter(path=>Object.values(proof.targets).some(target=>target.files[path]?.sha256!==proof.current[path]?.sha256));
 assert.deepEqual([...proof.owners].sort(),required.sort());
});
test('compound intent owners replay the exact Release predecessor and reject a partial rollout',async()=>{
 const {gunzipSync}=await import('node:zlib');
 const {files}=JSON.parse(gunzipSync(readFileSync('tests/fixtures/release-compound-intent-source.json.gz')));
 const read=readHistoricalReleaseCheckpoint('compound').read;
 const readBase=path=>files[path]?.before.source??read(path);
 for(const path of Object.keys(files)){
  const latest=read(path),base=readBase(path);
  const historical=beforeAuthenticatedReleaseUiRestore(path,base,readBase);
  assert.notEqual(historical,base,path);
  assert.equal(beforeAuthenticatedReleaseUiRestore(path,latest,read),historical,path);
  assert.equal(beforeAuthenticatedReleaseUiRestore(path,latest.replaceAll('\n','\r\n'),read),historical.replaceAll('\n','\r\n'));
  assert.equal(beforeCurrentProductionSource(path,latest,read),beforeCharacterPreparationSource(path,base,readBase));
  assert.throws(()=>beforeCurrentProductionSource(path,base,read),/fresh current production owner/);
  for(const owner of Object.keys(files)){
   for(const invalid of [readBase(owner),read(owner)+'\n',null]){
    const drift=key=>key===owner?invalid:read(key);
    assert.throws(()=>beforeAuthenticatedReleaseUiRestore(path,latest,drift),/during compound intent validation/);
    assert.throws(()=>beforeCurrentProductionSource(path,latest,drift),/during compound intent validation/);
   }
  }
 }
});
test('historical #896 combined epoch authenticates its complete production tree',()=>replayIntegration896(()=>{
 const files=['config/architecture.json',...readdirSync('src/lua').filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p)].sort();
 const archived=Object.keys(proof.current).filter(p=>proof.current[p]!==null);
 const added={
  'src/lua/abyss_choice_grid.lua':'b64541608068f5f2db077f7243428a33519fad0531aecd90700fcca318e38de4',
  'src/lua/abyss_rounded_button.lua':'17abb2c505d990cda010e64593888729684da1da911990c24599fb0cd0488b69',
 };
 assert.deepEqual(files,[...archived,...Object.keys(added)].sort());
 for(const [path,sha] of Object.entries(added))assert.equal(digest(readFileSync(path,'utf8').replaceAll('\r\n','\n')),sha,path);
 assertCharacterPreparationSources();
 const [owner]=characterPreparationOwners, read=path=>readFileSync(path,'utf8'), current=read(owner);
 assert.equal(beforeCharacterPreparationSource(owner,current,read),raw(owner));
 assert.equal(beforeCharacterPreparationSource(owner,current+'\n',()=>{throw Error('foreign must not authorize reads');}),current+'\n');
 for(const missing of characterPreparationOwners)
  assert.throws(()=>beforeCharacterPreparationSource(owner,current,path=>path===missing?null:read(path)),/fresh character preparation source/);
 for(const path of archived){
  const latest=read(path),previous=raw(path);
  assert.equal(readReviewedSelectionSource(path).replaceAll('\r\n','\n'),previous,path);
  if(latest.replaceAll('\r\n','\n')===previous)continue;
  for(const invalid of [previous,latest+'\n',null]){
   assert.throws(()=>readReviewedSelectionSource(path,owner=>owner===path?invalid:read(owner)),/fresh current production owner/);
  }
 }
}));
test('combined replay rejects a menu owner from before the controls guide removal',()=>{
 const read=readHistoricalReleaseCheckpoint('controls').read;
 const path='config/architecture.json',source=read(path),target='develop';
 assert.equal(sourceEpoch.preCombinedSource(path,source,{target,readSource:read}),proof.targets[target].files[path].source);
 for(const owner of releaseControlsGuideRemovalSourcePaths){
  const prior=beforeReleaseControlsGuideRemoval(owner,read(owner));
  assert.notEqual(prior,read(owner),owner);
  assert.throws(()=>sourceEpoch.preCombinedSource(path,source,{target,readSource:path=>path===owner?prior:read(path)}),
   new RegExp('combined linked owner identity: '+owner.replaceAll('.','\\.')));
 }
});
test('current PC13 facade rejects every exact immediate predecessor before older views or reads',()=>{
 const read=readHistoricalReleaseCheckpoint('controls').read;
 assert.equal(pc13RewardCoverSourcePaths.length,5);
 for(const path of pc13RewardCoverSourcePaths){
  const latest=readFileSync(path,'utf8'), checkpoint=read(path), successor=beforeReleaseUiRestore(path,checkpoint);
  const predecessor=beforePc13RewardCover(path,successor);
  assert.notEqual(predecessor,successor,path);
  assert.equal(readReviewedSelectionSource(path).replaceAll('\r\n','\n'),raw(path),path);
  assert.equal(beforeCharacterPreparationSource(path,predecessor,read).replaceAll('\r\n','\n'),raw(path),'historical predecessor remains supported: '+path);
  const invalidInputs=[predecessor,latest+'\n',null];
  if(successor!==latest)invalidInputs.push(successor);
  for(const invalid of invalidInputs){
   const drift=owner=>{assert.equal(owner,path,'foreign current input must not authorize linked reads');return invalid;};
   assert.throws(()=>readReviewedSelectionSource(path,drift),{message:'fresh current production owner: '+path});
  }
 }
 const unrelated='src/lua/abyss_battle_ui.lua';
 assert.equal(readReviewedSelectionSource(unrelated).replaceAll('\r\n','\n'),raw(unrelated));
});
const cases=[
 ['m7-core-final','preM7FinalSource','develop','abyss_original_v4'],
 ['relic-query','preRelicQuerySource','develop','abyss_inventory'],
 ['core-lifecycle','preCoreLifecycleSource','develop','abyss_actor'],
 ['game-ui-extraction','preGameUiExtractionSource','develop','abyss_game_ui'],
 ['round3-catalog','preRound3CatalogSource','develop','abyss_combat_catalog'],
 ['power-shop','prePowerShopSource','powerShop','abyss_shop'],
 ['session-reward','preSessionRewardSource','sessionReward','abyss_potion_rewards'],
 ['watcher-final-execution','preWatcherExecutionSource','watcher','abyss_watcher_final_cards'],
 ['inventory-responsibilities','preInventoryResponsibilitiesSource','inventory','abyss_inventory'],
 ['act1-choice','preAct1ChoiceSource','act1','abyss_act1_events'],
 ['defect-plan','preDefectPlanSource','defect','abyss_defect_engine_cards'],
 ['colorless-catalog','preColorlessCatalogSource','colorless','abyss_combat_catalog'],
 ['potion-callback','prePotionCallbackSource','potion','abyss_relic_hooks'],
 ['end-turn-responsibilities','preEndTurnResponsibilitiesSource','endTurn','abyss_end_turn_powers'],
 ['actor-presence','preActorPresenceSource','actor','abyss_actor'],
 ['reward-query-boundary','preRewardQueryBoundarySource','reward','abyss_relic_choices'],
];
for(const [file,name,target,module]of cases){
 const exported=await import(`./helpers/${file}-source-inverse.mjs`),fn=exported[name];
 test(`${name}: current source and configuration match original target projection`,()=>{
  const targetRead=p=>proof.targets[target].files[p]?.source??null;
  for(const path of [`src/lua/${module}.lua`,'config/architecture.json']){
   const expected=fn(path,targetRead(path),{readSource:targetRead});
   assert.equal(fn(path,raw(path),{readSource:raw}),expected,path);
  }
 });
 test(`${name}: foreign input stays opaque and performs no linked reads`,()=>{
  const path=`src/lua/${module}.lua`,foreign=raw(path)+'\n';let count=0;
  assert.equal(fn(path,foreign,{readSource(){count++;throw Error('unexpected read');}}),foreign);assert.equal(count,0);
 });
}
test('root combined projection rejects fresh missing/foreign/late-linked drift after success',async()=>{
 const {preRelicQuerySource:fn}=await import('./helpers/relic-query-source-inverse.mjs');
 const path='config/architecture.json',last=proof.owners.at(-1);let corrupt=false,count=0;
 const reader=p=>{count++;return corrupt&&p===last?raw(p)+'\n':raw(p);};
 fn(path,raw(path),{readSource:reader});assert(count>=proof.owners.length);
 corrupt=true;assert.throws(()=>fn(path,raw(path),{readSource:reader}),/linked owner/);
});
test('historical round3 absent catalog still retires Actor, Potion, and Colorless witnesses',async t=>{
 const {prepareRound3CatalogModuleRetirement:prepare}=await import('./helpers/round3-catalog-source-inverse.mjs');
 const sandbox=await canonicalRuntimeRoot(t);
 const root=mkdtempSync(join(tmpdir(),'retirement-proposal-'));
 const paths=['src/lua/abyss_actor_presence.lua','src/lua/abyss_relic_potion_hooks.lua','src/lua/abyss_colorless_catalog.lua'];
 const liveBefore=Object.fromEntries(paths.map(path=>[path,readFileSync(join(sandbox,path),'utf8')]));
 for(const path of paths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),raw(path));}
 const retire=prepare(root,{sourceRoot:sandbox});retire();for(const path of paths)assert.equal(existsSync(join(root,path)),false,path);
 for(const path of paths)assert.equal(readFileSync(join(sandbox,path),'utf8'),liveBefore[path],'live source retained');
});
test('historical round3 present catalog retires all witnesses and rechecks bytes before deletion',async t=>{
 const {prepareRound3CatalogModuleRetirement:prepare}=await import('./helpers/round3-catalog-source-inverse.mjs');
 const sourceRoot=mkdtempSync(join(tmpdir(),'retirement-source-'));
 t.after(()=>rmSync(sourceRoot,{recursive:true,force:true}));
 await copyCanonicalRuntimeFixture(sourceRoot);
 const paths=['src/lua/abyss_combat_catalog.lua','src/lua/abyss_actor_presence.lua','src/lua/abyss_relic_potion_hooks.lua','src/lua/abyss_colorless_catalog.lua'];
 for(const mutate of [false,true]){
  const root=mkdtempSync(join(tmpdir(),'retirement-present-'));
  for(const path of paths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),raw(path));}
  const retire=prepare(root,{sourceRoot});
  if(mutate){writeFileSync(join(root,paths[0]),raw(paths[0])+'\n');assert.throws(retire,/identity/);for(const path of paths)assert(existsSync(join(root,path)));}
  else{retire();for(const path of paths)assert(!existsSync(join(root,path)));}
 }
});
test('historical round3 retirement rejects live hardlinks and live source roots',async t=>{
 const {prepareRound3CatalogModuleRetirement:prepare}=await import('./helpers/round3-catalog-source-inverse.mjs');
 const sandbox=await canonicalRuntimeRoot(t);
 assert.throws(()=>prepare(sandbox,{sourceRoot:sandbox}),/separate/);
 const root=mkdtempSync(join(sandbox,'retirement-hardlink-')),path='src/lua/abyss_combat_catalog.lua';mkdirSync(dirname(join(root,path)),{recursive:true});
 linkSync(join(sandbox,path),join(root,path));try{assert.throws(()=>prepare(root,{sourceRoot:sandbox}),/single link|inode/);}finally{unlinkSync(join(root,path));}
});
test('current round3 retirement authenticates the raw runtime and rejects late target or source changes before deletion',async t=>{
 const {prepareRound3CatalogModuleRetirement:prepare}=await import('./helpers/round3-catalog-source-inverse.mjs');
 const temporary=prefix=>{const root=mkdtempSync(join(tmpdir(),prefix));t.after(()=>rmSync(root,{recursive:true,force:true}));return root;};
 const sourceRoot=temporary('round3-current-source-'),owners=Object.keys(v212HistoricalProof.currentRuntime).sort();
 const sourceBefore=new Map();
 for(const path of owners){
  const bytes=readFileSync(path);sourceBefore.set(path,bytes);
  assert.equal(digest(bytes.toString('utf8').replaceAll('\r\n','\n')),v212HistoricalProof.currentRuntime[path].sha256,'complete current source: '+path);
  mkdirSync(dirname(join(sourceRoot,path)),{recursive:true});writeFileSync(join(sourceRoot,path),bytes);
 }
 const actual=['config/architecture.json',...readdirSync(join(sourceRoot,'src/lua'),{recursive:true}).filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p.replaceAll('\\','/'))].sort();
 assert.equal(owners.length,371);assert.deepEqual(actual,owners,'complete raw current retirement source root');
 const paths=['src/lua/abyss_combat_catalog.lua','src/lua/abyss_actor_presence.lua','src/lua/abyss_relic_potion_hooks.lua','src/lua/abyss_colorless_catalog.lua'];
 const proposal=(selected=paths,canonical=false)=>{
  const root=temporary('round3-current-proposal-');
  for(const path of selected){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),canonical?raw(path):sourceBefore.get(path));}
  return root;
 };
 const unchanged=(root,selected=paths)=>{for(const path of selected)assert.deepEqual(readFileSync(join(root,path)),sourceBefore.get(path),'no partial retirement: '+path);};
 for(const canonical of [false,true])for(const catalogPresent of [false,true]){
  const selected=catalogPresent?paths:paths.slice(1),root=proposal(selected,canonical),retire=prepare(root,{sourceRoot});
  for(const path of selected)assert(existsSync(join(root,path)),'preparation retains target');
  retire();for(const path of selected)assert(!existsSync(join(root,path)),'authenticated copy retired');
 }
 for(const path of paths){
  const root=proposal(),retire=prepare(root,{sourceRoot}),changed=Buffer.concat([sourceBefore.get(path),Buffer.from('\n-- late target drift\n')]);
  writeFileSync(join(root,path),changed);assert.throws(retire,/identity|unreviewed/);
  assert.deepEqual(readFileSync(join(root,path)),changed);unchanged(root,paths.filter(other=>other!==path));
  writeFileSync(join(root,path),sourceBefore.get(path));retire();for(const other of paths)assert(!existsSync(join(root,other)));
 }
 for(const path of paths){
  const root=proposal(),retire=prepare(root,{sourceRoot});unlinkSync(join(root,path));
  assert.throws(retire,/retirement target missing after preparation/);unchanged(root,paths.filter(other=>other!==path));
 }
 for(const path of ['config/architecture.json','src/lua/abyss_run.lua']){
  const root=proposal(),retire=prepare(root,{sourceRoot}),target=join(sourceRoot,path),original=sourceBefore.get(path);
  writeFileSync(target,Buffer.concat([original,Buffer.from('\n')]));assert.throws(retire,/identity/);unchanged(root);
  writeFileSync(target,original);unlinkSync(target);assert.throws(retire,/ENOENT|discovery|missing/);unchanged(root);
  writeFileSync(target,original);retire();for(const other of paths)assert(!existsSync(join(root,other)));
 }
 assert.throws(()=>prepare(sourceRoot,{sourceRoot}),/separate/);
 const hardlink=proposal([]),path=paths[0];mkdirSync(dirname(join(hardlink,path)),{recursive:true});linkSync(join(sourceRoot,path),join(hardlink,path));
 try{assert.throws(()=>prepare(hardlink,{sourceRoot}),/single link|inode/);}finally{unlinkSync(join(hardlink,path));}
 for(const [path,bytes]of sourceBefore)assert.deepEqual(readFileSync(join(sourceRoot,path)),bytes,'current source retained: '+path);
});
