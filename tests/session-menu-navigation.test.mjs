import {developReleaseBackflowRead} from './helpers/develop-release-backflow-predecessors.mjs';
import {actorFocusAdded,assertActorFocusInventory,deckPagesAdded,stasisUpgradeAddedPaths} from './helpers/develop-release-backflow-source.mjs';
import {beforeCharacterPreparationSource} from './helpers/character-preparation-source.mjs';
import {beforeBossMapScroll} from './helpers/boss-map-scroll-source.mjs';
import {beforeHotfixRetirementSource} from './helpers/hotfix-retirement-source.mjs';
import {readStsDetailOwners} from './helpers/release-sts-detail-source.mjs';
import {exactSourceMatches} from './helpers/source-fingerprint.mjs';
import {entranceInventory} from './helpers/ui-entrance-source.mjs';
import {actorFocusPreStyleReader} from './helpers/defect-actor-vm.mjs';
import {reviewedRenamedStsStyleRead,reviewedStsStyleInventory} from './helpers/reviewed-selection-current-source.mjs';
import {beforeInputRetirementReader,pointerInputPath,retiredControllerPath} from './helpers/input-retirement-source.mjs';
import {beforeAuthenticatedReleaseGuideSource,releaseGuideSourcePaths} from './helpers/release-guide-backflow-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runLua} from '../scripts/test-lua.mjs';
import {readFileSync,writeFileSync,unlinkSync,readdirSync} from 'node:fs';
import {sourceEpoch as liveEpoch,sessionMenuSourceEpoch as sourceEpoch,releaseSourceEpoch,sourceSlice} from './helpers/closeout-source-epoch.mjs';
import {toLua} from '../scripts/build-lua-data.mjs';
import {gameLayout} from '../scripts/game-ui-layout.mjs';
import {applyV25MenuLayout,v25MenuRuntimeLayout} from '../scripts/v25-menu-layout.mjs';
import {nativeTheme} from '../scripts/native-ui-theme.mjs';
import {withViewport} from '../scripts/viewport-layout.mjs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {assertOriginalSessionMenuWitness,assertNavigationRetirementPredecessor,extendNeowRetirementEpoch,assertNeowStaticPredecessor,extendNeowStaticEpoch} from './helpers/session-menu-source-epoch.mjs';
const readLive = path => readFileSync(path,'utf8');
const neowFeedbackPath='src/lua/abyss_node_ui_feedback.lua';
const mapPath='src/lua/abyss_map_ui.lua';
const menuReplayRead=readStsDetailOwners(path=>beforeBossMapScroll(path,readLive(path)));
const readCurrentMenuPrior=liveEpoch.combinedReader(reviewedRenamedStsStyleRead(menuReplayRead),'v2RunMenuPrior');
// The three #1080 preview modules postdate the complete Actor/Focus inventory.
const previewAdded=Object.freeze({
 'src/lua/abyss_card_browse_preview.lua':{sha256:'e0d1d3262f93251bc47681cd25713a4532b2552d11f55cc6e3c2e8297d11c5bb',gitBlob:'54c7d8fb78276b57017e91470f3129be02ad1e29'},
 'src/lua/abyss_card_keyword_tip.lua':{sha256:'291991d574c7056c675ee90f217d81c3b546da865b56fc71fdaed3cfd60a1a9a',gitBlob:'fae7fb2fe4338beb16ef59180d0db7784e0d2a48'},
 'src/lua/abyss_node_ui_card_inspection.lua':{sha256:'51cc94804f4a33bdc43be23510a060e1c4acdaa222082e3ecafcc7fa268787ee',gitBlob:'1bcdf13d9ca0f434c23cd9a0a874b5a33953dfb1'},
});
function beforePreviewInventory(paths,read){
 const current=new Set(paths);
 assert.equal(current.size,paths.length,'unique live inventory before preview replay');
 for(const [path,binding] of Object.entries(previewAdded)){
  assert(current.delete(path),'missing STS preview module: '+path);
  const source=read(path);
  const lf=typeof source==='string'&&source.replaceAll('\r\n','\n');
  assert(lf&&!lf.includes('\r')&&(source===lf||source===lf.replaceAll('\n','\r\n'))&&exactSourceMatches(lf,binding),
   'fresh STS preview module: '+path);
 }
 return [...current].sort();
}
const readPreStyle=actorFocusPreStyleReader(readLive);
function readHistoricalMenu(path){
 if(path===mapPath)return sourceSlice(path,readLive(path),'v2RunMenuPrior',readLive);
 if(path===neowFeedbackPath)return beforeCharacterPreparationSource(path,menuReplayRead(path),menuReplayRead);
 if(path===retiredControllerPath){
  const restored=beforeInputRetirementReader(menuReplayRead)(path);
  return liveEpoch.preCombinedSource(path,restored,{target:'v2RunMenuPrior',readSource:menuReplayRead});
 }
 return readCurrentMenuPrior(path);
}
test('Release guide backflow authenticates all changed develop owners before replay',()=>{
 const read = path => developReleaseBackflowRead('d7d77fe88d3b6fef6da233cfad0ec9361094db0d', path);
 for(const path of releaseGuideSourcePaths){
  const live=read(path), prior=beforeAuthenticatedReleaseGuideSource(path,live,read);
  assert.notEqual(prior,live,path);
  const drift=live+'\n';
  assert.equal(beforeAuthenticatedReleaseGuideSource(path,drift,()=>assert.fail('Unknown source may not authorize a read')),drift);
  for(const owner of releaseGuideSourcePaths){
   assert.throws(()=>beforeAuthenticatedReleaseGuideSource(path,live,p=>p===owner?read(p)+'\n':read(p)),/combined linked owner identity/);
  }
 }
});
test('session menu preserves live state, confirms destructive actions and uses platform settlement',()=>{
 const r=runLua('tests/lua/session_menu_navigation.lua');
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.match(r.stdout,/SESSION_MENU_NAVIGATION_PASS 4/);
});

test('deck notification continuation preserves immutable menu sources and authenticates both exact current owners',()=>{
 const packet=JSON.parse(gunzipSync(readFileSync('tests/helpers/session-menu-source-epoch.json.gz')));
 assertNeowStaticPredecessor(packet);
 const {neowRetirementStaticContinuation,neowRetirementContinuation,continuation,...menu}=packet;
 assertOriginalSessionMenuWitness(menu);
 for(const os of [3,10]){
  const compressed=gzipSync(JSON.stringify(menu));compressed[9]=os;
  assertOriginalSessionMenuWitness(JSON.parse(gunzipSync(compressed)));
 }
 for(const field of Object.keys(menu)){
  const changed=structuredClone(menu);delete changed[field];
  assert.throws(()=>assertOriginalSessionMenuWitness(changed),/immutable original session menu source witness/);
 }
 const changed=structuredClone(menu),owner=Object.keys(changed.current)[0];
 changed.current[owner].source+='\n';
 assert.throws(()=>assertOriginalSessionMenuWitness(changed),/immutable original session menu source witness/);
 const proof=sourceEpoch.proof,read=p=>readHistoricalMenu(p).replaceAll('\r\n','\n');
 assert.equal(proof.currentCommit,neowRetirementStaticContinuation.currentCommit);
 assert.equal(proof.owners.length,116);assert.equal(Object.keys(proof.current).length,352);
 for(const p of Object.keys(continuation.current)){
  assert.deepEqual(proof.targets.sessionMenuReviewed.files[p],menu.current[p]);
  assert.deepEqual(continuation.before[p],menu.current[p]);
  assert.equal(proof.current[p].source,read(p));
  assert.equal(sourceEpoch.preCombinedSource(p,read(p),{target:'sessionMenuReviewed',readSource:read}),menu.current[p].source);
  for(const owner of Object.keys(continuation.current))for(const replacement of [null,read(owner)+'\n'])
   assert.throws(()=>sourceEpoch.preCombinedSource(p,read(p),{target:'sessionMenuReviewed',readSource:q=>q===owner?replacement:read(q)}),/linked owner identity/);
  const foreign=read(p)+'\n';let reads=0;
  assert.equal(sourceEpoch.preCombinedSource(p,foreign,{target:'sessionMenuReviewed',readSource:()=>{reads++;return null;}}),foreign);
  assert.equal(reads,0);
 }
});

test('Neow retirement continuation keeps the complete prior corpus and rejects fresh owner drift',()=>{
 const packet=JSON.parse(gunzipSync(readFileSync('tests/helpers/session-menu-source-epoch.json.gz'))),retirement=packet.neowRetirementContinuation;
 assertNeowStaticPredecessor(packet);
 const proof=sourceEpoch.proof,path=neowFeedbackPath,read=p=>readHistoricalMenu(p).replaceAll('\r\n','\n');
 const {navigationRetirementPrior,neowRetirementStaticPrior,...oldTargets}=proof.targets;
 assert.equal(navigationRetirementPrior.commit,'808a310cfc9a0c2734ec424d7ac80d3a040557c8');
 assert.deepEqual(Object.keys(navigationRetirementPrior.files),Object.keys(proof.current));
 assert.equal(Object.keys(navigationRetirementPrior.files).length,352);
 const prior={proof:{...proof,currentCommit:'aa2060671da1bfd5b7151c48ae8babf7b38d5640',current:navigationRetirementPrior.files,targets:oldTargets}};
 const replay=extendNeowRetirementEpoch(prior,retirement).proof;
 for(const [name,target]of Object.entries(oldTargets))assert.deepEqual(replay.targets[name],target,'unchanged historical target '+name);
 for(const p of Object.keys(proof.current))assert.deepEqual(neowRetirementStaticPrior.files[p],retirement.current[p]??navigationRetirementPrior.files[p],'exact original one-owner extension '+p);
 assert.deepEqual(retirement.before[path],navigationRetirementPrior.files[path]);
 assert.equal(read(path),packet.neowRetirementStaticContinuation.current[path].source);
 assert.equal(sourceEpoch.preCombinedSource(path,read(path),{target:'navigationRetirementPrior',readSource:read}),retirement.before[path].source);
 for(const bad of [null,read(path)+'\n'])assert.throws(()=>sourceEpoch.preCombinedSource(path,read(path),{target:'navigationRetirementPrior',readSource:p=>p===path?bad:read(p)}),/linked owner identity/);
 for(const mutate of [r=>delete r.current[path],r=>r.before[path].source+='\n',r=>r.current[path].source+='\n',
  r=>r.currentCommit='f'.repeat(40),r=>r.current['src/lua/foreign.lua']=r.current[path]]){
  const invalid=structuredClone(retirement);mutate(invalid);assert.throws(()=>extendNeowRetirementEpoch(prior,invalid));
 }
 const changed=structuredClone(packet);changed.continuation.current['src/lua/abyss_game_ui.lua'].source+='\n';
 assert.throws(()=>assertNeowStaticPredecessor(changed),/immutable original one-owner Neow retirement packet/);
 const foreign=read(path)+'\n';let calls=0;
 assert.equal(sourceEpoch.preCombinedSource(path,foreign,{target:'navigationRetirementPrior',readSource:()=>{calls++;throw Error('foreign source cannot authorize owners');}}),foreign);
 assert.equal(calls,0);
});

test('optional Neow flow helper retains the exact first fix and rejects changed producer bytes',()=>{
 const packet=JSON.parse(gunzipSync(readFileSync('tests/helpers/session-menu-source-epoch.json.gz'))),extension=packet.neowRetirementStaticContinuation;
 assertNeowStaticPredecessor(packet);
 const proof=sourceEpoch.proof,path=neowFeedbackPath,read=p=>readHistoricalMenu(p).replaceAll('\r\n','\n');
 const {neowRetirementStaticPrior,...oldTargets}=proof.targets;
 const prior={proof:{...proof,current:neowRetirementStaticPrior.files,currentCommit:extension.baseCommit,targets:oldTargets}};
 assert.equal(Object.keys(neowRetirementStaticPrior.files).length,352);
 assert.deepEqual(extension.before[path],packet.neowRetirementContinuation.current[path],'original b1 bytes are not relabelled');
 const replay=extendNeowStaticEpoch(prior,extension).proof;
 for(const [name,target]of Object.entries(oldTargets))assert.deepEqual(replay.targets[name],target,'unchanged first-fix target '+name);
 for(const p of Object.keys(proof.current))assert.deepEqual(proof.current[p],extension.current[p]??neowRetirementStaticPrior.files[p]);
 assert.equal(proof.currentTreeCommitted,false);
 assert.equal(proof.currentCommit,'9783f9ed4fdf021270668b66c863b9dfeebc7150');
 assert.equal(sourceEpoch.preCombinedSource(path,read(path),{target:'neowRetirementStaticPrior',readSource:read}),extension.before[path].source);
 for(const bad of [null,read(path)+'\n'])assert.throws(()=>sourceEpoch.preCombinedSource(path,read(path),{target:'neowRetirementStaticPrior',readSource:p=>p===path?bad:read(p)}),/linked owner identity/);
 for(const mutate of [r=>delete r.current[path],r=>r.before[path].source+='\n',r=>r.current[path].source+='\n',r=>r.currentCommit='f'.repeat(40)]){
  const invalid=structuredClone(extension);mutate(invalid);assert.throws(()=>extendNeowStaticEpoch(prior,invalid));
 }
});
test('reward and mandatory card choices resume with their original live tokens',()=>{
 const r=runLua('tests/lua/session_menu_choices.lua');
 assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/SESSION_MENU_CHOICES_PASS 2/);
});
test('real V25 menu controls support controller round trips without overlapping entries',()=>{
 const path='build/lua/session_menu_v25_layout.lua';
 const layout=withViewport(applyV25MenuLayout(gameLayout(),nativeTheme),nativeTheme);
 const frames={...v25MenuRuntimeLayout,start:nativeTheme.menuPresentation.start,quit:nativeTheme.menuPresentation.quit};
 writeFileSync(path,`return ${toLua({controls:layout.controls,frames})}\n`);
 try{
  const r=runLua('tests/lua/support/session_menu_v25.lua');
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/SESSION_MENU_V25_PASS/);
 }finally{unlinkSync(path);}
});

test('menu source continuation retains the complete release corpus and rejects new owner drift',()=>{
 const read=p=>{
  const prior=readHistoricalMenu(p).replaceAll('\r\n','\n');
  const expected=sourceEpoch.proof.current[p]?.source;
  return expected&&prior!==expected?readPreStyle(p,expected):prior;
 };
 const luaPaths=readdirSync('src/lua').filter(p=>p.endsWith('.lua')).map(p=>'src/lua/'+p).sort();
 const beforePreview=beforePreviewInventory(luaPaths,readLive);
 for(const owner of Object.keys(previewAdded)){
  assert.throws(()=>beforePreviewInventory(luaPaths.filter(path=>path!==owner),readLive),/missing STS preview module/);
  for(const replacement of [null,readLive(owner)+'\n'])
   assert.throws(()=>beforePreviewInventory(luaPaths,path=>path===owner?replacement:readLive(path)),/fresh STS preview module/);
 }
 assertActorFocusInventory(beforePreview,menuReplayRead);
 const paths=Object.keys(sourceEpoch.proof.current).sort();
 assert.equal(paths.length,352);
 const later=['src/lua/abyss_power_membership.lua',...stasisUpgradeAddedPaths,...actorFocusAdded,...deckPagesAdded,pointerInputPath];
 const reviewed=reviewedStsStyleInventory(['config/architecture.json',...beforePreview],menuReplayRead);
 assert.deepEqual(entranceInventory(reviewed,menuReplayRead),[...paths.filter(path=>path!==retiredControllerPath),...later].sort());
 assert.throws(()=>readLive(retiredControllerPath),{code:'ENOENT'});
 const readCurrentInput=beforeInputRetirementReader(readLive);
 assert.ok(readCurrentInput(retiredControllerPath));
 for(const replacement of [null,readLive(pointerInputPath)+'\n']){
  const invalid=beforeInputRetirementReader(path=>path===pointerInputPath?replacement:readLive(path));
  assert.throws(()=>invalid(retiredControllerPath),{code:'ENOENT'});
 }
 const power='src/lua/abyss_power_membership.lua';
 assert.equal(readLive(power).replaceAll('\r\n','\n'),liveEpoch.proof.current[power].source);
 const added=paths.filter(p=>!Object.hasOwn(releaseSourceEpoch.proof.current,p));
 assert.deepEqual(added,['src/lua/abyss_game_ui_navigation.lua','src/lua/abyss_game_ui_navigation_view.lua']);
 for(const p of paths)assert.equal(read(p),sourceEpoch.proof.current[p].source,p);
 for(const p of added){
  assert.equal(sourceEpoch.proof.targets.sessionMenuPrior.files[p],null);
  assert.equal(JSON.parse(read('config/architecture.json')).layers[p.split('/').at(-1).slice(0,-4)],'ui');
 }
 const p='config/architecture.json',current=read(p);
 assert.equal(sourceEpoch.preCombinedSource(p,current,{target:'sessionMenuPrior',readSource:read}),releaseSourceEpoch.proof.current[p].source);
 for(const owner of added){
  assert.throws(()=>sourceEpoch.preCombinedSource(p,current,{target:'sessionMenuPrior',readSource:q=>q===owner?read(q)+'\n':read(q)}),/linked owner identity/);
  assert.throws(()=>sourceEpoch.preCombinedSource(p,current,{target:'sessionMenuPrior',readSource:q=>q===owner?null:read(q)}),/linked owner identity/);
 }
});

test('v2 run menu continuation preserves the prior owner and rejects changed siblings',()=>{
 const changed=['src/lua/abyss_game_ui_input.lua','src/lua/abyss_game_ui_navigation.lua','src/lua/abyss_game_ui_navigation_view.lua'];
 for(const path of changed) {
  const raw=readLive(path);
  const current=liveEpoch.proof.current[path].source;
  assert.equal(readPreStyle(path,current),current,path);
  assert.equal(liveEpoch.preCombinedSource(path,raw,{target:'v2RunMenuPrior',readSource:readLive}),sourceEpoch.proof.current[path].source);
  for(const missing of changed)assert.throws(()=>liveEpoch.preCombinedSource(path,raw,
   {target:'v2RunMenuPrior',readSource:p=>p===missing?null:readLive(p)}),/linked owner identity/);
 }
});

test('session-menu map replay only admits the exact current map owner',()=>{
 const raw=readLive(mapPath);
 assert.equal(readHistoricalMenu(mapPath),sourceEpoch.proof.current[mapPath].source);
 const beforeScroll=beforeBossMapScroll(mapPath,beforeHotfixRetirementSource(mapPath,raw));
 assert.notEqual(beforeScroll,raw,'the pre-scroll map is a distinct historical owner');
 for(const bad of [null,raw+'\n',raw+'\r\n',beforeScroll]){
  assert.throws(()=>sourceSlice(mapPath,raw,'v2RunMenuPrior',path=>path===mapPath?bad:readLive(path)),/fresh release layout source/);
 }
 const foreign=raw+'\n';
 assert.equal(sourceSlice(mapPath,foreign,'v2RunMenuPrior',()=>assert.fail('Unknown map source cannot authorize owner reads')),foreign);
});
