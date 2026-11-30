// The entrance candidate uses the current runtime. Historical replays can
// read their pinned predecessor after verifying the complete changed Lua cohort.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {exactSourceMatches as matches,sourceConfigLayoutMatches} from './source-fingerprint.mjs';
import {restoreExactFixtureHunks} from './exact-fixture-hunks.mjs';
import {beforeCombinedCharacterBackflow,beforeCurrentReplayFixes,beforeOfficialCharacterBackflow,combinedCharacterBackflowOwns} from './current-replay-fix-sources.mjs';
import {beforeApprovedUiEntrance,matchesApprovedUiEntranceOwner} from './ui-entrance-approved-sources.mjs';
import {beforeChapterBattleScene} from './chapter-battle-scene-source.mjs';
import {beforeKnownMasterBackflowSource} from './master-backflow-source.mjs';
import {beforeReleaseEntranceOwner,readReleaseEntrancePredecessor} from './release-entrance-owner-source.mjs';
import {beforeHotfixNodeDestroy} from './hotfix-node-destroy-source.mjs';
import {beforeHotfixRetirementSource} from './hotfix-retirement-source.mjs';

const archive=readFileSync(new URL('../fixtures/ui-entrance-source.json.gz',import.meta.url));
assert.equal(createHash('sha256').update(archive).digest('hex'),
 '7ac3f53b242819cdb569c0a1ebf60de0605b72297a1072ea612bfeb11b0597c9','exact entrance predecessor archive');
const {base,reviewedSource,files,witnesses}=JSON.parse(gunzipSync(archive));
assert.equal(base,'301b854cd8a0bb689c3250f5b05b56bd47409780');
assert.equal(reviewedSource,'50b61b8fa243a39c189bf138a14702d73b39a903');
const owners=Object.keys(files);
export const uiEntranceOwns=path=>Object.hasOwn(files,path);
export const addedEntranceModules=Object.freeze(owners.filter(path=>files[path].before===null));
const readLive=path=>readFileSync(path,'utf8');
const binding=path=>Object.hasOwn(files,path)?files[path]:undefined;
const requiredCurrentOwners=[
 'src/lua/abyss_node_ui_faces.lua','src/lua/abyss_game_ui.lua','src/lua/abyss_game_ui_run.lua','src/lua/abyss_game_ui_view.lua',
 'src/lua/abyss_character_select_view.lua','src/lua/abyss_game_ui_input.lua',
];
const replaySources=[...requiredCurrentOwners,
 'tests/lua/shop_entry.lua','tests/helpers/combined-epoch/source-epoch-runtime.mjs',
 'tests/integration-source-epoch.test.mjs','tests/session-menu-navigation.test.mjs','tests/tiny-house-pending-ui.cases.mjs',
 'tests/helpers/develop-release-backflow-source.mjs','tests/sts-style-source-epoch.test.mjs',
 'tests/watcher-actor-boundary.test.mjs','tests/defect-actor-boundary.test.mjs',
 'tests/competition-roster-config-composition.test.mjs','tests/silent-final-source-epoch.test.mjs',
 'tests/defect-integration-source.test.mjs','tests/defect-final-source-epoch.test.mjs',
];
const currentInput=(path,source)=>replaySources.includes(path)
 ?beforeCurrentReplayFixes(path,source):beforeApprovedUiEntrance(path,source);
function matchesEntrance(path,source,expected){
 const approved=beforeCombinedCharacterBackflow(path,source);
 if(combinedCharacterBackflowOwns(path)&&approved===source)return false;
 if(!matchesApprovedUiEntranceOwner(path,approved))return false;
 const normalized=currentInput(path,source);
 if(requiredCurrentOwners.includes(path)&&normalized===source)return false;
 return matches(normalized,expected);
}
function currentEntranceSource(path,source,expected){
 if(path==='src/lua/abyss_node_ui_lifecycle.lua')source=beforeHotfixNodeDestroy(path,source);
 source=beforeHotfixRetirementSource(path,source);
 source=beforeReleaseEntranceOwner(path,source);
 if(matchesEntrance(path,source,expected))return source;
 const masterPrior=beforeKnownMasterBackflowSource(path,source);
 if(masterPrior===source)return;
 const prior=beforeChapterBattleScene(path,masterPrior);
 if(matchesEntrance(path,prior,expected))return prior;
}
const currentMatches=(path,source,expected)=>currentEntranceSource(path,source,expected)!==undefined;
const predecessors=new Map();

function project(path,source,row){
 if(row)source=currentInput(path,source);
 if(!row||!matches(source,row.after))return source;
 if(!row.before)return null;
 if(!predecessors.has(path)){
  const prior=restoreExactFixtureHunks({
   path,beforeSha256:row.before.sha256,afterSha256:row.after.sha256,hunks:row.hunks,
  },path,source);
  assert(matches(prior,row.before),'exact entrance predecessor: '+path);
  predecessors.set(path,prior);
 }
 const prior=predecessors.get(path);
 return source.includes('\r\n')?prior.replaceAll('\n','\r\n'):prior;
}

export function beforeUiEntrance(path,source){
 const row=binding(path);
 const current=row?currentEntranceSource(path,source,row.after):undefined;
 return project(path,current??source,row);
}

export function beforeUiEntranceWitness(path,source){
 return project(path,beforeOfficialCharacterBackflow(path,source),Object.hasOwn(witnesses,path)?witnesses[path]:undefined);
}

export function authenticateUiEntrance(read){
 assert.equal(typeof read,'function','linked owner reader');
 for(const owner of owners){
  let source;
  try{source=read(owner);}catch(error){assert.fail('combined linked owner missing: '+owner+': '+error.message);}
  source=readReleaseEntrancePredecessor(owner,source,read);
  assert(currentMatches(owner,source,files[owner].after),'combined linked owner identity: '+owner+' during entrance validation');
 }
}

const underlyingReaders=new WeakMap();
export const underlyingEntranceReader=read=>underlyingReaders.get(read)??read;
export function entranceReader(read,authenticated=false){
 const reader=owner=>{
  const source=read(owner);
  const row=binding(owner);
  if(!row)return source;
  if(authenticated)assert(currentMatches(owner,source,row.after),'combined linked owner identity: '+owner+' during entrance validation');
  const prior=beforeUiEntrance(owner,source);
  if(prior!==source&&!authenticated){
   authenticateUiEntrance(read);
   authenticated=true;
  }
  return prior;
 };
 underlyingReaders.set(reader,underlyingEntranceReader(read));
 return reader;
}

export function assertCurrentUiEntrance(path,source){
 const row=binding(path);
 if(row)assert(currentMatches(path,source,row.after),'fresh current production owner: '+path);
}

export function entrancePredecessor(path,source,read=readLive,{allowConfigLayout=false}={}){
 const input=source;
 if(allowConfigLayout&&path==='config/architecture.json'&&!currentMatches(path,source,files[path].after)){
  // Only the caller's JSON layout may vary. Tokens retain key order, duplicate
  // keys and string spelling; every linked owner still requires exact bytes.
  const releaseConfig={sha256:'cec427dcede62ac3efe295bfc976eb58cffb073a69bab7be12da02051de58dbe',
   gitBlob:'fc35277cdbd7809afbe934cfdb63b6ee0828abe5'};
  const releaseLayout=sourceConfigLayoutMatches(source,'8b379d37dce76982ae88bd20bca81058510426d6eb2972b48a90ff9c864ad8dc');
  if(releaseLayout||sourceConfigLayoutMatches(source,'3924ed90aa88922ca9fc97df398cb67b7cf61892933901213ef911fc3b6f3e52')){
   source=read(path);
   assert(currentMatches(path,source,files[path].after)&&(!releaseLayout||matches(source,releaseConfig)),
    'combined linked owner identity: '+path+' during entrance validation');
  }
 }
 const predecessor=beforeUiEntrance(path,source);
 if(predecessor===source)return {source:input,read};
 authenticateUiEntrance(read);
 return {source:predecessor,read:entranceReader(read,true)};
}

export function entranceInventory(paths,read){
 for(const module of addedEntranceModules){
  assert.equal(paths.filter(path=>path===module).length,1,'complete entrance module inventory: '+module);
 }
 authenticateUiEntrance(read);
 return paths.filter(path=>!addedEntranceModules.includes(path));
}
