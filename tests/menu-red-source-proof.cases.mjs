import {beforeAuthenticatedPc13RewardCover} from './helpers/pc13-reward-cover-source.mjs';
import {beforeAuthenticatedReleaseUiRestore,beforeReleaseUiRestore} from './helpers/release-ui-restore-source.mjs';
import test from 'node:test';
import {integratedRead} from './helpers/integrated-ci-source.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sourceEpoch,menuRedPriorEpoch} from './helpers/closeout-source-epoch.mjs';
import {reviewedSelectionRead} from './helpers/reviewed-selection-current-source.mjs';
import {readSelectionProductionOwners} from './helpers/replay-reviewed-selection.mjs';
import {uiEntranceOwns} from './helpers/ui-entrance-source.mjs';
import {beforeChapterBattleScene} from './helpers/chapter-battle-scene-source.mjs';
import {beforeBattlePeriphery} from './helpers/battle-periphery-source.mjs';
import {extendMenuRedSourceEpoch,extendMenuPresentationEpoch,menuPresentationPatch,menuRedProductionPatch as patch} from './helpers/menu-red-source-epoch.mjs';
import {assertMenuRedCiCurrent,preMenuRedCiSource,menuRedCiProof,renderMenuRedCiBinding} from './helpers/menu-red-ci-source.mjs';
import {productionReadingBackflowOwns} from './helpers/master-backflow-source.mjs';
const reviewed=reviewedSelectionRead();
const readCurrent=readSelectionProductionOwners(readFileSync,reviewed);
const raw=path=>{
 const source=(productionReadingBackflowOwns(path)?reviewed:readCurrent)(path,'utf8');
 const history=uiEntranceOwns(path)?beforeBattlePeriphery(path,beforeChapterBattleScene(path,source)):source;
 return history.replaceAll('\r\n','\n');
};
const hash=s=>createHash('sha256').update(s).digest('hex');
const powerMembership='src/lua/abyss_power_membership.lua';
const releasePaths=[...patch.inventory,'src/lua/abyss_lowcost_art.lua','src/lua/abyss_merchant_pages.lua',
 'src/lua/abyss_game_ui_navigation.lua','src/lua/abyss_game_ui_navigation_view.lua',powerMembership].sort();
const complete=files=>Object.fromEntries(releasePaths.map(path=>[path,files[path]??null]));
test('red menu production preserves every prior owner and target and freshly rejects each changed owner drift',()=>{
 for(const path of patch.paths){
  const predecessor=beforeAuthenticatedReleaseUiRestore(path,raw(path),raw);
  const readPredecessor=owner=>beforeReleaseUiRestore(owner,raw(owner),raw);
  assert.equal(beforeAuthenticatedPc13RewardCover(path,predecessor,readPredecessor),sourceEpoch.proof.current[path].source,path);
  assert.equal(sourceEpoch.preCombinedSource(path,raw(path),{target:'menuPresentationPrior',readSource:raw}),patch.current[path].source);
  assert.deepEqual(patch.before[path],menuRedPriorEpoch.proof.current[path]);
  assert.equal(sourceEpoch.preCombinedSource(path,raw(path),{target:'menuRedPrior',readSource:raw}),patch.before[path].source);
  for(const changed of [raw(path)+'\n',null])assert.throws(()=>sourceEpoch.preCombinedSource(path,raw(path),
   {target:'menuRedPrior',readSource:p=>p===path?changed:raw(p)}),/linked owner identity/);
 }
 for(const [target,row]of Object.entries(menuRedPriorEpoch.proof.targets))assert.deepEqual(sourceEpoch.proof.targets[target],{...row,files:complete(row.files)});
 assert.deepEqual(Object.keys(sourceEpoch.proof.current).sort(),releasePaths);
 assert.equal(raw(powerMembership),sourceEpoch.proof.current[powerMembership].source);
 const missing=structuredClone(patch);delete missing.current[patch.paths[0]];
 assert.throws(()=>extendMenuRedSourceEpoch(menuRedPriorEpoch,missing));
});
test('menu presentation continuation preserves the exact reviewed menu and rejects incomplete predecessors',()=>{
 const prior=extendMenuRedSourceEpoch(menuRedPriorEpoch),path=menuPresentationPatch.path;
 assert.deepEqual(sourceEpoch.proof.targets.menuPresentationPrior.files,complete(prior.proof.current));
 for(const [target,row]of Object.entries(prior.proof.targets))assert.deepEqual(sourceEpoch.proof.targets[target],{...row,files:complete(row.files)});
 assert.deepEqual(menuPresentationPatch.before,prior.proof.current[path]);
 const restored=beforeAuthenticatedReleaseUiRestore(path,raw(path),raw);
 assert.equal(beforeAuthenticatedPc13RewardCover(path,restored,owner=>beforeReleaseUiRestore(owner,raw(owner),raw)),menuPresentationPatch.after.source);
 for(const change of [p=>{p.before.source+='\n';},p=>{delete p.after;},p=>{p.path='src/lua/foreign.lua';}]){
  const invalid=structuredClone(menuPresentationPatch);change(invalid);
  assert.throws(()=>extendMenuPresentationEpoch(prior,invalid));
 }
 let live=raw(path);const read=p=>p===path?live:raw(p);
 assert.equal(sourceEpoch.preCombinedSource(path,live,{target:'menuPresentationPrior',readSource:read}),menuPresentationPatch.before.source);
 live+='\n';
 assert.throws(()=>sourceEpoch.preCombinedSource(path,raw(path),{target:'menuPresentationPrior',readSource:read}),/linked owner identity/);
});
test('red menu CI requires complete exact source and retains unknown or drifted inputs',()=>{
 const raw=p=>integratedRead('menu')(p,'utf8').replaceAll('\r\n','\n');
 assertMenuRedCiCurrent();
 for(const [path,row]of Object.entries(menuRedCiProof.files)){
  const source=raw(path);
  for(const input of [source,source.replaceAll('\n','\r\n')])assert.equal(preMenuRedCiSource(path,input),row.before?.source??input);
  for(const input of [source+'\n',source.slice(1),source.slice(0,-1),null,{},17])assert.equal(preMenuRedCiSource(path,input),input);
  for(const unknown of ['__proto__','constructor','foreign/'+path])assert.equal(preMenuRedCiSource(unknown,source),source);
 }
 const sha=hash(readFileSync('tests/helpers/menu-red-ci-source.json.gz'));
 assert.equal(raw('tests/helpers/menu-red-ci-binding.mjs'),renderMenuRedCiBinding(sha));
});
