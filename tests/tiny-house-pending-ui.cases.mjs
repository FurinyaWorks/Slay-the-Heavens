import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {buildUI} from '../scripts/build-ui.mjs';
import {buildLuaData,luaString,toLua} from '../scripts/build-lua-data.mjs';
const require=createRequire(import.meta.url);

for(const official of [false,true])for(const realBoss of [false,true])test(`${official?'official':'default'} ${realBoss?'real boss settlement':'staged boss result'} Tiny House reuses the real Neow host with readable once-only rewards`,t=>{
 const root=resolve('.artifacts/test-tmp');mkdirSync(root,{recursive:true});
 const dir=mkdtempSync(join(root,'tiny-house-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 buildLuaData('data',join(dir,'abyss_data.lua'));
 buildUI(dir,undefined,official?{officialAssets:true}:{});
 const modules=readdirSync(dir).filter(n=>n.endsWith('.lua')).map(n=>n.slice(0,-4));
 const body=`local generated=${luaString(dir.replaceAll('\\','/'))}
package.path=generated..'/?.lua;src/lua/?.lua'
for _,name in ipairs(${toLua(modules)})do package.preload[name]=assert(loadfile(generated..'/'..name..'.lua'))end
TINY_HOUSE_REAL_BOSS=${realBoss?'true':'false'}
dofile('tests/lua/support/tiny_house_pending_ui.lua')`;
 const result=spawnSync(process.execPath,[require.resolve('fengari-node-cli/src/lua-cli.js'),'-e',body],{
  cwd:process.cwd(),encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,
  env:{...process.env,LUA_INIT:'',LUA_INIT_5_3:''},windowsHide:true,
 });
 assert.equal(result.status,0,result.stdout+result.stderr+String(result.error??''));
 assert.match(result.stdout,/TINY_HOUSE_PENDING_UI_PASS/);
});

test('Tiny House exact source admission preserves the ordered full owner read and rejects warm drift',async()=>{
 const {readFileSync}=await import('node:fs');
 const {sourceEpoch}=await import('./helpers/closeout-source-epoch.mjs');
 const {currentProductionRereads,releaseArchitectureReadTrace}=await import('./helpers/current-production-source-reads.mjs');
 const {beforeTinyHouseUiSource}=await import('./helpers/tiny-house-ui-source.mjs');
 const {authenticateDevelopBackflow}=await import('./helpers/develop-release-backflow-source.mjs');
 const {proof}=sourceEpoch;
 const config='config/architecture.json',event='src/lua/abyss_node_ui_events.lua',pending='src/lua/abyss_relic_pending_ui.lua';
 const read=p=>readFileSync(p,'utf8'),reads=[];
 const priorReadOrder=[...proof.owners,...currentProductionRereads];
 let readFailure,eventReread;
 const project=()=>sourceEpoch.preCombinedSource(config,read(config),{target:'develop',readSource:p=>{
  reads.push(p);
  if(p===event&&reads.length===eventReread&&readFailure!==undefined){
   if(readFailure instanceof Error)throw readFailure;
   return readFailure;
  }
  return read(p);
 }});
 assert.equal(project(),proof.targets.develop.files[config].source);
 const expected=[...reads];
 assert.equal(expected.length,releaseArchitectureReadTrace.count,'complete fresh raw closure size');
 assert.equal(createHash('sha256').update(JSON.stringify(expected)).digest('hex'),
  releaseArchitectureReadTrace.sha256,'exact current admission order');
 let position=-1;
 for(const owner of priorReadOrder){
  position=expected.indexOf(owner,position+1);
  assert.notEqual(position,-1,'retained original admission read: '+owner);
 }
 eventReread=expected.lastIndexOf(event)+1;
 assert.equal(eventReread,expected.length,'the event owner must be checked again after the initial scan');
 assert.notEqual(expected.indexOf(event)+1,eventReread,'the injected failure belongs to a fresh repeat read');
 for(readFailure of [null,read(event)+'\n',new Error('unavailable')]){
  reads.length=0;
  assert.throws(project,/linked owner (?:identity|missing): .*abyss_node_ui_events\.lua/);
  assert.deepEqual(reads,expected.slice(0,eventReread));
 }
 readFailure=undefined;reads.length=0;
 assert.equal(project(),proof.targets.develop.files[config].source);
 assert.deepEqual(reads,expected);
 const readBeforeTinyHouse=owner=>authenticateDevelopBackflow(owner,read(owner),read);
 const pendingSuccessor=readBeforeTinyHouse(pending);
 assert.equal(beforeTinyHouseUiSource(pending,pendingSuccessor,readBeforeTinyHouse),proof.current[pending].source);
 assert.throws(()=>beforeTinyHouseUiSource(pending,pendingSuccessor,()=>null),/linked owner identity/);
 const foreign=pendingSuccessor+'\n';
 assert.equal(beforeTinyHouseUiSource(pending,foreign,()=>{throw Error('cannot read unknown source');}),foreign);
});

test('Tiny House source replay keeps exact Hotfix owners together',async()=>{
 const {readFileSync}=await import('node:fs');
 const {sourceEpoch}=await import('./helpers/closeout-source-epoch.mjs');
 const {beforeHotfixCardReadingSource}=await import('./helpers/hotfix-card-reading-source.mjs');
 const {beforeHotfixHandFocusSource}=await import('./helpers/hotfix-hand-focus-source.mjs');
 const {beforeHotfixRetirementSource}=await import('./helpers/hotfix-retirement-source.mjs');
 const {beforeHotfixFeedbackPublication}=await import('./helpers/hotfix-feedback-publication-source.mjs');
 const config='config/architecture.json';
 const read=path=>readFileSync(path,'utf8');
 const project=readSource=>sourceEpoch.preCombinedSource(config,read(config),{target:'develop',readSource});
 const frozen=sourceEpoch.proof.current;
 const readFrozen=path=>frozen[path]?.source??null;
 const projectFrozen=readSource=>sourceEpoch.preCombinedSource(config,readFrozen(config),{target:'develop',readSource});
 const expected=sourceEpoch.proof.targets.develop.files[config].source;
 const beforeHotfix=(path,source)=>beforeHotfixHandFocusSource(path,beforeHotfixCardReadingSource(path,source));
 assert.equal(project(read),expected);
 assert.equal(projectFrozen(readFrozen),expected);
 for(const [owner,change] of [
  ['src/lua/abyss_battle_detail_bindings.lua','card reading'],
  ['src/lua/abyss_battle_details.lua','hand focus'],
 ]){
  const current=read(owner),prior=beforeHotfix(owner,current);
  const withOwner=source=>path=>path===owner?source:read(path);
  assert.notEqual(current,prior);
  assert.equal(project(withOwner(current.replaceAll('\n','\r\n'))),expected);
  assert.throws(()=>project(withOwner(prior)),{message:new RegExp('mixed Hotfix '+change+' epoch')});
  assert.throws(()=>projectFrozen(path=>path===owner?current:readFrozen(path)),/combined linked owner identity/);
  for(const invalid of [current+'\n',current.replace('\n','\r\n')]){
   assert.throws(()=>project(withOwner(invalid)),/combined linked owner identity/);
  }
 }
 for(const [owner,before] of [
  ['src/lua/abyss_game_ui_navigation.lua',beforeHotfixRetirementSource],
  ['src/lua/abyss_battle_actions.lua',beforeHotfixFeedbackPublication],
  ['src/lua/abyss_game_ui.lua',beforeHotfixFeedbackPublication],
  ['src/lua/abyss_game_ui_view.lua',beforeHotfixFeedbackPublication],
 ]){
  const current=read(owner),prior=before(owner,current);
  const withOwner=source=>path=>path===owner?source:read(path);
  assert.notEqual(current,prior);
  assert.equal(project(withOwner(current.replaceAll('\n','\r\n'))),expected);
  assert.throws(()=>projectFrozen(path=>path===owner?current:readFrozen(path)),/combined linked owner identity/);
  const freshOwner='fresh current production owner: '+owner;
  assert.throws(()=>project(withOwner(prior)),error=>error.message.includes(freshOwner));
  for(const invalid of [current+'\n',current.replace('\n','\r\n')]){
   assert.throws(()=>project(withOwner(invalid)),error=>error.message.includes(freshOwner)
    ||error.message.includes('combined linked owner identity: '+owner));
  }
 }
});

test('Tiny House projects the exact copy helper before P1 and still rejects foreign source',async()=>{
 const {readFileSync}=await import('node:fs');
 const {assertIntegrationSuccessorsCurrent,beforeReleaseTinyHouseSource}=await import('./helpers/fork-preflight-source.mjs');
 const {beforeTinyHouseCiSource}=await import('./helpers/v2-ui-admission-ci-source.mjs');
 const path='tests/helpers/copy-integration-source-closure.mjs',raw=readFileSync(path,'utf8').replaceAll('\r\n','\n');
 const reader=input=>(file,encoding)=>file===path?input:readFileSync(file,encoding);
 const crlf=raw.replaceAll('\n','\r\n');
 const beforeTinyHouse=source=>beforeTinyHouseCiSource(path,beforeReleaseTinyHouseSource(path,source));
 const prior=beforeTinyHouse(raw);
 assert.notEqual(prior,beforeReleaseTinyHouseSource(path,raw));
 assert.equal(beforeTinyHouse(crlf).replaceAll('\r\n','\n'),prior);
 for(const input of [raw,crlf])assert.doesNotThrow(()=>assertIntegrationSuccessorsCurrent(reader(input)));
 for(const foreign of [raw+'\n',crlf+'\r\n',raw.replaceAll('\n','\r\r\n')]){
  assert.equal(beforeTinyHouse(foreign),foreign);
  assert.throws(()=>assertIntegrationSuccessorsCurrent(reader(foreign)),error=>
   error.message==='fresh complete integration source: '+path);
 }
});


test('capacity build exact projection preserves older receipts and rejects mixed current source',async()=>{
 const {readFileSync}=await import('node:fs');
 const {assertIntegrationSuccessorsCurrent}=await import('./helpers/fork-preflight-source.mjs');
 const {beforeReleaseCapacitySource}=await import('./helpers/release-integration-source.mjs');
 const {beforeRebasedRelease}=await import('./helpers/rebased-release-source.mjs');
 const {beforeDeckPagesSuiteSource}=await import('./helpers/input-retirement-source.mjs');
 const {beforeUiEntranceWitness}=await import('./helpers/ui-entrance-source.mjs');
 const {beforeKnownMasterBackflowSource}=await import('./helpers/master-backflow-source.mjs');
 const {beforeChapterBattleScene}=await import('./helpers/chapter-battle-scene-source.mjs');
 const {beforeBattlePeriphery}=await import('./helpers/battle-periphery-source.mjs');
 const project=(path,source)=>{
  const chapter=beforeBattlePeriphery(path,beforeChapterBattleScene(path,source));
  const backflow=beforeKnownMasterBackflowSource(path,chapter);
  const historical=beforeRebasedRelease(path,beforeDeckPagesSuiteSource(path,beforeUiEntranceWitness(path,backflow)));
  const prior=beforeReleaseCapacitySource(path,historical);
  return prior===historical?source:prior;
 };
 const paths=['scripts/build-native-candidate.mjs','scripts/build-ui.mjs','scripts/monster-art.mjs',
  'scripts/official-portraits.mjs','tests/official-portraits-build.test.mjs'];
 const crlf=s=>s.replaceAll('\n','\r\n');
 const current=new Map(paths.map(path=>[path,readFileSync(path,'utf8').replaceAll('\r\n','\n')]));
 assert.doesNotThrow(()=>assertIntegrationSuccessorsCurrent((path,encoding)=>current.has(path)?crlf(current.get(path)):readFileSync(path,encoding)));
 for(const [path,raw] of current){
  const prior=project(path,raw);
  assert.notEqual(prior,raw);
  assert.equal(project(path,crlf(raw)),crlf(prior));
  for(const foreign of [prior,raw+'\n',raw.replaceAll('\n','\r\r\n'),null]){
   assert.equal(project(path,foreign),foreign);
   assert.throws(()=>assertIntegrationSuccessorsCurrent((owner,encoding)=>owner===path?foreign:readFileSync(owner,encoding)),
    error=>error.message==='fresh complete integration source: '+path);
  }
 }
});
